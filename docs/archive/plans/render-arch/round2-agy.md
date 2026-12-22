# 第二輪：agy／Gemini 4 Neon high

## 0. 我撤回或更正的第一輪說法

1. **Safari 27 內建 Safari MCP Server（更正適用範圍）**：查證屬實（WebKit 官方公告，2026-07-01，https://webkit.org/blog/18136/introducing-the-safari-mcp-server-for-web-developers/ ），隨 STP 247／Safari 27 推出；但它是透過 macOS `/usr/bin/safaridriver --mcp` 運作，僅能控制 macOS 桌機 Safari，**無法直接連線 iOS iPhone Safari**（且本機為 Windows）。撤回「可直接消除 iPhone Safari 盲測」的推論。
2. **`three`／`three/webgpu` 143／237 KB gz（更正來源屬性）**：查證精確數值（652,365／143,089 B vs 1,023,136／236,780 B）出自第三方專案 `codepawl/crucible` 的 `webgpu-decision.md`（日期不明），非 Three.js 官方數據或本專案實測；降級為參考值，正式體積以 M0 Vite 建置為準。
3. **PlayCanvas 2.23 CPU 幀時 3.8×（保留並加註限制）**：查證屬實，出自 PlayCanvas Engine v2.23.0 發布說明（2026-10-01，https://github.com/playcanvas/engine/releases/tag/v2.23.0 ），惟屬官方宣稱相較自家 v2.22 的「最高倍數」，非跨引擎實測。
4. **`hex-map-wfc` 手機穩跑 60 FPS（加註未獨立驗證）**：`https://github.com/felixturner/hex-map-wfc`（F7，2026-03-10 更新）README 確有此宣稱（~38 draw calls），但未揭露手機型號、iOS 版本與發熱久測，且屬靜態地形無 40 隻骨架單位，不得視為我方 iPhone 效能保證。
5. **更正 D3 對 Three.js 叢集光的說法**：第一輪誤稱 Three.js 缺叢集光；依 F6，r185 已於 `WebGPURenderer` 新增 `ClusteredLighting`、r187 補 WebGL2 退路。

---

## 1. 逐條表態 C1～C6

- **C1（D1）：修改後同意**
  - **理由**：F1（每隻 5.7–7.0k 面、41 骨、1 材質、1 貼圖、76 動作）與 F3 對照板證實全 3D 是唯一同時拿到真陰影、接觸遮蔽與吃光霧的路線；認同 F10 的單一轉接模組契約。但 F1 顯示原始 glb 有 12–15 個子網格，未合併直接進 M0 會讓 40 隻膨脹為約 1,000 draw calls 導致假失敗。
  - **修改文字**：補上「M0 單位須先離線依同材質合併為單一 `SkinnedMesh`（1 primitive／隻）；若 40 隻不過關改走骨骼貼圖 instancing，須依選定後端對應實作（WebGPU 用 storage buffer，WebGL2 用 DataTexture／VAT）。」

- **C2（D2、D3）：修改後同意**
  - **理由**：被 **F4（WebGPURenderer CPU 2× 與首幀 5–10× 成本）、F5（iOS 26.0–26.3 WebGPU 閃爍當機）與 F9（測試機 iOS 未知）** 說服，撤回第一輪「預設直上 WebGPURenderer」的立場，改以 WebGL2 為基線並由 M0 三組實測定案。但現行錄取條件只看穩態幀時與 10 分鐘無裝置遺失，漏了首幀編譯卡頓與 `forceWebGL: true` 退路相容性。
  - **修改文字**：將 `WebGPURenderer` 錄取條件改為「在目標 iPhone 上穩態幀時不輸 `WebGLRenderer` 超過 10%、換場／首幀編譯（含 `compileAsync`）不超門檻、連切場景 10 次與切背景回前景 3 次無裝置遺失，**且其 WebGL2 退路（`forceWebGL: true`）亦通過同套穩定與最低幀率門檻**，才採 `WebGPURenderer`＋TSL；否則採 `WebGLRenderer`＋`pmndrs/postprocessing`。」

