# 交接

> 更新 2026-12-23（大整理開案，做到單位臉；遮罩修正與擊殺播報已上線）。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)，經過看 `git log`。
> 12-09～12-16 各班的經過、數字與對照板路徑在 [封存交接 12-16](archive/HANDOFF-2026-12-16.md)，查舊案才讀。

## 0. 下一棒從這裡開始

- **大整理（12-23 使用者定案，一路做完再給他看）**：單位臉 → 開發工具 → 拔 2.5D → 3D 效能 → UI → 文件與 README。決定、每一包要動什麼、已查清的坑都在 [cleanup-2026-12-23](plans/cleanup-2026-12-23.md)；工作在 clone `C:\Git\_wt_units` 的 `feat/units-remodel` 接著做，最後一次問合併與 push。
- **做完的（都在 `feat/units-remodel`，沒合併）**：20 隻單位的臉修好重出、模型檔縮到 15.9 MB（[unit-remodel](plans/unit-remodel.md)、[ADR 0065](adr/0065-units-from-paintings-and-material-zones.md)）；平衡模擬與型別檢查加速；`r3d:fidelity` 3D 畫面基準；[ADR 0066](adr/0066-drop-the-25d-renderer.md) 與合約改成只有 3D；README、致謝、套件資料。**進行中**：拔 2.5D 在 `C:\Git\_wt_drop25` 的 `feat/drop-25d`，最後一個 2.5D 版本是本機標籤 `archive/last-25d`。
- **12-23 已上線**：遮罩拷貝拿掉（`11697b3c`，4070 畫一幀快約 2.5 倍，自動畫質也不再掉到 1080p）；擊殺播報換成自製語音「領主 4」（`dab5cda0`，7 個 Epic 版權檔移除，歷史不動）。**播報定案**：使用者 12-23 聽過美式版後回「還是領主」，不換、不再問；錄音工具與試聽頁在本機 `tools/ui-e2e/out/kill-voice/`。
- **3D 地形重捏（12-22，使用者同意合併並 push）**：相鄰差一層的地方長斜坡、崖壁有岩塊起伏、相鄰障礙物連成片；樹、樹籬與五地形的草花全部改用 TreeGen 烘（使用者點名），石、冰、玄武岩、石碑重做。2.5D 不變。內顯每幀約 45 → 54 ms；手機實機沒量。做法與代價在 [ADR 0063](adr/0063-slopes-linked-scenery-and-treegen-plants.md)。
- **3D 視覺升級（12-22，使用者同意合併並 push；授權整條視覺管線都能改）**：天空雲海、環境遮蔽與高度霧、主光重打、調色；特效會發光、命中有火花塵浪與折射衝擊波。做法、代價在 [ADR 0062](adr/0062-atmosphere-lighting-and-impact-reaction.md)。2.5D 顏色固定不跟（[ADR 0064](adr/0064-25d-palette-frozen.md)）。這一包 12-22 第一次 push 因色表檢查沒過、沒部署成功，和地形重捏一起上線。手機實機沒驗。
- **直傷奧義的打擊感（12-22，使用者同意合併並 push）**：35 招命中時受擊者有壓縮姿勢、描邊與定向破片，震動改照出手時間送；18 招主特效的爆點重對到傷害那一刻（原本劍刃風暴早 0.45 秒、極地冰河早 0.6 秒炸開），加了專屬重擊聲；2.5D 與 3D 共用，模擬不變。做法、限制與參數在 [ADR 0061](adr/0061-ultimate-contact-feedback.md)。2.5D 受擊者約 0.1 秒是白色剪影，使用者選先上線。聲音、連續播放的手感與真手機沒驗。
- **小招與命中特效換新（12-21，已合併進 `main` 並 push；使用者選「先上線」，2.5D 四招偏淡之後另開一包修，見待辦最後一條）**：使用者 12-20 定「誰好看誰贏，效能之後再優化」，3D 要即時、連續圖至少每秒 60 格。27 個候選進戰場比過，換 13 個（3D 即時、2.5D 61～67 格），17 個留現行。修了一個缺陷：開戰前放在場上的單位沒有出場事件，連續圖第一次施放是空的。`battle_frozen` 兩組基準取證重錄。清單、對照板、代價與沒驗的在 [vfx-reeval](plans/vfx-reeval.md#小招與命中特效換新使用者-2026-12-20-要求優先)、[ADR 0060](adr/0060-live-skills-and-60fps-films.md)。真手機沒驗。
- **特效跟上 60 FPS（12-20，已上線）**：使用者在手機上看出奧義一頓一頓（連續圖每秒只有 8.6～25 格），選「奧義改即時運算」。3D 的 44 招直接跑參考包的原始特效（`engine/render3d/fx/LiveUlts.ts`），身上狀態改每秒 30 格加淡接，2.5D 的奧義照舊。第一次載入多約 1.3 秒（桌機），手機混戰少用約 32 MB 記憶體。實機比對用 `?ults=0`（回到連續圖）。理由與數字在 [ADR 0059](adr/0059-live-ultimates-in-3d.md)、[vfx-reeval](plans/vfx-reeval.md#3d-改即時運算使用者-2026-12-20)。真手機沒驗。
- **奧義、身上增減益、增減益圖示全面換新（12-20，已上線）**：44 招奧義的主體換成參考包 Eteru 算好的連續圖，其餘 6 招上一輪已經是照參考包做的，保留；單位身上的 20 種增減益也換成同一包的循環圖，一個單位最多同時畫兩組（主席代定，改 `STATUS_PART_RENDER.MAX_SETS_BY_TIER`）；20 個圖示換成 NB3 出的圖，血條與 Inspector 共用。每招用哪一個、退回方法在 [vfx-reeval](plans/vfx-reeval.md#奧義全面換新使用者-2026-12-19-要求)，做法與限制在 [ADR 0058](adr/0058-ultimates-play-prebaked-films.md)。真手機沒驗。
- **沙漠閃黑修好（12-20，已上線）**：岩柱模型裡沒有面積的三角形讓法線算出 NaN，泛光擴成整片黑。載入時丟掉這種三角形、材質改讀幾何法線；檢查是 `npm run r3d:nan-check`。使用者截圖只黑約六成，這個形狀沒重現，推論是同一個原因；使用者的瀏覽器與手機沒驗。
- **聖光結界改成六角結界罩（12-19，使用者選 B，上線 GitHub Pages）**：罩子半徑對齊命中範圍；零件 `dome` 可給其他招用。同一包修了延遲出現的貼地特效第一幀跳高約 20 px。對照板、挑選表與退回方法在 [eteru-eval](plans/eteru-eval.md) 第二輪；真手機沒驗。分岔地裂 12-19 已做成零件 `crack`（重擊、戰爭踐踏）。上一輪的三招使用者沒選，維持現狀，不重問。
- **特效全面重評（12-19，使用者採用，上線 GitHub Pages）**：共用零件全部重畫（衝擊波、爆閃、地裂、火、煙、刀光、光柱、閃電、漩渦），100 多個配方一起換；勝利畫面加陣營徽記，部署警告不再一直彈。每一類的結論、對照圖與退回方法在 [vfx-reeval](plans/vfx-reeval.md)。畫法 `PartBakers` 改成啟動後才載，主程式檔 263.5 → 約 253 kB（上限 264.7）。真手機沒驗。
- **五招光束奧義換成新光束（12-19，使用者採用，已上線 GitHub Pages）**：聚輝光柱、灰燼穿心、血腥獵殺、死亡宣告、光速斬擊。共用光砲的底，每招的特徵在 `data/vfx/beam_styles.ts` 的 `LanceStyle`。對照圖與退回方法在 [eteru-eval](plans/eteru-eval.md)。真手機沒驗。
- **PLAY 體檢與修正（12-19，已上線）**：血量 ×2、主角倒下解除慢動作、暫停或觀戰可離開、六首音樂署名、鏡頭在放逐與高地時都跟住主角；直向手機縮放下限改 0.7。數字、看圖結果與沒測的在 [體檢報告 §7](plans/playtest-audit-2026-12-18.md)。使用者 12-19：這個 repo 是引擎，PLAY 只驗證可控視角；試玩與看畫面由主席自己做，不列成等使用者。
- **手機橫向往上偏 16 px（12-19，已上線 GitHub Pages）**：首頁與選角畫面可能被捲上去又不會回來，因為 App 外框的 `overflow-hidden` 仍能被程式捲動；改 `overflow-clip`，e2e 加了「外框不能捲」的檢查。同一包也修好 PLAY 手機 e2e 的偶發紅，兩個都是測試取點的問題：敵人跳在半空仍點腳底、點貼著格界（鏡頭停下後還會走約 0.1 px）。橫向 24 次從 9 次有紅降到 0。真手機沒驗。
- **飄字修正（12-19）**：同一個單位的補血併成一個累加的數字；持續傷害與再生改顯示每一拍實際的量（以前看起來是兩倍）；回魔標 `MP`、藍色。2.5D、3D、展示模式共用，理由在 [小決定](DECISIONS.md)。補血字在短時間挨很多下時會換欄 40 px 避開傷害字（80 場模擬約占累加次數 2.8%），是刻意保留的。
- **戰鬥音換新包（12-18，主席挑、使用者授權不必先問）**：命中、重擊改 Kenney Impact Sounds 的拳擊打擊；火、冰、治療改 lentikula 的法術命中；地面衝擊改 Druid 的 Earth。檔名沿用（`hit_light_1` 等），只改內容與 gain；響度目標：輕擊 -17、重擊 -15、魔法 -20、地面 -19（最響 150 ms RMS dBFS，含 gain）。法術音去頭靜音、裁到 1.6 s 淡出。原始包在 `C:\Git\_asset_staging\audio_sfx\`。同日第二批：揮空改 Still North 的刀劍揮動、弓改長弓與反曲弓放箭（都從多次錄音切單發）、死亡分男女：男聲 HaelDB 的悶哼，女聲是 CC0 女聲包的受傷喊聲（新 cue `DEATH_FEMALE`，依 `resolveBodyType` 判斷，和渲染同一套後備）；這批 gain 對齊舊檔響度。其餘（詠唱、出場、崩塌、震動、暈眩、介面）仍是舊音。使用者聽了不好會再說。
- **音效試換 SFX Kit 後退回（12-17）**：16 個音換成 SFX Kit 上線後，使用者說試聽卡片那時沒聽、每題都全選，結果很難聽，整包退回舊音（`b411fc1a` 的反向提交）；素材帳的 id、來源 SHA-256 兩欄留著。使用者 12-18 定：SFX Kit 只用在介面音，見待辦。試聽頁與產生腳本在 `tools/ui-e2e/out/sfx-audition/`（不進版控）。
- **TreeGen 島緣地標（12-17，已上線）**：五個地形的島緣主地標各一棵 TreeGen 樹（離線烘成頂點色、不挖空），障礙物著色器加第三種受光（baked）。經過與後續在 [treegen-eval §6](plans/treegen-eval.md)，待辦在 TODO「TreeGen 地標」。
- **TreeGen 收尾（12-17 夜，已合併、push、部署 Cloud Run 與 GitHub Pages）**：樹吃投影（影子裡留 55%）、換地形時佈景等模型到齊才一起長、預設鏡頭拍得到主地標（改擺位，不動鏡頭）。lint／test／build／smoke、ios-sim 綠；2.5D 對齊版的小浮島共用 3D 的地標錨點，地標一移 2.5D 也跟著移；使用者 12-17 選「取證重錄」，兩組保真基準已重錄（`7fb927cc`），`perf:guard` 全綠。經過與沒驗證的範圍在 [treegen-eval §6](plans/treegen-eval.md)。
- **島外小浮島的樹（12-17，已上線）**：每個地形 6 個小浮島種主地標樹的減面版（每棵約 2 千三角形），低功耗內顯 u40 比 `main` 約 −3%（雜訊內）；手機實機沒量。見 [treegen-eval §6](plans/treegen-eval.md)。
- **12-16 上線**：PLAY 手感線全部各包與嚴格空值檢查（[ADR 0057](adr/0057-strict-null-checks.md)）。
- **PLAY 回饋來了先讀**：[play-feel](plans/play-feel.md) §2.2、§2.3、§3 與 [ADR 0056](adr/0056-play-moba-mouse-and-touch-only-slowmo.md)。先重現，再分成缺陷、設計改動、調校；沒有證據的修正不做。
- **啟動前要等的下載少了約 48 kB（12-19）**：圖示從 `vendor-ui` 拆成 `vendor-icons`，radix、tanstack 不再擋啟動；gzip 389.4 → 341.7 kB，總量上限跟著收緊到 352.0 kB（`tools/check-bundle-budget.mjs`）。那一包仍會在開場後由隱藏的播放列帶進來；試過第一次顯示才掛播放列，它會從左上角滑到定位（`useDraggable` 從 0,0 起算），已退回。主程式檔自己的上限是 264.7 kB：12-19 把只有 2.5D 會畫的遠景背景（`background.ts`）改成 2.5D 啟動時才載，264.4 → 260.9 kB（已上線 GitHub Pages）。還要空間時，下一個候選是 2.5D 的地塊繪製（`grid/TerrainRenderer.ts`，3D 幾乎沒執行到），但有五個檔引用它，要先拆開。

## 1. 現況

- **部署**：Cloud Run `tactical-os-00042-x6l`（12-20），`https://tactical-os-450392589080.asia-east1.run.app`；GitHub Pages 是 12-22 的地形重捏版（`f0583656`，含 3D 視覺升級；Cloud Run 還是 12-20 那版）。Pages 12-22 打開看過：預設 3D 與 `?r3d=0` 展示戰都正常播。push 後要看部署結果，不能只看 push 成功。預設 3D，`?r3d=0` 看 2.5D，`?r3d=0&align25=0` 看 2.5D 舊外觀。Cloud Run 只在使用者要求時部署。
- **只有 3D 一條渲染路徑**（[ADR 0066](adr/0066-drop-the-25d-renderer.md)）：3D 開不起來時顯示失敗畫面。線上版（`main`）在大整理合併前仍是雙管線，`?r3d=0` 還開得出 2.5D。畫面選項與預設看 [0049](adr/0049-default-3d-and-display-options.md)、[0050](adr/0050-last-mile-proposals-default-on.md)。
- **還留著的分支與資料夾**：熔池 `feat/melt-v2`。最新的是 clone `C:\Git\_wt_lava-top` 裡的 v9（`dcb202e9`），沒 push；主資料夾同名的本機分支停在第三版（`5453b4a7`）。使用者 12-13 定先放著，分支和 clone 都不要刪。接回來時要補型別，因為嚴格空值檢查已開。
- **未提交變更**：`.codex/config.toml` 多了 `threejs-devtools` 的 MCP 設定、少了兩行註解，不是本線改的，別收進提交。
- **3D 外觀的來源**：[fft-anchor](plans/render-arch/fft-anchor.md)（色調）、[scene-design](plans/render-arch/scene-design.md)（場景）、[ADR 0045](adr/0045-obstacle-models-and-rock-cells.md)（障礙物）、[last-mile §7](plans/render-arch/last-mile.md#7-代做的決定與退回方法2026-12-09-從交接搬來)（退回方法）。
- **教訓**：其餘地形的模型先用舊精靈的來源（`tools/assets/blender/render_obstacle.py` 的 TYPES），不另找素材。
- **量測**：每包只跑一次 lint、test、build、`runtime-smoke --query=r3d=1`；重量測只在階段結尾跑，跑的時候不改原始碼（熱重載會讓結果全 0）。

### 已知紅（不擋）

- `r3d:shots`：12-22 起另有約 20 項紅（天空亮度與色相是舊標準，ADR 0062 已取消；影內比、平移影子變動、冰原頂面亮度沒逐項查）。其餘：沙漠頂面亮度 90.9 > 90（跟抽到的地圖有關）；熔岩影子邊緣（裂紋自發光混進剖面）。冰原影緣 12-15 已修。
- `r3d:capture-check`：合併前就紅。
- `r3d:fxtone-check`：彩度沒過；凍結幀約 800 px 每幀不同，來源未查。
- `r3d:unit-washout`：時紅時綠，紅在「沒上限時應該洗白」的前提（12-19 同一份 `main` 連跑兩次，0.006 紅、0.093 綠，門檻 0.08）；「有上限時不洗白」每次都過。
- `r3d:bench-gate` 繪製次數超過門檻，只當警示（ADR 0052）。
- 滿載偶發、單獨跑過：`AgentRunner`、`SetDress`、`StatusResume`（12-19 準備階段改開空白頁，單獨跑從約 16 秒降到約 10～13 秒，滿載時還會不會逾時再看）、`HarnessContract` 的迴圈守衛。`e2e:ui` 有 touchmove 警告。

### 提案沒做

- VFX 零件預載（要量化種子與零件目錄，屬架構改動；最長單幀量過 116.5 ms）。
- 施法圈與警告格底下的地被壓暗；液面（新繪製與半透明著色器）。
- 中心點 `{0,0}` 有三處定義，要收成一處。

## 實機紀錄

- 12-09：穩 60 FPS，五個旗標全開（`cam`、`tilt`、`fall`、`dots`、`tonecurve`）。
- 12-10：iPhone 一次「3D 無法使用（init-failed）」退回 2.5D；12-11 重開沒再發生。再碰到時 DISPLAY 提示下方會有錯誤訊息，截圖後查。
- 12-15：3D 預設版長跑沒閃退、順；2.5D 對齊版五地形看過，技能光過曝可接受；草擺幅度夠了；PLAY 四類都卡（就是 12-16 上線那幾包要解的）。
- 12-16（PLAY 12-16 版試玩）：SF 框（鏡頭跟隨框）不該顯示，就算顯示也太醜；手機點冷卻中的技能鈕會進慢動作，冷卻中就不該能點；普攻改自動、點敵人就走過去打（MOBA 式）。已在 `fix/play-feedback-1216` 改：SF 框預設關、拿掉普攻鈕，見 play-feel §2.4。

## 2. 等使用者回答

（目前沒有。）

（手機比較即時奧義的方法在 [待辦](TODO.md)「實機確認」。）

知情項：手動縮放過一次，PLAY 就不再回到自動縮放；改版前錄的 PLAY 回放可能走樣（血量也變了），而且不跳「舊規則」提示；存過 Quick Cast 的瀏覽器照舊值。

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/ 預設 3D；?r3d=0 看 2.5D
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots            # 五地形截圖檢查
```
