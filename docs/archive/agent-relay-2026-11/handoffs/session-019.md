# 交接 session-019（2026-12-03，主席 Opus 5.5，接 session-018）

## 目標
同 `session-018.md`。

## 已完成
- 第 1 點 e2e 的紅：
  - Inspector EDIT_AGENT 4 項＋dead agent、r3d 的 G3：**測試的問題**。20 局有 3 局點到旁邊那隻（產品命中判斷也是旁邊那隻）、3 局的「空格」蓋著別人的身體。改後同一支探針 20 局 0、0。
  - PLAY desktop K3 那 7 項：主角先倒下。故意殺掉主角，紅的 7 項完全相同。測試改成操作檢查期間主角不倒下。
  - iphone-landscape 的 SCRIPT ERROR（技能鈕逾時）：推測也是主角倒下，**沒有直接證實**。
  - 測試修正是程式 clone 的最新 commit（`test(e2e)`）。
- perf:guard 12 個保真數字和上一輪（11-30 `_g_guard.log`）逐項相同。

## 給下一棒
依 session-018 第 3～9 點，加上顧問提醒：變羊要在型錄給「檔案自己的 clip 表與縮放方式」，`UnitModelStore.load` 現在只查職業；羊要進 `unitModelManifest()`；輪廓的模板要同時設 funcMask 與 writeMask。
