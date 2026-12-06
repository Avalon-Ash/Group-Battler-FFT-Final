# 執行指令：地圖配方生成器（G 包：TERRACE 階地＋路）

> 派工：主代理用 agy 派（agent-prompt skill）。模型 `gemini-4-neon-medium`。
> 背景：地圖高度現在是單一頻率的 sin+cos 加碗，每局都是同一種階梯環；障礙物長在一張固定的遮罩上。使用者 2026-12-06 決定：高低差與路用「算」的配置出來。設計定案在 `docs/plans/render-arch/scene-design.md` §5.2。本包只做生成器的第一個配方 TERRACE（階地）與把路存進地圖資料；不碰任何渲染檔。

---

## 指令本文

你是本專案的執行代理，工作資料夾是 `C:\Git\_wt_scene_gen`（分支 `feat/scene-gen`，主代理已建好）。只准改這個資料夾內的檔案。

### 0. 開工前（INV）
- 先讀：`AGENTS.md`（全部）、`docs/plans/render-arch/scene-design.md` 的 §5.2、`engine/systems/map/MapGenerator.ts`、`engine/systems/map.ts`、`engine/core/MatchSnapshot.ts`、`types/Match.ts`、`types/MapPlan.ts`、`engine/systems/map/recipes/planMap.ts`、`tests/MapRecipes.test.ts`、`engine/math/ClimbRule.ts`、`engine/math/rng.ts`、`constants/geometry.ts`。
- 讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。不要讀 `node_modules`。
- 只確認 `git rev-parse HEAD` 與 `git status`（必須乾淨），不建分支、不切分支。
- 基準已知是紅的，不用先跑整套：主代理剛加了 `tests/MapRecipes.test.ts`（13 項全紅，`planMap` 還沒實作）與用到還不存在的 `engine.map.roads`、`snapshot.roads`，所以 `npm run lint` 的型別檢查也會紅。你的工作就是讓它們變綠。
- **只能跑這些指令**：`git status`、`git diff`、`git diff --stat`、`git rev-parse HEAD`、`npx vitest run tests/MapRecipes.test.ts`、`npm run lint`、`npm test`、`npm run build`、`npm run knip`、`npm run balance:fingerprint`、`node tools/balance/ai-idle-sim.mjs --scenario=TEAMS --battles=20 --seed=21`、`node tools/balance/ai-idle-sim.mjs --scenario=ROYALE --battles=20 --seed=21`、`node tools/ui-e2e/runtime-smoke.mjs`。每個指令單獨一次呼叫，字串照抄，不加 `cd`、不用 `&&` 或 `;` 串接。清單外的指令會被拒，而且會讓整個執行結束：需要別的指令就寫進報告，不要嘗試。
- 亂數只用 `engine/math/rng.ts`，不自己寫 PRNG 或雜湊。
- 中途不要詢問；遇到停下條件就寫報告後結束。
- **受保護檔案（不得修改）**：`tests/MapRecipes.test.ts`、`types/MapPlan.ts` 的既有欄位（可以加欄位，不能改或刪既有的）、`CLAUDE.md`、`AGENTS.md`、`docs/**`（只能新增 `docs/SCENE_GEN_REPORT.md`）、`.claude/**`、`.codex/**`、`.agents/**`、`tools/hooks/**`、`tools/agent/gemini-allow.json`、`tools/ui-e2e/baseline/**`、所有 `tests/*.baseline.json`、其他既有測試。`engine/render3d/**`、`engine/renderers/**`、`components/**` 一律不動。
- 不要 commit、不准 push、不准動 `main`、不准合併。

