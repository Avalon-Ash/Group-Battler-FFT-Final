# 交接

> 更新 2026-12-26。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)，經過看 `git log`。
> 舊的各包經過：[12-17～12-22](archive/HANDOFF-2026-12-22.md)、[12-09～12-16](archive/HANDOFF-2026-12-16.md)，查舊案才讀。

## 0. 下一棒從這裡開始

- **單位站姿（12-23）**：20 隻的待機照設定稿自己擺，五職業各一種；走路、受擊、攻擊、詠唱都搬到新站姿上，換動作時有短暫過渡，整隻上下飄拿掉。順帶修了三隻的鞋頭破洞與兩隻紅隊法師走路裙擺爆尖刺。做法 [ADR 0068](adr/0068-stances-from-the-paintings-and-short-blends.md)，坑在 [unit-remodel](plans/unit-remodel.md#站姿12-23adr-0068)。改姿勢改 `tools/assets/units/stance.py`，試擺與進戰場拍圖的腳本在 `C:\Git\_asset_staging\units3d_src\pipeline\stance\`。
- **單位收尾（12-24，已上線）**：手真的握住東西；弓手會拉弓、披風不被手臂扯開，法師與輔助的攻擊施法自己擺；倒下時掉的東西躺平；遊俠羽毛、手壓過的灰斑、坦克袖角、三隻臉都修了。做法 [ADR 0069](adr/0069-hands-that-grip-and-shots-posed-by-hand.md)，坑在 [unit-remodel](plans/unit-remodel.md)「握住、拉弓、動作的時機」。
- **打擊感（12-24，已上線）**：使用者說「動作都是等速所以打擊感很慘」。原因是兩次出手之間單位一直空揮（佔 45% 的時間），揮擊又跟著前搖拉長，打完沒有收尾。現在是快抬、定住、0.1 秒揮下去、停一下、揮過頭再收；挨打的人往後仰；刀和杖頭有光弧；五職業的攻擊施法重擺，肩膀不再拉成硬板。做法 [ADR 0070](adr/0070-strikes-keep-their-own-time.md)，坑在 [unit-remodel](plans/unit-remodel.md)「揮擊的快慢與肩膀」。快慢改 `data/units/appearance/swingPhases.json`，姿勢改 `stance.py` 的 `ACTS`；逐格錄影、新舊並排、量測的腳本在 `C:\Git\_asset_staging\units3d_src\pipeline\feel\`。
- **弓手腋下與箭筒（12-24，已上線）**：拉弓時手臂底下那片布沒了，箭筒跟著背不跟手臂，紅隊女弓手的箭不再黏著馬尾。只重做四隻弓手，其他職業的模型沒動。做法與坑在 [unit-remodel](plans/unit-remodel.md)「弓手的腋下與箭筒」，腳本在 `C:\Git\_asset_staging\units3d_src\pipeline\feel\arm\`。
- **被控場的動作（12-24，已上線）**：使用者說「被cc時候沒有相對動作要補一下」。暈眩、被推被拉、定身、恐懼各有動作，冰凍定格；沉默、致盲、嘲諷、緩速只有特效。順帶修掉沒被暈卻掛著暈眩標記、整隻搖晃的舊毛病（AI 狀態殘留）。20 隻用 `build.py` 重組，模型檔變小。做法 [ADR 0071](adr/0071-what-a-controlled-unit-does.md)，坑在 [unit-remodel](plans/unit-remodel.md)「被控住的動作」。
- **頭頂標記（12-24，已上線）**：使用者說「暈眩的那三顆水煮蛋真的不適合新模型」。暈眩換成三顆立體星星繞著頭轉，恐懼換成頭上的小骷髏、身體完整露出來，都跟著頭走。程式在 `engine/render3d/scene/units/HeadMarks.ts`，大小與顏色在 `constants/render3d.ts` 的 `R3D_HEAD_MARK`；在真戰場逐格存圖、做對照圖的腳本在 `C:\Git\_asset_staging\units3d_src\pipeline\marks\`（要在 repo 根目錄執行，不然樣式表是空的）。
- **打光重新設計（12-25，已上線）**：單位腳下的暖光換成接地暗影、技能光只染旁邊、天空比島暗、背光崖看得到磚縫；熔岩地面改冷紫灰。做法 [ADR 0072](adr/0072-every-light-has-one-job.md)，量測與踩過的坑在 [light-design](plans/light-design.md)。探針在 `C:\Git\_asset_staging\units3d_src\pipeline\light\`（要放到 repo 的 `tools/ui-e2e/out/light/` 執行）。沒驗真手機；手機的方塊感不是這包的事。
- **PLAY 試玩回饋（12-25，已上線）**：主角留在鏡頭中央區、可選陣營、沒有指令時不自己追人、火場透明、屍體不在格界上下閃。經過在 [play-feel §2.5](plans/play-feel.md)。
- **效能（12-25，都已上線，`160caeb2`）**：使用者的目標是「fps240」、手機要順，做法是「Lod和原生圖像引擎要正確」，過時的寫法直接重構。桌機（4070、1440p）20 隻 210、40 隻 177、40 隻＋奧義 116 FPS；iPhone 40 隻＋奧義 18～21 → 29～31，特效全關 60。**動效能前先讀 [成果與踩過的坑](plans/perf-lessons-2026-12-25.md)**，逐步數字在 [phone-perf](plans/phone-perf.md) §11、§12，做法在 ADR 0073～0083，還差的在 [待辦](TODO.md)「效能」。使用者不要一輪一輪跑手機，整批改完才請他量一次。量測工具在 `tools/ui-e2e/out/phone/`（不進版控）。
- **觀戰鏡頭整修（12-26，已上線）**：使用者說「看不出取鏡邏輯只覺得晃來晃去」「用ssot去區分使用者參數」。平常站定看全場，重要奧義才推近一次；鏡頭參數全在 `constants/camera.ts`，使用者能調四項（SETTINGS 的 CAMERA 頁，三種模式都有，會存檔）。做法 [ADR 0086](adr/0086-the-camera-stands-still.md)。錄影片與量晃動的腳本在 `tools/ui-e2e/out/camera/`（`film.mjs`、`path.test.ts`，不進版控）。真手機沒驗。
- **一格只畫一種（12-26，已上線）**：使用者說「每個網格上面的層應該是互斥不應該是堆疊」，選「火焰毒煙留著」。貼地的東西照優先權只畫最高的，詠唱範圍合併成「格框是範圍、填滿是進度」。40 隻 221 → 242、40 隻＋奧義 152 → 176 FPS。做法 [ADR 0085](adr/0085-one-ground-kind-per-hex.md)。
- **桌機往 240（12-26，已上線）**：招式名不再每幀重描中文字形、動畫圖整張直接上傳、空批次不送繪。20 隻 275 → 300、40 隻 202 → 217、40 隻＋奧義 116 → 146 FPS。之後的兩個試作（特效隔幀更新、小圖併大圖）桌機沒有明顯變快，留在本機分支 `exp/*`，沒有上線。做法 [ADR 0084](adr/0084-do-it-once-and-keep-it.md)，數字與下一步在 [phone-perf §13](plans/phone-perf.md)。手機沒量。
- **模型下載重試（12-25，已上線）**：伺服器忙或斷線會自己再抓，最多 4 次（`fetchBytes`）；之前失敗一次，那個單位整場只剩血條和棋座。
- **順序（使用者 12-25 定的）**：打光（完）→ 手機變慢與方塊感（變慢做了大半，方塊感等幀率有餘裕才調）→ 列舊截圖清單給合約總管（完）。
- **大整理（12-23，已上線）**：20 隻單位重捏、拔掉 2.5D、載入提速、介面三段、文件；GitHub 的 About 改成 3D。數字與沒驗的在 [cleanup-2026-12-23](plans/cleanup-2026-12-23.md)。最後一個有 2.5D 的版本是標籤 `archive/last-25d`（只在本機）。工作資料夾都拆了，單位的來源模型與工具在 `C:\Git\_asset_staging\units3d_src\`。
- **README（12-23，已上線；圖 12-24 重錄）**：中英整份重寫，動圖開場。單位外觀或姿勢大改後，`docs/readme/` 的全員圖與動圖要重錄：`readme.sh`（和上面站姿腳本同一個資料夾），參數照舊。
- **沒修掉的**：單位放大看的幾處小毛病、介面幾件小事，都在 [待辦](TODO.md)。真手機與真 Safari 沒驗。
- **已定案，不重問**：擊殺播報維持自製語音「領主 4」（使用者 12-23「還是領主」）；架構輸出只藏入口、程式留著；git 歷史不動；Cloud Run 要使用者說了才動，問上線時順便問它。

## 1. 現況

- **只有 3D 一條渲染路徑**（[ADR 0066](adr/0066-drop-the-25d-renderer.md)）：3D 開不起來時先自動重載一次，再失敗就顯示原因與重新載入鈕。`engine/renderers/` 不是 2.5D，是 3D 每幀在用的資料準備、畫家橋、特效零件與血條。
- **單位**：20 隻由設定稿轉 3D（[unit-remodel](plans/unit-remodel.md)、[ADR 0065](adr/0065-units-from-paintings-and-material-zones.md)）。生成腳本與提示詞的備份在 `C:\Git\_asset_staging\units3d_src\pipeline\`。
- **畫面基準**：`npm run perf:guard`（＝`r3d:fidelity`）七個場景逐像素比，只在錄製它的 RTX 4070 上有效（[MEASUREMENT §11](plans/render-arch/MEASUREMENT.md)）。
- **載入與開戰**：顯示卡要準備的都在讀取畫面後面做完才開門（[ADR 0067](adr/0067-finish-gpu-preparation-before-the-gate-opens.md)）。新增特效零件種類、混合或 2D 畫法時，暖機要跟著補。
- **部署**：`main` push 後 GitHub Pages 自動部署，要看部署結果再打開網頁，不能只看 push 成功。Cloud Run（`https://tactical-os-450392589080.asia-east1.run.app`）是使用者履歷上放的連結，12-25 晚上他同意後更新（`160caeb2`；GitHub Pages 之後只多了文件提交，遊戲內容一樣）；平常只在他要求時部署，部署前先清空 `deploy/cloudrun/dist`，指令在主代理記憶「Cloud Run 只在要求時部署」。
- **還留著的分支與資料夾**：熔池 `feat/melt-v2`，最新的是 clone `C:\Git\_wt_lava-top` 裡的 v9（`dcb202e9`），沒 push；主資料夾同名分支停在第三版。使用者 12-13 定先放著，分支和 clone 都不要刪。接回來時要補型別。
- **未提交變更**：主資料夾的 `.codex/config.toml`（`threejs-devtools` 的 MCP 設定）與 `.agent/` 不是本線的，別收進提交。
- **PLAY 回饋來了先讀**：[play-feel](plans/play-feel.md) §2.2、§2.3、§3 與 [ADR 0056](adr/0056-play-moba-mouse-and-touch-only-slowmo.md)。先重現，再分成缺陷、設計改動、調校；沒有證據的修正不做。
- **量測**：`r3d:load-check` 要跑約 2 分 20 秒，丟背景跑；時限設太短會把瀏覽器砍掉，印出來像分頁當掉（12-23 誤記過一次）。每包跑一次 lint、test、build、`runtime-smoke`；桌機的量測、算圖只用 RTX 4070（`r3d:bench-gate` 預設是內顯，要加 `--gpu=high`）。別的工作階段在用機器時，前後交替量的幀率不能信，改用 `C:\Git\_asset_staging\units3d_src\pipeline\feel\fpspair.mjs` 兩版同時跑。重量測只在階段結尾跑，跑的時候不改原始碼（熱重載會讓結果全 0）。

### 已知紅（不擋）

- `r3d:shots`：約 20 項紅，天空亮度與色相是舊標準（ADR 0062 已取消），其餘沒逐項查。
- `r3d:unit-washout`：時紅時綠，紅在「沒上限時應該洗白」的前提；「有上限時不洗白」每次都過。
- `r3d:xray-check`：約六成機會差 1 px。沒被擋住的單位腳邊剛好長草時，鞋底漏出 1 px 剪影；地被關掉（`cover=0`）就不紅。
- `r3d:bench-gate` 繪製次數超過門檻，只當警示（ADR 0052）。
- 滿載偶發、單獨跑過：`AgentRunner`、`SetDress`、`StatusResume`、`HarnessContract` 的迴圈守衛。

### 提案沒做

- 奧義的著色器改到開戰後慢慢編：載入最多快 2 秒，代價是第一次施放可能頓。
- 施法圈與警告格底下的地被壓暗；液面（新繪製與半透明著色器）。
- 中心點 `{0,0}` 有三處定義，要收成一處。

## 實機紀錄

- 12-09：iPhone 14 Pro 穩 60 FPS，五個畫面加料全開。
- 12-10：一次「3D 無法使用（init-failed）」，12-11 重開沒再發生。再碰到時失敗畫面會寫原因，截圖後查。
- 12-15：3D 預設版長跑沒閃退、順。
- 12-16（PLAY 試玩）：鏡頭跟隨框不該顯示；冷卻中的技能鈕不該能點；普攻改自動、點敵人就走過去打。都已改，見 play-feel §2.4。
- 12-25 00:08（截圖，冰原、三隊各 6 隻、線上版）：FPS 約 20，自動降到最低的第 3 級；使用者：「又被降級對吧」。12-09 是穩 60。畫面的方塊感不是降級，是手機的世界一律只算 0.9 倍、沒有反鋸齒（`R3D_RESOLUTION`、`R3D_POST`，12-01 為了幀率定的）。
- 12-25 傍晚（`?bench=bridge`，建置 `032a0f8`，40 隻＋奧義）：特效開 30.7、29.1 FPS（上一版 17.9、21.0），特效全關 59.9。之後的 ADR 0083 還沒量。
- 12-17 以後上線的（特效換新、地形重捏、天空與打光、打擊感）和大整理，手機都沒驗。

## 2. 等使用者回答

- 目前沒有。

已答、不重問：舊截圖 12-25 刪 915 張，留 58 張（`tools/ui-e2e/out/` 的 `c2-boards`、`art-round/desert-target`，和文件點名的對照圖、盲評板）。

（手機比較即時奧義的方法在 [待辦](TODO.md)「實機確認」。）

知情項：手動縮放過一次，PLAY 就不再回到自動縮放；改版前錄的 PLAY 回放可能走樣，而且不跳「舊規則」提示；存過 Quick Cast 的瀏覽器照舊值。

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs
npm run perf:guard           # 3D 畫面逐像素比對（RTX 4070）
```
