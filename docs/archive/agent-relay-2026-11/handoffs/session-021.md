# 交接 session-021（2026-12-03，主席 Opus 5.5；取代 session-020）

## 目標
同 `session-020.md`「目標」與「派工方式」：一路做完，最後一次問使用者部署與 `CLAUDE.md`。合併、push、部署、改 `CLAUDE.md` 都要先問。法陣漏塊沒有重現過，不要寫成修好。畫面的實作包派 Codex（同時最多一個，派前重查額度），主席審。回覆繁體中文、簡潔。
- 額度（12-03 01:11）：Claude 週剩 16%、Codex 週剩 96%（派輪廓之前）、Gemini 週剩 25%。

## 已完成（`C:/Git/_wt_r3d_seams`，`feat/r3d-seams`；沒合併、沒 push、沒部署）
- `c8be52c3` 奧義爆光。lint、2044 測試、capture-check、perf:guard 過，12 個保真數字不變。看過平地、高低差（前面 2～5 階的牆，看不到切口）、實戰。
  - 沒查清楚：早先一張熔岩場實戰圖，紅光左邊有一條直邊。沒做相減，不知道是不是爆光，當時的場面沒能重現。
- `954c613a` 主角輪廓（Codex 寫，主席審並小修兩處）。2053 測試、lint、build、smoke3d、load、xray、perf:guard 過，12 個保真數字不變。看過近拍、被高地擋住、半解析度、移動與施放。沒看：手機、被樹或石頭擋住、倒下那一刻。
- 派工單 `.agent/tasks/hero-outline.md`。Codex 已結束，現在沒有任何任務在跑。

## 精確中斷點
1. **`boot-check` 是紅的，要修（和輪廓無關）**：`tools/ui-e2e/r3d-boot-check.mjs` 第 33 行 `MODEL_FILES = 10` 寫死。女性模型（`c53600d2`）上線後有 20 個檔，斷網重試 30、33、36 次（都是 3 的倍數，每檔最多 3 次），上限 30 就時紅時綠。改法：檔數從模型型錄（`unitModelManifest()`）取，不要直接調大數字；第 238 行同一個常數也在用，要一起看。變羊會再多一個檔。改前的版本沒有另跑對照，判斷依據是次數與程式碼。
2. **下一包：變羊**，見 session-020 中斷點 3 和 session-018 第 7 點。再加：主角變羊時實例會重建，輪廓跟著重建（`UnitLayer` 用 `outlineKindOf` 決定，應該自動跟上，要看圖）。寫派工單派 Codex，主席先寫紅色驗收；輪廓的派工單可當範本。
3. 五項做完跑整套閘門：背景 `bash tools/ui-e2e/out/gates.sh`，約 25 分鐘，期間不改原始碼。
4. 沙漠影子與可讀性。先讀 `.claude/skills/art-round/SKILL.md` 的定標與全域 `art-benchmark`（12-03 更新過），盲評兩位。
   - 參考（只讀，數字是別人專案的起點，不是規格）：`C:/Git/_art_study/skills/scene-lighting/SKILL.md`、同資料夾的 `cinderwatch.md`（索引 `C:/Git/_art_study/TOOLBOX.md`）。
   - 兩個觀察：輪廓的金色被 AgX 洗得比舊版淡；披風背面沒有剪影（推測剪影只畫正面、本體畫雙面，沒查程式），被擋住時那裡只剩空心輪廓線。
5. 文件：主資料夾 `docs/HANDOFF.md`、`docs/TODO.md` 還是舊的；TODO「PLAY 與 Inspector 的偶發紅」照 session-020 的結論改；新增的 PLAY K4 偶發紅也要記。
6. 合約總管工作階段 12-03 轉達的新規則（說使用者已同意；一條都還沒改）：
   - 新 skill `~/.claude/skills/ui-review/SKILL.md`：畫布介面只套可讀性、對比、觸控大小、只靠顏色、動態。
   - `review-round`：問題分「這次引入、這次弄壞、本來就有」，只有前兩種影響結論；並讀被刪掉的行。改完跑 `node tools/agent/sync-codex-contracts.mjs`。
   - `art-benchmark`：關卡分底線／反射／收尾三級（反射清單由本專案列，列不出先不用）；3 分與 5 分各寫一句錨點；評審寫最弱一項；主席不替自己的圖打分。
   - `AGENTS.md`：上面各加一行（Codex、Gemini、子代理讀不到全域 skill）。
   - 12-02 通知已做完：`AGENTS.md` 第 108 行、`art-round` 定標、文件分工 `7b8dfb38`。
7. 未追蹤：兩個資料夾的 `.agent/`、`tools/assets/blender/export_sheep_glb.py`（還沒執行過）。背景沒有指令在跑。

## 看圖工具（`tools/ui-e2e/out/insp/`，不進版控）
- `close.mjs <名> hero|sheep|…`；`close_herohill.mjs <名> hero [--buf=0.5]`（主角前面放高牆）；`heromove.mjs`（實戰跟拍主角）；`battle.mjs`（爆光停格相減）。
- 地圖高度 `setHeight` 單位是像素，一階 24。

## 已驗證的死路
- session-017～020 的仍有效。長 heredoc 放測試檔會解析失敗，用 Write 工具。

## 給下一棒的唯一啟動指令
讀本檔與 session-018 第 7 點、session-020 中斷點 3，先修 `boot-check` 的檔數，再寫變羊的派工單派 Codex，之後照中斷點 3～6 做完，最後一次問部署與 `CLAUDE.md`。

## 補充（12-03 合約總管工作階段轉達，說使用者已同意；還沒做）
- agy 檔位改了：派工前讀 `~/.claude/skills/agy-call/SKILL.md`「檔位」「依額度切換」，先跑 `quota.mjs`，再跑同資料夾的 `agy-usage.mjs`。只讀查找給 Hydrogen high；只讀審查給 Codex 6.1 Sol；可寫包預設 Neon medium；開 high 要 medium 不及格一次且有新假設，或派工單標題下一行寫理由；外觀定調不派。
- 對方說 Gemini 週池已用 74.9%（超前時間進度 58.7 個百分點）：不開新的 agy 線，Neon 只接符合開 high 條件的可寫包。本棒的派工計畫只用 Codex，不受影響。
- 沙漠影子那包：`art-benchmark` 另加了停滯規則與目標圖寫法，另有全域 skill `scene-lighting`。
- 派工副本要同步的：`AGENTS.md`、`.claude/skills/agent-prompt/SKILL.md`（改完跑 `sync-codex-contracts.mjs`）。`CLAUDE.md` 的子代理表也有舊檔位，併進最後問使用者的那一題，不先改。
