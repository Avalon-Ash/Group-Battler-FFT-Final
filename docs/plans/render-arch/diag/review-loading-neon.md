# 讀取與地面特效：Neon 的獨立判斷（gemini-4-neon-high，只讀，2026-12-02）

以下依程式碼與量測事實獨立判斷，直接指出主席提案的錯誤與遺漏：

---

### 1. 讀取流程（A 的前提、記憶體風險、詠唱法陣與替代案）

**A 的核心前提錯了**：把「載入尖峰」誤當成「只要全載完就安全」。
- **「全部先載＋上限改全遊戲總數＋橋貼圖不淘汰」會直接拉爆常駐記憶體、更容易閃退**：最重回放一場常駐已達 ~290–310+ MB（單位圖集 CPU 41.9＋GPU 41.9［含 mip 近 56］＋零件畫布 37.4＋橋貼圖 40.2＋發光文字 15–22＋地形循環圖 15.6＋其餘 2D 畫布 16＋JS heap 83，未計幾何/骨架/RT）。現有 [VFXPartStore.ts:224-242] 與 [partConfig.ts:12-18] 刻意在觸控裝置壓到 96 MiB；若全遊戲 550+ 張零件全烘並常駐 CPU＋GPU 雙份，iPhone 會在讀取頁或開打瞬間頂破 jetsam。
- **180 次重傳是 bug，不是該取消淘汰**：ADR 0041 第 5 條已規定零件貼圖隨 `onRelease` 釋放（[Render3D.ts:250]），閒置 600 幀規則應只留給零件以外來源；但 [BridgeTextures.ts:147-153] 的 `endFrame()` 沒區分來源，把還在用的零件貼圖誤丟再重傳。
- **詠唱法陣原本就可靜態列舉**，不需重構才能列舉：
  - [UnitAuraPainter.ts:46-68] 只取決於 `(elementRamp(team, skill.element), team)`，對應 [element_ramps.ts:13-38] 只有 **14 組靜態 `(team, ramp)`**（BLUE 8＋RED 6），半徑全為常數；且 `resolve()` **有貪婪烘焙 bug**——放普通技能也一口氣把 `sanctum`/`ultRing`/`ultInner`（r=128 大圖）全烘進去（14×4＝56 張）。
  - [UnitIndicatorPainter.ts:27-43] 只多一個靜態技能欄位 `skill.aoeRadius`。58 張缺口單純是盤點腳本漏掃這兩處。
- **替代案比較**：
  - **法陣／光環 → 著色器程序化最佳**：[PartBakers.ts:667-774] 的 `magicCircle` 本質是同心圓＋星形＋刻度＋光點，改用 SDF/極座標著色器（符文用極小條帶圖），直接省掉 14.3 MB×2（CPU＋GPU）且免烘焙、零鋸齒。
  - **其餘靜態零件與單位圖集 → 建置期圖集＋KTX2（Basis/ASTC）最佳**：消滅開機 CPU 烘焙、37.4 MB 零件 2D 畫布與 41.9 MB 未壓縮單位解碼圖，同時大幅減少換貼圖切段。

---

### 2. 閃退根因分析（A、B、C 效果與被遺漏的真因）

事實已鎖定：**冷啟動第 1 輪沒當；三次前景閃退全發生在同分頁重載後 0–5 秒**。[AutoBench.ts:559,598] 直接 `window.location.reload()`，但 [Backend.ts] 連 `dispose()` 都沒有，[Render3D.ts:262-272] 未掛 `pagehide` 且沒清 GL context 與 2D 快取。iOS WebKit 重載時舊頁 IOSurface 未即時回收，新舊兩代 ~300 MB 疊加直接觸發 jetsam。
- **B（換頁釋放）：幫助最大**，但提案太淺——只丟 GL context 不夠，必須連同 `composer.dispose()`、`renderer.dispose()`、`WEBGL_lose_context` 與全部 2D 快取畫布歸零（`vfxPartStore.clear()`、[GlowTextCache.ts:117]、[TerrainLoopAtlas.ts:151]、[SoftTile.ts:61]、主畫布）。
- **A（全預載不淘汰）：負幫助**，拉高常駐只會更快死。
- **C（地面 RT）：近乎無助**，多一張俯視 RT 反而增 VRAM。
- **被遺漏的更直接原因**：
  1. **雙份未壓縮常駐大頭**：單位圖集（[UnitModelStore.ts:226-234] 上傳後為罕見的 context 還原常駐 41.9 MB CPU 圖）、零件畫布＋橋貼圖 77.6 MB、熔岩液面 48 幀×4 變體×2x（[TerrainLoopAtlas.ts:338-430] 佔 15.6 MB×雙份）、無位元組上限的 [GlowTextCache.ts:32]（15–22 MB）、`?r3d=1` 仍載全套裝飾圖集的 [ObstacleSpriteStore.ts:117-122]。
  2. **`LoadLedger` 形同虛設**：[VFXPartStore.ts:242]、[BridgeTextures.ts:125]、[UnitModelStore.ts:228] 全忽略 `makeRoom()` 回傳的 `false` 照常配置，且帳本完全沒記後製 RT/Bloom mip/陰影圖/2D 雜項快取。

