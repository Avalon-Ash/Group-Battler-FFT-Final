# 派工單：載入流程 L2——必備清單、世界閘門、著色器暖機、量測頁不重複載入（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 背景
先讀 `docs/adr/0041-r3d-loading-scheduler-and-ledger.md`（第 7 條是這一包）與 `AGENTS.md`。L1（你上一包，`4c4b4366`）已經有排程器、帳本、零件先淘汰再烘。這一包讓「必備的東西載完、著色器編完」才開打。

主席已寫好殼與紅色驗收（`9ed1207f`）：
- `engine/render3d/loading/WorldGate.ts`：`settleWithTimeout`（殼）、`WorldGateReport`（探針格式，每個欄位的意思寫在註解）。
- `engine/render3d/Render3DGate.ts`：`whenWorldReady()`（殼，現在立刻回 null）。
- `engine/render3d/Render3D.ts`：探針 `load()`（殼，永遠 null）。
- `data/units/appearance/unitModels.ts`：`unitModelManifest()`（必備清單：型錄全部的模型檔，已實作）。
- `constants/render3d.ts`：`R3D_LOAD.GATE_TIMEOUT_MS`。
- 驗收：`tests/WorldGate.test.ts`（4 項紅）、`tools/ui-e2e/r3d-load-check.mjs`（`npm run r3d:load-check`，A～D 四種情況全紅；**先讀它**，它就是規格）。

## 成品
1. `settleWithTimeout`：照測試。
2. `Render3D` 加一個預載方法（名字自訂），由 `whenWorldReady` 呼叫：
   - 必備清單＝`unitModelManifest()`。`UnitModelStore` 加一個「把這些檔排進排程器、回每個檔的 Promise」的方法（失敗的 reject），經 `settleWithTimeout(…, R3D_LOAD.GATE_TIMEOUT_MS)` 等。
   - **著色器暖機**：開門前把戰鬥中會用到的 program 全部編好。做法建議：用每個已載好的模型原型各建一個暫時的實例（不透明與透明兩種材質狀態都要：出生淡入、屍體淡出會切 `transparent`）、拖曳光的網格可見、畫家橋各種混合與段的材質、地塊、陰影、標記，放進場景後 `renderer.compileAsync(scene, camera)`（three r187 有），編完再拿掉暫時的東西。**`UnitTrail` 的 `primed`（第一次同步保持可見好讓著色器在第一幀編）拿掉**，改由這一步涵蓋。
   - 開門時記下 `WorldGateReport` 的各欄（`programsAtOpen`＝`renderer.info.programs.length`；帳本的 `peak`／`resident`；戰鬥時間；開門之後單位模型圖集再上傳的次數另外計）。`load()` 回目前的報告（還在等時 `state: 'loading'`）。
   - 開門時戰鬥時間要讀得到：`whenWorldReady` 可以改成收 `engine`（型別用 `import type`），殼的簽名你可以改。
3. `whenWorldReady`：沒要求新渲染器或建立失敗時立刻回 null；否則等 `Render3D` 建好、預載完成，回報告。同一頁多次呼叫回同一個 Promise。
4. **開機流程**（`hooks/useGameApp.ts` 的開機 effect）：先 `await whenWorldReady(...)` 再開展示局或抓回放；開展示局時設 `window.__BOOT_SHOWCASE__ = true`（量測工具讀；型別宣告放在已有的 window 擴充處或檔內）。**網址帶有效的 `bench` 劇本時不開展示局**（判斷用 `engine/bench/` 現成的 `parseBenchQuery`，不要另寫一份）。
5. **量測頁**（`engine/bench/AutoBench.ts`）：`startReplay` 前先 `await whenWorldReady(...)`。
6. 舊管線（沒帶 `?r3d=1`）的行為、畫面、時序都不得改變。
7. 各檔的方框檔頭照新行為更新。

## 驗收（全部要過）
- `npx vitest run tests`：全部綠。
- `npm run lint`、`npm run build`（兩個預算都過，貼出 bundle-budget 那兩行；`useGameApp`、`AutoBench` 在進入點，`Render3DGate` 也是，改動要精簡）。
- `npm run r3d:load-check`：PASS（四種情況）。
- `node tools/ui-e2e/runtime-smoke.mjs`：PASS（舊管線）。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS。
- `npm run r3d:capture-check`、`npm run r3d:shots`：PASS。
- `npm run perf:guard`：PASS，兩組保真 12 個數字照抄。
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`：不新增 FAIL；回報畫布記帳、貼圖記帳、首次上傳率。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/` 底下任何既有檔（含主席這一包加的 `tests/WorldGate.test.ts`、`tools/ui-e2e/r3d-load-check.mjs`）才過得了。
- A 情況開打後仍有新編譯的 program，而你查得出是哪一個但沒辦法在載入階段編到（寫出是哪個材質、為什麼）。
- 進入點預算過不了。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock 被驗證的對象、不准空的 `catch`、斷言不准用 `?? 0` 這類讓缺欄位也通過的寫法。
- 只結束你自己啟動的行程（記 PID）。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm test`
- `npm run build`
- `npx vitest run tests`
- `npm run r3d:load-check`
- `node tools/ui-e2e/runtime-smoke.mjs`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run r3d:capture-check`
- `npm run r3d:shots`
- `npm run perf:guard`
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`

## 回報
改了哪些檔（檔案:行）；暖機涵蓋了哪些材質（列名稱）；每個驗收最後一次的輸出尾段（r3d:load-check 的 A～D 行全貼）；perf:guard 12 個數字；ios:sim 三個數字；build 的 entry 大小；沒做到的與原因。
