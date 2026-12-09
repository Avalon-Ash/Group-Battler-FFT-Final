# 交接 session-026（2026-12-04）

## 目標
使用者最新要求：「先修看的到的地板小物件品質，目前畫風和之前比差了點。障礙物是不是也沒排繪製更新工作?」

1. 把 3D（`?r3d=1`）的地面小物件改回 2D 那版的畫風。
2. 回答障礙物：開案書 `docs/plans/render-arch.md` §5.1 第 8 步與 `ARCHITECTURE.md:188` 寫了「障礙物換真模型」，排在最佳化階段；但 `docs/TODO.md` 沒列，要補進去。註明：排在小物件之後、繪製上限 23 待使用者決定、小物件的變體篩選方式要先改（顧問贊成）。**使用者還沒收到這個回答。**

已定：3D 光影氛圍穩定達到 2D 才回主線；2D 之後要封存、拿得回來（現在不打標籤）。每次開工前給顧問看，可走 `api-call`。

## 已完成項目與 Commit Hash
- 程式 `C:/Git/_wt_r3d_seams`（`feat/r3d-seams`）：`841311be`（局部光、環境與背景）。前一個是 `c107a8ac`。
- 文件主資料夾（`feat/r3d-bridge`）：`3e42b264`（第一輪光影結果與檢查）。
- 小物件這件事：只讀完程式、問過顧問（API，$0.18，選做法 A），**沒有任何 commit**。

## 精確中斷點
正要改 `engine/render3d/scene/terrain/GroundDecor.ts`，還沒動手。兩個資料夾都沒有未提交的已追蹤變更，未追蹤只有各自的 `.agent/`（本檔在其中）。沒有背景工作、沒有派工。

做法 A：沿用 2D 小圖的直立面（每個 2 個三角形），取代現在的程序錐體。
- 圖：`engine/renderers/grid/ObstacleSpriteStore.ts` 的 `getFrame(type, idx)`，回 `{image,sx,sy,sw,sh,ax,ay,k}`。圖集是 `public/assets/obstacles/decor_{grass,ice,pebble,rubble}.webp`。`RenderPipeline.ts` 在 r3d 下也等 `obstacleSpriteStore.readyPromise`，但 `Render3D.preload` 本身沒等，所以圖未就緒時不畫、`revision` 變了要重建。
- 選圖照抄 2D，靜態（`TerrainRenderer.paintStaticDecor`）：`getFrame(decor.type, variant + i*3)`，位置 `spots[(i+variant)%len]`，大小 `f.k*decor.scale`，左上角 `s.x-f.ax*k, s.y-f.ay*k`。
- 草（`TerrainLoopAtlas.bakeGrassDecor`）：數量 `max(1,min(tufts, countByVariant[variant%len]))`，`tufts[(i+variant)%len]`，`getFrame(d.type,(t.sprite-1)+variant*d.frameStep+i)`。
- 角點用 `WorldSpace.fromUprightPlane`。貼圖建法參考 `BridgeTextures.ts:136`（唯一的 `new Texture(image)`）。
- 顧問的注意事項：用 alphaTest；同格由遠到近排好；維持不寫深度；貼圖納入暖機；穩態上傳 0（上傳要在載入窗內，`UploadCounter`）；釋放時不誤放借來的共用物；context 還原後圖還在；法線朝上可能二次變暗，先比一張。
- 要跟著改：`TerrainMesh.setGroundDecor`（約 L211，加入 revision 觸發）、`prepareWarmup`（約 L223）、`constants/render3d.ts` 的 `R3D_GROUND_DECOR`（刪無用的 SHAPES 等，`SURFACE` 被 `TerrainShading.ts` 用著要留）、檔頭、`RenderSpec.ts:335` 的 G1「程序幾何」說明、`tests/GroundDecor.test.ts`（Node 沒圖集，要能注入假圖集）。
- 保留現有機制：每格一個 instance、`aDecorVariant`≠`aTile.z` 時移出畫面、實例屬性借自 TerrainMesh、`transformed.y /= instanceMatrix[1].y`。
- 比圖：`tools/ui-e2e/out/` 的 `board2.mjs "label=&r3d=1"`（2D 用 `2d=`）、`sheet.py out.jpg 2d,label`、`stat.py`、`final.sh`（未追蹤）。
- 驗收：手機倍率 0.45 與 2D 並排、穩態上傳 0、繪製仍 24～25、context 還原截圖、單位站在小物件格與高台邊緣截圖；跑 lint、build、vitest、smoke、boot、load、shots、drape-clip、capture、xray。然後提交支線，更新 TODO 與 HANDOFF。

等使用者決定（之後一次問）：熔岩亮度門檻、繪製上限 23、部署手機一趟。單位腳前暖光未獲同意，先不做。

## 已驗證的死路清單
- `TOP_INSET` 改 0.95 會讓 `drape-clip` 紅，維持 0.92。
- 沙漠 hemi 調太低會讓 Render3DBiome 測試紅，維持 1.05。
- 局部光走真實時間會讓 `drape-clip` A/A 不穩，已改 battleTime；context 還原時 reset 會讓暫停後亮不回來，已移除。
- 點光強度 10 在地面看不見；熔岩光偏冷地面會發綠。
- 額度在 02:02 查的：Claude 週剩 11%（剩 4% 就寫交接停）、Fable 9%、Codex 93%、Gemini 19%、API 約 $46。動手前重查。
- 限制照舊：不合併、不 push、不部署；不放寬門檻、不重錄基準；渲染只在一處改。

## 給下一棒的唯一啟動指令
讀 `C:/Git/Group-Battler-FFT-Final/.agent/handoffs/session-026.md`，先查額度並讓顧問看過，再到 `C:/Git/_wt_r3d_seams` 做完「做法 A」小物件、比圖與檢查、提交支線，補 `docs/TODO.md` 的障礙物真 3D，最後回覆使用者兩個問題。
