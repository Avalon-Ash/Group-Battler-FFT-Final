# 執行指令：階地配方改成破碎的台地（G2 包）

> 派工：主代理用 agy 派（agent-prompt skill）。模型 `gemini-4-neon-medium`。
> 背景：TERRACE 配方（`engine/systems/map/recipes/terrace.ts`）現在是一條橫向崖線把島切成「後半整片高地、前半低地」。使用者 2026-12-07 看過：「一半是台地有點太工整，然後隨機到台地上的隊伍基本上穩贏，破碎一點」。遠程在高地有射程加成、近戰跨崖會被扣射程（`engine/ai/TargetingSystem.ts:69`），所以整片高地加上少數坡道會讓站上去的那隊佔便宜。本包只改 TERRACE 的地形形狀，不碰渲染、不加新配方。

---

## 指令本文

你是本專案的執行代理，工作資料夾是 `C:\Git\_wt_scene_gen`（分支 `feat/scene-gen`，主代理已建好）。只准改這個資料夾內的檔案。

### 0. 開工前（INV）
- 先讀：`AGENTS.md`（全部）、`engine/systems/map/recipes/terrace.ts`（全部）、`constants/mapRecipes.ts`、`tests/MapRecipes.test.ts`、`types/MapPlan.ts`、`engine/math/ClimbRule.ts`。
- 讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。不要讀 `node_modules`。
- 只確認 `git rev-parse HEAD` 與 `git status`（必須乾淨），不建分支、不切分支。
- 基準已知是紅的：主代理在 `tests/MapRecipes.test.ts` 加了四項「破碎」的不變量，目前 3 項紅（「不工整」「不卡坡道」「兩翼對等」）。你的工作是讓 17 項全綠。
- **只能跑這些指令**：`git status`、`git diff`、`git diff --stat`、`git rev-parse HEAD`、`npx vitest run tests/MapRecipes.test.ts`、`npx vitest run tests/ObstacleRole.test.ts`、`npm run lint`、`npm test`、`npm run build`、`npm run knip`。每個指令單獨一次呼叫，字串照抄，不加 `cd`、不用 `&&` 或 `;` 串接。清單外的指令會被拒，而且會讓整個執行結束：需要別的指令就寫進報告，不要嘗試。
- 亂數只用傳進來的 `input.rand`，不自己寫 PRNG 或雜湊。
- 中途不要詢問；遇到停下條件就寫報告後結束。
- **受保護檔案（不得修改）**：`tests/**`（全部）、`types/MapPlan.ts` 的既有欄位、`CLAUDE.md`、`AGENTS.md`、`docs/**`（只能新增 `docs/SCENE_GEN2_REPORT.md`）、`.claude/**`、`.codex/**`、`.agents/**`、`tools/hooks/**`、`tools/agent/gemini-allow.json`、`tools/ui-e2e/baseline/**`、`tools/balance/fingerprint.baseline.json`、所有 `tests/*.baseline.json`、`engine/render3d/**`、`engine/renderers/**`、`components/**`、`engine/systems/map/recipes/planMap.ts` 的 `BOWL`。
- 可以改的只有：`engine/systems/map/recipes/terrace.ts`、`constants/mapRecipes.ts`（`TERRACE_RECIPE_PARAM`）。要動別的檔就停下回報。
- 不要 commit、不准 push、不准動 `main`、不准合併。`npm test` 裡 `tests/SimFingerprint` 之類比對沙漠基準的測試若因地形改變而紅：不准重錄，照實寫進報告。

### 1. 已查證的事實（DOM，目前）
- `planTerrace`（`terrace.ts:234` 起）：`cliffYAt(nx)` 是一條略斜、帶一個正弦起伏的線，`isHighland(t) = t.balY < cliffYAt(t.nx)`；高地一律 `highTier`（落差 2～3 層），再往後一段是 `upperTier`。兩處坡道穿過崖線。
- 目前的形狀（半徑 7、FLAT、種子 11／42／77）：層數 ≥ 2 的格有 56、66、64 格（全島 169 格的 33%～39%），而且是一整塊。
- 兩隊出生：可出生格（非障礙物、不在最外圈）照 `q < -TEAMS_SPLIT_GAP_Q`、`q > TEAMS_SPLIT_GAP_Q` 分左右，各自洗牌放人（`engine/systems/match/Deployment.ts:121`）。三隊以上是整張圖洗牌。
- 新的四項不變量（`tests/MapRecipes.test.ts`，「高地」＝層數 ≥ 2）：
  1. 不工整：高地占全島 14%～30%；高地的相連塊 ≥ 2 塊；最大一塊 ≤ 全島 20%。
  2. 不卡坡道：≥ 6 格的高地塊，至少有兩個相隔 ≥ 3 格的上下口（塊內非障礙物的格，旁邊有一個不在塊內、非障礙物、剛好低一層的格）。
  3. 兩翼對等：左、右兩翼可出生格裡高地的占比相差 ≤ 0.15，單翼 ≤ 0.40。
  4. 前景不擋戰場：畫面最前面那一段（格心 Y 超過中心到最前緣的 40%）沒有高地。
