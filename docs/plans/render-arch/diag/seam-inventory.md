# 包 0：畫家橋 13 段的資料縫盤點（2026-12-01，explorer／Haiku，只讀）

> 占比的分母是 R1 最重那一幀的「橋四邊形」筆數（u20 frame 320 共 1,373 筆，u40ult frame 117 共 4,589 筆），不是耗時。開案書寫的 DRAPE 37%、HAZARD 34% 是 u40ult 所有凍結幀的合計，兩組數字不能直接比。

| 段 | 資料住哪、誰擁有 | 第二個渲染器缺什麼 | 已知成本 | 裁切／遮擋 | 占比 u20／u40ult |
|---|---|---|---|---|---|
| TILE_OVERLAY | TERRAIN op 旗標（`oStatus`、`oDanger`、`oLightCol`），painter 現算（`BridgeCapture.ts:81-86`） | 旗標與程式算的配色 | 未知 | 貼地，靠深度 | 7.4%／2.0% |
| OVERLAY | RenderOp，`RenderDispatcher` 依 op、時間 t（`BridgeCapture.ts:87-91`） | 同上，另加時間與單位 | 未知 | 貼地 | 3.2%／1.4% |
| HAZARD | `op.oHazard`（`RenderList.ts:45`），液面依 t 動畫（`BridgeCapture.ts:94-96`） | 液面形狀與動畫由 painter 程序式產生；R2 已抽出共用的 `HazardPainter.layout` | 單段未量；u40ult 每場 1,176,581 筆、和上一幀完全相同的 11.0%（`measure-cpu-breakdown.md:92`） | 貼地 | 0／33.2% |
| OBSTACLE | op 位置；障礙物精靈與加法疊層由 painter 畫（`BridgeCapture.ts:98-100`） | 精靈來源與疊層的對應 | 未知 | 直立，靠深度 | 1.9%／0.5% |
| PEDESTAL | `drawBridgePart('PEDESTAL')`，讀 agent 與 `uSelected`（`BridgeCapture.ts:110-111`） | 棋座形狀、陣營色規則 | 未知 | 貼地（`BridgeFrame.ts:85`），不裁 | 0.9%／0.6% |
| CORE_BEHIND | `drawBridgePart`，核心寶石（`BridgeCapture.ts:113-114`） | 寶石的程序式繪製 | 未知 | 直立（`BridgeFrame.ts:86`），和 CORE_FRONT 分前後 | 1.9%／1.2% |
| UNIT_ATTACH | `drawBridgePart`，狀態美術、冰塊、變羊（`BridgeCapture.ts:116-117`） | 狀態零件鍵 | 未知 | 直立，被單位本體遮 | 0.7%／0.3% |
| CORE_FRONT | 同上（`BridgeCapture.ts:119-120`） | 同 CORE_BEHIND | 未知 | 直立，靠深度 | 未列／未列 |
| AURA | `drawAura`，讀 agent 與 t（`BridgeCapture.ts:124-126`）；詠唱環不在這段 | 光環的程序式繪製 | 未知 | 直立，floor 用 `frame.drawY` | 1.5%／1.1% |
| VFX | `op.particle`（`engine/presentation/vfx/state.ts:5`）、`part?: PartSprite`（`state.ts:55`，型別在 `renderers/vfxparts/VFXPartStore.ts:25`）；表現層寫入 | 粒子帶的是烘好的 Canvas 圖，沒有零件鍵；另缺 `partAnim`（`state.ts:56`） | 未知；u40ult 每場 368,707 筆、同圖 85.4% | 直立，靠深度；加法混合 | 19.2%／10.1% |
| PROJECTILE | `op.pVisX`、`pVisY`（`RenderList.ts:66`，`BridgeCapture.ts:133-135`） | 拖尾的程序式繪製 | 未知 | 直立 | 1.0%／0.3% |
| STATUS | `status.drawUnit(…, frame)`（`BridgeCapture.ts:145-149`，`StatusOrchestrator.ts:52`） | 狀態零件的程序式繪製、`tileValid` | 未知；u40ult 每場 152,804 筆、同圖 89.2% | 直立，隨 `frame.floorY` | 7.1%／3.7% |
| DRAPE | `GroundDrapeLayer` 成員，每幀畫一次後逐格複製（`BridgeDrape.ts:1-34`，`emitQuad` 在 `:415-430`） | 成員的 Canvas 紀錄；懸空成員的 planeZ | 1.85 ms（u40ult 內顯，佔 3%，`measure-cpu-breakdown.md:44`，含 painter 與寫紀錄） | 逐格六角裁切、六個半平面（`BridgeDrape.ts:40,102`）；成員自帶裁切（`:126-128,234-247`）；懸空不裁、靠深度；`screen` 混合（`:427`） | 55.1%／45.6% |

**觀察**
1. u40ult 的主力是 DRAPE 加 HAZARD，合計 78.8% 筆數；只有 DRAPE 有實測耗時（1.85 ms），HAZARD 沒有單獨量過。
2. HAZARD 和 DRAPE 幾乎每幀都變（和上一幀完全相同只有 11.0%、0.2%），「不變就不重錄」省不了這兩段。
3. DRAPE 幾乎全是 `screen`，HAZARD 是一般混合加加法，3D 合批要先處理混合狀態。
4. 只有 DRAPE 做逐格六角裁切，其他段靠深度，被單位或地塊擋住的正確性在 3D 端要靠深度寫入（3D 側沒查）。
5. 除了 DRAPE，多數段的「要畫什麼」是 painter 程序式算出來的；VFX、STATUS 另外還缺零件鍵。

**沒查的**：`GroundDrape.ts` 的成員定義；`GridOverlays`、`RenderDispatcher`、`units.drawBridgePart` 等 painter 內部；3D 側的深度寫入與 `bridgeShader.ts`；DRAPE 以外各段的耗時。
