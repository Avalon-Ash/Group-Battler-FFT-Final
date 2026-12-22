# 新渲染器的架構（2026-11-30）

> 本檔提到的 `benchmark/`、`m0/`、`diag/`、`look/` 圖檔與紀錄已從現行版本移除；要看原件用 `git show 3a53503f:<路徑>`。
> 這份是 2026-11-29～30 架構討論的定稿：三方研究的共識、使用者之後改的流程、以及主席讀碼後定的接法。
> 位階：ADR 0036、0037、0038 是決定；開案書 `docs/plans/render-arch.md` 是範圍與順序；本檔講「怎麼組起來」。三者衝突時以 ADR 為準並回來改本檔。
> 開案書 §5.1 的第 1 步（地基）、第 2 步（地形）、第 3 步（單位）2026-11-30 做完，`engine/render3d/` 現在有的東西見 §3；其餘描述的是要蓋的東西。標「未定」的要在做到那一步時定，並寫回本檔。

## 1. 一句話

世界改成一個 three.js 的 3D 場景（地塊、單位是真的網格，有深度、陰影、光）；現有的 2D 繪製程式不重寫，照原樣跑一次、把每一次貼圖記下來改畫成有深度的四邊形；血條與文字留在 2D，疊在上面。模擬層、UI、回放完全不動。

## 2. 為什麼是這個形狀

| 討論到的問題 | 結論 | 出處 |
| :-- | :-- | :-- |
| 精靈搬上 GPU 就好，還是改 3D | 改 3D。定標（Cinderwatch）好看靠影子、遮蔽、吃光色的霧，三樣都要真的幾何；精靈路線每加一種性質多一套圖集，記憶體方向和 iPhone 的問題相反 | 三方共識，開案書 §3 D1 |
| 用什麼函式庫與後端 | three.js r187、WebGL2 基線、預設 `WebGLRenderer`；`WebGPURenderer` 要過五個條件才換 | 開案書 §4.3 |
| 單位用原模型還是精靈板 | 原模型。每隻約 5 千個三角形，套皮膚後併成一個網格一個材質，40 隻 108 個 draw call | `m0/STATUS.md` §7 |
| iPhone 跑不跑得動 | 試作頁全開、DPR 3、40 隻：中位 58.8 FPS | `m0/STATUS.md` §6 |
| 150 招特效怎麼搬 | 不逐招重寫，用畫家橋（§5） | 2026-11-29 晚，主席讀 `MaskRecorder` 後定；ADR 0038 |
| 每一步都上實機量嗎 | 不。全部搬完再量；只有兩個量測點一定要實機，其餘用替身 | 使用者 2026-11-29、11-30；`MEASUREMENT.md` |

## 3. 模組

```
engine/render3d/
  Render3DGate.ts      開關（?r3d=1）與延後載入；在進入點那一側，不 import three      [有]
  WorldSpace.ts        唯一的座標轉接（§4）                                          [有]
  Render3D.ts          這個渲染器的根：持有下面各部分，每幀依序呼叫                  [有]
  backend/             只有這裡知道用哪個 three 渲染器；後製鏈；context 遺失計數；
                       貼圖上傳計數                                                  [有：WebGLRenderer]
  scene/terrain/       地塊（instanced 六角柱）、漂浮、崩塌、轉場落下                [有：讀 TERRAIN op]
  scene/units/         單位模型載入與合併、動作狀態對應、位置與面向                    [有：§6 的表]
  bridge/              畫家橋：記錄 → 批次 → GL 四邊形；來源圖的貼圖快取
  lighting/            半球光、主光與陰影、補光、點光池；群系表的套用（BiomeLook）    [有：點光池以外]
```

參數在 `constants/render3d.ts`，**不經 `constants.ts` 轉發**（只有延後載入的 `engine/render3d/**` 直接 import；不是體積問題。原本的理由是常數快照逐項鎖值，快照 2026-11-30 退役後可以搬回轉發檔，還沒搬；不轉發清單在 `tests/ConstantsBarrel.test.ts`）；開關的網址鍵在 `RENDER_QUALITY.R3D_QUERY_KEY`。
疊在上面的 2D 不另開目錄：直接呼叫 `RenderPipeline.drawOverlays`（§7）。

