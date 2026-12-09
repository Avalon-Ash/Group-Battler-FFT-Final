# Neon high 對視覺重構積壓的檢視（2026-12-02）

> agy `gemini-4-neon-high`、`--mode plan` 只讀，第三趟成功（前兩趟讀檔被無頭模式拒絕：第 1、38 步）。262 秒。原文照錄，連結是它自己寫的本機路徑。主席抽查與彙整在 `visual-backlog-review.md`。

> **查證範圍說明**：程式以 `C:\Git\_wt_r3d_seams`（[constants/render3d.ts](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts) 與 [engine/render3d/](file:///C:/Git/_wt_r3d_seams/engine/render3d/Render3D.ts) 全檔）為準；Cinderwatch 定標改由 [board_terrain_r4.jpg](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/board_terrain_r4.jpg) 右欄五地形實圖檢視，`benchmark/cw_*.jpg` 單張原檔名與 `_wt_r3d_nostencil`、`_wt_r3d_direct`、`diag/r2-direct.md`、`diag/glsl-studies-eval.md`、`docs/HANDOFF.md` 未在可讀清單內，其內部細節記為**未知**。

---

## 一、排序（視覺影響 × iPhone 代價）

現行 iPhone 14 Pro 最重回放約 **39.6 FPS**（25.3 ms：JS 10.0 ms、GPU+瀏覽器 15.3 ms，緩衝 354×626、MSAA 關；已查證 [knobs-iphone.md:13](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/knobs-iphone.md#L13)），任何全螢幕效果都必須先看像素帳。建議分四梯次推進：

| 梯次 | 項目（含合併） | 視覺影響 | iPhone 成本（354×626） | 先做理由 |
| :--- | :--- | :--- | :--- | :--- |
| **P0 建尺與止血** | **G3**（手機解析度＋戰鬥同鏡位板）＋**後製單趟實測**（量關 Bloom 省幾 ms） | 決定方向 | 0（工具／量測） | 手機降 0.6×、關 MSAA 後沒盲評過可讀性（已查證 [visual-backlog.md:11](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/visual-backlog.md#L11)），且 Bloom 成本未知（已查證 [knobs-iphone.md:28](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/knobs-iphone.md#L28)）。 |
| **P1 脫離半成品（最高 CP）** | **1) A1＋A2＋熔岩裂紋＋地塊 shader 分支優化**<br>**2) A3＋C1 去模板＋貼地軟圓接觸影**<br>**3) D1＋D2＋D3＋D4＋單位狀態染色**<br>**4) F2＋戰鬥字牆減噪** | **極高**（補齊 2 分否決項、讓角色「落地又活起來」） | **負成本～近 0**<br>（地塊省 Voronoi、去模板省緩衝與 40 次蒙皮、小動態純 transform、接觸影 1 張小圖 instanced） | 幾乎不花像素預算就能直接清掉盲評所有 2 分項，並先回收 GPU 空間給 P2。 |
| **P2 逼近 Cinderwatch** | **5) E5 真 3D 障礙物**<br>**6) B2（含 `ADD_GAIN`）＋B3 調色/微暗角**<br>**7) B1 零件光（點光池）**<br>**8) E1 液面＋B6 輕量漸層背景** | **極高**（解決「最不協調」與「平、死黑」） | **E5**：約持平或略省（拿掉橋大片 alpha-cut＋Reveal 迴圈，推測）<br>**B2+B3**：併入既有 `EffectPass`，微增 0–0.5 ms（推測；Bloom 若原本已跑則不增）<br>**B1**：每像素多 4 盞點光，估 +1～3 ms（全螢幕地塊＋單位，須實機量，推測）<br>**E1+B6**：局部／單面，估 +0.5～1.5 ms（推測） | E5 解決立牌穿幫；B2+B3 解放空轉的泛光並拉出冷暖層次；B1 是 Cinderwatch「火光照鄰格」的核心靈魂。 |
| **P3 補齊與收尾** | **B4**（陰影貼合可見視口＋防閃）、**C3** 變羊、**C2/C5/C6**（2D 疊層收尾與非戰鬥模糊）、**D5/D6/D7**、**F1/F3**、**G1/G2** | 中～低 | B4 像素成本 0（仍 1024²）；C6 僅非戰鬥觸發；D7 須防 PBR 增加 fragment 算力（推測） | 皆不擋「現代化主觀質感」，等 P1–P2 定調後再錄 **G2** 保真基準。 |

---

## 二、漏了什麼（對照 Cinderwatch 與現代 3D 戰棋）

