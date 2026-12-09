# 派工單：載入流程 L1——排程器、帳本、零件先淘汰再烘、釋放即歸零、橋隨來源釋放（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 背景
新渲染器（`?r3d=1`）在 iPhone 上因載入期記憶體尖峰被系統殺掉分頁。設計與每一條規則在 `docs/adr/0041-r3d-loading-scheduler-and-ledger.md`，**先讀它**，再讀 `AGENTS.md`（一個概念只定義在一處、不寫魔術數字）。

主席已經寫好型別殼與紅色驗收（commit `be25bea6`）：
- `engine/render3d/loading/LoadLedger.ts`、`LoadScheduler.ts`：方法現在丟「L1 實作」，檔頭寫了行為。
- `engine/renderers/vfxparts/VFXPartStore.ts`：`MemoryLedgerSink`、`PART_LEDGER_OWNER`、`PartReleaseListener`、`onRelease`／`setLedger` 的殼。
- `engine/render3d/bridge/BridgeTextures.ts`：`release` 的殼。
- `constants/render3d.ts`：`R3D_LOAD`。
- 驗收：`tests/LoadLedger.test.ts`、`tests/LoadScheduler.test.ts`、`tests/LoadReleaseContract.test.ts`（17 項，現在全紅）。

## 成品（ADR 0041「決定」第 1～5 條）
1. 實作 `LoadLedger`、`LoadScheduler`，讓兩個測試檔全綠。
2. `VFXPartStore`：
   - **先淘汰再烘**：烘之前算出新零件的位元組（外框 × 倍率 × 影格數，和 `bake` 用同一個算式，抽成一個函式兩邊都讀，不要寫兩份），先淘汰到放得下再建畫布。保留「快取至少留一筆」的現行規則。
   - 接了帳本（`setLedger`）時：烘之前 `makeRoom`、烘完 `add`、釋放時 `remove`；owner 是 `PART_LEDGER_OWNER`。`makeRoom` 回 false 時照樣烘（同步契約不能回空，ADR 第 6 條），降級由帳本計數。
   - **釋放即歸零**：淘汰、`clear()`、`setBakeScale` 釋放的每張畫布先通知 `onRelease` 的監聽者、再把寬高設 0；每張只通知一次。
   - **被持有的 sprite 照樣畫得出來**：sprite 被淘汰後，讀它的 `frames` 要拿到重新向快取取得（必要時重烘）的有效畫布，不是 0×0。做法建議：`frames` 改成存取子，被淘汰時改指向快取裡的新條目。**不准改各 painter 讀 `frames` 的地方**（`PartPainter`、`ProjectilePartPainter`、`TrailStreak`、`placePart` 照舊讀 `sprite.frames`）。`PartSprite` 的型別若要調整，保持 `frames: HTMLCanvasElement[]` 的讀法相容。
   - 這個檔在進入點裡（`npm run build` 的 entry 預算只剩約 2 kB）：改動要精簡。
3. `BridgeTextures.release`：照檔頭的註解實作。
4. `Render3D.ts`：建一個 `LoadLedger(R3D_LOAD.PEAK_BYTES)` 與一個 `LoadScheduler({ maxFetch: R3D_LOAD.MAX_FETCH, ledger })`；`vfxPartStore.setLedger(ledger)`，並向帳本登記零件快取的淘汰函式（需要的話在 `VFXPartStore` 開一個「淘汰最舊的直到騰出 N 位元組」的方法）；`vfxPartStore.onRelease((c) => this.bridgeTextures.release(c))`；Render3D 被銷毀時解除監聽、`setLedger(null)`。橋的貼圖與單位圖集也記進帳本（owner 各一個名稱，常數或檔內具名常數）。
5. `UnitModelStore`：改成經排程器載入。抓檔用 `fetch(url)` 取 `ArrayBuffer`（fetch 段），解析用 `GLTFLoader.parseAsync`（process 段，含合併、材質、圖集上傳）；`transientBytes` 用一個有名字、寫明依賴的估計值（例如原始檔大小 ＋ 圖集解碼大小）。失敗照舊記 `failed`、留一行警告。建構子改收排程器。
6. 各檔的方框檔頭照新行為更新（職責與 [ARCH] 那幾行）。

## 驗收（全部要過）
- `npx vitest run tests`：全部綠，包含上面三個新測試檔與既有的 `VFXParts.test.ts`、`VFXPartBakeScale.test.ts`、`Render3DBridge.test.ts`、`Render3DContract.test.ts`。
- `npm run lint`、`npm run build`（兩個預算都過，貼出 bundle-budget 那兩行）。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS（含 context 遺失還原、單位就緒）。
- `npm run r3d:capture-check`：PASS。
- `npm run perf:guard`：PASS，兩組保真的 12 個數字照抄在回報裡（舊管線的零件快取行為變了，這一項證明畫面不變）。
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`：不新增 FAIL；回報「畫布記帳」與「貼圖記帳」兩個數字。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/` 底下任何既有檔才過得了（三個新測試檔也不准改）。
- 被持有的 sprite 重烘造成某個既有測試的斷言和 ADR 0041 第 4 條衝突。
- 進入點預算過不了。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock 被驗證的對象、不准空的 `catch`、斷言不准用 `?? 0` 這類讓缺欄位也通過的寫法。
- 只結束你自己啟動的行程（記 PID）。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm test`
- `npm run build`
- `npx vitest run tests`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run r3d:capture-check`
- `npm run perf:guard`
- `npm run ios:sim -- --name r3d --url "?r3d=1&mute"`

## 回報
改了哪些檔（檔案:行）；每個驗收最後一次的輸出尾段；perf:guard 12 個數字；ios:sim 兩個記帳數字；build 的 entry 大小；沒做到的與原因。