邊界規則：

- three.js 只准在 `engine/render3d/` 與建置工具 import。
- `engine/renderer.ts`（Facade）的 `draw` 依旗標選用舊的 `RenderPipeline` 或新的 `Render3D`，`update` 不分新舊。`hooks/`、`components/` 只多知道兩件事：`worldBehind`（世界畫在主畫布下面，所以主畫布要透明）與 `attachWorldHost`（給一個放 GL 畫布的元素）。新渲染器還在載入的那幾幀主畫布只清空；建立失敗（拿不到 WebGL2）退回舊管線，`window.__R3D__.state` 會寫 `unsupported`。
- 新舊共用的每幀資料與疊層不寫兩份：`RenderPipeline.prepareWorld`（繪製用地面高度、`UnitFrame`、排好序的 `RenderList`、鋪設登記；只建不畫）與 `drawOverlays`、`drawBlackout` 是公開方法，`Render3D` 直接呼叫。
- 地塊不自己列舉地圖、不查地形高度：每根柱子對應 `RenderPipeline.worldOps` 裡的一個 TERRAIN op（`GridRenderStrategy` 提交的，舊管線畫的也是這一批），螢幕位移（轉場落下、漂浮、崩塌掉落）由 `WorldSpace.fromTileOp` 換成高度。所以這三件事在 3D 裡沒有另一份實作，和舊管線同一個時間點對得上（`RenderSpec` §15「地塊」，`tests/Render3DTerrain.test.ts`）。
- 單位不自己列舉 `engine.agents`：每隻模型對應 `worldOps` 裡的一個 UNIT／CORPSE op，位置只讀 `op.unitFrame`，經 `WorldSpace.fromUnitFrame`（和地塊共用 `fromDrawn`，所以轉場與漂浮時跟著腳下的地塊動）。姿勢由 `UnitPose.computeUnitPose` 每幀從模擬狀態與戰鬥時間導出，**沒有跨幀狀態**：動作不靠 mixer 累加時間、不做交叉淡入，暫停、倍速、seek、回放都對得上（`RenderSpec` §15「單位」，`tests/Render3DUnitPose.test.ts`、`tests/Render3DUnits.test.ts`）。「現在是哪個動作」的判定只有一份：`selectUnitAnim`（`data/units/appearance/selectSpriteFrame.ts`），舊管線的精靈選格也讀它。
- 模型的載入藏在 `UnitModelSource` 介面後面（`UnitModelStore` 用 GLTFLoader，只在瀏覽器跑）；場景層 `UnitLayer` 拿假原型就能在 node 測。型錄（哪個陣營職業體型用哪個檔、哪個動作播哪個 clip）在 `data/units/appearance/unitModels.ts`，動作表是 `tools/assets/blender/role_cfg.py` 的鏡像，`tests/UnitModelCatalog.test.ts` 逐項比對並打開每個 glb 驗 clip 存在。
- 第一幀之後才到的素材（模型圖集）在 `UploadCounter` 的載入窗（`beginLoad`／`endLoad`）裡由 `Backend.uploadTexture` 立刻上傳，算載入、不算穩態。
- `Render3D` 只讀，不寫模擬狀態。它讀的東西和舊管線一樣：`engine`（唯讀）、`GameRenderer` 已經持有的 `vfx`、`hud`、`camera`、`sequences`、`grid`、`unit`、`tactical`，以及每幀建好的 `UnitFrame`。
- 表現層的狀態（特效粒子、HUD 文字、鏡頭、序列）仍由現有的系統更新，新渲染器不接管它們的 `update`，只換「畫」。

## 4. 座標

現況（`engine/renderers/RenderSpec.ts` §3）：