- **C3（D4）：修改後同意**
  - **理由**：認同光源架構與 M0 並排盲評「卡通色帶 vs 風格化 PBR」。但 3D 描邊（反轉殼雙倍 draw call，或 `ToonOutlinePassNode` 限 WebGPURenderer 且增全螢幕通道）成本高且小尺寸易髒，不應預設綁死；另缺陰影更新頻率與解析度規格。
  - **修改文字**：補上「主光陰影圖手機 1024²、桌機 2048²，動態期每 2 幀更新、靜止按需更新（不用 r186 已移之 `PCFSoftShadowMap`）；M0 盲評中卡通色帶與風格化 PBR 平權對照，兩者皆配陣營輪廓光與最低受光，3D 描邊另設開關單獨量測成本。」

- **C4（D5）：修改後同意**
  - **理由**：被 Codex 的 DPR 3 半浮點頻寬／記憶體估算（單張 RGBA16F 約 23 MiB）與 Fable 的手機 AO 耗時風險說服，改為手機不預設螢幕空間遮蔽、地塊先烘頂點接觸遮蔽。但須堵住動態解析度重建 RenderTarget 觸發 iOS 記憶體尖峰的坑。
  - **修改文字**：補上「戰場景深預設關閉；半浮點（RGBA16F）須實測附件與混合能力，失敗退 RGBA8＋自發光門檻；動態解析度採預配上限（DPR ≤ 2，M0 同量 1.5 與 2.0）之固定 RenderTarget 搭 viewport 縮放與遲滯，禁止執行期反覆重建 RT。」

- **C5（D7）：修改後同意**
  - **理由**：被 **F1（KayKit 單張小貼圖）** 說服，撤回第一輪「全面 KTX2 優先」，不把 KTX2 當 M0 前提；認同 HUD 先走瀏覽器合成之透明 2D 畫布。但須防止 2D 畫布仍跑 DPR 3 或沿用 `GlowTextCache` 吃記憶體。
  - **修改文字**：補上「透明 2D HUD 畫布手機端同步限 DPR ≤ 2 並移除 `GlowTextCache` 離屏快取；新增常駐棘輪檢查，**渲染迴圈每幀 `Canvas 2D → GPU 貼圖` 上傳必須為 0 次、0 B**。」

- **C6（D8）：修改後同意**
  - **理由**：堅決支持平行新建＋旗標切換＋淘汰長期 Canvas 2D 退路，避免雙渲染器維護債與跨畫布排序回潮。惟須補齊 iOS 常見的 GPU 上下文遺失復原契約。
  - **修改文字**：補上「實作 `webglcontextlost`／WebGPU `device.lost` 復原流程：依資產清單重建 GPU 資源並無縫接回模擬 tick，納入 M0 背景回前景必測項。」

---

## 2. 候選共識沒涵蓋、你認為開案書一定要寫的

1. **統一 M0 過關量化門檻與避坑項**：明訂 40 隻單位穩態 ≥ 45 FPS（p95 ≤ 25 ms）、連續 10 分鐘發熱後 1% low ≥ 30 FPS、換群系 ≥ 10 次＋切背景回前景 ≥ 3 次零重載、自有 GPU 資源估算常駐 ≤ 128 MiB／峰值 ≤ 192 MiB、記錄 iOS 版本與熱態；且**禁止設 `powerPreference: 'high-performance'`**（避開 WebKit bug 276959 iOS 掉幀陷阱）。
2. **首屏 JS 體積預算重訂與非同步分包**：現有 257.5 kB entry gzip 必被 Three.js 衝破；須規定核心模擬＋UI 維持輕量入口，3D 渲染器與解碼器（meshopt／未來 KTX2）採 async chunk 延遲載入，分訂入口與首戰可操作兩組預算。
3. **被遮擋單位剪影與 3D 射線選格契約**：改真 3D 深度後，高地與樹冠會擋住單位，須明訂 `GreaterDepth` 透視剪影通道及 3D 射線點擊對接 `tapIntent.ts` 的固定種子回放驗收。
4. **D6 特效接管細則**：明訂 `PartBakers` 離線烘焙採「灰階／遮罩圖集（≤ 1–2 張 2048²）＋著色器上色」控記憶體；3 處 `overlay`/`soft-light` 混合改等價近似；發光粒子與光池共用 `PartSpec.partLight` SSOT。
5. **五群系 3D 地塊來源與亮度拍板**：非森林四群系採程序六角柱（含類 Cinderwatch 剖面岩層與裂縫自發光）配單一群系材質／光照表；M0 內建明亮／黃昏／偏暗三檔預設供使用者現場拍板（呼應 F8）。

