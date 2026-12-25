# 0074 特效層的索引緩衝建好就不改，著色器不用 flat

狀態：已取代（由 0075）
日期：2026-12-25

## 背景

iPhone 上 40 隻混戰約 34 FPS。`?bench=parts`：關掉特效層（畫家橋）或像素減到四分之一，最慢那 5% 的幀都從 60 降到 38 毫秒。`?bench=fx` 再拆：拿掉第二張附件、著色、塗像素都幾乎沒差，整層關掉才快，所以貴在每幀送的資料與繪製指令（[phone-perf](../plans/phone-perf.md) §7、§8）。

iPhone 的 WebGL 由 WebKit 帶的 ANGLE 轉成 Metal。讀它的原始碼：

- WebGL2 的 primitive restart 一定開著，畫三角形前 ANGLE 要用 CPU 掃過索引找重啟記號，索引改過就重掃。
- 我們每幀用 `bufferSubData` 改寫索引的前半段。顯示卡還在用舊的那份時，ANGLE 換一塊新緩衝，並排一個顯示卡工作把後半段抄過去；接著要掃索引，CPU 就等到前面的顯示卡工作做完（`waitUntilCompleted`）。顯示卡越忙，等越久。
- 著色器有 `flat` 變數時，Metal 取值的頂點和 WebGL 規定不同，索引改過就要用運算著色器改寫一份，每次繪製各做一次，一幀約 150 次。

這是讀原始碼加上符合實機數字的推論，等 `?bench=fx` 的新舊對照證實。

## 決定

1. 特效層的頂點照畫的順序存放，索引（每筆 0-1-2、0-2-3）建一次就不再改；只有容量長大時重建。
2. `engine/render3d` 的著色器不宣告 `flat`。四個角同值的整數照常內插，在片段著色器四捨五入。
3. 之後新增每幀改寫的幾何，也不改寫索引：改頂點，或用 `setDrawRange` 改範圍。連接方式真的每次不同的（第三方奧義 `eteru-ults` 的兩處），索引整份重送、不設 `addUpdateRange`：整份換新就沒有「抄後半段」，不用等。
4. `?fxold=1` 照舊送法，只給實機對照，量完就拿掉。

## 放棄的做法

- `WEBGL_provoking_vertex`：只解決 `flat` 那一半，而且查不到 iOS 從哪一版支援。
- 不用索引、每筆送 6 個頂點：頂點資料多五成。
- 照裁切面數排頂點（原做法）：少送一些裁切距離，代價是索引每幀要改。

## 後果

- 裁切距離要送到最後一筆用到它的為止，每幀上傳量會多一些；索引不再上傳。
- 畫面不變：`r3d:fidelity` 七個場景在容許範圍內，不重錄基準。

## 證據

- `docs/plans/phone-perf.md`
- `engine/render3d/bridge/BridgeGeometry.ts`
- `engine/render3d/bridge/bridgeShader.ts`
- `tests/Render3DBridge.test.ts`
- WebKit `Source/ThirdParty/ANGLE/src/libANGLE/renderer/metal`：`BufferMtl.mm`（`getDrawIndexRanges`、`putDataInNewBufferAndStartUsingNewBuffer`）、`mtl_resources.mm`（`mapWithOpt`）、`mtl_command_buffer.mm`（`ensureResourceReadyForCPU`）、`ProvokingVertexHelper.mm`（`preconditionIndexBuffer`）；2026-12-25 讀 main 分支
