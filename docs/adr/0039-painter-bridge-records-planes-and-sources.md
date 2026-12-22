# 0039 畫家橋的紀錄格式、平面標記、鋪設與來源圖

狀態：採用
日期：2026-11-30

## 背景

0038 決定現有的特效、格線標示、詠唱法陣等 painter 不重寫，經畫家橋記錄後畫成有深度的 GL 四邊形，細節留到動手時定。稽核（`docs/archive/plans/walls-audit-response.md` §1.1）要求開工前先量兩個數字再定。
量到的（`docs/archive/plans/render-arch/bridge-measure.md`，展示模式五場；PLAY 的瞄準標示沒跑到）：橋要搬的各段沒有記不下來的繪製（0 類），混合只有 `source-over`、`lighter`、`screen`、`multiply`；零件圖一場 33～60 MB，幾乎全部是開打後才烘；貼地鋪設每幀重畫離屏畫布再貼到世界（一場 24～45 張、重畫 5 千到 1 萬多次）；照變換矩陣分不出平面的有兩類（預先投影好的地面圖 4 處、`drawPart` 的 `scaleY` 一詞兩義 1 處）。

## 決定

- 本檔修訂 0038「決定」第 2 類裡「直立的零件四個角共用錨點的深度」一句與「後果」的第一、二條；0038 其餘各條仍然有效。
- **記錄器在 Canvas 2D 那一側**（`engine/renderers/` 底下，舊打光通道刪掉前和遮罩串流共用改寫 context 的機制），輸出型別化的四邊形紀錄：來源圖、來源矩形、變換、不透明度、混合種類、凸裁切、平面標記、所屬 op 的錨點與高度。`engine/render3d/bridge/` 只吃紀錄，不碰 2D context、不 import painter。
- **平面用明確標記**，不照矩陣猜。每筆紀錄是「貼地」（落在所屬高度的水平面）或「直立」。段的預設：格線標示、地塊的基礎疊層、危害區、棋座、鋪設＝貼地；其餘＝直立。`drawPart` 一律自己標：`DrawPartOptions` 加 `ground`，貼地的壓扁由它導出，`scaleY` 只剩「直立拉長」一個意思。
- **直立＝鉛直面，不是正對鏡頭的等深面**：過所屬 op 排序鍵（`op.y + sortBias`）那條地面線的鉛直面，四個角的高度由螢幕位置導出（`WorldSpace.fromDrawn`），螢幕上的位置不變。再依層沿地面前後推一個常數：單位身上的前層與空中特效往鏡頭推、後層往後推、障礙物不推。等深面過腳點時，單位模型的上半身比它近（實測深度 −0.0043 對 −0.0025），貼在單位身上的零件會被自己的單位擋住。
- **貼地鋪設不記最後那次貼圖**。`GroundDrape` 把平面成員的紀錄經成員介面（和 `DrapeMaskSink` 同一段逐格邏輯）交給橋，橋把每個成員在它蓋到的每一格畫成貼地四邊形、裁成那一格的六角。不建暫存、不上傳離屏畫布。懸空平面（詠唱環）是一張固定高度的水平四邊形，由深度決定遮擋，不逐格裁、不補畫施法者那格的前半。
- **來源圖只在宣告的載入窗上傳**（`UploadCounter.beginLoad`／`endLoad`），而且只有橋的貼圖快取這一個檔案可以用畫布當來源；`tests/Render3DContract.test.ts` 那一條改成「除了這個檔案」。零件圖一張上傳一次：開戰前的載入窗預載列舉得出來的，其餘在第一次被橋畫到的那一幀上傳（算一次 miss，計數並列清單）。快取跟著 store 的擠出釋放貼圖。穩態每幀上傳仍然是 0。
- **混合**：`source-over`＝預乘 alpha；`lighter`＝加法；`screen`＝screen 型係數（來源乘 1、目的乘 1 − 來源色），不壓成加法；其餘種類算記不下來並計數。
- **不過橋的**：地塊與單位本體（3D 畫）、單位的影子貼圖（由真的陰影取代，`multiply` 因此不需要）、剪影、殘影。

## 放棄的做法

- 把 0038 整份標成已取代：它的三類接法、記不下來要計數、全部搬完再量這幾條都還有效，只有直立的深度那一句與後果的兩條要改。
- 記鋪設最後那次貼圖並上傳：每幀畫布上傳，就是 0035 記錄的 iPhone 崩潰原因。
- 鋪設用 GL 暫存（render target）保留「成員先合成、整張再混合」：多一批暫存的記憶體與切換，貼圖預算已經很緊。
- 開戰前從出戰名單靜態推出全部零件圖：要零件圖的地方約 15 處，特效序列的大小與光束的種子取自執行時的值。
- 照變換矩陣判斷貼地或直立：預先投影好的地面圖矩陣是等比的；`scaleY` 有兩個意思。
- 把所有 `drawImage` 出口改成結構化提交：出口 20 多處、很多 painter 靠 `save`／`translate`／`rotate` 疊變換，記錄器白拿這些；量測點 A 的 CPU 數字回來後再決定。

## 後果

- 鋪設從「群組混合」變成逐成員混合，成員重疊處會比現在亮；第 6 步逐地形比圖。
- `drawPart` 加 `ground` 是動到舊管線的等價改寫（呼叫端約 15 處），要用保真基準與 `perf:guard` 守。
- 橋每幀約 290～570 筆四邊形，鋪設另外依「成員 × 蓋到的格」展開。
- 貼圖預算：第 3 步之後記帳 111～138 MB，上限 192 MB；加上橋會畫到的零件圖與其他靜態來源，推估 191～220 MB。減量做法列在量測紀錄 §4，還沒選定。
- 戰鬥中才第一次畫到的零件圖會在那一幀上傳一張小圖；次數是量測點 A 之前要壓的數字（現在沒有預烘，一場 122～222 次）。
- `ARCHITECTURE.md` §5.2～§5.6 跟著改。

## 證據

- `docs/archive/plans/render-arch/bridge-measure.md`
- `docs/archive/plans/walls-audit-response.md` §1.1
- `docs/adr/0038-painter-bridge-and-layer-split.md`
- `docs/adr/0035-webgl-world-renderer-direction.md`
- `engine/renderers/lighting/MaskRecorder.ts`
- `engine/renderers/GroundDrape.ts`
- `engine/renderers/vfxparts/VFXPartStore.ts`
- `engine/render3d/backend/UploadCounter.ts`