### 1. 已查證的事實（DOM，目前）
- `MapGenerator.rebuild`（`engine/systems/map/MapGenerator.ts:28-104`）：半徑 `floor(max(w,h)/2)+1` 的大六角島；先抽 `noisePhaseA`、`noisePhaseB` 兩個亂數，算碗狀高度、做一趟平滑，`system.setHeight(key, tier * BLOCK_HEIGHT)`，再呼叫 `generateDecorations`（第 106-137 行）依固定雜訊遮罩與 `random() < density` 放障礙物，類型是 `engine.currentScene.obstacleStyle || 'WALL'`。障礙物不放在有單位的格（`engine.getAgentAt`）。
- `MapSystem`（`engine/systems/map.ts`）目前的地圖資料：`mapKeys`、`heightMap`、`obstacles`、`obstaclesHash`。`resetData`（第 80 行附近）清空、`removeTile`（第 91 行附近）在格崩塌時刪掉該格的資料。
- 開戰快照 `MatchSnapshot`（`types/Match.ts:37`）存 `tiles`、`obstacles`；`captureMatch`、`restoreMatch` 在 `engine/core/MatchSnapshot.ts:46、83`。版本欄 `v: 1`。
- 爬升規則：`canStepUp`（`engine/math/ClimbRule.ts`）。地面單位一步最多爬 `max(1, jump)` 層，往下不限。
- 兩隊出生左右對分：`|q| > GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q`（`engine/systems/match/Deployment.ts`）。最外圈不出生，之後由外往內崩塌。
- 畫面：`HexUtils.toPx(q, r, mapConfig).y` 越小越靠畫面後方（上方）；越大越靠前景。前景要低，才不會擋住戰場。
- `MAP_GENERATION`（`constants/geometry.ts:61`）是現行生成參數的正本；`MAX_TERRAIN_TIER = 6`、`BLOCK_HEIGHT = 24`。

### 2. 目標與規則（DOM）
- **`planMap`**（`engine/systems/map/recipes/planMap.ts`，純函式，型別在 `types/MapPlan.ts`）：
  - `BOWL`：把現行 `rebuild` 的高度公式與 `generateDecorations` 的擺放原樣搬進來（抽號順序不變），`roads` 是空集合、`anchors` 是空陣列。目的：非沙漠的地形和現在完全一樣。「不放在有單位的格」留在 `MapGenerator` 那一側處理（`planMap` 不知道單位）。
  - `TERRACE`（階地）照這個順序：
    1. 錨點：左翼、右翼（低地，`q` 一負一正，離中心約半徑的一半以上）、後緣高處（畫面後方、高地上）、中心 `(0,0)`。全部不在最外圈。位置要有隨機變化。
    2. 崖線：一條大致左右橫向、略斜、略有起伏的線，位在中心的後方（中心留在低地），把島分成後方高地與前方低地。高地比低地高 2～3 層；高地內部可以再有一階。崖是直壁，不做全圖平滑。
    3. 路：低地一條橫路接左翼、中心、右翼；兩處坡道（左右各一）穿過崖線接到後方高地，至少一處通到後緣錨點。路寬 1～2 格。路上相鄰兩格落差 ≤ 1 層：穿過崖線的地方把路格做成一階一階的坡道。
    4. 共同規則：中心半徑 `FLAT_CENTER_RADIUS` 內同高；前景（畫面下方）壓低；後方平均比前方高。左右兩翼可出生格的平均層數差不超過一層（崖線大致橫向就會成立）。
    5. 全圖連通：地面單位裡 `jump` 最小的那個，從路走得到每個非障礙物的格，也走得回路。走不到的地方加一階臺階或調整高度，不要用全圖平滑把崖抹掉。
    6. 障礙物依結構擺：崖頂 2～4 格的線段、坡道口路兩側、離路 ≥ 2 格的角落 3～5 格的團、少量孤立的。不上路、不進 `CLEAR_CENTER_RADIUS`。每放一組驗一次第 5 點，會切斷就不放。總數是島的 5%～14%，至少一半緊鄰另一個障礙物。
  - 新增的生成參數（落差層數、路寬、各種結構的數量範圍…）都要有名字，放在 `constants/` 裡一張新表（例如 `constants/mapRecipes.ts`，由 `constants.ts` 轉發），寫明單位；不留魔術數字。