1. **所有單位與障礙物的貼地接觸影（Contact Blob Shadow）**：Cinderwatch 靠 10 取樣 SSAO 壓暗物件腳下（已查證 [look.md:24](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look.md#L24)）。iPhone 跑不起全螢幕 SSAO（估 +4～8 ms，推測），但現行斜向主光影無法把浮空法師或陰影內的角色釘在格子上（已查證 [judge_r4_b.txt:42](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/judge_r4_b.txt#L42)、[board_units_r4.jpg](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/board_units_r4.jpg) 右下）。缺一張貼地軟圓暗影（單一 instanced quad 層，像素面積小、成本極低，推測）。
2. **單位 3D 材質的狀態染色（中毒、冰凍）**：[ARCHITECTURE.md:143](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/ARCHITECTURE.md#L143) 明列「材質參數和狀態層一起接」，但程式碼裡完全沒做（已查證 [UnitPose.ts:67-96](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitPose.ts#L67-L96)、[UnitMaterial.ts:33-50](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitMaterial.ts#L33-L50)），清單也漏記。
3. **2D 戰鬥字牆減噪與 3D 視覺整合**：[board_units_r4.jpg](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/board_units_r4.jpg) 右下可見大量高飽和浮動數字與「禁錮 (50% DR)」直接覆蓋單位頭臉；F2 只提技能名字樣，漏掉整套傷害/狀態字的錯開與精簡，這是實戰可讀性最大殺手（已查證 [board_units_r4.jpg](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/board_units_r4.jpg)）。
4. **空間焦點收邊（微暗角＋高程明暗梯度）**：對照 [board_terrain_r4.jpg](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/board_terrain_r4.jpg) 中欄與右欄，本作全島明度太平均、外圈突兀切入純黑背景；缺併入 `EffectPass` 的輕微暗角（幾乎 0 額外成本，推測）與地形高程微明暗差。
5. **低成本環境活氣**：熔岩裂紋呼吸脈動（[TerrainShading.ts:148](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/terrain/TerrainShading.ts#L148) 已有 `uCrackGlow`，加時間因子幾乎 0 成本）、極少量 3D 空間火星／雪點。
6. **暗色帽盔輪廓分離**：[UnitMaterial.ts:48-49](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitMaterial.ts#L48-L49) 的邊緣光被 `unitAo` 乘暗，導致深色帽盔貼棕色柱壁時無法跳出（已查證 [judge_r4_a.txt:39](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/judge_r4_a.txt#L39)）。

---

## 三、錯在哪（現況誤寫、做法失誤與隱藏效能地雷）

| 項目 | 問題與證據 |
| :--- | :--- |
| **B2 泛光空轉** | 清單只說「門檻用預設 1.2」。實查 **`R3D_BRIDGE.ADD_GAIN: 1`**（已查證 [constants/render3d.ts:396](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L396)、[BridgeLayer.ts:68](file:///C:/Git/_wt_r3d_seams/engine/render3d/bridge/BridgeLayer.ts#L68)），加上地塊上限壓在門檻 0.6／0.9 倍（已查證 [constants/render3d.ts:279-282](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L279-L282)），導致 `BloomEffect(mipmapBlur: true)` 每幀在 iPhone 上跑多趟全螢幕降升採樣，**卻幾乎沒有任何像素超過 1.2**（已查證 [Backend.ts:90-97](file:///C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts#L90-L97)）——白付 GPU 頻寬卻換不到發光！ |
| **B4 陰影圖現況寫錯** | 清單說「陰影圖 1024²……桌機改 2048²」。實查桌機**早已是 2048²**（`MAP_SIZE_DESKTOP: 2048`、`RADIUS_DESKTOP: 4`，已查證 [SceneLighting.ts:32-36](file:///C:/Git/_wt_r3d_seams/engine/render3d/lighting/SceneLighting.ts#L32-L36)、[constants/render3d.ts:39-40,56](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L39-L40)），只有手機用 1024²。真正沒做的是視口貼合與 texel 對齊（已查證 [SceneLighting.ts:61-68](file:///C:/Git/_wt_r3d_seams/engine/render3d/lighting/SceneLighting.ts#L61-L68)）。 |
| **A2 冰原霜做法太重** | 清單說「必須把鄰格高度帶進 instance」。實查程式**已有** `frostSide`（側面頂緣霜帶）與 `frostPatch`（頂面霜斑，已查證 [TerrainShading.ts:141-142,160-161](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/terrain/TerrainShading.ts#L141-L142)、[constants/render3d.ts:237](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L237)），只是 `frostColor` 對比太弱、分布太稀。先用既有頂點高度 `vR3dPos.y`＋提亮霜色即可大幅改善，不必先加 6 鄰格高度緩衝（推測）。 |
| **A3 樹冠淡出做法穿幫** | 清單只嫌「範圍太小」。實查 [bridgeShader.ts:83-94](file:///C:/Git/_wt_r3d_seams/engine/render3d/bridge/bridgeShader.ts#L83-L94) 把頭肩橢圓內 `alpha < 0.5` 直接 `discard`，把樹冠**挖出硬洞**，同時底下的模板剪影又貼上單色塊，結果像 [board_units_r4.jpg](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/board_units_r4.jpg) 右欄綠樹上的破洞灰藍斑！且 `REVEAL_MAX_ZONES: 8` 在 40 人戰場會漏掉邊緣角色（已查證 [constants/render3d.ts:343](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L343)）。方向應改為整棵遮擋樹半透明（不挖硬洞）或換 E5 真 3D 樹時用 dither／透明材質重做。 |
| **A1 沙漠影子原因不全** | 不只是 `shadowFloor: 0x69728d` 抬底，`DESERT` 的 `hemiIntensity: 1.2` 與 `fillIntensity: 0.88`（已查證 [constants/render3d.ts:254-263](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L254-L263)）也直接照亮陰影區，加上主光偏陡（`SUN.y = 0.72`），導致影子既淡又短（已查證 [judge_r4_b.txt:28](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look/judge_r4_b.txt#L28)）。 |
| **B7 FXAA／SMAA 方向走錯** | iPhone 緩衝只有 354×626 再由瀏覽器放大（已查證 [knobs-iphone.md:13](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/knobs-iphone.md#L13)、[Render3D.ts:294-295](file:///C:/Git/_wt_r3d_seams/engine/render3d/Render3D.ts#L294-L295)）。在低解析度上跑全螢幕 FXAA/SMAA 會多付 1～3 趟像素頻寬（估 +1～3 ms，推測），還把格線與細節糊上加糊；拿這份預算把 `WORLD_MAX_DPR_CONSTRAINED` 從 0.9 拉到 1.0 更實際（推測）。 |
| **地塊 Shader 隱藏浪費（漏列）** | [TerrainShading.ts:136-142](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/terrain/TerrainShading.ts#L136-L142) 對**全部地形**每像素無條件跑 3×3 Voronoi 迴圈（`r3dCrackDist`）與 `frost` 雜訊，即使 `FOREST`/`DESERT` 的 `patCells = 0`、`frostPatch = 0`（已查證 [constants/render3d.ts:221,260](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L221)）也照算！加上 uniform 早退分支（Apple GPU 零分歧）可直接省大面積地塊片元成本（推測）。 |
| **1% low 尖峰潛因（漏列）** | [UnitLayer.ts:185-189](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitLayer.ts#L185-L189) 在屍體淡出切換 `transparent` 時呼叫 `material.needsUpdate = true`，可能造成著色器變體重編／管線卡頓（推測，對應 [knobs-iphone.md:31](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/knobs-iphone.md#L31) 的 max 103–109 ms 尖峰）；且 [Render3D.ts:262](file:///C:/Git/_wt_r3d_seams/engine/render3d/Render3D.ts#L262) 每幀無條件更新陰影圖，靜止/暫停時也重畫。 |

---

## 四、建議砍掉或合併

- **直接砍掉**：
  - **E4（改回 `TERRAIN_SKIN` 貼圖）**：程序地塊已 3～4 分且 0 貼圖開銷；回頭用貼圖會擠爆 192 MB 貼圖上限（已查證 [ARCHITECTURE.md:186](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/ARCHITECTURE.md#L186)）並失去跨格連續感。
  - **B7（手機 FXAA/SMAA）**：理由見上節；先靠 G3 手機板驗證是否真有需求。
  - **B5（改材質做高度霧）**：柱底已由頂點色 `SIDE_BOTTOM_SHADE: 0.3`＋`SIDE_FLOOR_FADE: 0.7` 融進暗底（已查證 [constants/render3d.ts:91,120](file:///C:/Git/_wt_r3d_seams/constants/render3d.ts#L91)、[TerrainShading.ts:168](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/terrain/TerrainShading.ts#L168)），改全場材質投資報酬率極低。
  - **E2（島嶼鐘形底座）**：底部已融暗，戰鬥中幾乎不可見。
  - **D8（單位 draw call 合併）**：移出視覺積壓；[pixels-iphone.md:16](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/pixels-iphone.md#L16) 已證實 draw call 非手機第一槓桿。
  - **C4（殘影）**：極少數技能修飾，半透明蒙皮複本反而傷效能，延至最後或直接砍。
- **合併執行**：
  1. **地塊著色包**：A1＋A2＋熔岩裂紋亮度＋`TerrainShading` uniform 早退。
  2. **遮擋與落地包**：A3（修硬洞＋飛行法師）＋C1（去模板與剪影定案）＋貼地軟圓接觸影；後續 **E5 真 3D 障礙物**接手並退役橋上障礙物 `RevealZones`。
  3. **後製單趟包**：先量關 Bloom 成本 → 合併 B2（`ADD_GAIN`＋泛光）＋B3（調色/飽和度/微暗角）進同一 `EffectPass`（`postprocessing` 自動合單 pass），C6 僅留非戰鬥時刻。
  4. **單位動態包**：D1＋D2＋D3＋D4＋補入狀態染色（全在 `UnitPose`/`UnitLayer`/`UnitMaterial`，零像素增幅）。
  5. **特效與字牆清洗包**：F2＋2D 戰鬥浮動文字減噪（F1 僅建置期烘圖，低優先）。
  6. **工具與基準**：G3 放 P0；**G2 延至 P2 完成後再錄**，避免反覆重錄。

---

## 五、各項驗收標準

| 工作包 | 盲評對應格（[look.md §3](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look.md#L33-L45)） | 實機與工具數值驗收 |
| :--- | :--- | :--- |
| **G3＋後製單趟量測** | —（產出手機 354×626 無 MSAA 同鏡位板） | 實機 `?bench=knobs` 補量 Bloom 開 vs 關的 JS 以外 ms 差；確認 0.6× 畫面可讀性無否決（≥ 3）。 |
| **地塊著色包（A1/A2/熔岩）** | 沙漠「影子」≥ 3、冰原「材質」≥ 3、熔岩「材質」≥ 3、五地形「可讀性」全 ≥ 3 | `r3d:shots` 沙漠影內頂面÷受光頂面回落 0.35～0.6；五地形頂面亮度 45～90；iPhone 最重回放 FPS 不降（加 uniform 分支後預期持平或小升）。 |
| **遮擋與落地包（A3/C1/接觸影）** | 單位戰鬥列「可讀性」≥ 3、「單位」≥ 4（含手機 0.6× 板）；樹冠無破洞穿幫、飛行法師落點一眼可判 | 去模板後 iPhone 最重回放平均 FPS ≥ 40、1% low 不降、VRAM 不增；`ios:sim` 貼圖 ≤ 192 MB。 |
| **單位動態包（D1–D4＋狀態色）** | 動態實錄檢視＋屍體淡出無殘影黑塊；中毒/冰凍狀態一眼辨識（單位 ≥ 4） | iPhone 平均 FPS 差 ≤ 2%（雜訊內）；檢查移除 `needsUpdate` 後 1% low／max 幀尖峰是否下降。 |
| **F2＋戰鬥字牆減噪** | 戰鬥中「可讀性」≥ 3（字不壓臉、白核不蓋角色） | 2D 主畫布繪製時間（`draw-cb`）持平或下降。 |
| **E5 真 3D 障礙物** | 單位與地形板「影子」「體積」「可讀性」皆 ≥ 4（障礙物受光投真影） | iPhone 最重回放 FPS ≥ 38、貼圖記帳 ≤ 192 MB、穩態上傳 = 0。 |
| **B2＋B3（後製單趟）** | 戰鬥高峰板與 Cinderwatch 並排：奧義有光暈、地塊不發亮、冷暖層次近定標（全項 ≥ 4） | iPhone 實機量整幀變化 ≤ +1 ms；若超標則手機停用 Bloom 只留 ToneMapping＋調色/微暗角。 |
| **B1 零件光 / E1 液面 / B6 背景** | 奧義／熔岩／水面板對照 Cinderwatch：火光映鄰格、背景不再死黑 | **必上 iPhone 實機量**：單項成本須與 FPS 預算交換（最重回放底線 ≥ 35 FPS、1% low 不惡化、0 重啟）。 |
| **P3（B4/C2/C3/C5/C6/D5–D7/G1–G2）** | B4 驗拉近無階梯且平移影子變動像素 < 2%（已查證 [look.md:54](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/look.md#L54)）；D7 卡通 vs PBR 獨立盲評取高分 | `lint`/`npm test`/`knip`/`build`/雙 `runtime-smoke` 全綠；全部視覺定調後才錄 **G2** 保真基準。 |
