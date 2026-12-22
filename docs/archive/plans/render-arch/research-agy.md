# 研究報告：agy／Gemini 4 Neon high

## 0. 阻礙

- **上網工具可用**（`search_web` 正常運作），但該工具僅回傳摘要與跳轉連結、無法直接開啟原頁讀全文，故部分第三方文章僅能核對網域／官方倉庫連結與摘要所載日期，查無精確日期者已標註「日期不明」；另有一次針對 `webkit.org` 特定語法查詢回傳空摘要，已改寫查詢並取得結果。
- **依規則未用終端機、未改寫任何檔案**：因此未清點 `C:/Git/_asset_staging/assets3d/` 底下各 `.glb` 的實際面數與骨架數，亦未實跑瀏覽器或 iPhone 實機量測。派工單所列本機文件均已透過檔案工具讀完。

---

## 1. 近半年資料摘要（2026-06～2026-11 為主，含關鍵基線）

| 主題 | 發現 | 網址 | 日期 |
| :--- | :--- | :--- | :--- |
| Three.js r186 | 移除 `PCFSoftShadowMap` 與舊 TSL 匯出（`rangeFog`/`viewportResolution`）；新增跨 WebGL/WebGPU 級聯陰影 `SunLight`、重作 PBR 掠射角能量守恆、內建原生 3D Gaussian Splatting（`GaussianSplat`）、`dispose()` 改非同步。 | https://github.com/mrdoob/three.js/releases | 2026-09-08（0.186.1：2026-09-24） |
| Three.js r187 | 約 80% 改動集中於 `WebGPURenderer` 與 TSL：`compileAsync` 協作讓步並限制並行管線數防卡頓；PMREM 改建於 cube render target；`MeshPhysicalMaterial` 支援 EON 粗糙漫射；修復 `BatchedMesh` 矩陣洩漏與排序錯誤；改善 `three/tsl` tree-shaking。 | https://github.com/mrdoob/three.js/releases | 2026-10-30 |
| Three.js Bundle 與後製 | `three`（`WebGLRenderer`）最小場景約 143 KB gz（652 KB min）；`three/webgpu`（含 WebGL2 退路＋TSL）約 237 KB gz（1,023 KB min，1.6～1.7×）。後製全面改由 `RenderPipeline`（原 `PostProcessing`）＋TSL 節點（Bloom、GTAO）接管，不支援 `ShaderMaterial`、`onBeforeCompile`、`EffectComposer`。 | https://github.com/mrdoob/three.js | 2026-09～2026-10（以 r186/r187 測得） |
| Safari 26／27 與 iOS WebGPU | Safari 26（iOS 26）起預設啟用 WebGPU（底層 Metal）。Safari 27（iOS 27）收錄 525 項修正：補上 WGSL `clip_distances`、修復 `executeBundles()` 搭配間接繪製掉幀與 `maxStorageBuffersInFragmentStage` 上限、新增 `srgb-linear`／`display-p3-linear` 線性色域、開放 iOS `<model>` 元素與內建 Safari MCP Server。 | https://webkit.org/blog/ | Safari 26.0：2025-09-15；Safari 27.0：2026-09-14（專文 2026-09-17） |
| WebGPU 跨平台覆蓋與 iOS 坑 | 2026 全球覆蓋約 89%：Chrome Android（121+，Android 12+）、Safari 26+（含 iOS）、Firefox Windows（141+）與 Apple Silicon macOS 預設開啟；**Firefox Android 與部分舊 iOS／特定 Android GPU 仍未預設啟用**。iOS WebKit 的 `com.apple.WebKit.GPU` 行程對單次大算量、高暫存器／深迴圈著色器與未顯式 `.destroy()` 的緩衝敏感，易觸發 `device_lost`／jetsam 殺頁；WebGPU 外部畫布讀回 bug（294602）至 2026-09 才於 trunk 修正。 | https://bugs.webkit.org/show_bug.cgi?id=294602 ；https://web.dev/ | Bug 294602：2026-09；瀏覽器支援：2026（確切更新日不明） |
| Babylon.js 9.x | 9.0 推出跨 WebGPU 與 WebGL2 的 **Clustered Lighting（Forward+）**；2026-11 推進至 v9.36～v9.38，強化非同步管線建立防掉幀、Meshopt/Draco 無 Worker 時優雅退回主執行緒、GPU 間接子網格繪製。 | https://github.com/BabylonJS/Babylon.js ；https://doc.babylonjs.com/features/features/clusteredLighting | 9.0：2026-03-26；v9.36～9.38：2026-11 |
| PlayCanvas Engine 2.23／2.24 | 2.23 重構渲染器大幅降 CPU 幀時（WebGPU 最高 3.8×、WebGL2 1.4×）並加入內建 Inspector；2.24 新增 `CameraFrame` 後製框架（SMAA、高品質 Bloom、自動曝光）、**AgX／AgX Punchy** 色調映射與動態天空。 | https://github.com/playcanvas/engine/releases | 2.23：2026-10；2.24：2026-11 |
| PixiJS v8 與 `@pixi/3d` | v8（8.18～8.23+）持續補 WebGPU transient MSAA 與 storage texture；官方 `@pixi/3d`（`View3D`、PBR、方向／點／聚光燈與陰影）剛展開 Open Beta（`v0.1.0-beta.x`）。 | https://github.com/pixijs/pixijs/releases ；https://github.com/pixijs/3d/releases | `@pixi/3d` Beta：2026-11-12 |
| 手機批次、骨骼與 VAT | Three.js `BatchedMesh` 可把不同幾何合併為極少 draw call，但 `InstancedMesh`/`BatchedMesh` 原生不支援 `SkinnedMesh` 骨骼蒙皮；行動端大量角色實務採合併單網格減 draw call，或以 **Vertex Animation Texture（VAT）／骨骼矩陣貼圖（VTF）** 進頂點著色器免除 CPU 骨骼計算。 | https://threejs.org/ | 2026（日期不明） |
| KTX2／Basis 與 `gltf-transform` | `gltf-transform` 配 `KHR_texture_basisu`（ETC1S／UASTC+Zstd）＋ Meshopt 為 2026 網頁 3D 標準管線：下載縮 60～80%，執行期由 WASM Worker 轉碼為 iOS 原生 **ASTC**／桌機 **BC7** 壓縮駐留 VRAM，防手機 OOM。 | https://gltf-transform.dev/ | 2026（日期不明） |
| 精靈重打光與八面體替身 | 2D 精靈法線工具（`spritefusion-sprite-normals`）與 WebGPU 深度重打光（`relight-three-js-transformers-js`）、以及 `agargaro/octahedral-impostor`、`sweriko/Horde` 等 TSL 替身方案成熟，但替身主要服務數萬級遠景樹／人群。 | https://github.com/agargaro/octahedral-impostor ；https://github.com/Hugo-Dz/spritefusion-sprite-normals ；https://github.com/radames/relight-three-js-transformers-js | 2026（日期不明） |
| GPU 粒子與特效 | `three.quarks` 提供 `three.quarks/webgpu`（TSL 節點材質與跨後端合批）；`aiira-co/three-particles` 以純 TSL Compute Shader 實作類 Niagara GPU 粒子。 | https://github.com/Alchemist0823/three.quarks ；https://github.com/aiira-co/three-particles | 2026（日期不明） |
| 輕量風格化開源 3D 遊戲定標 | `felixturner/hex-map-wfc` 以 **Three.js WebGPU + TSL + `BatchedMesh` + KayKit Medieval Hexagon** 繪製 4,100 六角格（~38 draw calls），含 GTAO、視錐貼合陰影、水波著色器，桌機與手機穩跑 60 FPS；`gunyakov/three-hex-map` 採分塊 Instancing 與程序格線／岸沫／戰爭迷霧；`chongdashu/threejs-tactics-game` 為 FFT 風格 Three.js 等距戰棋。 | https://github.com/felixturner/hex-map-wfc ；https://github.com/gunyakov/three-hex-map ；https://github.com/chongdashu/threejs-tactics-game | `hex-map-wfc`：2026 年初；其餘日期不明 |

