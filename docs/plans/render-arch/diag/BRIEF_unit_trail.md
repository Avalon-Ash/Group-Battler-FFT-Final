# 派工單：新渲染器的衝刺拖曳光（取代殘影；Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 目標
舊管線衝刺或高速移動時畫「殘影」（最多 6 個染成陣營色的半透明身體複本，`engine/renderers/units/painters/UnitAfterimagePainter.ts`）。新渲染器（`?r3d=1`）沒有殘影。使用者 2026-12-02 決定：新渲染器改成**拖曳光**：沿衝刺路徑拉一條陣營色的光帶，頭（靠近單位）寬而亮、尾窄而淡；起點與終點各一圈短暫的地面光環，讓人看出從哪裡衝到哪裡。光帶畫的是路徑，不是身體，不會被誤認成另一個單位，手機上也便宜（細帶、一次繪製）。

## 先讀
- `AGENTS.md`、`engine/renderers/RenderSpec.ts` §10 與 §15、`engine/render3d/WorldSpace.ts`（座標只能經 WorldSpace 換算）。
- 路徑資料已經有了，不要新增模擬狀態：`engine/renderers/frame/UnitFrame.ts` 的 `ghosts`／`ghostCount`（`engine/renderers/frame/Afterimage.ts` 把 `Agent.trailHistory` 換成相對腳底的偏移，含高速結束後停留 `AFTERIMAGE.LINGER_SEC` 秒的淡出）。
- `constants/units.ts` 的 `AFTERIMAGE`（記錄門檻、停留秒數沿用）、`constants/palette.ts` 的 `TEAM_COLORS`（陣營色只讀這裡）。
- `engine/render3d/scene/units/UnitLayer.ts`、`engine/render3d/Render3D.ts`（場景怎麼組、每幀怎麼更新）。

## 成品
1. 新模組 `engine/render3d/scene/units/UnitTrail.ts`：
   - 純函式部分（不 import three 也能測）：由一隻單位的 `UnitFrame`（腳點與 ghosts）算出光帶的點列（場景座標、每點寬度與不透明度，頭寬尾窄、頭亮尾淡），沒有 ghosts 時回 0 點。起訖光環的位置與不透明度也由同一份資料導出。
   - three 部分：全部單位共用一個動態網格（一次繪製），加法混合、深度測試開、深度寫入關；光環共用另一個（或同一個）網格。每幀重寫頂點，不新建物件（沒有每幀配置）。
2. `Render3D.ts` 把它加進場景，每幀用 UnitFrame 更新。舊管線不動。
3. 參數（光帶寬度、頭尾不透明度、光環半徑與持續）放 `constants/render3d.ts`，有名字、寫明依賴誰。
4. `docs/plans/render-arch/ARCHITECTURE.md` §6「殘影」那一列改成「拖曳光（UnitTrail）」，寫做了。

## 驗收（全部要過）
- 你先寫 `tests/Render3DUnitTrail.test.ts`（純函式部分）：沒有 ghosts 時 0 點；有 ghosts 時點數 > 0、第一點在單位腳點附近、寬度與不透明度由頭到尾單調不增；兩個陣營的顏色不同、而且都來自 `TEAM_COLORS`；同一個 UnitFrame 算兩次結果相同。**測試寫好、先確認它在實作前是紅的，再寫實作**；之後不准為了過而放寬它。
- `npm run lint`、`npm test`（全部）、`npm run build`。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS。
- `npm run perf:guard`：PASS（舊管線不得受影響）。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/ui-e2e/` 底下任何既有檔才過得了。
- 要動 RenderSpec 的座標規則，或要新增模擬狀態。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock、不准空的 `catch`。
- 只結束你自己啟動的行程（記 PID）。
- 不新增耦合：陣營色只讀 `TEAM_COLORS`，路徑只讀 UnitFrame 的 ghosts，不在別處另算一份。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm test`
- `npm run build`
- `npx vitest run tests/Render3DUnitTrail.test.ts`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run perf:guard`

## 回報
列出改了哪些檔（檔案:行）、每個驗收最後一次的輸出尾段、測試在實作前紅的證據（那次的輸出）、沒做到的與原因。
