# 專案地圖（要找系統位置時才讀）

> 從 `docs/METHODOLOGY.md` §5、§6 移出（2026-10-31）：每輪常駐的文字每一輪都重新計費，只在需要定位時讀本檔。找不到就用 `explorer` 子代理 grep。

## 1. 各系統在哪
- **音訊**：`engine/audio/AudioEngine.ts`（共享單例＋擁有者計數＋BGM 請求序號；`?mute` 不建立 AudioContext；喚醒規則見 `tests/AudioWake.test.ts`）、`engine/systems/audio/AudioSystem.ts`（事件→Cue、BGM 切換）、`data/audio/{cues,music}.ts`、素材 `public/assets/audio/`（CC0／CC-BY，見 `docs/ASSET_LEDGER.md`、`CREDITS.md`）。展示模式只播 `SHOWCASE_AMBIENT`；手動：開戰播該地圖的戰鬥曲（`battleTrackForScene`）→存活≤4 `BATTLE_TENSE`→勝敗曲（紅藍分開）→回氛圍。預覽頁 `tools/audio/preview.html`。
- **鏡頭**：`engine/presentation/DirectorSystem.ts`（決定看什麼）、`SpectatorRig.ts`（觀戰：站定、奧義推近）、`CameraWindow.ts`（跟玩家主角的死區）、`cameraFraming.ts`（取景計算）、`CameraSystem.ts`（執行與平滑）；參數與使用者設定都在 `constants/camera.ts`。
- **技能**：設計 `docs/SKILL_PIPELINE_DESIGN.md`；動作 handler 在 `engine/systems/combat/`，資料在 `data/skills/`、`skillDatabase.ts`。量測 `npm run balance:sim`；機動技落點與墜落死 `npm run balance:mobility`。
- **特效**：登記管線 `data/vfx/VFXRegistry.ts`＋`engine/presentation/vfx`；直接繪製管線在 `engine/renderers/*`；品質階層 `engine/renderers/RenderQuality.ts`＋`constants/render.ts` 的 `RENDER_QUALITY`、`constants/vfx.ts` 的 `VFX_BUDGET`／`DEATH_VFX`。
- **渲染器**（ADR 0037、0066）：`engine/render3d/`（進入點 `Render3D.ts`；能不能開、失敗畫面、讀取頁在 `Render3DGate.ts`；畫面選項 `constants/displayOptions.ts`＋`engine/settings/DisplayOptions.ts`，ADR 0049）；座標只經 WorldSpace；地塊與地被 `scene/terrain/`、障礙物模型 `scene/obstacles/`、島緣佈景 `scene/setdress/`、單位 `scene/units/`（合批 ADR 0043；模型由設定稿轉 3D，`tools/assets/units/`，ADR 0065）；特效、標示與狀態由 `engine/renderers/` 的畫法經畫家橋 `engine/renderers/bridge/` 畫進 3D（ADR 0038、0039；記錄畫筆 `bridge/MaskRecorder.ts`）；參數 `constants/render3d.ts`。檢查 `npm run r3d:fidelity`（逐像素）、`r3d:shots`、`r3d:xray-check`、`r3d:load-check`、`r3d:bench-gate:worst`、`r3d:boot-check`（開不起來時的失敗畫面）、`runtime-smoke`。
- **單位**：模型 `public/assets/units3d/`、型錄 `data/units/appearance/unitModels.ts`、擺位與動作 `engine/render3d/scene/units/`、怎麼做出來的 `docs/plans/unit-remodel.md`；地面底座與職業圖示由 Token 工廠產生。
- **UI**（規則見 DECISIONS「UI」）：共用元件 `components/ui/primitives/`、token `data/ui/tokens.ts`（生成 `styles/tokens.css`）、引擎入口 `hooks/useEnginePort.tsx`、selector `engine/systems/ui/views/`、稽核 `npm run audit:ui -- all`。視窗系統 `components/ui/window/*`、展示頁 `components/ui/showcase/ShowcaseOverlay.tsx`（標題卡除按鈕外穿透）。樣式基準 `tools/ui-e2e/style-baseline.json`（改 UI 樣式需 `E2E_UPDATE_STYLE=1 npm run e2e:ui` 並確認只有預期元素變動）。
- **量測工具**：`perf:guard`＝`r3d:fidelity`（五地形、一場凍住的混戰、玩家正在下指令，逐像素比，只在錄製它的顯示卡上有效；雜訊與門檻在 `docs/plans/render-arch/MEASUREMENT.md` §11）、`perf:frames`（2560×1440，**用主螢幕**）、`perf:mem`（iPhone 解析度的畫布記憶體與組成）、`?perf` HUD（rAF 真實幀間隔＋尖峰記錄）、`node tools/vfx/fx-shot.mjs --keys=…`（單一特效的截圖）、`perf:soak`（同一頁連換很多場）、`perf:soak-raw`（不經 Playwright）。多條線同時跑時重量測包在 `perf:heavy`（HEAVY 鎖，`tools/ui-e2e/lib/heavy-lock.mjs`）。鐵律：基準不得任意重錄、門檻不得放寬。**測試用 hook `__resetSeed`／`__stepFrames` 不在 app 內**，由 `tools/ui-e2e/lib/coord-probes.mjs` 以 `addInitScript` 注入。
- **AI**：狀態拓樸 `data/ai_profiles.ts`（`AI_MODE_GRAPH`）＋`engine/ai/ModeMachine.ts`，節點在 `engine/ai/BTRegistry.ts`。量測 `npm run balance:idle`（發呆、繞圈、職業勝率；連續發呆滿 1 秒會記下單位狀態）；雙陣營平衡 `npm run balance:sim`。設計與基準 `docs/archive/AI_ROYALE_DESIGN.md`。
- **對局與 PLAY**：流程 `engine/systems/match/`（`MatchFlowSystem`、`Deployment`）；回放 `engine/core/Replay.ts`（匯入匯出與版本、規則比對 `engine/presentation/ReplayIO.ts`，提示卡 `components/ui/ReplayNotice.tsx`）；玩家指令 `engine/core/Orders.ts`；PLAY 的選目標 `engine/systems/ui/castTargeting.ts`、點擊 `engine/systems/ui/tapIntent.ts`＋`hooks/pickAgentAt.ts`；畫面 `components/ui/play/`；投影 `engine/systems/ui/views/play.ts`。設計 `docs/plans/play-mode.md`、ADR 0025。
- **棋座核心與發射點**：設計說明 `docs/PEDESTAL_CORE.md`（錨點規則以 `engine/renderers/RenderSpec.ts` 為準）。
- **離屏畫布**：`engine/graphics/CanvasUtils.ts`（`createCanvas`；要丟掉的畫布用 `releaseCanvas` 寬高設 0 立刻還點陣；光暈字走它，`docs/archive/plans/canvas-workset.md`）。
- **dev server**：`npm run dev`（port 3000，`0.0.0.0`）。

