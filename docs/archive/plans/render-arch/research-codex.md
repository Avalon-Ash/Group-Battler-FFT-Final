# 研究報告：Codex／GPT-6.2 Sol high

## 0. 阻礙

- 已實際搜尋 2026-06 至 2026-11 的資料，並讀取派工單列出的全部檔案。PowerShell 加 `-Encoding UTF8` 後，終端輸出仍有亂碼，且受限模式拒絕設定輸出編碼。改用 Node 唯讀解碼後取得原文。Cinderwatch 的 `git log` 首次遇到擁有者檢查，改用單次 `-c safe.directory=…` 成功讀取，未改 Git 設定。
- Cinderwatch 公開 GitHub、README 與線上版未能由網頁工具取回。相關分析以本機分支 `2363229`（2026-11-25）的四份原始碼及實際檢視的截圖為準。three.js r188 發布頁回傳 404，舊版手冊網址無法取回，已改查官方 renderer API 和發布列表。另有 The Lost Storm 首圖直鏈、Low-Poly Command 提交歷史、three-vat 發布列表無法取回，其專案頁或作者文可讀。Safari 27.2 與其他成功補查的頁面以可讀來源為準。
- 本輪是唯讀研究。未執行參考專案腳本、建置、外部遊戲或 iPhone 試作。下文的關卡數字是提案，實測數字另有標明。

## 1. 近半年資料摘要

