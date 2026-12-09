# 派工單：騰出進入點空間，完成 M1 的驗收（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`，目前在分支 `wip/m1-bake-scale`）裡的檔案。不 commit。

## 背景
上一包（`docs/plans/render-arch/diag/BRIEF_memory_m1m3.md`，你做的）的 M1 已在這個分支：lint、test 都過，但 `npm run build` 的進入點預算超出 58 bytes（entry gzip 257,558 > 257,500），所以改後的實機驗收都還沒跑。預算門檻不得放寬。

## 目標
1. **騰出進入點空間**：從進入點（`assets/main-*.js`）搬出首屏（展示模式）用不到的東西，改成延後載入。前例：2026-11-24 把只在手動模式出現的 `MapEditorToolbar` 改成 `React.lazy`（和 PLAY 畫面、工具視窗同一種做法），進入點少了約 0.9 kB。用同樣的方式找下一個候選（例如只在某個模式或某個視窗才出現的元件）。**目標：加上 M1 之後進入點仍至少留 1.0 kB 餘裕（≤ 256.5 kB）**。不准改預算數字、不准改 `tools/check-bundle-budget.mjs`。不准把首屏一開始就要用的東西延後（會讓首屏多一次等待）。
2. **跑完 M1 的驗收**（上一包的派工單「驗收」一節），並和上一包回報裡的改前數字比。

## 驗收（全部要過）
- `npm run lint`、`npm test`（全部）、`npm run build`（兩個預算都過，貼出 bundle-budget 那兩行）。
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`：「畫布記帳」比上一包量的改前值（158.3 MB）少 80 MB 以上，其他項目不新增 FAIL。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS。
- `npm run r3d:capture-check`：PASS。
- `npm run perf:guard`：PASS，兩組保真的 12 個數字和上一包回報的改前值逐字相同。
- 延後載入的那個元件：寫明它在什麼操作下才出現，並確認那個操作還能用（若有現成的 e2e 項目涵蓋它，列出名稱；沒有就寫「沒有涵蓋」）。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 找不到能延後、又不影響首屏的東西。
- 要改 `tests/`、`tools/` 底下任何既有檔才過得了。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔、預算；不准放寬門檻。不准 mock、不准空的 `catch`。
- 只結束你自己啟動的行程（記 PID）。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm test`
- `npm run build`
- `npx vitest run tests`
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run r3d:capture-check`
- `npm run perf:guard`

## 回報
改了哪些檔（檔案:行）、延後的是什麼與為什麼首屏用不到、build 前後的進入點大小、每個驗收最後一次的輸出尾段、ios:sim 畫布記帳前後、perf:guard 12 個數字、沒做到的與原因。
