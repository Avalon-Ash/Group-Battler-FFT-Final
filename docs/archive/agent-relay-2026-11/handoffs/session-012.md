# 交接 session-012（A 線 lit-defects：打光看得到的缺陷，QUEUE 第 4 包）

## 目標
`.agent/shift/QUEUE.md` 第 4 包：打光開啟時看得到的缺陷，一項一個 commit，各自對照板＋兩位 Sonnet 盲評（有一位判較差就不留）＋成本（`lit-cost --repeat 2`，只比同一次）＋保真。分支 `feat/lit-defects`（主資料夾）。WORKLOG 節號 DZ（已寫）。不合併、不 push。

## 已完成項目與 Commit Hash
- `fee39db1` 4a 屍體與死亡時的光（做了，盲評 2/2 較好；閘門、e2e 全過）。
- `46e47dc1` 文件（WORKLOG §2 DZ、HANDOFF §2 O 第 3 點、`docs/plans/lighting-pass.md` §7 G）；之後還有一個文件修正 commit（4d 狀態寫法、G 節措辭、4a 淡出中段的檢查結果）。
- 本機分支（未合併、未推）：`backup/lit-defects-4b`（`b1e8a934`，狀態層改在 present 之後畫主畫布；盲評一位較差 → 不做）、`backup/lit-defects-4c`（`54606caa`，精靈形狀的月光影子第三版；兩輪盲評各一位判某場景較差 → 擱置）。

## 精確中斷點
- 4d 沒做。提案在 `docs/plans/lighting-pass.md` §7 G「4d 提案」：GL「表面遮罩」照本幀 op 順序疊（TERRAIN 頂面／左右側面、UNIT／OBSTACLE 同一批 GeoMaskGpu instance），同時修「地塊側面和頂面一樣吃月光」與「被前方高地塊擋住的單位遮罩多一塊」。位置只讀 op 的 `snap(tx)`、`snap(ty) − th`、`tsize`，側面深度 `SILHOUETTE_MASK.COLUMN_DEPTH`（`constants/render.ts`），和 `SilhouetteMask` 同一套；不改排序與座標協議，只在 RenderSpec §1 尾段加分類說明。從 `LightingPass.tag` 的 TERRAIN 分支開始（現在只畫基礎疊層與鋪設進遮罩）。
- 探針（不進版控）：`tools/ui-e2e/out/lit-defects/`：`death-strip.mjs`（`--offsets` 可指定幀）、`status-shot.mjs`、`shadow-shot.mjs`、`shadow-dump.mjs`（讀 GL 影子貼圖）、`blind.py`（兩位評審左右相反的板）、`heavy.sh`（HEAVY 互斥，輪詢 15 秒）、`cost3.sh`（同一次占用裡交替量兩個 commit）。盲評答案檔在 scratchpad，不在 repo。

## 已驗證的死路清單
- 4b 重畫進特效遮罩：半透明護盾把底下單位的光池換成自發光，盾裡的單位變暗。
- 4b 狀態層不受光（畫主畫布）：失去零件光與泛光，一位評審判護盾與光暈變弱。
- 4c 照螢幕平面的看板投月光影子：月光從側面來時影子只剩細線（`4c/dbg_shadow.png` 第一版）；改成轉向月亮的看板後形狀對了，但原寬太淡、加柔邊更淡；寬 1.6 時一位評審在沙漠判較差（岩柱旁方塊暗區）。
- `lit-cost` 全部對照組跑一次 `--repeat 2` 超過 10 分鐘，用 `--only direct,full_again,direct_again`。HEAVY 在 B、C 線同時跑時互斥會失效（C 線 00:40 的量測和 A 的占用重疊），成本差一律寫「雜訊內」以外的結論前先確認獨占。

## 給下一棒的指令
1. 讀 `docs/plans/lighting-pass.md` §7 G 的 4d 提案與 RenderSpec §1、§13。
2. 先做表面遮罩只修「被前方高地塊擋住的單位」（看得到、好驗：找一個站在高台後面的單位拍對照板），再加側面的法線。
3. 沒查的：岩柱與冰晶腳下方正、階梯邊的暗塊（評審在新舊版都看到）；`UnitDeathPainter.draw` 把 `globalAlpha` 設成淡出值（不是乘上去），屍體在特效與標示遮罩的挖洞是 1.0 × 淡出、活人是 0.68。
