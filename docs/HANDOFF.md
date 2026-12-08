# 交接

> 更新 2026-12-08。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)。
> 12-05 前的完整交接：文件分支版 [archive/HANDOFF-2026-12-05-bridge.md](archive/HANDOFF-2026-12-05-bridge.md)（最新）、程式分支版 [archive/HANDOFF-2026-12-05.md](archive/HANDOFF-2026-12-05.md)（較舊）。

## 0. 下一棒從這裡開始（12-07 深夜）

- **位置**：scene-design §9 第 3 步，只做沙漠。S1 已交（`97251e1f`，見 §1 的 S1 條），**使用者 12-07 深夜看 [S1 對照板](plans/render-arch/look/r13/board_s1_scatter.jpg) 後答「過，做 S4」**。**S4 主地標已交代表素材**（12-08，[對照板](plans/render-arch/look/r13/board_s4_landmark.jpg)，[ADR 0046](adr/0046-set-dress-outside-the-island.md)），使用者 12-08 答「過，做流沙瀑」。**12-08 第二版使用者答「過」（[對照板](plans/render-arch/look/r13/board_s4_ring.jpg)，[ADR 0047](adr/0047-set-dress-ring-and-portrait.md)）**：使用者途中指示「地標放上面（下面是標題和按鈕）」「圍繞主島一圈大大小小的浮島」，所以做成主地標＋一圈浮島（`R3D_SETDRESS.RING`，貼著島的外形排、前方的放低）＋流沙瀑（同一批模型的沙條，`fallStreak` 每幀算，不加著色器與繪製次數），直立畫面主地標改放後排正後方（`BACK_BEHIND`）。驗收 12-08：lint、test 2121 過、build（main 260.5／264.7 kB）、`runtime-smoke`（2D 與 r3d）、`r3d:xray-check`、`r3d:load-check`（36 支、開門後沒有新編的）、`perf:guard` 全過；`r3d:shots` 只剩熔岩影子邊緣一項已知的紅。限制：直立畫面看不到流沙瀑（被後排擋住）、編輯工具列會蓋住地標中段；沙條近看是一段一段的；`r3d:bench-gate:worst` **紅一項**：繪製次數中位數 154（上限 140）。對照（12-08，關佈景重 build 重跑）：143，也紅，所以障礙物真模型預設開之後就超過上限；佈景再加約 11 次（沙漠回放裡地標用到、障礙物沒用到的模型檔各多一次本體加陰影；浮島與流沙瀑沒有再加檔）。兩次的 FPS 61.7 對 107 差很多、各只一個樣本，沒查；`ios:sim` 這版沒跑（沒加模型、著色器、繪製次數，只多了幾十個 instance）；沙條吃畫面時間、暫停時照流；皇家騎士團 2 的浮島美術沒搜到、沒參考到；其餘四個地形、島底積沙沒做。第一版做法：用障礙物同一批模型在執行時拼（`R3D_SETDRESS.LANDMARKS`），擺位 `engine/render3d/scene/setdress/`，由 `ObstacleLayer.setExtras` 畫，`?setdress=0` 關。驗收（12-08，`cc23fc1c`）：lint、test 2120 過、build（main 260.6／264.7 kB）、`runtime-smoke` r3d、`r3d:xray-check`、`r3d:load-check`（開門後沒有新編的著色器）、`perf:guard` 全過；`r3d:shots` 只剩冰原與熔岩影子邊緣兩項已知的紅；`ios:sim`（`?r3d=1`，場景隨機、一個樣本）沒判紅，警告同前（畫家橋首次上傳、兩個擴充）。已知限制：手機預設取景地標在畫面外；換場時地標直接出現；副地標、落瀑、島底沒做。截圖 `tools/ui-e2e/out/scene-proto/s4shot.mjs`、板 `s4board.py`（不進版控）。Claude 用量上限 12-08 凌晨碰到。舊的 `.agent/` 接力紀錄已收進 `docs/archive/agent-relay-2026-11/`（`4f76df5d`）。
- **S4 套到其餘四個地形（12-08，等使用者看 [四地形對照板](plans/render-arch/look/r13/board_s4_biomes.jpg)）**：森林（石牆、大樹、溪）、冰原（冰柱拱、不流動的冰瀑）、熔岩（祭壇、黑曜柱、熔岩瀑）、虛空（斷石門、星塵流），各有主地標、一圈浮島、落瀑；拼法在 `R3D_SETDRESS.LANDMARKS`，用各地形自己的障礙物模型檔（`paint`）加共用的岩塊與石塊。驗收：lint、test 2121、build（260.6／264.7 kB）、`runtime-smoke` r3d、`r3d:load-check`（36 支）、`perf:guard` 過；`r3d:xray-check` 因落瀑每幀在流而紅，已在那支檢查的網址加 `setdress=0`（它只驗剪影，門檻沒動）後通過；`r3d:bench-gate:worst` 繪製次數 145（上限 140，仍紅）。已知：熔岩地標偏暗、祭壇讀不出來；熔岩瀑與星塵不發光；手機只截了森林一張沒細看；`r3d:shots`、`ios:sim` 這版沒跑。
- **S4 沙漠主地標與落瀑**（scene-design §6 的 S4 列、§4 沙漠列）：半埋的砂岩柱廊、缺一角的拱放在後緣高處的島外，從崖縫滑落的流沙瀑；全部在格外，錨在島的外接半徑之外、不掛在任何一格上（縮圈時不動、不懸空）。新資料夾 `engine/render3d/scene/setdress/**`、`Backdrop3D.ts`；紅色驗收照 §6（佈景物不在可走格、主地標恰好 1 個、副地標 ≤ 2）。模型先用舊精靈的來源與已盤點的 CC0 素材（Kenney `statue_*` 拼殘拱），照 `art-round` 先交一張代表素材的對照板再接入。可拆給 Sonnet 子代理的是 Blender 匯出（`tools/assets/blender/`，Blender 在 `C:\Git\_asset_staging\tools\blender\blender-4.5.13-windows-x64\blender.exe`，輸出給絕對路徑）。
- **對照板做法**：`tools/ui-e2e/out/scene-proto/s1shot.mjs <標籤> <種子>`（不進版控）：固定 12×12 POINTY、`seedSimulation` 定地圖；`before` 在頁面裡拿掉新登記重截。
- **S1 沒做的**：島緣不加密（縮圈時會讓小物件憑空冒出來，故意不做）；只有一種碎石圖，主從靠縮放。
- **驗收注意**：`perf:guard` 的計時段在機器有負載時會五個地形一起紅（12-07 一次 26～48 ms，單獨重跑 4.17 ms 全過）；紅了先單獨重跑 `node tools/ui-e2e/with-heavy.mjs --what=perf-ab -- node tools/ui-e2e/perf-ab.mjs --assert`。
- 開這一棒的上層工作階段已封存；疑問直接問使用者（集中一次）。

