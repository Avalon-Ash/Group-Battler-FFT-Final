# 0063 3D 地形有斜坡、障礙物連成片、植物由 TreeGen 烘焙

狀態：採用
日期：2026-12-22

## 背景

使用者 2026-12-22：「想改都能改 畫面對標的是三十年前的fft 最近有重置版能對標更好 之前地形坡度和集體障礙物都沒做完」「你那聖誕樹也太醜 Git不是有一個專門搞植物的repo嗎 拆來用」「各場景的植皮都用這套流程優化」。
重製版只當品質標尺，不照抄它的地圖、角色與美術外觀。

## 決定

1. 修訂 0045「接地三件事」的前兩件：障礙物那一格的地塊不再變色、不墊碎石墩。兩階受光（cel）沒有模型在用，一起刪掉。
2. **斜坡只是外觀**（`terrain/tileRamp`、`R3D_RAMP`）：相鄰差一層時，低的那格從牆腳長坡。高度用「到那條邊的距離」算，相鄰兩格接得起來；格心是平的，單位、特效、點選與模擬高度都不變。差兩層以上維持崖壁。
3. **崖壁與頂面有起伏**（`R3D_RELIEF`）：著色器用有限差分改法線，不用螢幕導數（會有 NaN，見 `npm run r3d:nan-check`）。
4. **相鄰的同類障礙物補連接件**（造形表的 `link`）：樹籬、殘牆、冰脊、玄武岩、符文牆。只補畫面，不改哪一格能走。
5. **植物用 TreeGen（ProcThreeTree，MIT）離線烘**，執行時不帶它的程式：
   - 樹（`tools/assets/scenery/bake_trees.mjs`）：枝幹取低面數版；葉子分成幾百簇，每簇貼一對交叉卡，卡片的圖是那棵樹真的葉簇拍下來的。十種共用圖集 `leaves.webp`。葉片在片段著色器挖空，影子也挖空。
   - 地被（`bake_cover.mjs`）：29 種真的植物，從遊戲的鏡頭仰角拍，貼成正對鏡頭的卡（`face`）。鏡頭角度固定，所以一張卡就夠。
   - 石、冰晶、玄武岩、石碑與連接件由 `make_scenery.py` 產。
6. 樹冠寬度有上限（`TREE_SPREAD`）：再大會蓋到站在樹前那一格的單位。

## 放棄的做法

- 把 0045 整份標成已取代：模型層、角色挑選、誰畫只問一處都還有效。
- 每格各自收邊的坡：讀起來像荷葉邊，換成距離場。
- 自己寫的紙片樹：使用者說醜。
- TreeGen 原網格直接進遊戲：一棵上萬面，手機帶不動。
- 執行時跑 TreeGen：多一大包程式與載入時間，植物又不會變。

## 後果

- 內顯 1600×900、16 人混戰每幀約 45 → 54 ms；障礙物（含島外的樹）約占 9 ms，其中影子 3 ms。獨顯不是瓶頸。手機實機沒量。
- 障礙物與地被的檔案合計 4.3 → 6.8 MB（未壓縮）。
- 格線與紅色預警格的可讀性重新調過，五個地形都過 `npm run r3d:floor-readability`（門檻沒動）。0062 那一版在森林沒過這一項（紅格 9.5、下限 15；格線 22.8、下限 30），這次補回。
- 2.5D 不變，顏色也不跟（0064）。

## 證據

- `engine/render3d/scene/terrain/tileRamp.ts`、`engine/render3d/scene/terrain/TerrainShading.ts`、`engine/render3d/scene/terrain/GroundCover.ts`
- `engine/render3d/scene/obstacles/ObstacleLayer.ts`
- `tools/assets/scenery/bake_trees.mjs`、`tools/assets/scenery/bake_cover.mjs`、`tools/assets/scenery/make_scenery.py`
- `tests/TileRamp.test.ts`