## 2. 暫存區 `C:\Git\_asset_staging\`（repo 之外）
- `docs\`：舊手冊備份（**以 repo 為準**）；`art\terrain_grid.jpg`、`art\ref_*`（使用者風格參考，**不得進 repo**）；`sprites\`（10 張精靈＋manifest）；`assets3d\kaykit_adventurers\`；`tools\blender\...\blender.exe`（可攜）與 `tools\blender_scripts\`（`render_unit.py`、`pack_sprites.py`）；`audio_tmp\`；`art\status_art\`、`art\status_design\`、`art\status_art_spec\`（狀態美術對照板、原型、規格，11-20 從舊工作樹搬來，見 [封存交接 N](archive/HANDOFF-2026-12-02.md#2-下一步)）。
- 檢查與探針的輸出在 `tools/ui-e2e/out/`（不進版控）：圖片、影片與大輸出留 7 天，過期的收尾時列清單給使用者同意再刪；腳本與文字不刪（使用者 2026-12-25）。要長留的圖搬到 `C:\Git\_asset_staging\`。
- 美術風格：相機正交仰角 30°（=`ISO_SCALE_Y 0.5`）、單位四向面向（SE／SW／NE／NW）；BLUE＝皇家藍、RED＝深紅＋暗護甲。已知弱點：兩陣營辨識度偏弱。
- 使用者機器細節：主螢幕 2560×1440 @ 239 Hz（量測用）；副螢幕 59 Hz（AMD 內顯，會污染量測要避開）；Python 3.10、Node 24、`msedge` 供 Playwright；Blender、PIL、ffmpeg 已在本機。
