# 階段 4：2.5D 對齊 3D（甲＋乙）

> 開案 2026-12-09，主席（Opus 5.5，`feat/dual-pipeline`）。依據：使用者 12-09「3D 完成後新的那些植被氛圍群島要在 2.5D 版重新烘焙也對齊，最後應該要有開關可切」「丙 不作 OK」；[ADR 0048](../../adr/0048-dual-pipeline-coexistence.md)、[ADR 0049](../../adr/0049-default-3d-and-display-options.md)；[待辦](../../TODO.md#雙管線排程12-09-使用者決定) 階段 4 那一列。
> 2.5D 打光不動（ADR 0048）。丙（低環境光、技能光染地面）不做。

## 1. 目標

使用者在畫面設定把 3D 關掉回 2.5D 時，看到的是「同一個島」：同樣的地面色調、同樣的夜空與漂浮群島、同樣的縮圈紅格、同樣的花草地被與島側三區、同樣的島底。差別只剩投影方式（2.5D 精靈 vs 3D 模型）、草不搖、沒有低環境光與技能光染地。

## 2. 定標

定標就是 **3D 的 `light=0` 畫面**（`?r3d=1&light=0`，12-09 第二輪可讀性之後）。不用預設的低環境光：丙不做，2.5D 沒有低環境光與技能光染地，地面明度對 `light=0` 才公平；三欄板的 3D 欄一律拍 `light=0`。不另找外部成品當目標：外部成品的定標已在 [fft-anchor](../../plans/render-arch/fft-anchor.md) 與 [scene-design](../../plans/render-arch/scene-design.md) 做過，3D 是那兩輪的結果。

參考的做法（外部，只學方法）：

| 來源 | 學什麼 | 不採用 |
| :-- | :-- | :-- |
| 《Into the Breach》等 2D 等距戰棋的「3D 預烘再貼 2D」管線（看圖推測：島側與地被是預算繪的圖塊） | 3D 模型在離線烘成固定視角的精靈，執行時只貼圖 | 每格一張完整預算繪地塊：我們的格子高度與鄰格組合太多，改成「地被零件精靈＋既有程序地塊」 |
| 本專案 `tools/assets/blender/render_obstacle.py`（障礙物精靈就是這樣來的） | 同一套相機、光向、去背、打包流程 | — |

### 評分錨點（看成品前定下，之後不改）

板：同 tick、同鏡位，三欄＝2.5D 舊／2.5D 新／3D。評審只看 2.5D 新 對 3D 的「是不是同一個島」。

| 分 | 長什麼樣子 |
| :-- | :-- |
| 1 | 一眼看出是不同地方：地面色相不同（例：2.5D 翠綠、3D 橄欖灰綠），背景一個有群島一個沒有 |
| 2 | 色相接近但明度或彩度差一大截；地被或島側有一邊沒有 |
| 3 | 遮住投影差異後像同一張場景設定；地被密度、島側分區看得出對應，但細看顏色或尺寸仍有一處明顯不同 |
| 4 | 同一個島：地面、背景、紅格、地被、島側、島底都對得上，剩下的差異只有投影方式與材質細節 |
| 5 | 不看單位的話分不出哪張是 2.5D |

過關：兩位評審（Sonnet 子代理、agy Neon high `--mode plan`）取低分 ≥ 3，而且可讀性（單位、紅格、字）不低於 2.5D 舊版。

## 3. 現況盤點（2.5D 與 3D 各自定義在哪）

| 項目 | 3D | 2.5D |
| :-- | :-- | :-- |
| 地面色 | `constants/render3d.ts` `R3D_BIOMES`（tileTop、tileSide*、tilePattern、tileRim；材質色，受光後才是畫面色） | `constants/terrain.ts` `TERRAIN_THEMES`＋`TERRAIN_SKIN`（WebP 貼圖＋曝光倍率，`TerrainTextureStore`） |
| 背景 | `R3D_BIOMES.background`＋`R3D_BACKDROP_COLORS`；`engine/render3d/scene/Backdrop3D.ts`（夜空、漂浮群島） | `data/scenes.ts` `SceneTheme`（background、horizon、fogColor、bgFeature）；`engine/renderers/background.ts` |
| 縮圈紅格 | `R3D_WARNING_LOOK` | `constants/terrain.ts` `GRID_OVERLAY.WARNING` |
| 地被 | `public/assets/cover3d/cover.glb`；`engine/render3d/scene/terrain/GroundDecor.ts`（`groundDecorPlacements`）；`R3D_GROUND_COVER`、`R3D_DECOR_SCATTER` | `TerrainRenderer.paintStaticDecor`、`TerrainLoopAtlas.bakeGrassDecor`（選圖規則和 3D 共用 `engine/graphics/utils/DecorPlacement.ts`，12-11 解耦小包收成一份） |
| 島側三區 | `R3D_SIDE_ZONES` | 沒有 |
| 島底 | 3D 地形網格下緣 | 沒有 |

## 4. 架構

### 甲：3D 是正本，2.5D 由它導出

- **3D 不動**：`R3D_BIOMES`、`R3D_BACKDROP_COLORS`、`R3D_WARNING_LOOK` 照舊是正本（剛定完調，不再碰）。不做「材質色＝畫面色 ÷ 受光係數」：ACES、曝光、暖日光配冷補光、頂面與側面受光不同，反推做不到 ±1 級，只會把同一批數字換地方寫。
- **2.5D 的畫面色從 3D 取樣產生**：新增 `tools/render3d/sample-palette.mjs`，用 `?r3d=1&light=0` 開五個地形（藏單位、橋、地被），在固定格子的頂面中心、側面三區、格線、夜空三帶取樣，寫成生成檔 `data/terrain/biomePalette.generated.ts`（檔頭註明產生指令與 3D 提交；改了 3D 群系表就重跑，`tests/BiomePalette` 比對生成檔與群系表雜湊，不一致就紅）。
- **2.5D 讀生成檔**：`TERRAIN_THEMES` 與 `SceneTheme` 的顏色欄位改讀它；地面貼圖改成「生成色填底＋貼圖只給細節」（`TerrainDetailLayer` 已有這條路），曝光倍率 `TERRAIN_SKIN.exposure` 改成「打光後頂面中心 luma 對到 3D 同點」的量測值。
- 紅格：`GRID_OVERLAY.WARNING` 與 `R3D_WARNING_LOOK` 欄位相同，收成正本一份。
- 背景：2.5D 的 `background.ts` 改畫正本的三色漸層；漂浮群島用 3D 的 Backdrop3D 離線拍成每地形一張圖（藏地形與單位，同相機），2.5D 當背景圖貼。`bgFeature`（光柱、極光…）保留或關掉由代表素材板決定。

### 乙：3D 模型離線烘成 2.5D 精靈

- 地被：`cover.glb` 的每個零件用 Blender 以 2.5D 的固定視角（同 `render_obstacle.py` 的相機與光向）烘成精靈圖集，去背、打包進 `public/assets/cover2d/`。
  - 對色：3D 的地被吃各地形的光與 `groundDecorGain`，用障礙物那套光烘不會自動對色。森林關卡採「烘中性底色（白光、只留明暗）＋執行時依生成色表染色」，一份圖集五個地形共用；森林板對不上色再改「每地形各烘」，並在板上寫明。
- 擺放：2.5D 讀 3D 同一份 `groundDecorPlacements`（三份選圖規則收成一份，解待辦「小物件後續」那條耦合），畫進靜態地形層（`TerrainBlockCache`），草不搖。
- 島側三區、島底：同樣從 3D 地形網格拍側面條帶，2.5D 側面繪製改貼條帶（或照 `R3D_SIDE_ZONES` 的分區色在程序側面畫三區；代表素材板二選一）。

### 不動

2.5D 打光通道、單位、特效、HUD。3D 的程式與群系表。

## 5. 流程與拆包

| 包 | 內容 | 執行 | 檔案範圍 | 紅色驗收 |
| :-- | :-- | :-- | :-- | :-- |
| 0 | 3D 取樣產生 2.5D 色表（不碰 3D） | 主席 | `tools/render3d/sample-palette.mjs`、`data/terrain/biomePalette.generated.ts`、`tests/BiomePalette` | 生成檔與群系表雜湊一致；同一份 3D 重跑取樣兩次，每個色差 ≤ 10 級（原訂 2；12-09 實測兩趟最大差 9＝沙漠格線、6＝沙漠頂面，其餘 ≤ 5，森林全 ≤ 2；對 2.5D 對色看不出來） |
| 1 | 森林代表素材：甲（色、背景、紅格）＋乙（地被、島側、島底） | 主席（定調，不外派） | 2.5D 地形與背景、`tools/assets/blender/` 新烘焙腳本 | 三欄板＋盲評 ≥ 3 |
| — | **停下**：板交上層主席，過了才做其餘四地形 | | | |
| 2 | 其餘四地形套用 | 可拆：烘焙派 Hydrogen／Sonnet，套色主席 | 各地形資料列與烘出的圖 | 每地形三欄板；`perf:mem` 前後 |
| 3 | 重錄 2.5D 保真基準（`rebaseline-fidelity`，新舊差異圖只有地形／背景變） | 主席 | `tools/ui-e2e/baseline/fidelity/` | 差異圖；`perf:guard` |

Blender 烘焙不和 `perf:*` 同時跑。

### 包 1 的切入點（12-09 主席看過森林 2.5D 現況對 3D light=0）

- 差距，由大到小：
  1. 背景：2.5D 是青綠漸層加波浪剪影；3D 是深藍夜空加漂浮小島。
  2. 頂面：2.5D 是飽和翠綠；3D 是橄欖、卡其色，花草地被很密。
  3. 側面：2.5D 是暗綠；3D 是土褐色，往下變暗。
  4. 縮圈紅格：2.5D 偏橘；3D 偏紅，邊緣比較亮。
- 樹：兩邊本來就不同（3D 用真模型），不在這一包的範圍。
- 頂面做法：在 2.5D 地塊烘焙（`TerrainRenderer`／`TerrainBlockCache`）先用色表填底，貼圖只用灰階細節疊上去（canvas 的 `luminosity`／`soft-light`，或先把貼圖去色）；最後校曝光倍率，讓打光後的頂面中心亮度對到色表的 `top`。
- 新舊對照：核准前新外觀放在除錯網址旗標後面，例如 `?align25=1`（除錯旗標照 ADR 0049 留在網址，不進畫面選項）。核准後改成預設、刪掉旗標，再照 `rebaseline-fidelity` 重錄。
- 三欄板的工具：`tools/ui-e2e/out/deliver/board2.mjs FOREST 198 2d`（`EXTRA=align25=1`）與 `... r3d`（`EXTRA=light=0`），tick 用交接寫的那組。

### 包 1 進度（12-09 第二刀，等上層主席核准）

- 結構：`TerrainAlign.ts` 是唯一判斷點（入口薄層，旗標開才 `import('./alignRuntime')`）；數值全在 `data/terrain/align25.ts`；樹冠染色與反解在 `alignTint.ts`；島外小浮島 `AlignedIslets.ts`。
- 第一刀（甲＋乙，`233c6bfb`、`da7ce374`）：色表色經擬合的 2.5D 打光模型反解當底色；貼圖去色；夜空、紅格；地被（Blender 中性灰草 `cover25`）；頂面輪廓線加粗。
- 第二刀（上層主席 12-09 裁定）：
  - envChroma 對齊時覆寫（`ALIGN_ENV_CHROMA` FOREST 1，經 `terrainEnvChromaOf` 進 `LightingPass`），打光模型重擬 CHROMA 0.39→0.74；天空藍增益 1.6→1.35。
  - 樹冠染色（`ALIGN_TREE`）：障礙物精靈（`RenderDispatcher` 經 `alignedObstacleOf`）與島外小浮島的樹，葉子像素換成 3D 樹冠色的反解底色、保留明暗，樹幹不動。樹冠色取樣：`stage4-median.py canopy`（3D 截圖；`r3d:palette` 的取樣是只有地塊的鏡頭，沒有樹，沒加欄位）。
  - 地被：三種綠（`TINTS`，格子雜湊決定）、彩度放大 1.5、每格 7～10 叢、零星黃紅花點。
  - 側面：背光面往 sideLit 混 50%、彩度收到 0.6（`ALIGN_SIDE`）；頂緣草唇＝FRINGE 垂草改短、改密、改頂面色（`ALIGN_LIP`）。
- 實測（森林 198，`python tools/ui-e2e/stage4-median.py ground|canopy|sky|red <png>`）：

  | 量 | 現行 | 對齊 | 3D light=0 |
  | :-- | :-- | :-- | :-- |
  | 地面 | (33,68,45) luma 60.0 | (86,72,31) luma 72.4 | (78,71,29) luma 70.9 |
  | 樹冠 | — | (102,121,54) | (140,142,63) |
  | 天空左中 | — | (0,18,43) | (1,18,44) |
  | 紅格格心 | — | (155,53,33) | (158,48,20) |

- 板：`docs/plans/render-arch/look/r14/board_stage4_forest.jpg`（上：現行／對齊／3D；中：戰場中央原尺寸 2×；下：對齊版 tick 204～222 各自載入）。
- 還差：樹冠比 3D 暗、偏綠（紅 −38）；島外小浮島的樹比島上的亮；地面比 3D 偏黃、彩度高；側面沒有砌石紋理、島底鐘形沒做（照裁定不做）。

### 包 1 第三刀與包 2（12-09 使用者看板後裁定，已做完）

- 使用者原話：「對齊版2.5D植被原來比較好看，現在版本像雜訊」。森林做法核准，五地形一路做完、不逐地形停；做完後由上層主席合併、push、部署給使用者實機驗。
- 待做順序與設計（主席定）：
  1. 森林地被改回現行樣式（`GRASS_DETAIL` 動態草叢、各地形 `decor`），對齊時只換色；刪 `cover25` 與 `render_obstacle.py` 的 `COVER_FOREST`（已還原，`cover25` 從沒進 ASSET_LEDGER）。
  2. 換色的單一入口：`ObstacleSpriteStore.setImageFilter(fn)`（換時清合成快取、遞增 revision，地塊與草叢循環照既有機制重烘）；`alignRuntime` 裝濾鏡，表在 `align25` 的 `ALIGN_SPRITE_TINT`（每個圖集類型：所屬地形、foliage／all、色表欄位）。裝好後拿掉 `RenderDispatcher` 的 `alignedObstacleOf` 與 `AlignedIslets` 的 `tintTree`（避免染兩次）。打光遮罩與剪影也經 `getObstacleSprite`，形狀不變。
  3. `r3d:palette` 加 `obstacle` 欄（`r3d-shots` 最後開模型重載一次，每個障礙物格投影到離地 0.9 格處取塊、取中位數；開模型後地圖和只有地塊那趟不同，不能逐像素比）。
  4. 四地形：`ALIGN_LIT`（先沿用森林參數，用 `stage4-median.py ground` 對 3D 調 OFFSET）、`ALIGN_SKY_GAIN`、`ALIGN_ENV_CHROMA` 各一欄；邊緣裝飾（EAVE／GLOW）換色表色；小浮島的障礙物改用該地形的 `obstacleStyle`。
  5. `align25` 進 `constants/displayOptions.ts` 與 DISPLAY 面板：欄位 `r3dOnly` 改成 `only: '3d' | '2d' | null`，`align25` 預設關（使用者 12-09 改成預設開，保真基準重錄 `011c6bd3`）、要重載、3D 下停用；`TerrainAlign` 改讀 `getDisplayOptions()` 與 `getRendererState()`，刪 `TERRAIN_ALIGN`。
  6. 每地形三欄板（含中央 2×）＋森林與一個深色地形的同次載入連拍；全套驗收＋`e2e:ui`＋`r3d:shots`＋`r3d:unit-washout`；更新 TODO 與 HANDOFF。

- 結果（12-09，`board2.mjs` 同回放同 tick，`stage4-median.py ground` 頂面中位數，2.5D 對齊／3D `light=0`）：

  | 地形 | 地面 | 天空左中 | 說明 |
  | :-- | :-- | :-- | :-- |
  | 森林 198 | (81,72,29)／(78,71,29) | (0,18,43)／(1,18,44) | 地被回到原圖樣只換色（`DECOR_GRASS` k 0.6）；樹 k 1.4；小浮島精靈預先壓暗 `TREE_SHADE` 0.6 |
  | 沙漠 397 | (147,101,73)／(146,100,72) | (0,26,67)／(0,28,71) | 沒有邊緣裝飾，頂緣色帶只有 `ALIGN_RIM` |
  | 冰原 432 | (102,80,97)／(100,79,99) | (13,16,25)／(12,16,23) | |
  | 熔岩 163 | (90,40,30)／(79,33,27) | (8,2,19)／(5,3,18) | 液面強度壓到 0.4（`ALIGN_LIQUID`）；3D 頂面是暗岩細裂紋，2.5D 仍是亮液面，差最多 |
  | 虛空 311 | (66,46,78)／(69,49,80) | (4,4,18)／(5,5,17) | |

  - OFFSET 調法：每輪加上殘差（2.5D − 3D）的一半，兩輪收斂。
  - 還差：熔岩頂面材質；側面砌石紋理與島底鐘形（2.5D 沒做）；地被選圖規則仍是三份（只換色，沒收）。

## 6. 驗收指令

```bash
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs                 # 2.5D
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots                                   # 3D 不變
npm run perf:guard                                  # 包 3 之後
npm run perf:mem                                    # 前後比對（新圖集的記憶體）
```

## 7. 什麼時候停下來問

- 代表素材板（包 1）交出後，停下等上層主席。
- 取樣色在 2.5D 打光後怎麼調都對不上 3D 同點（頂面 luma 差 > 10%）：回報，不改 3D。
- 2.5D 新圖集讓 `perf:mem` 在手機解析度多出 > 50 MB，或入口 bundle 超預算：回報。
- 島側／島底兩種做法都看不出對應：回報，請上層主席決定要不要先只做甲。
