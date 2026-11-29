# 專案地圖（要找系統位置時才讀）

> 從 `docs/METHODOLOGY.md` §5、§6 移出（2026-10-31）：每輪常駐的文字每一輪都重新計費，只在需要定位時讀本檔。找不到就用 `explorer` 子代理 grep。

## 1. 各系統在哪
- **音訊**：`engine/audio/AudioEngine.ts`（共享單例＋擁有者計數＋BGM 請求序號；`?mute` 不建立 AudioContext；喚醒規則見 `tests/AudioWake.test.ts`）、`engine/systems/audio/AudioSystem.ts`（事件→Cue、BGM 切換）、`data/audio/{cues,music}.ts`、素材 `public/assets/audio/`（CC0／CC-BY，見 `docs/ASSET_LEDGER.md`、`CREDITS.md`）。展示模式只播 `SHOWCASE_AMBIENT`；手動：開戰播該地圖的戰鬥曲（`battleTrackForScene`）→存活≤4 `BATTLE_TENSE`→勝敗曲（紅藍分開）→回氛圍。預覽頁 `tools/audio/preview.html`。
- **導播**：`engine/presentation/DirectorRoster.ts`（排分選主角）、`DirectorFight.ts`（框哪一對）、`DirectorShot.ts`（景別與取景）、`DirectorSystem.ts`（串起來）、`CameraSystem.ts`（執行）；參數 `constants/render.ts` 的 `DIRECTOR_PARAM`。
- **技能**：設計 `docs/SKILL_PIPELINE_DESIGN.md`；動作 handler 在 `engine/systems/combat/`，資料在 `data/skills/`、`skillDatabase.ts`。量測 `npm run balance:sim`；機動技落點與墜落死 `npm run balance:mobility`。
- **特效**：登記管線 `data/vfx/VFXRegistry.ts`＋`engine/presentation/vfx`；直接繪製管線在 `engine/renderers/*`；品質階層 `engine/renderers/RenderQuality.ts`＋`constants/render.ts` 的 `RENDER_QUALITY`、`constants/vfx.ts` 的 `VFX_BUDGET`／`DEATH_VFX`。
- **打光**（ADR 0029～0034）：開關與延後載入 `engine/renderers/lighting/LightingGate.ts`（`?lit=0` 關）；通道本體 `LightingPass.ts`（檔頭有每幀流程）、著色器 `shaders.ts`、參數只在 `constants/lighting.ts`。遮罩：幾何遮罩 `GeoMaskGpu.ts`（貼圖與變換經 `engine/renderers/SpriteCapture.ts` 從同一個 painter 取得）、遮罩串流 `MaskStream.ts`（r＝特效、g＝玩法標示）＋記錄畫布 `MaskRecorder.ts`（painter 照原樣重跑、記下每次 drawImage）、兩者共用的來源貼圖 `AlphaTextureCache.ts`（只存 alpha）；柔邊 glow 零件改成光的登記口 `PartLightSink.ts`。打光開啟時沒有 Canvas 2D 遮罩。
- **單位**：精靈 `engine/renderers/units/factions/SpriteUnitRenderer.ts`（圖集 `SpriteAtlasStore`；座標：在 `ctx.scale(UNIT_SCALE)` 之後繪製，需 `/UNIT_SCALE` 補償，腳底錨點 `UNIT_SPRITE.footOffsetLocal`）；地面底座／職業圖示仍由 Token 工廠產生。
- **UI**（規則見 DECISIONS「UI」）：共用元件 `components/ui/primitives/`、token `data/ui/tokens.ts`（生成 `styles/tokens.css`）、引擎入口 `hooks/useEnginePort.tsx`、selector `engine/systems/ui/views/`、稽核 `npm run audit:ui -- all`。視窗系統 `components/ui/window/*`、展示頁 `components/ui/showcase/ShowcaseOverlay.tsx`（標題卡除按鈕外穿透）。樣式基準 `tools/ui-e2e/style-baseline.json`（改 UI 樣式需 `E2E_UPDATE_STYLE=1 npm run e2e:ui` 並確認只有預期元素變動）。
- **量測工具**：`perf:fidelity`（保真，battle_frozen＋5 地形，Canvas 2D 路徑）、`perf:fidelity:lit`（同 6 張打光開啟，只在錄製它的顯示卡上比）、`perf:guard`、`perf:frames`（2560×1440，**用主螢幕**）、`perf:attribution`、`perf:mem`（iPhone 解析度的畫布記憶體與組成）、`?perf` HUD（rAF 真實幀間隔＋尖峰記錄）。打光：`perf:lit`（打光開關對照，`--walk`、`--lighting`、`--zoom`）、`perf:lit-cost`（打光成本拆解）、`perf:layers`（分層亮度）、`perf:vfx-strip`＋`perf:vfx-board`（技能特效連續格與對照板）。長跑：`perf:soak`（同一頁連換很多場）、`perf:soak-raw`（不經 Playwright）、`perf:canvas-workset`（依建立者普查畫布）。多條線同時跑時重量測包在 `perf:heavy`（HEAVY 鎖，`tools/ui-e2e/lib/heavy-lock.mjs`）。凍結戰鬥的共用 fixture 在 `tools/ui-e2e/lib/frozen-battle.mjs`（`lit-shots`、`lit-cost`、`vfx-strip`、`perf:layers` 共用，用保真那組的固定種子與地圖）。保真鐵律：基準不得任意重錄、門檻不得放寬。**測試用 hook `__resetSeed`／`__stepFrames` 不在 app 內**，由 `tools/` 腳本以 `addInitScript` 注入（見 `tools/assets/create-battle-comparison.mjs`、`tools/ui-e2e/render-fidelity.mjs`）。
- **AI**：狀態拓樸 `data/ai_profiles.ts`（`AI_MODE_GRAPH`）＋`engine/ai/ModeMachine.ts`，節點在 `engine/ai/BTRegistry.ts`。量測 `npm run balance:idle`（發呆、繞圈、職業勝率；連續發呆滿 1 秒會記下單位狀態）；雙陣營平衡 `npm run balance:sim`。設計與基準 `docs/AI_ROYALE_DESIGN.md`。
- **對局與 PLAY**：流程 `engine/systems/match/`（`MatchFlowSystem`、`Deployment`）；回放 `engine/core/Replay.ts`（匯入匯出與版本、規則比對 `engine/presentation/ReplayIO.ts`，提示卡 `components/ui/ReplayNotice.tsx`）；玩家指令 `engine/core/Orders.ts`；PLAY 的選目標 `engine/systems/ui/castTargeting.ts`、點擊 `engine/systems/ui/tapIntent.ts`＋`hooks/pickAgentAt.ts`；畫面 `components/ui/play/`；投影 `engine/systems/ui/views/play.ts`。設計 `docs/plans/play-mode.md`、ADR 0025。
- **棋座核心與發射點**：設計說明 `docs/PEDESTAL_CORE.md`（錨點規則以 `engine/renderers/RenderSpec.ts` 為準）。
- **離屏畫布**：`engine/graphics/CanvasUtils.ts`（`createCanvas`；要丟掉的畫布用 `releaseCanvas` 寬高設 0 立刻還點陣，`isCanvasReleased` 判斷還能不能畫；地塊快取、光暈字、殘影都走它，`docs/plans/canvas-workset.md`）。
- **dev server**：`npm run dev`（port 3000，`0.0.0.0`）。

## 2. 暫存區 `C:\Git\_asset_staging\`（repo 之外）
- `docs\`：舊手冊備份（**以 repo 為準**）；`art\terrain_grid.jpg`、`art\ref_*`（使用者風格參考，**不得進 repo**）；`sprites\`（10 張精靈＋manifest）；`assets3d\kaykit_adventurers\`；`tools\blender\...\blender.exe`（可攜）與 `tools\blender_scripts\`（`render_unit.py`、`pack_sprites.py`）；`audio_tmp\`；`art\status_art\`、`art\status_design\`、`art\status_art_spec\`（狀態美術對照板、原型、規格，11-20 從舊工作樹搬來，HANDOFF N）。
- 美術風格：相機正交仰角 30°（=`ISO_SCALE_Y 0.5`）、四向原生渲染；BLUE＝皇家藍、RED＝深紅＋暗護甲。已知弱點：兩陣營辨識度偏弱。
- 使用者機器細節：主螢幕 2560×1440 @ 239 Hz（量測用）；副螢幕 59 Hz（AMD 內顯，會污染量測要避開）；Python 3.10、Node 24、`msedge` 供 Playwright；Blender、PIL、ffmpeg 已在本機。
