# 交接

> 更新 2026-12-16（12-15 夜間長鏈：PLAY 手感線其餘各包、嚴格空值檢查、待辦小項，都在分支上沒合併沒 push，見 §2）。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)。
> 較舊的完整交接在 [archive/](archive/)（12-05 兩版）；3D 線各棒經過看 `git log` 與 [last-mile 開案書](plans/render-arch/last-mile.md)。

## 0. 下一棒從這裡開始

- **美術輪第四班（12-12 白天，Opus 主席只當路由；實作 Codex Sol xhigh、評審 Gemini API＋Codex 只讀取低分、終審 Fable API）**：clone `C:\Git\_wt_lava-top` 跑兩輪長鏈（`tools/ui-e2e/out/chain/chain4.sh`～`chain6.sh`，不進版控）。① **森林疊白第四版已合併並 push**（`197eb1fc`，使用者 12-12 同意；分支已刪）。近白 59→0；同次 fxtone 彩度 main 0.0063／新版 0.0125；單層 0 px 差；`ADD_GAIN` 回 1，改用加法累積附件只在疊加處扣光。主席在乾淨工作樹重跑 lint、build、test、perf:guard、3D smoke 全過；初始包 388.4／388.5 kB。板 `tools/ui-e2e/out/art-round/board_forest_white4.jpg`。知情項：近白 0 部分靠顯示端夾亮度上限；fxTone 開時疊光區補彩度（新外觀）。合併後小單：畫序與 `hasAdditive` 單元測試、分塊 GPU 實機幀時間、確認無 renderOrder 0 近景透明物；8-bit 與隱式 resolve MSAA 路徑仍是 main 行為。② **沙漠** `feat/desert-v3`（v4 `59365246`、v5 `c94f4461`、`c208c84e`）：不合併。v4 死黑消了但投影只 +0.5；v5 反退（影偏暗悶，警告格靠不收陰影過關＝六角缺口）。③ **熔池** `feat/melt-v2`（v6 `5ddc5b21`、v7 `9944652f`）：不合併。v6 熔池 3.5／材質 4／氛圍 4 只卡主從 3.5；v7 照終審收發光，熔池掉到 1，Fable 撤回該方向：下一版外觀退回 v6、留 v7 程式修正（快取鍵、開戰快照），主從改從池外裂紋淡出下手；開戰那幀仍會重選址。④ **新量尺重評（12-12 晚～12-13，兩位各三次取中位再取低分）**：三次之間幾乎一致（板內雜訊壓下來了），但同一張圖跨板仍差很多（第三版熔池 1 對 4）＝評審拿同板其他欄互比；下一輪改成**每張圖單獨評**。結果：沙漠 v4 投影只 +0.5、v5 可讀退、b 投影 +1.5 但可讀 −0.5；熔池 v6 只差主從 4 對 4.5。⑤ **熔池 v8** `feat/melt-v2`（`cf24d84e`）：盲評過（3.5／3.5／4／4 對第三版 2／2／3.5／2.5）、Fable 建議合併、主席乾淨工作樹 lint／test／build／perf:guard／兩種 smoke（含 `melt=1`）全過、初始包 388.3／388.5 kB。**使用者 12-13 定先不合併**：開熔池時 `r3d:shots` MAGMA 影／光比 0.651 > 0.600（v6 0.527），且外觀沒比 v6 好；改預設開前要補：查紅燈、佈陣每幀重建內容字串、佈陣改障礙池全重抽、開戰→重置→改障礙→再開戰測試。板 `tools/ui-e2e/out/art-round/board_melt8_blind.jpg`（A＝v8、B＝第三版、C＝v6）。沙漠：12-13 從 b 跑 v6（Sonnet 子代理，`feat/desert-v6` `ee364fcb`）：死黑消了，但 Gemini 單張評審投影只 +0.5、11 個警告格比 main 暗、`r3d:shots` 多一紅。使用者 12-13 定**先停、重新定標**：定標在 [desert-pillar-benchmark](plans/desert-pillar-benchmark.md)，等使用者核可方向再出 AI 目標圖。⑥ 舊量尺問題：同一張圖跨板擺動 1.5～3 分，大於過關線要分辨的 0.5；Fable 建議每位評審跑三次取中位或固定錨定圖，沒改之前沙漠、熔池再跑意義有限。⑦ 修了全域 `api-call.ps1` 讀 diff 的 UTF-8 解碼（之前 Fable 看到的中文全是亂碼）。clone 工作區 `npm run lint` 爆記憶體、`build` EPERM：是 `tools/ui-e2e/out` 堆的產物（含 Codex 裝的 `forest-white4/node_modules` 實體資料夾），乾淨 checkout 都過。各包終審：clone `tools/ui-e2e/out/{desert-v4,desert-v5,forest-white3,forest-white4,melt-v6,melt-v7}/FABLE_REVIEW.txt`。花費：Fable API 約 US$8.1（剩約 US$13）、Gemini 約 US$0.03。
- **12-14～15 這一班（Fable 主席）**：① 沙漠 v7 合併並 push（`6bbc5367`，見 §2）；2.5D 沙漠岩柱色不跟（使用者 12-15）。② 3D 草隨風擺：早已實作（包 4a），使用者定加大，`R3D_GROUND_COVER.WIND_GAIN` 2（`7fa7f095`，已 push）；使用者 12-15 看過、夠了，待辦那一列已刪。③ 疊光畫序與 `hasAdditive` 單元測試已補（`988663d4`）。④ `r3d:palette` 多了 `--only BIOME.field`；全色表五個地形都和 12-10 的產生檔有差，來源沒查（待辦）。⑤ 沒做：守衛 hook 去重（缺口要先在全域檔補，屬合約總管）、取色工具多次取樣。TreeGen Studio 12-15 評估完，使用者定不採用（[treegen-eval](plans/treegen-eval.md)：樹冠是透明葉片卡，進不了不透明的障礙物材質，面數是現有樹的 10～30 倍）。⑥ 收尾：`feat/desert-v7`、`feat/dual-pipeline` 已刪；clone `C:\Git\_wt_lava-top` 還留著（熔池 `feat/melt-v2` 沒合併），裡面的沙漠舊分支（contact、v3、v6）12-15 已刪（使用者同意）。主資料夾 `.codex/config.toml` 有一筆不是這一班改的未提交變更，沒碰。額度（12-14 10:11 查）：Claude 週剩 84%、Gemini 97%、Codex 週剩 1%（12/19 重設）、API 點數 US$4.26（12/17 發放）。
- **美術輪第二班（12-11 中午，Opus 主席）**：工作 clone `C:\Git\_wt_lava-top` 三條本機分支，都沒合併、沒 push。① **熔池第三版** `feat/melt-v2`（`5453b4a7`，分支已含 `main`）：盲評過（低分 熔池 3.5／材質 3.5／主從 4／氛圍 4；熔池關 1／2／3／3），主席重跑 lint、test、build、兩種 smoke 都過；預設仍關（`?melt=1`）。過關線照第一班：每項取兩位評審低分、熔池比第二版高 1 以上、其他項不退。池是 `MELT.POOLS` 三個寫死的格座標池，照 MAGMA tick 163 取景調的，換地圖池位不跟著走。兩位評審的下一步仍是「池緣暗殼不夠清楚」、池面偏平滑。沒驗：`perf:guard`、連續畫面（裂口有脈動）；「預設關時像素不變」只有 Codex 的受控比對，主席拍的同幀截圖本身每趟有粒子雜訊（main 對 main 也差 6.6 萬 px），證明不了。對照板 `tools/ui-e2e/out/art-round/board_melt3_labeled.jpg`。② **沙漠岩柱** `feat/desert-contact`（`16c409e3`）：盲評沒過，不合併；根因寫在該分支的 look/desert2/README.md（暗部被碎石墩蓋住；影內保底是下限，影子深淺由沙漠環境光決定）。③ **r3d:shots** `fix/r3d-shots-seed`（`f4d8df0b`）：冰原時紅時過＝地圖亂數沒固定，補上後冰原、熔岩影緣每趟同圖（只驗這兩項，完整 `r3d:shots` 沒跑；待辦「側面取樣每次會跳」可能同一根因）；熔岩紅＝裂紋自發光混進影緣剖面（關掉 crackGlow 回落 18.6→0.5）。④ 森林疊白：只有 Codex 的假設，沒驗（待辦）。Gemini 評審：Git Bash 傳中文參數給 node 會變亂碼，用 `tools/ui-e2e/out/art-round/desert2/run_judge.mjs` 的寫法（node spawn 傳參）。
- **美術輪第一班（12-11 凌晨，Opus 主席；使用者睡前說「有問題問顧問」）**：Claude 週額度剩約 10%，重活派 Codex（實作 Sol xhigh），評審用 Gemini API（使用者「還有GEMINI API可以跑不是?」當作本輪授權，約 US$0.02）與 Codex 只讀，各一位、取低分。工作 clone `C:\Git\_wt_lava-top`（兩條分支都在裡面，未合併前不拆）。① 2.5D 熔岩頂面 `feat/lava-top`（`75e6d802` 實作、`07030660` 重錄 MAGMA 兩組保真、`cac6a78b` 評審證據）：盲評過（C 版 3／3／3.5／3，現行 1.5～2），lint、全套 test、build、兩組保真、2.5D smoke 過；bundle 初始包量測值 +100。使用者 12-11 上午核可收 C、合併（`0d2ac3b9`）並 push。顧問裁定（主席採納）：bundle +100 同意；照事先定的規則收 C，但評審分歧——Codex 最高給 B、Gemini 給 C，C 贏在「像目標」多 0.5，兩位的下一步（留整格暗岩）偏 B 方向，使用者可改選 B（要再重錄一次）。② 熔池第二版 `feat/melt-v2`（`41c64e83`）：沒過，不合併；評審意見在待辦。③ 沙漠岩柱：3D 早有投影，使用者定「3D 要更明顯」（待辦）。④ 森林疊白與影子邊緣沒做。
- **位置**：主資料夾在 `main`（`feat/floor-material` 已快轉進 `main` 並刪除，遠端本來就沒有；12-10 push）。架構依據 [ADR 0048](adr/0048-dual-pipeline-coexistence.md)、[0049](adr/0049-default-3d-and-display-options.md)、[0050](adr/0050-last-mile-proposals-default-on.md)。
- **這一棒做的（使用者 12-09 卡片）**：
  - last-mile P1（整幀保色相 `hueCurve`，蓋過 FX COLOR）、P2 鏡頭拉近、P5 移軸、P6 飄落、P7 網點預設開（`ecde7bff`，ADR 0050）。3D 像素檢查接 `R3D_EXTRAS_OFF`。
  - 2.5D 對齊版（`3D LOOK`）預設開（`4d7f4ae6`），保真基準兩組重錄（`011c6bd3`，證據板 `tools/ui-e2e/out/rebaseline_align25_evidence.jpg`）。色表沒重取，理由在 DECISIONS。
  - 技能焦痕藍白馬賽克修正（`bd33cc04`）：元兇是餘燼項，已拿掉，半徑封頂。板 `plans/render-arch/look/r14/board_scorch_fix.jpg`。
  - 合約：派工改「優先」、驗收改交出前、派工單加時限（`189b1218`、`59bc0ffd`）。
