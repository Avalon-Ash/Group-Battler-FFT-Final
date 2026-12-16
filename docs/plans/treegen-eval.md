# TreeGen Studio 評估（森林的樹與石頭形狀）

> 2026-12-15，主席只讀評估；沒裝套件、沒匯出任何模型、沒改程式。**使用者 12-15 卡片選「不採用」**，待辦那一列已刪。

**結論：樹不採用；石頭最多只值得試一顆，而且森林目前用不到石頭障礙物，建議整件不採用、TODO 那一列刪掉。**
TreeGen 的樹冠是幾千片「剪影貼圖的葉片卡」，本專案障礙物管線只留位置與頂點色、用不透明的平面著色材質，葉片卡會變成一片片實心方塊。要它能用，得替障礙物加一支 alpha 剪裁的著色器變體（暖機、陰影路徑都要跟著改），這是架構級改動；而它的 Mobile 檔第一級一棵樹仍有 7,000～11,500 個三角形（10 種橡樹與山毛櫸的樣本），是現在 KayKit 樹（336～978）的 10～30 倍；更低的級別沒查，但它降級是放大留下的葉片卡，alpha 問題各級都在。戰場上的樹造形表高度只有 112～140（`heightPx`），寫實葉片在那個尺寸只會變成雜訊，比不上現在低面數大色塊的剪影。石頭的形狀（Mobile 588 三角、單一實體網格）放得進管線，但森林的障礙物只有樹一種，石頭只出現在佈景，換掉的好處很小。

## 1. 能不能進 `ObstacleLayer` 管線

| 項目 | 本專案現況 | TreeGen（只看它的文件，沒實測） |
| :-- | :-- | :-- |
| 保留的屬性 | 只留 `position`，顏色取檔案頂點色 × 材質色（`ObstacleLayer.ts:376-390`） | GLB 保留頂點色與標準材質（`docs/exports.md:60`）；頂點色是真顏色還是只是色調不明 |
| 材質 | `MeshLambertMaterial({ flatShading: true, vertexColors: true })`，不透明、不載貼圖（`ObstacleLayer.ts:199`） | 葉子 100% 不透明度時用 alpha 遮罩，Mobile／Game 檔用簡化幾何「含葉片卡」（`docs/exports.md:60`、`:62`）。圖：`docs/screens/mobile.png`（Unity 裡的 Mobile 橡樹） |
| 樹的面數 | KayKit 四棵 530／336／978／404 三角（本輪用 `tools/ui-e2e/out/glbtri.mjs` 讀 GLB） | 10 種橡樹與山毛櫸 Mobile 第一級 7,020～11,488 三角、Game 23,902～39,006（`docs/broadleaf-comparisons.md:27-37`，只有這張表的樣本）；範例橡樹 Mobile LOD0 11,496（README）；降級時放大留下的葉片卡（`docs/rendering.md:145`） |
| 石頭的面數 | 森林沒有石頭障礙物；碎石墩用 Kenney `rock_largeA.glb` | 原始 20 種石頭 Mobile 588、Game 2,700，一次繪製（`docs/rocks.md:23`） |
| 檔案大小 | 樹 9.6～30.6 KB（`public/assets/obstacles3d/`），約 31 B／三角 | 沒匯出，照同比例估：Mobile 樹約 220～350 KB 一棵（估計值） |
| 初始包 | 模型從 `public/` 執行時載入（`constants/render3d.ts:626` `DIR: 'assets/obstacles3d/'`），不進 388.5 kB 的初始包 | 同左，換檔不影響初始包；但會加開門前的下載量與 `obstacleModels` 帳本位元組 |

