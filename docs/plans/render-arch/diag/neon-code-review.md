# Neon high 程式碼審查：feat/r3d-seams（2026-12-01，只讀，diff 基底 feat/r3d-bridge）

> 路徑前面的 `seams:` 表示在分支 `feat/r3d-seams` 上。
> 主席查證：第 1 條（硬邊半平面的外擴沒有按法向量長度換算）、第 2 條（透明度 0 的液面四邊形仍送出）、第 5 條（預設每幀多次 performance.now）屬實。修正排在 A 包交回之後。

### 審查發現

#### 1. 【會出錯】`seams:engine/render3d/bridge/BridgeCrop.ts:93`
- **問題**：`clipSquare` 直接把世界像素外擴 `margin` 加到 `planes[base + 2]`，假設所有裁切半平面皆為單位法線（`|n| = 1`）。但 [MaskRecorder.ts:521](seams:engine/renderers/lighting/MaskRecorder.ts#L521) 的 `strokePath`（如 `GridOverlays` 的 `isLastStand` 六角描邊）將兩條分角線半平面乘上 `HARD_EDGE = 256`。[bridgeShader.ts:77-79](seams:engine/render3d/bridge/bridgeShader.ts#L77-L79) 用 `d / fwidth(d)` 對係數縮放不變、仍會畫半像素反鋸齒帶，但 `BridgeCrop` 只外擴 `margin / 256`（約 0.01 緩衝像素），會把描邊接角的反鋸齒與 MSAA 取樣切掉。
- **建議改法**：改成 `planes[base + 2] + margin * Math.hypot(nx, ny)`（單位法線維持 `×1`，非單位法線正確外擴）。

#### 2. 【會出錯】`seams:engine/renderers/bridge/HazardEmit.ts:135-149`
- **問題**：`HazardEmitter.liquid` 未檢查 `fade * priority <= 0`。舊路徑 [MaskRecorder.ts:434](seams:engine/renderers/lighting/MaskRecorder.ts#L434) 在 `alpha <= 0` 時略過不記錄；直出路徑在 `hazard.duration <= 0` 或該格 `priority === 0` 時仍會查液面圖集並寫入 `alpha = 0` 的四邊形，導致新舊路徑不等價（`CHECK` 模式 `countMismatch`）並多出無效筆數。
- **建議改法**：在呼叫 `SurfacePainter.liquidPlacement` 前先檢查 `const alpha = fade * priority; if (alpha <= 0) return;`。

#### 3. 【會出錯】[Render3D.ts:367-379](seams:engine/render3d/Render3D.ts)（diff 新檔行號）與 `seams:engine/render3d/bridge/BridgeAreaProbe.ts:130`
- **問題**：`__R3D__.bridgeAreas()` 直接取 `this.bridge.mesh.geometry.getAttribute('position').array`。若尚無四邊形觸發 `BridgeGeometry.grow()`（空畫面或一開始即關橋），`getAttribute('position')` 為 `undefined`，會拋 `TypeError`。此外 `toBuffer` 的 Y 軸誤乘 `k = bufferW / logicalW` 而非 `bufferH / logicalH`；`BridgeAreaProbe` 的 `screen = bufferW * bufferH` 未擋 0。
- **建議改法**：無 `position` 屬性或緩衝尺寸為 0 時安全回空表；`toBuffer` 的 `oy/ay/by` 改乘 `this.bufferH / this.logicalH`。

#### 4. 【隱患・效能】[BridgeGeometry.ts:207](seams:engine/render3d/bridge/BridgeGeometry.ts)（diff）與 [BridgeFrame.ts:200](seams:engine/renderers/bridge/BridgeFrame.ts#L200)
- **問題**：`BridgeGeometry.build` 在逐四邊形熱迴圈呼叫 `frame.clipAt(q.clip)`，每次都配置新 `{ planes, start, count }` 物件。重載戰鬥每幀上千筆帶裁切四邊形（DRAPE／OVERLAY），造成大量短命 GC 壓力，也違背該函式「不配置」的契約。
- **建議改法**：仿 `MaskRecorder` 在 `BridgeFrame` 提供零配置的 `clipPlaneBuffer()`／`clipPlaneStart(i)`／`clipPlaneCount(i)`，供 `BridgeGeometry` 與 `BridgeLayer` 直接讀取。

#### 5. 【隱患・量測污染】[useGameLoop.ts:143-157](seams:hooks/useGameLoop.ts)（diff）、[Render3D.ts:238-256](seams:engine/render3d/Render3D.ts)（diff）、[BridgeCapture.ts:68](seams:engine/renderers/bridge/BridgeCapture.ts)（diff）
- **問題**：預設無 `?bench` 時仍每幀無條件計時：`useGameLoop` 每幀多 3 次 `performance.now()`（第 154 與 157 行更緊鄰連續呼叫兩次）並寫入 `loopTiming`；`Render3D.draw` 每幀多 4 次 `performance.now()` 並寫入 `timingSum`；`BridgeCapture` 在預設 `ON` 模式也先配置僅 `CHECK` 用到的 `hazardScratch = new BridgeFrame()`。
- **建議改法**：仿 `RenderStats.enabled` 幫 `loopTiming` 與 `Render3D` 計時加啟用旗標（預設關，量測或 `resetTiming()` 才開），`useGameLoop` 共用單次 `drawEnd = performance.now()`；`hazardScratch` 改惰性建立。

#### 6. 【隱患・合約】`seams:tests/BridgeCrop.test.ts:24-32`
- **問題**：違反 `AGENTS.md §3`「不得自寫本地 PRNG」，自行實作了 mulberry32 `rng()`。
- **建議改法**：改用 [rng.ts:62](seams:engine/math/rng.ts#L62) 的 `createRandomStream(SEED)`。

#### 7. 【隱患・耦合】[VFXPartStore.ts:240-255](seams:engine/renderers/vfxparts/VFXPartStore.ts)（diff）
- **問題**：`drawPart` 與 `placePart` 重複實作 `alpha <= 0 || scale <= 0`、`blend` 與 `drawAlpha` 計算（違反 `AGENTS.md §1.6`），且舊 2D 路徑每畫一顆零件都算兩次。
- **建議改法**：`drawPart` 先呼叫 `placePart` 取得 `pl.blend`／`pl.alpha`，僅在 `sprite.light && pl.blend === 'lighter'` 且 `partLightCore` 回傳 `core > 0` 時再依 `core` 縮放。

#### 8. 【隱患・型別逃逸與邊界】[benchPlans.ts:25](seams:data/bench/benchPlans.ts)（diff）、[AutoBench.ts:191](seams:engine/bench/AutoBench.ts)（diff）與多處 `as unknown as`
- **問題**：`BenchGroup.pinTier` 型別為 `number`，`AutoBench` 以 `as QualityTier` 強轉傳給不夾限的 [RenderQuality.ts:102](seams:engine/renderers/RenderQuality.ts#L102) `setPinnedTier`（越界會導致 `getRenderDpr()` 變 `NaN`）。另 [SurfacePainter.ts:20](seams:engine/graphics/painters/SurfacePainter.ts)、[VFXPartStore.ts:201](seams:engine/renderers/vfxparts/VFXPartStore.ts)、[HazardPainter.ts:61](seams:engine/renderers/grid/painters/HazardPainter.ts)、[PartLayerPainter.ts:61](seams:engine/renderers/vfxparts/PartLayerPainter.ts) 皆以 `null as unknown as ...` 初始化模組單例且呼叫後未清空參照；`BenchWakeLock.ts:47` 使用 `navigator as unknown as WakeLockHost`。
- **建議改法**：`pinTier` 改用 `QualityTier` 型別（或在 `setPinnedTier` 夾限 `0..3`）；單例欄位改可空型別並在繪製後釋放 `CTX_SINK.ctx`。

#### 9. 【小事】邊界細節
- `BridgeCrop.ts:120`：`if (n === 0)` 改 `if (n < 3)`，避免相切形成斜線段（`n === 2`）卻產出非零面積外框。
- `Render3D.ts:357`：`setBufferScale` 的 `scale > 0` 未擋 `Infinity`，改 `Number.isFinite(scale) && scale > 0`。
- `AutoBench.ts:194,525`：`applyQualityPin` 只查 `URLSearchParams.has`（無效 `?quality=9` 仍誤報由網址釘住）；`showReport` 只取第一組 `pinTier` 且會改全域釘住狀態。
- `BenchWakeLock.ts:58-62`：`release` 事件無條件立即重試 `acquire()`，若系統政策授權後立刻釋放可能循環重試，建議加上重試節流／上限。

---

### 阻礙
無。本次依指示以只讀檔案工具審閱 diff 與基底程式碼，未執行測試或終端命令。
