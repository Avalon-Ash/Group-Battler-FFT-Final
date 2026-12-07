# 交接 session-002（2026-11-25，主代理 Opus）

## 目標
PLAY 操控對齊 MOBA／RTS（ADR 0026）。規則與拆包已定：`docs/plans/control-feel.md` §6（使用者決定）、§7（K1～K4）。

## 已完成項目與 Commit Hash（都在 main，本機，**都還沒 push**）
- `d37914ad` 主角輪廓 50%、腳下地塊光（WORKLOG §2 DG）— **已 push**
- `b5529809` 研究備忘 `docs/plans/control-feel.md`
- `698ec08e` ADR 0026＋拆包 §7
- `bceb2eb1`／`fb0734fe`／`3a59fc62` K1：玩家指令取消前搖、立即換路、冷卻／魔力不足拒收（普攻冷卻不算）、自身技直接放、`CAST_CANCEL` 事件（WORKLOG §2 DH）
- `fbcfe6a3` K1 收尾文件
- `ef3dabbc` AGENTS.md 同步憲法「不做耦合」（含測試假資料）

## 精確中斷點
K1 已合併。K2、K3 還沒開工。push main 要另外問使用者（上面 5 個本機 commit）。

## 下一步（照 `agent-prompt` skill）
1. **K2 奧義詠唱逐步扣魔**（全部單位，ADR 0026）：主代理先寫紅色驗收（tag `ULT`：開始仍需 mp ≥ cost；每 tick 扣 cost×dt÷詠唱時間、完成時剛好扣完、完成照舊加 gain；取消或被打斷已扣不退；燃魔扣到 0 為止仍完成）。前搖狀態機在 `engine/systems/combat/SkillStateMachine.ts`（`beginWindup`、`advanceWindup`、`commitSkill`、K1 加的 `cancelWindup`），`CastingEngine.updateCasting` 呼叫 `advanceWindup`。會改 AI 模擬：`balance:fingerprint` 基準要重錄（主代理取證、commit 寫明原因），`balance:sim` 兩種子各跑一次記勝率。派 agy Neon high。
2. **K3 桌機輸入**（可和 K2 並行，不同檔）：`hooks/useGameInput.ts`（目前 `handlePointerUp` 才送指令、`DRAG_DRIFT_MOUSE_PX` 8 超過就變 PAN）。PLAY 模式左鍵按下就送、右／中鍵拖鏡頭；`PLAY_TEXT.AIM_HINT_KEYS` 現在寫「右鍵取消」要一起改（右鍵改拖鏡頭後，取消瞄準只留 Esc 與取消鈕，或右鍵「點一下」取消、拖曳才是鏡頭，派工單要定）。Quick Cast 設定（預設關）。e2e 加滑鼠情境。
3. **K4 觸控**（等 K3）：單指放開下令（滑動不變拖鏡頭）、兩指拖曳／捏合鏡頭、第二指落下取消；技能鈕拖到目標放開施放。
4. **進入點只剩 0.3 kB**（257.2／257.5）：K3／K4 前先找首屏（展示模式）用不到的元件延後載入（DF 的做法）。

## 已驗證的死路清單
- 瀏覽器探針（`tools/ui-e2e/out/input-latency3.mjs`）換約 20～30 場後頁面 Target crashed，main 同樣會；樣本量要小，或改用模擬層（vitest＋`tests/contracts/simState`）量 tick。
- `npm test | grep` 接 `&&` 會吞掉失敗（本輪踩過一次）；測試和 commit 要分開確認。
- `AgentRunner` 時序測試高負載下偶發，單獨重跑會過。
- 舊的 K1 工作樹 `C:\Git\_wt_k1_orders`（真的 node_modules 複本）可以重用：在裡面 `git fetch` main 開新分支，或刪掉。

## 額度（11-25 08:46）
Claude 週 85%（Fable 100%，11/29 21:00 重設）；Gemini 池約 79%；Codex 這週不給本專案。Opus 主席省著用，實作派 agy Neon。

## 給下一棒的唯一啟動指令
```
讀 .agent/handoffs/session-002.md，照「下一步」第 1、2 項開 K2 與 K3（agent-prompt skill，先寫紅色驗收再派 agy Neon），審查後問使用者是否合併。
```
