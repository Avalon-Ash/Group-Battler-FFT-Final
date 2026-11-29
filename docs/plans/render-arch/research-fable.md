# 研究報告：主席／Claude Fable 5.2

> 第一輪，2026-11-29，寫在讀 agy 與 Codex 的報告之前。網址後的日期是該頁的發布或最後更新日。

## 0. 阻礙

- Apple 的 Safari 27、27.1 發行說明頁抓回來只有標題（動態頁），沒讀到內容；Safari 27 的資訊只有搜尋摘要與第三方整理。
- `threejs.org/manual/en/webgpurenderer.html` 回 404；「WebGLRenderer 不再加大功能」只來自搜尋摘要，沒讀到原文。
- 使用者 iPhone 14 Pro 的 iOS 版本不知道，WebGPU 能不能用無法判定。
- Cinderwatch 的幀時間在桌機被 238 Hz 垂直同步釘住（每幀 4.2 ms），只能說「跑得滿」，量不出真實 GPU 時間；手機沒量。

## 1. 近半年資料摘要

| 主題 | 發現 | 網址 | 日期 |
| :-- | :-- | :-- | :-- |
| three.js 版本 | r185（07-01）、r186（09-24）、r187（10-30）；現行 r187 | https://github.com/mrdoob/three.js/releases | 2026-10-30 |
| three.js 叢集光 | r185 在 WebGPURenderer 加 Forward+ 叢集光（`ClusteredLighting`），移除 `TiledLighting`；r187 補聚光燈與 **WebGL2 退路** | 同上（r185 #33406、r187 #34978） | 2026-07-01、10-30 |
| three.js 後製節點 | r186 加 `SSAONode`、`depthAwareBlur`、`softParticles()`、`OITPassNode`，GTAO 最佳化，Bloom 較快的模糊；r185 SSGI 改半浮點 | 同上 | 2026-09-24 |
| three.js 陰影 | r186 移除 `PCFSoftShadowMap`、WebGLRenderer 加 `SunLight`（兩層 CSM）；r187 修點光陰影接縫、「`needsUpdate` 的陰影只畫一次」 | 同上 | 2026-09-24、10-30 |
| three.js 骨架 | r185 加範例 `webgpu_skinning_instancing_individual`；r186 骨頭數可超過 UBO 上限；r187 卡通材質加 `emissiveNode` | 同上 | 2026-07～10 |
| WebGPURenderer 的 CPU 成本 | r183.2、4000 個網格：WebGLRenderer 4.5 ms、WebGPURenderer 9.7 ms（WebGPU 後端）、10.3 ms（強制 WebGL 後端）；首幀 32／167／344 ms。討論串沒有修正結論 | https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904 | 2026-05-29 |
| WebGPURenderer 的定位 | three.js 維護者 donmccurdy：WebGPURenderer「目前是實驗性的，包含 WebGL 退路」（半浮點混合與後製行為和 WebGLRenderer 不同） | https://discourse.threejs.org/t/webgpurenderer-forcewebgl-true-vs-webglrenderer/87805 | 2025-10-29（早於近半年，之後沒查到更新的官方說法） |
| iOS 的 WebGPU | iOS 26 起預設開啟；iOS 26.0～26.3 有畫面閃爍與 instancing 當機（bug 301627、302711），**26.4 修好**（Construct 團隊 2026-03-26 確認） | https://bugs.webkit.org/show_bug.cgi?id=301627 、https://github.com/gpuweb/gpuweb/wiki/Implementation-Status | 2026-03-26、2026-10-02 |
| WebKit「2D 畫布 → 貼圖」讀回 | bug 294602 於 2026-09-09 標記修正（WebGPU 路徑；工程師說也在做 WebGL 與 2D 畫布之間的複製），**沒寫進哪個 iOS 版本**；2025-11 的回報說 Safari 26.1 改善不大 | https://bugs.webkit.org/show_bug.cgi?id=294602 | 2026-09-09 |
| iOS 的 `powerPreference` 陷阱 | iPhone 12 上 `high-performance` 讓 three.js 骨架場景從 120 掉到 20 FPS；2024-08 修正進 trunk，進哪個 iOS 版本不明 | https://bugs.webkit.org/show_bug.cgi?id=276959 | 2024-08-05（舊資料，列為要避開的設定） |
| Babylon.js | 9.0（03-26）起有叢集光（WebGPU 與 WebGL2 都有）、Frame Graph、體積光；現行 9.38.0 | https://blogs.windows.com/windowsdeveloper/2026/03/26/announcing-babylon-js-9-0 、https://github.com/BabylonJS/Babylon.js/releases | 2026-03-26、2026-11-26 |
| PlayCanvas | 現行 2.24.3；叢集光自 1.56 起預設；近期重心在 Gaussian Splat | https://github.com/playcanvas/engine/releases | 2026-11-23 |
| PixiJS | 現行 8.23.0；是 2D 引擎，沒有深度與陰影 | https://github.com/pixijs/pixijs/releases | 2026-11-11 |
| 同類輕量成品 | Glowbit Games 七款零素材檔的 3D 小遊戲：three.js r186＋TypeScript＋Vite＋`pmndrs/postprocessing`（泛光與最終調色），每款約 900 KB | https://discourse.threejs.org/t/7-small-3d-browser-games-with-zero-model-texture-or-audio-files-900-kb-each/95438 | 2026-10-17 |
| 同類開源成品 | The Lost Storm：three.js＋TypeScript、不用引擎的等距動作 RPG，MIT；地面範圍標示用「投影貼花著色器」、全部角色共用一組動作並在載入時重新對位 | https://discourse.threejs.org/t/the-lost-storm-an-open-source-isometric-action-rpg-in-the-browser-three-js-typescript-no-engine/97231 、https://github.com/marginsystems/the-lost-storm | 2026-11-14 |
| 後製套件 | `pmndrs/postprocessing` 6.39.6 仍在維護（WebGLRenderer 用） | https://github.com/pmndrs/postprocessing/releases | 2026-11-01 |
| Cinderwatch 實測（本機） | 線上版 cinematic 模式，RTX 4070、1920×1080：127～167 個 draw call、29～37 萬個三角形、16 張貼圖，rAF 釘在 238 Hz | `docs/plans/render-arch/benchmark/cinderwatch-capture.json` | 2026-11-29 |
| 本專案素材（本機） | KayKit 角色 glb：每隻 5.7～7.0 千個三角形、41 根骨頭、**內含 76 組動作**、1 張貼圖、1 個材質、約 3.5 MB | `tools/ui-e2e/out/render-arch/glb-info.mjs` 的輸出 | 2026-11-29 |

