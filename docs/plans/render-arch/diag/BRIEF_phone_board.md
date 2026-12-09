# 派工單：手機設定的同鏡位對照板工具（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 目標
視覺重構的每一項都要在「手機現在真的看到的畫面」上盲評。現在沒有這張板：第四輪盲評是 11-30 桌機解析度的畫面，手機之後改成世界解析度 0.6 倍、MSAA 關。做一個能重跑的工具，在手機條件下，把同一份固定回放、同一幀、同鏡位的新渲染器與舊管線拍下來，排成對照板。

## 成品
1. 新工具 `tools/ui-e2e/r3d-phone-board.mjs`，`package.json` 加 `"r3d:phone-board": "node tools/ui-e2e/r3d-phone-board.mjs"`。
   - 手機條件：393×695、DPR 3、`hasTouch`、`isMobile`（照 `tools/ui-e2e/r3d-area-multi.mjs` 的做法），走正式建置（`dist/`，先 `npm run build`），`?quality=0`。
   - 回放 `bench-40-ult.json`，凍結在三個時刻（戰鬥時間停、導播關）：開打不久、近戰混戰、奧義高峰（橋的四邊形數最多的附近）。時刻用具名常數，寫明怎麼選的。凍結做法沿用 `r3d-area-multi.mjs`。
   - 每個時刻拍兩張合成畫面（含 HUD，就是使用者在手機上看到的整張）：新渲染器（`?r3d=1`，用手機的預設，不覆寫任何旋鈕）、舊管線開燈（不帶 `r3d`，`lit=1`）。兩邊同一個 tick、同一個鏡位；鏡位取回放自己的鏡位。
   - 前提檢查寫進 `result.json` 並在不成立時退出碼 1：新渲染器 active、`msaa` 是 0、`worldScale` < 1、單位數對、兩邊 tick 相同、頁面沒有錯誤；新渲染器同一幀連拍兩張逐像素相同（凍住了）。
   - 輸出到 `docs/plans/render-arch/look/phone/`：每時刻的 png 與 `result.json`。
2. 排板：`tools/ui-e2e/phone-board.py`（Python 3.10、PIL），每個時刻一張 `board_<時刻>.jpg`：三欄等高，舊管線開燈、新渲染器、Cinderwatch 參考（`docs/plans/render-arch/benchmark/cw_*.jpg` 取一張，裁成同比例）；原尺寸，不放大不縮小手機那兩欄，欄頭寫一行小字標明是哪一欄。`npm run r3d:phone-board` 跑完自己呼叫它。
3. `docs/plans/render-arch/MEASUREMENT.md` 加一小節說明工具與用法。

## 停下來回報（不要想辦法繞過）
- 舊管線開燈那一頁在這台的無頭瀏覽器跑不起來，或兩邊對不到同一個 tick。
- 同一個檢查失敗兩次。
- 要改 `engine/` 底下任何檔才做得出來（這一包只准加工具；真的需要就停下說明要改哪裡、為什麼）。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬任何門檻。
- 不准 mock、攔截被拍的頁面；不准空的 `catch`。
- 只結束你自己啟動的行程（記下 PID，不用名稱結束行程）。
- 不新增耦合：常數寫一次、有名字；手機條件若和 `r3d-area-multi.mjs` 相同，抽到 `tools/ui-e2e/lib/` 共用，不要複製一份。

## 只能跑這些指令（每個指令單獨一次呼叫，字串照抄，不加 `cd`、不用 `&&` 或 `;`）
- `npm run build`
- `npm run lint`
- `npm run r3d:phone-board`
- `python tools/ui-e2e/phone-board.py`

## 回報
最後的回覆列出：新增或修改的每個檔（檔案:行）、`npm run r3d:phone-board` 最後一次的輸出尾段、`result.json` 的前提檢查結果、沒做到的與原因。
