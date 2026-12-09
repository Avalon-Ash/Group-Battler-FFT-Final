# 交接

> 更新 2026-12-09 深夜（雙管線線，階段 4 五地形完成）。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)。
> 較舊的完整交接在 [archive/](archive/)（12-05 兩版）；3D 線各棒經過看 `git log` 與 [last-mile 開案書](plans/render-arch/last-mile.md)。

## 0. 下一棒從這裡開始

- **位置**：`main`。雙管線線（`feat/dual-pipeline`，階段 2～4）已在 12-09 合併（`3015fd3c`）、push、部署兩邊，等使用者實機驗。架構依據 [ADR 0048](adr/0048-dual-pipeline-coexistence.md)、[ADR 0049](adr/0049-default-3d-and-display-options.md)。
- **下一輪**：3D 地板材質美術輪（[待辦](TODO.md)），使用者實機驗完這版之後開。
- **階段 2、3 已完成**：階段 2 可讀性兩輪（`12c6aea8`、`19890365`，盲評板 `plans/render-arch/look/r14/board_blind_*_v6.jpg`）；階段 3 預設 3D＋畫面設定（`1d3f4d5d`，ADR 0049）。
- **插隊修正（12-09）**：
  - 單位被事件光洗白：`d0e72083`。單位直接光有照度上限 `R3D_UNIT.DIRECT_LIGHT_CAP`，由群系表導出（平常最亮光 × 1.25）。檢查 `npm run r3d:unit-washout`，板 `look/r14/board_unit_washout*.jpg`。
  - 特效保色相 fxTone 進畫面選項（面板 FX COLOR）：`d2cff3dd`；使用者 12-09 決定預設開（`?fxtone=0` 關）。
- **階段 4 五地形完成（已合併，對齊版預設關）**：開案書 [stage4-25d-align](plans/stage4-25d-align.md)，定標＝3D `light=0`。
  - 包 0 完成（`761bd061`）：`npm run r3d:shots` 後跑 `npm run r3d:palette`，產生 `data/terrain/biomePalette.generated.ts`。
  - 第三刀＋包 2：DISPLAY 面板 `3D LOOK`（`align25`，只對 2.5D、預設關、重載）。障礙物與地被改走圖集濾鏡只換色（使用者：對齊版植被原本好看、新的像雜訊），`cover25` 已刪。板 `plans/render-arch/look/r14/board_stage4_<地形>.jpg`，連拍 `board_stage4_seq_{forest,void}.jpg`；數字與還差的在開案書 §5。
- **量測紀律**（瓶頸是 token）：
  - 每包只跑一次 lint、test、build、`runtime-smoke --query=r3d=1`，再加一張對照板。
  - 重量測只在階段結尾跑。
  - 跑重量測時不改原始碼（Vite 熱重載會讓結果全 0）。
- **截圖工具（不進版控）**：
  - 單張：`tools/ui-e2e/out/lm/shot.mjs <地形> <tick> r3d`。
  - 盲評板：`tools/ui-e2e/out/deliver/board2.mjs <地形> <tick> r3d`（`TAG`、`EXTRA`），再用 `tools/ui-e2e/out/lm/board.py` 拼。
  - tick：沙漠 397、森林 198、冰原 432、熔岩 163、虛空 311。
  - 盲評題目：`tools/ui-e2e/out/deliver/review-prompt-v6.md`。

## 1. 現況

- **`main`**：12-09 合併 3D 線（`538366ea`），同日再合併雙管線線（`3015fd3c`）並 push。2.5D 保真基準 0 差異、沒有重錄。
- **部署**：Cloud Run `tactical-os-00027-rhh`（`3015fd3c`），`https://tactical-os-450392589080.asia-east1.run.app`，預設 3D，`?r3d=0` 看 2.5D，`?r3d=0&align25=1` 看對齊版。GitHub Pages 是同一版。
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
  - `r3d:shots`：熔岩與冰原影子邊緣。
  - `r3d:shots` 熔岩側面受光比 1.35（門檻 1.4，31.6／23.4）：12-09 合併前才發現，來源沒查（階段 4 沒動 3D 渲染，但分支上階段 2 改過 `constants/render3d.ts`、`TerrainShading.ts`、`LightMood.ts`）。門檻不放寬，新的紅。
  - `r3d:capture-check`：合併前就紅。
  - 繪製次數（`r3d:bench-gate`，門檻 u20 90／u40 140 沒放寬，等上層主席判）：fxTone 預設開後中位 u20 161→217、u40 152→227、u40ult 153→244；出貨設定（地被、障礙物開）154→211～220。
  - `r3d:fxtone-check` 彩度：保色相彩度只往 2D 靠 0.013（P1 停下條件沒過）；使用者仍決定預設開。
  - `r3d:fxtone-check` 凍結幀不穩：藏橋後仍有一小塊（約一隻單位大小，沙漠左上仙人掌旁）每幀不同，約 800 px，來源未查；2D 參考頁已釘 `r3d=0`、3D 釘 `light=0`（12-09）。
  - `CoreAnchor`：全套件滿載時偶發失敗，單獨跑過。
  - `e2e:ui` 的 touchmove 警告：main 11-29 起就有。
  - `AgentRunner`：Windows 時序測試。
- **提案沒做**：
  - VFX 零件預載：要量化種子與零件目錄，屬架構改動。包 7 量到最長單幀 116.5 ms。
  - 施法圈與警告格那一格的地被壓暗：地被著色器沒有逐格資料。
  - 液面：要新的繪製與半透明著色器。
  - 中心點 `{0,0}` 有三處定義，要收成一處（解耦提案）。

## 2. 等使用者回答

- 3D 去留的最終判斷：階段 3、4 已部署，等實機看完一次判。
- 對齊版（DISPLAY `3D LOOK`）要不要當 2.5D 預設（當預設要重錄保真基準）；3D 可讀性盲評 v6 沒過要不要再做；FX COLOR 預設開的觀感。
- last-mile 預設關的提案要不要開：P1 `?tonecurve=hue`、P2 `?cam=close`、`?light=low`、P5～P7。階段 3 起改成設定面板的開關。板：`plans/render-arch/look/r14/board_p2_proposals.jpg`。
- PLAY 類 MOBA 手感：實玩後列出最影響手感的 3～5 個痛點（[待辦](TODO.md#play-手感線12-05-外部整頓提出)）。
- 沙漠岩柱影子：12-03 同意先不加，等手機測完再談。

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
