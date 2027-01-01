# 交接

> 更新 2027-01-01。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)，經過看 `git log`。
> 舊的各包經過：[12-23～12-26](archive/HANDOFF-2026-12-27.md)、[12-17～12-22](archive/HANDOFF-2026-12-22.md)、[12-09～12-16](archive/HANDOFF-2026-12-16.md)，查舊案才讀。

## 0. 下一棒從這裡開始

**PLAY 介面換成深藍與暖金、手機重新排版 1-1 上線**（使用者四題卡片都同意）：手機的暫停與停下在左下血魔條上方，戰鬥中長按技能鈕看說明、放開不出招；樣式在 `index.css` 的 `.play-*`，尺寸在 `data/ui/tokens.ts`；視窗讓開技能列那一整條。**選角試演做完、等使用者點頭上線**（分支 `feat/play-rehearsal`，在 clone `C:\Git\_wt_fft_ui-polish`，`ff92f51b`）：平常站在新舞台，點技能才切到真戰場對木樁放招、演完切回來；agy Neon 做底、主席改運鏡與戰場視窗（[ADR 0092](adr/0092-play-setup-skill-rehearsal.md) 在分支上）。1-1 14:45 全部檢查過、畫面影片已給使用者；合併、push、Cloud Run 已用卡片問。上線後關 3180 與 9333、拆 clone。**PLAY 選主角與技能列的 MOBA 版、十隻單位對正骨架 1-1 上線**（使用者：「快速看沒問題就合併推上部署」）：選主角畫面有自己的小 3D 畫布（`engine/render3d/preview/`），挑技能會演出手；身體往後移多少在 `marks.AHEAD`，換下來的模型在 `units3d_src\built_before_2027-01-01`。四隻弓手動作時的拉長多 2～5 個百分點，並排看不出來；`docs/readme/` 的圖還是舊模型，沒重錄。**PLAY 跟手三步與技能說明 12-31 上線，審查後的補修 1-1 上線**（合併、push、Cloud Run 三題使用者都用卡片同意；[play-feel §2.6](plans/play-feel.md)）：點回剛離開的格會走回去、切走視窗不再一直跑、補血寫治療量、開戰鈕留在畫面內。走路速度使用者 1-1 選定「快」（1.3 倍，只在 PLAY），選項已拿掉。170 條技能敘述已改成玩家看得懂的白話（規則在 play-feel §2.6）。

12-30 大掃除已合併、push、更新 Cloud Run（`git log --grep=sweep-1230`）；大版套件沒升，排在 [待辦](TODO.md)。手上沒有剩下的合併、push、Cloud Run、刪除或花費同意，下一包重新用卡片問。沒 push 的提交看 `git log origin/main..main`。背景行程：上面那個 clone 的開發伺服器 3180 與無頭 Edge 9333（主席開的，那包收完就關、資料夾拆掉）；其他自己開的工作樹都拆了（熔池那份 clone 照留，見 §1）。網頁分頁與手機主畫面的圖示用 `tools/assets/app-icon/build.py` 一次重產全部尺寸。使用者若對剛上線的音效有意見（詠唱、爆炸、格擋），先處理那個。開瀏覽器量測、整套測試與建置要先排機器時段（`node C:/Git/_contracts/tools/wait-turn.mjs FFT`）。

- **音效的量法**：腳本在 `tools/ui-e2e/out/audio/` 與 `audio2/`（不進版控；`audio2/` 有逐類拆能量、各組相似度、手機喇叭模擬、逐招示範影片）。`record.mjs` 真跑一場、記下叫了哪些音效並錄影格；`offline.mjs` 把清單送進新舊兩版引擎算成音檔；`measure.py` 量大招比別人大多少、限幅、響度、頻段。**舊版的清單要用舊程式錄**，拿新程式的清單算舊版會漏掉東西。`live.mjs` 查真頁面有沒有出聲。`audio2/round.sh` 一次重產、重算、量完；`tonal.py`、`feel.py` 量像不像樂器，`strip.py` 把畫面連續格和聲譜對著排。`record.mjs` 的重播名要帶 `.json`。**低頻占比不能當「有沒有重量」的驗收**：12-28 那版數字全過，使用者仍說沒重量。
- 戰鬥音不用 SFX Kit；要用 Gemini 聽音檔先問使用者；Valve 沒公開 DOTA 2 的混音做法，也還沒量過它的實戰聲音。
- 奧義換特效的量法：`tools/ui-e2e/out/ult-impact/burst.mjs`（單招連拍，12-28 修好）、`tools/ui-e2e/out/phone/side2.mjs`（固定重播的指定格，`Q='&ults=0'` 看連續圖備援版）。