沒查到近半年有「預烘精靈加法線圖重打光」的新做法；找到的都是 2016～2023 的 2D 延遲打光外掛。

## 2. 決策點

### D1 世界的表示法：**(c) 全 3D 即時**

- 理由：
  1. 使用者的標準是「不比 Cinderwatch 差」。它好看靠的是真幾何帶來的三樣東西：會動的影子、從深度算的遮蔽、吃光色的霧（`C:/Git/_art_study/cinderwatch.md` §2）。(a) 沒有深度與幾何，三樣都只能假造；(b) 的單位是平板，投出來的影子是壓扁的卡片。
  2. 原模型就在本機，而且每隻只有約 6.5 千個三角形、41 根骨頭、動作齊全。40 隻約 26 萬個三角形，和 Cinderwatch 一個畫面（29～37 萬）同量級。
  3. 記憶體方向相反：精靈路線每加一種性質就多一套圖集（陣營染色、剪影、中毒頁、mip、法線圖 59 MiB，現況圖集 71～174 MB）。3D 路線這些全變成材質參數，KayKit 整套角色共用一張小貼圖。iPhone 被殺分頁的主因正是記憶體。
  4. 面向從 4 個方向變成連續，動作可以混合，狀態（中毒、冰凍、受擊閃白、輪廓）變成著色器參數。
- 風險：畫風會變（現在是 Blender 卡通渲染加 Freestyle 描邊，即時版的描邊與色帶要重新定調）；整條 `engine/renderers/**` 要重寫；沙漠、冰原、熔岩、虛空的地塊沒有現成模型，要程序化產生。
- 會改答案的證據：iPhone 試作頁 40 隻骨架單位加陰影達不到過關數字，而且把動作烘成貼圖加 instancing 之後仍然不過 → 退到 (b)，單位改成由同一批模型即時烘的 impostor。
- 信心：高。

### D2 圖形 API 基線：**WebGL2；WebGPU 不當前提**

- 理由：最難的那台 iPhone 的 iOS 版本不知道；iOS 26.0～26.3 的 WebGPU 有閃爍與當機，26.4 才修；iOS 18 以前沒有 WebGPU。WebGL2 是唯一確定能用的。
- 風險：WebGL2 上沒有 compute，叢集光要走 r187 才加的退路。
- 會改答案的證據：使用者的 iPhone 是 iOS 26.4 以上，而且試作頁上 WebGPU 後端的幀時間不輸 WebGL2。
- 信心：高。

### D3 函式庫：**three.js r187，先用 WebGLRenderer；試作頁同時量 WebGPURenderer**

