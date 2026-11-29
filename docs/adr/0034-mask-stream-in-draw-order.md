# 0034 打光的特效與玩法標示遮罩依繪製順序由 WebGL 畫

狀態：採用
日期：2026-11-29

## 背景

0032 把幾何遮罩（直立物）搬到 GL；特效遮罩與玩法標示遮罩仍是兩張 Canvas 2D 畫布：`LightingPass.tag` 把特效、投射物、危害、光環、貼地鋪設與射程、預警格照原樣再畫一次進去，直立物在上面 `destination-out` 挖洞，每幀整張上傳。
C 線量到打光的額外成本（`full − direct`）約 3 ms，其中兩張 Canvas 2D 遮罩的內容合計 2.1～2.5 ms，最大的一塊是貼地鋪設畫進特效遮罩（0.8～1.8 ms）；光暈多的奧義放出時，特效類重畫進特效遮罩一個視窗 2.0～2.5 ms（`docs/plans/gpu-vfx-mask.md` §2～§4）。
著色器只讀這兩張遮罩的 alpha（`shaders.ts` `shadeFrag`），所以它們可以變成一張 GL 貼圖的兩個通道。使用者 2026-11-28 要「現代化」，並授權主代理在新做法和舊 ADR 衝突時直接決定、舊管線沒用了直接拔掉。

## 決定

- 補 0032 的範圍：打光通道除了幾何遮罩，也用 GL 畫「依繪製順序的遮罩串流」（`engine/renderers/lighting/MaskStream.ts`）：一張遮罩解析度的 RGBA8 貼圖，r＝特效覆蓋率、g＝玩法標示覆蓋率。每一筆是一個 instance（來源貼圖、變換、來源矩形、不透明度、通道、混合、裁切），依加入的順序疊合，依（來源、混合、通道、裁切）切段。
- 「painter 畫了什麼」只有一個出處：打光通道在一張記錄用的 1×1 Canvas 2D（`MaskRecorder`）上照原樣跑同一個 painter，記下每一次 `drawImage` 當下的變換、不透明度、混合與裁切（凸多邊形換成裝置像素的半平面）。painter 不知道自己被記錄，打光目錄不重算位置。
- 混合照 Canvas 2D 的 alpha 規則：`lighter`＝相加封頂、`source-over` 與所有 blend mode＝a + d(1 − a)、`destination-out`＝d(1 − a)。記不下來的繪製（不是 `drawImage`、曲線或凹的裁切、其他混合、濾鏡與陰影）計數、不畫；`vfx-strip --lit` 把它們當失敗。一個通道搬進串流之前，要掃過 50 招奧義與凍結戰鬥全部是 0。
- 一個通道一次搬完：同一個通道不留一半在 Canvas 2D、一半在串流（兩邊各自挖洞再取聯集，剪影內部會差 (1 − c)·c·a₁a₂，c＝單位覆蓋率 0.68 時最多約 0.22）。過渡期著色器把同一通道的 Canvas 2D 與串流取聯集，搬完的通道只讀一邊。
- 直立物在遮罩上挖洞＝串流裡的一筆 `destination-out`：用同一個 painter 在記錄畫布上以和 Canvas 2D 相同的起始狀態（混合 `destination-out`、不透明度＝單位覆蓋率）重跑一次，所以 painter 自己設的絕對不透明度（屍體淡出）與加法疊層（障礙物的 glint）照原樣；加法疊層屬於通道內容，跟著它的通道走。挖洞不受地塊遮擋（同 Canvas 2D）。
- 來源圖（零件、精靈、液面）第一次用到時上傳成只有 alpha 的貼圖，和幾何遮罩共用一份快取（`AlphaTextureCache`）。快取鍵是圖本身與尺寸，所以只收不會原地重畫的靜態圖；每幀重畫的畫布不能當來源。
- 第一片（S0）只做地基：串流、記錄畫布、共用快取、直立物挖洞，兩個通道的內容都還在 Canvas 2D，外觀不變。之後的片（開案書 §5.2 的 S2 特效遮罩、S3 玩法標示遮罩）在這份 ADR 的範圍內，做了才把結果寫進「後果」；它們各自的做法（例如鋪設怎麼進串流）在那一片的 commit 與開案書 §7 記。

## 放棄的做法

