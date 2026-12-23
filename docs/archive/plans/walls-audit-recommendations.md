# 全管線「牆」解構與修復建議書（供主代理審閱排程）

> **產出日期**：2026-11-30  
> **稽核基準**：分支 `feat/r3d-foundation`（已提交 `e3ca6ba6`＋盤點當時未提交的 Step 1 工作樹，含 `engine/render3d/*`、`tests/Render3DContract.test.ts`、`RenderSpec.ts §15` 等）。  
> **給主席的備註**：本檔為外部唯讀稽核產出的修改建議書，**不屬於 `feat/r3d-foundation` Step 1 的提交內容**（請勿順手 `git add` 進 Step 1 commit）。全文已對照 `docs/plans/render-arch.md` §5.1（八步順序）、`docs/plans/render-arch/ARCHITECTURE.md`、`MEASUREMENT.md`、`m0/STATUS.md` 與 ADR 0035–0038 編排，避免重複做已修項目，也避免花時間修第 8 步就要整批刪除的舊 2D 渲染器。

---

## 0. 已確認與現行 3D 計畫對齊的現況（不用重複處理）

稽核期間注意到 `feat/r3d-foundation` 第 1 步已同步收掉幾個剛浮現的護欄碰撞，這幾項**無需再動**：
- `components/GameCanvas.tsx` 已從 `-z-10` 改為 CSS Grid 疊層（`col-start-1 row-start-1`＋主畫布 `relative`），不觸發 `UIBoundary.test.ts` 的 `zIndexClasses`。
- `engine/renderers/RenderSpec.ts` 已新增 `## 15. 新渲染器的座標`，且 `WorldSpace.ts`、`constants/render3d.ts`、`CameraSystem.ts`、`Render3D.ts` 皆已對齊 `RenderSpec §15`。
- `tests/LayerBoundary.test.ts` 已把 `engine/render3d/` 加入 `PRES_PREFIXES`。
- `tests/Render3DContract.test.ts` 已落地（守住 `three` 匯入邊界、`WorldSpace` 唯一換算、`engine/render3d/` 禁 2D 畫布貼圖、`Render3DGate` 延後載入）。

---

## 1. Track A：配合視覺管線 3D 重構（開案書 §5.1 第 1～8 步）的必處理建議

### A1. 第 1 步收尾小修（現在順手補）
1. **`engine/render3d/backend/UploadCounter.ts`（L51–62）缺冪等／防重複包裝保護**
   - **問題**：若因 StrictMode 重掛、HMR 或測試建立兩次 `Render3D`，`installUploadCounter()` 會二次包裝 `WebGL2RenderingContext.prototype.texImage2D`，導致穩態上傳計數加倍。
   - **建議**：記錄單例已安裝旗標（或提供 `uninstall`／重用同一個全局計數器實例），確保 prototype 只包裝一次。

### A2. 第 2 步（地形）開工前必解的 3 個舊護欄碰撞
1. **`tests/CoordinateProtocol.test.ts`（L43–46, L112–115）會在第 2 步立刻紅燈**
   - **問題**：`FLOAT_CALLERS` 硬斷言呼叫 `VisualMath.floatBobAt` / `isFloatingBiome` 的檔案只能是 `['engine/renderers/RenderPipeline.ts', 'engine/renderers/grid/GridRenderStrategy.ts']`。第 2 步 3D 地形一旦實作漂浮地形（`render-arch.md` §5.1 第 2 步）就會直接撞爆測試；同時 `VISUAL_SCOPE` 未含 `engine/render3d/`，無法同步把守 3D 端不繞過 `UnitFrame`。
   - **建議**：在 `FLOAT_CALLERS` 允許 `engine/render3d/scene/terrain/`（或改為允許清單涵蓋 3D 地形單一入口），並視需要把 `engine/render3d/` 納入 `VISUAL_SCOPE`。
2. **`tools/hooks/agent-guardrails.mjs`（L117–135, L277, L300–308）對 `engine/render3d/` 有盲區又有誤擋**
   - **問題**：
     - `RENDER_PATH`（L117）只有 `engine/(renderers|graphics|presentation)/`，**漏了 `engine/render3d/`**，改 3D 渲染器不會觸發驗證提醒；
     - `RENDER_REMINDER`（L123–125）仍只叫代理跑舊 2D `npm run perf:guard`，未提 `runtime-smoke.mjs --query=r3d=1` 與 `npm run ios:sim`；
     - `requireRenderSpec`（L130–135）會攔截提到 `VisualMath`/`錨點` 的純 3D 任務，硬要求引用舊 `RenderSpec` 排序規則；
     - L277 錯誤訊息仍寫「使用者是 Pro 方案」（已升 Max 5x）；L300–308 仍一律假設 `_wt_*` 用 junction（`agent-prompt/SKILL.md` 已改獨立 clone＋`robocopy`）。
   - **建議**：`RENDER_PATH` 納入 `engine/render3d/` 並區分 2D／3D 提醒文案；`requireRenderSpec` 對 `engine/render3d/` 任務改認 `WorldSpace`／`RenderSpec §15`；順手更新 Max 5x 文案、改以 `fs.lstatSync` 判真實 junction 才擋 `npm install`，並在 `tests/HarnessContract.test.ts` 補上 `start_session` 測試（目前 0 測試）。
