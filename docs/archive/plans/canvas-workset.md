# 畫布工作集量測（canvas-workset，2026-11-29）

> B 線（輪班，工作樹 `C:\Git\_wt_soak_hang`、分支 `perf/canvas-workset`，從 main `90fdec3f` 開）。只加量測工具與本文件，**沒有改產品程式**（`git diff main --stat` 只有 `tools/ui-e2e/**`、`package.json` 的兩個 script 和本檔）。
> 來由：`docs/archive/plans/soak-hang.md` §4：長跑時 renderer 行程記憶體開頭幾分鐘長到 0.9～1.1 GB，上一棒懷疑是 2D 畫布點陣（存活畫布約 1,050 → 2,100 張、120 → 150 MPx）。手機預設開打光，使用者擔心分頁被回收。
> 機器與環境：RTX 4070（每次由頁面讀 `UNMASKED_RENDERER_WEBGL`，全部是 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 …)`）、Edge 158.0.4370.45 無頭、開發伺服器、展示模式 1×（時間倍率 1）、1600×900、DPR 1。行程記憶體是 Windows PowerShell 量的私有位元組（browser、renderer、GPU）。
> 所有數字都來自 `tools/ui-e2e/out/canvas-workset/` 下的原始檔（不進版控）；每個表前面寫了產生它的指令。指令都是 `node tools/ui-e2e/with-heavy.mjs --what=<名> --max-min=10 -- <指令>` 包起來占 HEAVY，下面只寫內層指令。

## 0. 結論

1. **畫布像素在 GPU 行程，不在 renderer。** 校準（§3.1）：沒有 `willReadFrequently` 的 2D 畫布，每百萬像素 GPU 行程 +3.1～4.2 MB（≈ 4 B/px）、renderer +0.0～0.1 MB（512² 以上；256² 兩次校準分別 0.3 與 2.3，雜訊）；有 `willReadFrequently` 的相反（renderer +3.8～5 MB／MPx、GPU 0）。遊戲裡 2,268 張畫布只有 1 張是 `willReadFrequently`（96×128，0.01 MPx），傾印裡 renderer 的 CPU 點陣畫布（`canvas/ResourceProvider/SkSurface`）是 **0 張**。所以「renderer 0.9～1.1 GB 是 2D 畫布」不成立；畫布工作集的成本在 GPU 行程（存活畫布估計中位 ≈ 730 MB，峰值 1.09～1.17 GB；GPU 行程 1.8～2.0 GB 中位）。
2. **renderer 的成長約 500 MB 是「已經沒人用、還沒被回收的垃圾」，不是存活的東西。** 結尾一次記憶體傾印或強制 GC 就把 renderer 從 928～1022 MB（`clean`、`clean2`）降到 491～500 MB，`lit0_clean` 648 → 338；活著的畫布張數幾乎不變（2,268 → 2,158）。GPU 行程在 `clean` 持平（1913 → 1897 MB），在 `clean2` 也掉了（2752 → 1818 MB，那是畫布與暫存一起被回收，§3.3）。每 30 秒強制 GC 的對照跑，renderer 全程 298 → 558 MB。強制 GC 後剩下的 +100～130 MB（對 t=31 s）才是存活的成長。量到的來源只有 `getImageData` 的緩衝（§3.3：做完一批讀回，renderer 多留約 45～55% 的緩衝量，GC 後全數歸還，一般畫布與 `willReadFrequently` 畫布都一樣，四次校準重現；引擎每 20 場讀回約 240～460 MB ⇒ 約 120～230 MB 待收）；另有一項是**推算**：18 場約建 13,000 張畫布，64²～128² 的死畫布每張 6～20 KB，若一半待收約 40～130 MB（但遊戲的畫布多半比 128² 大，校準在較大尺寸時 renderer 不穩定，沒有在遊戲頁上直接量）。`createImageBitmap`＋`close()`、fetch→blob 在 renderer 都不留（−3～+2 MB）。量到加推算合計約 160～360 MB，**只占垃圾（430～530 MB）的一半上下**，其餘沒有歸因。
3. **畫布的暫時峰值（GPU 行程比中位高 420～730 MB）來自場景切換時舊畫布「丟了但還沒回收」。** 丟棄測試（§3.2）：丟掉的畫布在 GPU 行程留著，直到 GC 才還（丟完 +31～308 MB、GC 後 −14～−350 MB，三次校準），renderer 的增量隨尺寸不穩定。普查數的是「還沒被回收的畫布」，所以普查峰值（估計 1.09～1.17 GB）與中位（730 MB）的差 364～437 MB，跟 GPU 行程的峰值高出中位 420～730 MB 同量級；結尾強制 GC 後普查只少 110 張／58 MB（2,268 → 2,158 張，829 → 771 MB），說明平常的「死畫布」只占峰值的一部分，峰值是場景切換那幾秒的舊畫布加新畫布同時存在。這與數字一致，但沒有逐場景切換量。對照 `GroundDrape` 已經在釋放時把 `width = height = 0`；`TerrainBlockCache`（18 場建 6,286 張、回收 6,031 張）沒有。
4. **打光開關對畫布工作集沒有影響**（中位 726／744／727 MB，三次相同）；強制 GC 後的 renderer 殘留 lit=1 是 491／500／500、lit=0 是 337／375，打光約多 +125～160 MB（兩種各 2～3 次，趨勢一致，但樣本小）。GC 前的 renderer 峰值雜訊大：lit=0 是 644／711，早先 B 線 c4 raw（另一支工具、lit=0、20 場）是 943，lit=1 是 928／1022，所以**GC 前的差不能算打光的成本**。手機（393×852、DPR 3）畫布存活量中位 485 MB、最高 629 MB（§4）。
5. **`--reuse-atlas-blob`：Playwright 下 browser 行程不再長**（8.5 分鐘 72 → 72 MB，原樣是 72 → 644 MB）；沒有 Playwright 時，遊戲跑 20 場 browser 本來就平（66～82 MB）；但一口氣 120 次 fetch→blob 不給 GC 時，browser 行程會暫時多 157～163 MB，GC 後歸還（§3.3），所以那是「待收的 blob」，Playwright 掛著時 GC 收不掉。已改成 `soak.mjs` 預設開（§5）。

## 1. 工具

`npm run perf:canvas-workset -- <參數>`（`tools/ui-e2e/canvas-workset.mjs`，用 `npm run perf:heavy -- --what=<名> -- node tools/ui-e2e/canvas-workset.mjs ...` 包 HEAVY）。為什麼不是 `soak.mjs`：~1 GB 的曲線只在「頁面上沒有 DevTools 工作階段」時出現，所以這支自己起 Edge，計數器由開發伺服器注入 `index.html`（`transformIndexHtml`），頁面定時 POST 普查回來，行程記憶體與 `Tracing.requestMemoryDump`（memory-infra）走瀏覽器層級 CDP，不 attach 頁面。

- 頁面計數器：包住 `document.createElement('canvas')`、`new OffscreenCanvas`、`getContext`（記 context 種類與 `willReadFrequently`）、`getImageData`／`toDataURL`／`toBlob`／`convertToBlob`（讀回次數與像素）、`Response.blob`、`createImageBitmap`；建立者取呼叫堆疊裡最近的幾個專案檔名（`A<B<C`＝由近到遠）。每 15 秒一份普查：依「建立者｜kind｜ctx｜wrf」分組的張數、尺寸分佈、累計建立／已回收／建 context 數、讀回次數。
- `--mode=game`（展示模式 1×）、`--mode=calibrate`（校準頁：開一批批已知尺寸的畫布，量行程增量；之後固定做「丟棄」與「讀回／解碼」兩組測試，`--no-churn` 跳過）。`--lit=1|0`、`--minutes`、`--matches`、`--dumps=<秒,…>`／`--dumps-every=<秒>`（週期傾印）、`--gc-every=<秒>`（對照：頁面定時強制 GC）、`--calib-gc`、`--inject-leak`（自我驗證）、`--report=<json>`（不開瀏覽器重印）。
- 結尾固定序列（每步後都量行程記憶體）：light 傾印 → 2 s → 完整傾印 → 強制 GC 普查 → 傾印 → `Memory.simulatePressureNotification critical`。
- 自我驗證：`--inject-leak`（`selftest.log`）：每場多留 6 張 1024² 的 GPU 類畫布與 6 張 `willReadFrequently` 的，工具要抓到、分對類（`injectVerdict` PASS）。
- `npm run perf:heavy`（`tools/ui-e2e/with-heavy.mjs`、`lib/heavy-lock.mjs`）：HEAVY 鎖的單一實作（占用後讀回比對、一次 ≤10 分鐘、兩次占用間隔 ≥2 分鐘、放鎖前比對一字不差才刪、只結束自己的子行程）。`soak.mjs` 的 `--heavy` 與 `soak-raw.mjs` 還各有一份舊的，沒動（不要抄第三份）。

## 2. 存活畫布的清單

指令（四次，皆 `node tools/ui-e2e/canvas-workset.mjs ...`，無週期傾印；`game_lit1_clean`、`game_lit1_clean2` 的參數 `--lit=1 --minutes=8.3／8.6 --matches=20`，`game_lit1_gc30` 多 `--gc-every=30`，`game_lit0_clean` 是 `--lit=0 --minutes=8.3 --matches=20`）。普查 15 秒一份，取 t≥30 s 的列。MB ＝ 存活畫布像素 × 4 B（估計）。

| 跑法 | 場 | renderer t≈31 → 511 s | 結尾強制後 renderer | GPU 中位／最大 | 畫布估計中位／最大 | 張數中位／最大 | browser |
| :-- | --: | :-- | --: | :-- | :-- | :-- | --: |
| lit=1 `game_lit1_clean` | 18 | 361 → 1022 | 491 | 1960／2380 | 726／1090 | 2136／2368 | 66～82 |
| lit=1 `game_lit1_clean2`（重複） | 20 | 409 → 928 | 500 | 2005／2480 | 744／1171 | 1970／2585 | 67～79 |
| lit=1 `game_lit1_gc30`（每 30 s 強制 GC） | 21 | 298 → 558（中位 537） | 500 | 1919／2535 | 732／1134 | 1990／2461 | - |
| lit=0 `game_lit0_clean` | 18 | 324 → 644 | 337 | 1829／2560 | 727／1164 | 1986／2540 | - |
| lit=0 `game_lit0_clean2`（重複，`--minutes=8.6`） | 19 | 282 → 711 | 375 | 1937／2458 | 716／978 | 2053／2616 | 67～79 |

（`node tools/ui-e2e/out/canvas-workset/summ.cjs <名>` 與 `tab.cjs` 產生；場數：1× 一場約 28 秒，見 §7 偏離。）

依建立者（中位張數／中位 MB（最大 MB），五次並排；前 12 名＋合計；`node tools/ui-e2e/out/canvas-workset/tab.cjs`，建立者取前兩個檔名）：

| 建立者 | lit=1 #1 張數／中位 MB（最大） | lit=1 #2 | lit=1 gc30 | lit=0 #1 | lit=0 #2 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| GroundDrape<RenderDispatcher | 36／124（390） | 32／133（665） | 32／129（487） | 36／144（520） | 36／130（427） |
| TerrainRenderer<TerrainBlockCache | 335／122（237） | 338／130（330） | 312／119（206） | 381／143（316） | 356／131（272） |
| VFXPartStore<VFXPlayer | 370／109（131） | 370／105（132） | 375／118（141） | 380／119（128） | 331／95（128） |
| VFXPartStore<UnitIndicatorPainter | 56／88（105） | 56／83（109） | 61／99（112） | 55／86（91） | 48／65（97） |
| SpriteAtlasStore | 25／60（90） | 22／55（88） | 23／59（84） | 20／56（83） | 22／59（89） |
| VFXPartStore<UnitAuraPainter | 102／54（54） | 102／54（54） | 95／50（54） | 99／54（54） | 100／54（54） |
| TerrainLoopAtlas<SurfacePainter | 130／51（59） | 42／49（51） | 130／51（66） | 106／51（51） | 81／46（51） |
| ObstacleSpriteStore<sprites | 49／23（49） | 36／6（49） | 54／29（50） | 50／29（50） | 22／24（47） |
| GlowTextCache<TextPainter | 198／14（18） | 201／15（20） | 193／14（18） | 196／15（20） | 200／14（20） |
| background<RenderPipeline | 4／13（13） | 4／13（13） | 4／13（13） | 4／13（13） | 3／13（13） |
| LightingPass<LightingGate | 4／12（12） | 4／12（12） | 4／12（12） | - | - |
| ? | 2／10（10） | 2／10（10） | 2／10（10） | 2／10（10） | 2／10（10） |
| 全部 | 2136／726（1090） | 1970／744（1171） | 1990／732（1134） | 1986／727（1164） | 2053／716（978） |

最後一份普查（`game_lit1_clean`，t=511 s，`node tools/ui-e2e/canvas-workset.mjs --report=…game_lit1_clean.json`）的完整表在 `game_lit1_clean.report.txt`。要點：

- 類別：`canvas/2d/wrf=0` 2,266 張、216.1 MPx、824 MB；`canvas/webgl2` 1 張（`LightingPass`，1.3 MPx）；`wrf=1` 1 張（`PoisonMaterialStore` 96×128）。`OffscreenCanvas`、ImageBitmap、WebGL 畫布的存活數都是 0 或 1。
- 單張最大：`GroundDrape` 的 1024²×28、2048²×4（176 MB）；`TerrainLoopAtlas<HazardPainter` 的 2002×480×7；`UnitIndicatorPainter` 的 808²×14、1064²×10、516²×13；`SpriteAtlasStore` 的 1024×1166×4。
- 平台期：除了 `GroundDrape`（場景換時 9 → 390～665 MB 的鋸齒）與 `TerrainBlockCache`（18～316 MB 鋸齒），其他建立者第 2 份普查到最後一份普查的差都在平台期內（`VFXPlayer` 400 張上限、`UnitAura` 102 張、`ObstacleSpriteStore` 約 50 張）；它們是畫布工作集的「底」，不是時間上的成長。
- 回收：`TerrainBlockCache` 累計建立 6,286／已回收 6,031、`GlowTextCache` 4,506／4,277、`GroundDrape` 1,072／1,036、`SpriteAtlasStore` 496／471、`UnitAfterimagePainter` 1,678／1,584。

## 3. 畫布解釋了多少 renderer 的成長

### 3.1 校準：畫布像素在哪個行程

指令：`node tools/ui-e2e/canvas-workset.mjs --mode=calibrate --calib-gc --calib-sizes=32x32,64x64,128x128,256x256,512x512,1024x1024,2048x2048 --out=calibrate_gc`（每批約 16 MPx，畫進去、畫到螢幕，3 秒後量）。512² 以上的 wrf=0 結果穩定（256² 在兩次校準的 renderer 分別是 0.34 與 2.25 MB／MPx，雜訊）：

| 尺寸 | wrf | renderer MB／MPx | GPU MB／MPx |
| :-- | --: | --: | --: |
| 512²～2048²（wrf=0，三個尺寸） | 0 | 0.0～0.1 | 3.1～4.2 |
| 256²～2048²（wrf=1；1024²／2048² 兩批合計） | 1 | 3.8～5.1 | 0 前後 |

32²～128² 的批次受 GC 與 GPU 釋放延遲影響（同一份資料裡有 −242／+151 MB 與 −299／+428 MB 這種前後批次互相補償的列），這三個尺寸不能用單批數字；改看 §3.2 的丟棄測試與傾印。傾印（`game_lit1_clean` end）的 renderer 分配器：`canvas/ResourceProvider_*/CanvasResource_*` 2,145 個節點 767 MB（這是 renderer 對 GPU 資源的記帳，不是 renderer 的私有記憶體）、`SkSurface` 0 張；GPU 行程 `gpu/shared_images` 807 MB。

### 3.2 丟棄的畫布：renderer 幾乎不留，GPU 行程留到 GC

指令：`node tools/ui-e2e/canvas-workset.mjs --mode=calibrate --calib-gc --calib-sizes=256x256 --out=calibrate_native`（丟棄測試是每個尺寸開約 24 MPx 的畫布、畫一下、不留參考、不呼叫 gc，3 秒後量，再呼叫 gc 兩次、3 秒後量）。

| 尺寸 | 張數 | 預期 MB | 丟完 renderer Δ | 丟完 GPU Δ | GC 後 renderer Δ | GC 後 GPU Δ |
| :-- | --: | --: | --: | --: | --: | --: |
| 64² | 4000 | 63 | +78 | +308 | −64 | −46 |
| 128² | 1465 | 92 | +20 | +87 | −20 | −343 |
| 256² | 367 | 92 | −79 | +96 | −3 | −31 |
| 512² | 92 | 92 | 0 | +47 | −1 | −58 |
| 1024² | 23 | 92 | 0 | +81 | −1 | −80 |

（`calibrate_gc` 的同一組測試：丟完 renderer +39／+9／+4／0／−1 MB、GPU +282／+45／+50／+75／+38 MB，GC 後 GPU −49／−62／−227／−95／−38。小畫布那一列的 renderer +39 MB（每張 10 KB）在 GC 後歸還。）

換算：64²～128² 的死畫布 renderer 每張 6～20 KB（三次校準：64² ×4000 丟完 +39／+78／+79 MB，128² ×1465 +9／+20／+19 MB，GC 後都歸還）；256² 以上不穩定（−79～+155 MB，GC 後歸還量與之對不上，是非同步釋放的雜訊）。存活的 2,000 張畫布不會有這個成本，所以以存活數算 ≲ 40 MB；GPU 行程在丟棄後到 GC 之前仍持有該畫布的點陣（丟完 +31～308 MB）。所以**存活**的畫布不能解釋 renderer 的 +660 MB（≲ 40 MB，約 6%）；死掉還沒收的小畫布另算（§3.3）；畫布能解釋 GPU 行程的暫時峰值。

### 3.3 renderer 約 500 MB 的垃圾是什麼

- 事實（`game_lit1_clean`、`clean2`、`gc30`、`lit0_clean` 的結尾序列，指令見 §2）：`clean2` 結尾：light 傾印前 936.6 → light 傾印後 527.0 → 完整傾印前 676 → 完整傾印後 502.9 → 強制 GC 後 498.5 → 記憶體壓力（critical）後 499.0 MB（renderer）；GPU 2752 → 2667 → 2341 → 2054 → 1818 → 1855；browser 67～79。`lit0_clean`：完整傾印 648 → 338（renderer）。傾印前後各分配器根幾乎沒變（`game_lit1_clean`：malloc 219.2 → 218.3、blink_gc 171.7 → 167.9、cc 61.5 → 52.3，canvas 776.8 → 760.6），私有記憶體卻掉了 510 MB。**memory-infra 的分配器帳看不到這 500 MB**：它是已經釋放、還沒還給作業系統的記憶體（allocator 持有）或不在 memory-infra 追蹤內的緩衝。
- 傾印與強制 GC 都會改變曲線：light 傾印（不含各分配器細節）就已經釋放 410 MB（936.6 → 527.0）。**任何週期傾印的跑法都是被擾動的**（`game_lit1` 的 `--dumps-every=60`：renderer 在 315～790 MB 之間鋸齒，不能拿來看成長；本文的曲線一律用沒有傾印的跑法）。
- 疑犯一：`getImageData` 的 ImageData 緩衝。指令：`node tools/ui-e2e/canvas-workset.mjs --mode=calibrate --calib-gc --calib-sizes=256x256 --out=calibrate_fetch2`（`calibrate_wrf0` 是同一組、較早的順序，數字一致；這一節的讀回列在 `calibrate_native`、`calibrate_fetch`、`calibrate_wrf0`、`calibrate_fetch2` 四次跑中重現，差 ≤7 MB）：

| 操作 | 緩衝合計 | 做完 renderer Δ | GC 後 renderer Δ | GC 後 GPU Δ |
| :-- | --: | --: | --: | --: |
| `getImageData` 1024×1166 ×42，一般畫布（wrf=0，`SpriteAtlasStore` 的實際情況；`calibrate_wrf0`） | 191 MB | +87 | −87 | −7 |
| `getImageData` 1024×1166 ×42，`willReadFrequently` 畫布 | 191 MB | +92／+86（兩次） | −92／−94 | 0／−5 |
| `getImageData` 2048×1024 ×24 | 192 MB | +105 | −105 | 0 |
| `createImageBitmap`＋`close()` 1024×1166 ×42 | 191 MB | −3 | −6 | −6 |
| fetch → blob → `createImageBitmap`＋`close()`（單位圖集 1.2 MB ×120，**第一組**，快取還冷） | 146 MB | −1 | 0 | 0 |
| fetch → blob（同一張 ×120，第二組） | 146 MB | +1 | −1 | 0 |
| fetch → blob → `createImageBitmap`＋`close()`（×120，第三組） | 146 MB | +1 | −2 | 0 |

  兩種畫布（一般與 `willReadFrequently`）的 `getImageData` 做完 renderer 都多留約 45～55% 的緩衝量，GC 後全數歸還，GPU 行程不動；`createImageBitmap`＋`close()` 不留。**fetch→blob 在 renderer 不留，但 browser 行程會**：同一次校準量到 browser 做完 +161（fetch→blob）、+157（第三組 fetch→blob→bitmap，第一組冷快取時只 +1），GC 後 −157／−161，也就是每次圖集 fetch 在 browser 行程待收約 1.3 MB，和 B 線 00:44 的對照（同一頁不經 Playwright，120 次 browser 60 → 232 MB）一致。遊戲 20 場約 200 次圖集 fetch，browser 全程 66～82 MB，因為 GC 一直在收。引擎的讀回量（頁面計數器，20 場）：`SpriteAtlasStore` 48.5／54.9／99.9 MPx、`PoisonMaterialStore` 10.8／17.0／14.3 MPx（`lit0_clean`／`lit1_clean2`／`lit0_clean2`），合計 59.7／72.2／114.6 MPx ≈ 239／289／458 MB；另有圖集 blob 201 個 158 MB、`createImageBitmap` 201 次共 151.8 MPx（解碼 607 MB，全部 `close()`）。這個量 × 約 50% ≈ 120～230 MB。另外，遊戲 18 場累計建立約 13,000 張畫布（`TerrainBlockCache` 6,286、`GlowTextCache` 4,506、`UnitAfterimagePainter` 1,678、`SpriteAtlasStore` 496、…），若平均 6～20 KB 的死畫布記帳有一半在結尾時待收，約 40～130 MB。兩者合計約 190～275 MB，**只占垃圾 430～530 MB（`clean`／`clean2` 的 928～1022 − 約 500）的一半上下**，其餘沒有歸因；要找剩下的得在遊戲頁上做二分（逐一停掉某個建立者），本文沒有做。
- 對照：每 30 秒強制 GC（`game_lit1_gc30`）renderer 全程 298 → 558 MB（中位 537）、沒有 1 GB 的階梯。階梯（約 60 s、220 s、360 s 各一步）出現在「GC 沒跑」的跑法，與 GC 時機相關，不是存活集在長。
- 強制 GC 後的殘留（renderer）：lit=1 三次 491／500／500 MB，lit=0 兩次 337／375 MB；對 t≈31 s（lit=1：361、409）仍多 +100～130 MB，是存活的成長；分配器根（`game_lit1_clean` end_gc）：canvas 760.6（記帳）、malloc 218.3（含一塊 128 MB 的 directMap，倍增 16 → 64 → 128 MB，來源未查明）、blink_gc 167.9、shared_memory 72.5、gpu 62.3、cc 52.3、v8 27.4。JS heap 36～74 MB，不是來源。

### 3.4 GPU 行程

`game_lit1_clean` end 傾印：`gpu` 根 1322 MB（`gpu/shared_images` 807、`gpu/dawn` 438，其中 texture 2,294 個 404.5 MB）、`skia` 395、`malloc` 142。`shared_images` 與存活畫布估計（829 MB）相當；`dawn` 的 texture 數量與畫布張數相同，**很可能是同一批畫布的另一筆記帳**（沒驗證，所以不把它加進畫布成本；成本換算以 §3.1 的校準 4 B/px 為準）。GPU 行程中位 1.83～2.0 GB，其中畫布約 730 MB，其餘（基底 1.4～1.6 GB 含驅動、合成表面等）本文沒有拆開。

## 4. 手機估計（標記為估計）

指令：`npm run perf:mem -- 420`（`tools/ui-e2e/mem-probe.mjs`：iPhone 解析度 393×852、DPR 3、觸控、展示模式 420 秒，網址只有 `?mute`，打光依預設）。**它只量畫布（WeakRef 普查）與 JS heap，不量行程記憶體。**

| 項目 | 數值 |
| :-- | :-- |
| 場數／錯誤 | 15／0 |
| 存活畫布 MB（×4 B） | 中位 485、最高 629（t=404 s）、最後 590 |
| 存活畫布張數 | 中位 1,830、最高 2,469 |
| JS heap MB | 中位 45、最高 70 |
| 最高時的組成 | `VFXPartStore` 系（`VFXPlayer`、`UnitIndicatorPainter`、`UnitAuraPainter` 等）647 張 283 MB、`GroundDrape` 52 張 87 MB、`SpriteAtlasStore` 30 張 85 MB、`TerrainLoopAtlas` 82 張 50 MB、`ObstacleSpriteStore` 46 張 48 MB、`TerrainRenderer` 214 張 28 MB |

估計：把桌機校準的「畫布 ≈ 4 B/px、在 GPU 側」套到手機，畫布成本中位 ≈ 485 MB、峰值 ≈ 630 MB（比中位高 30%；桌機 1×：中位 727 → 峰值 1,164，高 60%）。這是 4 B/px 的像素記帳；**iOS／WebKit 怎麼把這些算進分頁的記憶體上限（jetsam）沒有量過**，也沒有證據說 WebKit 有 Chromium 那 500 MB 的「GC 前垃圾」。桌機上讓 renderer 破 1 GB 的主要是垃圾而不是畫布，所以「手機分頁被回收」的風險來源要在 iPhone 實機看（記憶體峰值、是否在場景切換那幾秒），本文能給的是畫布峰值的上界與組成。

## 5. `--reuse-atlas-blob`

指令：`node tools/ui-e2e/soak.mjs --mode=showcase --lit=0 --scale=5 --minutes=8.5 --reuse-atlas-blob --out=reuse_showcase_lit0.json`（Playwright；對照組是 `out/soak/final_showcase_lit0`：同參數、不加旗標）。MB 是 browser／renderer／GPU。

| 局數（約 t 秒） | 原樣 fetch／browser／renderer／GPU | 重用 blob fetch／重用數／browser／renderer／GPU |
| :-- | :-- | :-- |
| #1（8～14 s） | 18／72／220／1768 | 11／1／66／209／1710 |
| #9（85～91 s） | 128／162／340／2144 | 95／77 次／72／317／1851 |
| #25（234～238 s） | 302／309／374／2115 | 275／255 次／72／391／2404 |
| #41（388～389 s） | 495／475／393／2099 | 488／468 次／72／413／2165 |
| 結尾（553 s／501 s） | 694／644／408／2115 | 593／573 次／72／441／2159 |

browser 行程在 Playwright 下每場長約 +1 MB（跟 fetch 本體量 524 MB 同量級），重用 blob 之後 72 → 72 MB；renderer（441 vs 408）與 GPU（2.1～2.4 GB）不受影響。沒有 Playwright 時（本工具的所有跑法）browser 從頭到尾 66～82 MB。**結論：browser 行程的長期成長是 Playwright／CDP 掛著時圖集 fetch 本體被留住（GC 收不掉），遊戲自己在沒有 Playwright 時 browser 全程 66～82 MB；工具預設開它。注意：預設開之後 `soak.mjs` 的 browserMB GROWTH 判定不再監看「圖集 fetch」這條路，要看它得加 `--no-reuse-atlas-blob`。** 已改：`soak.mjs` 預設重用（`--no-reuse-atlas-blob` 關，要量「圖集每次重新 fetch」本身的成本才關）。

## 6. 給 A 線的提案（只列、不改）

排序依「預期省多少 × 風險」。預期值是用本文的 4 B/px 與丟棄測試推的，沒有實測改動後的效果；改完用 `npm run perf:canvas-workset` 的 game 模式與 `--gc-every` 對照重量。

| # | 做什麼 | 檔案 | 預期省 | 風險 |
| :-- | :-- | :-- | :-- | :-- |
| P1 | 畫布丟掉前明確釋放：`canvas.width = canvas.height = 0`（`GroundDrape.ts` 143、161、163 已有這做法）。優先 `TerrainBlockCache` 的 `clear()`／各 `evict*`（只 `themeMap.clear()`／`intMap.delete`，沒釋放；18 場建 6,286 張）、`GlowTextCache`（4,506／4,277）、`UnitAfterimagePainter`（1,678／1,584）（`SpriteAtlasStore` 416、420 行的暫存畫布已經有這做法） | `engine/renderers/grid/TerrainBlockCache.ts`、`engine/renderers/hud/GlowTextCache.ts`、`engine/renderers/units/painters/UnitAfterimagePainter.ts` | GPU 行程峰值：中位以上的 420～730 MB 裡，場景切換時「丟了還沒回收」的那部分（丟棄測試：丟完 GPU 持有 38～308 MB 直到 GC）。桌機估計 300～400 MB（上界是峰值高出中位的 420～730 MB）；手機峰值比中位高約 144 MB，按比例估計 100 MB 內。另有 renderer 側的死畫布記帳，估計 40～130 MB（§3.3，6～20 KB × 待收的一半） | 釋放後仍被引用會畫出空白（要確認沒有其他地方留著同一張畫布的 drawImage；`GroundDrape` 的做法可抄）；同一幀還在畫的畫布要等幀末釋放 |
| P2 | 圖集載入路徑少產垃圾：`SpriteAtlasStore` 的 `getImageData`（約 49～100 MPx／20 場）、`PoisonMaterialStore` 的 `getImageData`（約 11～17 MPx）改成不讀回（用 canvas 合成運算或 GPU 色彩映射）或重用同一份緩衝 | `engine/renderers/units/SpriteAtlasStore.ts`（第 109～113 行 fetch→blob→bitmap；第 350 行 `getImageData` 逐帶讀回）、`engine/renderers/status/PoisonMaterialStore.ts`（第 113 行）、`engine/renderers/grid/ObstacleSpriteStore.ts`（第 272 行） | renderer 垃圾：讀回約 240～460 MB／20 場 × 約 50%（實測做完一批留 45～55%）≈ 120～230 MB 的峰值；fetch→blob 與 `createImageBitmap`＋`close()` 在 renderer 不留，在 browser 行程每次待收約 1.3 MB（120 次 ≈ 160 MB，GC 後歸還，§3.3），所以「每張圖集只抓一次、留 Blob」只是把 browser 行程那一小段待收（遊戲裡 browser 全程 66～82 MB）壓平，**不是** renderer 的修法；Playwright 下它才重要（§5，工具已處理），除非 iPhone 上量到 browser／網路行程的 blob 也算分頁記憶體，否則不為這個動產品；**不會改變強制 GC 後的殘留（約 500 MB）** | 色彩映射改寫要過 `perf:fidelity`（保真基準）；不能退回 `<img>`（`SpriteAtlasStore` 檔頭記著 10-27 量過 `<img>` 會依網址留解碼點陣） |
| P3 | 降低大畫布解析度：`UnitIndicatorPainter` 的 808²×14、1064²×10、516²×13；`UnitAuraPainter` 的 552²×28、536²×14（這五組合計約 139 MB，桌機 1×） | `engine/renderers/units/painters/UnitIndicatorPainter.ts`、`engine/renderers/units/painters/UnitAuraPainter.ts` 及 `engine/renderers/vfxparts/VFXPartStore.ts` 取尺寸處 | 邊長減半 → 像素 1/4 → 約 104 MB（桌機 1×）；手機（DPR 3）若尺寸跟著 DPR 放大則更多（`perf:mem` 的 `VFXPartStore` 系 647 張 283 MB 是最大宗） | 圖示列與光環變糊（要看原尺寸對照圖）；要先確認它們畫在哪個倍率下被用到 |
| P4 | 上限／LRU 已經是平台期的快取（`VFXPlayer` 400、`UnitAura` 102、`TerrainLoopAtlas`、`ObstacleSpriteStore`）：**本文不建議為了省記憶體做這項**——它們是畫布工作集的「底」，第 2 份普查到最後一份的差在平台期內；要省得靠 P3 縮解析度或把 `VFXPlayer` 的 370 張小畫布（32²～245×264，109～131 MB）合併成圖集 | `engine/renderers/vfxparts/VFXPartStore.ts` | P4 合併成圖集：省多少沒有證據（小畫布每張的 GPU 固定成本沒量準，§3.1 的 32²～128² 單批不可信） | 動 VFX 渲染路徑要 `render-verify` |
| P5 | 搬到 GPU 圖集（`docs/archive/plans/gpu-geo-mask.md` 已有地基）：與本文不衝突，但本文沒有證據顯示它對記憶體有效；先做 P1、P2 | — | 未估 | — |

要追的缺口：renderer 強制 GC 後的殘留（lit=1 約 500 MB，對 t≈31 s 仍多 +100～130 MB）；那塊 128 MB 的 directMap（malloc 倍增 16 → 64 → 128 MB）是誰；lit=1 比 lit=0 多的 +150 MB（lit=0 只跑了一次，要重複才算數）。

## 7. 沒驗證的與偏離協議的地方

沒驗證：

- iPhone／WebKit 上的記憶體記帳與回收（§4 只給畫布的 4 B/px 估計）。
- lit=1 對 lit=0 的 renderer 差（強制 GC 後 +125～160 MB）是 3 次對 2 次，沒有正式的雜訊估計；GC 前的差不可用（lit=0 在 644～943 MB 之間）。
- `gpu/dawn` 與 `gpu/shared_images` 是否同一批記憶體（§3.4）。
- 32²～128² 小畫布每張的 GPU 固定成本（校準單批雜訊大）。
- renderer 垃圾（約 430～530 MB）的完整歸因：讀回約 120～230 MB、死小畫布約 40～130 MB（推算，沒有在遊戲頁上直接量），剩下約一半沒有歸因。
- 同一階梯（60 s、220 s、360 s）每一步各自對應什麼場景／階層切換，沒有逐步對照（只確認了「有 GC 就沒有階梯」）。

偏離協議：

- **場數**：要求「至少 20 場」：lit=1 的 `clean2` 是 20 場、`gc30` 是 21 場（另一次 18 場）；lit=0 兩次是 18 與 19 場（`--minutes=8.6`、一次占用 ≤10 分鐘含啟動與結尾，到不了 20 場；1× 一場約 28 秒，每場長短不一）。
- **HEAVY**：每次占用都走 `with-heavy.mjs`（≤10 分鐘、占用間隔 ≥2 分鐘、占用後讀回比對、放鎖前比對才刪），等 A 線時沒有搶；本線自己的鎖都由工具放，沒有手動刪過別人的。早期兩條跑隊（`run2.sh`）曾在等 HEAVY 時被我用 PID 結束後重排成 `run3.sh`，沒有動到別人的行程。
- **早期週期傾印的跑法是被擾動的**（`game_lit1`：每 60 秒一次完整傾印），結論用的是沒傾印的跑法；`game_lit1` 的 `--dumps-every=60` 數字只用來看傾印內容。
- 計數器分階段加上：`native`（讀回、blob、bitmap 計數）在 `lit0_clean`、`lit1_clean2`、`lit0_clean2` 才有，`lit1_clean`、`gc30` 沒有。
- `--inject-leak` 自我驗證：早期版本（`selftest.log`）與提交的版本（`selftest2.log`，`--inject-leak --lit=1 --scale=5 --minutes=4 --matches=8`）都 PASS：66 張 1024² 的 GPU 類畫布與 66 張 `willReadFrequently` 的畫布，數量、ctx、wrf、尺寸都抓對。丟棄／讀回測試沒有注入，用 GC 前後差與四次重現互相驗證。