- 理由：定標本身就是 three.js＋WebGLRenderer；資料最多，代理寫得最穩；`pmndrs/postprocessing` 這套成熟後製只支援 WebGLRenderer。WebGPURenderer 在多網格場景的 CPU 成本量到約 2 倍、維護者稱它實驗性，而 iPhone 上它只能跑自己較新的 WebGL 後端，等於兩邊的缺點都拿到。
- 反面：three.js 的新功能（叢集光、SSAO／GTAO 節點、TSL）都只進 WebGPURenderer，WebGLRenderer 進入維護期。所以渲染器相關的程式集中在一個模組，場景圖（網格、燈、骨架）兩邊通用；試作頁用內建材質兩個都量，留下數字。
- Babylon.js 功能最齊（WebGL2 上就有叢集光），但體積大、資料少；PlayCanvas 手機表現好，但重心在編輯器與 Splat；PixiJS 是 2D。
- 風險：之後要搬到 WebGPURenderer 時，自寫的 GLSL 要改寫成 TSL（量不大：單位、地塊、貼花、特效四種材質加後製）。
- 會改答案的證據：試作頁上 WebGPURenderer（WebGL2 後端）在 iPhone 的幀時間與穩定度不輸 WebGLRenderer → 直接用它，少一次搬遷。
- 信心：中。

### D4 光照模型

- 選擇：
  - 環境：一盞半球光（冷色），每個地形一組值。
  - 主光：一盞平行光，方向固定左上（`ART_SPEC`），**唯一投影的光**；等距正交鏡頭下陰影圖只要包住可見的戰場，不需要分層。桌機 2048、手機 1024。
  - 補光：一盞不投影的平行光，只讓背光面不死黑。
  - 光源池：手機 8 盞、桌機 16 盞不投影的點光，分給技能特效、危害區（熔岩）、奧義；依「強度 ÷ 離鏡頭焦點的距離」排序，帶黏著加權與淡入淡出（Cinderwatch 的做法）。
  - 單位用卡通色帶加描邊，再加一圈輪廓光與「最低受光」，確保暗處也認得出職業與陣營；地塊與障礙物用一般漫射加程序化凹凸。
  - 每個地形的光色、強度、霧、曝光、飽和度放在同一張表，只有一個函式套用。
- 風險：前向渲染下每盞點光都進每個材質的著色器，手機上 8 盞可能偏多。
- 會改答案的證據：iPhone 上光源池造成的幀時間超過預算 → 降到 4 盞，或改用 r187 的叢集光退路。
- 信心：中。

### D5 後製鏈

- 選擇（全程線性、半浮點，渲染器自己不做色調映射）：場景 → 遮蔽加霧（從深度算，手機半解析度；霧吃光源池的顏色）→ 泛光（高門檻，只有自發光與特效過得了）→ 合成（曝光 → 色調映射 → 暗部偏冷亮部偏暖 → 飽和度 → 暗部留底 → 暈影）→ 反鋸齒。景深預設關，只糊戰場外的虛空。
- 跑不動時降解析度，不關光（沿用 ADR 0030 的精神）。iPhone 拿不到半浮點時退到 8 位元並關掉高門檻泛光。
- 泛光、色調映射、反鋸齒用 `pmndrs/postprocessing`；遮蔽加霧與調色自寫一個通道（參考 Cinderwatch `20-post.js`，MIT）。
- 風險：iPhone 在 DPR 3 的全螢幕通道很貴。
- 會改答案的證據：試作頁量到遮蔽通道在 iPhone 超過 3 ms → 手機改成烘進頂點的遮蔽加接觸陰影。
- 信心：中。

### D6 特效管線：**資料驅動序列留著，換掉畫的那一層**

- 零件圖集改成**建置時**烘成檔案（在無頭瀏覽器裡跑現有的 `PartBakers`，輸出圖集與清單），執行時從檔案上傳一次。
- 零件畫成 instanced 四邊形，依混合模式分批（一般、加法），用深度做柔邊。
- 貼地的法陣、預警、射程格改成投影到地塊上的貼花（地塊著色器依世界座標取樣一張由 GL 畫的鋪設圖），取代現在的鋪設層與六角遮罩。
- 特效的光：序列資料加「發光點」欄位，進 D4 的光源池；零件的顏色用超過泛光門檻的 HDR 值。
- 風險：150 招在新光照下的亮度要重新調；`screen`、`overlay`、`soft-light` 混合要換成等價做法。
- 會改答案的證據：建置時烘出的圖集和執行時烘的差異過大、或圖集記憶體超過預算 → 部分零件改成著色器直接畫。
- 信心：中。

### D7 素材管線

- 模型：建置腳本用 glTF Transform 把每個職業的 glb 合併網格、只留用到的動作、用 meshopt 壓縮；地塊用程式產生的六角柱加 instancing。
- 貼圖：KayKit 的貼圖很小，直接用 PNG／WebP；零件圖集先用 WebP，記憶體不過關才上 KTX2。所有貼圖都從檔案上傳，沒有 2D 畫布當來源。
- 血條、傷害數字、文字：放在疊在上面的另一個透明 2D 畫布，由瀏覽器合成（不上傳到 GL，沒有讀回）；位置由 3D 投影算出。
- 風險：疊層的 2D 畫布在 DPR 3 全螢幕每幀清除也有成本。
- 會改答案的證據：實機量到疊層畫布每幀超過 2 ms → 血條改成 GL 裡的 instanced 四邊形，文字改 DOM。
- 信心：中。