3. **`tests/MagicNumberBudget.test.ts`（L67, L82）與 `NoLocalHash.test.ts`（L12）只掃 `git ls-files`**
   - **問題**：像 Step 1 新建的未追蹤檔在 `git add` 前完全不會被掃描，直到提交前才突然炸出大量未列預算常數（而 `Render3DContract.test.ts:25` 已正確使用 `--cached --others --exclude-standard`）。
   - **建議**：統一改用 `--cached --others --exclude-standard` 避免延遲踩雷；同時建議把 `constants/render3d.ts` 的常數管理與下方 C1（退役 `constants-snapshot.json`）一起解套。

### A3. 第 4 步（畫家橋 / ADR 0038）開工前的重大架構警報 ⚠️

> **請主席在進入第 4 步前務必實查這 4 點**：這四點都直接從現行程式碼驗證，若照現行 `docs/plans/render-arch/ARCHITECTURE.md` §5 硬做，會在第 4 步與實機量測點 A 付出很高的返工成本。

1. **與剛寫好的 `tests/Render3DContract.test.ts`（L23, L53–56）正面衝突**
   - `Render3DContract.test.ts` 已明文禁止 `engine/render3d/` 出現 `CanvasTexture`、`createImageBitmap`、`OffscreenCanvas`、`getContext('2d')`；`ios:sim` 與 `UploadCounter` 也嚴守穩態 0 次畫布上傳。
   - 但 `ARCHITECTURE.md` §5.1／§5.6 規劃把 `MaskRecorder`（1×1 2D canvas 猴子補丁）搬進 `engine/render3d/bridge/`，並在過渡期繼續用 `PartBakers` 執行期 2D 畫布烘焙再上傳成貼圖。兩邊契約互斥——而且一旦戰鬥中首次放出某技能觸發 `VFXPartStore` 烘焙，就會在穩態上傳 2D 畫布並直接判紅。
2. **`ARCHITECTURE.md` §5.3「用 `scaleY = ISO_SCALE_Y` 判貼地 vs 直立」在程式碼裡不成立**
   - `MaskRecorder` 在 `drawImage` 當下只能看到合併後的 2D 仿射矩陣 `(a..f)`；`engine/renderers/vfxparts/VFXPartStore.ts:194–195` 先 `ctx.scale(1, sy)` 再 `ctx.rotate(rot)`，已把 `sy` 混進整個 2×2 旋轉縮放矩陣，無法無歧義還原。
   - 更關鍵的是：**`engine/renderers/units/painters/UnitAuraPainter.ts:150` 畫「直立的奧義能量柱」時就傳了 `scaleY: sy`（`sy !== 1`）**——連現有的 `VFXPartStore.ts:168` 都已經把直立能量柱誤判成貼地光！`ProjectilePartPainter.ts:98` 的速度拉伸也是非等比 `scale`。
3. **`ARCHITECTURE.md` §5.4 與 ADR 0038（L32）的混合模式盤點與實碼不符**
   - 文件寫資料裡有 3 處 `overlay`／`soft-light`，但實測 `git grep` 執行期特效其實是 **0 處**（僅出現在 3D 不用的烘焙地形 `constants/terrain.ts:435–436` 與 2D 背景 `background.ts:419,473`）。
   - 真正大量存在於執行期的是 **`screen`**（法陣 `CAST_RING.BLEND`、鋪設 `GROUND_DRAPE`、護盾 `SHIELD_VISUAL.BLEND`、格線 `GridOverlays.ts:101,122`、`ZoneRenderer.ts:52`、`terrainAmbience.ts` 共 10+ 處）。若照 §5.4 用純加法（`ONE, ONE`）近似 `screen`，亮地表（冰原、沙漠）會直接過曝發白（這正是 `constants/vfx.ts:78` 當年刻意不用加法的理由）。
