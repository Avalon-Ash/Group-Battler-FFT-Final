# 沙漠岩柱第七輪交接（給使用者開的 Fable 工作階段）

> 2026-12-13 美術輪第四班主席寫。使用者定：照 Fable 判讀做**一輪**，沒過就收，不開第八版調影子。

## 先讀

1. [desert-pillar-benchmark](desert-pillar-benchmark.md)：六版回顧、方向、§7 AI 目標圖、**§8 Fable 判讀（這一輪的依據）**。
2. `AGENTS.md`、`engine/renderers/RenderSpec.ts` 不必讀（不動座標）；要讀 [ADR 0045](../../adr/0045-obstacle-models-and-rock-cells.md)（岩地格、碎石墩；調乘色屬參數，不推翻它）。

## 開工時機（渲染同時只開一條）

- 熔池 v9 已在 12-13 收掉（`feat/melt-v2` `dcb202e9`），渲染那條空出來了，可以直接改程式。`C:\Git\_wt_lava-top` 是上一班的 clone，仍只讀、不在裡面寫。
- 熔池 v9 收掉前（看 [HANDOFF](../../HANDOFF.md) §2），只做不改渲染程式的準備：重寫 §4 錨點、量 main 基線。改程式等熔池收掉再開始，或先問上一班主席（美術輪第四班工作階段）。

## 目標與做法

**目標**：戰場距離一眼數得出岩柱，每根看得出亮暗兩面；投影降為輔助（有方向、不死黑）。

依序做，前一項夠了就不做下一項：
1. 沙岩造形套用既有的 `R3D_OBSTACLE.CEL`（受光暖亮、背光冷暗，目前只給樹冠），向光面底色提亮一階。
2. 柱腳留白：`R3D_DECOR_SCATTER.DESERT.OBSTACLE`（現 0.8，往障礙物旁加地被）改成減分或 0；岩地格乘色（`ROCK_CELL_STRENGTH` 0.7）調淺。碎石墩（`FOOT_FIT`、`FOOT_SHADE 0.5`）視需要。
3. 光角用第三版 b 的長度，加 v6 的死黑修正，不再往下壓。
4. 前兩項不夠才加大殘柱 `heightPx`（現 70），並檢查擋單位、壓警告格。
- 「更少更集中」屬地圖配方（ADR 0044／0045），要動先寫提案問使用者。

## 程式起點

- 主資料夾 `main` 是現況。b 與 v6 只在 clone：`git -c safe.directory=C:/Git/_wt_lava-top fetch C:/Git/_wt_lava-top feat/desert-v6:refs/remotes/lava/desert-v6`（v6 `ee364fcb` 從 b `1b8c1795` 開，含死黑修正，但也帶進警告格變暗、`r3d:shots` 沙漠平移 6% 紅，要挑著拿）。
- 自己開工作樹（`.claude/worktrees/` 在 repo 內不用登記；開在 `C:\Git` 根目錄要先登記 `C:\Git\_contracts\FOLDERS.md`）。工作樹不跑 npm 安裝（`node_modules` 是 junction）。

## 驗收（錨點出圖前寫好）

- **柱數比**：tick 397 截圖縮到四分之一、轉灰階，沒看過圖的評審數得出的柱數 ÷ 實際柱數 ≥ 0.8；main 先量一次當基線。
- **兩面明暗**：同一根柱取三點，明度 向光面 > 鄰地 > 背光面，相鄰各差 ≥ 15%。
- **可讀不退**：警告格與格線錨點 ≥ 4；警告格不能靠不收陰影過關。
- 不用「影子暗幾 %」當驗收。
- 盲評每張圖單獨評（不同版放同一板會互比、跨板差 1～4 分），每位評審三次取中位。現成工具在 clone 的 `tools/ui-e2e/out/chain/`：`gemini_single.sh`、`single_tally.mjs`、`judge_single_desert.md`（判題要照新錨點改寫）；截圖 `tools/ui-e2e/out/lm/shot.mjs desert 397 r3d`。
- 程式關卡：`npm run lint`、`npm test`、`npm run build`（初始包預算 388.5 kB，餘裕約 0.1 kB）、`npm run perf:guard`、`node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`、`npm run r3d:shots`（不得比 main 多紅）。

## 額度與規則

- Codex 見底到 12/19；Console API 點數約剩 US$4.9（12/17 重設）；Gemini API 便宜，評審用它。
- 一包一個提交，留在分支；合併進 `main`、`git push` 要使用者在同一張卡片分兩題同意。
- 對照板放主資料夾 `tools/ui-e2e/out/art-round/`，給使用者看前自己開過。