- 改 painter 改呼叫一個打光專用的 API：要動十幾個 painter，而且「畫什麼」會有兩份；記錄畫布讓 painter 原樣不動。
- 幾何遮罩也改用 `MaskRecorder`：`SpriteCapture` 已在進入點、painter 主動呼叫 `SpriteCapture.blit`，`MaskRecorder` 在打光 chunk、靠覆寫 context 方法；兩者回答同一個問題（painter 貼哪幾張圖），這一包不動幾何遮罩那條已驗收的路，合併兩者列為後續。
- 玩法標示遮罩不挖洞、改在著色器用幾何遮罩擋：幾何遮罩不知道前後順序（開案書 §5.2）。
- 鋪設平面的 Canvas 2D 畫布每幀上傳成貼圖、在 GL 裡裁六角：省不到「讀已送出的 GPU 畫布當來源」那一份（`gpu-vfx-mask.md` §3.2），只是把讀取換成上傳。
- 把平面成員直接攤平進串流：遮罩那一格已有內容時 `lighter` 與 `screen` 的結果不同（開案書 §5.1），所以平面先畫進暫存、再逐格貼。
- 每一格的六角裁切各自成一段（uniform）：鋪設多的視窗一個平面約 145 格，切段數會吃掉省下的時間；改成每格一個中心（instance）＋本幀共用的形狀。

## 後果

- S0：每個直立物每幀在記錄畫布上多跑一次 painter，串流多一趟 GL 繪製（清空加挖洞），著色多讀一張貼圖。串流的兩個通道此時恆為 0，所以打光保真逐像素不變只證明沒有 GL 狀態外洩，不證明記錄與串流的正確性；正確性在搬第一個通道時用逐像素比對驗。實際成本見 `docs/plans/gpu-vfx-mask.md` §7。
- S2（特效遮罩搬進串流，Canvas 2D 特效遮罩刪掉）：鋪設照兩層混合，平面成員在 GL 暫存裡照世界那一趟再畫一次，每格由 GL 裁成同一個六角（`DrapeHexMask.DRAPE_HEX_RADIUS`），`GroundDrape.maskOnTile` 和 `drawOnTile` 共用逐格邏輯。凍結戰鬥的 `full − direct` 少約 1.1 ms（幾乎都是鋪設）；奧義本身多出來的那段沒有變便宜：特效 painter 每幀在世界與記錄畫布各跑一次，剩下的成本是這份 JS。暫存貼圖不問 FBO 完整性（RGBA8 一定可當 render target；問一次是數 ms 的同步）。玩法標示遮罩（S3）仍是 Canvas 2D。
- S3（玩法標示遮罩搬進串流 g 通道，最後一張 Canvas 2D 遮罩、它的上傳與 `tag` 裡對它的重畫刪掉）：OVERLAY op、地塊基礎疊層、棋座、`hidePedestalsBehind` 都在記錄畫布上照原樣再跑。記錄畫布因此多記三種繪製：純色凸多邊形 `fill`（純白來源圖貼在外框、裁成那個多邊形；六角填色走這條，不另寫「純色六角」instance）、純色 miter 接角的封閉凸多邊形 `stroke`（每條邊一塊梯形，接角分角線是硬邊；背水一戰的外框）、三參數 `drawImage`（原尺寸，棋座）；一個裁切狀態的半平面上限 10 → 12（棋座矩形 4＋地塊柱外形 8）。直立物挖洞一次記錄同時寫 r、g（同一個 painter、同一個覆蓋率；障礙物的加法疊層跟著挖洞一起進兩個通道，和 S2 時兩邊各畫一次的結果相同）。從此打光開啟時沒有 Canvas 2D 遮罩，著色只讀串流與幾何遮罩；成本與比對在開案書 §7。
- - 手機（WebKit）上 instanced 繪製、`gl.ALPHA` 上傳、記錄畫布覆寫 context 方法都沒有實測。第一次用到某張零件圖的那一幀要上傳它。
- 通道搬進串流之後，加入新的特效或玩法標示 painter 時只能用 `drawImage`、凸多邊形 `clip`、純色凸多邊形 `fill` 與純色封閉凸多邊形 `stroke`（其他繪製在打光開啟時不進遮罩，會被當成環境壓暗）；`vfx-strip --lit` 會把它當失敗。

## 證據

- `docs/plans/gpu-vfx-mask.md`
- `engine/renderers/lighting/MaskStream.ts`
- `engine/renderers/lighting/MaskRecorder.ts`
- `engine/renderers/lighting/AlphaTextureCache.ts`
- `engine/renderers/lighting/LightingPass.ts`
- `tests/MaskRecorder.test.ts`
- `docs/adr/0032-gpu-geometry-mask.md`