4. **不要把 `MaskRecorder`（513 行 2D 猴子補丁）與 `GroundDrape` 搬進 3D 成為永久「新牆」**
   - **建議改法（替代方案）**：
     1. **結構化 Quad 提交取代 Context 劫持**：本專案的特效、投射物、危害、光環、格線早就是資料驅動的，幾乎全部收斂在 `VFXPartStore.drawPart`、`ProjectilePartPainter`、`HazardPainter`、`GridOverlays` 幾個窄口。與其在 1×1 Canvas 上攔截 `drawImage` 再猜矩陣，不如讓這些出口在 3D 模式下直接往 `QuadSink` 推送結構化紀錄：`{ partKey, orientation: 'BILLBOARD' | 'GROUND_FLAT', worldX, worldY, height, scaleX, scaleY, rot, alpha, blend }`——徹底消除 `scaleY` 誤判、半平面裁切模擬與 `Render3DContract` 衝突。
     2. **混合模式**：對 `screen` 改用預乘／類 screen 混合（如 `THREE.CustomBlending`: `OneFactor` + `OneMinusSrcColorFactor`），不要硬壓成純加法。
     3. **來源圖**：提前把 `PartBakers` 改成建置時靜態灰階圖集（`render-arch.md` §4.6 原方案，色階進著色器）或於載入期離線／進場前一次性烘焙完畢並鎖定「戰鬥中 miss 報錯不靜默上傳」，徹底杜絕穩態 2D 上傳。
     4. **避免長期拖著 2D `RenderList`**：目前 `Render3D.ts:116` 借 `pipeline.prepareWorld` 拿 `UnitFrame` 過渡合理，但建議第 3～4 步把 `UnitFrameStore.build`（只需插值與錨點，不需要 2D 排序遲滯）從 2D `RenderList`／`GroundDrape` 解耦出來。

### A4. 第 5～8 步配套提醒
- **體積預算（`tools/check-bundle-budget.mjs`）**：目前主入口僅剩約 1–2 kB 餘裕，照 `render-arch.md` §4.10 拆成「主入口（輕量）」與「延後載入 3D chunk」兩組上限。
- **第 8 步刪舊渲染器時容易漏掉的連動項**：
  - `tests/contracts/R.contract.test.ts:82–89` 直接讀檔 grep `engine/renderers/RenderPipeline.ts`，刪舊管線時需同步調整契約驗證目標（動到受保護契約需先問使用者並更新 `MANIFEST.json`）。
  - `tools/agent/gemini-allow.json` 補上 `npm run ios:sim` 與 `npm run audit:ui -- all`。
  - `components/GameCanvas.tsx` 與 `engine/renderer.ts` 需補 `GameRenderer.destroy()` / `unbind()`（目前元件卸載與 `GameEngine.destroy()` 皆未解除 bus 監聽，未來接上 `Render3D` 會同步外洩 WebGL context 與 `window.__R3D__`）。

---

## 2. Track B：明確「不要花時間修」的舊 2D 牆（第 8 步隨舊渲染器一併刪除）

以下雖然在稽核中列為問題牆或債，但全部屬於即將在第 8 步整套拆除的舊 2D 世界與打光通道，**建議凍結不動、省下精力衝 3D**：
- `engine/renderers/lighting/*` 全家桶（`LightingPass` 973 行、`MaskRecorder` 513 行、`MaskStream` 390 行、`GeoMaskGpu` 318 行、`AlphaTextureCache`、`PartLightSink`）與 `SpriteCapture.ts`、`GroundDrape.ts`、`DrapeHexMask.ts`。
- 單位 2D 精靈的 `UNIT_SCALE = 0.65`＋`footOffsetLocal` 補償鏈、`UnitOutlinePass`（16 角度疊畫）、`SilhouetteMask`、`PoisonMaterialStore`（8 MiB CPU 染色）、`SpriteAtlasStore` CPU `getImageData` 染色。
- 舊 2D 快取的 `releaseCanvas` 缺口（`VFXPartStore` LRU、`MaterialPainter`、`SoftTile`、`BarPainter`、`TerrainLoopAtlas`）。
- `PostProcessor.ts` 舊 2D 全畫布拷貝與 `RenderQuality.ts` 內因打光開啟而失效的 `isToneGradeEnabled` 分層。
- `RenderList.ts` 45 欄巨型 `RenderOp` 池與其舊註解、`VFXRenderer` 舊 2D 視錐裁切與 `AgentVFXSystem.ts:66` 舊裁切、`TacticalRenderer.ts:269` 除錯文字 DPR 問題。
- 舊 2D 專屬文件：`docs/archive/BAKED_RENDERING_DESIGN.md`（已全面過時，可加頂部凍結橫幅，第 8 步直接刪）。

---

## 3. Track C：可獨立開「非渲染線」處理的韁繩拆牆與實質 Bug

> 依 `CLAUDE.md` 規則，**不碰渲染／座標的工作可與 3D 渲染線並行**。以下皆在模擬層、UI、音訊與測試／Harness 層，修完立刻降低後續所有輪次的摩擦與隱藏風險。

### C1. 拆掉高摩擦「韁繩假牆」（最高投資報酬率）

