# 0073 觸控裝置載入減面版的單位

狀態：採用
日期：2026-12-25

## 背景

使用者 2026-12-25 的 iPhone 截圖 FPS 約 20，畫質掉到最低級；12-09 同一支手機穩 60。同日實機 `?bench=auto`：20 隻 33 FPS、40 隻 20 FPS，主程式每幀只花 5～12 毫秒，畫面緩衝 354×604，慢在顯示卡的三角形。12-23 重捏單位後一隻由約 5500 個三角形變成約 16600 個，每幀畫本體、陰影、剪影三次，40 人場 224 萬個裡單位佔 193 萬（[phone-perf](../plans/phone-perf.md)）。

## 決定

1. 受限裝置（`isMemoryConstrainedDevice`，觸控）載入 `public/assets/units3d/lite/` 的減面版，一隻約 4500 個三角形；桌機用原檔。網址 `?unitlite=0`、`1` 可強制，給實機對照用。
2. 減面版由 `tools/assets/units/lite.mjs` 從同名的遊戲用檔產生，只減三角形：骨架、動作、圖集、材質分區相同，換檔不換程式路徑。
3. 重做單位（`pack.mjs`）之後要重跑 `lite.mjs`；`tests/UnitModelCatalog.test.ts` 比對骨架、動作與圖集，並守一隻的三角形上限（12-10 的中位數 5512）。

## 放棄的做法

- 降解析度：緩衝已經只有 21 萬像素，不是瓶頸，而且正是使用者嫌的方塊感。
- 桌機也換減面版：4070 不缺，近看的輪廓原檔較順。
- 手機不畫單位陰影或剪影：省得比減面少，而且看得出來。

## 後果

- 40 人場同一格 224 萬降到 84 萬個三角形；手機下載每隻從約 410 KB 降到約 280 KB。實機同一支 iPhone 只快一到兩成（33.2 → 39.1、19.6 → 22.2），三角形不是主因，原因另查（phone-perf §5）。
- 倉庫多 5.6 MB 的模型檔。

## 證據

- `docs/plans/phone-perf.md`
- `tools/assets/units/lite.mjs`
- `data/units/appearance/unitModels.ts`
- `tests/UnitModelCatalog.test.ts`
