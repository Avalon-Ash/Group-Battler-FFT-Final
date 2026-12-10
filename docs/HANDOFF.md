# 交接

> 更新 2026-12-10（地板材質線：虛空第二版過、焦痕機制做完待調外觀、液面待做）。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)。
> 較舊的完整交接在 [archive/](archive/)（12-05 兩版）；3D 線各棒經過看 `git log` 與 [last-mile 開案書](plans/render-arch/last-mile.md)。

## 0. 下一棒從這裡開始

- **位置**：`main`（12-10 合併、push、部署；主資料夾的分支名 `feat/dual-pipeline` 與 `main` 同一個提交）。架構依據 [ADR 0048](adr/0048-dual-pipeline-coexistence.md)、[0049](adr/0049-default-3d-and-display-options.md)、[0050](adr/0050-last-mile-proposals-default-on.md)。
- **這一棒做的（使用者 12-09 卡片）**：
  - last-mile P1（整幀保色相 `hueCurve`，蓋過 FX COLOR）、P2 鏡頭拉近、P5 移軸、P6 飄落、P7 網點預設開（`ecde7bff`，ADR 0050）。3D 像素檢查接 `R3D_EXTRAS_OFF`。
  - 2.5D 對齊版（`3D LOOK`）預設開（`4d7f4ae6`），保真基準兩組重錄（`011c6bd3`，證據板 `tools/ui-e2e/out/rebaseline_align25_evidence.jpg`）。色表沒重取，理由在 DECISIONS。
  - 技能焦痕藍白馬賽克修正（`bd33cc04`）：元兇是餘燼項，已拿掉，半徑封頂。板 `plans/render-arch/look/r14/board_scorch_fix.jpg`。
  - 合約：派工改「優先」、驗收改交出前、派工單加時限（`189b1218`、`59bc0ffd`）。
- **進行中（12-10）**：3D 地板材質美術輪，分支 `feat/floor-material`（未合併）。開案書 [floor-material](plans/floor-material.md)。使用者 12-10 卡片：方向通過、可讀性改量得到的下限、限制 #1／#4～#7 照提案改。已做（`f83ec6d4`、`f37e7694`）：量尺 `npm run r3d:floor-readability`（紅格 ≥ 15（安全網，定案）、格線 ≥ 30，森林 22／37.7）；ADR 0051（定調期間色表手動重取，旗標 `BIOME_PALETTE_TUNING`＝true，**這個旗標開著不合併**）、0052（bench-gate 以每幀判）、0053（地形貼圖入口，程式在焦痕包）；#7 逐格壓暗拿掉。第四版板 `plans/render-arch/look/floor/board_forest_v4.jpg`、`board_forest_atmo_v4.jpg`，盲評見開案書 §8.6。森林第五版（§8.7）、沙漠（§10，`0e909303`）、冰原（§11.1）都過量尺與盲評（兩位、無否決；森林第五版和沙漠同一輪評）。熔岩（§11.4，`55467cb5`）也過。格線下限依地形（上層主席裁定，§3；`0991ad99`），虛空量尺過，但**盲評第一輪沒過**（§11.2，Sonnet 材質感 2）。各地形盲評共同的下一個槓桿：斷面仍讀成一根根六角柱（降 `CORNER`／`COLUMN_JITTER`，森林與沙漠還是舊值）。虛空第二版過（`cc048581`，§11.5，兩位 B 第一、無否決；群系表圖樣色改深才看得到裂紋）。焦痕機制做完（`a59117a0`，§12：只認火場、手繪痕貼圖、ADR 0053 入口 `TerrainTextures`、`?scorch=0`），**外觀太淡、沒做板與盲評**。液面只寫了做法（§13，頂面著色器的不透明材質模式）。下一步：焦痕在地被少的安靜地面拍開關對照、調強度 → 交板與盲評 → 3 液面 → 共同意見（六角柱、白頂緣、背光崖）→ 4 收尾（重取色表＋重錄）。上線版對照用 `C:\Git\_wt_floor_main`（main `396bfcb3` 的唯讀工作樹，`node_modules` 是 junction；收尾時拆）；拍照與板的腳本 `tools/ui-e2e/out/floor/cap.sh`、`board_biome.py`、`board_blind_biome.py`。
- **插隊修正（12-09）**：
  - 單位被事件光洗白：`d0e72083`。單位直接光有照度上限 `R3D_UNIT.DIRECT_LIGHT_CAP`，由群系表導出（平常最亮光 × 1.25）。檢查 `npm run r3d:unit-washout`，板 `look/r14/board_unit_washout*.jpg`。
  - 特效保色相 fxTone 進畫面選項（面板 FX COLOR）：`d2cff3dd`；使用者 12-09 決定預設開（`?fxtone=0` 關）。
- **階段 4 五地形完成（已合併）**：開案書 [stage4-25d-align](plans/stage4-25d-align.md)，定標＝3D `light=0`。
  - 包 0 完成（`761bd061`）：`npm run r3d:shots` 後跑 `npm run r3d:palette`，產生 `data/terrain/biomePalette.generated.ts`。
  - 第三刀＋包 2：DISPLAY 面板 `3D LOOK`（`align25`，只對 2.5D、重載；12-09 改預設開）。障礙物與地被改走圖集濾鏡只換色（使用者：對齊版植被原本好看、新的像雜訊），`cover25` 已刪。板 `plans/render-arch/look/r14/board_stage4_<地形>.jpg`，連拍 `board_stage4_seq_{forest,void}.jpg`；數字與還差的在開案書 §5。