- 世界座標 (px, py) 是 `HexUtils.toPx` 的輸出，已經是投影後的螢幕平面座標，py 已經乘過 `ISO_SCALE_Y`（0.5）。螢幕 Y ＝ py − 高度。
- 特效粒子另存「未投影 Y」（＝ py ÷ `ISO_SCALE_Y`）。
- 排序鍵、sortBias、腳下格滯後、腳點死區是為了用繪製順序模擬深度。

新渲染器的三條契約：

- **K1 單一轉接**：`WorldSpace` 是唯一把（px、py 或未投影 Y、高度、空中高度）換成 3D 位置、以及把 3D 位置換回螢幕點的地方；函式名要寫明吃的是哪一種 Y。別處不得自己換算。
- **K2 相機等價**：正交相機仰角 30°（sin 30° ＝ `ISO_SCALE_Y`），高度的單位換算成「3D 投影到螢幕的點」和「現有 2D 公式算的點」相差小於 0.5 像素。有一個測試隨機取樣驗這件事。它成立，現有的點選、HUD 錨點、導播、鏡頭平移縮放都不用改。對應關係（X 向右、Y 向上、Z 朝鏡頭）：
  - `X = px`
  - `Z = py ÷ ISO_SCALE_Y`（未投影的地面前後）
  - `Y = 高度 ÷ cos 30°`（讓高度在螢幕上還是 1 單位＝1 像素）
  - 上面三式再全部除以 `R3D_SPACE.PX_PER_UNIT`（＝`HEX_SIZE`）：**1 個場景單位＝一格的外接圓半徑**（第 1 步定）。理由：試作頁的光、陰影偏移、點光距離都是在這個比例下調的，可以直接沿用；比例是導出值，改 `HEX_SIZE` 會一起動。鏡頭縮放沿用 `CameraSystem` 的 zoom，震動位移從 `CameraSystem.getViewCenter` 取（`applyTransform` 也讀它，公式只有一份）。
  - 寫成規格在 `engine/renderers/RenderSpec.ts` §15；驗收是 `tests/WorldSpace.test.ts`（400 組隨機取樣對 `applyTransform`）與 `runtime-smoke --query=r3d=1` 的對位檢查（合成截圖上 GL 標記與 2D 公式的點，實測差 0.04 像素）。
- **K3 深度取代排序**：不透明物的前後由深度緩衝決定。透明的東西（橋接的四邊形）彼此之間沿用 `RenderList` 排好的順序，不另訂一套。

高度、腳點、錨點仍然只讀 `VisualMath` 與 `UnitFrame`（`RenderSpec` §4 照舊有效）。

## 5. 畫家橋

### 5.1 既有的零件

| 檔案 | 現在做什麼 | 橋怎麼用 |
| :-- | :-- | :-- |
| `MaskRecorder`（已回退，檔案不存在） | 一張 1×1 的 2D 畫布，覆寫 `drawImage`、`save`／`restore`、變換、路徑與 `clip`；painter 照原樣跑，每次貼圖記下來源、矩形、變換、不透明度、混合類別、裁切 | 同一套記錄。要補：混合要記完整的種類（現在只分三種 alpha 規則），純色填色要記顏色 |
| `MaskStream`（已回退，檔案不存在） | 把記下的貼圖依序用 GL instanced 四邊形畫進遮罩 | 參考它的批次與切段做法，改畫進 three 的場景（有顏色、有深度） |
| `AlphaTextureCache`（已回退，檔案不存在） | 來源圖第一次用到時上傳成貼圖、之後重用 | 改成 RGBA、預乘、不翻轉（避開 WebKit 的 CPU 轉換路徑）；上傳挪到載入階段 |
| `engine/renderers/RenderList.ts`、`RenderDispatcher.ts` | 每幀排好的 RenderOp 與分發 | 橋對每個 op 呼叫同一個 `RenderDispatcher.dispatch`，只是畫布換成記錄畫布 |

