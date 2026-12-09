# 交接 session-028（2026-12-04 晚）

## 目標
把 3D 的光影做到「穩定達到 2D 那版」（回主線的條件，使用者 12-04）。腳前暖光已做完，剩下依序：
1. 中央單位偏白（降單位亮度或改受光方式；`R3D_UNIT`、`engine/render3d/scene/units/UnitMaterial.ts`）
2. 障礙物偏灰（調色；真 3D 是另一輪，在 TODO）
3. 熔岩少紅（光色；`constants/render3d.ts` 的群系表、`BiomeLook`）
4. 草隨風擺（跟遊戲時間走；`GroundDecor.ts`）
5. 做完後盲評（`art-benchmark` skill）：2D／3D 同回放同刻同鏡頭的對照板，給沒看過前幾輪的評審。

## 已完成（都沒合併、沒 push）
- 程式 `C:/Git/_wt_r3d_seams`（`feat/r3d-seams`）：
  - `6d61d778`：load-check 偶發紅已修。
  - `fd74f6d3`：單位腳前光池，`?pools=0` 關。
- 文件主資料夾（`feat/r3d-bridge`）：
  - `e210c454`：HANDOFF 已更新。
  - 對照板 `docs/plans/render-arch/look/r10/board_pools.jpg`。
- Cloud Run 00019（`6d61d778`）已部署。使用者手機試玩：不卡、沒閃退。光池那版沒部署。

## 精確中斷點
- 光池只照地面；2D 的光照到障礙物時乘 `ON_OBSTACLE` 0.45，3D 沒做。
- 單位走過高低差時光池怎麼跟著地面走：連續畫面還沒拍到。
- 量測腳本（不進版控）：
  - `C:/Git/_wt_r3d_seams/tools/ui-e2e/out/board5.mjs`：`GAIN=`、`IDX=0,2,4`、`ZOOM=`、`TICK=` 環境變數；參數 `標籤=網址參數`；輸出在 `out/board/`。
  - `seq5.mjs`：同上，另外拍連續 8 張。
- 量化對照：上面兩支腳本拍完後，用 PIL 量畫面中段（寬 10～90%、高 35～80%）的平均亮度與 R−B。

## 死路
- 光池用平面四邊形貼地：會被高地切掉、浮在低地上空，所以改寫在地形著色器。
- 指令裡不寫沒有路徑的 `git checkout ... --`。
- 在 Bash 的 heredoc 寫 JS 字串時，`\\n` 會變成真的換行：含反斜線的內容用 Edit 工具寫。

## 額度
- 12-04 換班時查：
  - Claude 週剩約 10%（剩 4% 就停）
  - 下次重設 12/6 21:00
- 動手前重查。

## 給下一棒的唯一啟動指令
讀 `C:/Git/Group-Battler-FFT-Final/.agent/handoffs/session-028.md`，查額度並讓顧問看過，再到 `C:/Git/_wt_r3d_seams` 依序處理「中央單位偏白」，用 `board5.mjs` 拍 2D／3D 對照並量數字，過檢查後提交，更新 HANDOFF。
