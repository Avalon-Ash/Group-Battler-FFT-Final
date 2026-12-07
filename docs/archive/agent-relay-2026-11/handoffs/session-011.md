# 交接 session-011（指揮：原工作階段 Fable 5.2；2026-11-28 19:35 更新）

> 這份是「指揮」的交接，不是某一包實作的交接。`session-010.md` 是幾何遮罩子代理寫的（它覆寫了指揮原本那份）。

## 目標

使用者 2026-11-28（原話）：「總之妳處理效能部分到你滿意。視覺也是！我只有一個需求，現代化！」「（打光）不論如何都不可以被關掉。」「現在新製程需求和舊 adr 衝突妳直接決定就好，舊的不應該成阻礙項。」「到明天重置額度前的流量都留給這專案用……要卡每個 5 小時都用 OPUS 應該才能確實用完周額度。」「舊的管線真的沒用了可以拔掉不需要併行。」「我把排程關掉了，我之前都是一個主席連續跑長線就好耶，你額度應該夠當指揮到底。」

輪班期間到 2026-11-29 20:30（+08:00）：驗收過的包全部自動合併進 main、可以 push（使用者在 AskUserQuestion 的回答）。過了這個時間恢復成每次都要問。

指揮的工作：照 `.agent/shift/QUEUE.md` 一包接一包派 Opus 背景子代理（`Agent`，`subagent_type: general-purpose`、`model: opus`、`effort: high`；prompt 開頭要有 `[opus-ok]` 與理由，動渲染要寫先讀 `engine/renderers/RenderSpec.ts` 與檔頭，要它先讀 `AGENTS.md`、`.agent/shift/PROTOCOL.md`、`.agent/shift/QUEUE.md`）；每個子代理只做一包，做完自己合併、push、更新 QUEUE 與 LOG、刪鎖、回報。指揮收到回報後抽查（`git log`、LOG、必要時重跑 `npm run perf:guard`），再派下一包。

## 已完成項目與 Commit Hash

`origin/main` ＝ `9c835af1`（Pages 部署 run 46138116842 成功）。

- `08e52365`／合併 `037390f0`：打光常開（ADR 0030，WORKLOG §2 DR）。
- `9a7f1ff3`、`b53c1d31`／合併 `5bee8e92`：量測工具 `npm run perf:lit-cost`、直立物遮罩整幀只讀一次暫存畫布（§2 DS）。
- `4b083fdb`、`082c69aa`、`da11c7d2`、`3ee9d59c`：第二批量測修正與讀碼盤點（§2 DT；畫面等價的優化都在雜訊內）。
- `210b501f`：進入點少 3,784 位元組。
- `ebbd545c`、`96d9a9c6`、`06925e6f`、`c4474e08`、`a34afabb`／合併 `9c835af1`：柔邊光暈零件改成光（ADR 0031，§2 DU）、ADR 部分修訂規則。
- 進行中（還沒合併）：分支 `feat/gpu-geo-mask` 上 `fe44cf45`（幾何遮罩由 GL instanced quad 畫）、`77f31973`（只走 GL，刪掉 Canvas 2D 暫存畫布與旗標，ADR 0032）。這兩個 commit 指揮**還沒審過**。
- 輪班檔：`.agent/shift/PROTOCOL.md`、`QUEUE.md`（9 包）、`LOCK`、`LOG.md`。排程任務 `fft-modernize-shift` 已被使用者關掉（它 19:30 觸發過一次，看到鎖還新就退出，鎖的判斷有效）。

## 精確中斷點

- 現在分支是 `feat/gpu-geo-mask`，幾何遮罩的 Opus 子代理還在跑（鎖 19:32 更新過）。它做完會照 PROTOCOL 自己合併、push，然後回報指揮。指揮在等它的通知。
- 未提交的變更：`git status` 只有未追蹤的 `.agent/`。`tools/ui-e2e/out/` 的探針與對照圖被忽略。
- 收到幾何遮罩的回報後：看 `git log --oneline -5`、`.agent/shift/LOG.md`、QUEUE 第 1 包的狀態、Pages 部署有沒有成功；然後派 QUEUE 第 2 包（lit-baseline）。
- 沒驗證的：iPhone 實機（幀數、發熱、分頁回收、真實的 context 遺失）；光暈多的奧義單獨的時間；QUEUE 第 4、5 包會改外觀，合併前只有 Sonnet 盲評。
- Fable 週計量 85%（19:10），其他模型約用週池 16.5%；指揮每次醒來都貴（context 約 58 萬），只在子代理回報或使用者發話時動。

## 已驗證的死路清單

| 做法 | 結果 | 證據 |
| :-- | :-- | :-- |
| 自動關閉打光 | 使用者否決 | ADR 0030、WORKLOG §2 DR |
| 小暫存畫布（每個直立物一張） | 變慢，成本跟畫布被讀幾次成正比 | `docs/plans/lighting-cost.md` §4 |
| 畫面等價的小優化（`texSubImage2D`、遮罩延後重畫、合併遮罩上傳、背景不經 GL、挖洞改著色器等） | 都在雜訊內 | 開案書 §4.2、§2 DT |
| 「最大成本是仿光效特效」「面數影響打光」「點光 0.09 ms 一盞」 | 量測不支持（第三個是工具第一頁偏差） | 開案書 §2、§3，§2 DT 的 P4 |
| 會自然結束的戰鬥當量測場景；固定場景裡用 `performance.now()` | 場景不穩；時鐘是假的 | `tools/ui-e2e/lit-cost.mjs` 的做法 |
| 跨次比量測的絕對值 | 機器有別的負載時整組慢三成 | 每次連 `direct`、`full_again` 一起量 |
| 由通知觸發的那一輪呼叫 `start_session` | 被拒 | 改用 `Agent` 背景子代理 |
| 每小時的排程任務輪班 | 使用者關掉：他要一個主席連續跑 | 2026-11-28 19:3x 的訊息 |
| 兩份交接檔用同一個編號 | 指揮的 `session-010.md` 被子代理覆寫 | 編號改成「現有最大編號加一」 |

## 給下一棒的唯一啟動指令

```
讀 .agent/handoffs/session-011.md、.agent/shift/PROTOCOL.md、.agent/shift/QUEUE.md、.agent/shift/LOG.md。你是指揮：看 .agent/shift/LOCK 與 git log 確認目前那一包的狀態；沒有人在做就照 session-011「目標」一節的做法派 Opus 背景子代理做 QUEUE 裡第一個還沒完成的包，收到回報後抽查再派下一包。輪班期間到 2026-11-29 20:30（+08:00）為止，過了就把 QUEUE 剩下的包寫回 docs/HANDOFF.md，合併與 push 恢復成每次都要問使用者。
```
