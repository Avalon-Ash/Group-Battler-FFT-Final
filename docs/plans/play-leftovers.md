# PLAY 剩下的小問題（B 線，分支 `fix/play-leftovers`）

> 日期：2026-11-29。從 main `6744aac6` 開出，一項一個 commit，不碰 `engine/renderers/**`、`engine/graphics/**`、`tools/ui-e2e/baseline/**`。

## 1. 後撤類 SELF 機動技，身邊沒敵人時指令掛著約 4.7 秒

- **結論：已經在 11-25 的 K1（`3a59fc62`）修掉，HANDOFF §3 那條是 K1 之前（11-24）的觀察，現在重現不了。這一項只補回歸測試。**
- **為什麼會掛（K1 之前）**：後撤類機動技（`rb_m1`、`mb_m1`、`sb_m2`、`rr_m1`、`mr_m1`、`sr_m2` 六招）的資料都帶 `activation: { enemyWithin: 2 }`（AI 用：被貼身才後撤）。K1 之前玩家的 `ORDER_CAST` 對這類招走 `FindOptimalTarget`，它在 `TargetingSystem` 讀 `activation.enemyWithin`，2 格內沒有敵人就回 false，指令回 `standBy` 一直等到敵人靠近。
- **現在為什麼不掛**：`OrderCast` 的 SELF 分支（ADR 0026「自身技玩家下令直接放」）不問值不值得放；`castIfAble` 用的 `SkillReady` 走 `activationBlock`，它只看冷卻、魔力、控制、前搖，不看 `enemyWithin`（那是 BT 的 `ActivationMet`，只有 AI 的模式圖用）。
- **證據（指令與結果）**：同一份探針（把所有敵人移到 `max(range, enemyWithin) + 2` 格外、清掉主角的戰鬥目標、下 `ORDER_CAST`，記起手的 tick）跑兩個版本：
  - K1 前一個 commit（`3a59fc62^`，暫時工作樹，已移除）：六招起手 tick 為 107、164、164、107、164、164（敵人最近的距離 3～4，表示等到敵人走近才放）。
  - 現行 main：六招全部是 0（命令套用的那一個 tick 就起手），敵人最近距離 5～6。
- **測試**：`npx vitest run tests/PlayerOrders.test.ts`，新增「身邊沒有敵人（全在 activation.enemyWithin 之外）：每一招後撤技按一下都立刻起手」一則：技能清單、安全距離都從技能表算（射程 > 0、`castMotion === 'BACK'`），門檻 `RETREAT_ORDER_START_TICKS`（2）。
  - 修前紅：把這份測試放到 `3a59fc62^` 的暫時工作樹跑，`AssertionError: rb_m1 起手的 tick: expected 107 to be less than or equal to 2`。
  - 現行綠：`Tests 16 passed (16)`。
- **沒驗的**：真實戰鬥（不是把敵人搬走的測試局面）裡，主角被控制或剛放完別的招時按後撤鈕，起手要等 `RECOVERY`／`BUSY` 結束，這是既有且合理的行為，沒量；`hasLanding` 為 false（被擠在牆角、後面沒有落點）時指令會怎麼走，沒驗。
