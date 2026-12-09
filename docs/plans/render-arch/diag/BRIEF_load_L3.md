# 派工單：載入流程 L3——新渲染器不載它用不到的舊 store（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 背景
先讀 `docs/adr/0041-r3d-loading-scheduler-and-ledger.md`（「決定」第 7 條最後一項）與 `AGENTS.md`。L1、L2 已做完（`4c4b4366`、`26f75cbb`）。新渲染器（`?r3d=1`）的單位是 3D 模型，但 `engine/renderers/RenderPipeline.ts` 在模組載入時仍等五個舊 store（`spriteAtlasStore`、`terrainTextureStore`、`obstacleSpriteStore`、`statusArtStore`、`ccBodyStore`），開局也照舊預載單位精靈圖集（`hooks/useGameApp.ts` 的預載圖集事件、`SpriteAtlasStore` 的 `assets/units/` 底下的圖與重新上色的畫布）。手機上這些都佔記憶體。

主席已寫好紅色驗收（`7b6bc3dd`）：`tools/ui-e2e/r3d-load-check.mjs` 的 E 情況——新渲染器下開門後展示局跑 15 秒，對 `/assets/units/` 的請求要 0 次（現在 1 次）；舊管線同條件至少 1 次（現在 13 次）。F 情況（換場峰值）現在就過，不能變紅。**先讀這個檔**。

## 成品
1. **先查清楚**：五個舊 store 與 `PoisonMaterialStore` 各自在新渲染器下有沒有被畫到（畫家橋經舊 painter 畫障礙物、狀態外觀、變羊等，那些要留）。用讀碼加 `npm run r3d:capture-check`（它比對新舊管線的每一筆繪製）判斷。結論寫進回報：每個 store 一行，「留／不載」加理由與檔案:行。
2. 新渲染器下用不到的 store 不抓圖、不建畫布（含單位精靈圖集的 manifest 與預載、重新上色）。判斷「是不是新渲染器」只用 `engine/render3d/Render3DGate` 的 `isRender3DRequested()`，不要另寫一份網址判斷。
3. `window.__ASSETS_READY__` 與 `allAssetsReady` 在新渲染器下仍要正確變成 true（不等被略過的 store）；開局流程等它的地方不能卡住。
4. 舊管線（沒帶 `?r3d=1`）的行為、畫面、時序都不得改變。
5. 各檔的方框檔頭照新行為更新。

## 驗收（全部要過）
- `npm run r3d:load-check`：PASS（A～F 全部）。
- `npx vitest run tests`：全部綠。
- `npm run lint`、`npm run build`（兩個預算都過，貼出 bundle-budget 兩行）。
- `node tools/ui-e2e/runtime-smoke.mjs`、`node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS。
- `npm run r3d:capture-check`、`npm run r3d:shots`：PASS。
- `npm run perf:guard`：PASS，兩組保真數字照抄。
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`：不新增 FAIL；回報畫布記帳（張數與 MB）。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/` 底下任何既有檔才過得了。
- 某個 store 在新渲染器下其實有被畫到、但 E 情況要求不載它（寫出是哪個 painter 用到）。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock 被驗證的對象、不准空的 `catch`。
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
每個 store 留／不載的結論與證據；改了哪些檔（檔案:行）；每個驗收最後一次的輸出尾段（r3d:load-check 的 A～F 行全貼）；perf:guard 數字；ios:sim 畫布記帳；沒做到的與原因。
