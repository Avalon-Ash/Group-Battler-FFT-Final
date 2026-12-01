# 派工單：新渲染器的單位小動態與轉向平滑（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 目標
新渲染器（`?r3d=1`）的 3D 單位現在只會播動作、瞬間轉向，看起來很僵（使用者說「像半成品」）。舊管線在 `engine/renderers/units/painters/UnitBodyPainter.ts`（約第 55～120 行）用 Canvas 局部變換做了待機浮動、高速前傾、奧義脈動、出生下落、墜落翻滾與縮小、受擊位移、暈眩搖晃。把這些帶給 3D 模型，並讓換面向時用 `R3D_UNIT.TURN_S` 秒轉過去。

## 先讀
- `AGENTS.md`（架構不變式；尤其「一個概念只定義在一處」「不寫魔術數字」）。
- `engine/render3d/scene/units/UnitPose.ts`（檔頭的 [ARCH]：純函式、由這一幀的狀態與戰鬥時間導出、沒有跨幀狀態；面向的例外在 `selectSpriteDirection`）。新欄位已經由主席加好（`bodyLiftPx`、`leanRad`、`scale`、`tumbleRad`、`stunRollRad`、`stunScaleY`、`offsetX`、`offsetY`），型別與預設值不要改。
- `engine/render3d/scene/units/UnitLayer.ts`（照 UnitPose 擺模型的地方）。
- `data/units/appearance/fallMotion.ts`（已經抽成共用純函式的例子，照它的寫法）。
- `data/units/appearance/selectSpriteFrame.ts` 的 `selectSpriteDirection`（它記著每隻單位上次換向的時刻 `lastSwitchTime`）。
- `engine/renderers/RenderSpec.ts` 與 `engine/render3d/WorldSpace.ts`（座標：場景 1 單位＝`HEX_SIZE` 像素；畫面像素與世界像素的換算只能經 WorldSpace）。

## 成品
1. `data/units/appearance/bodyMotion.ts`（主席放了空檔）：把 `UnitBodyPainter` 的那幾個局部變換寫成純函式（前傾角、浮動量、奧義脈動倍率、出生下落量與不透明度、暈眩擺角與壓縮）。**`UnitBodyPainter` 改成呼叫它們，Canvas 2D 的畫面必須逐像素不變**（`npm run perf:guard` 兩組保真 12 個數字不得變）。
2. `UnitPose.ts` 的 `computeUnitPose` 填好新欄位（讀 bodyMotion 與 fallMotion，不另寫公式）；轉向平滑：由「上次換向的時刻」與舊、新面向導出這一幀的 yaw（走最短的弧），不累加時間。`selectSpriteDirection` 需要多回傳舊面向與換向時刻時，在 `selectSpriteFrame.ts` 開一個讀取函式，不要在別處另記一份。
3. `UnitLayer.ts` 把新欄位套到模型：bodyLift、前傾（繞模型自己的左右軸，朝面向）、縮放、翻滾、暈眩、受擊位移只套在模型本體；**影子投影、棋座、血條、點選框的錨點不動**（它們讀 airPx 與 UnitFrame，不讀這些新欄位）。畫面像素的受擊位移換成場景位移要經 WorldSpace。
4. 檔頭：`UnitPose.ts` 檔頭最後一段「還沒帶過來的純繪製動態…」改成已帶過來；`docs/plans/render-arch/ARCHITECTURE.md` §6 那一列改成做了。

## 驗收（全部要過）
- `tests/Render3DUnitMotion.test.ts`（主席寫的紅色驗收，現在 9 紅）全綠。**不准改這個檔**；覺得它錯就停下回報理由。
- `npm run lint`、`npm test`（全部）、`npm run build`。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS（單位就緒、腳底對位 ≤ 0.5 px）。**腳底對位變紅就停下回報**，不准改這個工具或門檻。
- `npm run perf:guard`：PASS，而且保真那 12 個數字和改前一樣（改前先跑一次記下）。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/ui-e2e/` 底下任何既有檔才過得了。
- 要動 RenderSpec 的座標規則。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock、不准空的 `catch`。
- 只結束你自己啟動的行程（記 PID）。
- 不新增耦合：每個公式只寫在 bodyMotion 一處；常數放 `constants/units.ts` 的 `UNIT_BODY_MOTION` 或 `constants/render3d.ts`，有名字、寫明依賴誰。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm test`
- `npm run build`
- `npx vitest run tests/Render3DUnitMotion.test.ts`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run perf:guard`

## 回報
列出改了哪些檔（檔案:行）、每個驗收最後一次的輸出尾段、perf:guard 改前改後的 12 個數字、沒做到的與原因。
