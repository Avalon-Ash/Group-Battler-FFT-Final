# 0043 單位用實例化合批，自寫著色器跟著各場景層放

狀態：採用
日期：2026-12-02

## 背景

每隻單位要畫三次：本體、陰影、剪影。40 隻約 120 次，加上地塊就超過過關表的 140 次。骨架動畫讓 three 內建的合批不能直接用。
另外，0037 寫「自寫著色器集中在 `engine/render3d/backend/`」，但橋、地塊、單位的著色器從第 4 步起都放在自己那一層，這次又多一個。

## 決定

- 本檔修訂 0037 決定第一條的「自寫著色器集中在 `engine/render3d/backend/`」：改為自寫著色器放在用它的那一層（`bridge/`、`scene/`），只有後製放 `backend/`。three.js 只准在 `engine/render3d/` import 這一條不變。
- **同一個模型檔一批**：不透明的單位，本體、陰影、剪影各一次實例化繪製（`UnitBatches`）。
- **骨架照舊由 `UnitLayer` 算**，骨頭矩陣全部寫進一張浮點資料貼圖，頂點著色器自己蒙皮；在 `scene.onBeforeRender` 填，那時世界矩陣已經是這一幀的。
- **每隻不同的東西是實例屬性**（骨頭起點、受光、顏色），不另開材質。
- **淡出中的（透明）與沒併成一個網格的照舊逐隻畫**：透明要照先後畫，合批會亂。
- **著色器取代失敗就丟例外**：退回 three 預設會變成沒有骨架的單位，比當掉更難發現。
- 容量長大時換屬性，不呼叫 `geometry.dispose`：頂點屬性和原型共用。

## 放棄的做法

- 把 0037 整份標成已取代：其他條文都還有效。
- 把三個著色器搬進 `backend/`：它們和各層的頂點格式綁在一起，搬走只是把一件事拆成兩處。
- 動畫烘成貼圖：要多占記憶體，也不能做待機浮動、前傾這些純繪製的小動態。

## 後果

- 最重回放一幀的全部繪製約 300～510 次降到約 210～410 次。
- 合批和逐隻畫比，單位表面有 1～9／255 的細點（計算次序不同），位置、陰影、剪影沒有差。
- 暈眩時單位會不等比縮放，法線的算法和逐隻畫不同，差在上面的範圍內。
- three 升級改到 skinning 或 toon 的 chunk 時，`tests/Render3DUnitBatches.test.ts` 會紅。

## 證據

- `engine/render3d/scene/units/UnitBatches.ts`
- `tests/Render3DUnitBatches.test.ts`
- `docs/archive/plans/render-arch/unit-batch-compare.md`
- `docs/adr/0037-realtime-3d-world-renderer.md`