- **已合併（12-10，`c50714a8`，push 並部署 Pages、Cloud Run）**：3D 地板材質美術輪。開案書 [floor-material](plans/floor-material.md)。五地形材質（§8～§11）、焦痕（§12.1，含熄火後連拍與疊三塊 `look/floor/board_scorch_seq.jpg`）、共同意見（§14，定案設定補評過）都過。**熔池沒過、預設關**（§13.2，`?melt=1` 開；待辦有下一版方向）。收尾包做完：`BIOME_PALETTE_TUNING`＝false。障礙物取色偏移查到根因並修好後，第二次重取色表、兩組保真重錄，證據板 `look/floor/rebaseline_palette2_{2d,lit}.jpg`（§15）。2.5D 的樹回到黃綠色。**2.5D 森林地面偏橘褐已修**（`958f1f84`、`dbbe221c`）：頂面色改取地被開著的一趟，森林 [108,80,38]→[76,71,21]（main 是 [65,62,29]，同色相），第三次重取、兩組保真重錄，板 `look/floor/rebaseline_palette3_{2d,lit}.jpg`、`board_forest_top_fix.jpg`。分支已含 `main` 全部提交。全套檢查過（test 只紅已知的 `AgentRunner`）；效能閘門重跑 GREEN（內顯新渲染器 78～80 FPS，§15）。虛空側面色這次取樣離群（91 對前兩次 74、75），上層主席裁定照實收，待辦記了改多次取樣。技能光過曝留待辦。效能閘門照 ADR 0055（使用者核可）改判內顯新渲染器 FPS ≥ 60，新舊比只印；這條線內顯約 81，過。總板 `look/floor/board_five_final.jpg`。拍照與板的腳本在 `tools/ui-e2e/out/floor/`。
- **插隊修正（12-09）**：
  - 單位被事件光洗白：`d0e72083`。單位直接光有照度上限 `R3D_UNIT.DIRECT_LIGHT_CAP`，由群系表導出（平常最亮光 × 1.25）。檢查 `npm run r3d:unit-washout`，板 `look/r14/board_unit_washout*.jpg`。
  - 特效保色相 fxTone 進畫面選項（面板 FX COLOR）：`d2cff3dd`；使用者 12-09 決定預設開（`?fxtone=0` 關）。
