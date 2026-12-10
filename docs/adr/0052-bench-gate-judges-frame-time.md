# 0052 效能閘門以每幀為準，繪製次數只當警示

狀態：採用
日期：2026-12-10

## 背景

`r3d:bench-gate`（`tools/ui-e2e/r3d-bench-gate.mjs`）照新渲染器開案書 `docs/plans/render-arch.md` §5 過關表判：每幀（FPS 中位、p95）、記憶體、上傳，加上繪製次數中位 u20 ≤ 90、u40 ≤ 140。
畫家橋與特效保色相上線後，繪製次數中位已是 u20 217、u40 227（`docs/HANDOFF.md` 已知紅），但使用者實機回報穩 60 FPS（交接「實機紀錄」12-09）。
地板材質美術輪要加草皮外懸、垂根、島底這類新幾何，每加一種就多繪製次數（`docs/plans/floor-material.md` §9 第 5 條）。
使用者 2026-12-10 在卡片上核可：閘門改成以每幀毫秒為主，繪製次數只當警示。

## 決定

1. 修訂 render-arch 開案書 §5 過關表的「draw call ≤ 90／140」：繪製次數中位超過時 `r3d:bench-gate` 印 WARN，不判紅。
2. 判紅看每幀：閘門既有的 FPS 絕對值紅線（MEASUREMENT §3.3，< 30）與新舊比值（內顯上不低於舊管線 `lit=0`）。不另訂毫秒數，兩者已是每幀的判準。
3. 記憶體、穩態上傳、context 遺失、頁面錯誤照舊判紅。

## 放棄的做法

- 放寬繪製次數門檻到現況：數字照現況追，等於沒有門檻。
- 拿掉繪製次數：它仍是 CPU 側成本的早期訊號，保留成警示。
- 把新幾何全部併進地塊同一批再加：可行，但是優化手段，不該是能不能加的前提。

## 後果

- 新幾何的成本由每幀判；手機上的判準仍看實機 `?perf`（`docs/METHODOLOGY.md` §4 第 9 條）。
- 繪製次數長期偏高時，WARN 會出現在每次閘門報告裡，要有人看。

## 證據

- `tools/ui-e2e/r3d-bench-gate.mjs`
- `docs/plans/render-arch.md` §5 過關表
- `docs/plans/render-arch/MEASUREMENT.md` §3.3
- `docs/plans/floor-material.md` §9 第 5 條
- `docs/HANDOFF.md` §1 已知紅
