# 新渲染器視覺管線診斷（只讀，看圖＋讀碼）

[codex-cost-ok] 使用者點名派 Astra high 看視覺管線。

無人值守：不要提問、不要等確認。只讀：不准改任何檔案、不准開瀏覽器或跑任何量測、e2e、build，不准結束任何行程。碰到缺檔、看不到圖、指令不能跑，寫進報告的「阻礙」一節，不要略過。

## 背景
世界從 Canvas 2D 換成 three.js 全 3D（旗標 `?r3d=1`，分支 `feat/r3d-bridge`）。地塊、單位是真的 3D；特效、格線標示、危害區、棋座、障礙物等沿用舊的 Canvas 2D painter，經「畫家橋」記錄成貼圖四邊形畫進 3D 場景（ADR 0038～0040）；HUD 是疊在上面的 2D 畫布。外觀（第 6 步）調了四輪盲評，使用者看過前幾版說「像半成品」；第四輪仍有三格 2 分（沙漠影子太淡、冰原缺霜、戰鬥中單位可讀性）。目標定標是 Cinderwatch（`docs/plans/render-arch/benchmark/`）。另一條線正在診斷效能（畫家橋每幀 2,000 多次繪製），不用你重做效能分析，但視覺方案若有效能代價要點出。

## 要看的
- 圖（一定要實際看）：`docs/plans/render-arch/benchmark/board_current_vs_cinderwatch.jpg`、`cw_*.jpg`；`docs/plans/render-arch/look/board_terrain_r1.jpg`～`r4.jpg`、`board_units_r1.jpg`～`r4.jpg`；`docs/plans/render-arch/terrain/`、`units/` 裡的截圖。
- 評審與規格：`docs/plans/render-arch/look.md`、`look/JUDGE_BRIEF_r4.md`、`look/judge_r4_a.txt`、`judge_r4_b.txt`；開案書 `docs/plans/render-arch.md` §2（定標與評分表）、§4.4～4.6（光照、後製、特效）。
- 程式：`engine/render3d/Render3D.ts`、`backend/Backend.ts`、`lighting/SceneLighting.ts`、`lighting/BiomeLook.ts`、`scene/terrain/TerrainShading.ts`、`TerrainMesh.ts`、`scene/units/UnitMaterial.ts`、`UnitLayer.ts`、`UnitXray.ts`、`bridge/bridgeShader.ts`、`bridge/BridgeLayer.ts`；參數 `constants/render3d.ts`。

## 要回答的
1. **畫面和定標差在哪**：逐項（光照與明度分層、影子、材質與頂面細節、霧與大氣、特效發光與融合、單位可讀性、整體調色）比對現況與 Cinderwatch，每項給 1～5 分與一句理由（引用具體圖檔）。
2. **管線層級的問題**：哪些差距是**管線結構**造成的、調參數救不回來（例如：沒有後製／泛光／色調映射、2D 橋的四邊形不吃 3D 光與霧、特效沒有發光通道、陰影相機範圍、色彩空間或 tone mapping 設定、橋與 3D 場景的混合順序），每項附程式位置（檔案:行號）。哪些只是參數。
3. **四輪調參為何收斂慢**：從 judge 報告與程式看，是不是在錯的層級調（例如用材質補本該由光照或後製做的事）。
4. **建議的視覺管線**：畫出（文字即可）你建議的每幀渲染順序與通道（場景、陰影、橋、後製、調色、HUD），標出和現況不同之處，以及每項的效能代價量級（明說是推測）。
5. **拆包**：3～6 包，每包寫目標、檔案範圍、可用截圖或數字判定的驗收、先後順序；並標哪些應該等效能那條線（畫家橋合批與圖集）做完再動。

## 輸出格式
- 繁體中文，markdown，總長 ≤ 2,500 字。
- 每個結論標 **[已查證]**（附檔案:行號、圖檔名或文件章節）或 **[推測]**。
- 最後一節「阻礙」。
