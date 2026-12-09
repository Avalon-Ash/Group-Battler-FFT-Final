# 交接

> 更新 2026-12-09 傍晚（3D 線合併進 main）。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)。
> 12-05 前的完整交接：文件分支版 [archive/HANDOFF-2026-12-05-bridge.md](archive/HANDOFF-2026-12-05-bridge.md)（最新）、程式分支版 [archive/HANDOFF-2026-12-05.md](archive/HANDOFF-2026-12-05.md)（較舊）。

## 0. 下一棒從這裡開始（12-09 傍晚，合併線）

- **位置**：3D 線（`feat/r3d-seams`）已合併進 `main`（合併提交 `538366ea`；2D 打光維持 main 回退後的行為，`perf:fidelity:lit` 全 0 差異）。之後從 `main` 開 `feat/dual-pipeline` 做 [待辦](TODO.md#雙管線排程12-09-使用者決定) 的階段 2～4（3D 可讀性、預設 3D＋開關、2.5D 對齊 3D）；各階段做完回報上層主席（`local_31cc1742…`「TODO 待問開卡問題」），由他問使用者合併與 push。下面是 last-mile 線（包 0～8）收尾時的紀錄，目標 fft-anchor §6 盲評**沒過**（卡在可讀性否決項）。
- **已提交**（`feat/r3d-seams`）：包 0～4、4a 地被層、側面三區、A4 `?light=low`＋焦痕、P2～P7 旗標（見 `git log`）；第四棒：0d 外圈降光 `f5218cde`、包 5 脈動／投影挖洞／佈景長出 `dce1506b`、包 6 島底鐘形 `eeafd0e5`、手機回饋（`cam=close` 退到 1.38、移軸清楚帶跟著島走並照 CSS 像素糊）`2bc79203`、smoke 對位量測修正 `ad39c0d3`、盲評修正兩輪 `5eb09d2a`＋`4c72ae47`。板都在 `plans/render-arch/look/r14/`。
- **smoke 對位偶發紅的根因**（`ad39c0d3`）：洋紅分類器吃到場景的粉紫元素（虛空發光菌、脈動的障礙物紫光），地形隨機。改成有標記、沒標記兩張截圖比差異，門檻不動；三連跑 0.044～0.14 px。
- **包 8 盲評**（題目 `tools/ui-e2e/out/deliver/review-prompt-r14.md`；Sonnet＋Neon high 每輪都換新實例，取低分）：v3 板 `board_blind_default_v3.jpg`／`board_blind_low_v3.jpg` 色調／主從／細節／體積：預設 4／3／3.5／3.5、`light=low` 4／3.5／4／4。v4 板 `board_blind_*_v4.jpg` 只評主從與可讀性：Sonnet 3.5、可讀性約 3（過但保留），Neon 主從 2、可讀性 1 → **沒過**，上層主席規定不再調。剩下的否決集中在冰原、虛空的地面與地被高反差（黑白碎冰、紫刺、泛紫光地板）蓋過戰鬥字與格線，外圈紅格比 2D 暗；熔岩兩位都判最好。**技能名不是渲染問題**：名牌和血條同畫在 GL 上面的 2D 畫布（不進泛光）；v3 前的否決是截圖時機（board2 暫停 90 幀，浮字照實際時間淡完，A 是 12-08 拍的還有字），`58f3d1bf` 起 board2 暫停後凍結浮字壽命、2D 也重拍。後續（上層主席 12-09 說不做）：施法圈與警告格那一格的地被壓暗，地被著色器沒有逐格資料，要另加機制。
- **盲評修正內容**：冰原、虛空地被的自發光降到原值 1/3 以下、亮色小物在內圈權重減半（地被種類新欄位 `inner`）；單位腳下地被壓到 0.5（`UNDER_UNIT_DIM`，沿用壓扁權重；施法圈與警告格沒有逐格資料，沒做）；格線淡化外圈 0.6、內圈 0.3（`RIM_FADE_CENTER`）；預警格薄底 0.48、下限 0.75（走畫家橋的不受光材質，不吃 `light=low`）。
- **包 7 頓挫**（`bench-gate:worst --gpu=high`，log `tools/ui-e2e/out/lm/bench_p7_before.log`）：平均 111.6 FPS、p95 15.8 ms、最長 116.5 ms；量測窗內畫家橋首次上傳 106 次。VFX 零件執行時才依參數烘、光束還用位置當種子，沒有可預載的清單；要預載得先量化種子、建零件目錄，屬架構改動，列提案沒做。
- **繪製次數**：中位 152、最大 345，門檻 140 判紅。門檻出自 `render-arch.md` 第 301 行，閘門 `05146f7a`（11-30）提交時就是紅的；當時沒有障礙物真模型與地被層，現在兩者都預設開。沒放寬，等上層主席判。
- **液面**（Kindle 水切面）沒做，列提案：要新的繪製與半透明著色器。
- **重量測（包 8）**：閘門 `bench-gate:worst`（內顯）判紅綠那趟（釘 `cover=0&obst3d=0`）繪製中位 151、最大 375，紅（門檻 140 不動）；出貨設定資訊列中位 146、最大 348。`perf:guard`：保真全過；第一次 2D 的 MAGMA 32.5 ms 超線，重跑 `perf-ab --assert` 全過（雜訊，這輪沒碰 2D）。`r3d:load-check` 預設與 `light=low`、`cam=close`、`tilt=1`、`fall=1`、`dots=1` 全過（開門後沒有新編的著色器）。`r3d:shots` 抓到包 5 的脈動用了實際時間（戰鬥暫停還在動），已改成戰鬥時間（和地被的風一致），重跑剩冰原影子邊緣（已知）與虛空平移 2.15%（門檻 2%，新的，沒查）。`r3d:xray-check` 紅：樹淡出時腳下影子跟著挖洞（包 5 的設計），改到單位框外的地面，和這支檢查的規則衝突；拿掉挖洞或改檢查要上層主席決定，兩邊都沒動。`ios:sim` 未跑（第一次沒帶 `--name/--url`，重跑被收尾中止）。最後一次 `npm test`：只有 `AgentRunner`（已知 Windows 時序測試）失敗。
- **量測紀律**：每包只跑一次 lint、test、build、`runtime-smoke --query=r3d=1`＋一張對照板；重量測只在包 8。跑重量測時不能改原始碼（Vite 熱重載會讓結果全 0）。
- **截圖工具（不進版控）**：`tools/ui-e2e/out/lm/shot.mjs <地形> <tick> r3d`（TAG、EXTRA、`PHONE=1`、`DIRECTOR=1`；在 repo 根目錄跑；tick 沙漠 397、森林 198、冰原 432、熔岩 163、虛空 311）；盲評板用 `tools/ui-e2e/out/deliver/board2.mjs <地形> <tick> r3d`（TAG、EXTRA）拍，和 2D 同一刻，再 `python tools/ui-e2e/out/lm/board.py <out.jpg> "A=…/{S}_2d.png" "B=…/{S}_r3d<TAG>.png" --ref` 拼板。

## 1. 現況

- **分支**：`feat/r3d-seams` 已併進 `main`（12-09），之後不再用；新工作從 `main` 開分支。查版本 `git log -8 --oneline`。
- **3D 線的期限（使用者 12-05）**：整體仍偏好 Pages 上的 2D 舊版，也比較穩；電腦看 00020 也覺得卡。**下週（12-07 起）是最後一輪**，只做肉眼看得出的事：地面色調與對比、技能光照到地面、頓挫；不再做拆解式量測。結束時交同回放的 2D／3D 並排與可玩網址，由使用者判去留。達不到就封存等下一代模型；留下來就和 2D 用切換並存。
- **最新部署**：Cloud Run revision `tactical-os-00026-ndl`（12-09，`b9e1cde4`＝3D 線合併後的 `main`），`https://tactical-os-450392589080.asia-east1.run.app`；3D 加 `?r3d=1`。GitHub Pages 跟著 12-09 的 push 更新成同一版。
- **最後一輪已開案（12-06）**：[開案書 fft-anchor](plans/render-arch/fft-anchor.md)，以 FFT 截圖取樣定色，加場景細節。包 1 五個地形都改了（底色降彩度、背景改冷色；使用者 12-06 同意沙漠方向後套完），[五地形對照板](plans/render-arch/look/r13/board_terrain_p1.jpg)、[沙漠戰鬥對照板](plans/render-arch/look/r13/board_desert_p1.jpg)；`r3d:shots` 色調檢查全綠，剩熔岩與冰原的影子邊緣兩項紅（改前就有，開案書 §5）。使用者 12-06 改了下一步：不直接做包 2，先重定「小物件與地形」的方向（FFT 的地圖是設計過的：遺跡、斷崖、水流；本作是千篇一律的隨機生成）。參考圖在 `C:\Git\_art_study\fft-ref\`，不進 repo。
- **場景設計已定案（12-06 深夜），進試作**：[scene-design](plans/render-arch/scene-design.md)。使用者 12-06：計畫同意；不做手工地圖，高低差與路用算的，靠障礙物豐富度與場景接合一體化；瓶頸是 token，不做無用量測與微修改。定案在 §5.2：配方表（階地、山口、後緣高台、中央脊道，舊碗留作回退）、先連路再長地形、障礙物依結構擺、路格存進快照選填欄位、格內不放水。兩次會談都是兩方（Neon high；Codex 見底，Astra 缺席），紀錄在 `scene-design-talk-agy.md`、`scene-design-talk2-agy.md`。之後照 §9 的順序。
- **試作進度（12-07）**：沙漠 × 階地的生成器（`8f4d0059`，Neon medium 實作、主席審）與 3D 路面底色（`10def2dd`）已在這條線上，[ADR 0044](adr/0044-map-recipes-and-road-cells.md)。lint、build、`runtime-smoke`（2D 與 `?r3d=1`）綠；完整測試只剩 `AgentRunner` 逾時待單獨重跑（已知的 Windows 時序測試）。[新舊對照板](plans/render-arch/look/r13/board_scene_proto.jpg)、[開戰對照板](plans/render-arch/look/r13/board_scene_proto_battle.jpg)已交（截圖腳本在 `tools/ui-e2e/out/scene-proto/`，不進版控）。路只在 3D 上色，2D 看不出路。**等使用者看對照板**，看之前不調參數。
- **基準已重錄（12-07，使用者決定留階地）**：沙漠兩張保真基準與平衡指紋，`6b5861e8`（背景 0 差異、其餘 5 張沒動；重錄後 `perf:guard` 全過、指紋 180/180）。`balance:sim` 200 場前後：全部 111:89 → 113:87，沙漠 40 場 20:20 → 22:18。
- **第三版通過（使用者 12-07 深夜看對照板）**：地形與接地兩題都答「過」。① 地形 `7d2faac7`：成對新月沙丘的高度場（迎風緩坡、少數背風面是崖）、中央平、兩翼均等；障礙物全場均勻（間距 3，放不下降到 2）。② 接地 `8d520d91`、`72a83496`、`6bb201c9`：障礙物那一格換岩地（`ROCK_CELL_STRENGTH`）、模型半埋並每格固定傾斜、碎石墩。③ 基準已重錄 `635783cc`（沙漠兩張＋平衡指紋；其餘 0 差異，重錄後 `perf:guard` 全過、指紋 180/180）。[地形對照板](plans/render-arch/look/r13/board_terrain_v3.jpg)、[接地對照板](plans/render-arch/look/r13/board_obstacle_ground_v2.jpg)。「高地多的一方勝率」與第三版的 `balance:sim` 未量。重抽上限 40，降到 16 時 600 組全過。bundle 餘裕約 3.7 kB，再紅列成要決定的事。
- **前兩版紀錄**：破碎台地 `d15aa504`、往碗型靠 `0658acf8`，[三欄對照板](plans/render-arch/look/r13/board_terrace_bowlish.jpg)；程式已被第三版取代。
- **障礙物真模型（3D 版預設開，`?obst3d=0` 關回精靈；[ADR 0045](adr/0045-obstacle-models-and-rock-cells.md)）**：沙漠已過代表素材關卡。`f5f3d993` 接上開門前預載、著色器暖機、記憶體帳本（實跑：開門 36 支著色器、開戰 6 秒後 36 支；帳本 94 KB）；被模型擋住的單位靠既有剪影，不另外處理。**森林（12-07 深夜）**：第一版用 Kenney 的樹，使用者：「新的樹也太醜，完全照舊的捏很難嗎」→ 改用和舊精靈同四棵的 KayKit 樹（`bake_obstacle_glb.py` 把貼圖色烘成頂點色的 glb），[森林對照板](plans/render-arch/look/r13/board_obstacle_forest.jpg)，使用者 12-07 同意。**教訓：其餘地形的模型一律先用舊精靈的來源（`tools/assets/blender/render_obstacle.py` 的 TYPES），不另找素材**。**冰原、熔岩、虛空（12-07 深夜）**：`export_obstacle_prisms.py` 用同一套 `build_prisms` 與種子從 Blender 4.5（`C:\Git\_asset_staging\tools\blender\`）匯出 12 個 glb，發光部位照舊精靈同一張遮罩烘成每面的 `_GLOW`，在共用材質裡加進自發光（沙漠、熔岩、虛空各實跑一次：開門 36 支著色器、6 秒後 36 支、開門後沒有新編的；這三種腳下那一格不換岩地（`plainCell`，乘色會把亮邊很亮的地塊壓成黑坑）；本體色是精靈常數的 3 倍（`DARK_BODY_LIFT`，精靈不受光）；五個地形的模型共 733 KB、帳本 1.08 MB，開門前全載）。[三地形對照板](plans/render-arch/look/r13/board_obstacle_prisms.jpg)，等使用者看。和精靈的差別：即時受光（熔岩的柱子偏暖褐）、沒有描邊、發光不脈動。`ios:sim`（12-07，`?r3d=1` 與 `?r3d=1&obst3d=1` 各一趟，場景隨機、各一個樣本）：兩趟都沒有判紅，警告項相同（畫家橋首次上傳、兩個擴充）；開 obst3d 那趟 worldScale 0.45（不開 0.6），原因未查。**預設打開（12-07 深夜，使用者同意）**：3D 版預設畫真模型，`?obst3d=0` 關回精靈。翻開後 `r3d:xray-check` 紅（模型沒有擋住頭肩時的局部淡出），已補：模型材質用和精靈同一條式子把頭肩範圍內的片段丟掉，重跑通過。`r3d:shots` 只驗地形，腳本內釘 `obst3d=0`（門檻沒動；仍是熔岩與冰原影子邊緣兩項已知的紅）；開著模型時每個場景多 8～14 次繪製（32～39 次），取樣點落在模型上時色調項會紅（沙漠、森林各有一趟側面最暗值 11.7、8.3，低於下限 12，原因未逐項查），預設畫面的外觀以使用者看過的對照板為準。`r3d:load-check`、`runtime-smoke`、開門探針（森林，36 支、沒有晚編的）通過。**還沒做**：發光脈動；模型的投影不跟著局部淡出挖洞；`ios:sim` 那次 worldScale 0.45 對 0.6 的差異沒查（各一個樣本、場景隨機）。`r3d:load-check` 這輪有一次「開門後戰鬥沒前進」失敗，重跑通過、未重現。
- **S1 群落與留白（12-07 深夜，只做沙漠）**：照 scene-design §6 做成小物件的佈景場（純渲染，不動生成器與障礙物擺放）。`GroundDecor.groundDecorField` 依崖腳（`RIDGE_DROP_TIERS`）、鄰接障礙物、路邊與雜湊算每格放 0～3 顆碎石（第一顆最大）；中心留白、路格、障礙物格為 0，相鄰格的組一定不同（三色著色）。參數在 `R3D_DECOR_SCATTER`（只登記沙漠，其餘地形照舊）；每格畫哪一組改由新的 instance 屬性 `aTileDecor` 帶，`aTile.z` 不再帶正負號。60 顆種子的有小物件格占 38%。[對照板](plans/render-arch/look/r13/board_s1_scatter.jpg)，**等使用者看**；看過才走 S4（沙漠主地標與落瀑）。**終審（12-07，Fable）**：diff 與對照板對得上，沒有要擋的缺陷；記兩件不順手改的：① 中心點 `{0,0}` 現在定義在三處（`planMap.ts`、`terrace.ts`、`GroundDecor.ts` 的 `FIELD_CENTER`），要收成一處屬解耦提案；② `tests/GroundDecorScatter` 的「同款不相鄰」由三色著色保證恆真，`TerrainMesh` 把佈景場寫進 `aTileDecor` 那段沒有單元測試，證據是對照板與 `runtime-smoke`。截圖腳本 `tools/ui-e2e/out/scene-proto/s1shot.mjs`（不進版控；改前圖是在頁面裡拿掉沙漠的登記重截的，單位位置與一個障礙物不同）。
- **第二層還沒做**：自動生成的源流研究在 scene-design §2.1（模擬城市初代的鄰格查表、Townscaper）；本作目前只有「路格換底色」，邊緣查表、障礙物依鄰居換模型、裝飾只認特定形狀分別落在 S2、S3a、S1／S4。
- **fx-tone（特效亮部保色相）**：P1 沒過停下條件（光暈彩度只往 2D 靠 0.013，門檻 0.03；最重回放每幀多畫平均 136 次）。12-05 外部整頓把它提交成 `1ac728a8`；使用者 12-05 決定**留程式、預設關**（`?fxtone=1` 開）。`npm run r3d:fxtone-check` 因此照實紅在彩度那一項。[開案書 §11](plans/render-arch/fx-tone.md)
- **光影差距的結論（12-04）**：中央 3D 比 2D 亮約 16、彩度低約 0.1，近白反而比 2D 少；不是哪一類特效的問題。00020 對照板上差距在地面偏黃偏亮偏平、技能光沒染到地面。[對照板](plans/render-arch/look/r12/board_fxtone_center.jpg)
- **12-05 量過**：材質沒有 2K（單位圖集 512，只有桌機陰影圖 2048）。最重回放內顯 45 秒約 86～90 FPS，有 100 ms 以上的單幀頓挫；量測窗內貼圖首次上傳 92～103 次是嫌疑，未證實。
- **`main`**：12-09 併入 `origin/main`（README `703d9d77`）與 3D 線；合併後 lint、`npm test` 2132 項、build、`runtime-smoke`（2D 與 `r3d=1`）、`perf:guard`、`perf:fidelity`（含打光組）全綠；`e2e:ui` 377 過、1 項是 main 11-29 起就有的 touchmove console 警告（已知）。3D 旗標後面另有合併前就紅的 `r3d:capture-check`（OVERLAY 缺、純色數不符，seams `a3a15d07` 上同樣紅）。12-09 已 push（`703d9d77..b9e1cde4`），本機與遠端一致；本機分支只剩 `main` 與 `feat/dual-pipeline`（舊分支 12-09 已刪或轉成 `archive/<原名>` 標籤）。
- **12-05 外部整頓**（[說明](plans/cleanup-rationale-2026-12-05.md)，主席已審）：未提交的實驗存成 `exp/r3d-direct`、`exp/r3d-floor`、`exp/r3d-nostencil`，相關工作樹已拆；`_wt_r3d_upload`、`_wt_r3d_seams` 也已刪。拿掉 hook 的 `requireRenderSpec` 硬擋（它誤擋非渲染派工；座標協議的要求仍在 `CLAUDE.md` 與 `AGENTS.md`），`DocDrift` 排除 `docs/archive/`、拿掉方框檔頭名稱檢查。
- **工具遺失**：12-04 量測用的 `board6.mjs`、`split.py`、`unitstat2.py`、`aces.py` 原本在已拆的工作樹 `tools/ui-e2e/out/`，沒有副本；下週只補最小夠用的並排與頓挫取證（同回放 2D／3D 並排、單幀時間），不重建拆解式量測框架；`board6` 有載入競態，借用前要先修。
- **額度**：12-06 週額度已重設（週 0%、Fable 0%）。

## 2. 等使用者回答

- 看過 Cloud Run 00024 的同回放網址（2D `/?replay=deliver-<地形>.json`、3D 加 `r3d=1`）後，3D 的去留。
- Cloud Run 00024（技能光、島緣佈景、群聚發白修正與整體光量 0.85）手機看過的回饋；群聚對照板看過後的後續。
- 00020 手機看完的回饋（保色相當時開著；開關肉眼幾乎看不出差別）。
- PLAY 類 MOBA 手感：實玩後列出最影響手感的 3～5 個痛點（[待辦](TODO.md#play-手感線12-05-外部整頓提出)）。
- 沙漠岩柱影子：12-03 同意先不加，等手機測完再談。
- last-mile 提案（上層主席與前一棒都建議採用，預設關，等使用者選）：P1 色調曲線保色相 `?tonecurve=hue`、P2 鏡頭拉近（旗標 `?cam=close` 還沒做，交給既有導播鏡頭），板 `plans/render-arch/look/r14/board_p2_proposals.jpg`。P3 墨線、P4 不做（上層主席 12-09 裁定）。
- last-mile 代做的決定（使用者離線，上層主席授權）：① 包 1 縮圈紅格與格線壓暗、包 2 地面保色相壓縮、包 3 降彩度、包 4 沙漠石板，退回各自 `git revert`；② 地被層森林第三版：Quaternius CC0 模型（短草、細草、高草、苜蓿、兩種花簇、蕨、菇、卵石）烘成 `public/assets/cover3d/`（葉片圖集＋alphaTest），每種一個 InstancedMesh、世界雜訊成片、全場約 2800 株；草量讓格頂往綠拉、格線淡化（`RIM_FADE`）；第二版的程序造形已刪（`?cover=0` 回精靈；退回 `git revert` 該 commit）；③ 樹冠兩階受光（`R3D_OBSTACLE.CEL`，造形表拿掉 `cel` 即關）；④ 地被層套到五個地形（12-09，上層主席同意）：沙漠乾草叢仙人掌碎石、冰原霜草冰晶雪堆、熔岩焦草焦枝餘燼石黑曜碎片、虛空暗紫草發光菌符文片晶芽；r3d:shots 釘 `cover=0`；手機（`pointer: coarse`）候選點減半；調整在 `R3D_GROUND_COVER.BIOMES`，單一地形拿掉登記即回精靈；⑤ 熔岩格線為過檢查略回亮（`rimGlow` 0.4、裂紋 `6e260a`，`c897a9bf`）；⑥ 側面三區（B2）：頂緣唇、轉角隅石、中段砌石，五地形各一組 `R3D_SIDE_ZONES`（熔岩玄武岩柱、虛空石板縫微光），`?sides=0` 關、退回 `git revert` 該 commit；側面變暗可能讓 r3d:shots 側面最暗值紅，包 8 量。
- last-mile 第四棒代做（預設開）：⑨ 包 5 障礙物發光脈動、投影跟著頭肩淡出挖洞、佈景換場長出（`dce1506b`）；⑩ 包 6 島底鐘形（中央柱深多 16、往外遞減，`?bell=0` 關；板 `board_p6_bell.jpg`）。退回各自 `git revert`。液面（Kindle 水切面）沒做，列提案：要新繪製與半透明著色器。
- last-mile 第三棒代做（預設關，等使用者選）：⑦ `?light=low` 低環境光（半球 ×0.35、補光 ×0.3、主光 ×0.7）＋焦痕，上層主席與主席建議採用，關掉＝不帶參數；⑧ P2 `?cam=close`、P5 `?tilt=1`、P6 `?fall=1`、P7 `?dots=1`，主席建議先給使用者看 P2，P5 配 P2 用，P6、P7 是口味。退回各自 `git revert c2036508`／`3cde9107`。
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