---

## 3. 殘留異議

1. **反對 C3 預設偏向「卡通色帶＋3D 描邊」**：從 F3 對照板可見，Cinderwatch 的立體感與統一感來自風格化 PBR 自然吃進方向光、點光與環境色；3D 描邊額外耗 draw call／全螢幕 pass 且小螢幕易雜亂。要求開案書將「卡通色帶」與「風格化 PBR」平權送進 M0 盲評，不預先假定前者為預設。
2. **若 C2 不補「編譯卡頓門檻」與「`forceWebGL: true` 退路同測」則反對原條文**：僅憑單台 iPhone 的穩態幀時差距 ≤ 10% 就選 `WebGPURenderer`，會漏掉 F4 的 5–10× 首幀卡頓與非 WebGPU 裝置退路風險。
3. **堅決反對 Codex（D8）保留低階 Canvas 2D 世界退路與舊世界內逐塊替換**：2026 年無 WebGL2 屬極端環境，長期維護雙世界渲染器代價遠大於收益。

---

## 4. 對另外兩方報告裡你認為錯的或沒根據的說法

### 對 Fable（`research-fable.md`）
1. **D4（L76）與 D3／F6 自我矛盾**：D3 選 `WebGLRenderer`，D4 卻寫光池不夠時「改用 r187 的叢集光退路」（§3 #1 亦同）。查證 Three.js `ClusteredLighting` 屬 `WebGPURenderer`＋TSL 專屬（`renderer.lighting = new ClusteredLighting(...)`），其 r187 WebGL2 退路是指 `WebGPURenderer` 內部的 WebGLBackend，**`WebGLRenderer` 完全不能用**（見 F6 與 `threejs.org` 文件）。
2. **用 F4（4,000 個獨立網格）直接外推本作 `WebGPURenderer` CPU 慢 2 倍過於武斷**：本作地形走 `BatchedMesh`／`InstancedMesh` 加 40 隻單網格單位僅 ~50–100 draw calls，與 4,000 網格量級不同，且 F4 測於 r183.2（2026-05-29）。可當風險警示，不能當結論。
3. **D1（L43）以純三角形數（26 萬 vs 29–37 萬）類比 Cinderwatch 低估成本**：Cinderwatch 多為靜態／剛體網格，我方 40 隻為 41 骨 `SkinnedMesh` 且原始 glb 含 12–15 子網格（F1），蒙皮與 draw call 成本高於同等面數靜態幾何。
4. **D8（L111）門檻過鬆**：200 draw calls 偏寬、5 分鐘不足以測出 iPhone 熱降頻，且漏掉背景切前景復原。

### 對 Codex（`research-codex.md`）
1. **§1（L18）與 §3 #5 引用無法查證的 WebKit Bug 編號（331130、329399、331190）**：上網查核僅 **Bug 321667** 確有對應之 iOS WebGL shader link／ANGLE 回歸紀錄；331130、329399、331190 在公開 WebKit Bugzilla 皆查無對應條目。以此三案當 §3 採用依據缺乏實據（測試復原本身合理，但引用須撤回）。
2. **D1（L34）對全 3D draw call 估算失準**：假設每隻 2 primitive→40 隻 160 draw calls 未查本地 glb；F1 證實每隻僅 1 材質 1 貼圖，合併後 1 primitive／隻（40 主繪＋分幀陰影，或升骨骼貼圖 instancing 壓至個位數）。反觀其力推的混合路線 (b) 仍要離線烘法線／深度圖、假投影代理與雙通道裁切，維護複雜度未減而畫質上限明顯較低。
3. **D7（L73–74）未量測即強推「KTX2 優先」與「HUD 改 GL quad／字形圖集」屬過早最佳化**：F1 顯示 KayKit 貼圖極小，首期上 KTX2 反增 WASM 解碼成本；重寫全部血條文字進 GL 亦無實機瓶頸證據支持。
4. **D8（L86）保留低階 Canvas 2D 退路與逐塊替換**：前者製造長期雙引擎債，後者在 2D 世界內局部抽換無法乾淨擺脫舊排序與雙畫布合成。