這些檔案在 `lighting/` 底下、屬於舊的打光通道。第 4 步定了（ADR 0039）：改寫 2D context 的記錄器留在 Canvas 2D 那一側（`engine/renderers/`，舊打光通道刪掉前和遮罩串流共用同一個機制，不在兩處各留一份），輸出型別化的四邊形紀錄；`engine/render3d/bridge/` 只吃紀錄，不碰 2D context、不 import painter。開工前的量測在 `bridge-measure.md`。

### 5.2 每幀流程

1. 舊管線的前半照跑：`frames.build`、各系統 `submitRenderables`、`renderList.sort`。
2. 對每個 op：TERRAIN 與 UNIT／CORPSE 的本體不走橋（3D 場景自己畫）；其餘（OVERLAY、HAZARD、AURA、VFX、PROJECTILE、OBSTACLE，以及 TERRAIN op 帶的基礎疊層、UNIT op 帶的棋座、核心、狀態美術、冰塊、變羊）在記錄畫布上分發一次。單位的影子貼圖不搬（由真的陰影取代）；殘影、剪影這一步不搬。貼地鋪設不記最後那次貼圖（它每幀重畫離屏畫布）：`GroundDrape` 把平面成員的紀錄經成員介面交給橋，橋逐成員、逐格畫成貼地四邊形並裁成那格的六角（ADR 0039）。
3. 記下的每一筆貼圖連同它所屬 op 的足跡與高度，換成一個四邊形（§5.3），依 op 順序進批次。
4. 批次依（貼圖、混合）切段，用 instanced 四邊形畫：深度測試開、深度寫入關。
5. 狀態零件層（現在在世界尾端另外畫）同樣記錄一次，排在單位之後。

### 5.3 四邊形的深度

K2 讓「2D 世界座標加高度」對應到唯一的 3D 點。記下的變換給出四個角在 2D 世界裡的位置，op 給出足跡與高度：

- **直立的零件**（粒子、光柱、投射物、障礙物精靈）：四個角落在一個**鉛直面**上（ADR 0039 修訂了 0038 的「共用錨點的深度」）：過所屬 op 排序鍵（`op.y + sortBias`）那條地面線，每個角的高度由螢幕位置導出（`WorldSpace.fromDrawn`），螢幕上的位置不變。再依層沿地面前後推一個常數：單位身上的前層與空中特效往鏡頭推、後層往後推、障礙物不推。不用正對鏡頭的等深面，因為過腳點的等深面比單位模型的上半身遠，貼在單位身上的零件會被自己的單位擋住；障礙物的樹冠也會被後方高地塊的頂面擋住。
- **貼地的零件**（壓扁的：法陣、震波、射程格、危害區的平貼層、棋座、影子）：四個角落在 op 那個高度的水平面上。跨高低差的大型鋪設現在是逐格貼（`GroundDrape.drawOnTile`），橋照同一段逐格邏輯把每個成員在每一格畫成貼地四邊形、裁成那格的六角。懸空平面（詠唱環）是一張固定高度的水平四邊形，由深度決定遮擋，不逐格裁、不補畫施法者那格的前半。
- 哪一種用明確標記，不在橋裡照矩陣猜（ADR 0039）：段的預設是格線標示、地塊的基礎疊層、危害區、棋座、鋪設＝貼地，其餘＝直立；`drawPart` 一律自己標（`DrawPartOptions.ground`，貼地的壓扁由它導出，`scaleY` 只剩直立拉長一個意思）。量到照矩陣分不對的有兩類：預先投影好的地面圖 4 處、`scaleY` 一詞兩義 1 處。

### 5.4 混合

| Canvas 2D | GL |
| :-- | :-- |
| `source-over` | 一般 alpha 混合（預乘） |
| `lighter` | 加法；顏色乘上 HDR 增益，亮過泛光門檻 |
| `screen` | screen 型係數（來源乘 1、目的乘 1 − 來源色），不壓成加法；場景緩衝是線性 HDR，仍是近似，逐項比圖 |
| `multiply`（影子） | 不需要：只有單位的影子貼圖在用，由真的陰影取代 |
| `overlay`、`soft-light`（資料裡共 3 處） | 量的五場沒有出現。算記不下來並計數；出現時逐項改資料 |
| `destination-out`、`destination-in`（挖洞、遮罩） | 不搬：它們是為了在 2D 裡模擬遮擋，3D 裡由深度測試取代 |