### 已上線（12-23～12-29，細節看 ADR；完整經過在 [封存的交接](archive/HANDOFF-2026-12-27.md)）
- **手動模式的平手結算**（12-28）：平手也有結算卡（DRAW），能回放、存檔、看紀錄、再戰；「打完了」看 `appModeOf` 的 `GAME_OVER`，不看有沒有勝方。窄畫面的結算卡往右讓給紀錄視窗；手機的紀錄是底部面板，卡片整張待在它上面，放不下就收緊成兩欄或一列（12-29，`index.css` 的 `.result-above-sheet`；高度讀 `useViewInsets` 寫的 `--ui-bottom-inset`，檢查是 `e2e:ui` 的 `result-sheet` 組），視窗開多了一起縮小（`windowStore` 的 `placeAll`），LAST STAND 橫幅和其他橫幅同一套字。真手機沒驗。PLAY 的結算卡也會讓位，SUDDEN DEATH 與 LAST STAND 不再疊字、不被工具列蓋住（工具列用 `SET_TOP_BAR` 回報位置，鏡頭不讀它）；PLAY 的瞄準與冷卻提示排到警告下面（12-29，檢查是 `e2e:ui` 的 `aim-hint` 組）。
- **爆炸回響與格擋聲**（12-28）：爆炸的檔案帶 1～3 秒尾音，法術出手是氣流、打中才炸，打在坦克盾上是木盾的悶響；奧義詠唱不再越唱越高（使用者說太卡通）（[ADR 0091](adr/0091-explosions-ring-out.md)）。每種尾音的長度與大小在 `build_sfx.py` 的 `TAILS`；量測在 `tools/ui-e2e/out/tail/`：`loop.sh` 重算混戰、`heard.py` 量尾音聽不聽得到、`land.py` 比每檔落地音量、`mem.mjs` 量解碼記憶體、`rise.py` 看整段音高有沒有往上爬。手機沒實聽。
- **近戰受擊聲**（12-28）：受擊照打人的武器分成切開、箭釘入、鈍響，揮刀的風聲跟著刀光，跳血不再出受擊聲（[ADR 0090](adr/0090-a-hit-sounds-like-the-weapon.md)）。單招示範與量測在 `tools/ui-e2e/out/blade/`：`strikes.mjs` 錄劍、斧、弓、法術各幾下，`pair.py` 數聽得到的砍中有幾次帶風聲，`film.py` 組新舊對照影片。
- **戰鬥音重做**（12-28）：Codex 重做一輪、主席補低頻，使用者選定；不用鐘與琶音、長度跟著畫面收、隕石與光劍落地前聽得到下墜（[ADR 0089](adr/0089-battle-sounds-carry-no-pitch.md)）。 分層與大招讓位的參數在 `constants/audio.ts`（[ADR 0087](adr/0087-ultimates-are-heard-over-the-fight.md)）。
- **奧義各有聲音**（12-28）：13 組落地、10 種蓄力，小招、狀態、危險區照元素，五張地圖有環境音；規則在 `skillCues.ts`，音檔由 `tools/assets/audio/build_sfx.py` 產生（[ADR 0088](adr/0088-each-ultimate-sounds-like-its-element.md)）。手機沒實聽。
- **毀滅隕石**（12-28）：換成特效庫 #4911 slagfall，即時版另外打一包（`eteru-ults/atlas.js`）。
- **鏡頭**：觀戰站定看全場、奧義才推近；參數全在 `constants/camera.ts`，使用者四項在 SETTINGS 的 CAMERA 頁（[ADR 0086](adr/0086-the-camera-stands-still.md)）。直向手機站定時約三成的人在畫面外。**地面**：一格只畫一種貼地的東西（[ADR 0085](adr/0085-one-ground-kind-per-hex.md)）。
- **效能**：桌機 20 隻 331、40 隻 240、40 隻＋奧義 182 FPS；加奧義卡在主程式，減像素查過不做。動效能前先讀 [成果與坑](plans/perf-lessons-2026-12-25.md) 和 [phone-perf §13、§14](plans/phone-perf.md)。
- **單位**：站姿、握持、打擊節奏、控場動作、頭頂標記（ADR 0068～0071）；藍隊男輔助的辮子改跟著背走，被擊退、被拉走不再陷進衣服（12-30）；量造形與動作破綻用 `pipeline\model-check\`（說明與 12-30 夜間重掃 20 隻的結果在 `pipeline\README.md` 最後一段：沒有要修的；手機版模型沒重掃）；坑在 [unit-remodel](plans/unit-remodel.md)，腳本在 `C:\Git\_asset_staging\units3d_src\pipeline\`。單位外觀、打光或鏡頭大改後，`docs/readme/` 的圖要用 `readme.sh` 重錄（12-29 錄過一次；片段與起訖寫在腳本開頭，`strip.py` 排連續格）。
- **打光**（[ADR 0072](adr/0072-every-light-has-one-job.md)、[light-design](plans/light-design.md)）、**PLAY 回饋**（[play-feel §2.5](plans/play-feel.md)）、**大整理**（[cleanup-2026-12-23](plans/cleanup-2026-12-23.md)；最後一個有 2.5D 的版本是本機標籤 `archive/last-25d`）。
- **已定案，不重問**：擊殺播報維持自製語音「領主 4」；架構輸出只藏入口、程式留著；git 歷史不動；Cloud Run 要使用者點頭，問上線時同一張卡片問。

## 1. 現況

- **只有 3D 一條渲染路徑**（[ADR 0066](adr/0066-drop-the-25d-renderer.md)）：3D 開不起來時先自動重載一次，再失敗就顯示原因與重新載入鈕。`engine/renderers/` 不是 2.5D，是 3D 每幀在用的資料準備、畫家橋、特效零件與血條。
- **單位**：20 隻由設定稿轉 3D（[unit-remodel](plans/unit-remodel.md)、[ADR 0065](adr/0065-units-from-paintings-and-material-zones.md)）。生成腳本與提示詞的備份在 `C:\Git\_asset_staging\units3d_src\pipeline\`。
- **畫面基準**：`npm run perf:guard`（＝`r3d:fidelity`）七個場景逐像素比，只在錄製它的 RTX 4070 上有效（[MEASUREMENT §11](plans/render-arch/MEASUREMENT.md)）。
- **載入與開戰**：顯示卡要準備的都在讀取畫面後面做完才開門（[ADR 0067](adr/0067-finish-gpu-preparation-before-the-gate-opens.md)）。新增特效零件種類、混合或 2D 畫法時，暖機要跟著補。
- **部署**：`main` push 後 GitHub Pages 自動部署，要看部署結果再打開網頁，不能只看 push 成功。Cloud Run（`https://tactical-os-450392589080.asia-east1.run.app`）是使用者履歷上放的連結，1-1 更新過，和 `main` 同一版；平常只在他要求時部署，部署前先清空 `deploy/cloudrun/dist`，指令在主代理記憶「Cloud Run 只在要求時部署」。
- **還留著的分支與資料夾**：熔池 `feat/melt-v2`，最新的是 clone `C:\Git\_wt_lava-top` 裡的 v9（`dcb202e9`），沒 push；主資料夾同名分支停在第三版。使用者 12-13 定先放著，分支和 clone 都不要刪。接回來時要補型別。
- **本機分支**：`exp/fx-split`、`exp/bridge-pages` 是沒採用的效能試作，留著給手機那包用。
- **未提交變更**：主資料夾的 `.codex/config.toml`（`threejs-devtools` 的 MCP 設定）與 `.agent/` 不是本線的，別收進提交。
- **PLAY 回饋來了先讀**：[play-feel](plans/play-feel.md) §2.2、§2.3、§3 與 [ADR 0056](adr/0056-play-moba-mouse-and-touch-only-slowmo.md)。先重現，再分成缺陷、設計改動、調校；沒有證據的修正不做。
- **量測**：`r3d:load-check` 要跑約 2 分 20 秒，丟背景跑；時限設太短會把瀏覽器砍掉，印出來像分頁當掉（12-23 誤記過一次）。每包跑一次 lint、test、build、`runtime-smoke`；電腦忙時整套測試一次跑一半（`npx vitest run --shard=1/2`，再 `2/2`），兩半同時跑會冒 5 秒逾時的假紅；正式網址沒有 `__TACTICAL_ENGINE__`，要照玩家操作驗（範本 `tools/ui-e2e/out/banner-room/live2.mjs`、`live3.mjs`）；桌機的量測、算圖只用 RTX 4070（`r3d:bench-gate` 預設是內顯，要加 `--gpu=high`）。別的工作階段在用機器時，前後交替量的幀率不能信，改用 `C:\Git\_asset_staging\units3d_src\pipeline\feel\fpspair.mjs` 兩版同時跑。重量測只在階段結尾跑，跑的時候不改原始碼（熱重載會讓結果全 0）。

