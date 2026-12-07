# 0045 新渲染器的障礙物用真模型，接地靠「那一格換岩地」

狀態：採用
日期：2026-12-07

## 背景

新渲染器的障礙物原本是畫家橋貼上去的精靈：不受光、不投影，和 3D 地塊之間沒有過渡。使用者 2026-12-07 看過兩版後指出「接地到網格的過渡沒做、很突兀」，同意 `docs/plans/render-arch/scene-design.md` §2.2 的做法（障礙物那一格本身換成岩地、模型半埋並帶傾斜、碎石墩留作過渡），並在看過對照板 `look/r13/board_obstacle_ground_v2.jpg` 後通過代表素材關卡。
同一輪沙漠的 `TERRACE` 配方改成沙丘高度場、障礙物改為全場均勻分布（0044 的配方機制不變，只是那個配方的內容換了）。

## 決定

- **模型層是 `ObstacleLayer`**：每個模型檔一個 `InstancedMesh`；位置只經 `WorldSpace.fromTileOp`（RenderSpec §15）。模擬的障礙物種類不增加，造形依鄰格推出的結構角色挑（`obstacleRole`）。
- **誰畫障礙物只有一個判斷**：`ObstacleLayer.handles(type)`。畫家橋略過精靈（`BridgeCapture.setObstacleSkip`）與地塊換岩地（`TerrainMesh.setRockCells` 接 `footColorAt`）都問它，不各自判斷。模型沒載好或載入失敗就照舊畫精靈。
- **接地三件事**：
  - 那一格的地塊往「碎石墩底色 ÷ `tileRim`」乘色（`R3D_OBSTACLE.ROCK_CELL_STRENGTH`），亮邊變岩色。只動 instance 顏色，不改著色器、不加繪製次數。
  - 模型下沉 `SINK` × 高度、繞格心傾斜 `TILT_MIN_RAD`～`TILT_MAX_RAD`，方向與角度取自每格雜湊。
  - 底下墊壓扁的碎石墩（造形表的 `foot`），鋪到格的內切圓；模型底部頂點色壓暗。
- **造形表只有一張**：`R3D_OBSTACLE.MODELS`（障礙物種類 → 各角色的模型檔、高度、顏色、`foot`）。新增地形＝加一列。
- **載入與暖機照 0041**：開關開著時，開門前把造形表的模型全部要來（逾時照開）；`ShaderWarmup` 用 `createWarmupMesh` 編這個材質的實例著色器與陰影；幾何位元組記進 `LoadLedger`（擁有者 `obstacleModels`，常駐、不登記淘汰）。
- **被模型擋住的單位不另外處理**：模型寫深度，單位剪影（`UnitXray`）的反向深度測試直接生效。
- **開關 `?obst3d=1`**，預設關；關著時畫面與繪製次數不變。五個地形的造形都有了才把預設打開。

## 放棄的做法

- 只加碎石墩不動地塊：做過（接地第一步），亮邊仍框住障礙物，使用者說突兀。
- 地塊著色器加「岩地」分支：同一個判斷會多一處，也多一個著色器變體要暖機。
- 借 `aTile.z` 的負號傳岩地格：那一欄已帶舊版變體與障礙物遮罩，再疊一層意義會耦合。
- 乘色強度用 1（亮邊完全變岩色）：頂面與側面本來就比亮邊暗，同一個乘色會讓側面黑成坑。

## 後果

- 沙漠開著開關時繪製次數 25 → 約 39（九個模型檔各一次，加陰影）。
- 模型來自 CC0 素材（`public/assets/obstacles3d/`）：沙漠是 Kenney 的岩石與殘柱（約 100 KB）；森林是和舊精靈同四棵的 KayKit 樹，貼圖色由 `tools/assets/blender/bake_obstacle_glb.py` 烘成頂點色（約 72 KB），執行時不載貼圖。
- 冰原、熔岩、虛空還沒有造形列，開著開關也照舊畫精靈。
- 回退＝不帶 `?obst3d=1`。

## 證據

- `engine/render3d/scene/obstacles/ObstacleLayer.ts`、`engine/render3d/scene/terrain/TerrainMesh.ts`（`setRockCells`）
- `constants/render3d.ts`（`R3D_OBSTACLE`）、`engine/renderers/RenderSpec.ts` §15
- `engine/render3d/loading/ShaderWarmup.ts`、`engine/render3d/Render3D.ts`（`preload`）
- 提交 `4351b550`、`8d520d91`、`6bb201c9`；對照板 `docs/plans/render-arch/look/r13/board_obstacle_ground_v2.jpg`
- 2026-12-07 實跑（`?r3d=1&obst3d=1`，沙漠）：開門時 36 支著色器、開戰 6 秒後 36 支、晚編譯 0；帳本 `obstacleModels` 94,068 位元組