### 5.5 記不下來的

漸層或圖樣填色、曲線路徑、文字、`ctx.filter`、陰影。量的五場裡橋要搬的各段是 0 類（只有純色凸多邊形填色與六角裁切，記錄器已經會記）。規則不變：**計數、列出是哪個 painter，不能默默不畫**。處理方式三選一：那個東西改到 2D 疊層畫（文字、戰術連線）；改 painter 讓它先烘成圖再貼（多數特效零件本來就是這樣）；在 3D 裡重做（背景的霧與光點）。

### 5.6 來源圖

- 現在：特效零件由 `PartBakers` 在執行時用 2D 畫布烘。
- 過渡期（ADR 0039）：只有橋的貼圖快取可以用畫布當來源上傳，而且只在宣告的載入窗裡；零件圖一張上傳一次。開戰前預烘列舉得出來的（詠唱環、狀態、危害區、護盾、核心、死亡碎片）；特效序列的零件大小與光束種子取自執行時，在 `VFXPartStore` 烘出來的當下上傳，並計數、列清單。現在沒有任何預烘，量到一場 122～222 次開打後才烘。快取跟著 store 的擠出釋放貼圖。
- 之後（最佳化階段）：建置時烘成圖集檔，從檔案上傳。
- 單位圖集、陣營染色、中毒頁、地塊快取、鋪設的離屏畫布：新渲染器不用，不建立。

## 6. 掛在單位身上的東西

單位本體變成 3D 之後，原本是 2D 的東西逐項決定如下（第 3 步定了本體相關的列；標「第 4 步」的和畫家橋一起接，標「未做」的還沒有做法）。

