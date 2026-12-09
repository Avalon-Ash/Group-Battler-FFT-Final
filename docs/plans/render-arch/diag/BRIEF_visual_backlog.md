# 派工單：檢視新渲染器的視覺重構積壓（Neon high，只讀）

無人值守：不要寫計畫、不要等確認，現在就讀檔，把完整結果直接輸出在最後的回覆裡。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。不改任何檔案。

## 目標
另一位檢視者會獨立看同一份清單；你的意見要自己形成，不參考別人。使用者要用兩份意見決定視覺重構的順序與取捨。

## 要讀的
- 清單本體：`C:\Git\Group-Battler-FFT-Final\docs\plans\render-arch\visual-backlog.md`（先讀它，§0 是現況與限制）。
- 定標與評分錨點：同資料夾的 `look.md`；第四輪盲評報告 `look/judge_r4_a.txt`、`look/judge_r4_b.txt`；對照板 `look/board_terrain_r4.jpg`、`look/board_units_r4.jpg`；Cinderwatch 參考圖 `benchmark/cw_*.jpg`。
- 手機實測：`diag/knobs-iphone.md`、`diag/pixels-iphone.md`。
- 架構：`ARCHITECTURE.md` §6、§8、§11。
- **現行程式在 `C:\Git\_wt_r3d_seams`**（分支 `feat/r3d-seams`）：`engine/render3d/**`、`constants/render3d.ts`。主資料夾 `C:\Git\Group-Battler-FFT-Final` 的程式是較舊的 `feat/r3d-bridge`，查程式以 `_wt_r3d_seams` 為準。

## 要回答的（照清單最後一節）
1. 排序：哪些先做、為什麼。依「對使用者看到的畫面影響多大」與「iPhone 上要付多少」兩軸排。
2. 漏了什麼：對照 Cinderwatch 與現代的 3D 戰棋，畫面上還缺哪一類。
3. 錯在哪：哪一項的現況或做法寫錯了，或方向本身就走錯。
4. 哪些可以砍或合併。
5. 每項要用什麼驗收。

## 規則
- 每個結論標「已查證（檔案:行）」或「推測」。沒查到的寫未知，不要編。
- 手機是像素瓶頸（`knobs-iphone.md`）：提到任何全螢幕或大面積效果時，要說明它在 iPhone 上大概要付什麼。
- 回覆用繁體中文，表格加短段落，3,000 字以內。
