[codex-cost-ok] 整理這個 repo 的文件分工（只動文件，不動程式、測試、設定）。全部用繁體中文，句子短、白話、一看就懂。

## 目標
使用者的定義（原話）：「待辦是已決定作法排隊中，交接檔案是REPO即時的進度狀態和需要我回答沒答案的。過往紀錄要分兩種，有效的=ADR。無效的就收到另一區不要混再一起」。
先讀規範 `C:/Users/xino_/.claude/skills/repo-docs/SKILL.md`（只讀），再讀 `AGENTS.md`、`docs/HANDOFF.md`、`docs/DECISIONS.md`、`docs/adr/README.md`、`.agent/handoffs/session-017.md`。`docs/WORKLOG.md` 很大，用搜尋定位，不整份讀。

## 成品
1. `docs/archive/HANDOFF-2026-12-02.md`：`docs/HANDOFF.md` 原文逐字複製（內容 SHA 可比對）。
2. `docs/HANDOFF.md` 重寫，80 行以內：只放「現在的進度狀態」與「需要使用者回答、還沒有答案的事」（含還沒有回饋的實機確認，歸成一小段清單，連到 TODO 的細節）。程式在 clone `C:/Git/_wt_r3d_seams`（feat/r3d-seams），文件在主資料夾（feat/r3d-bridge），兩邊都沒合併、沒 push。會變的數字寫查法不寫死。第 1 節「12-02 換班」的現況以 `.agent/handoffs/session-017.md` 為準（單位合批已提交並過單元測試；法陣漏塊畫面上沒有重現，不可寫成修好）。仍有效的使用者指示（合併、push、部署分開問；新渲染器全部做完再一次上；換成預設畫面與清舊程式等手機過了再做；Codex 同時一個任務）要保留。
3. `docs/TODO.md`（新）：做法已決定、排隊中的事。每條：做什麼、做法連結、開始條件。舊待辦逐條查有沒有做完或擱置（git log、程式、WORKLOG、`C:/Git/_wt_r3d_seams` 的 git log），不照抄；已擱置的寫進「等證據才動」一小節（一行一條，附原因）；做完的刪。實機確認的細節也放這裡一節。
4. `docs/WORKLOG.md` 的原文搬到 `docs/archive/WORKLOG.md`，原處留一個不超過 10 行的指路檔（說明搬去哪、新紀錄寫在 commit 訊息與 ADR）。程式註解裡的「WORKLOG §2 XX」仍可從指路檔找到。若 `tests/DocDrift.test.ts`、`tests/ToolsReferenced.test.ts` 等因搬檔變紅，**不改測試**：WORKLOG 留在原位、在檔頭加一行「封存：不再往下加」，並寫進報告。
5. `docs/DECISIONS.md`：把 HANDOFF／WORKLOG 裡仍有效、卻沒寫進來的小決定補進去（短）；失效的刪（刪的列在報告）。有效的架構決策如果還沒有 ADR，**不要新開 ADR**（另一個 clone 已用到 0043），只在報告列候選。
6. `AGENTS.md`：確認有「幫手不刪工作資料夾；報告與產出寫到派工單指定的 repo 路徑」，沒有就補一行；不可寫成「收進某條線的分支就可拆」（要內容回到 main 才拆）。有提到 HANDOFF／WORKLOG 用途的地方同步成新分工。
7. `.claude/skills/review-round/SKILL.md`、`agent-prompt/SKILL.md`、`art-round/SKILL.md`、`rebaseline-fidelity/SKILL.md`：提到 HANDOFF／WORKLOG 的地方改成新分工。`art-round` 開頭加一個「定標」關卡：美術輪開工前先照全域 `art-benchmark`（`C:/Users/xino_/.claude/skills/art-benchmark/SKILL.md`，先讀）寫定標一節與評分錨點，交圖時對照板給沒看過前幾輪的兩位評審、取低分；在其他文件（如 `docs/METHODOLOGY.md`）補一行指到它。改完跑 `node tools/agent/sync-codex-contracts.mjs`。
8. 其他文件裡指到 HANDOFF 舊章節（例「HANDOFF §2 O」）而會失效的連結，只在仍有效的文件裡修；archive 與 ADR 原文不改。

## 不可以
- 不改 `CLAUDE.md`（要改先問使用者，把建議的改法寫進報告）、不改 `tests/`、`tools/`（同步腳本產生的 `.agents/`、`.codex/` 例外）、任何程式碼、`docs/adr/` 既有檔案。
- 不 commit、不 push、不切分支；不動 `C:/Git/_wt_r3d_seams`（只讀）；不刪任何資料夾；只結束自己啟動的行程（記 PID）。
- 不要提問，做不了就寫進報告並繼續。不為了過檢查改驗收。
- 既有檔案保持原行尾，新檔 LF，UTF-8 無 BOM。

## 驗收
`npx vitest run tests/DocDrift.test.ts tests/AdrIndex.test.ts tests/HarnessContract.test.ts tests/ToolsReferenced.test.ts` 全綠；HANDOFF ≤ 80 行；archive 的 HANDOFF 與改前的 git 物件逐位元組相同（附指令與輸出）。

## 報告
寫到 `.agent/tasks/docs-split-report.md`，80 行內：改了哪些檔、每條舊待辦的去處（一行一條：待辦→TODO／已完成／擱置／問使用者，附判斷依據的指令或 commit）、ADR 候選、CLAUDE.md 建議改法、「阻礙」一節（缺檔、指令不能跑、驗收跑不了都要寫，不要略過）。
