# 交接 session-022（2026-12-03，主席 Opus 5.5；取代 session-021）

## 目標
同 session-020「目標」與「派工方式」：一路做完，最後一次問使用者部署與 `CLAUDE.md`。合併、push、部署、改 `CLAUDE.md` 都要先問。法陣漏塊沒有重現過，不要寫成修好。Codex 同時最多一個任務，派前重查額度。回覆繁體中文、簡潔。
- 額度（12-03 01:53，派變羊之前）：Claude 週剩 15%、Codex 週剩 94%、Gemini 週剩 25%。

## 已完成（`C:/Git/_wt_r3d_seams`，`feat/r3d-seams`；沒合併、沒 push、沒部署）
- `8cc02330` boot-check 的檔數從 `unitModelManifest()` 取。
- `7c560924` 變羊改成 3D 羊（Codex 寫，主席審）。看過近拍、實戰中主角變羊（輪廓跟著）、變回來、死亡。沒看：手機、羊走路、羊被高地擋住的剪影。
- 最後一筆 commit（`git log -1`）：閘門查出三項紅的修正。羊改雙面材質、capture-check 不比羊、型錄註明匯出腳本。
- 派工單 `.agent/tasks/sheep.md`。Codex 已結束，沒有任務在跑。

## 閘門結果
- 第一次整套：紅的是 vitest、load、capture（都是變羊造成，已修）和兩套介面測試既有的 touchmove。其餘綠。
- `perf:guard` 12 個數字和主角輪廓那次（`insp/ho_guard.log`）逐行相同。它在三項修正之前跑的；修正只動羊的材質、一行註解和 capture-check。
- 修正後重跑全綠：build、vitest、lint、load、capture、boot、smoke3d、shots、xray、iossim。
- 修正後沒重跑：smoke（舊版）、drape、guard、兩套介面測試。
- capture 另跑 6 場，其中一場有 9 筆羊的繪製：漏畫 0、多畫 0。

## 精確中斷點
1. **下一包：沙漠影子與戰鬥中單位可讀性**。照 session-021 中斷點 4：先讀 `.claude/skills/art-round/SKILL.md` 的定標、全域 `art-benchmark`（有停滯規則與目標圖寫法）、`scene-lighting`，盲評兩位。
2. **文件與合約同步**：照 session-021 中斷點 5、6 與「補充」。`CLAUDE.md` 併進最後問使用者的那一題。
3. 全部做完再跑一次整套閘門，最後一次問部署與 `CLAUDE.md`。
4. 未追蹤：兩個資料夾的 `.agent/`。背景沒有指令在跑。

## 工具
- Blender：`C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe`（5.3）。
- 看圖：session-021 的清單，加 `tools/ui-e2e/out/insp/sheepmove.mjs`（實戰：變羊、變回、死亡）。
- 模型的材質要和其他單位一樣是雙面，否則 load-check 紅（開戰後多編一個陰影著色器）。

## 已驗證的死路
- session-017～021 的仍有效。長 heredoc 放測試檔會解析失敗，用 Write 工具。

## 給下一棒的唯一啟動指令
讀本檔與 session-021 中斷點 4～6、「補充」，從沙漠影子與可讀性開始，再做文件與合約同步。