| 東西 | 舊管線 | 新渲染器 | 狀態 |
| :-- | :-- | :-- | :-- |
| 陣營造型 | 圖集頁 | 套皮膚的模型，每個（皮膚陣營、職業）一個匯出檔（藍＝獅心、紅＝灰燼） | 做了 |
| 換色相的陣營外觀（三個以上陣營，`FactionLook.hue`） | 圖集換色 | 沒有做法：用皮膚陣營的原色，探針計數 `hueIgnored` | 未做 |
| 體型 | 男女各一套圖集 | 只匯出了男性；女性照 `BODY_TYPE_PROFILE` 的退路用男性模型，探針計數 `bodyFallback` | 部分 |
| 動作（待機、走路、攻擊、施法、受擊、死亡） | 逐格選圖 | 同一個判定（`selectUnitAnim`）；clip 的時間每幀由狀態設定 | 做了 |
| 面向 | 四個方向的圖 | 同一個判定（`selectSpriteDirection`）查 `R3D_UNIT.YAW_DEG`；換向時於 `R3D_UNIT.TURN_S` 秒內走最短弧平滑轉過去（由換向時刻導出） | 做了 |
| 受擊閃白 | 另一張圖 | 材質參數：自發光加 `flash × HIT_FLASH_GAIN` | 做了 |
| 死亡倒下、淡出、下沉 | painter 的變換 | 死亡 clip 的進度＝`computeDeathFade.fall`；材質不透明度；腳底高度減下沉 | 做了 |
| 擊飛、跳躍 | painter 的變換 | `UnitFrame` 的腳點（已含屍體滑行）加 `physics.z`、屍體彈跳 | 做了 |
| 掉出場外 | 翻滾、縮小、淡出 | 跟著 `physics.z` 往下掉、`unitFallAlpha` 淡出、`bodyMotion` 的翻滾與縮小 | 做了 |
| 出生下落、待機浮動、高速前傾、奧義脈動、受擊位移（`visualOffset`）、暈眩搖晃 | `UnitBodyPainter` 裡的局部變換 | 抽成共用純函式 `data/units/appearance/bodyMotion.ts`（`UnitBodyPainter` 與 `UnitPose` 共用）；只套在模型本體，腳底錨點不動 | 做了 |
| 影子 | 貼圖 | 真的陰影（模型投影也受影）；影子貼圖不搬 | 做了 |
| 棋座 | 貼圖 | 走橋（§5.2 第 2 點，UNIT op 帶的棋座）；現在沒有棋座 | 第 4 步 |
| 核心寶石、冰塊、護盾稜柱、狀態美術（藤蔓、火、暈星） | 貼圖或零件 | 走橋（直立或貼地），錨點讀 `UnitFrame` | 第 4 步 |
| 中毒、冰凍的色調 | 圖集頁 | 材質參數，和狀態零件層一起接 | 第 4 步 |
| 變羊 | 另一套精靈 | 走橋當直立板，到時由 `UnitPose` 把本體藏起來；現在變羊中的單位照畫原本的模型 | 第 4 步 |
| 拖曳光（UnitTrail） | 染色的身體殘影（`UnitAfterimagePainter`） | 沿 `UnitFrame.ghosts` 路徑拉一條陣營色（`TEAM_COLORS`）光帶（頭寬亮、尾窄淡），起點與終點各一圈短暫的地面光環；全部單位共用一個動態網格一次繪製（加法混合、深度測試開、深度寫入關） | 做了 |
| 被前方東西擋住時的剪影 | `SilhouetteMask` | 候選：深度比較反過來再畫一次單位 | 未做（第 6 步） |
| PLAY 主角的輪廓光 | 離屏畫布疊畫 | 仍畫在 2D 疊層（§11 第 10 點） | 未搬 |
| 編輯模式拖曳預覽 | 只畫棋座與核心 | 照畫模型；棋座接上後再和舊管線一致 | 第 4 步 |

模型的大小不是另外調的：縮放＝精靈的頭頂高度（`projectionHeadHeight`）÷ `R3D_UNIT.MODEL_HEAD_TOP`，血條錨點與點選身體框由同一個頭頂高度導出，所以對得上模型（帽子與髮束會高過血條錨點一些，和精靈一樣）。
材質是能看的預設（卡通色帶三階加最低受光），外觀的定調（卡通色帶對風格化 PBR、描邊、頂點遮蔽）排在使用者看過圖之後（§8）。

## 7. 疊在上面的 2D

- 現有那張主畫布留著，每幀清成透明，只畫：戰術疊層（連線、目的地、瞄準圈）、HUD（血條、狀態圖示列、量表、浮動文字、背水一戰橫幅）、玩家箭頭、導播框、除錯字。也就是 `RenderPipeline.draw` 第 4 段之後的東西，程式照原樣呼叫。
- GL 畫布放在它下面，由瀏覽器合成。這張 2D 畫布永遠不當貼圖來源。
- 疊法（第 1 步定）：`GameCanvas` 的外層在新渲染器下是 grid，主畫布和 GL 的宿主元素放同一格；主畫布有定位（`relative`）、宿主沒有，所以宿主畫在下面。不用 z-index、不另建 stacking context（勝利畫面等疊層的層級要出得去，`tests/UIBoundary.test.ts`）。DOM 順序主畫布在前，工具抓第一張 canvas 仍是主畫布。
- GL 緩衝的寬高直接抄主畫布的 `width`、`height`，CSS 尺寸抄主畫布的 style；不各自取整。
- 原本畫在主畫布上的全螢幕效果要搬家：震動色差、勝利與轉場的模糊、色調分級進 GL 後製；轉場黑幕可以留在 2D（一個半透明矩形）。
- 這張畫布在手機上限 DPR 2。

## 8. 光與外觀