| # | 問題與證據 | 建議修改 | 驗收 |
| :-- | :--- | :--- | :--- |
| 1 | **`tests/ConstantsBarrel.test.ts` + 63.6 KB `constants-snapshot.json` 逼破 SSOT**：122 次 commit 摩擦，已逼出 `components/ui/play/playPrefs.ts:3` 明文寫因快照鎖定而把常數放元件裡、也逼出 `PlayHUD.tsx:33,43`、`SkillDbTab.tsx:43`、`AudioSettingsWindow.tsx:23` 外洩常數、`constants/render3d.ts:5` 繞過 barrel，還替 `knip` 藏住了死常數（`DIRECTOR_HUD_PARAM`、重複鍵 `BOTTOM_SHEET_MAX_HEIGHT_VH`/`MOBILE_BREAKPOINT`）。 | **刪除 `tests/constants-snapshot.json`**；`ConstantsBarrel.test.ts` 瘦身成只驗證「`constants.ts` 只有 re-export、各領域檔無重名匯出、必要領域鍵型別健全」。隨後將外洩常數收歸 `constants/*.ts`，並把誤進主 barrel 的 `constants/lighting.ts`（`constants.ts:16`）真正抽離主進入點（立刻騰出數 kB 入口預算！）。 | `npm test`、`npm run knip`、`npm run build`（入口縮小） |
| 2 | **常駐上下文膨脹近 3 倍（63.2 KB vs ADR 0005 的 21.3 KB）**：`docs/HANDOFF.md` 單檔 41.5 KB，塞滿已凍結的 2D 打光細項（§2 O）與 20 條未收斂的舊實機確認項（§3），以及過時節號（L8 寫 `EK`，實已合完 `EK`）與已合併分支（L38 `feat/gpu-vfx-mask`、`feat/mask-stream-s3`）。 | 瘦身 `docs/HANDOFF.md` 至 ≤15 KB（凍結的 2D 打光改一行連結指向 `render-arch.md` §1、已過時／已合併項目清理）；在 `tests/HarnessContract.test.ts` 加入常駐檔案總大小警戒線，並加入 `.codex/config.toml` 模型對齊檢查（目前 `L2` 仍停在 `gpt-6.1-sol`/`medium`，與 `CLAUDE.md` 的 `gpt-6.2-sol`/`xhigh` 衝突）。 | `tests/HarnessContract.test.ts` |
| 3 | **清理殭屍預算檔與鬆掉的棘輪**：`tests/magic-number-budget.json` 有 **70/74 筆 `0`** 外加已刪檔 `CameraTargetGroup.ts`；`tests/color-literal-budget.json` 有 **16/21 筆 `0`**；`tests/ui-boundary.baseline.json` `setIntervalCount: 2`（實際 1，可被偷塞新 timer）且 `tailwindPaletteClasses: 22` 全藏在 90% 已死碼的 `InspectorConstants.ts`；`tools/ui-e2e/ui-lines.json:22` 列已刪的 `SkillNumberInput.tsx` 並漏 8 個 `.tsx`。 | 清除所有 `0` 殘骸與死檔鍵，並讓測試對「已不存在的鍵」與「實際值低於基準（未收緊）」報錯；`MagicNumberBudget` 放寬純語法常數（如 `parseInt` 進位 `16`），把 `TRIVIAL` 漏掉的玩法常數（`DamageCalculator.ts:86,102,148` 等）收進 `constants/combat.ts`。 | `npm test` |
| 4 | **`MotionCommands.ts:69–71` 騙正規式的假 `+=` 與 `AgentOwnership.ts` 僅 31% 覆蓋**：為躲 `AgentOwnership.test.ts` 正規式寫成 `agent.physics.vz += targetVz - agent.physics.vz`；`StatusPresentationSystem.ts:33–59` 透過區域別名寫 `agent.view` 卻不在 `owners` 表裡；`Agent.ts` 77 欄中 53 欄未納管（含 `deathTimer`、`px`/`py`、`forceAiUpdate`、`castingSkillIdx`、`mp`、`curCDs`）。 | ① 在 `PhysicsEngine.ts` 補 `setMinVerticalVelocity(agent, vz)`（或將 `MotionCommands` 明確列為垂直初速 API），刪掉假 `+=`；② 把 `StatusPresentationSystem.ts` 補進 `view.owners`；③ 決定把高風險欄位（至少 `deathTimer`、`castingSkillIdx`、`mp`、`px`/`py`）補進表並轉成明確名單，不再留「空基準＝全覆蓋」的錯覺。 | `tests/AgentOwnership.test.ts` |
| 5 | **假物件池 `GameEventPool`（0 次 `release()`、35+ 處繞過、漏拷貝 `side`/`crit`）**：`engine/game.ts:350` 只做 `events.length = 0`，從未呼叫 `EventPool.release()`，前 200 次後永遠走新配置。 | 二選一拍板：① 真的修好（在 `game.ts` 清空前逐一 `EventPool.release`、補齊 `side`/`crit` 欄位、統一各系統用 `pushEvent`）；或 ② 誠實移除池子、改成輕量工廠函式並更新 `AGENTS.md` 與 `engine/game.ts` 檔頭（不要留一座沒在運轉的假牆）。 | `npm test` + `balance:fingerprint` 0 差 |
| 6 | **UI 稽核盲區與走私牆**：`data/ui/labels/l1.ts:61–64` 走私 `rounded-full bg-cyan-400`/`bg-slate-600`；`components/inspector/InspectorConstants.ts` 保留已棄用的 `SKILL_FIELD_GROUPS`（`tests/SkillEditor.test.ts:29` 還在測這份死表，沒測真正活著的 `SkillDbTab.tsx` `FORM_GROUPS`！）；`PlaySetup.tsx:33` 行內直讀 `engine.skillDB`；`components/ui/showcase/useMatrixRain.ts` 因為是 `.ts` 繞過稽核且直呼 `Math.random()`；3 處元件仍有中文 SectionHeading（`ShowcaseSettings.tsx:201,239,288`、`VFXMapTab.tsx:93–95`、`VictoryOverlay.tsx:54–56`）。 | 刪 `InspectorConstants.SKILL_FIELD_GROUPS` 並讓 `SkillEditor.test.ts` 測 `SkillDbTab` 真實表單（同步把 `tailwindPaletteClasses` 基準降為 0）；`MENU_DOT_CLASSES` 改走語意 CSS token class；`PlaySetup.tsx:33` 改經 `views/play.ts` selector；將 `ui-audit-static.mjs` 掃描範圍擴及 `components/**/*.ts` 與 `data/ui/labels/`。 | `npm run audit:ui -- all`、`tests/UIBoundary.test.ts`、`tests/SkillEditor.test.ts` |
| 7 | **`agent-prompt/SKILL.md` 與 `AGENTS.md:47` 條款不同步**：`AGENTS.md` 規定每份派工單必帶三條固定條款（只停自己開的行程並記 PID、不得改驗收、禁加耦合），但 `agent-prompt` 範本少了第 1、3 條。 | 補齊 `.claude/skills/agent-prompt/SKILL.md` 範本後跑 `sync-codex-contracts.mjs` 同步 `.agents/` 與 `.codex/`。 | `tests/HarnessContract.test.ts` |