---

## 2. 決策點 D1～D9

### D1：世界的表示法

- **選擇**：**(c) 全 3D 即時**（六角地塊與障礙物走 `BatchedMesh`／`InstancedMesh`；單位用本機 KayKit 3D 網格，首階段合併為單一網格＋共享調色盤貼圖跑輕量 `SkinnedMesh`，若 iPhone 實機 40 隻壓測不達標則升級為 GPU 預烘骨骼矩陣貼圖 VTF／VAT Instancing）。
- **各選項比較**：

| 選項 | 真實互相投影 | 3D 接觸遮蔽（GTAO/SSAO） | 吃光色的 3D 高度霧 | 40 單位 iPhone 成本與維護負擔 |
| :--- | :--- | :--- | :--- | :--- |
| (a) 2D 精靈＋法線／深度圖 | 否（僅偽投射／剪影，無真 3D 自陰影） | 弱（2D 偽深度接縫失真） | 弱（無真世界高度場） | 需多存法線／深度圖集（VRAM 翻倍）；[RenderSpec.ts](file:///C:/Git/Group-Battler-FFT-Final/engine/renderers/RenderSpec.ts) 排序滯後、死區、`GroundDrape` 全得留著。 |
| (b) 混合：3D 地塊障礙＋2D 單位板 | 地形有；單位僅平板投影易斜角變形 | 地形有；單位腳底易深度穿插 | 地形有；單位吃霧不自然 | 單位 draw call 極低（1～2 批），但四向精靈受光與高光仍遜 3D、無法跟鏡頭微調角度。 |
| **(c) 全 3D 即時（本選）** | **有（完整互相投影）** | **有（自然接觸暗影）** | **有（同 Cinderwatch 高度霧）** | 地形＋障礙 ~190 格靠 `BatchedMesh` 僅 ~5～15 draw calls；40 隻單網格 `SkinnedMesh` 約 40 draw calls（含陰影 ≤ 80），升 VTF/VAT 可壓至 ≤ 5 draw calls【推論】；省下現況 485～629 MB 畫布工作集（[canvas-workset.md](file:///C:/Git/Group-Battler-FFT-Final/docs/archive/plans/canvas-workset.md)）。 |

- **理由**：原始 CC0 3D 模型（KayKit Adventurers／Medieval Hexagon／Forest Nature）全在本機；`hex-map-wfc` 已實證同套 KayKit 六角模型在 Three.js `BatchedMesh` 下 4,100 格僅 ~38 draw calls 跑 60 FPS（我們僅 ~170 格，見 [gpu-sprites-survey.md](file:///C:/Git/Group-Battler-FFT-Final/docs/archive/plans/gpu-sprites-survey.md)）。真 3D 深度緩衝一次消滅 2.5D 排序震盪、`GroundDrape` 三色遮罩與 `SilhouetteMask` 離屏挖洞，且同時拿到真陰影、GTAO 與吃光色的霧，視覺上限才能對齊並超越 [cinderwatch.md](file:///C:/Git/_art_study/cinderwatch.md)。
- **主要風險**：(1) KayKit 低面數模型若材質與光調不好容易顯「塑膠玩具感」；(2) 40 隻即時 `SkinnedMesh` 加上陰影通道可能讓手機 CPU 骨骼更新與 draw call 偏緊；(3) 原本 [RenderSpec.ts](file:///C:/Git/Group-Battler-FFT-Final/engine/renderers/RenderSpec.ts) 被遮擋單位的透視剪影需另做一道 `GreaterDepth` 通道。
- **什麼證據會改答案**：iPhone 14 Pro 實機試作頁中，40 隻單位即便導入 VTF/VAT 仍無法穩住 ≥ 45 FPS 或嚴重過熱降頻；或使用者實看 3D 實時打光與現有 Blender 三階賽璐珞並排圖後，偏好 2D 手繪輪廓感，則退回 **(b) 混合**。
- **信心**：**高**（地形／障礙全 3D 為極高；40 單位先單網格 `SkinnedMesh`、視壓測升 VTF/VAT 為中高）。

### D2：圖形 API 基線

- **選擇**：**WebGPU 為主、WebGL2 自動退路**（透過 Three.js `WebGPURenderer`＋TSL 同源雙後端；並於 iPhone 實機試作關卡雙測 WebGPU 與 `?backend=webgl2`，若實機觸發 WebKit WebGPU 驅動崩潰則降為純 WebGL2）。
- **理由**：Safari 26（iOS 26，2025-09）與 Safari 27（iOS 27，2026-09）皆預設開啟 WebGPU，底層直通 Metal，省掉 ANGLE 轉譯層；Three.js r187 約 80% 工程量在 `WebGPURenderer`＋TSL。但目標 iPhone 14 Pro 的 iOS 版本未知，且 Firefox Android／舊機仍未預設開啟 WebGPU，因此**不能只用 WebGPU**。TSL 讓同一份著色器編譯成 WGSL 與 GLSL，避免維護兩套著色器。
- **主要風險**：(1) `three/webgpu` 體積約 237 KB gz（比 `three` 多 ~94 KB）；(2) iOS WebKit WebGPU 遇深迴圈或大緩衝仍有 `device_lost` 風險；(3) TSL 近幾版仍有更名破壞性變動。
- **什麼證據會改答案**：iPhone 14 Pro 實機試作顯示 WebGPU 路徑出現 `device_lost`、著色器編譯卡頓或幀率反不如 `WebGLRenderer`，且 WebGL2 退路效能劣化 > 20%，則改選**只用 WebGL2（`WebGLRenderer`）**。
- **信心**：**中**（技術方向明確，但高度依賴目標 iPhone 實際 iOS 版本與實機壓測）。

### D3：函式庫

- **選擇**：**Three.js（鎖定 `0.187.x`，首選 `WebGPURenderer` + TSL；實機不穩時同版退回 `WebGLRenderer`）**。
- **比較摘要**：

| 方案 | 優點 | 缺點／不選原因 |
| :--- | :--- | :--- |
| **Three.js r187（本選）** | 體積適中（143～237 KB gz）、正交鏡頭／`BatchedMesh`／`SunLight`／`RenderPipeline`／`KTX2Loader` 齊備；Cinderwatch 與 `hex-map-wfc` 同源可直接借鑑；AI 代理語料最多、最容易寫對。 | TSL API 演進快（r186 剛刪舊匯出），需鎖版本並在 repo 附專案內 TSL 規範片段。 |
| Babylon.js 9.38 | 內建跨後端 Clustered Lighting（Forward+）、功能全。 | 體積與引擎侵入性高，易與現有純 TS 模擬層及 React 狀態邊界耦合，AI 產碼穩定度次於 Three.js。 |
| PlayCanvas 2.24 | 2.23/2.24 CPU 效率極佳、內建 AgX `CameraFrame`。 | 生態偏雲端編輯器，純程式碼整合 React+Vite 的社群範例與 AI 代理熟練度明顯較低。 |
| PixiJS 8 + `@pixi/3d` | 2D 精靈極快。 | `@pixi/3d` 2026-11-12 才剛進 v0.1.0 Beta，缺乏 GTAO、吃光霧、自訂 3D 節點生態。 |
| 自寫 WebGL2/WebGPU | 體積最小、零外部抽象。 | glTF 骨骼、陰影、KTX2、後製全自幹與修 iOS 驅動坑，工期暴增數倍。 |

- **主要風險**：Three.js 升級容易帶出 TSL 破壞性變更；前向點光數不及 Babylon 9 的 Clustered Lighting（需靠 D4 光池控制）。
- **什麼證據會改答案**：若戰場實測需要同畫面 > 24 盞同時照亮地表的真實點光且光池切光造成肉眼閃爍，則重新評估 **Babylon.js 9（Clustered Lighting）**；若 D1 退回全 2D 精靈方案則改選 **PixiJS 8**。
- **信心**：**高**。

### D4：光照模型

- **選擇**：**風格化輕量 PBR（`MeshStandardNodeMaterial`＋程序微紋理凹凸／粗糙度調變＋單位陣營色菲涅耳輪廓光 Rim Light）＋三盞基礎環境光＋受控動態光池（手機 6～8 盞、桌機 12 盞）＋單主光分幀陰影**。
- **具體配置**：
  - **基礎光（寫入群系 SSOT 表，沿用 [29-biome.js](file:///C:/Git/_refs/cinderwatch/src/29-biome.js) 設計）**：1 盞 `HemisphereLight`（冷天／深地）＋1 盞主 `DirectionalLight`（唯一常駐投影：桌機 2048²、手機 1024²，陰影視錐緊貼可見戰場並用標準 `PCFShadowMap`，因 r186 已移 `PCFSoftShadowMap`）＋1 盞弱背向 `DirectionalLight`（不投影，保背光層次）＋1 張極小低解析度程序 PMREM（r187 cube-RT，只讓盔甲／武器／冰面吃出高光）。
  - **動態光池（不照抄 Cinderwatch 的 28 盞前向光）**：手機固定 **6～8 盞不投影 `PointLight`**（2 盞場景常駐如熔岩／水晶，4～6 盞給技能／投射物／施法核心）、桌機 **12 盞**（桌機高畫質可選加 1 盞跟焦點的投影聚光燈）。借用 [40-fx.js](file:///C:/Git/_refs/cinderwatch/src/40-fx.js) 的「權重 × 1.35 黏著加權＋淡入淡出」避免切光跳閃，並在 TSL 材質節點裡自訂平滑距離衰減（`1 / (d² + c)` 防中心爆白），**絕不覆寫 `THREE.ShaderChunk` 字串**。
  - **陰影更新**：主平行光每 **2 幀更新一次**（靜止佈陣時按需更新），省半數陰影繪製成本；若有第 2 盞投影燈則採 3 幀輪轉。
  - **特效進場景光**：沿用既有 ADR 0031（`PartSpec.partLight` SSOT），發光粒子／投射物／爆炸生成時自動向光池借用短命點光（平方衰退 `I*(1-t)²`），並同步把光池陣列餵給「吃光色的霧」通道。
- **主要風險**：純 PBR 在極低面數 KayKit 上若缺少邊緣輪廓光，角色容易混進背景；手機 6～8 盞前向點光在同像素疊加時仍需確認片元成本。
- **什麼證據會改答案**：實機測試顯示風格化 PBR 仍不夠像戰棋手繪感（則把漫射端改成柔邊階梯 ramp 混合 PBR 高光）；或手機 6 盞前向點光幀率不足（則降至 4 盞，其餘改用地表投影光貼花）。
- **信心**：**高**。

### D5：後製鏈

- **選擇**：**半浮點（`HalfFloatType`）線性 HDR 管線＋動態解析度（iPhone 鎖 DPR ≤ 2、上限 ~1.2M px，幀時回饋縮放 0.65×～1.0×）**，經 `RenderPipeline` 串接 4 段精簡通道：

| 順序 | 通道 | 桌機（RTX 4070） | iPhone 14 Pro | 取捨理由 |
| :--- | :--- | :--- | :--- | :--- |
| 0 | 主幾何＋AA | 原生解析度＋MSAA 4×（或 SMAA） | DPR≤2 動態解析度＋關 MSAA（末段補 FXAA） | iOS 上高 DPR＋MSAA 頻寬極貴，且妨礙深度直讀。 |
| 1 | 遮蔽＋吃光色的霧（合併單 pass） | 半解析度 GTAO＋高度指數霧（吃前 12 盞光） | 半解析度 6～8 樣本深度 AO（效能檔關，改頂點 AO）＋高度霧（吃前 6 盞光） | 仿 [20-post.js](file:///C:/Git/_refs/cinderwatch/src/20-post.js) 合併減一次全螢幕讀寫；霧壓在低處與崖邊，不糊棋盤。 |
| 2 | 高門檻泛光（Bloom） | 1/2 → 1/4 → 1/8 降採樣模糊，門檻 ~1.5 | 1/2 → 1/4 降採樣模糊，門檻 ~1.6 | 僅讓 HDR 自發光特效、法陣與核心過門檻，地形與單位不發糊。 |
| 3 | 合成（色調映射＋調色） | 曝光 → **AgX** → 群系冷暗暖亮分離調色＋輕暈影 → sRGB | 同左（省去抖色與重顆粒） | **AgX** 高光保色優於 ACES；**關閉戰場景深（DoF）**以保戰棋清晰度（僅勝利結算做廉價降採樣模糊）。 |

- **主要風險**：半解析度 AO 在細小角色邊緣可能出現光暈（需雙邊濾波或深度權重收斂）；動態解析度若無遲滯閾值會頻繁重建 RenderTarget 觸發 iOS 記憶體尖峰（解法：預配固定最大 RT，改用 viewport 子區域縮放！）。
- **什麼證據會改答案**：iPhone 實測半解析度 AO 仍吃 > 3 ms 或造成明顯鋸齒，則手機預設改「離線頂點 AO＋腳底軟影」並把全機預算留給泛光與霧。
- **信心**：**高**。

### D6：特效管線

- **選擇**：**混用三層架構，完整保留現有 150 招資料驅動序列（`SequenceSystem`、`data/vfx/**`、`HitCadence`），全面替換底層渲染承載**：
  1. **零件離線烘焙圖集（立即接管 150 招）**：把 [PartBakers.ts](file:///C:/Git/Group-Battler-FFT-Final/engine/renderers/vfxparts/PartBakers.ts) 的基礎零件形狀改成**建置期離線烘焙工具**，產出 1～2 張 2048² 單色／遮罩圖集（壓為 KTX2）＋UV 清單；執行期零 Canvas 2D 烘焙（直接消滅 [canvas-workset.md](file:///C:/Git/Group-Battler-FFT-Final/docs/archive/plans/canvas-workset.md) 手機上 283 MB 的 `VFXPartStore`）。繪製改用 **3 個 GPU Instanced 批次**（HDR 加法粒子批、受光 Alpha 煙塵批、光束線段批，結構同 [40-fx.js](file:///C:/Git/_refs/cinderwatch/src/40-fx.js) `SpriteBatch`/`SegBatch`），靠實例屬性帶入 HDR 色彩乘數、旋轉、貼地／面向鏡頭旗標。
  2. **貼地法陣／震波／AOE 預警**：淘汰 `GroundDrape`（130～665 MB）與三色六角遮罩，改為 **3D 地形貼合貼花批次（`DecalBatch` 或深度緩衝投影貼花著色器）**，自然跨高低差並被高地與單位遮擋。
  3. **漸進升級高頻與奧義招**：把火焰、電弧、能量波、天氣改寫為程序雜訊 TSL 片元著色器；WebGPU 路徑可用 TSL `instancedArray`＋`compute()` 跑大量餘燼／火花，WebGL2 退回 CPU 精簡粒子池寫入動態實例緩衝。
- **主要風險**：舊系統少數 `blend: 'overlay'`／`'soft-light'`（共 3 處，見 [gpu-sprites-survey.md](file:///C:/Git/Group-Battler-FFT-Final/docs/archive/plans/gpu-sprites-survey.md) §3.1）在標準前向混合不可直接做，需近似為 `screen`/`additive` 調整參數。
- **什麼證據會改答案**：若離線烘焙所有量化變體導致圖集超過 2 張 2048²，則改為「基礎灰階形狀圖集（≤ 1 張 2048²）＋片元著色器動態上色／扭曲」，不逐色烘焙。
- **信心**：**高**。

### D7：素材管線與介面分層

- **選擇**：
  - **模型與貼圖打包**：離線建置腳本採 **`gltf-transform`** 做網格合併、去重、頂點量化＋**Meshopt** 幾何壓縮（行動端解壓極快且 WASM 體積小），所有靜態貼圖（地形、角色調色盤、特效零件圖集、狀態圖示）壓成 **KTX2（Basis Universal UASTC/ETC1S）**，執行期由 `KTX2Loader`（WASM Worker）直轉 iPhone **ASTC**／桌機 **BC7** 以 `compressedTexImage2D` 上傳。按群系與登場職業分包按需載入，切換群系時顯式 `.dispose()` 釋放舊幾何與貼圖。
  - **零每幀「2D 畫布 → 貼圖」保證**：對應 [canvas-workset.md](file:///C:/Git/Group-Battler-FFT-Final/docs/archive/plans/canvas-workset.md) 全部清單歸零——`TerrainBlockCache`→3D `BatchedMesh`；`GroundDrape`→3D 貼花；`VFXPartStore`→離線 KTX2 圖集；`SpriteAtlasStore`/`PoisonMaterialStore` 的 `getImageData` 換色→片元著色器陣營染色／受擊 `aFlash`／中毒色調；背景動態層→3D 天空與全螢幕著色器。測試中加入棘輪斷言：**渲染迴圈內禁止任何 `texImage2D(canvas)` / `copyExternalImageToTexture(canvas)` 呼叫**。
  - **血條、傷害數字、文字分層**：**獨立透明 2D HUD Canvas 疊在 WebGL/WebGPU Canvas 上方（僅由瀏覽器合成器疊合、絕不上傳給 GPU）**＋既有 React DOM 視窗層。透過 3D 相機投影把單位錨點轉螢幕座標，直接複用現有 `HUDRenderer`/`BarPainter`/`TextPainter`（但移除 `GlowTextCache` 龐大暫存畫布，改簡單描邊）。若實機量測顯示 iPhone DPR 3 下這張疊加 2D 畫布仍佔過多合成記憶體，二期再把血條與數字遷入 WebGL 末段 UI 通道（預烘數字圖集＋instanced quads）。
- **主要風險**：多一個全螢幕透明 2D HUD 畫布在 iPhone DPR 3 約占 ~12 MB 合成緩衝（若降到 DPR 2 則 ~5 MB）；Meshopt/KTX2 WASM 解碼器約增 ~150–250 KB 非首屏靜態資產（可由 GitHub Pages 快取）。
- **什麼證據會改答案**：iPhone 實機開雙畫布合成造成明顯掉幀或記憶體異常升高，則直接於 M1 將血條與傷害數字改為 GPU 末段通道（SDF／預烘數字圖集）。
- **信心**：**高**。

### D8：遷移策略與 iPhone 關卡

- **選擇**：**平行新建 3D 表現層（整體替換渲染器，模擬層零改動）＋前置 iPhone 實機試作關卡（M0）；不保留舊 Canvas 2D 世界退路**。
- **理由**：模擬層與表現層已由 `LayerBoundary.test.ts` 嚴格解耦；逐 painter 混抽會讓 2D 與 3D 並存並重蹈「跨畫布讀回＋雙排序」覆轍。分四階段：**M0（獨立 `?proto=3d` 試作頁過關）→ M1（3D 地形／障礙／單位／鏡頭／射線點擊＋2D HUD 疊層）→ M2（光照／後製／150 招特效與貼花接管）→ M3（5 群系驗收、重錄保真基準、移除舊 Canvas 2D 世界與 `LightingPass`）**。
- **第一個 iPhone 14 Pro 實機試作頁（M0）內容與過關門檻**：
  - **必放內容**：180 格高低差六角地形＋20 障礙物（KayKit `BatchedMesh`＋KTX2）、**40 隻** KayKit 單位循環動作（附 `SkinnedMesh` vs VTF/VAT 切換開關）、主投影月光 1024²＋6 盞動態點光、半浮點後製（半解析度 AO＋吃光霧＋Bloom＋AgX＋動態解析度）、150 顆 HDR 粒子＋10 貼地貼花＋透明 2D HUD 畫 40 條血條與飄字、**連續切換 5 群系 10 次壓測鈕**、以及 `?backend=webgl2` 強制切換鈕。
  - **過關數字（iPhone 14 Pro Safari，WebGPU 與 WebGL2 兩條路徑皆測）**：
    - 穩態 **≥ 55 FPS**（P1 ≥ 45 FPS）、單幀峰值 **< 50 ms**（換場景首幀 < 300 ms）。
    - 估算 GPU 資源（貼圖＋幾何＋RT）**< 120 MB**；連切場景 10 次＋跑 10 分鐘 **0 崩潰／0 `device_lost`／0 分頁重載**。
    - 全幀（含陰影）**≤ 80 draw calls**（採 VTF/VAT 時 ≤ 35 draw calls）。
    - 首屏 JS 預算重訂為「核心邏輯＋UI 維持輕量、3D 渲染器獨立 async chunk 延遲載入（目標 ≤ 280 KB gz）」。
- **WebGL2／WebGPU 都拿不到時**：不維護第二套 Canvas 2D 世界引擎（2026 WebGL2 覆蓋已極高，維護雙引擎成本過高）；僅呈現清晰的「需要硬體圖形加速」降級提示畫面與重試按鈕。
- **主要風險**：M1～M2 期間新舊渲染器並行存在於分支，需嚴控不跨改模擬層檔案避免合併衝突；`tests/CoordinateProtocol.test.ts` 與 `perf:fidelity` 基準需在 M3 同步改寫與重錄。
- **什麼證據會改答案**：若企業／嵌入環境回報有顯著比例使用者無 WebGL2，才考慮留極簡 2D 示意盤面；否則堅決淘汰舊 2D 世界。
- **信心**：**高**。

### D9：美術方向（給使用者決定用的建議）

- **明暗與冷暖方向建議：「暮色微縮劇場調（Atmospheric Dusk，中暗底＋強點光爆發）」而非 Cinderwatch 的「七成全黑深夜」**：
  - **戰棋可讀性底線**：不能讓未受火光照亮的棋盤黑到看不出高低階梯、障礙邊界與待命單位。建議採三層明度分離：
    1. **地形與障礙（背景，明度 20%～40%、低彩度冷／中性暮色）**：把現況全亮白天壓暗 1.5～2 檔並大幅降彩度，根治 [group-battler-fft.md](file:///C:/Git/_art_study/group-battler-fft.md) 點出的「森林地塊草樹全同高彩綠、沙漠岩柱亮過單位」。五群系各有暮色基調（森林暮綠藍影、冰原極光冷青、沙漠紫藍暮空配暗暖砂、熔岩黑曜配裂縫橘紅自發光、虛空深靛配青紫微光），搭配低處淡淡吃光色薄霧拉開高低差。
    2. **單位（焦點，明度 55%～80%、明確立體受光＋陣營輪廓光）**：單位吃較高的主光＋陣營色菲涅耳輪廓光（藍／紅），搭配簡潔自發光六角棋座與接觸 AO，在暮色棋盤上像微縮模型被聚光燈打亮一樣一眼辨識陣營與職業。
    3. **特效與戰鬥高潮（主角光，HDR > 1.5、高彩爆發）**：平常戰場克制收斂，施法、彈道與奧義命中時以點光瞬間點亮周圍 2～3 格地形與霧氣、觸發高門檻泛光——完整繼承 Cinderwatch「光是主角」的戲劇張力，同時守住戰棋可讀性。
- **推薦兩個外部開源視覺定標（補 Cinderwatch 之外）**：

| 定標 | 連結 | 看它哪一點 | 哪些不能搬 |
| :--- | :--- | :--- | :--- |
| **1. `hex-map-wfc`（Hex Map Toy，Felix Turner）** | https://github.com/felixturner/hex-map-wfc （2026 年初） | **直接用本機同套 KayKit Medieval Hexagon**＋Three.js WebGPU／TSL／`BatchedMesh`（4,100 格 ~38 draw calls、手機 60 FPS）、視錐貼合動態陰影、GTAO 接觸遮蔽、TSL 水面波紋與微縮模型質感。 | 強移軸景深（DoF）會糊掉戰棋遠近格；日光全彩調色盤偏亮、不利技能光效突出；WFC 大島生成不需搬。 |
| **2. `three-hex-map`（gunyakov）** | https://github.com/gunyakov/three-hex-map （日期不明） | 策略戰棋六角格的**可讀性著色器**：分塊 Instancing、片元程序畫清晰六角格線、不同地表交界過渡、動態水紋岸沫與多階迷霧，原生對應低面數六角套件（`TilesStyle`）。 | 屬明亮 4X 大地圖風格，缺少戰鬥動態點光、HDR 泛光、冷暖戲劇對比與角色動畫；氛圍打光仍應對標 Cinderwatch。 |

- **主要風險**：使用者若更愛極致明亮的傳統日式奇幻（如原作白天感）或更愛 Cinderwatch 極暗夜戰，兩端都會影響群系參數表與棋座亮度；應在 M0 試作頁放 3 檔亮度預設（白天／暮色劇場／深夜）給使用者現場拍板。
- **什麼證據會改答案**：使用者在 M0 實機對照三檔明暗後直接指定偏好極暗或偏亮，即調整群系表曝光與環境光（架構不動）。
- **信心**：**高**。

---

## 3. 最值得採用的五項（2026-06～2026-11）

1. **Three.js r187 `compileAsync` 協作編譯＋`BatchedMesh` 修復＋Cube-RT PMREM＋TSL Tree-shaking**（2026-10-30，https://github.com/mrdoob/three.js/releases ）：直接解決換場景首幀編譯卡頓、改善低面數金屬高光反射品質，並消除長期運行下 `BatchedMesh` 的矩陣記憶體洩漏。
2. **Three.js r186 `SunLight`（跨 WebGL/WebGPU 級聯陰影）與 PBR 掠射角能量守恆重作**（2026-09-08，https://github.com/mrdoob/three.js/releases ）：讓等距鏡頭大幅縮放平移時陰影仍銳利，且讓風格化 PBR 在低面數盔甲／石塊邊緣呈現更乾淨的高光過渡。
3. **Safari 27（iOS 27）WebGPU 穩定性修補、WGSL `clip_distances` 與預定義線性色域**（2026-09-14／2026-09-17，https://webkit.org/blog/ ）：修復 iOS 端間接繪製掉幀與資源上限問題，並可用硬體 `clip_distances` 取代昂貴片元 `discard` 處理地形切面與液面。
4. **Safari 27 內建 Safari MCP Server**（2026-09-17，https://webkit.org/blog/ ）：讓本機開發代理可直接連線 Safari 讀取 Console、網路與狀態，大幅降低過去難以在 Safari 追查渲染與記憶體問題的盲測成本。
5. **WebKit Bug 294602 修正（WebGPU 外部圖像去讀回）搭配 `gltf-transform`＋KTX2／ASTC 零讀回貼圖管線**（Bug 294602：2026-09，https://bugs.webkit.org/show_bug.cgi?id=294602 ；https://gltf-transform.dev/ ）：從架構上徹底避開 WebKit 跨行程 CPU 讀回，並把手機貼圖 VRAM 壓至原本 1/4～1/8。

---

## 4. 查了但不用的

| 技術／方案 | 不採用理由（一句） |
| :--- | :--- |
| **PixiJS 8 ＋ `@pixi/3d`** | 2026-11-12 才剛進 v0.1.0 Open Beta，缺成熟 3D 後製（GTAO／吃光霧）與自訂節點生態。 |
| **Babylon.js 9.38（Clustered Lighting）** | 引擎體積與場景管理侵入性過重，與純 TS 模擬層整合成本及 AI 代理產碼風險均高於 Three.js。 |
| **PlayCanvas Engine 2.24** | 生態以雲端編輯器為中心，純程式碼接進 React＋Vite 的社群範本與 AI 代理熟練度明顯偏低。 |
| **Three.js r186 原生 3D Gaussian Splatting** | 面向實景掃描重建，VRAM 與動態排序成本過高，不適合需要即時陰影與骨骼動畫的戰棋。 |
| **Safari 27 HTML `<model>` 元素** | 僅適用於網頁單獨嵌入模型預覽，無法整合統一戰場光照、後製與自訂著色器。 |
| **Cinderwatch 28 盞前向點光與覆寫 `THREE.ShaderChunk`** | 28 盞光在手機片元負擔過重，且覆寫內部 GLSL 字串升版易靜默失效、`WebGPURenderer` 亦不支援。 |
| **戰場常駐景深（DoF）、Bayer 28 階抖色與重顆粒** | 會讓戰棋遠近棋格、單位與技能預警發糊，直接傷害戰術判讀清晰度。 |
| **八面體替身（`agargaro/octahedral-impostor`）** | 專治數萬級遠景樹／人群，本專案僅 ~18 障礙與 ≤ 40 近景單位，直接畫低面數 3D 網格更乾淨。 |
| **`THREE.PCFSoftShadowMap` 與舊 `EffectComposer`** | 前者已於 r186 正式移除，後者不相容 `WebGPURenderer` 管線。 |

---

## 5. 我沒有確認的

- **目標 iPhone 14 Pro 的確切 iOS／Safari 版本**（iOS 18、26 或 27 未知）：這直接決定該機走 WebGPU 還是 WebGL2 退路，以及是否已含 Safari 26.x／27.0 的 WebGPU 修補。
- **本機 `C:/Git/_asset_staging/assets3d/` 模型的實際規格**：未清點 KayKit Adventurers 單隻的頂點數、骨骼數、子網格數與現有動作是否完整涵蓋 6 組戰鬥狀態（idle／walk／attack／hit／death／cast）。
- **`WebGPURenderer`（r187）在 iPhone 14 Pro 實機的真實效能與穩定性**：包含 40 隻合併網格 `SkinnedMesh` vs VTF/VAT 的實際 FPS、半解析度 GTAO 毫秒數、連切 10 次場景的 GPU 行程記憶體峰值，以及是否會觸發 WebKit `device_lost`——全部必須由 M0 試作頁實測才能定案。
- **獨立透明 2D HUD 畫布疊在 WebGL/WebGPU 畫布上方於 iPhone DPR 3 下的實際合成開銷**：理論上不觸發 `texImage2D` 讀回，但實際對記憶體與幀時間的影響未經實機量測。
- **部分網路次級文章之完整原文與確切發布日**：受限於搜尋工具僅回傳摘要與跳轉連結，凡無法核對精確頁面的條目皆改標「日期不明」或引用官方倉庫／部落格根頁。

