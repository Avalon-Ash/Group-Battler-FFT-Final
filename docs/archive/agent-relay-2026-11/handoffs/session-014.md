# session-014：A 線 gpu-vfx-mask-r2（2026-11-29，收工）

分支 `feat/gpu-vfx-mask`（主資料夾），未合併未推。完整紀錄 WORKLOG §2 EE；開案書 `docs/plans/gpu-vfx-mask.md` §7；ADR 0034。

## commit
- `26432658` 半成品（指揮提交）→ `da005094` merge main 34db843b
- `ec57a371` S0 地基（外觀不變）
- `863d3db8` S2 特效遮罩進串流（刪 Canvas 2D 特效遮罩）、`b20daead` 暫存池最適配＋測試
- 之後是文件與 lit-cost（`maskBad`、`mask_compare` 最大單點）的 commit

## 結果
- `full − direct`：main 3.19～3.48（四次）→ S2 2.22／2.27（平均 −1.13；相鄰 s2d／mainD 只 −0.92）。
- 奧義視窗 5：`rr_u3` −1.34；`mb_u2` −0.86／−0.98（未達開案書 1 ms）。
- 打光保真仍過（battle_frozen 0.007），沒重錄；Canvas 2D 保真同 main；50 招奧義記錄計數全 0；`mask_compare` 內部差幾乎 0，最大單點 180 是光束分段接縫的一個裂縫像素。
- 閘門：lint、test、build、knip、runtime-smoke、perf:guard、e2e:play 過；e2e:ui 沒跑。

## 要指揮判斷
- 嚴格照 §5.4（奧義 mb_u2 1 ms）就只收 S0：退 S2 照 WORKLOG §2 EE「回退」，文件要另補。

## 沒做
S1、S3、S0b；iPhone 實機（HANDOFF §3 加了一條）。