- **配方權重表**（同一個新常數檔）：以地形 `textureType` 為鍵、配方為值的權重。沙漠 `TERRACE` 1、`BOWL` 0；其餘四個地形 `BOWL` 1、`TERRACE` 0。這張表是切換配方的唯一開關。只有一個配方權重大於 0 時不要為了抽配方多抽一次亂數（讓 `BOWL` 的地形和現在逐格相同）。
- **`MapGenerator.rebuild`**：依權重表抽配方、呼叫 `planMap`（`rand` 傳模擬序列的 `random`）、把結果寫進 `MapSystem`。
- **`MapSystem` 的路**：新增 `roads: Set<string>`（鍵同 `mapKeys`）。唯一寫入者是 `MapSystem` 自己的方法（給生成器與快照還原呼叫的 setter、`resetData` 清空、`removeTile` 刪除該格）。模擬與 AI 不讀它。
- **快照**：`MatchSnapshot` 加選填欄位 `roads?: { q: number; r: number }[]`（依 q、r 由小到大排序，和 `tiles` 同一種排序）；`captureMatch` 寫出、`restoreMatch` 讀回，沒有這一欄就還原成沒有路。`v` 不變。
- 驗收目標：`npx vitest run tests/MapRecipes.test.ts` 13 項全綠；`npm run lint`、`npm test`、`npm run build`、`npm run knip` 全綠。

### 3. 任務（依序）
| 任務 | 內容 | 驗證 |
| :-- | :-- | :-- |
| G1 | `MapSystem.roads`、快照選填欄位、權重表、`planMap` 的 `BOWL`（搬移現行公式）、`MapGenerator.rebuild` 改呼叫 `planMap` | `npx vitest run tests/MapRecipes.test.ts` 的「BOWL 沒有路」綠；`npm test` 其餘既有測試不退（靜態） |
| G2 | `planMap` 的 `TERRACE` 與沙漠權重 | `tests/MapRecipes.test.ts` 13 項全綠；`npm run lint`、`npm test`、`npm run build`、`npm run knip`（靜態） |
| G3 | 實跑：`node tools/ui-e2e/runtime-smoke.mjs`；`node tools/balance/ai-idle-sim.mjs --scenario=TEAMS --battles=20 --seed=21` 與 `--scenario=ROYALE`；`npm run balance:fingerprint` | 把每個指令的退出碼與輸出的關鍵數字抄進報告（實跑）。`balance:fingerprint` 若因沙漠地形改變而和基準不同：不要重錄基準，把差異抄進報告，標「需要主代理判斷」 |
| REPORT | `docs/SCENE_GEN_REPORT.md`：每個任務改了哪些檔（附檔案:行號）、每個檢查的指令＋退出碼、新增常數的清單、沒做到的事、回退指南（把沙漠權重改回 `BOWL`）。只寫數字與指令輸出，不寫效果形容詞；每個驗收項目標驗證級別（實跑／靜態／備妥未跑／未驗證）；碰到的阻礙（缺檔、指令被拒、跑不了）單獨一節 | — |

### 4. 守則與停下條件（INV）
- `tests/MapRecipes.test.ts` 的同一項修兩次還紅：停下，把失敗訊息與你認為的原因寫進報告。不准改測試、不准放寬門檻、不准為了過測試讓 `planMap` 偵測自己正在被測。
- 如果你認為某條不變量本身互相矛盾（例如某個半徑與佈局下不可能同時成立），停下回報，附一個具體種子當證據。
- `BOWL` 搬移後既有測試有任何一項變紅：先查是不是抽號順序變了；修不好就停下回報。
- 不新增依賴、不用 `as any`、tick 與渲染迴圈不放 `console.log`、不加安全網（例如連通不過就整張退回 `BOWL`）。
- **只結束自己啟動的行程**（記下 PID），不用名稱或萬用條件結束行程。
- **不新增耦合**：一個概念只定義在一處。配方的參數在常數表、連通判定用 `ClimbRule` 的函式、格鍵用 `HexUtils.key`，不另抄一份。
- **驗證不准動**：現有測試、驗收腳本、斷言強度一律不改；被驗證的對象不准 mock、stub；不准用空的 `catch` 吞錯誤。
- 報告的每個完成項附檔案:行號；做不到的寫「未完成」，不寫「CLOSED」。