### C2. 實質邏輯、效能與生命週期 Bug（建議按優先序修）

> ⚠️ 提醒：標記 **[改模擬行為]** 的項目可能影響 `tools/balance/fingerprint.baseline.json`（及舊回放 `rules` 雜湊），請集中於邏輯線統一重錄指紋並在 commit 寫明原因，不要混進渲染線。

1. **`CombatSystem.reset()` 從未被呼叫（`engine/systems/combat/CombatSystem.ts:38–42` vs `engine/game.ts:248–345`）**  
   - 重開／清盤時 `_deferredCasts`（天降奧義）跨局洩漏，且 `this.projectiles = []` 未歸還 `ProjectileSystem.pool`。  
   - **修法**：`GameEngine.play()` / `restart()` / `clear()` 補呼叫 `this.combat.reset()`（並在內回收投射物），同時移除 `MultiHitScheduler.ts:83` 的防禦性補丁。
2. **驅散 `dispelEffects` 漏清副狀態（`engine/systems/combat/CCManager.ts:476–487`＋`ControlSystem.ts:46`）**[改模擬行為]**  
   - 驅散把 `remaining` 設 0 但不呼叫 `syncBanished`、不清 `ccVisual` 與嘲諷來源 ID，而 `ControlSystem` 跳過 `<= 0`，導致被驅散後外觀與狀態殘留。  
   - **修法**：驅散清槽時統一走與到期相同的清理流程（同步 `banished`、依剩餘作用中效果重算 `ccVisual`、清除來源 ID）。
3. **恐懼逃離對象錯誤（`CCManager.ts:160–168`＋`ControlSystem.ts:112–118`）**[改模擬行為]**  
   - `CCManager` 施加 `FEAR` 時沒寫 `effects.FEAR.sourceId = source.id`，`ControlSystem` 只好拿 `TAUNT.sourceId` 當逃離中心。  
   - **修法**：施加 `FEAR` 時寫入 `FEAR.sourceId = source.id`，`ControlSystem` 優先讀 `FEAR.sourceId`。
4. **DOT 擊殺歸屬遺失與 0-HP 同 tick 行動（`engine/systems/status/EffectSystem.ts:37`）**[改模擬行為]**  
   - DOT 扣血傳 `sourceId = null`（明明 `DOT.sourceId` 已存），且 HP 歸零後未呼叫 `handleDeadState`，讓 0-HP 單位該 tick 照跑控制與移動。  
   - **修法**：傳入 `slot.sourceId`，並在 `hp <= 0` 時呼叫 `agentManager.handleDeadState`。