- **量測紀律**（瓶頸是 token）：
  - 每包只跑一次 lint、test、build、`runtime-smoke --query=r3d=1`，再加一張對照板。
  - 重量測只在階段結尾跑。
  - 跑重量測時不改原始碼（Vite 熱重載會讓結果全 0）。
- **截圖工具（不進版控）**：
  - 單張：從 repo 根目錄跑 `tools/ui-e2e/out/lm/shot.mjs <地形> <tick> r3d`（現在預設 3D，2.5D 要 `EXTRA=r3d=0`）。
  - 盲評板：`tools/ui-e2e/out/deliver/board2.mjs <地形> <tick> r3d`（`TAG`、`EXTRA`），再用 `tools/ui-e2e/out/lm/board.py` 拼。
  - tick：沙漠 397、森林 198、冰原 432、熔岩 163、虛空 311。

## 1. 現況

- **`main`**：12-09 合併 3D 線（`538366ea`），同日再合併雙管線線（`3015fd3c`）並 push。2.5D 保真基準 0 差異、沒有重錄。
- **部署**：Cloud Run `tactical-os-00028-rqc`（`49a10b57`，12-10），`https://tactical-os-450392589080.asia-east1.run.app`，預設 3D，`?r3d=0` 看 2.5D。GitHub Pages 同一版（`ef599b4a` 修 CI 的 ADR 檢查後）。2.5D 預設對齊版，`?r3d=0&align25=0` 看舊外觀。
- **3D 的去留（使用者 12-05、12-09）**：
  - 12-05：整體偏好 Pages 上的 2D，也比較穩。
  - 12-09：決定 3D 預設開，2.5D 對齊 3D 的植被、氛圍與群島，兩者用開關切換；丙方案不做。
- **3D 外觀的來源**：
  - 色調定標：[fft-anchor](plans/render-arch/fft-anchor.md)。
  - 場景生成：[scene-design](plans/render-arch/scene-design.md)、[ADR 0044](adr/0044-map-recipes-and-road-cells.md)。
  - 障礙物真模型：[ADR 0045](adr/0045-obstacle-models-and-rock-cells.md)，`?obst3d=0` 關。
  - last-mile 代做項目與退回方法：[last-mile §7](plans/render-arch/last-mile.md#7-代做的決定與退回方法2026-12-09-從交接搬來)。
- **教訓**：其餘地形的模型一律先用舊精靈的來源（`tools/assets/blender/render_obstacle.py` 的 TYPES），不另找素材（使用者 12-07 嫌 Kenney 的樹醜）。
- **已知紅（不擋）**：
  - `r3d:shots`（12-09 起釘 `tonecurve=0`）：冰原、熔岩影子邊緣與熔岩側面受光比時紅時過，同一版連跑會變（最後一次全過，熔岩比 2.01）；來源沒查。
  - `r3d:capture-check`：合併前就紅。
  - 繪製次數（`r3d:bench-gate`，門檻 u20 90／u40 140；ADR 0052 起只當警示，判紅看內顯那一趟的每幀）：fxTone 預設開後中位 u20 161→217、u40 152→227、u40ult 153→244（量於 hueCurve 預設開之前；hueCurve 開著時不畫特效權重那一次，要重量）。
  - `r3d:fxtone-check` 彩度：保色相彩度只往 2D 靠 0.013（P1 停下條件沒過）；使用者仍決定預設開。
  - `r3d:fxtone-check` 凍結幀不穩：藏橋後仍有一小塊（約一隻單位大小，沙漠左上仙人掌旁）每幀不同，約 800 px，來源未查；2D 參考頁已釘 `r3d=0`、3D 釘 `light=0`（12-09）。
  - 滿載偶發失敗、單獨跑過：`CoreAnchor`、`AgentRunner`（Windows 時序）、`SetDress`、`StatusResume`。`e2e:ui` touchmove 警告（11-29 起）。
- **提案沒做**：
  - VFX 零件預載：要量化種子與零件目錄，屬架構改動。包 7 量到最長單幀 116.5 ms。
  - 施法圈與警告格那一格的地被壓暗（地被著色器沒有逐格資料）；液面（新繪製與半透明著色器）。
  - 中心點 `{0,0}` 有三處定義，要收成一處（解耦提案）。

## 實機紀錄

- 12-09 使用者回報（合約總管轉述）：穩 60 FPS，五個旗標全開（`cam`、`tilt`、`fall`、`dots`、`tonecurve`）。

## 2. 等使用者回答
- 地板森林第四版板（`plans/render-arch/look/floor/board_forest_v4.jpg`、`board_forest_atmo_v4.jpg`）：只是告知，不擋後面的地形。

- 3D 去留的最終判斷：階段 3、4 已部署，等實機看完一次判。
- `CLAUDE.md`「席位與授權」補 12-07「分層」副本（合約總管 12-09 提出，照 relay-diorama `AGENTS.md` 的兩張表）。
- PLAY 類 MOBA 手感：實玩後列出最影響手感的 3～5 個痛點（[待辦](TODO.md#play-手感線12-05-外部整頓提出)）。

### 尚未回饋的實機確認

- 新渲染器：iPhone 冷啟動、換場、長跑、最重回放與戰鬥畫面。[細節](TODO.md#新渲染器)
- 現行版 PLAY：桌機滑鼠、手機觸控、瞄準、技能取消、直橫版面。[細節](TODO.md#play-與介面)
- 現行版打光與特效：手機發熱、切回 App、暗底單位、大型技能。[細節](TODO.md#舊版打光與特效)
- 其他手感：音效、速度線、導播換鏡、棋盤貼圖。[細節](TODO.md#其他回饋)

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/ 預設 3D；?r3d=0 看 2.5D
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots            # 五地形截圖檢查
```