### D8 遷移與 iPhone 關卡

- 新渲染器另開模組，和舊的並存，用網址旗標切換；到達同等功能後改預設，再刪掉 Canvas 2D 的世界繪製。模擬層、`UICommand`、React UI 不動。不保留長期的 Canvas 2D 退路（WebGL2 拿不到時顯示說明頁），否則每個畫面功能要做兩次。
- 第一步是 iPhone 試作頁（靜態頁，部署在 Pages）：40 隻有骨架動作的 KayKit 單位、instanced 六角地塊含高低差、一盞投影主光、8 盞點光、泛光，畫面上顯示 FPS、每幀毫秒、渲染器字串；網址旗標切 WebGLRenderer／WebGPURenderer、單位數、光數、後製開關。
- 過關：40 隻單位全開時平均 50 FPS 以上、放 5 分鐘發熱後 1% low 30 以上、連換 10 次場景分頁不被回收、draw call 不超過 200。
- 信心：高（先試作再重寫這個順序）；過關數字是我訂的，沒有實機依據。

### D9 美術方向（建議）

- **黃昏的桌上模型**：環境壓到現在的四成左右、偏冷；主光與所有局部光偏暖；戰場浮在暗色的虛空裡。不做到 Cinderwatch 那麼暗：它是塔防，不用認單位；這裡要看清格子、陣營、職業。依據：使用者看過 Canvas 2D 的壓暗試驗，說「夜景太暗、黃昏可以」（`docs/HANDOFF.md` §2 O.4）。
- 可讀性靠三件事保住：單位有最低受光與輪廓光；棋座用陣營色自發光；格線與射程標示是貼花，不受環境壓暗。
- 另外兩個定標：
  1. The Lost Storm（https://theloststorm.com/play/ ，MIT）：看它的地面範圍標示與遮擋處理。不搬它的動作 RPG 鏡頭。還沒看過畫面，要先實拍。
  2. Dorfromantik（商業遊戲，只看圖）：亮場景的六角模型也能好看，靠柔和的影子、遮蔽與收斂的調色盤。用來對照「不暗也行」。【記憶】

## 3. 最值得採用的五項

| 項目 | 日期 | 網址 |
| :-- | :-- | :-- |
| three.js r187 的叢集光 WebGL2 退路（光源池不夠用時的出路） | 2026-10-30 | https://github.com/mrdoob/three.js/releases/tag/r187 |
| three.js r186 的 `softParticles()` 與 `SSAONode`、`depthAwareBlur`（若改用 WebGPURenderer） | 2026-09-24 | https://github.com/mrdoob/three.js/releases/tag/r186 |
| three.js r186～r187 的陰影更新（`needsUpdate` 只畫一次、兩層 CSM 的 `SunLight`） | 2026-09-24、10-30 | 同上 |
| 投影貼花畫地面範圍標示（The Lost Storm） | 2026-11-14 | https://discourse.threejs.org/t/the-lost-storm-an-open-source-isometric-action-rpg-in-the-browser-three-js-typescript-no-engine/97231 |
| three.js r186＋`pmndrs/postprocessing` 的輕量組合（Glowbit Games） | 2026-10-17 | https://discourse.threejs.org/t/7-small-3d-browser-games-with-zero-model-texture-or-audio-files-900-kb-each/95438 |

## 4. 查了但不用的

- WebGPU 當唯一後端：iOS 26.4 以前不穩，更舊的沒有。
- PixiJS：2D，沒有深度，拿不到影子與遮蔽。
- Babylon.js：功能齊但體積與學習成本高，定標與現有參考都是 three.js。
- 精靈加法線圖重打光：近半年沒有新做法，記憶體更重，只有 4 個方向。
- SSGI、SSR、體積光：對低面數卡通場景的收益小，手機成本高。
- Gaussian Splat：和這個題目無關。
- KTX2 當前提：KayKit 貼圖太小用不到，零件圖集不過關才上。

## 5. 我沒有確認的

- iPhone 上的任何數字。
- `pmndrs/postprocessing` 在 iPhone 的半浮點支援情況。
- KayKit Medieval Hexagon 等場景包沒有 `.glb`（是 `.gltf` 或 `.fbx`），內容沒逐一看。
- 即時卡通描邊在小尺寸下好不好看，沒試。
- The Lost Storm 的畫面還沒看。
- 整條渲染器重寫的工作量沒有估。