5. **`SkillExecutor` 死亡檢查順序倒置（`engine/systems/combat/SkillExecutor.ts:342–351`）**[改模擬行為]**  
   - 直接傷害把目標打到 `hp <= 0` 後，仍先跑 `runHitActions`（對死人上 CC／DR／擊退），最後才 `handleDeadState`。  
   - **修法**：檢查目標存活後再套非擊殺類 `onHit` 狀態／控制（或於 `CCManager.applyCC` 開頭守 `target.hp <= 0`）。
6. **`BTRegistry` 兩處明確條件錯（`engine/ai/BTRegistry.ts:883–917` 與 `L700`）**[改模擬行為]**  
   - `ChaseTarget` 用 `idx < 2` 判斷非普攻槽位，讓槽位 3（`MOBILITY`）完全繞過非普攻守衛；`EscapeWarning` L700 的 `hazard.duration < a.castTimer` 條件寫反（把提早結束的危害當致命）。  
   - **修法**：改用 `idx !== SKILL_SLOTS.BASIC`，並修正 L700 比較方向（對齊 `HazardRisk`）。
7. **機動技硬控違規（`data/skills/blue_mobility.ts:11–18`）**[改平衡／確認企劃意圖]**  
   - `tb_m1`（聖鎖牽引）掛了 `TAUNT`（`hardCC: true`），與 `DECISIONS.md:87`／`SKILL_PIPELINE_DESIGN.md:38`「機動技不帶硬控」矛盾。請確認是要拿掉 `TAUNT` 或在文件補記坦克鉤鎖例外。
8. **`PhysicsEngine` 每 tick 強制跑兩次子步＋死碼（`engine/physics/PhysicsEngine.ts:16,59–84`）**  
   - 固定步長為 `1/60 = 0.01667s`，但 `MAX_SUBSTEP = 0.016`，每 tick 多跑一次 0.67 ms 廢子步；且 L70 已對 `hp <= 0` 提前 return，L84 以下 6 處 `isDead` 分支全是死碼。  
   - **修法**：`MAX_SUBSTEP` 調為 `>= SIM_STEP_S`（例如 `1 / 59` 或直接使用單步）並刪掉 `isDead` 死碼。
9. **開局與改地圖尺寸雙重重建地圖（`UICommandSystem.ts:423–449`、`hooks/useGameApp.ts:227–234`）**  
   - `RANDOMIZE_MAP` 先 `randomizeEnvironment()` 建一次圖，緊接著覆寫 `w/h` 再 `rebuildMap()` 建第二次；`handleUpdateMapSize`/`Layout` 緊接著又送 `CLEAR_BOARD` 建一次。  
   - **修法**：把目標 `w/h/layout` 傳進 `randomizeEnvironment` 一次生成；`CLEAR_BOARD` 補 `skipRebuild: true`。
10. **快轉／重播音效洩漏與 `UI_COMMAND` 裂腦（`Replay.ts:33,133`、`AudioSystem.ts:176–185`、`UICommandSystem.ts:176–178`）**  
    - `seekTo`/`undo` 放行 `UI_COMMAND` 造成快轉觸發 `UI_START` 音效；`SET_SHOWCASE_MODE` 誤歸類成 `GameCommand` 被錄進重播紀錄；`APPLY_BATTLE_SETUP` 繞 5 層乒乓（無畫面重播失效）。  
    - **修法**：`AudioSystem` 與 `GameRenderer` 在 `engine.fastForwarding` 時略過 `UI_COMMAND` 音效；將 `SET_SHOWCASE_MODE` 移入 `ViewCommand`。
11. **React 效能與生命週期修復**  
    - `hooks/useWindowStore.ts:28–40` 與 `hooks/useEngineCommands.ts:34–38`：`useMemo` 包住回傳物件，停止 `App.tsx:48` 與 `WindowLayer.tsx:33` 每幀重綁 `keydown` 監聽器。  
    - `engine/systems/ui/views/l4.ts:19`（每 100 ms `JSON.stringify(skillDB)`）改用 `UICommandSystem.UPDATE_SKILL` 遞增版本號；`views/l2.ts:54` 按 `map.generation` 快取可生成格數；`views/play.ts:84` 直接讀 `targetModeOf`/`skillTeams` 不再白算 `queryCastTargeting` 再丟掉 `unitIds`；`views/behaviorTree.ts:90` 先比對簽章再建樹；其餘 `selectors.ts:43–49` 與 `views/l1.ts:9` 模組單例快取改 `WeakMap<GameEngine, ...>`。  
    - `App.tsx:102`：`<PlaybackHUD />` 改為 `{!hideHUD && <PlaybackHUD ... />}`（否則首屏展示模式仍會立刻載入 chunk，違背 L20 註解）；清掉 `useGameApp.ts` 死狀態（`hoveredSkill`、`showDirectorMonitor`、`logs`）與 `ToolWindow.tsx:30–65` 關閉視窗仍掛載的 resize/matchMedia 監聽器。
