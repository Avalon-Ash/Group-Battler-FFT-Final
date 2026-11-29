# 0034 打光的特效與玩法標示遮罩依繪製順序由 WebGL 畫

狀態：採用
日期：2026-11-29

## 背景

0032 把幾何遮罩（直立物）搬到 GL；特效遮罩與玩法標示遮罩仍是兩張 Canvas 2D 畫布：`LightingPass.tag` 把特效、投射物、危害、光環、貼地鋪設與射程、預警格照原樣再畫一次進去，直立物在上面 `destination-out` 挖洞，每幀整張上傳。
C 線量到打光的額外成本（`full − direct`）約 3 ms，其中兩張 Canvas 2D 遮罩的內容合計 2.1～2.5 ms，最大的一塊是貼地鋪設畫進特效遮罩（0.8～1.8 ms）；光暈多的奧義放出時，特效類重畫進特效遮罩一個視窗 2.0～2.5 ms（`docs/plans/gpu-vfx-mask.md` §2～§4）。
著色器只讀這兩張遮罩的 alpha（`shaders.ts` `shadeFrag`），所以它們可以變成一張 GL 貼圖的兩個通道。使用者 2026-11-28 要「現代化」，並授權主代理在新做法和舊 ADR 衝突時直接決定、舊管線沒用了直接拔掉。

## 決定

- 補 0032 的範圍：打光通道除了幾何遮罩，也用 GL 畫「依繪製順序的遮罩串流」（`engine/renderers/lighting/MaskStream.ts`）：一張遮罩解析度的 RGBA8 貼圖，r＝特效覆蓋率、g＝玩法標示覆蓋率。每一筆是一個 instance（來源貼圖、變換、來源矩形、不透明度、通道、混合、裁切），依加入的順序疊合，依（目的、來源、混合、通道、裁切）切段。
- 「painter 畫了什麼」只有一個出處：打光通道在一張記錄用的 1×1 Canvas 2D（`MaskRecorder`）上照原樣跑同一個 painter，記下每一次 `drawImage` 當下的變換、不透明度、混合與裁切（凸多邊形換成裝置像素的半平面）。painter 不知道自己被記錄，打光目錄不重算位置。
- 混合照 Canvas 2D 的 alpha 規則：`lighter`＝相加封頂、`source-over` 與所有 blend mode＝a + d(1 − a)、`destination-out`＝d(1 − a)。記不下來的繪製（不是 `drawImage`、曲線或凹的裁切、其他混合、濾鏡與陰影）計數、不畫，量測工具與 `vfx-strip` 把它們當失敗；通道搬之前要掃過 50 招奧義全部是 0。
- 一個通道一次搬完：同一個通道不留一半在 Canvas 2D、一半在串流（兩邊各自挖洞再取聯集，剪影內部會差 (1 − c)·c·a₁a₂）。
- 貼地鋪設照原本的兩層混合：每個平面先在 GL 暫存貼圖裡照成員自己的混合畫一次，再逐格用平面的混合貼進串流，裁成該格的六角（每格一個中心、本幀共用一個形狀；取代 Canvas 2D 的三色層，只在遮罩那一趟）。
- 直立物在遮罩上挖洞＝串流裡的一筆 `destination-out`：用同一個 painter 在記錄畫布上以和 Canvas 2D 相同的起始狀態（混合 `destination-out`、不透明度＝單位覆蓋率）重跑一次，所以 painter 自己設的絕對不透明度（屍體淡出）與加法疊層（障礙物的 glint）照原樣。挖洞不受地塊遮擋（同 Canvas 2D）。
- 來源圖（零件、精靈、液面）第一次用到時上傳成只有 alpha 的貼圖，和幾何遮罩共用一份快取（`AlphaTextureCache`）。

## 放棄的做法

- 鋪設平面的 Canvas 2D 畫布每幀上傳成貼圖、在 GL 裡裁六角：省不到「讀已送出的 GPU 畫布當來源」那一份（`gpu-vfx-mask.md` §3.2），只是把讀取換成上傳。
- 把平面成員直接攤平進串流：遮罩那一格已有內容時 `lighter` 與 `screen` 的結果不同（§5.1）。
- 改 painter 改呼叫一個打光專用的 API：要動十幾個 painter，而且「畫什麼」會有兩份；記錄畫布讓 painter 原樣不動。
- 玩法標示遮罩不挖洞、改在著色器用幾何遮罩擋：幾何遮罩不知道前後順序（開案書 §5.2）。
- 每一格的六角裁切各自成一段（uniform）：鋪設多的視窗一個平面約 145 格，切段數會吃掉省下的時間。

## 後果

- 見 `docs/plans/gpu-vfx-mask.md` §7（實際結果）。
- 手機（WebKit）上 instanced 繪製、`gl.ALPHA` 上傳、記錄畫布覆寫 context 方法都沒有實測。第一次用到某張零件圖的那一幀要上傳它。
- 加入新的特效 painter 時，只能用 `drawImage` 與凸多邊形 `clip`（其他繪製在打光開啟時不進遮罩，會被當成環境壓暗）；`vfx-strip --lit` 會把它當失敗。

## 證據

- `docs/plans/gpu-vfx-mask.md`
- `engine/renderers/lighting/MaskStream.ts`
- `engine/renderers/lighting/MaskRecorder.ts`
- `engine/renderers/lighting/DrapeMaskGl.ts`
- `engine/renderers/lighting/AlphaTextureCache.ts`
- `engine/renderers/lighting/LightingPass.ts`
- `docs/adr/0032-gpu-geometry-mask.md`
