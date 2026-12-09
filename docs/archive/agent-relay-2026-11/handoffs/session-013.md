# 交接 session-013（A 線 vfx-fix：打光下的技能特效，QUEUE 第 16 包）

## 目標
`.agent/shift/QUEUE.md` 第 16 包，規格 `docs/plans/vfx-relook.md`。一項一個 commit，各自前後板＋兩位 Sonnet 盲評（左右對調，有一位判較差就不留）。分支 `feat/vfx-fix`（主資料夾），WORKLOG 節號 EB（已寫），下一個 EC。不合併、不 push。

## 已完成項目與 Commit Hash
- `9774c952` S5 特效亮部保色相（ADR 0033）
- `51ac6eb3` S3 獅心奧義命中包柔光改皇家藍
- `60ace32b` S4 冰封危害降亮度
- `0a1c1853` sb_a1 換矮光柱（FX_ACTIVE_BLUE_HOLY_MEND）
- `20551ae6` knip 收尾（IMPACT_GLOW_ALPHA 不匯出）
- `4f94ab07` 文件（WORKLOG §2 EB、HANDOFF §2 O 第 8 點）＋之後一個文件修正 commit
- 本機分支（未合併、未推）：`backup/vfx-fix-S1` `63300a8d`、`backup/vfx-fix-S2` `d16b7b2b`、`backup/vfx-fix-rb_u1` `a15c10d8`、`backup/vfx-fix-wb_a1` `087d49d5`

## 精確中斷點
- 停在上下文用量，不是時間。規格 §6 還沒做的逐招：`mb_u2`（冰殼 alpha 0.6，S4 已做）、`rb_a1`（冰晶尖刺 size 16→12、vz 降）、`tb_u1`（光盾 alpha 0.55、柔光改 LION_ARCANE、放射 alpha 0.7）、`rr_u3`（FIRE 危害密度與亮度）、`mb_u1`（奇點改 LION_VOID、碎晶減半；洋紅地磚來源沒查）。S7 沒做。
- 工具都在 `tools/ui-e2e/out/vfx-fix/`（不進版控）：`run.sh <名> <batch>`（HEAVY 帶 PID）、`fxm.py`（規格數字＋chFix）、`cmp.py`（同一招多版本連續格）、`patch.py`、`sceneblind.py`、`apply_*.py`（每項的資料改法，可重放）、`fid2.sh`＋`pixeq.py`（保真逐像素，起點 `fid/start1`）。盲評板 `blind*_r1/r2`，答案鍵在 scratchpad（不在 repo）。

## 已驗證的死路清單
- `--lighting '{"BASE":{...}}'` 改不到群系外觀：`LightingPass.lookFor` 依群系快取。
- S5 整段保色相（亮度回到畫出來的顏色）：數字最好，但評審判紫色地塊、白核較差（filmic 暗部本來會加強彩度）。留下的是「中間調照舊、亮部換保色相」。
- S1 預兆提前對投射物招無效：出手前 0.25 s 出現、抵達前就淡掉。
- S2 flash 改柔光：打光下變成零件光＋35% 核心，小招命中點沒有亮點；縮半徑或設上限都一樣。
- rb_u1：擋住目標的是冰凍狀態的冰塊，降冰稜沒用。
- 射程 0 錨點全面改到施法者：tb_u1、wr_a1 的爆光改蓋施法者，一位判較差。opt-in 版（`anchorOnCaster`）在 `backup/vfx-fix-wb_a1`。
- 盲評一次給 30 組會有 5～6 組圖被換出沒評；每次最多 9 組、看完一組就寫。

## 給下一棒的指令
1. 先讀 WORKLOG §2 EB 與 HANDOFF §2 O 第 8 點。
2. 逐招照規格 §6 做，一招一個 commit；板子在虛空打光＋森林打光＋虛空打光關各一張（wb_a1 就是森林那張一位判太弱才沒留）。
3. wb_a1 要重開：從 `backup/vfx-fix-wb_a1` 接，把旋斬在森林的對比加強（環亮一點、命中格一個小亮點）再送評。
4. S2 要重開：flash 保留小硬核、外圈柔光，或讓 flash 不轉零件光（ADR 0031 的 `PartSpec.partLight` 只收柔邊加法 glow）。
5. 打光基準（`baseline/fidelity-lit/`）白天由指揮照 `rebaseline-fidelity` 重錄（含 12a 與本包）。