- 繪製次數不變（每個模型檔一個 `InstancedMesh`），但每棵樹的三角形在顏色與陰影兩趟都乘 10～30 倍；手機要另量。
- 平面著色加兩階受光（`cel`）在上萬個小面上會碎成雜訊，那套受光是為低面數大面設計的。
- TreeGen 另有「Vertex colours (.ply)」與「Editable blocks」兩種不帶貼圖的匯出（`docs/exports.md:13`、`:33-41`），可能繞過葉片卡問題，但都沒驗，blocks 是給 Roblox 的方塊近似。

## 2. 外觀

- 圖：`tools/ui-e2e/out/art-round/treegen/board_treegen_vs_forest.jpg`（不進版控）：左＝本專案森林 3D（12-09 的截圖 `out/lm/FOREST_r3d_P5.png`）、中＝TreeGen Mobile 橡樹（它的文件圖，Unity 渲染）、右＝TreeGen 石頭 20 種（它的文件圖）。兩張 TreeGen 圖來自它公開 repo 的 `docs/`，沒送任何外部服務。
- 樹：它的強項是植物學正確的枝條與葉片，種類多（README 寫 914 種植物預設，和 12-12 紀錄的 561 不同，原因沒查）。但本專案的樹是桌上模型式的大色塊樹冠，剪影靠「樹冠團塊＋樹幹」讀，TreeGen 的鏤空樹冠縮到這個尺寸（目測截圖上樹冠約 60～90 px 寬）只剩綠色雜點。只拿枝幹、樹冠另做團塊，等於自己重建一棵低面數樹，不如在 Blender 裡直接做或沿用 KayKit。
- 石頭：多數預設圓潤，也有柱狀玄武岩、黑曜石尖片這類有稜角的，另有 `fractured` 變體（`docs/rocks.md`）。去掉貼圖改平面著色後是什麼樣子沒試過；本專案兩階受光靠大面，有稜角的那幾種比較有機會。

## 3. 和既有決策的關係

- **ADR 0045**：換 `R3D_OBSTACLE.MODELS` 裡的檔案仍在 0045 的範圍內（「新增地形＝加一列」），不用新 ADR。要讓 TreeGen 的樹能用，就得給障礙物材質加 alpha 剪裁變體，違反障礙物「所有模型共用同一支著色器」的做法（`ObstacleLayer.ts:39`、`:391`）並牽動 ADR 0041 的暖機，這時才要新 ADR。另：0045 的「後果」節還寫預設關、只有兩個地形，現況是預設開（`ObstacleLayer.ts` 檔頭），文件過期，本輪沒改。
- **「先用舊精靈來源」的教訓**：2.5D 樹精靈是同四棵 KayKit 樹渲染出來的（`tools/assets/blender/render_obstacle.py:26`、`:32-37`）。只換 3D 的樹，兩條管線的森林就不同；要一致就得重渲染精靈並重錄 2.5D 保真基準。這是衝突的實際代價。

## 4. 三個選項的代價

| 選項 | 要做的事 | 代價 |
| :-- | :-- | :-- |
| **不採用**（建議） | TODO 刪列 | 無。森林樹維持 KayKit |
| 只試一顆石頭當代表素材（`art-round` 關卡） | 要用它的線上 Studio 或下載離線版 TreeGen.zip（要使用者同意下載）匯出一顆 Mobile 石頭，烘成頂點色、放進佈景或碎石墩，拍對照板盲評 | 約半包工作；就算過關，換到的只是佈景小石頭；不能在 `C:\Git\ProcThreeTree` 跑 `npm install` |
| 採用樹 | 新 ADR、障礙物 alpha 剪裁變體、暖機與陰影、2.5D 精靈重渲染與保真重錄、手機效能實測 | 一條渲染線（同時間只能開一條）；面數 10～30 倍；外觀方向和桌上模型風格相反，可能整包白做 |

## 5. 待使用者決定

12-15 使用者選「不採用」。之後若要重提，先看 §3、§4 的代價。

## 6. 12-17 追加：Shader graph 風格的試作

TreeGen 在 12-15 這份評估之後上了 Shader graph（九種風格，Anime 把樹冠明暗收成三到五個大色塊）。使用者 12-17 選「試一棵拍對照板」，並同意下載一個 GLB。

