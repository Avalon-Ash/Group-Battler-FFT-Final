# 派工單：新渲染器在手機上的 2D 畫布記憶體 M1＋M3（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 目標
手機條件下新渲染器（`?r3d=1`）的 2D 畫布約 227 MB（`npm run ios:sim` 的「畫布記帳」），其中約 178 MB 是 `engine/renderers/vfxparts/VFXPartStore.ts` 以原尺寸烘焙並一直留著的特效零件圖。畫家橋（`engine/render3d/bridge/BridgeTextures.ts`）上傳時又把它縮到 `sourceScale`（觸控約 0.45）另存成貼圖，所以同一批零件存了兩份。使用者 2026-12-02 決定做：
- **M1**：受限裝置（`isMemoryConstrainedDevice()`）、新渲染器開著時，`VFXPartStore` 直接以縮小後的倍率烘零件圖（零件圖本來就會被縮到這個大小）。
- **M3**：新渲染器開著時不烘液面圖集（`engine/renderers/grid/TerrainLoopAtlas.ts` 的 `bakeLiquid`，約 15 MB）。新渲染器沒有畫液面（`docs/plans/render-arch/ARCHITECTURE.md` §11 第 5 點）。

## 先讀
- `AGENTS.md`（架構不變式：一個概念只定義在一處、改別的系統擁有的狀態要經擁有者開的 API、不寫魔術數字）。
- `VFXPartStore.ts`（檔頭、`createVFXPartStore`、`partBakeScale` 的使用處）、`engine/renderers/vfxparts/PartSpec.ts` 的 `partBakeScale`。
- `BridgeTextures.ts`（`downscale`：依 `sourceScale` 把來源圖縮小再上傳）、`engine/render3d/Render3D.ts` 約 290～300 行（`worldScale`、`sourceScale` 怎麼算）。
- 誰在新渲染器下呼叫 `TerrainLoopAtlas.getLiquid`／`bakeLiquid`（用搜尋找）。

## 硬條件
1. **舊管線（不帶 `r3d`）一個像素都不能變**：`npm run perf:guard` 兩組保真的 12 個數字要和改前一樣（改前先跑一次記下來）。只有在受限裝置而且新渲染器開著時才改烘焙倍率。
2. **不能縮兩次**：零件圖已經用縮小倍率烘了，畫家橋就不能再照 `sourceScale` 縮一次；最後上傳的貼圖大小要和改前大致相同（±1 px），不是更小。讓「這張來源圖已經是什麼倍率」只有一個地方知道，不要在兩處各算一次。
3. 新渲染器怎麼告訴 `VFXPartStore` 要用的倍率：由擁有者（`VFXPartStore`）開一個設定入口，`Render3D` 在算出 `sourceScale` 時呼叫；倍率改變時（例如畫質或解析度改了）快取要失效重烘，不能留著舊倍率的圖。
4. M3：先確認新渲染器下真的沒有地方畫液面（搜尋所有呼叫處）。**如果有任何新渲染器的路徑會用到液面圖集，M3 不做，停下回報是哪裡在用。**

## 驗收（全部要過）
- 你先寫測試（`tests/` 底下新檔）：受限＋新渲染器時烘焙倍率等於設定的倍率；不受限或沒開新渲染器時倍率不變；改倍率後快取失效；畫家橋拿到已縮小的來源圖時不再縮（上傳的大小＝來源圖大小）。**先確認它在實作前是紅的**，再寫實作；之後不准為了過而放寬它。
- `npm run lint`、`npm test`（全部）、`npm run build`。
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`：「畫布記帳」比改前的 226.6 MB 少 100 MB 以上，其他項目不新增 FAIL。改前、改後各跑一次，兩次的輸出都放進回報。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS。
- `npm run r3d:capture-check`：PASS。
- `npm run perf:guard`：PASS，12 個數字和改前相同。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/ui-e2e/` 底下任何既有檔才過得了。
- 硬條件第 4 點成立（新渲染器有在用液面圖集）。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock、不准空的 `catch`。
- 只結束你自己啟動的行程（記 PID）。
- 倍率、門檻放 `constants/` 或既有的參數表，有名字、寫明依賴誰。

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
列出改了哪些檔（檔案:行）、每個驗收最後一次的輸出尾段、ios:sim 改前改後的畫布記帳、perf:guard 改前改後的 12 個數字、測試在實作前紅的證據、沒做到的與原因。