12. **音訊系統 3 個實際 Bug（`AudioSystem.ts:29,159–165,297–302`、`AudioEngine.ts:1041–1043`、`AudioSettingsWindow.tsx:25–59`）**  
    - `remainingAgents = 10` 寫死導致 2v2 永不進緊張曲、20 人大逃殺 14 人就進緊張曲 → 改讀實際存活數；  
    - `calculateScreenXRatio` 拿以 0 為中心的世界 X 除 1200 再 `max(0, ...)`，左半戰場全壓死在最左 `-0.8`，且 `calculatePan` 的 `[0,1]` 與 `[-1,1]` 區間重疊 → 統一使用相機投影螢幕比例 `0..1`；  
    - `AudioSettingsWindow` 改經 selector 讀值，拿掉雙重寫入 `localStorage`；去除 `UI_START`/`DEATH`/`SPELL_CAST` 的雙重事件觸發。
13. **層邊界隧道收尾（`CombatSystem.ts:15`、`StatusQueries.ts:15`、`engine/renderer.ts:135–139`）**  
    - `ultImpactDelay` 是**模擬傷害延遲**，應從 `data/vfx/ult_visuals.ts` 抽到技能資料或 `constants/combat.ts`，讓模擬不依賴 `data/vfx/**`；`StatusQueries.ts:15` 不要在模擬核心讀 `agent.view.statusPresentation`。

---

## 4. Track D：文件、方框檔頭與註解落後清冊

### D1. 現在就適合對齊（不與 3D 重構衝突）

#### 核心文件
- **`README.md`**：L96 刪「系統間透過 EventBus 溝通」改 ADR 0027；L205 刪「零外部圖形依賴／不使用 WebGL／Three」；L134–165 補目錄與 `constants/{lighting,ai,render3d}`；L270 修正 `HANDOFF.md` 職責說明。
- **`docs/ARCHITECTURE_WHITEPAPER.md`**：**L17 修正事實錯誤**（`Agent` 已無 `saveState`/`reset`，移至 `AgentLifecycle.ts`）；L9 補 ADR 0035–0038；L23 補 `lighting`/`render3d`；L86–97 補齊漏列閘門；L110 補 `OrderIntake` 與 ADR 0026。
- **`AGENTS.md`**：L11 補常數領域；L31 視 `GameEventPool` 去留更新；L33 移除縮圈直寫 `hp = 0`/`banished` 舊例外（已改走 `applyLethal`/`clearBanishedFlag`）；L36 補 `MatchFlow` 呼叫 `seedSimulation` 例外。
- **`docs/HANDOFF.md`**：L8 節號 `EK` 已用完（下一個應 `EL`）；L38 移除已合併的 `feat/gpu-vfx-mask`、`feat/mask-stream-s3`；依 C1 #2 瘦身至 ≤15 KB。
- **`docs/DECISIONS.md`**：L12 標註 ADR 0029 已被 0035–0037 修訂／取代；L60 `Claude（Pro）` 改 Max 5x。
- **`docs/plans/render-arch.md`**：L5 修正同行自相矛盾（「ADR 0037 已改為採用…0037（提議）」）；§10 標記已完成項目（M0 實測、10 皮膚 glb 匯出、iPhone 能力擷取）。
- **`docs/plans/render-arch/ARCHITECTURE.md`**：修正 §5.3（`scaleY` 誤判）與 §5.4（`overlay`/`soft-light` 0 處 vs `screen` 10+ 處）。
- **`docs/SKILL_PIPELINE_DESIGN.md`**：對齊 `activationBlock` 繞過點、標記 0 招使用的 `MANA_RESTORE`、統一測試檔指向（L25 vs `SkillActions.ts:10`）、確認 `tb_m1` 硬控規則。
- **`docs/archive/STATE_OWNERSHIP_DESIGN.md`**：修正 §8 L338（寫 P11/P12 未做，與頂部 L3 矛盾）與已刪除的 `escapeCooldown` 紀錄。
- **`docs/archive/AI_ROYALE_DESIGN.md`**：頂部備註明確標出草案與實作分歧（無 `resumeState`/最短停留遲滯、`LAST_STAND_PUSH` 仍在使用、大逃殺未濾純友軍治療）。
- **`docs/VISUAL_ROADMAP.md`**：補 ADR 0035–0038 與 3D 主線狀態，刪 L26「目前效能足夠」。