- 結構：冷色半球光、一盞投影主光（方向固定左上）、一盞補光、不投影的點光池（手機先 4 盞）。
- 零件光：`PartSpec.partLight` 仍是「這個零件要不要當光」的唯一判定（ADR 0031）；橋在記錄時把它登記進點光池，同一筆資料也決定核心的 HDR 增益。
- 群系表（第 2 步做了）：`constants/render3d.ts` 的 `R3D_BIOMES`，每個地形（`textureType`）一列：背景、半球光、主光、補光、霧、曝光、地塊頂面與側面底色、格線（頂面外圈的倒角）的顏色與它自己發的光、每格亮度雜訊。唯一的套用點是 `engine/render3d/lighting/BiomeLook`，照 `engine.currentScene.textureType` 套到背景、霧、光、曝光、地塊材質；換地形時整組內插（`R3D_BIOME_PARAM.BLEND_S`），第一次直接套用。接收端（`SceneLighting`、`TerrainMesh`、`Backend`）只收值、不讀表。還沒進表的：飽和度與調色（後製還沒有這一級）、單位最低受光、點光池、特效增益，第 6 步加欄位時一起接在 `BiomeLook`。
- 霧是 three 的線性霧（沿視線）：以畫面中心對到的地面點為基準，往後 `R3D_FOG.START` 開始、再 `R3D_FOG.RANGE` 到群系表的濃度。它跟著鏡頭走（畫面上方較濃），不是世界裡固定的霧；柱底融進背景靠的是側面由上到下變暗的頂點色，不是霧。要「越低越濃」的高度霧得改材質，排在第 6 步。
- 地塊的明度規則：頂面受光後的亮度不超過泛光門檻的 `R3D_BIOME_PARAM.TOP_MAX_OF_BLOOM`（`tests/Render3DBiome.test.ts` 用光的公式算，不是量的）；`npm run r3d:shots` 量畫面上的頂面亮度（11-30：VOID 58、FOREST 65、ICE 90、MAGMA 44、DESERT 83，0～255）。格線受光加自己發的光不超過門檻的 `RIM_MAX_OF_BLOOM`（看得清楚但不進泛光）。
- 第 2 步的兩輪盲評（WORKLOG §2 EN）留下的：頂面要有材質（裂紋、霜邊、沉積層）、崖腳要有接觸暗部；排在第 6 步，對照板在 `docs/plans/render-arch/terrain/`。
- 單位材質兩個候選（卡通色帶、風格化 PBR）還沒盲評；頂點遮蔽還沒烘。這些是外觀定調，排在功能齊了之後。
- 目標手機的硬限制（`tools/ui-e2e/ios-profile.json`，`MEASUREMENT.md` §8）：HDR 與要混合的緩衝一律半浮點（這支 iPhone 沒有 `EXT_float_blend`、沒有 `OES_texture_float_linear`）；多重取樣最多 4 倍；壓縮貼圖只有 ASTC、ETC、PVRTC。

## 9. 生命週期

- context 遺失：`WebGLRenderer` 自己復原（iPhone 實測過）；`WebGPURenderer` 不會，要用新畫布重建（試作頁已做）。新渲染器的復原要能接回正在跑的戰局。
- 資源釋放：換場時釋放舊地形的幾何與貼圖；模型與零件貼圖跨場重用。
- 畫質階層：先只有解析度一項（跑不動降解析度、不關光，ADR 0030 的原則）。

## 10. 一路要守的

每一步都驗（`MEASUREMENT.md` §4）：穩態每幀畫布上傳 0 次；座標只經 `WorldSpace`；記不下來的繪製 0 筆或有清單；同一份回放新舊渲染器模擬結果逐 tick 相同；舊管線的保真基準不變（新渲染器在旗標後面）。

## 11. 還沒定的（依會碰到的順序）

