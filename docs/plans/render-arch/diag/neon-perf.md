# 新渲染器（`?r3d=1`）卡關獨立診斷

## 1. 根因（附程式佐證）

### 繪製呼叫（`u40ult` 2,472～2,568 次／門檻 140）
- **畫家橋幾乎未合批（約 2,300 段／3,180 四邊形）** **[已查證]**（[measure-cpu-breakdown.md](../../../../docs/plans/render-arch/measure-cpu-breakdown.md) §2）：[BridgeGeometry.ts:158](../../../../engine/render3d/bridge/BridgeGeometry.ts#L158) 要求 `image`、`blend`、`clip`、`writesDepth` 四者全同才合段；[BridgeLayer.ts:191-234](../../../../engine/render3d/bridge/BridgeLayer.ts#L191-L234) 每段配一個 `ShaderMaterial` 與 group（一次 draw）。
  - 裁切切碎：[MaskRecorder.ts:456](../../../../engine/renderers/lighting/MaskRecorder.ts#L456)、[525](../../../../engine/renderers/lighting/MaskRecorder.ts#L525) 每次填色與描邊各開新裁切；[BridgeCapture.ts:178](../../../../engine/renderers/bridge/BridgeCapture.ts#L178) 每次 `flush` 清空映射；[BridgeFrame.ts:185-197](../../../../engine/renderers/bridge/BridgeFrame.ts#L185-L197) 不去重；[BridgeDrape.ts:339](../../../../engine/renderers/bridge/BridgeDrape.ts#L339)、[353](../../../../engine/renderers/bridge/BridgeDrape.ts#L353) 逐格開六角裁切。
  - 來源圖切碎：[VFXPartStore.ts:83-103](../../../../engine/renderers/vfxparts/VFXPartStore.ts#L83-L103) 按 13 級尺寸與動畫格（[partConfig.ts:18](../../../../data/vfx/parts/partConfig.ts#L18)、[32](../../../../data/vfx/parts/partConfig.ts#L32)）各自獨立建畫布。
- **非橋底數已超或逼近門檻** **[已查證]**：[UnitLayer.ts:286-308](../../../../engine/render3d/scene/units/UnitLayer.ts#L286-L308) 每隻單位 1 主網格＋1 剪影（[UnitXray.ts:90-99](../../../../engine/render3d/scene/units/UnitXray.ts#L90-L99)）＋每幀投影（[Render3D.ts:209](../../../../engine/render3d/Render3D.ts#L209)），加地塊 3 材質（[TerrainMesh.ts:131-135](../../../../engine/render3d/scene/terrain/TerrainMesh.ts#L131-L135)）與後製（[Backend.ts:82-90](../../../../engine/render3d/backend/Backend.ts#L82-L90)），隱藏橋實測仍 **119～130 次**（估算 145，`measure-cpu-breakdown.md` §3、[bridge-batching.md](../../../../docs/plans/render-arch/bridge-batching.md) §1.4）。

### CPU（`u40ult` 內顯 23、4070 22 FPS／紅線 30）
- **three 提交佔 40%（內顯 28.4 ms／4070 17.9 ms）** **[已查證]**（`measure-cpu-breakdown.md` §2）：每段獨立材質導致 **47% 耗在 uniform 重傳**（[BridgeLayer.ts:94-107](../../../../engine/render3d/bridge/BridgeLayer.ts#L94-L107) 的 `clipPlanes` 與 `revealZones` 陣列）。
- **記錄端佔 22%（內顯 15.9 ms／4070 11.9 ms）** **[已查證]**（`measure-cpu-breakdown.md` §2）：`MaskRecorder` 攔截佔 **54.7%**（[MaskRecorder.ts:310-327](../../../../engine/renderers/lighting/MaskRecorder.ts#L310-L327) 每 op 重設原生屬性、[431-439](../../../../engine/renderers/lighting/MaskRecorder.ts#L431-L439) 每次繪製讀原生狀態並配置物件、[264](../../../../engine/renderers/lighting/MaskRecorder.ts#L264) 剩餘參數陣列），舊 painter 本身佔 **38.3%**；`u40ult` 紀錄裡 `HAZARD`（36.6%）與 `DRAPE`（34.9%）合佔 **71.5%**（`measure-cpu-breakdown.md` §4）。
- **附帶 GPU 退化：模板緩衝** **[已查證]**：[Backend.ts:75](../../../../engine/render3d/backend/Backend.ts#L75) 開 `stencilBuffer: true` 配 4× MSAA（[UnitMaterial.ts:74-77](../../../../engine/render3d/scene/units/UnitMaterial.ts#L74-L77)、[BridgeLayer.ts:217](../../../../engine/render3d/bridge/BridgeLayer.ts#L217)），使 `u20` 內顯由 95.6 掉到 67.9 FPS，單關模板即回升至 85.6（[measure-fixed-replays.md](../../../../docs/plans/render-arch/measure-fixed-replays.md) §4.2）。

### 記憶體（`u40ult` 峰值 240～256 MB／上限 192 MB，常駐上限 128 MiB）
- **橋零件貼圖 123.9 MB（全橋 ~150 MB）** **[已查證]**（`measure-fixed-replays.md` §3.2）：[BridgeTextures.ts:60](../../../../engine/render3d/bridge/BridgeTextures.ts#L60)、[114-123](../../../../engine/render3d/bridge/BridgeTextures.ts#L114-L123) 以畫布物件為鍵且閒置 **600 幀**（[constants/render3d.ts:387](../../../../constants/render3d.ts#L387)）才釋放；但 [VFXPartStore.ts:116-125](../../../../engine/renderers/vfxparts/VFXPartStore.ts#L116-L125) 達 320 條／96 MiB 即 LRU 淘汰並重烘新畫布，致同一零件雙份殘留（696 張 > 533 來源，`measure-fixed-replays.md` §3.3）。
- **非橋常駐已佔 104.5 MB** **[已查證]**（`measure-fixed-replays.md` §3.2）：單位圖集 53.3＋renderbuffer 30.5＋場景貼圖 16.7＋陰影 4.0。降階時 `worldScale` 跳回 1 甚至衝至 282.6 MB（[Render3D.ts:230-239](../../../../engine/render3d/Render3D.ts#L230-L239)）。

---

## 2. 開案書的問題與 ADR 0040 過關判定

### 根本錯誤
1. **把過渡用的「畫家橋」當全量主力，與 ADR 0037 矛盾** **[已查證]**：[render-arch.md](../../../../docs/plans/render-arch.md) §4.6 原訂建置期灰階圖集（1～2 張 2048²）＋3 批 instanced；§5.1 與 [0038](../../../../docs/adr/0038-painter-bridge-and-layer-split.md) 改走全量畫家橋，卻把原本只畫低頻遮罩的 `MaskRecorder` 拿去吃 40 人奧義每幀 2,200 筆。更糟的是，[BridgeTextures.ts:104](../../../../engine/render3d/bridge/BridgeTextures.ts#L104) 把戰鬥中 miss 上傳包進 `beginLoad/endLoad`，繞過了 0037「0 畫布上傳」防線（實際每秒 8～20 次畫布讀回，`measure-fixed-replays.md` §3.3）。
2. **過關表門檻彼此衝突且欠缺實機基準** **[已查證]**：`render-arch.md` §5（296 行）自承門檻無實機依據。非橋底數 104.5 MB 使「常駐 ≤ 128 MiB」數學上放不下任何圖集；單隻 `SkinnedMesh`＋陰影＋剪影即 119～145 draw call，與「40 隻 ≤ 140」直接衝突（連 M0 開描邊都已 152，[m0/STATUS.md](../../../../docs/plans/render-arch/m0/STATUS.md) §6）；替身警戒線 45 FPS 僅由無橋無特效的 M0 校準（[MEASUREMENT.md](../../../../docs/plans/render-arch/MEASUREMENT.md) §3.2），且跨日漂移 30%（`measure-cpu-breakdown.md` §0）。

### 執行問題
- **順序倒置** **[已查證]**：第 4 步（[WORKLOG.md](../../../../docs/archive/WORKLOG.md) §2 EQ）已見 10 人局 670 draw call 與 15.6/s 上傳，卻先做第 6 步四輪外觀盲評並引入模板緩衝，造成返工。
- **閘門失準與實作漂移** **[已查證]**：前 6 步只跑 10 人隨機 `ios:sim` 且未釘 `quality=0`；`BridgeTextures` 違背 [0039](../../../../docs/adr/0039-painter-bridge-records-planes-and-sources.md)「跟 store 擠出」；自寫著色器散落三處違背 [0037](../../../../docs/adr/0037-realtime-3d-world-renderer.md)（[HANDOFF.md](../../../../docs/HANDOFF.md) §2）。

### ADR 0040 三包（A、B1、B2）做完能不能過關？
- **不能過關** **[已查證]**：
  1. **Draw call 必紅**：不含橋已 119～145 次，A 做完橋估 40～150 段，全幀 185～295 次 > 140（`bridge-batching.md` §2.4）。
  2. **FPS 難過 45 警戒線**：隱藏橋上限僅 **32.0 FPS**，整個橋歸零才 **49.4 FPS**（`measure-cpu-breakdown.md` §3）。且 [HazardPainter.ts:61-67](../../../../engine/renderers/grid/painters/HazardPainter.ts#L61-L67) 液面每格因 `variant`/`phase`/`groundPriority` 不同，B1 只能省 `drawLayers`（`:72`）；舊 painter 仍佔 38% 記錄耗時，A+B1+B2 實得上限約 **35～42 FPS** **[推測]**。
  3. **記憶體高機率紅**：常駐 128 MiB 必紅；對 192 MB 峰值開 5 層圖集扣靜態後僅剩 ~44 MB 給零件（`bridge-batching.md` §2.2），遠低於現行 123.9 MB（即使去重亦高風險溢出）**[推測]**。

---

## 3. 替代路線比較

| 維度 | 路線一：照 [0040](../../../../docs/adr/0040-painter-bridge-batching-atlas-and-recording.md) 續做（＋單位合批） | 路線二（推薦）：建置期圖集＋高頻直出＋低頻留橋 | 路線三：全原生重寫（廢橋） |
| :-- | :-- | :-- | :-- |
| **做法** | A1/A2 動態圖集 → B1 危害複製 → B2 輕量記錄器 → 單位合批 | A1 合批＋**回歸 0037 建置期灰階圖集**；佔 83% 紀錄的 `HAZARD`/`DRAPE`/`VFX` 繞過 `MaskRecorder` 直寫 `BridgeFrame`；低頻留橋；單位合批 | 廢除橋，20+ painter 與障礙物全改 3D／GL |
| **預期效果** | Draw call ~140 邊緣；`u40ult` 35～42 FPS **[推測]**；記憶體 192 MB 風險高、128 MiB 必紅 **[已查證]**；仍有 miss 讀回 | Draw call 60～100；`u40ult` 逼近無橋上限 **42～48 FPS** **[推測]**；零件圖壓到 ≤34 MB（峰值 ~140 MB）、0 戰鬥畫布上傳 **[推測]** | 最佳（<80 draw call、~49 FPS、<128 MiB）**[推測]** |
| **工作量** | 中～高（6～7 包，含複雜動態圖集管理） | 中（5 包，省掉過渡期動態圖集與 `PartSourceKey` 同步） | 極高（數週以上） |
| **風險** | 高：做完若 44 MB 溢出或 iPhone 讀回卡頓，仍要重做建置期圖集 | 中：灰階上色與原色有微小色差，需抽樣對照板驗收（0037 原已規劃） | 極高：長週期無交付、破壞 150 招既有外觀 |
| **推翻 ADR** | 無（需另改過關表 128 MiB） | 部分取代 **0038**（第 2 類改分流）、取代 **0039/0040** 執行期快取與 B1/B2；**落實 0037** | 全面推翻 **0038、0039、0040** |

---

## 4. 量測流程診斷與瘦身

### 為何燒掉大量額度
1. **一次性探針與重複量測爆量** **[已查證]**：兩份報告累計跑 **245 次瀏覽器量測**（148＋97）加 7 次二分 build，外加多支手寫免洗腳本與 `perf:heavy` 2 分鐘冷卻間隔（`measure-fixed-replays.md` §1、`measure-cpu-breakdown.md` §1）。
2. **確定性指標與高雜訊 FPS 綁死** **[已查證]**：[r3d-bench-gate.mjs:78-80](../../../../tools/ui-e2e/r3d-bench-gate.mjs#L78-L80)、[414-418](../../../../tools/ui-e2e/r3d-bench-gate.mjs#L414-L418) 每趟跑 3 組×舊新 2 趟×53 秒（~6 分鐘），但 `u20`/`u40` 比值雜訊達 0.66～1.31（`HANDOFF.md:62`），且絕對 FPS 跨日漂移 30%。

### 更省的流程
1. **拆出 25 秒 L0 確定性快篩**（`--fast`）：只跑 `u40ult` 新渲染器 1 輪（22 秒、免跑舊管線、不開 CPU 降速），只驗 4 個無雜訊數：`calls`、`gpuMB`、`steadyCanvasUploads`、`bridgeFirstUploads`。實作代理每包自跑。
2. **L1 FPS 比對只跑 `u40ult` 且限大包收尾跑 1 次**，直接固定 1 輪 22 秒；把輕量段計時做成網址旗標（不再手寫 `tp-patch`）。
3. **主代理只讀 5 數字摘要表**：`[calls | gpuMB | firstUploads | u40ult new/old FPS | maxPxDiff]`，跑腳本與彙整全委派低階代理。
4. **包 2 做完即補跑 1 次 iPhone 實機校準**（2 分鐘），重校替身 30／45 門檻，避免對失真替身過度最佳化 **[推測]**。

---

## 5. 推薦下一步（5 個包）

| 包 | 目標 | 檔案範圍 | 可跑的紅色驗收 | 建議執行者 |
| :-- | :-- | :-- | :-- | :-- |
| **1. 去模板剪影＋L0 快篩** | 移除 `stencilBuffer: true` 救回 `u20` 30% FPS；`bench-gate` 加 `--fast` | `Backend.ts`、`UnitXray.ts`、`UnitLayer.ts`、`UnitMaterial.ts`、`BridgeLayer.ts`、`bridgeShader.ts`、`r3d-bench-gate.mjs`（先審 `_wt_r3d_nostencil` 現有 diff） | `npm run r3d:xray-check`（含單位互擋兩種擺法）；`r3d:bench-gate --only=u20` 驗模板關且 FPS 回升 ≥15% | 主代理審 diff 訂規格；**中階**實作 |
| **2. GL 側合批（A1）** | 裁切改每筆浮點資料貼圖、`OVER/ADD` 共用混合、預接 `bridgeSampling.ts`，砍 uniform 重傳 | `engine/render3d/bridge/*`（增 `BridgeClipData.ts`、`bridgeSampling.ts`）、`tests/Render3DBridge.test.ts` | 改寫 `Render3DBridge.test` 驗同段合併；同 tick 凍結逐像素差 ≤1/255；`r3d:capture-check`、`drape-check`、`runtime-smoke --query=r3d=1` 全綠 | 主代理寫契約與紅測；**中階**實作 |
| **3. 建置期零件圖集（新 ADR 0041）** | `PartBakers` 離線烘 1～2 張 2048² 圖集＋著色器上色，取代橋執行期零件快取 | `tools/vfx-atlas/`（新）、`BridgeTextures.ts`、`bridgeSampling.ts`、`constants/render3d.ts`、`docs/adr/0041-*.md` | `r3d:bench-gate:worst --fast`：`gpuMB ≤ 192`（目標 ≤150）、`firstUploads = 0`、橋段數 ≤100；20 招 `vfx-strip` 比圖 | 主代理寫 ADR 與契約；**中階**實作；**低階**產比圖板 |
| **4. 高頻三巨頭直出** | `HAZARD`（液面直出＋層複用）、`DRAPE`、`VFX`（`PartPainter`）直寫 `BridgeFrame`，繞過 `MaskRecorder` | `BridgeCapture.ts`、`BridgeDrape.ts`、`HazardPainter.ts`、`PartPainter.ts` | `r3d:capture-check`、`drape-check` 0 缺 0 多；`perf:guard` 預設 12 項保真 0 變動；`u40ult` `capture` 耗時降 ≥50%、FPS ≥35 | 主代理定介面與紅測；**中階**實作 |
| **5. 單位側合批＋實機校準** | 降非橋 119～145 draw call 至 ≤80（參考 `unit-batching.md`）；釐清 0037 著色器目錄；iPhone 實測校準 | `engine/render3d/scene/units/*`、`Backend.ts`、`docs/plans/render-arch/MEASUREMENT.md` | `r3d:bench-gate` 三份全綠（20 人 ≤90、40 人 ≤140、≤192 MB、0 上傳）；`runtime-smoke` 腳底差 <0.5 px | 主代理定案與紅測；**中階**實作；**低階**跑閘門 |

---

## 6. 阻礙

- **看不到未合併分支與外部工作樹**：`unit-batching.md` 位於分支 `claude/bridge-batching-design-da0b13`（`1c99e6f5`），`_wt_r3d_nostencil` 12 檔未提交改動與 `_wt_r3d_meas` 原始 JSON／`agg.out.md` 在其他資料夾，受只讀且禁用終端機限制無法查閱。
- **缺少關鍵量測數字**：無任何 iPhone 14 Pro 在新渲染器（含橋）下的實機數字；無各斷批原因（裁切／圖／`screen`）個別段數；無整場去重後的零件總位元組與 `VFXPartStore` 擠出次數；`measure-cpu-breakdown.md` 缺 `u20` 的對照 (i)/(ii) 與 `OLD0` 的 `u20`/`u40`。