#### 方框檔頭（`// ╔═ ... ╚═`）
- **`engine/game.ts:8–15`**：改寫為 ADR 0027（`bus` 只通知、模擬不訂閱），並對齊 `GameEventPool` 現況。
- **`engine/systems/combat/CCManager.ts:1–8`**：整併上下拼貼的雙重 `CCManager —` 檔頭。
- **`engine/systems/movement/MovementSystem.ts:1–5`**：把框線上的 `import` 移回框線下，並將職責修正為路徑排程／背水拉扯（移除已搬走的 3D 插值／拋物線）。
- **`engine/systems/combat/CombatSystem.ts:4–7`**、**`SkillExecutor.ts:1–5`**、**`SkillStateMachine.ts:7–8`**：補回核心職責、修正 AI 不直讀 CD/MP 的失實宣告。
- **`engine/core/AgentOwnership.ts:4`**：移除「目前只涵蓋 P0～P2」。
- **`engine/core/MatchSnapshot.ts:10–12`**：修正「不另寫一套初始化」說法（L102–123 實為直接重建）。
- **`engine/systems/HazardSystem.ts:5`**：修正 `hexKey` 寫入者（實際在 `VFXPlayer`）。
- **`engine/events/GameEventPool.ts:5`**：上游移除 `DamageCalculator`。
- **`engine/systems/ui/views/l4.ts:2–3`**：移除 `LogView`（在 `selectors.ts`）。
- **`engine/presentation/DirectorSystem.ts:57–63`**：修復被中間插入行切斷的句子。
- **`engine/presentation/AnimationSystem.ts:5`**：補齊全部狀態與 `agent.view.visualStatus` 擁有權。
- **`engine/renderers/RenderSpec.ts:1–10, L18, L41–42, L255`**：修頂部 3 行無框線的 `[ARCH]`、刪 §1 表格中「套 z-boost」（與 §2 相反）與 L255 已刪粒子型別、更新日期。

#### 行內註解與設定檔
- `engine/core/Agent.ts:89`：`固定 13 槽` → **17 槽**。
- `engine/core/AgentLifecycle.ts:8,76,84`：修 `spawnTimer`（`0.5` vs `0`）與 `facing`（一律 `1` vs 依隊伍）不一致。
- `engine/systems/status/CooldownSystem.ts:29`：刪除已無對應程式碼的孤兒註解（原 `escapeCooldown`）。
- `engine/presentation/vfx/state.ts:27`：刪除掉在 `fxScale` 頭上的孤兒光束芯色 JSDoc。
- `engine/systems/movement/MovementSystem.ts:187`：`假設 30fps` → `60 Hz`。
- `engine/systems/agentManager.ts:32`：`Agent.reset` → `resetAgent`（`AgentLifecycle.ts`）。
- `data/skills/blue_ult.ts:3` & `red_ult.ts:3`：檔頭 `Cost 100` 改為實際範圍（含 75/80/85）。
- `constants/ui.ts:64` & `components/ui/window/windowStore.ts:189`：修復 UTF-8 亂碼（`??`）。
- `constants/lighting.ts:98` & `constants/render.ts:113`：修正 chunk 歸屬與 `perf:fidelity:lit` 說明。
- `hooks/useGameInput.ts:289–293`：刪除空的 `if (cameraRef.current)` 區塊與舊註解。
- `hooks/useEnginePort.tsx:9`、`engine/systems/ui/views/session.ts:49`、`components/ui/window/windowRegistry.tsx:41`、`components/ui/icons/index.tsx:43`：移除早已完成的過渡期註解。
- `data/ui/skillEditor.ts:9`：改指 `SkillDbTab.tsx` `FORM_GROUPS`（取代已棄用的 `InspectorConstants.SKILL_FIELD_GROUPS`）。
- `engine/renderers/RenderQuality.ts:5`：錯字 `全局統一日 DPR` → `統一的`。

### D2. 等第 8 步刪舊 2D 渲染器時一併處置（現在別花時間改）
- `docs/archive/BAKED_RENDERING_DESIGN.md`（建議先在頂部加一行「已凍結，待 3D 接管後刪除」）、`docs/VFX_PIPELINE_MAP.md`（§1 舊 2D 拓樸與外界 5 處失效章節引用）、`docs/PEDESTAL_CORE.md`（2D 精靈細節）、`engine/renderers/lighting/LightingPass.ts:8`、`engine/renderers/RenderList.ts:116–117,190`、`SpriteUnitRenderer.ts:7–9`、`GridOverlays.ts:4–7`、`CcBodyStore.ts:4–5`、`UnitBodyPainter.ts:5,19`、`AgentVFXSystem.ts:10,55`、`MaterialPainter.ts:4`、`NoiseLib.ts:6`、`PostProcessor.ts:56`。