### 已知紅（不擋）

- `r3d:unit-washout`：時紅時綠，紅在「沒上限時應該洗白」的前提；「有上限時不洗白」每次都過。
- `r3d:xray-check`：約六成機會差 1 px。沒被擋住的單位腳邊剛好長草時，鞋底漏出 1 px 剪影；地被關掉（`cover=0`）就不紅。
- `r3d:bench-gate` 繪製次數超過門檻，只當警示（ADR 0052）。
- `perf:guard` 的 orders：偶爾 1 個像素差 2 階（上限 1），重跑就過；瀏覽器烘焙詠唱環的雜訊（[MEASUREMENT §11](plans/render-arch/MEASUREMENT.md)）。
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
- 1-1（MOBA 版上線後）：「UI血條會黑掉。應該是掉材質，然後排版要修。UI本身CSS目前真的有點醜」「選角時後有動作沒特效，可以作特效和運鏡?」。血條：頭頂填色小圖只畫一次，內容被系統收走就剩黑底（桌機清空小圖重現同樣的樣子，iPhone 上的觸發點沒查到），改成每秒原地重畫，1-1 上線。排版與樣式、選角特效的現況見 §0。
- 12-29：虛空地圖的格線在手機上看得清楚（使用者）。主畫面圖示沒在真 iPhone 上看過。其餘 12-17 以後上線的（特效換新、地形重捏、天空與打光、打擊感、新混音）和大整理，手機都沒驗。

## 2. 等使用者回答

- 選角試演要不要合併、push、更新 Cloud Run（1-1 14:45 卡片）。
- 已答、不重問：藍隊男弓手放箭時衣褲從披風戳出兩小塊，12-30 定先不修，1-1 對正骨架後並排圖上看不到了，沒回真戰場對（同一件披風在暈、逃跑時下緣有一塊顏色略深的補丁，還沒回真戰場確認）；舊截圖 12-25 刪 915 張，留 58 張（`tools/ui-e2e/out/` 的 `c2-boards`、`art-round/desert-target`，和文件點名的對照圖、盲評板）；12-31 再刪 4,845 張（約 4.1 GB，清單在 `out/CLEANUP-2026-12-31.txt`）。
- 知情項：手動縮放過一次，PLAY 就不再回到自動縮放；改版前錄的 PLAY 回放可能走樣，而且不跳「舊規則」提示；存過 Quick Cast 的瀏覽器照舊值。

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs
npm run perf:guard           # 3D 畫面逐像素比對（RTX 4070）
```