1. ~~世界單位的比例~~：第 1 步定了，見 §4 K2。
2. ~~橋要用的 `lighting/` 檔案怎麼搬~~：ADR 0039 定了（§5.1）。**貼圖預算還沒定**：記帳上限 192 MB，第 3 步之後 111～138 MB，加上零件圖（一場 33～60 MB）與其他靜態來源（8～22 MB）推估 16 隻以上的場次會到 200～220 MB；減量的三個做法在 `bridge-measure.md` §4。
3. ~~§6 那張表的每一列~~：第 3 步定了本體相關的列，其餘標了「第 4 步」或「未做」（§6）。**單位還沒有的**：模型檔和試作頁共用 `public/proto3d/units/`（`UNIT_MODEL_DIR`），試作頁刪掉時搬家；十個檔約 21 MB、沒做幾何壓縮，圖集十張 1024² 含 mip 約 53 MiB；context 還原後才第一次出現的模型變體，它的圖集重傳會落在還原寬限之外、被算成穩態上傳（還原當下場上有的變體不會）；淡出中的屍體影子不跟著變淡；這一幀不畫的單位（放逐中）直接拿掉、回來時重新複製一份；面向經 `selectSpriteDirection`，有 120 ms 的滯後記憶，seek 之後的頭 120 ms 可能和連續播到那裡時不同；模型第一次出現時的著色器編譯與下載沒量。
4. 障礙物：這一輪用精靈當直立板。它們不受光、沒有影子，會是畫面上最不協調的東西；換成真模型排在最佳化階段。
5. ~~轉場的地塊落下、漂浮地形在 3D 裡的樣子~~：第 2 步定了，讀 TERRAIN op、螢幕位移換成高度（§3 邊界規則）。**3D 地塊沒有帶過來的**（舊管線 `TerrainRenderer` 有的）：頂面與側面的貼圖（`TERRAIN_SKIN.themes`，現在是純色加每格亮度雜訊）；地表細節（`drawTerrainDetail`）；液面（`getTerrainAmbience` 的 liquid）；鄰格高度遮罩的崖邊亮邊與接觸陰影（`op.tEdge`，現在靠真的陰影與倒角）；島嶼底座的鐘形深度（`op.tBase`，現在每根柱子在高度 0 以下一樣深）；崩塌中的格是變暗不是變透明（instance 沒有逐根的不透明度）。地塊 op 帶的基礎疊層（狀態地色、縮圈染色、主角地塊光、有單位的格）與貼地鋪設走畫家橋（第 4 步）。背景（`BackgroundRenderer` 的星河、極光、沙丘與環境粒子）在新渲染器下不畫，現在是群系表的單色背景；要不要重做排在第 6 步。
6. 保真基準：新渲染器要另一組基準，什麼時候錄、錄哪幾個畫面。
7. 陰影：現在陰影相機包住整個戰場、陰影圖 1024²，鏡頭拉近時影子邊緣看得到階梯。要改成貼合可見範圍（中心要對齊陰影圖的像素，否則鏡頭移動時邊緣會閃）、桌機 2048²，排在第 6 步。
8. GL 的解析度現在跟主畫布（`getRenderDpr()`）；品質降階時合成器的緩衝會重建，和開案書 §4.5「固定 render target 加 viewport 縮放」不同。手機的世界解析度（DPR 1.5 起步）與 HUD 畫布的上限（DPR 2）要分開，排在第 6～8 步。
9. 新渲染器下舊圖集的每幀準備（`SpriteAtlasStore.syncRoster`、中毒頁的 `beginFrame`）已經不跑，但那些 store 在模組載入時仍會抓圖、建畫布。等單位與畫家橋接上（第 3、4 步）後清掉用不到的載入。
10. 還畫在 2D 疊層上、之後要搬的：奧義命中光爆（`UltWorldRenderer`）、PLAY 主角輪廓光。還沒重做的全螢幕效果：震動色差、勝利與轉場的模糊、色調分級（轉場黑幕已經沿用 2D 的）。
11. 試作頁 `proto3d/` 是凍結的對照頁（三種渲染器、實機量測用），後端與光的正本在 `engine/render3d/`；`bench=auto` 的量測頁寫好後刪試作頁。