---

### 3. 地面特效提案 C 的逐項檢查（行不通之處）

**結論：C 不能直接照做，至少會破壞 5 處畫面與邏輯**：
1. **HDR／色彩空間／後製不等價**：場景是線性 `HalfFloatType` 緩衝接 `BloomEffect`＋`AGX`（[Backend.ts:88-112]），橋目前不受光不吃霧直接混合（[BridgeLayer.ts:24,66,139]）。
   - 若把 RT 混入 [TerrainShading.ts:185-231] 的 `diffuseColor`，法陣會吃主光、陰影、霧而變黑；若改在 `outgoingLight` 後手算 `screen`，一旦 HDR 來源色 > 1，`1 - src` 變負值會炸出黑洞；用 8-bit RT 存線性色則暗部色階斷層。
   - 且 DRAPE **不全是 `screen`**！[BridgeDrape.ts:206-214] 支援 `OVER`/`ADD`/`SCREEN`（[PartSpec.ts:206-216] 血、毒、深淵、煙貼地粒子為 `source-over`/`lighter`），單一 `screen` RT 會讓它們全錯混。
2. **層序與倒角格線破壞**：
   - [BridgeCapture.ts:105-111] 先畫 `TILE_OVERLAY`（狀態地色/區域/地塊光）再畫 `DRAPE`；C 會讓 `DRAPE` 掉到 `TILE_OVERLAY` 下方，遇到 `source-over` 區域/狀態色結果不等價。
   - 地塊頂面分 `TOP`（`TOP_INSET = 0.92`，[constants/render3d.ts:84]）與外圈 8% 倒角 `RIM`（[TerrainMesh.ts:48-50,147-149]）。只改頂面著色器會把法陣切成蜂窩斷裂，連 `RIM` 都要改。
3. **懸空平面（詠唱環）直接壞掉**：[UnitSystem.ts:105-109] 與 [BridgeDrape.ts:364-403] 的詠唱環是**腰部高度的水平面**，靠 3D 深度測試環繞角色身體前後；進地面 RT 會塌到腳底並印上相鄰高台（況且它本來就不逐格裁切，只畫一次）。
4. **崩塌與漂浮格子**：[BridgeDrape.ts:303] 規定 `op.z < 0` 掉落格不畫鋪設，但 [TerrainMesh.ts:261-265] 掉落格 XZ 不變，用世界 XZ 取樣 RT 會讓掉落塊把頭頂法陣一起帶走（需額外 instance 旗標遮罩）。漂浮格反而不受影響（[WorldSpace.ts:84-87] 只動 Y）。
5. **崖側面與受限裝置成本**：側面是獨立 `SIDE` 材質不受影響；但 RT 需 1024²（RGBA16F 8 MB）且在 iPhone TBDR GPU 多一次 offscreen pass 的 store/load，還完全沒碰佔四邊形更多的 `HAZARD`（1,296 筆）。

---

### 4. 「誰蓋誰」：程式裡真的畫了卻被蓋掉／看不見的可剔除項

1. **先切段後裁切產生的零面積 draw call**：[BridgeGeometry.ts:169-218] 先建 run 再跑 `cropToClip()`，整筆在裁切外時只寫成零面積退化三角形，**run、材質、uniform 上傳與 draw call 照發不誤**。搭配 [GroundDrape.ts:273-278] 的粗略圓距離 `coversTile`，邊角空格製造大量廢段。
2. **優先序為 0 或無效條件的空跑**：[ZoneRenderer.ts:45-50] 在 `fillMultiplier === 0` 仍畫路徑；[GridOverlays.ts:109] 因 `hasUnit` 進入分支卻完全沒畫任何東西；`layers.warning === 0` 時仍查/烘 `SoftTile`（115–120 行）。
3. **微弱透明尾段**：[PartPainter.ts:34] 與 [MaskRecorder.ts:434] 只擋 `alpha <= 0`，未設低門檻（如 `< 0.02`）。
4. **同格重複危害與障礙物底層**：[GridRenderStrategy.ts:112-123] 沒對同格實心不透明障礙物底下的地格底色／液面剔除；[hazard_visuals.ts:40-87] 每格 6–10 筆不同圖/混合直接切出 702 段。
5. **地塊 Early-Z 與隱藏側面**：[Render3D.ts:256] 先地塊後單位，無法靠 40 隻單位 Early-Z 跳過 [TerrainShading.ts:149-163] 的 Voronoi 裂紋片元運算；且 [TerrainMesh.ts:130-140] 永遠畫滿 6 面，含與同高/更高鄰格完全貼死的側面。

---

### 5. Three.js r187 / WebGL2 成熟現成作法

