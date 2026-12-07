# 交接 session-016（2026-12-01，主席 Opus 5.5）

## 目標
新渲染器（three.js，`?r3d=1`）在 iPhone 14 Pro 上跑得比線上開燈舊管線好、畫面使用者接受，再一次合併上線。手機穩定線（main）維持舊管線。所有路線判斷只看使用者層級的結果：實機 FPS、崩潰、記憶體、對照板盲評（檢討見 `docs/plans/render-arch/coordination-2026-12-01.md` 最後兩節、記憶 `self-imposed-constraints-drilling`）。

## 已完成項目與 Commit Hash
- **主線 hotfix 已上線**：回退遮罩串流 S0＋S2、S3，iPhone 不再崩潰（9v9 29.2 FPS）。線上 `origin/main` = `4f49f6d9`（分支 `fix/lit-revert`）；本機 main 合併 `ea5ebbfe`、文件 `31d0f6b0`（本機 main 另有 46＋ 個 commit 沒 push，照使用者指示畫面做完再一起上）。
- **新架構分支 `feat/r3d-seams`**（從 `feat/r3d-bridge` 開；clone `C:\Git\_wt_r3d_seams`；主 repo 的同名 ref 已更新到 `c4558e1c`）：
  - 危害區直出 `e7d77208`～`ea9e4902`（逐筆等價、層序保留）。
  - 帶裁切的橋四邊形縮到裁切外框 `6d7f912d`：光柵化面積 303 → 11.5 倍畫面；iPhone 最重回放橋開 10.5 → 21.7 FPS；使用者看過沒破圖。
  - 受限裝置世界解析度上限 1.5 → 0.9（0.6 倍）`06f11546`：使用者看過 0.6 倍畫面可接受；iPhone 最重回放 31.5 FPS（同階層關燈舊管線 24.3）。
  - 量測劇本：`?bench=bridge`（橋開關）`2fb3846c`、`?bench=pixels` `e60b0cdf`、`?bench=split`／`split-old` `8b5cc271`、`?bench=knobs`（基準／MSAA 0／RGBA8／0.8 倍／基準）`c632b77c`；螢幕喚醒鎖。
  - Neon 程式碼審查的 8 條修正 `5b41ba9c`～`bdfb3e79`；drape-clip 工具不再寫死緩衝尺寸 `c4558e1c`。全部驗收綠（1963 測試、build 257.1/257.5 kB、smoke、capture/hazard/drape-clip、perf:guard）。
- **量測用分支 `measure/main-bench`**（從本機 main，clone `C:\Git\_wt_main_bench`，`c72a0274`，不合併）：量測頁搬到 main，`?bench=split-lit`（開燈舊管線）、`split-old`。
- **Cloud Run 已部署**（revision `tactical-os-00009-j5j`）：根路徑＝`feat/r3d-seams` `c4558e1c`；`/main/`＝`measure/main-bench` `c72a0274`。
- **文件**（分支 `feat/r3d-bridge`，最新 `b068dc85`）：`docs/plans/render-arch/seams.md`（開案書，開頭有實機更新段）、`coordination-2026-12-01.md`、`diag/`（所有實機回報：`alpha-iphone.md`、`bridge-off-iphone.md`、`pixels-iphone.md`；審查：`neon-code-review.md`、`astra-*.md`；外部著色器庫評估 `glsl-studies-eval.md`）。
- 清掉 22 個廢棄資料夾（5 工作樹、17 clone）。

## 精確中斷點
- **等使用者在 iPhone 跑兩趟並貼回報**（已給網址，還沒回）：
  1. `https://tactical-os-450392589080.asia-east1.run.app/?r3d=1&bench=knobs`（5 段約 11 分鐘）。還要問：哪一段畫面看不下去、第 1 段特效（來源圖縮放 0.75 → 0.45）糊不糊。
  2. `https://tactical-os-450392589080.asia-east1.run.app/main/?bench=split-lit`（開燈線上版對照，1 段）。
- 讀法（主席假設，結果由使用者判）：某旋鈕明顯變快且使用者能接受 → 定成受限裝置設定、一處可調；都沒差 → 剩下的是繪製次數與 JS，先寫一頁開案（每條附撤回條件）再動手。把新渲染器與 `split-lit` 同階層比，不再用關燈數字當過關線。
- **未提交／未追蹤**：主資料夾只有 `.agent/`（agy 探針，不進版控）。`feat/r3d-bridge` 的 HANDOFF 第 28 行還沒更新成本檔的現況（下一棒先改：指向本交接、寫明 `feat/r3d-seams` 是現行線）。
- **留著的 clone**：`_wt_r3d_seams`、`_wt_main_bench`（部署用）、`_wt_r3d_direct`（R2 奧義直出與事件光原型，未收）、`_wt_r3d_floor`（R1 傾印工具與 JSON，未收）、`_wt_r3d_nostencil`（剪影去模板做到一半，狀態未知）。
- **另一個工作階段（Git 廢棄資料夾清除）交代、還沒做**：全域憲法 12-01 新增「工作樹收尾」節，要在本 repo 的 `AGENTS.md` 補兩句給幫手看的規則：①「幫手不刪工作資料夾，也不清別人的；收尾由開它的那條線主席做。」②「報告、派工單、量測輸出寫到派工單指定的 repo 路徑，不留在工作資料夾當未追蹤檔。」照平常方式 commit（不合併、不 push）。另外 `_wt_r3d_direct`、`_wt_r3d_floor`、`_wt_r3d_nostencil` 屬於「沒進 git 的先查來歷」：用 `worktree-cleanup` skill 的判定腳本（`node $env:USERPROFILE\.claude\skills\worktree-cleanup\wt-check.mjs --repo Group-Battler-FFT-Final`）查，該留的收進 repo，再決定拆不拆；拆不了就在 HANDOFF 記一行「待清」。
- 額度（12-01 晚）：Claude 週剩約 35%（12/6 重設）、Fable 15%、Codex 約 41%、Gemini 池 100%（12/8 重設）。

## 已驗證的死路清單
- 照 ADR 0040 在「painter 不重寫、透明先後照舊、合批不得改變畫面、140 次繪製」四條自訂限制內合批：理想下仍 230 次（R1），只抽出貼地鋪設仍 191 次（情境 e）。
- 桌機替身（內顯、CPU 降速）判新舊快慢：在 iPhone 上排名弄反（替身說新快 1.3～1.6 倍，實機慢）。替身只留著抓回歸。
- 「補資料縫、跳過記錄畫布」當效能槓桿：手機上記錄端只約 3 ms，最多省 3～4 ms。
- 實機 context 遺失導致單位變黑：桌機 Chromium 觸發遺失還原重現不了；之後實機也沒再發生（重啟是手機休眠，已加喚醒鎖）。
- 整個畫面降解析度「不是解法」的判斷已撤回（裁切後 0.6 倍贏關燈舊管線、使用者接受畫面）。
- 外部著色器庫 glsl-studies 即時跑在手機上：每像素幾十到上百步，打在像素瓶頸上；只當參考或建置期烘圖。
- 再多幀找「畫了看不見」的面積：183 幀都 ≤ 1.5 倍，沒有可省的大塊（`diag/area-multiframe.md` 在 seams 分支）。

## 給下一棒的唯一啟動指令
讀本檔與 `docs/plans/render-arch/seams.md` 開頭，然後等使用者貼上 `?bench=knobs` 與 `/main/?bench=split-lit` 兩份 iPhone 回報；收到後照「精確中斷點」的讀法判讀、存進 `docs/plans/render-arch/diag/` 並 commit，再用一題問使用者下一步。