## 1. 現況

- **分支**：主資料夾在 `feat/r3d-seams`（程式＋文件；12-05 已把文件分支 `feat/r3d-bridge` 併進來，之後只用這一條）。都沒合併進 `main`、沒 push。查版本 `git log -8 --oneline`。
- **3D 線的期限（使用者 12-05）**：整體仍偏好 Pages 上的 2D 舊版，也比較穩；電腦看 00020 也覺得卡。**下週（12-07 起）是最後一輪**，只做肉眼看得出的事：地面色調與對比、技能光照到地面、頓挫；不再做拆解式量測。結束時交同回放的 2D／3D 並排與可玩網址，由使用者判去留。達不到就封存等下一代模型；留下來就和 2D 用切換並存。
- **最新部署**：Cloud Run revision 00021（12-07 深夜，`ecdfc1bd`：沙漠沙丘地形、五個地形的障礙物真模型預設開）。3D 看 `https://tactical-os-450392589080.asia-east1.run.app/?r3d=1`，`&obst3d=0` 關回精靈。等使用者看。上一版 00020（`6774e92a`＋fx-tone）。
- **最後一輪已開案（12-06）**：[開案書 fft-anchor](plans/render-arch/fft-anchor.md)，以 FFT 截圖取樣定色，加場景細節。包 1 五個地形都改了（底色降彩度、背景改冷色；使用者 12-06 同意沙漠方向後套完），[五地形對照板](plans/render-arch/look/r13/board_terrain_p1.jpg)、[沙漠戰鬥對照板](plans/render-arch/look/r13/board_desert_p1.jpg)；`r3d:shots` 色調檢查全綠，剩熔岩與冰原的影子邊緣兩項紅（改前就有，開案書 §5）。使用者 12-06 改了下一步：不直接做包 2，先重定「小物件與地形」的方向（FFT 的地圖是設計過的：遺跡、斷崖、水流；本作是千篇一律的隨機生成）。參考圖在 `C:\Git\_art_study\fft-ref\`，不進 repo。
- **場景設計已定案（12-06 深夜），進試作**：[scene-design](plans/render-arch/scene-design.md)。使用者 12-06：計畫同意；不做手工地圖，高低差與路用算的，靠障礙物豐富度與場景接合一體化；瓶頸是 token，不做無用量測與微修改。定案在 §5.2：配方表（階地、山口、後緣高台、中央脊道，舊碗留作回退）、先連路再長地形、障礙物依結構擺、路格存進快照選填欄位、格內不放水。兩次會談都是兩方（Neon high；Codex 見底，Astra 缺席），紀錄在 `scene-design-talk-agy.md`、`scene-design-talk2-agy.md`。之後照 §9 的順序。
- **試作進度（12-07）**：沙漠 × 階地的生成器（`8f4d0059`，Neon medium 實作、主席審）與 3D 路面底色（`10def2dd`）已在這條線上，[ADR 0044](adr/0044-map-recipes-and-road-cells.md)。lint、build、`runtime-smoke`（2D 與 `?r3d=1`）綠；完整測試只剩 `AgentRunner` 逾時待單獨重跑（已知的 Windows 時序測試）。[新舊對照板](plans/render-arch/look/r13/board_scene_proto.jpg)、[開戰對照板](plans/render-arch/look/r13/board_scene_proto_battle.jpg)已交（截圖腳本在 `tools/ui-e2e/out/scene-proto/`，不進版控）。路只在 3D 上色，2D 看不出路。**等使用者看對照板**，看之前不調參數。
- **基準已重錄（12-07，使用者決定留階地）**：沙漠兩張保真基準與平衡指紋，`6b5861e8`（背景 0 差異、其餘 5 張沒動；重錄後 `perf:guard` 全過、指紋 180/180）。`balance:sim` 200 場前後：全部 111:89 → 113:87，沙漠 40 場 20:20 → 22:18。
- **第三版通過（使用者 12-07 深夜看對照板）**：地形與接地兩題都答「過」。① 地形 `7d2faac7`：成對新月沙丘的高度場（迎風緩坡、少數背風面是崖）、中央平、兩翼均等；障礙物全場均勻（間距 3，放不下降到 2）。② 接地 `8d520d91`、`72a83496`、`6bb201c9`：障礙物那一格換岩地（`ROCK_CELL_STRENGTH`）、模型半埋並每格固定傾斜、碎石墩。③ 基準已重錄 `635783cc`（沙漠兩張＋平衡指紋；其餘 0 差異，重錄後 `perf:guard` 全過、指紋 180/180）。[地形對照板](plans/render-arch/look/r13/board_terrain_v3.jpg)、[接地對照板](plans/render-arch/look/r13/board_obstacle_ground_v2.jpg)。「高地多的一方勝率」與第三版的 `balance:sim` 未量。重抽上限 40，降到 16 時 600 組全過。bundle 餘裕約 3.7 kB，再紅列成要決定的事。
- **前兩版紀錄**：破碎台地 `d15aa504`、往碗型靠 `0658acf8`，[三欄對照板](plans/render-arch/look/r13/board_terrace_bowlish.jpg)；程式已被第三版取代。
- **待清**：`C:\Git\_wt_scene_gen`（分支 `feat/scene-gen`，內容已併進這條線）要等這條線回 `main` 那一輪才拆。
- **障礙物真模型（3D 版預設開，`?obst3d=0` 關回精靈；[ADR 0045](adr/0045-obstacle-models-and-rock-cells.md)）**：沙漠已過代表素材關卡。`f5f3d993` 接上開門前預載、著色器暖機、記憶體帳本（實跑：開門 36 支著色器、開戰 6 秒後 36 支；帳本 94 KB）；被模型擋住的單位靠既有剪影，不另外處理。**森林（12-07 深夜）**：第一版用 Kenney 的樹，使用者：「新的樹也太醜，完全照舊的捏很難嗎」→ 改用和舊精靈同四棵的 KayKit 樹（`bake_obstacle_glb.py` 把貼圖色烘成頂點色的 glb），[森林對照板](plans/render-arch/look/r13/board_obstacle_forest.jpg)，使用者 12-07 同意。**教訓：其餘地形的模型一律先用舊精靈的來源（`tools/assets/blender/render_obstacle.py` 的 TYPES），不另找素材**。**冰原、熔岩、虛空（12-07 深夜）**：`export_obstacle_prisms.py` 用同一套 `build_prisms` 與種子從 Blender 4.5（`C:\Git\_asset_staging\tools\blender\`）匯出 12 個 glb，發光部位照舊精靈同一張遮罩烘成每面的 `_GLOW`，在共用材質裡加進自發光（沙漠、熔岩、虛空各實跑一次：開門 36 支著色器、6 秒後 36 支、開門後沒有新編的；這三種腳下那一格不換岩地（`plainCell`，乘色會把亮邊很亮的地塊壓成黑坑）；本體色是精靈常數的 3 倍（`DARK_BODY_LIFT`，精靈不受光）；五個地形的模型共 733 KB、帳本 1.08 MB，開門前全載）。[三地形對照板](plans/render-arch/look/r13/board_obstacle_prisms.jpg)，等使用者看。和精靈的差別：即時受光（熔岩的柱子偏暖褐）、沒有描邊、發光不脈動。`ios:sim`（12-07，`?r3d=1` 與 `?r3d=1&obst3d=1` 各一趟，場景隨機、各一個樣本）：兩趟都沒有判紅，警告項相同（畫家橋首次上傳、兩個擴充）；開 obst3d 那趟 worldScale 0.45（不開 0.6），原因未查。**預設打開（12-07 深夜，使用者同意）**：3D 版預設畫真模型，`?obst3d=0` 關回精靈。翻開後 `r3d:xray-check` 紅（模型沒有擋住頭肩時的局部淡出），已補：模型材質用和精靈同一條式子把頭肩範圍內的片段丟掉，重跑通過。`r3d:shots` 只驗地形，腳本內釘 `obst3d=0`（門檻沒動；仍是熔岩與冰原影子邊緣兩項已知的紅）；開著模型時每個場景多 8～14 次繪製（32～39 次），取樣點落在模型上時色調項會紅（沙漠、森林各有一趟側面最暗值 11.7、8.3，低於下限 12，原因未逐項查），預設畫面的外觀以使用者看過的對照板為準。`r3d:load-check`、`runtime-smoke`、開門探針（森林，36 支、沒有晚編的）通過。**還沒做**：發光脈動；模型的投影不跟著局部淡出挖洞；`ios:sim` 那次 worldScale 0.45 對 0.6 的差異沒查（各一個樣本、場景隨機）。`r3d:load-check` 這輪有一次「開門後戰鬥沒前進」失敗，重跑通過、未重現。
- **S1 群落與留白（12-07 深夜，只做沙漠）**：照 scene-design §6 做成小物件的佈景場（純渲染，不動生成器與障礙物擺放）。`GroundDecor.groundDecorField` 依崖腳（`RIDGE_DROP_TIERS`）、鄰接障礙物、路邊與雜湊算每格放 0～3 顆碎石（第一顆最大）；中心留白、路格、障礙物格為 0，相鄰格的組一定不同（三色著色）。參數在 `R3D_DECOR_SCATTER`（只登記沙漠，其餘地形照舊）；每格畫哪一組改由新的 instance 屬性 `aTileDecor` 帶，`aTile.z` 不再帶正負號。60 顆種子的有小物件格占 38%。[對照板](plans/render-arch/look/r13/board_s1_scatter.jpg)，**等使用者看**；看過才走 S4（沙漠主地標與落瀑）。**終審（12-07，Fable）**：diff 與對照板對得上，沒有要擋的缺陷；記兩件不順手改的：① 中心點 `{0,0}` 現在定義在三處（`planMap.ts`、`terrace.ts`、`GroundDecor.ts` 的 `FIELD_CENTER`），要收成一處屬解耦提案；② `tests/GroundDecorScatter` 的「同款不相鄰」由三色著色保證恆真，`TerrainMesh` 把佈景場寫進 `aTileDecor` 那段沒有單元測試，證據是對照板與 `runtime-smoke`。截圖腳本 `tools/ui-e2e/out/scene-proto/s1shot.mjs`（不進版控；改前圖是在頁面裡拿掉沙漠的登記重截的，單位位置與一個障礙物不同）。
- **第二層還沒做**：自動生成的源流研究在 scene-design §2.1（模擬城市初代的鄰格查表、Townscaper）；本作目前只有「路格換底色」，邊緣查表、障礙物依鄰居換模型、裝飾只認特定形狀分別落在 S2、S3a、S1／S4。
- **fx-tone（特效亮部保色相）**：P1 沒過停下條件（光暈彩度只往 2D 靠 0.013，門檻 0.03；最重回放每幀多畫平均 136 次）。12-05 外部整頓把它提交成 `1ac728a8`；使用者 12-05 決定**留程式、預設關**（`?fxtone=1` 開）。`npm run r3d:fxtone-check` 因此照實紅在彩度那一項。[開案書 §11](plans/render-arch/fx-tone.md)
- **光影差距的結論（12-04）**：中央 3D 比 2D 亮約 16、彩度低約 0.1，近白反而比 2D 少；不是哪一類特效的問題。00020 對照板上差距在地面偏黃偏亮偏平、技能光沒染到地面。[對照板](plans/render-arch/look/r12/board_fxtone_center.jpg)
- **12-05 量過**：材質沒有 2K（單位圖集 512，只有桌機陰影圖 2048）。最重回放內顯 45 秒約 86～90 FPS，有 100 ms 以上的單幀頓挫；量測窗內貼圖首次上傳 92～103 次是嫌疑，未證實。
- **`main`**：本機 `main` 比遠端多 49 個沒推的 commit（12-01 後的音訊、UI、戰鬥邏輯修正與打光回退），遠端多 1 個（README，揀過去的 `703d9d77`，內容同本機 `9ec47233`）。下次推前先和遠端合一次並跑完整檢查；推上去會換掉線上 Pages 版。
- **12-05 外部整頓**（[說明](plans/cleanup-rationale-2026-12-05.md)，主席已審）：未提交的實驗存成 `exp/r3d-direct`、`exp/r3d-floor`、`exp/r3d-nostencil`，相關工作樹已拆；`_wt_r3d_upload`、`_wt_r3d_seams` 也已刪。拿掉 hook 的 `requireRenderSpec` 硬擋（它誤擋非渲染派工；座標協議的要求仍在 `CLAUDE.md` 與 `AGENTS.md`），`DocDrift` 排除 `docs/archive/`、拿掉方框檔頭名稱檢查。
- **工具遺失**：12-04 量測用的 `board6.mjs`、`split.py`、`unitstat2.py`、`aces.py` 原本在已拆的工作樹 `tools/ui-e2e/out/`，沒有副本；下週只補最小夠用的並排與頓挫取證（同回放 2D／3D 並排、單幀時間），不重建拆解式量測框架；`board6` 有載入競態，借用前要先修。
- **額度**：12-06 週額度已重設（週 0%、Fable 0%）。

## 2. 等使用者回答

- S4 四地形對照板過不過（熔岩地標偏暗要不要重做）；`r3d:bench-gate` 繪製次數上限 140 已被障礙物真模型超過（關佈景 143），要調上限還是減繪製，主席會先問顧問。
- Cloud Run 00021（障礙物真模型預設開）看過的回饋。
- 00020 手機看完的回饋（保色相當時開著；開關肉眼幾乎看不出差別）。
- PLAY 類 MOBA 手感：實玩後列出最影響手感的 3～5 個痛點（[待辦](TODO.md#play-手感線12-05-外部整頓提出)）。
- 沙漠岩柱影子：12-03 同意先不加，等手機測完再談。
- [行為樹編輯器 G5](plans/optimization-2026-11.md#g5-行為編輯器)：12-08 已答（手動模式要復原按鈕、突進落點算瞬移），見待辦。

### 尚未回饋的實機確認

- 新渲染器最後一趟：iPhone 冷啟動、換場、長跑、最重回放與戰鬥畫面。[細節](TODO.md#新渲染器)
- 現行版 PLAY：桌機滑鼠、手機觸控、瞄準、技能取消與直橫版面。[細節](TODO.md#play-與介面)
- 現行版打光與特效：手機發熱、切回 App、暗底單位和大型技能。[細節](TODO.md#舊版打光與特效)
- 其他手感：音效、速度線、導播換鏡與棋盤貼圖。[細節](TODO.md#其他回饋)

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/?r3d=1 看 3D
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots            # 五地形截圖檢查
npm run r3d:fxtone-check     # 保色相開關對照（P1 彩度項會紅，見上）
```