- **階段 4 五地形完成（已合併）**：開案書 [stage4-25d-align](plans/stage4-25d-align.md)，定標＝3D `light=0`。
  - 包 0 完成（`761bd061`）：`npm run r3d:shots` 後跑 `npm run r3d:palette`，產生 `data/terrain/biomePalette.generated.ts`。
  - 第三刀＋包 2：DISPLAY 面板 `3D LOOK`（`align25`，只對 2.5D、重載；12-09 改預設開）。障礙物與地被改走圖集濾鏡只換色（使用者：對齊版植被原本好看、新的像雜訊），`cover25` 已刪。板 `plans/render-arch/look/r14/board_stage4_<地形>.jpg`，連拍 `board_stage4_seq_{forest,void}.jpg`；數字與還差的在開案書 §5。
- **量測紀律**（瓶頸是 token）：
  - 每包只跑一次 lint、test、build、`runtime-smoke --query=r3d=1`，再加一張對照板。
  - 重量測只在階段結尾跑。
  - 跑重量測時不改原始碼（Vite 熱重載會讓結果全 0）。
- **截圖工具（不進版控）**：
  - 單張：從 repo 根目錄跑 `tools/ui-e2e/out/lm/shot.mjs <地形> <tick> r3d`（現在預設 3D，2.5D 要 `EXTRA=r3d=0`）。
  - 盲評板：`tools/ui-e2e/out/deliver/board2.mjs <地形> <tick> r3d`（`TAG`、`EXTRA`），再用 `tools/ui-e2e/out/lm/board.py` 拼。
  - tick：沙漠 397、森林 198、冰原 432、熔岩 163、虛空 311。

