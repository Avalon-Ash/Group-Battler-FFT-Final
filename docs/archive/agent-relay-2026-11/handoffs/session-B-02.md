# 交接 session-B-02（soak-hang：換很多場之後頁面會當，QUEUE 第 10 包，B 線）

## 目標
重現 HANDOFF「瀏覽器探針換很多場後頁面會當」、找根因、判斷真實使用者會不會碰到；渲染程式內的根因只交提案。工作樹 `C:\Git\_wt_soak_hang`，分支 `fix/soak-hang`（從 main `3c3b869a`）。不合併、不 push。

## 已完成項目與 Commit Hash
- `b3f78d64` 長跑探針 `tools/ui-e2e/soak.mjs`（`npm run perf:soak`）；`procMemory` 移到 `tools/ui-e2e/lib/lifecycle-probe.mjs` 共用。之後 soak.mjs 又改過（PID 版 HEAVY、`--heavy-who`、劑量計數、`--reuse-atlas-blob`、普查每 5 場）——**改動在 b3f78d64 之後還沒提交的話，先 `git diff` 看**。
- 文件草稿 `docs/plans/soak-hang.md`（未提交；§4 表格有兩列「待補」）。
- lint、knip、npm test（186 檔 1714 則）、build（進入點 254.4／257.5 kB）在工作樹過；runtime-smoke 還沒跑。
- 結論（數字在 LOG-B 與 soak-hang.md）：
  1. 原探針「當」＝探針等 battleTime 前進、打完停機就永遠等（FIX=0 第 1 場就卡、頁面活著；FIX=1 全跑完）。
  2. 產品三種換場各 56～61 場無 HANG／STALL／SLOW。
  3. Playwright 下 browser 行程每抓一次圖集多一份＝工具的（不經 Playwright 的遊戲 browser 平）。
  4. renderer 行程真實也長（不經 Playwright 1× 8.5 分：lit=1 198→1080 MB、lit=0 197→943 MB，和打光無關）；靜止畫面（PLAY 結算畫面）80 s 平。

## 精確中斷點
- commits：`b3f78d64`（perf:soak）、`52e9acb7`（soak-hang.md）、`0094a08f`（perf:soak-raw、文件改正）。工作樹乾淨（只剩不進版控的 out/）。
- c6 長跑做完（數字在 soak-hang.md §4）。
- lit=0 三支做完（soak-hang.md §3），commit 9e644fca。runtime-smoke 過。鎖已刪。這包結束，已回報。

## 已驗證的死路
- CDP `Page.setWebLifecycleState frozen` 在 Playwright 無頭下沒有停住頁面（凍結 307 s 場數 57→90）：不能拿來分段放 HEAVY。
- `TaskStop` 不會結束內層 bash／node：結束要用 PID（CIM 查命令列）。
- `bash -c "…?a&b…"` 的 `&` 會被拆開；網址參數寫進腳本檔並加引號。
- Edge 新設定檔會多開一個同步說明分頁：取目標時用網址過濾。

## 給下一棒
- HEAVY 違規與重疊（已記 LOG-B）：23:17～23:22（凍結無效）、23:3x～23:4x（殘留 node 可能並行）、00:28～00:29（& 拆開）、00:30～00:37（自己殘留的鎖）。
- 不改 `engine/renderers/**`；renderer 成長的修法只寫提案。
