# 0079 特效直接寫成四邊形，不經真的畫布

狀態：採用
日期：2026-12-25

## 背景

特效、格子標示、狀態、棋座的畫法是照 Canvas 2D 寫的。0039 讓它們在一張真的 1×1 畫布上跑，攔下每次呼叫記成一份紀錄，再轉抄成四邊形。0040 的 B2 決定換成輕量的，一直沒做。

40 隻時這一段每幀 2.9 毫秒，過半花在讀寫真畫布的狀態（每段重設八個狀態、每筆讀混合與濾鏡、`save`／`restore`），不是在算特效。240 FPS 整幀只有 4.1 毫秒。

## 決定

1. `MaskRecorder` 是純程式物件，不掛在畫布上。它有 painter 用得到的 Canvas 2D 方法與欄位，狀態是一般欄位。
2. 每一次 `drawImage`、`fill`、`stroke` 當下就寫進 `BridgeFrame`：所屬的段、平面高度、零件光在 `begin` 給。中間那份紀錄與轉抄拿掉。
3. 狀態照 Canvas 2D 的規則，包括「`globalAlpha` 給範圍外的值會被忽略」。顏色字串由瀏覽器正規化一次後快取。
4. 貼地鋪設的成員用同一支畫筆寫進自己的一份 `BridgeFrame`，再逐格貼出去。
5. 四邊形帶著來源圖的寬高，3D 那一側不再問瀏覽器。

## 放棄的做法

- 照危害區（`HazardEmit`）的樣子逐個 painter 改寫：二十幾個 painter 要各寫一份提交，畫法還是 Canvas 2D 的疊變換。換掉畫筆一次涵蓋全部，量到的瓶頸也在畫筆不在 painter。
- 同一格的裁切與重排改用更粗的格子：批數會變多。

## 後果

- 開發版取樣（40 隻）：這一段 2.9 → 0.9 毫秒，主程式每幀 10.1 → 6.9 毫秒。轉成頂點與重排再快三成。
- painter 用到新的 Canvas 2D 方法時，畫筆沒有就會當場丟錯；記不下來的繪製照舊計數，`runtime-smoke` 看到就紅。
- 畫布不再累積原生指令，原本每 4096 次 `save` 清空一次的處理拿掉。

## 證據

- `engine/renderers/bridge/MaskRecorder.ts`
- `engine/renderers/bridge/BridgeDrape.ts`
- `engine/render3d/bridge/BridgeOrder.ts`
- `engine/render3d/bridge/BridgeCrop.ts`
- `tests/MaskRecorder.test.ts`
- `docs/plans/phone-perf.md`
