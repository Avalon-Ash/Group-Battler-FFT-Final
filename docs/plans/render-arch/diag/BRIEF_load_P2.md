# 派工單：讀取頁、換頁釋放、橋的閒置規則、施法環拆開、單位圖集只存一份、帳本真的騰空間（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。先讀 `AGENTS.md`、`docs/adr/0041-r3d-loading-scheduler-and-ledger.md`，再讀驗收 `tools/ui-e2e/r3d-boot-check.mjs`（H、I、J 就是規格）與 `tests/LoadReleaseContract.test.ts` 最後新增的三項。

背景：新渲染器（`?r3d=1`）在 iPhone 上重新載入後會閃退。這一包不改任何畫面。

## 成品
1. **讀取頁**：`index.html` 加 `#boot-loading`（靜態 HTML＋CSS，預設 `display: none`，英文標題加進度數字與進度條，蓋滿畫面，深底）。由 `engine/render3d/Render3DGate.ts` 在要求新渲染器時打開、閘門開了（或建立失敗）就關掉並不擋點擊；進度讀 `load()` 的 ready／required。只出現這一次。進入點預算只剩約 1.3 kB：樣式放 HTML／CSS，JS 精簡。不要另寫網址判斷。
2. **換頁釋放**：`pagehide` 且 `event.persisted === false` 時：先停繪製（之後 `draw` 直接返回），再釋放後端、composer、renderer、丟掉 GL context，最後把這一頁建過的全部 2D 畫布歸零（零件、發光文字、地形循環圖、主畫布、疊層……）。「這一頁建過的畫布」只在一處登記：把散在各檔的 `document.createElement('canvas')` 收成 `engine/graphics/CanvasUtils.ts` 的一個入口（登記用弱參照，不延長壽命），釋放也只在那裡。`Backend` 加 `dispose()`，`Render3D.dispose` 呼叫它。`persisted` 為 true 時什麼都不做。舊管線不掛這個監聽。釋放之後不得再丟例外（`drawImage` 0×0 會丟 InvalidStateError）。
3. **橋的閒置規則**：`isPartCanvas`（由零件快取的 WeakSet 回答）為真的來源不因閒置丟，只跟著 `onRelease`。
4. **施法環**：`UnitAuraPainter.resolve` 把普通施法與奧義用到的零件拆成各自第一次用到才取；畫面不變。
5. **單位圖集只存一份**：圖集上傳 GPU 後 `close()` 掉 `ImageBitmap`（`texture.image` 不能留著會讓 three 重新上傳已關閉的圖）。context 還原時經 `LoadScheduler` 重新抓檔解碼、上傳、再關閉；還原完成前單位可以用沒有貼圖的樣子，完成後要和之前一樣。重抓要能再做（同一個 key 已完成過的要能重跑，怎麼做你決定，`tests/LoadScheduler.test.ts` 要照過）。只重抓需要的圖，別重建幾何與骨架。
6. **帳本真的騰空間**：`BridgeTextures.evictBytes` 照測試，`Render3D` 登記給帳本（owner 用橋的擁有者名稱，排在零件之前）。`makeRoom` 回 false 仍照樣配置並計數（ADR 第 6 條不變）。
7. 各檔檔頭照新行為更新；`docs/adr/0041` 不改。

## 驗收（全部要過）
- `npx vitest run tests` 全綠；`npm run lint`；`npm run build`（兩個預算）。
- `npm run r3d:boot-check`、`npm run r3d:load-check`：PASS。
- `node tools/ui-e2e/runtime-smoke.mjs` 與加 `--query=r3d=1`：PASS。
- `npm run r3d:capture-check`、`npm run r3d:shots`、`npm run r3d:xray-check`：PASS。
- `npm run perf:guard`：PASS，12 個數字照抄。

## 停下來回報
同一個驗收失敗兩次；要改 `tests/`、`tools/` 任何檔才過得了；進入點預算過不了；第 5 項做不到不改畫面的還原。

## 韁繩
不准改測試、驗收腳本、基準；不准放寬門檻；不准 mock 被驗證的對象、空的 `catch`；不准另寫一份同樣的判斷。只結束你自己啟動的行程（記 PID）。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm run build`
- `npx vitest run tests`
- `npm run r3d:boot-check`
- `npm run r3d:load-check`
- `node tools/ui-e2e/runtime-smoke.mjs`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run r3d:capture-check`
- `npm run r3d:shots`
- `npm run r3d:xray-check`
- `npm run perf:guard`

## 回報
每項改了哪些檔（檔案:行）、每個驗收最後輸出的尾段、perf:guard 12 個數字、entry 大小、沒做到的與原因、你覺得規格不合理的地方。