## 1. 現況

- **`main`**：12-09 合併 3D 線（`538366ea`），同日再合併雙管線線（`3015fd3c`）並 push。2.5D 保真基準 0 差異、沒有重錄。
- **部署**：Cloud Run `tactical-os-00032-2gt`（`4dfd3c30` PLAY 安全框與手機三項，12-15），`https://tactical-os-450392589080.asia-east1.run.app`，預設 3D，`?r3d=0` 看 2.5D。GitHub Pages 同一版。2.5D 預設對齊版，`?r3d=0&align25=0` 看舊外觀。
- **3D 的去留已定**：12-09 使用者定 3D 預設開、2.5D 長期保留並對齊；12-10 再定 2.5D 舊外觀（`?align25=0`）開關永久保留。
- **3D 外觀的來源**：
  - 色調定標：[fft-anchor](plans/render-arch/fft-anchor.md)。
  - 場景生成：[scene-design](plans/render-arch/scene-design.md)、[ADR 0044](adr/0044-map-recipes-and-road-cells.md)。
  - 障礙物真模型：[ADR 0045](adr/0045-obstacle-models-and-rock-cells.md)，`?obst3d=0` 關。
  - last-mile 代做項目與退回方法：[last-mile §7](plans/render-arch/last-mile.md#7-代做的決定與退回方法2026-12-09-從交接搬來)。
- **教訓**：其餘地形的模型一律先用舊精靈的來源（`tools/assets/blender/render_obstacle.py` 的 TYPES），不另找素材（使用者 12-07 嫌 Kenney 的樹醜）。
- **已知紅（不擋）**：
  - `r3d:shots`（12-09 起釘 `tonecurve=0`）：冰原影緣 12-15 已修（軟膝，見 §2）；以下是舊紀錄：冰原、熔岩影子邊緣紅。時紅時過＝地圖亂數沒固定（`fix/r3d-shots-seed` 修，固定後兩項穩定紅）；熔岩紅是裂紋自發光混進剖面，冰原回落 4.2 來源沒查（12-11 第二班）。
  - `r3d:capture-check`：合併前就紅。
  - `r3d:shots` 沙漠頂面亮度 90.9 > 90：固定的那張地圖三次都 90.9，換隨機地圖三次都過（12-16），紅跟抽到的圖有關。
  - 繪製次數（`r3d:bench-gate`，門檻 u20 90／u40 140；ADR 0052 起只當警示，判紅看內顯那一趟的每幀）：fxTone 預設開後中位 u20 161→217、u40 152→227、u40ult 153→244（量於 hueCurve 預設開之前；hueCurve 開著時不畫特效權重那一次，要重量）。
  - `r3d:fxtone-check` 彩度：保色相彩度只往 2D 靠 0.013（P1 停下條件沒過）；使用者仍決定預設開。
  - `r3d:fxtone-check` 凍結幀不穩：藏橋後仍有一小塊（約一隻單位大小，沙漠左上仙人掌旁）每幀不同，約 800 px，來源未查；2D 參考頁已釘 `r3d=0`、3D 釘 `light=0`（12-09）。
  - 滿載偶發失敗、單獨跑過：`AgentRunner`（Windows 時序）、`SetDress`、`StatusResume`。`e2e:ui` touchmove 警告（11-29 起）。
- **提案沒做**：
  - VFX 零件預載：要量化種子與零件目錄，屬架構改動。包 7 量到最長單幀 116.5 ms。
  - 施法圈與警告格那一格的地被壓暗（地被著色器沒有逐格資料）；液面（新繪製與半透明著色器）。
  - 中心點 `{0,0}` 有三處定義，要收成一處（解耦提案）。

## 實機紀錄

- 12-09 使用者回報（合約總管轉述）：穩 60 FPS，五個旗標全開（`cam`、`tilt`、`fall`、`dots`、`tonecurve`）。
- 12-10 23:56 使用者 iPhone 截圖（Pages，地板材質線上線後第一次）：DISPLAY 顯示「3D 無法使用（init-failed）」，自動退回 2.5D，冰原混戰 FPS 30。錯誤訊息原本在重載時丟掉，查不出原因；`fix/r3d-fallback-detail` 改成存進 sessionStorage 並顯示在提示下方（探針模擬 context 建立失敗驗過，`tools/ui-e2e/out/fallback/probe.mjs`）。12-11 上線（Pages、Cloud Run `00030-vcx`）後使用者重開沒再失敗，等再碰到時截提示（待辦「等證據才動」）。同一晚 Pages 部署因 CI 的 `RingOutDeath` 偶發紅而失敗（純文件提交，線上仍是 `cb8435ce`）。
- 12-15 使用者卡片回覆：① 3D 預設版手機長跑（冷啟動到最重回放連三次、換場、長跑）沒閃退、順 → 畫家橋效能與沙漠岩柱影子不必為效能再動。② 2.5D 對齊版手機五地形看過：技能光有過曝、可接受 → 過曝留低優先。③ PLAY 試玩四類都卡：點不到目標、按了沒反應或延遲、技能瞄準難用、移動不順（只有類別，沒有具體場景）→ PLAY 手感線可開工，開工時先請使用者各舉一個例子。④ 草擺幅度（`WIND_GAIN` 2）夠了。

## 2. 等使用者回答

**PLAY 手感線 12-15 開工**（開案書 [play-feel](plans/play-feel.md)）：使用者定 MOBA 式、桌機手機一樣重、主席排長鏈。探針量到點選在 2.5D 與 3D 都有接上、沒有接線錯誤；3D 手機鏡頭縮放 1.38 是 2.5D 手機的三倍，常看不到完整敵人。手機三項與鏡頭安全框（比例 0.7／0.6）12-15 已合併、push、部署 Cloud Run（使用者同意），等使用者試玩（開案書 §2.1；初始包預算量測值 +500、2.5D 手機直向 e2e 一項紅，原因都在那一節）。**其餘各包 12-16 凌晨做完**（分支 `feat/play-feel-2`，內含 `feat/play-moba`，沒合併、沒 push，等卡片）：桌機 MOBA 滑鼠（[ADR 0056](adr/0056-play-moba-mouse-and-touch-only-slowmo.md)：右鍵下令、瞄準中右鍵取消、左鍵施放或拖鏡頭、Quick Cast 預設開、放慢只給觸控）、走到半格改方向不再瞬移、點在誰身上就選誰、滑到敵人腳下畫圈、記住縮放、技能列右鍵不跳選單；內容與數字在開案書 §2.2、§2.3、§3。lint、test、指紋（180 局全同）、perf:guard、兩種 smoke、兩條管線 PLAY e2e 過；初始包量測值再 +400。3D 手機直向 e2e「技能鈕拖到敵人」仍偶發紅（當晚 4 次紅 1 次），失敗時會印敵人位置。已存過 Quick Cast 偏好的瀏覽器照存的值。沒驗：真人手感、右鍵打斷只有讀碼確認。**嚴格空值檢查**：分支 `chore/strict-null`（工作樹 `C:\Git\_wt_strict-null`，[ADR 0057] 在該分支），148 個型別錯誤修到 0，已把 PLAY 分支併進去，所以只能在 PLAY 之後收。CI 的 `CoreAnchor` 偶發紅已在 PLAY 分支修（根因：預設地圖障礙隨機，測試要用的格子約 2.75% 被占）。 12-15（Fable 主席）：冰原影緣修正已合併並 push（使用者同意，分支已刪）。冰原影子邊緣偏硬的原因是影內保底用硬 max 把影緣暗端切平（冰原保底最高）；改成軟膝（`R3D_SHADOW.FLOOR_KNEE` 0.5）。`r3d:shots` 冰原影緣 1.95→2.15 px（門檻 2 沒動），五地形影／光比變動 ≤0.004；副作用：受光處接近保底的暗紋略亮，沙漠頂面亮度 90.5→90.9（既有紅，沒修）。lint、test、build、3D smoke、perf:guard 過。森林小單只讀結論：iPhone（MSAA 0）與桌機都走疊白修正，只有 8-bit 或支援隱式 resolve 的裝置走舊疊白；唯一畫序 0 的透明物是飄落花瓣（`R3D_AMBIENT_FALL`），近景花瓣可能被疊光蓋到，判斷不值得改；實機幀時間沒量，以使用者 12-15「沒閃退、順」為據。2.5D 熔岩頂面後續：使用者 12-15 定不做，待辦已刪。

12-14：沙漠 v7 已合併並 push（`6bbc5367`，使用者同意；Fable 主席）：岩柱調亮＋兩階受光、柱腳草叢留白，沒動光與陰影。數得出的柱數 6→10（實際 12）、Gemini 岩柱分 2.5→4、可讀 3→3.5；兩面明暗手動取點只 6／10 過。結果表 [desert-pillar-benchmark §9](plans/desert-pillar-benchmark.md)，板 `tools/ui-e2e/out/art-round/board_desert7.jpg`。**2.5D 沒跟**：全色表重取會把五個地形累積的取樣漂移一起收進來，所以沒重取；只換沙漠岩柱色（`npm run r3d:palette -- --only DESERT.obstacle`，要先跑 `r3d:shots`）試過，2.5D 岩柱變成偏白的淺黃、明暗變平（板 `tools/ui-e2e/out/rebaseline_desert7_evidence.jpg`），使用者 12-15 看圖後定先不換、2.5D 維持現況（3D 與 2.5D 的沙漠岩柱顏色不同是已知狀態），保真基準沒動。熔池 v9 `feat/melt-v2` `dcb202e9`：四件程式項與測試都做了，開熔池的影／光比 0.651→0.519（選址改動順帶，不穩），lint／test／build／guard／smoke 過；Gemini 單張三次中位 v9 4／4／2.5／3.5 對 v6 4／4／3／3.5，沒比 v6 好（主從退、池上格線被吃），沒跑第二位評審與 Fable 終審。板 `tools/ui-e2e/out/art-round/board_melt9.jpg`；使用者 12-13 定先放著不合併（預設關，分支留著）。loopGuard 改存雜湊已做（`c1933499`）。實機清單：

1. **順手看**：沙漠與混戰的單位、主角輪廓、3D 羊走路與被擋住。→ 解鎖等證據區對應的幾條。

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/ 預設 3D；?r3d=0 看 2.5D
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots            # 五地形截圖檢查
```