- 既有不變量照舊（路相鄰落差 ≤ 1、全圖連通、中心平坦、障礙物占比與成組、同種子同結果…）。其中「後方比前方高」的門檻主代理已從 1 層改成 0.5 層。

### 2. 目標與規則（DOM）
把「一條崖線切兩半」改成「幾塊大小不一的台地」，看起來像被侵蝕過的臺地群，不是一道牆：
- **幾塊台地**：2～4 塊，大小有主從（一塊主台地加一兩塊小的），位置偏後方與兩側，前景與中心留給低地。塊與塊之間是低地的缺口或溝（寬 ≥ 2 格），不是一格的細縫。
- **輪廓不規則**：每塊的邊不走直線。可以用幾個種子點長出來、或在現有崖線上切缺口再加外移的小台地；做法你決定，但門檻要每顆種子都過（150 顆 × 兩種半徑 × 兩種佈局），不能靠運氣。
- **中間階**：台地邊緣有些地方是一層的矮階（層數 1），不是處處直壁；仍要保留「兩層以上的直崖」（既有不變量）。
- **上下口多**：每塊 ≥ 6 格的台地至少兩個分開的上下口。路仍然接左翼、中心、右翼，並至少通到一塊後方台地上的錨點；其餘上下口可以是不在路上的矮階。
- **兩翼對等**：左右各自要有台地，不能全在一邊。
- **不滿足時在配方內重抽**（換種子點、換大小），有次數上限；到上限仍不滿足就丟例外並在報告附那顆種子。**不准**退回舊的一條崖線、不准退回 `BOWL`、不准為了過測試讓 `planTerrace` 偵測自己正在被測。
- 障礙物依結構擺的規則不變（崖頂線段、坡道口、角落成團、少量孤立）；「崖頂」改成各塊台地的邊。
- 新增或改動的生成參數都放 `TERRACE_RECIPE_PARAM`，有名字、寫單位；用不到的舊參數刪掉（`npm run knip`、lint 要過）。
- 驗收：`npx vitest run tests/MapRecipes.test.ts` 17 項全綠；`npx vitest run tests/ObstacleRole.test.ts` 綠；`npm run lint`、`npm run build`、`npm run knip` 綠；`npm test` 除了比對沙漠基準的測試以外全綠。

### 3. 任務（依序）
| 任務 | 內容 | 驗證 |
| :-- | :-- | :-- |
| G2-1 | 台地的形狀（幾塊、輪廓、中間階）與兩翼對等、前景留空 | `tests/MapRecipes.test.ts` 的「不工整」「兩翼對等」「前景不擋戰場」綠（靜態） |
| G2-2 | 路、上下口、全圖連通、障礙物跟著新形狀 | `tests/MapRecipes.test.ts` 17 項全綠；`tests/ObstacleRole.test.ts` 綠（靜態） |
| G2-3 | `npm run lint`、`npm test`、`npm run build`、`npm run knip` | 每個指令的退出碼與失敗的測試名抄進報告（靜態） |
| REPORT | `docs/SCENE_GEN2_REPORT.md`：做法（三五句）、改了哪些檔（附檔案:行號）、每個檢查的指令＋退出碼、新增與刪除的參數清單、重抽次數上限與實測最多用到幾次、沒做到的事、回退指南。只寫數字與指令輸出，不寫效果形容詞；每個驗收項目標驗證級別（實跑／靜態／備妥未跑／未驗證）；碰到的阻礙（缺檔、指令被拒、跑不了）單獨一節 | — |

### 4. 守則與停下條件（INV）
- 同一項不變量修兩次還紅：停下，把失敗訊息與你認為的原因寫進報告。
- 如果你認為某幾條不變量互相矛盾（某個半徑與佈局下不可能同時成立），停下回報，附一顆具體種子當證據。
- 不新增依賴、不用 `as any`、不放 `console.log`、不加安全網。
- **只結束自己啟動的行程**（記下 PID），不用名稱或萬用條件結束行程。
- **不新增耦合**：參數在常數表、連通判定用 `ClimbRule` 的函式、格鍵用 `HexUtils.key`，不另抄一份。
- **驗證不准動**：測試、驗收腳本、斷言強度、基準檔一律不改；不准用空的 `catch` 吞錯誤。
- 報告的每個完成項附檔案:行號；做不到的寫「未完成」，不寫「CLOSED」。