- **合批與去切段（內建）**：`THREE.InstancedMesh`＋`InstancedBufferAttribute`（把 `HAZARD`/粒子/橋四邊形併成少數 draw call）；`THREE.BatchedMesh`（WebGL2 `WEBGL_multi_draw`，多幾何共材質）；`THREE.DataArrayTexture`（WebGL2 `sampler2DArray`）或圖集消滅換貼圖切段；`THREE.UniformsGroup`（UBO）消滅每段重傳 uniform。
- **格子資料開關（內建）**：`THREE.DataTexture`（`NearestFilter`），直接上傳既有的 `Uint8Array` 表（[GroundPriority.ts:55]），地塊著色器以格子索引 `texelFetch`。
- **壓縮貼圖（內建＋專案已裝套件）**：`three/addons/loaders/KTX2Loader.js`＋`Basis Universal`（專案 `package.json` 已有 `@gltf-transform/core` / `extensions`，建置期轉 `.ktx2`，iOS 走硬體 ASTC）。
- **後製減負（專案已用）**：`pmndrs/postprocessing` 的 `BloomEffect` 調整 `resolutionScale` 壓縮 mip RT 記憶體與填充率。
- **換頁釋放（WebGL 標準）**：`WEBGL_lose_context` 擴充搭配 `renderer.dispose()`、`composer.dispose()` 與 canvas 歸零。
- **粒子系統（未來可選）**：`three.quarks`（成熟 Three.js GPU/instanced 粒子套件，是否取代自寫 VFX 視規則相容性決定）。

---

### 6. 建議順序、取捨與可跑驗收

**不做**：主席的 A「全預載＋取消淘汰」與 C「俯視地面 RT」。改為：

1. **① 閃退止血＋常駐壓降（強化版 B＋修漏＋輕量首開讀取罩）**
   - `pagehide` 釋放 GL context、`composer`/`renderer` 與全部 2D 快取畫布；`BridgeTextures.endFrame` 排除零件圖；拆開 `UnitAuraPainter.resolve` 避免普通施法烘奧義大圖；單位圖集轉 KTX2（或上傳後釋放 CPU `ImageBitmap`）；`index.html` 加首開靜態遮罩等 `whenWorldReady`（換場不出現）。
   - **驗收**：iPhone `?r3d=1&bench=reload` 6 輪 0 閃退／0 context lost；`npm run r3d:load-check`、`npm run perf:mem` 常駐貼圖＋畫布降 ≥40%；`npm run lint && npm test && npm run build`。
2. **② 橋合批＋剔除＋法陣著色器化（取代 C，先吃掉最大效能瓶頸）**
   - `BridgeGeometry` 改「先 `cropToClip` 再切段」並剔除 `alpha < 0.02`；靜態零件打包建置期圖集／`DataArrayTexture` 並將 `HAZARD`/粒子/貼地四邊形改為 `InstancedMesh`（每混合 1–2 draw call，clip 走 instance 屬性而非重傳 uniform）；`magicCircle` 改片段著色器（懸空版維持單張水平 quad 走深度測試）。
   - **驗收**：`npm run r3d:drape-clip`、`npm run r3d:drape-check`、`npm run r3d:hazard-check`、`npm run r3d:hazard-order` 全綠；`npm run r3d:bench-gate:worst` draw calls ≤ 140、iPhone u40ult 穩態 FPS ≥ 50。
3. **③ D（格子開關 `DataTexture`）＋ E 液面著色器化**
   - `GroundPriority`＋施法色＋危害液面寫進 `DataTexture`，由地塊 `TOP`＋`RIM` 著色器直接畫，淘汰 `TILE_OVERLAY`、`OVERLAY` 與 15.6 MB `TerrainLoopAtlas` 液面圖集。
   - **驗收**：`npm run r3d:shots` 對圖過關、`npm run perf:canvas-workset` 液面快取歸零、`npm run r3d:bench-gate:worst` capture 耗時再降。

---

### 7. 這份提案最大的錯誤與遺漏

1. **最大錯誤（治病反加病）**：把「載入尖峰＋重載殘留＋300 MB 常駐」誤解成要「全量預載並取消淘汰（A）」，直接讓常駐記憶體更逼近 iOS jetsam 上限；又忽略「全在 reload 後閃退」這個最強證據。
2. **最大遺漏（打錯瓶頸）**：[measure-cpu-breakdown.md:60-61] 已明示主瓶頸是 **2,471 段的材質切段＋47% uniform 上傳** 與 **55% `MaskRecorder` 攔截**，且 `HAZARD` 四邊形比 `DRAPE` 還多；提案卻去造一個會弄壞懸空環、格線、層序與混合的地面 RT 輪子（C），漏掉真正一箭雙鵰的根解：**壓縮/圖集化（降記憶體＋消切段）＋ `InstancedMesh` 合批＋ `pagehide` 完整清 2D/GL 資源**。