| 主題 | 發現 | 網址 | 日期 |
|---|---|---|---|
| three.js | 查得穩定版 r187。`WebGLRenderer` 使用 WebGL2。`WebGPURenderer` 優先 WebGPU，可用自己的 WebGL2 後端。r185 發布紀錄列入 Forward+ 分群打光。r187 新增僅深度的 render target，另有 TSL 型別轉換與陰影更新修正。 | [r185](https://github.com/mrdoob/three.js/releases/tag/r185) · [r187](https://github.com/mrdoob/three.js/releases/tag/r187) · [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) · [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html) · [TSL](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language) | 2026-07-01／10-30／兩份 API 日期不明／06-24 |
| Babylon.js | 查得 9.38.0。改善大氣深度，修正 WebGPU effect 的 pipeline context 釋放，加入選用的 WebGL clip control。官方已有 GPU 粒子與烘焙動畫貼圖文件。 | [9.38.0](https://github.com/BabylonJS/Babylon.js/releases/tag/9.38.0) · [GPU 粒子](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/gpu_particles) · [烘焙動畫](https://doc.babylonjs.com/features/featuresDeepDive/animation/baked_texture_animations) | 2026-11-26／文件日期不明 |
| PlayCanvas | 查得 2.24.3。2.21 加入體積霧與 KTX2 cubemap。2.23 加入 WebGPU 裝置遺失後的資源復原、常駐矩陣儲存緩衝、泛光門檻。 | [2.21.0](https://github.com/playcanvas/engine/releases/tag/v2.21.0) · [2.23.0](https://github.com/playcanvas/engine/releases/tag/v2.23.0) · [2.24.3](https://github.com/playcanvas/engine/releases/tag/v2.24.3) | 2026-07-21／10-01／11-23 |
| PixiJS | 查得 8.23.0。2D renderer 有 WebGL 與 WebGPU 路徑。此版更新 Chrome 155+ HTML-in-Canvas 相容性，並讓 Safari HTMLText 的字型等待可設定。 | [8.23.0](https://github.com/pixijs/pixijs/releases/tag/v8.23.0) · [Renderer 文件](https://pixijs.com/8.x/guides/components/renderers) | 2026-11-11／日期不明 |
| Safari 支援 | iOS 15 的 Safari 已支援 WebGL2，iOS 26.0 加入 WebGPU。Safari 27.0 新增 WGSL `clip_distances` 與線性色彩空間，27.2 有獨立發布紀錄。iPhone 14 Pro 可升級 iOS 27，專案測試機的版本查不到。 | [Safari 15](https://webkit.org/blog/11989/new-webkit-features-in-safari-15/) · [26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) · [27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/) · [27.2](https://webkit.org/blog/18515/webkit-features-for-safari-27-2/) · [相容機型](https://support.apple.com/guide/iphone/iphone-models-compatible-with-ios-27-iphe3fa5df43/27/ios/27) | 2021-10-26／2025-09-15／2026-09-17／10-26／機型頁日期不明 |
| Safari 回歸、上傳與記憶體 | iOS 27 beta 有 WebGL shader link 回歸回報。WebGPU 的 Canvas 上傳修補 9 月進主線。11 月回報連到兩項不同修補，一項是長壽命 texture view 累積記憶體，一項是 GPU 行程退出後拿不到新 adapter。WebKit 工程師曾說明 WebContent 約 1.5 GB 軟限，會隨機型及壓力變動。iPhone 14 Pro 的確切限額及修補交付版本查不到。 | [WebGL 回歸](https://bugs.webkit.org/show_bug.cgi?id=321667) · [Canvas 上傳](https://bugs.webkit.org/show_bug.cgi?id=294602) · [iOS 回報](https://bugs.webkit.org/show_bug.cgi?id=331130) · [記憶體修補](https://bugs.webkit.org/show_bug.cgi?id=329399) · [adapter 修補](https://bugs.webkit.org/show_bug.cgi?id=331190) · [軟限說明](https://bugs.webkit.org/show_bug.cgi?id=277848#c1) | 2026-08-13／09-09／11-11／11-04／11-17／2024-08-09 |
| 低面數畫面、霧與泛光 | Cinderwatch 的低面數場景用冷底暖光、表面高度同時控制凹凸與粗糙度、深度重建遮蔽，以及依局部光染色的高度霧。另一項 Android GLES 3.1 實驗中，mip 泛光在其五個方案中平均幀時間最低。【推論】值得先試少層低解析度泛光，論文時間不能用來估 iPhone。 | [Cinderwatch 拆解](C:/Git/_art_study/cinderwatch.md) · [本機後製原始碼](C:/Git/_refs/cinderwatch/src/20-post.js:242) · [泛光研究](https://etasr.com/index.php/ETASR/article/view/19101) | 2026-11-27／11-25／08 |
| 重打光與遠景代理 | 2D 精靈法線可改變逐像素受光，投影仍需額外遮擋幾何。10 月的 TSL 示範用方向圖集和相鄰視角插值繪大量樹木，作者同時指出高解析度圖集增加 VRAM。卡通描邊有專用 pass，也可只針對選取物做輪廓。 | [Godot 2D 光影](https://docs.godotengine.org/en/latest/tutorials/2d/2d_lights_and_shadows.html) · [方向圖集示範](https://andersonmancini.dev/blog/octahedral-impostors) · [Three 卡通描邊](https://threejs.org/docs/pages/ToonOutlinePassNode.html) | 日期不明／2026-10-11／日期不明 |
| 手機資產與批次 | meshoptimizer 1.3 改進簡化，`Permissive` 模式轉穩定。KTX2/Basis 可依能力轉碼成裝置支援的 GPU 壓縮格式。相同網格與材質可用 instancing。烘焙頂點或骨架動畫能讓實例各自播放，但取樣、圖集尺寸與記憶體也要量。 | [meshoptimizer 1.3](https://github.com/zeux/meshoptimizer/releases/tag/v1.3) · [KTX2 規格](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_texture_basisu) · [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) · [three-vat](https://github.com/MikeFernandez-Pro/three-vat) | 2026-09-25／其餘日期不明 |
| 開源成品 | The Lost Storm 有等距戰鬥、共用地面染光 shader、模擬與渲染分離。Low-Poly Command 有低面數 RTS、選取環、射程環與手機橫向指令介面。兩者可各提供一種可讀性參照，手機效能需另測。 | [The Lost Storm 作者文](https://mergestorm.ai/blog/open-source-threejs-rpg-the-lost-storm) · [Low-Poly Command](https://github.com/yuletan/Low-Poly-Game) | 2026-11-14／日期不明 |

## 2. 決策點 D1～D9

### D1　世界的表示法

**選擇【推論】**　低面數 **3D 地塊與障礙物＋GPU 批繪精靈單位**。既有棋座、朝向與動作先接進新世界。地形和障礙直接進深度與陰影，單位以 alpha cutout 參與遮擋，半透明邊緣另畫。接地影先用代理形狀。法線、相對深度只先替一組角色離線烘焙，檢驗近景和特效染光。

| 選項 | 影子、遮蔽、帶光色的霧 | iPhone 上 40 單位的代價 |
|---|---|---|
| 全 2D GPU | 法線重打光、深度圖或代理可做遮蔽與霧，投影仍需形狀代理，交疊處較依賴素材一致性。 | 四邊形便宜。透明重疊、跨圖集頁及多張法線／深度圖會增加頻寬與常駐量。 |
| 混合 | 3D 環境有真實深度與日影，可讓低霧帶局部光色。單位接地影穩定，近景要驗證紙片感與代理影的落差。 | 單位批次按圖集頁、材質及必要的透明順序拆分。靜態地形按區塊實例化或合併。 |
| 全 3D | 遮擋、跨物件投影、霧和鏡頭特寫最自然。 | 多材質和投影會乘上繪製次數。例如每隻兩個 primitive、主畫面與陰影各一趟，40 隻就可達 160 次單位 draw。骨架混合、頂點運算和 LOD 另計。 |
| 其他 | 近景保留少量 3D 單位，遠景用 impostor。 | 兩套素材與播放路徑同時常駐，切換時還要驗證輪廓、姿勢和陣營辨識。先留給遠景植被測。 |

**理由**　混合路線保留現有角色演出，地形同時提供光、霧及前後遮擋共用的幾何基礎。**風險**　原座標已做等距投影，直接當 3D 平面座標會重複投影。由單一表現轉接層對接 `UnitFrame`、`VisualMath`、滑鼠投影與實際幾何，保留足跡排序、被遮剪影及貼地跨高度規則。**改判證據**　全 3D 在 40 人實機持續通過 D8，近景辨識更好，就優先採用。若純 2D 也能通過相同視覺盲評，且顯著降低峰值，改走純 2D。**信心：中。** [RenderSpec（2026-11-29）](C:/Git/Group-Battler-FFT-Final/engine/renderers/RenderSpec.ts:97) · [GPU 精靈盤點（2026-11-28）](C:/Git/Group-Battler-FFT-Final/docs/archive/plans/gpu-sprites-survey.md) · [impostor 示範（2026-10-11）](https://andersonmancini.dev/blog/octahedral-impostors)

### D2　圖形 API 基線

- **選擇【推論】**　首版只用 **WebGL2**。WebGPU 主路＋WebGL2 退路值得用同場 replay 比較。WebGPU 單路需先確認最低 iOS 支援與穩定性。
- **理由、風險**　已知故障鏈可透過 GPU 直畫消除，無須依賴 WebGPU 的 Canvas 上傳修補。WebGL2 仍有 Safari shader、context loss 及 CPU 提交成本風險。WebGPU 雙後端會增加材質、後製與復原的驗證面。**改判證據**　相同畫質下，WebGPU 在目標手機與最低支援 iOS 的長測中，穩定改善 p95 幀時間至少 20%，並實證裝置遺失後可復原或降級。**信心：高。** [ADR 0035（2026-11-29）](C:/Git/Group-Battler-FFT-Final/docs/adr/0035-webgl-world-renderer-direction.md) · [Safari 26（2025-09-15）](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) · [WebGPU 復原修補（2026-11-17）](https://bugs.webkit.org/show_bug.cgi?id=331190)

### D3　函式庫

| 選項 | 判斷【推論】 |
|---|---|
| **three.js r187 `WebGLRenderer`** | 首選。正交相機、instancing、glTF、深度 target 和後製元件都可直接用。把自訂精靈與後製限制在少數 shader，鎖版，避免全域改 `ShaderChunk`。 |
| three.js `WebGPURenderer`＋TSL | 雙後端候選。新功能多，材質與後製有自己的介面，WebGL2 退路要逐項驗收。 |
| Babylon.js | 若烘焙動畫與內建 GPU 粒子成為必要能力，值得做等功能比較。用實際匯入與同場測試驗證體積及整合成本。 |
| PlayCanvas | `CameraFrame` 與裝置復原有直接價值，是雙後端的第二候選。先比較程式整合、載入量與專案自行掌握的繪製順序。 |
| PixiJS／自寫 WebGL2 | 純 2D 路線優先考慮 PixiJS。選混合 3D 後，Pixi 需另補 3D 深度與陰影。自寫能精確控制批次，但載入、打光、著色器升級與復原都得自行維護。 |

**理由、風險**　three.js 能用小型表現轉接層接 React 與既有相機。代理能否可靠維護特殊 shader 和透明排序，須看同一份小任務、同一份驗收的結果。首屏按實際 Vite gzip 比較外殼、preload、首場必載 chunk，另列解碼器與資產。現有 **257.5 kB 是 entry gzip 上限**，把 renderer 延遲匯入仍可能增加首場等待。**改判證據**　另一框架以相同場景和後製顯著降低必載量、幀時間或自訂程式成本，且通過遮擋與復原。**信心：中。** [Three 正交相機](https://threejs.org/docs/pages/OrthographicCamera.html) · [EffectComposer](https://threejs.org/docs/pages/EffectComposer.html)（日期不明） · [Babylon 9.38（2026-11-26）](https://github.com/BabylonJS/Babylon.js/releases/tag/9.38.0) · [PlayCanvas 2.23（2026-10-01）](https://github.com/playcanvas/engine/releases/tag/v2.23.0) · [Pixi 8.23（2026-11-11）](https://github.com/pixijs/pixijs/releases/tag/v8.23.0) · [HANDOFF（2026-11-29）](C:/Git/Group-Battler-FFT-Final/docs/HANDOFF.md:71)

### D4　光照模型

- **選擇【推論】**　每群系一份環境與曝光資料。手機起步用 **1 盞平行主光、1 組半球補光、最多 4 盞無影局部光**。局部光池依事件權重、畫面影響與距離分配，換手有遲滯及淡入淡出。只有主光投影，先試 1024²，場景或投影物變動時更新。靜態期沿用，活動期先試每 2～3 幀更新，換場立即刷新。角色接地影每幀跟腳。
- **理由、風險、改判**　環境用粗糙度與少量高光分材質，角色保留卡通色帶與輪廓，只讓選取、遮擋及關鍵狀態加強描邊。技能發光分成畫面上的 emissive，以及共用同一發光事件的局部照明。光池太少會漏掉同時命中，降頻可能讓快動的障礙陰影滯後。若對照錄影看得出滯後，切成靜態投影＋快速接觸影。若局部無影光穿牆且影響判讀，才試一盞有影聚光。**信心：中。** [Cinderwatch 材質](C:/Git/_refs/cinderwatch/src/10-gfx.js:127) · [光池與陰影](C:/Git/_refs/cinderwatch/src/40-fx.js:10) · [群系表](C:/Git/_refs/cinderwatch/src/29-biome.js:3)（皆 2026-11-25）

### D5　後製鏈

- **選擇【推論】**　地表先烘接觸遮蔽。GPU 主畫面保留線性色彩與深度 → 氣氛合成，按高度與深度加霧，最多取其中 2 盞局部光染霧 → 只對高亮或自發光做 1/2、1/4 解析度泛光 → 曝光、色調映射、冷暖調色 → 視需要做 FXAA，輸出 sRGB 一次 → 疊玩法標示與文字。首版關閉戰場景深及 SSAO，桌機有需要再試半解析度 SSAO，合成於霧前。
- **理由、風險、改判**　實測 `EXT_color_buffer_float`、FBO 完整性及混合結果後才啟用 RGBA16F。失敗走 RGBA8 與獨立 emissive 門檻。世界以有效 DPR 上限 1.5 起步，按持續幀時間分級降低內部尺寸，設遲滯並避免頻繁重配 target。格線與 HUD 保持清晰。以 393×852 計，DPR 3 的一張 RGBA16F 色面約 23 MiB，DPR 1.5 約 5.7 MiB，均未計深度或其他附件。若 FXAA 吃掉細線，改以幾何抗鋸齒處理格線。只有同畫質對照證明景深或 SSAO 帶來可見提升、且手機通過 D8，才啟用。**信心：中。** [Cinderwatch 合成鏈（2026-11-25）](C:/Git/_refs/cinderwatch/src/20-post.js:242) · [行動泛光對照（2026-08）](https://etasr.com/index.php/ETASR/article/view/19101) · [浮點附件規格（日期不明）](https://registry.khronos.org/webgl/extensions/EXT_color_buffer_float/)

### D6　特效管線

- **選擇【推論】**　混用。保留約 150 招的事件、時間、零件 ID 與序列。把有代表性的 `PartBakers` 零件離線烘成圖集，GPU 批繪。環、光束、地表貼花和溶解用參數 shader。純裝飾火星或煙塵才用 GPU 模擬，並可依品質分級減量。玩法預警、附著點、鏡頭效果及回放時間仍由既有資料驅動。
- **理由、風險、改判**　以連續且相容的排序區段成批，保住透明混合、奧義層和附著前後關係。`overlay`、`soft-light` 需讀目的色，先用代表效果比對，再決定局部合成或重新調色。RGB 自發光與 D4 光池共用事件，避免「畫面亮」與「附近被照亮」各有觸發條件。若實機顯示 CPU 粒子更新主導 p95，且 GPU 路徑能重現暫停、跳播和時序，擴大 GPU 模擬。**信心：高。** [PartBakers（2026-11-01）](C:/Git/Group-Battler-FFT-Final/engine/renderers/vfxparts/PartBakers.ts:85) · [混合與裁切盤點（2026-11-28）](C:/Git/Group-Battler-FFT-Final/docs/archive/plans/gpu-sprites-survey.md:108) · [Babylon GPU 粒子（日期不明）](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/gpu_particles)

### D7　素材管線

- **選擇【推論】**　本機 CC0 模型離線整理成 GLB。meshopt 壓幾何與動畫資料，材質少量共用。角色、零件與字形分圖集頁，優先測 KTX2/Basis。低頻色圖先試 ETC1S，透明硬邊與法線先試 UASTC，逐頁檢查實際轉碼格式、mip、色彩空間及壓縮失敗後的成本。共用頁與當前群系先載，限制換場同時持有的頁與解碼暫存，換場後顯式釋放。
- **工作集替換**　地塊快取與障礙改批次網格，草／冰／熔岩改材質動畫或離線循環圖。GroundDrape 改地表投影與 GPU 裁切。VFX 零件、光環、指示圖示由檔案圖集與 shader 畫。單位換色、中毒與殘影由 palette 及 shader 處理。背景與後製使用 GPU target。血條和高頻傷害數字用螢幕層 quad／字形圖集，選單與長文字維持 React DOM。開發期對 GPU 上傳記錄來源型別，**每幀 Canvas 2D → GPU 貼圖為 0 B、0 次**。
- **理由、風險、改判**　現有手機尺寸模擬中，存活畫布估計中位 485 MB、峰值 629 MB，主要來源已可逐項對應。這些是桌機用手機尺寸推算的像素量。若 KTX2 解碼暫存或角色邊緣品質讓個別頁失敗，保留小頁直接載入 RGBA，仍以常駐量、冷載及換場峰值驗收。**信心：高。** [畫布工作集（2026-11-29）](C:/Git/Group-Battler-FFT-Final/docs/archive/plans/canvas-workset.md:118) · [meshoptimizer（2026-09-25）](https://github.com/zeux/meshoptimizer/releases/tag/v1.3) · [GLTFLoader／KTX2Loader（日期不明）](https://threejs.org/docs/pages/GLTFLoader.html) · [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html)

### D8　遷移與 iPhone 關卡

**選擇【推論】**　逐塊替換表現功能，整個世界在同一 GPU canvas 合成。先用獨立靜態試作頁直接上傳圖集，放一張有高低差及前景障礙的真實森林戰場、20 個單位、地表預警、奧義、打光 shader 和縮放平移。加 40 人壓力開關及森林／熔岩切換。通過後依序接地形、角色、玩法標示、VFX 與後製。每段用固定種子及 replay 驗證同 tick 模擬結果、點選格、錨點與剪影。

| 建議關卡 | iPhone 14 Pro Safari 驗收 |
|---|---|
| 20 人標準場 | 熱身後連跑 5 分鐘。中位 FPS ≥45，p95 幀間隔 ≤33.3 ms，p95 draw call ≤90。 |
| 40 人壓力場 | 20 分鐘，至少換場 20 次、背景再回前景 3 次。中位 FPS ≥30，p95 幀間隔 ≤40 ms，p95 draw call ≤140。零分頁重載、零非預期 context/device loss、零每幀畫布上傳。 |
| 資源與冷載 | 建議自有 GPU 資源估算常駐 ≤128 MiB、換場峰值 ≤192 MiB，五次同路徑換場回到同場景後，穩態增量 ≤16 MiB。統計含 mip、附件、深度與多重取樣。另列可取得的 WebContent／GPU 行程資料與 jetsam 日誌。記錄首個可操作畫面的 JS gzip、傳輸量與轉碼尖峰。 |
| API 失敗與復原 | 以同一回放驗證背景回前景及強制 context loss。用資產清單重建 GPU 資源並接回 tick。實驗 WebGPU 若遺失 device，有限次重試後用**新 canvas**接 WebGL2。WebGL2 起不來時，改用直接顯示的低階 Canvas 2D，關掉舊打光上傳路徑。 |

**理由、風險、改判**　舊版 iPhone 14 Pro 打光開啟實測 0.6 FPS、最長單幀 9.3 秒、兩次換場後分頁出問題。關閉打光實測約 16.5 FPS，所以 GPU 直畫後仍須量逐幀成本。draw call 須計入陰影和後製。記錄 iOS build、DPR、熱態及是否掛 Inspector，避免將自有記帳當成 Safari 行程峰值。若相同回放反覆出現錨點或輸入分歧，先收斂轉接層。若 40 人峰值只由雙份資產造成，先縮換場同時常駐量再重測。**信心：遷移方向高，數值中。** [實機紀錄（2026-11-29）](C:/Git/Group-Battler-FFT-Final/docs/HANDOFF.md:27) · [座標協議（2026-11-29）](C:/Git/Group-Battler-FFT-Final/engine/renderers/RenderSpec.ts:97) · [WebKit 復原回報（2026-11-11）](https://bugs.webkit.org/show_bug.cgi?id=331130)

### D9　美術方向

**選擇【推論】**　先做**冷色暮光、亮度可讀的戰棋**。讓地面低彩、障礙物頂面收高光、角色保持中明度，陣營靠棋座色與形狀、職業靠輪廓與武器辨識。暖高光集中在命中與能量源。五群系各留明度下限，冰原保留冷亮面，熔岩靠局部暖光塑形。Cinderwatch 本機截圖最值得借的是火光同時照亮鄰近石路、牆面和霧。深藍黑暗角、重移軸與高光蓋住小兵不適合直接搬上可點選戰場。

| 外部定標 | 借鑑與取捨【推論】 |
|---|---|
| The Lost Storm | 看火源周圍的局部色光，以及角色與地面效果的分離。單英雄洞穴場景容許較暗的地板，這個明度不移植到 40 人的走格畫面。[作者文，2026-11-14](https://mergestorm.ai/blog/open-source-threejs-rpg-the-lost-storm) |
| Low-Poly Command | 看小尺寸單位的選取環、血條、射程與手機觸控選取。取戰場資訊優先序，保留本作六角高度規則與原有鏡頭，不沿用它的連續地形與橫向限制。[MIT 原始碼，日期不明](https://github.com/yuletan/Low-Poly-Game) |

**風險、改判**　夜景可能讓職業和高差消失，暖色技能也可能干擾陣營色。以同戰局、同鏡位、同手機顯示尺寸並排現況、暮光、較明亮版本，做彩色和灰階辨識。讓評審找出指定格、敵我及職業，再評接地、遮擋、受光和焦點。若暮光辨識落後，就提高環境填光、縮小暖光範圍，再評。**信心：中。** [Cinderwatch 截圖（2026-11-25）](C:/Git/_refs/cinderwatch/media/screenshot.jpg) · [本作明度拆解（2026-11-26 行號）](C:/Git/_art_study/group-battler-fft.md)

## 3. 最值得採用的五項

1. **three.js r187 作 WebGL2 試作基準**，固定版本，比對具名渲染階段與遮擋結果。2026-10-30。[r187](https://github.com/mrdoob/three.js/releases/tag/r187)
2. **meshoptimizer 1.3 離線簡化**，先用森林樹冠及高差地塊比對輪廓、陰影和載入峰值。2026-09-25。[meshoptimizer 1.3](https://github.com/zeux/meshoptimizer/releases/tag/v1.3)
3. **低解析度 mip 泛光的手機 A/B**，以相同畫面亮度比關閉、單層與雙層，量 p95。2026-08。[行動泛光實驗](https://etasr.com/index.php/ETASR/article/view/19101)
4. **有限光池＋會受局部光染色的低霧**，用在一張真實森林戰場，先驗證光照、材質與焦點。2026-11-25。[Cinderwatch 光池](C:/Git/_refs/cinderwatch/src/40-fx.js:10) · [霧與後製](C:/Git/_refs/cinderwatch/src/20-post.js:61)
5. **把 WebGPU 裝置遺失及重建列為切換關卡**，用 11 月的兩個案例分別驗證長時間資源持有與 GPU 行程退出後的復原。2026-11-04／11-17。[texture view 修補](https://bugs.webkit.org/show_bug.cgi?id=329399) · [adapter 修補](https://bugs.webkit.org/show_bug.cgi?id=331190)

## 4. 查了但不用的

- **首版全 3D 骨架與全員 VAT**。先量 40 人的真正瓶頸。動畫貼圖會增加資源工作集，效益取決於材質、骨架共享與投影通道。 [Babylon 烘焙動畫（日期不明）](https://doc.babylonjs.com/features/featuresDeepDive/animation/baked_texture_animations)
- **首版 Forward+、多盞點光陰影與體積霧**。當前四盞局部光有明確上限，先用一盞主光陰影和深度霧驗收。 [three.js r185（2026-07-01）](https://github.com/mrdoob/three.js/releases/tag/r185) · [PlayCanvas 2.21（2026-07-21）](https://github.com/playcanvas/engine/releases/tag/v2.21.0)
- **照搬 Cinderwatch 的全域 `ShaderChunk` 修改與戰場景深**。前者綁版本且影響所有材質，後者降低格線及小型單位的可讀性。 [材質](C:/Git/_refs/cinderwatch/src/10-gfx.js:118) · [景深](C:/Git/_refs/cinderwatch/src/20-post.js:255)（2026-11-25）
- **用 Canvas 上傳修補或 `ImageBitmap` 作新架構的依據**。修補的適用來源、API 與交付版本各有條件，GPU 直畫可以直接消除該段資料搬運。 [WebKit #294602（2026-09-09）](https://bugs.webkit.org/show_bug.cgi?id=294602) · [本作上傳追查（2026-11-29）](C:/Git/Group-Battler-FFT-Final/docs/archive/plans/ios-webgl-research.md)

## 5. 我沒有確認的

- 測試機的 iOS build、實際 jetsam 限額、WebContent 與 GPU 行程的資源歸屬，以及 9 月／11 月 WebKit 修補進入哪個正式 iOS build。查不到。
- 20／40 人實際 FPS、GPU 記憶體、draw call、半浮點混合、KTX2 轉碼格式與耗時。D8 數字是首輪驗收門檻。
- 各框架在相同 Vite 匯入條件下的體積、實機恢復率與代理實作成本。本輪未建置。
- Cinderwatch 公開版和本機分支的差異、兩個外部成品的手機效能，以及新戰場在原尺寸盲評能否追上 Cinderwatch。