- **素材**：線上 Studio v2.17.2，英國橡樹 seed 42、Anime canopy、幾何預設 Mobile，LOD 0 是 11,498 個三角形（LOD 2 是 3,700），GLB 6.8 MB。Game 預設 39,842、Full 216,444。
- **做法**：Blender 用戰場相機（正交、仰角 asin(0.5)＝30°）渲成透明 PNG，再貼進 12-09 的森林 3D 截圖。樹冠寬度取相鄰 KayKit 樹的寬度。這是離線合成：沒吃場景光、景深和色調，也沒改引擎。腳本與圖都在 `tools/ui-e2e/out/art-round/treegen/`（不進版控）：`render_tree.py`、`board.py`、`board_anime_oak.jpg`、`board_anime_oak_zoom2x.jpg`。
- **看圖結果**：大色塊在原尺寸讀得出來，比寫實葉片好很多。但樹冠邊緣是一片片葉形，剪影碎；黃青配色又是不吃光的 unlit，在夜色場景裡比單位還搶眼，和桌上模型式的圓團樹冠不是同一種東西。
- **硬阻礙不變**：仍要支援挖空（cutout）的葉片卡材質，三角形數是 KayKit 的 12～34 倍。要採用至少得再做兩件事：配色和打光接進場景，葉片剪影改成團塊。這等於改它的輸出，見 §3。
- **調色版（同日，使用者選「再試一版調色」）**：Foliage palette 換成從森林截圖量到的 KayKit 樹冠三色（#2a3a1a、#4d5a20、#9a9a48），Leaf scale 從 1.96 調到 3，Canopy light 半徑從 0.055 調到 0.15、分組 1。面數不變（11,498），對照板是 `board_tuned_oak.jpg` 與 `_zoom2x`。結果：顏色融進場景，邊緣也柔和多了。但幾乎只剩一個色階，沒有 KayKit 樹那種向光面和背光面的體積感；看起來像細碎的插畫樹，和低面數圓團樹混在一起，風格會打架。要用就得整片森林一起換，而上一條的兩個硬阻礙一樣在。
- **使用者 12-17 回覆**：「前一版（Anime 原色）好看；每個場景都找一棵樹；不挖空看起來也沒差？先評估挖空得到什麼、損失什麼；能讓畫面變好看又不損失太多效能的新技術，不應該被合約擋住。」
- **不挖空長什麼樣**：只吃頂點色、葉片卡不透明（等於現在障礙物管線的吃法），用 Blender 模擬，對照板是 `board_nocut.jpg`、`board_cut_vs_nocut_zoom2x.jpg`。在戰場原尺寸下只是剪影稍微方、稍微密，差別很小；放大兩倍才看得出方塊碎片。樹幹沒有貼圖，會變成粉黃色（樹皮的頂點色）。導播特寫（`units_battle.png` 那種近景，樹約 300 px）沒拍。
- **效能**：12-09 森林一幀約 566,869 個三角形（`out/lm/FOREST_r3d_P5.json` 的 tris），一棵 Mobile 樹（11,498）只多約 2%；LOD 2 是 3,700。幾何照現在的做法（展開成非索引、每頂點約 40 B）約 1.4 MB 一棵。
- **挖空要動什麼**（讀 `engine/render3d/scene/obstacles/ObstacleLayer.ts`）：障礙物共用一支 MeshLambert 著色器，載入時把頂點屬性只留位置，UV 會被刪掉。要挖空就得留 UV、加葉片貼圖（只需要 alpha），陰影也要跟著挖空。three 的陰影深度材質會沿用 `map` 加 `alphaTest`，但共用材質不能直接加 map，所以要嘛開第二支材質（暖機多編一支，ADR 0041），要嘛在共用著色器裡加「有沒有貼圖」的分支。GPU 端：這支著色器本來就有 `discard`（單位前的局部淡出），提早深度測試早就沒了，再加挖空的 discard 幾乎不增加成本。
- **合約**：沒有規則禁止挖空（ADR 0036 已取消渲染技術限制）；「所有模型共用一支著色器」是 ObstacleLayer 的設計選擇。照流程是補一份 ADR、接一條渲染線（同時只開一條），不是被擋。
- **五地形對照板（12-17 長鏈）**：森林 Anime 橡樹、沙漠 Anime 猴麵包樹、冰原 Porcelain 白樺、熔岩 Ember 松、虛空 Aurora 雲杉，全部 Mobile LOD0（3,126～11,498 三角），合成板 `board_biomes_sheet.jpg`。匯出改用無頭 Playwright 開本機的 `ProcThreeTree/index.html`（`export-trees.mjs`），不再跳下載對話框。
- **顧問（Fable API，12-17，$0.68，`advisor.json`）採用**：先不挖空、不加著色器變體；先拿森林一棵在引擎內過關再做其他四棵；放在島緣主地標（森林換掉原本的大樹），不放格上；明暗吃烘好的頂點色、不算 N·L；2.5D 先不加。
- **森林接進引擎（`feat/treegen-landmark`）**：
  - 素材：`tools/assets/blender/bake_treegen.py` 把貼圖平均色乘進頂點色、拿掉貼圖與 UV、方形葉片卡改菱形、葉片補反面（共用材質是單面）。產出 `public/assets/obstacles3d/treegen_oak_anime.glb`，949 KB、21,244 三角（葉片 4,873 片 × 2 面）。
  - 程式：障礙物層的每頂點 `cel` 屬性從 0／1 擴成三態，第三態 baked 的直射光＝底色 × 主光（亮度為主，只帶 `BAKED_HUE` 0.3 的色相）× `BAKED_LIGHT` 0.8，不看法線；仍是一支著色器。baked 的地標件在 `preload()` 一起要來。主地標高度 185→120（185 時樹冠占了畫面右上一大塊）。
  - 對照：照森林暖橘主光原色吃，樹冠變芥末黃加深綠的迷彩（`engine_vs_board.jpg`）；完全不吃光是對照板的嫩綠但在夜色裡太亮（`far_FOREST_unlit.png`）；只吃亮度是現在的版本（`far_FOREST_hue.png`、`far_FOREST_hue_crop3x.png`）。菱形和方形在畫面原尺寸下差很少（`ab_square_vs_diamond_3x.png`），菱形的輪廓碎一點，保留菱形。
  - 已知：baked 分支不吃投影（直射光整個換掉）；環境光仍照葉片卡各自的法線算。地標落在每局隨機的左後或右後，預設鏡頭常拍不到，要拉遠一格。
  - 其他四棵（使用者 12-17 看過森林那棵後選「做其他四棵」）：沙漠 Anime canopy 猴麵包樹（高 96，柱廊左側）、冰原 Cobalt porcelain 樺樹（150，冰晶之間；104 時被冰晶擋住）、熔岩 Ember crown（100）、虛空 Polar night 雲杉（112），都是同一支烘焙腳本、同一個 baked 受光。PBR 風格（Porcelain、Polar night）直接拿貼圖平均色 × 頂點色就有樣子，沒另外烘 PBR。對照圖 `far_four.jpg`、`far_four_crops.jpg`、`far_ICE.png`。`preload()` 改成只要開局地形那一棵；換到別的地形時是畫到才載。

## 沒驗證的範圍

- §1～§5 的數字取自 TreeGen 的文件與 README（12-15）；§6 是 12-17 實際匯出、烘焙、在引擎裡拍的。
- 手機效能與 iPhone 實機外觀沒量；ios:sim 只證明不崩。
- 導播特寫（樹約 300 px）沒拍；換地形後那棵樹晚載入會不會看到它突然冒出來，沒拍。
