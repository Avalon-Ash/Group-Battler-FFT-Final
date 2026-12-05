> 封存：不再往下加。新紀錄寫在 Git 提交訊息。有效架構決策寫入 ADR。
# 工作紀錄（已完成的輪次）

> 從 `docs/HANDOFF.md` 拆出（2026-10-19）。只記「做了什麼、證據在哪」，平常不用讀；要查某個系統的來龍去脈時再搜尋。
> 新完成的輪次往最後加一節（日期＋一句話結論＋commit／報告位置），HANDOFF 裡對應的 TBD 同時刪掉。
> 文中提到的提示詞與報告檔大多已刪除（DECISIONS §4），內容在 git 歷史：`git log --all -- docs/<檔名>`。

## 1. Git 歷程備忘
- **單一主線**：`C:\Git\Group-Battler-FFT-Final`，分支 `main`。主代理與 IDE 代理都在這個資料夾工作。若 `git worktree list` 還看得到 `Group-Battler-main`／`-death-vfx`／`-chore`，代表搬遷步驟尚未做完。
- `main` 已含：大逃殺修正、死亡特效／擊飛、AI Studio 清理、文件整理、合約改版（`CLAUDE.md`／`AGENTS.md`／`.claude/agents/`）、README 更新。push 狀態以 `git status -sb` 為準。
- **美術／特效改造已合併（2026-10-16）**：進度、決策在 `docs/archive/ART_VFX_PLAN.md`，規格在 `docs/ART_SPEC.md`（§0 世界觀、§13 詠唱／中斷）。全部 50 個奧義已改六角零件版；光束本體仍是程式繪製（待新增 beam 零件）。HD 為主線，SD 原型已移除（tag `pixel-proto-ckpt`）。目前沒有進行中的分支。

## 2. 2026-10-15～19 各輪

### A. 大逃殺（縮圈）兩大 bug
- **殘影根因**：`ZoneSystem` 縮圈殺人繞過 `handleDeadState`；`PhysicsEngine` 凍結死者物理；`deathTimer` 兩個寫入者。現在所有死亡都走唯一入口 `agentManager.handleDeadState`，失去地面的屍體會往下掉，`PhysicsEngine` 只設 `outOfBounds`，`fullyDead` 由 `updateDeathState` 回收。
- **發呆根因**：`ai_profiles.ts` 的 `Combat` 是 SEQUENCE，技能全部冷卻時整串失敗、追擊與 Idle 都不跑。改為 `Combat Actions` SELECTOR；被困時改為衝向目標。
- **審查時我拿掉的**：代理加的「發呆看門狗」（B0 的 IDLE 實測 0 次，屬掩蓋症狀，且改到 facade `game.ts`）。
- **重現工具**：`node tools/ui-e2e/br-soak.mjs --seeds=20 --shrinkInterval=3 --assert-ghost --assert-idle`（修正後 20/20 乾淨）。細節見 `docs/BR_FIX_REPORT.md`（開頭有審查修正說明）。

### B. 死亡特效／擊飛
- `deathTimer` 單一寫入者後，死亡動畫與屍體殘留（`DEATH_ANIM_DURATION`=5.5 秒）才真的會跑。擊飛：`data/units/appearance/deathMotion.ts`（純函式，依 `deathTimer` 與 ragdoll 軀幹初速推導），參數 `constants.ts` 的 `DEATH_KNOCKBACK`；`UnitSystem` 把滑行位移併入繪製位置與深度排序鍵。死亡粒子：塵煙＋火花（`DEATH_VFX`）。

### C. 文件整理
- 報告 `docs/CLEANUP_REPORT.md`。過期註解與文件已校正、已完成的提示詞歸檔、刪除零引用死碼（`RagdollPhysics`、`SpriteManager.getUnitLayersFull`）。C2～C4 的 build 雜湊與 `main` 相同（證明沒改行為）。`docs/ASSET_NEEDS.md` 仍有未完成需求，保留。

### D. 地形 R1：光照與高度接合（2026-10-16 合併）
- R0 證據：高度感是 A1 換貼圖時丟失（側面明暗只疊 35%），與烘焙快取無關。
- 修法：`bakeBlock` 先以光照漸層全強度填底，再以 `TERRAIN_SKIN.topDetail`／`sideDetail`（overlay 0.5）疊貼圖；`GridCache` 在 `mapVersion` 變動時算 6-bit 鄰格高度遮罩（key bit 25-30），烘焙崖邊亮邊、接觸陰影、平接邊淡化（`TERRAIN_SKIN.edge`）。每幀成本不變。
- 量測工具 `tools/ui-e2e/terrain-contrast.mjs`（`--grid` 產生新舊對照）；報告 `docs/TERRAIN_R1_REPORT.md`（含調整手冊）；保真基準已重錄。
- 已知（後續已修）：島嶼左下底部切平線（10/17 修）；VOID／FOREST 頂面偏暗（T0 曝光修，§3 J）（換地圖不清其他地形已修：`evictOtherThemes`；縮放級距另加遲滯 `RENDER_CACHE.SCALE_HYSTERESIS`）。

### E. 熔岩／虛空卡頓與生命週期（2026-10-16 合併）
- 根因：漂浮地圖把浮動位移算進地形 sprite 快取鍵，每個縮放級距 1500+ 種組合，導演鏡頭縮放跨 1.5 級距時超過 `MAX_TERRAIN_SPRITES` 而不斷擠出重烘焙（實戰 p99 VOID 204 ms、MAGMA 125 ms）。修法：浮動改為繪製時整塊平移（`TerrainRenderer.drawBlock`）。縮放掃描 p99：VOID 86.8→13.0 ms、MAGMA 103.1→17.1 ms（FOREST 對照 17.1 ms），0 擠出。
- 「越跑越卡」：11 分鐘、33 場對戰沒有找到洩漏（heap、DOM、監聽數持平）。工具：`tools/ui-e2e/terrain-float-probe.mjs`、`perf-lifecycle-soak.mjs`；報告 `docs/PERF_LIFECYCLE_FINDINGS.md`。
- 量測工具已強制高效能 GPU（`tools/ui-e2e/lib/perf-common.mjs`），不必改 Windows 設定。

### F. 2026-10-16 晚間批次（已合併）
- 地形快取：縮放級距只做升級遲滯（`RENDER_CACHE.SCALE_HYSTERESIS`）、換地圖丟其他主題（`evictOtherThemes`）。
- 死碼清理（`tsc --noUnusedLocals` 非測試 0 筆）；`CAST_BREAK` 原播放未登記的 `FX_CAST_SHATTER`（從未顯示），已改 `FX_CAST_BREAK`，新增 `tests/VFXRegistryKeys.test.ts` 防止特效鍵對不上。
- 技能改名 31 個（`docs/SKILL_NAMES.md`）；手機 UI 修正（`docs/MOBILE_UI_AUDIT.md`，桌面樣式 0 差異）；狀態所有權設計 `docs/STATE_OWNERSHIP_DESIGN.md`（P0～P12 遷移計畫，`visualStatus` 疑似 4 個寫入者待 P1a 測試證實）。
- 美術：零件六角化、§13 詠唱中斷碎裂（`tools/vfx/cast-break-shot.mjs`）、地面法陣不蓋腳（`RenderList.sort` 把站在法陣內的單位排到法陣後）、50 個奧義零件化。
- 狀態所有權 P0～P2：`engine/core/AgentOwnership.ts` 所有權表＋`tests/AgentOwnership.test.ts` 棘輪；`visualStatus` 改由 `AnimationSystem` 從 `ccVisual` 推導（修好 FROZEN／POLYMORPH／INVINCIBLE 從未顯示）；`hitFlashTimer`／`visualOffset` 經 `triggerHitFlash`／`triggerHitShake`。下一步 P3 起見設計文件。
- 效能五：去 SHOUT `shadowBlur`、快取漸層與光暈文字（`RENDER_HOTSPOT_CACHE`、`SHOUT_GLOW`），`docs/PERF_REPORT_5.md`；`perf:frames` 前後差異在 239 Hz 量化雜訊內，未證實加速。
- 注意：`.claude/worktrees/` 下的子工作階段工作樹會被 vitest 掃到；只跑本 repo 測試用 `npx vitest run --dir tests`。

### H. 2026-10-17 批次（已合併）
- 單位：棋座核心晶體（`UnitCorePainter`），施法／投射物／光束起點改 `VisualMath.getCoreAnchor`（`docs/PEDESTAL_CORE.md`）；編輯模式拖曳只移動棋座＋核心。死亡保留陣亡方向、屍體擊飛到已塌陷格會墜落、單位不再陷進較高的柱子（`getUnitGroundHeight` 取精靈所在較高格）。
- 大逃殺：行為樹明確優先序，不再有空轉 SUCCESS（`tests/AIIdlePriority.test.ts`）。
- 子代理成本：`.claude/settings.json` 設 `CLAUDE_CODE_SUBAGENT_MODEL`，PreToolUse hook `tools/hooks/agent-guardrails.mjs` 擋沒指定模型／指定 Opus 的 `start_session`，以及在 `.claude/worktrees/` 內的 npm 安裝。
- **座標協議（`fix/coordinate-protocol`）**：`RenderSpec.ts` 改寫為現行協議 v2.0（層序、sortBias、座標系、SSOT 錨點、漂浮位移）；合約加上「改規則就在同一個 commit 更新 RenderSpec 與檔頭」；`tests/CoordinateProtocol.test.ts`（基準只減不增）擋住偏離。修掉的錯位：VOID／MAGMA 漂浮只有地塊在浮（現在單位、屍體、狀態、HUD、法陣一起浮，`VisualMath.floatBobAt`）、單位附著粒子與 SHOUT 用邏輯格高度、致命一擊特效畫在高台底下。稽核表 `docs/COORDINATE_AUDIT.md`；驗證工具 `tools/ui-e2e/float-align-probe.mjs`。

### I. 2026-10-17～18 座標／繪製順序整輪（已合併並 push，52bea09）
- **C EventPos**：事件 `pos.z` 一律是世界高度（`EventPos` 輔助＋inlinePos 棘輪）。**A UnitFrame**：每幀一份單位繪製座標快照（`UnitFrameStore`），所有渲染讀它。
- **D `npm run verify:coords`**：執行期守門（float／sink／flicker／order），報告 `docs/COORD_GUARD_FINDINGS.md`。**E 貼地鋪設＋腳下格遲滯**（`GroundDrape.ts`、`UNIT_FRAME.HEX_HYSTERESIS_PX`）：閃爍振盪 3,340 → 約 600，sink 0。
- **br-soak 時鐘**：單調合成時鐘，battleTime < 5 秒的種子判失敗。**ForcedMove**：擊退／突進遵守地形高度，撞牆造成傷害。
- **景深 oracle**（`tools/ui-e2e/lib/depth-oracle.mjs`，`docs/DEPTH_ORDER_FINDINGS.md`）＋修正：障礙／危害不再加 `h*0.7`、overlay sortBias 0；穩定排錯 449 → 約 61。
- **F 核心投影**：發射點＝受擊點＝投影中心（`getCoreAnchor`），血條錨在投影頭頂。**突進殘影**：用真實精靈投影、`PhysicsSystem` 唯一寫 `trailHistory`、突進技能統一 `DASH_ASSAULT`。
- **殘差（H3／H4／AURA）**：空中特效排序鍵＝足跡 Y＋固定 `VFX_RENDER.AIR_SORT_BIAS`（刪 `z*20`／`+60`）；單位排序腳點死區 `UNIT_FRAME.SORT_DEADBAND_PX`=2（根因是受擊彈簧的 1～2 px 擺盪）；AURA 依 oracle 證據拿掉 `h*0.7`（`TERRAIN_SORT_SCALE` 已刪）。verify:coords 振盪 578 → 141（靜止 52 → 2），oracle（含 AURA）穩定排錯 361 → 74，保真 0 重錄。剩 UNIT×VFX 93（雙方真的在動，保留）。詳見 `docs/COORD_GUARD_FINDINGS.md` §8
- **新規則**：渲染／座標工作一次只開一條；重錄保真基準要附新舊差異圖並在獨立 commit 寫明；hook 要求渲染任務說明引用 `RenderSpec.ts`。
- 注意：排程／無人值守的執行不能 `start_session`，改用 `Agent`（Sonnet、`isolation: worktree`）。
- **狀態所有權 P4a～P6**（同批合併）：vitals API（`applyHeal`／`applyLethal`／`absorbWithShield`）、`movement/MotionCommands.ts`（`stopMovement`／`teleportTo`）、危害減速改純函式 `getHazardSpeedMult`（離開危害立即恢復，battle_frozen 因此重錄）、`physics.*` 累加器守門。**P7a 前提不成立**：嘲諷鎖定只在 `TargetingSystem.updateTarget`，拿掉 `CCManager` 的 `target.target = source` 會讓嘲諷失效，需改 `BTRegistry.HasTarget`（`tauntTimer > 0` 時重選目標）才能做；P7b、P8 未做。紀錄在 `docs/STATE_OWNERSHIP_DESIGN.md` §6。最終 verify:coords 振盪 65、br-soak 10/10。

### J. 2026-10-18 VFX 零件化收尾＋地形 T0～T1（已合併）
- **路線圖** `docs/VISUAL_ROADMAP.md`：§0 總順序（VFX V1～V7、障礙物 O0～O4、地形 T0～T5 都是渲染工作，串行）、§D 待決定。管線地圖與每輪紀錄在 `docs/VFX_PIPELINE_MAP.md`。
- **VFX**：150／150 技能只用零件（光束 6 樣式、HEAVEN_FALL、MANA_BURN、死亡碎裂、護盾火花、詠唱中斷、出場／待機等共用資產）。`PARTICLE_TRAITS`（constants.ts）是粒子後端的唯一來源，`tests/VFXBackend.test.ts` 棘輪只剩 ATMOSPHERE（天氣，T4）、BEAM、GENERIC_DEBUG。ProceduralPainter／GroundPainter 已刪，PROC／GROUND 型別只畫洋紅除錯點。探針 `tools/vfx/vfx-coverage.mjs`＋`vfx-coverage-report.mjs`；單張對照 `tools/vfx/fx-shot.mjs`。
- **保真 harness**：展示戰鬥在種子前就借用 `Math.random`，特效抽數一變鏡頭就偏；`render-fidelity.mjs` 載入後立即 `__resetSeed(1337)`。
- **CC 外觀**（子代理合併）：變羊是烘焙的羊、冰凍是六角冰塊（`PolymorphPainter`／`FrozenPainter`、`data/units/appearance/ccBody.ts`）。
- **障礙物素材**：已下載 CC0 的 KayKit Forest Nature／Dungeon Remastered／Medieval Hexagon 與 Kenney Nature Kit 到 `_asset_staging\assets3d\`（`docs/ASSET_LEDGER.md` §6），O1 Blender 管線尚未開始。
- **地形 T0**：`TERRAIN_SKIN.exposure`（每群系增益，烘焙最後乘上）＋`lumaBudget` 45～90；`terrain-contrast.mjs` 驗收預算。保真 5 地形＋battle_frozen 因此重錄（差異圖只落在地塊）。**T1**：三項已知缺陷都已不成立或已修，`tools/ui-e2e/biome-frames.mjs` 量各地圖真實幀間隔。
- 未決（使用者）：`.claude/worktrees/` 剩 11 個資料夾無法自動刪（權限），需手動刪；未合併分支 `20260328`、`experiment/unit-rig-skin-poc`；網格線樣式改動（路線圖 D2）。

### K. 2026-10-19 VFX V4～V7＋座標殘差（已 push，f72eb86）
- **V4 投射物**：`missile` 零件、單一表 `data/vfx/projectile_visuals.ts`、`ProjectilePartPainter`；修 `dipAmount` 從未傳入。**V5a**：舊粒子型別／貼花／舊貼圖死碼刪除。
- **V5b**：詠唱環／聖域／光點／能量柱、護盾（新 `prism` 零件）、危害（共用零件層 `data/vfx/parts/partLayer.ts`＋`vfxparts/PartLayerPainter.ts`，重力漩渦只畫中心格）、AOE 預警全部零件化；`VolumePainter`、`UnitFlightPainter`、`UnitAmbientPainter`（頭上藍框紅點）刪除。HUD：血條預烘焙 sprite、渲染路徑 0 個每幀 `shadowBlur`、量表顏色改讀 `STATUS_VISUALS`。格線疊層／縮圈／死亡繪製器的數字進常數。
- **回歸修正**：V5a 刪貼圖後危害與單位陰影畫成洋紅除錯方塊；`VFXFactory.getTexture` 改收封閉型別 `VFXTextureType`，不支援的名稱編譯不過。
- **座標**：屍體滑停在格界時腳下格滯後卡在舊格、被自己那格地塊蓋腳 → 靜止 `HEX_RELEASE_FRAMES` 幀後放開（每次靜止一次）。景深預言穩定錯序 pair-frames 1,727 → 668，閃爍振盪 53 → 57（`docs/COORD_GUARD_FINDINGS.md` §9）。
- **V6**：`fx-shot --scene=` 量亮底發白 → 加法零件群系增益 `VFX_BIOME_GAIN`、火焰本體一般混合；隕石落點影子；光束兩端光點。**V7**：`vfx-storm` 改真實入口、零件快取擠出統計、柔邊零件 1 倍烘焙；battle_frozen 一次性重錄（`359bc66`，附證據）。
- 細節：`docs/VFX_PIPELINE_MAP.md` §4.11～§4.15；README 的「視覺管線」段落已更新。
### L. 2026-10-19 晚 實機回饋＋奧義 U1（已 push）
- `perf:frames` 238 Hz：平穩 p99 16.7 ms、壓力 24.8 ms、展示 12.6 ms；零件快取 96 MB。冰／沙增益各提亮 10%，重力漩渦加強。
- **U1**：奧義序列對齊傷害幀（`VFXSequence.hitAt`＋`startDelay`）、打斷即取消、`scale` 真正套用（`Particle.fxScale`）、共用命中包 `FX_ULT_IMPACT_*`、參數 `ULT_SEQUENCE`。50 個奧義結構都修了；個別奧義美術細調可續做。細節 `docs/VFX_PIPELINE_MAP.md` §4.16。
- 保真 harness 固定地圖＋暖機；VOID／battle_frozen 重錄（`681e07e`，附證據）。
- 清理：`.claude/worktrees/` 已清、本地分支 `20260328`／`experiment/unit-rig-skin-poc` 已刪（遠端仍在）。
- 下一步：照 `docs/VISUAL_ROADMAP.md` §0 跑 O1～O4、T2～T5（熔岩液面、草地擺動等網格上特效仍是程式繪製，屬 T2～T3）。
### M. 2026-10-19 深夜 障礙物 O1～O4＋地形 T2～T5（已 push）
- 障礙物預渲染（Blender 腳本在 `tools/assets/blender/`，素材在 `_asset_staging/assets3d/`）、熔岩液面重繪（影格表 `LoopSheet`）、草叢與地表裝飾、落差描邊降對比、天氣零件化（ATMOSPHERE 與看板路徑刪除）。細節 `docs/VFX_PIPELINE_MAP.md` §4.17。
- 保真重錄兩次（`ad64afd`、`f312187`，證據在 `tools/ui-e2e/out/fidelity_o2_evidence.png`、`fidelity_t2_evidence.png`）。
- 後續（同晚）：O3 障礙物動態（樹風擺、冰晶星芒、黑曜柱發光；後兩者用疊層，影格表版會多 3～5 ms p99）、崖邊垂草／積雪簷／熔岩發光邊、森林霧氣＋光柱、虛空紫霧、熔岩熱浪（`docs/VFX_PIPELINE_MAP.md` §4.18，保真 `516b22e`）。地形變體 4→8 刻意不做（地塊快取翻倍，裝飾已提供變化）。

### N. 2026-10-19 深夜 狀態所有權 P7b～P10（已 push c2c0bfc）
- P7a（嘲諷鎖定只在 TargetingSystem）其實 10/18 已合併；這次補完 P7b（施法中的 `aiState` 改推導，`engine/core/AgentDerived.ts`）、P9（技能槽改走 `SET_AGENT_SKILL`、`reset()` 補齊、刪 `activeCCVFX`）、P10（開戰準備與 `escapeCooldown` 移出 facade）。細節 `docs/STATE_OWNERSHIP_DESIGN.md` §8。剩 P11／P12（可選，機械性搬移）。

### O. 2026-10-19 詠唱法陣＋鋸齒（289b3a8 已 push；紋章補漏 b8405ea、太陽八芒星 072ff2c）
- 詠唱光環改 `magicCircle` 零件（模糊光暈＋細芯、慢轉、screen），AOE 範圍格／區域波紋／縮圈預警改 `SoftTile` 柔光格，`ring` 光暈模糊；主畫布 `imageSmoothingQuality` high＋裝置像素對齊（RenderSpec §3）。保真 4 張重錄附證據。補漏：技能紋章 `sigil` 與詠唱中斷改同一套柔光畫法（`ring` 加 `soft` 選項）；太陽紋章改八芒星（舊版刻度＋放射線像一堆柱子），工具 `tools/vfx/sigil-dump.mjs`。細節 `docs/VFX_PIPELINE_MAP.md` §4.19。

### P. 2026-10-19 夜 實機回饋第二輪（已 push）
- 遠端只留 `main`：`20260328`、`experiment/unit-rig-skin-poc` 各留本地 tag `archive/*`，`feat/procedural-material-upgrade` 已合併。
- 觀賞模式設定 TAB 閃爍、按不到：`TabButton` 宣告在 render 內，每次重繪重建（每秒 10 次）；移到模組層（`57ab9b7`）。新工具 `tools/ui-e2e/ui-remount-audit.mjs`。
- 障礙物：黑曜柱改粗柱斷頂＋下半部 Voronoi 岩漿裂縫＋底部熔岩帶；虛空圖 WALL 改符文基座＋懸浮暗紫晶碑（`1472aad`），發光取色依類型 `OBSTACLE_SPRITE.GLOW_KEYS`。保真 VOID／MAGMA 重錄（`3f25d11`，證據 `tools/ui-e2e/out/fidelity_obs2_evidence.png`）。
- 縮圈墜落動畫：純繪製（`data/units/appearance/fallMotion.ts`，`UNIT_BODY_MOTION.fall*`），翻滾縮小淡出，墜落中不畫血條與狀態（`25e4485`）。
- ECS-lite 評估：`docs/ECS_LITE_ASSESSMENT.md`（建議 S1 狀態效果資料化優先）。
- 越跑越糊：畫質治理器以 vsync 鎖住的幀間隔判斷降級，60 Hz 一律降到最低階且升階冷卻只增不減。改成刷新週期下限、解析度階層另設 `DOWN_RES_MS`、冷卻加倍會消退（`d733eda`）。粒子沒有累積。工具 `tools/ui-e2e/idle-quality-soak.mjs`。
- UI 巡檢第二輪：工具列子選單分段鈕、檢查器分頁在觸控裝置補到 44×44（D11），手機直向工具列讓開系統選單鈕（`UI_PIN.TOOLBAR_MARGIN_COMPACT`）；三種手機尺寸 0 問題（`031b9a3`）。使用者實機（iPhone 14 Plus）確認墜落動畫 OK。
- 已備：S1 提示詞 `docs/archive/STATUS_EFFECTS_AGENT_PROMPT.md`、BGM 候選 `docs/BGM_CANDIDATES.md`。
- 每張地圖戰鬥曲通道：`GAME_START` 帶 `sceneId`，`AudioSystem` 依 `SCENE_BATTLE_TRACK` 選曲（五圖各自的 TrackId，暫用 `battle_normal.ogg` 占位）；實機確認三場分別播對應曲目。

### Q. 2026-10-19 深夜 UI 批次＋ECS-lite S1 狀態效果資料化
- UI 批次（`200849c`、`0c1ff4d`，已 push）：展示模式左上舊齒輪移除（設定只從系統選單開）；結算畫面可開戰鬥紀錄（`WindowDef.visibleOnGameOver`、模式 `gameover`）；特效展示庫改讀現行資料（`data/vfx/parts/partGallery.ts` 實際烘焙縮圖＋登記表分組，刪 `vfx_library.ts`）；技能資料庫編輯改走 `UPDATE_SKILL`（可改欄位 `data/ui/skillEditor.ts`，選單只列 `VFX_REGISTRY`／`PROJECTILE_VISUALS` 的鍵）；展示標題卡 `UI_Z.SHOWCASE` 35 降到視窗層下、文字改英文（`START SIMULATION`，工具腳本同步）。
- S1（Gemini 執行，`7dea6ee`～`9971b68`，主代理審查後合併）：21 個平行狀態欄位收成 `agent.effects`（13 槽，`types.ts` `EffectKind`／`EffectSlot`、`engine/core/Effects.ts`、規則表 `data/status/effect_defs.ts` 的極性／硬控／施加清洗），`ControlSystem` 遞減改統一迴圈，`AgentOwnership` 加 `effects`；`tests/EffectFieldsRatchet.test.ts` 鎖舊欄位 0 次。審查：極性與硬控清單與舊陣列逐項一致（STASIS 不是 ccType，改列 DEBUFF 無影響）、到期副作用相對順序不變。驗證：614 測試、保真 6/6 通過、實戰 40 秒各槽位寫入／遞減正常、0 頁面錯誤。報告 `docs/STATUS_EFFECTS_REPORT.md`。
- 效能退步修正（`c08bcd3`）：使用者 239 Hz 主螢幕 `perf:frames` 一般戰鬥 p99 75 ms、特效壓力 142 ms。CPU 取樣顯示主執行緒一半閒置、耗時在原生 `drawImage`／`restore`；A/B（固定種子展示戰鬥 2560×1440）證實是 §O 加的每幀 `imageSmoothingQuality` high（medium 一樣慢，來源是離屏畫布，每次 drawImage 重算濾波）。每幀繪製改回 low、一次性烘焙維持 high；保真 6/6 未重錄。修正後中位數／p99：一般 4.3／16.7、壓力 8.2／16.7、展示 4.2／16.7 ms，平均約 145 FPS。
- ECS-lite S2＋S3 表現層分離（Gemini 執行 `da0dea5`～`d24d4cb`，主代理審查後合併）：特效、事件視覺、單位提交、HUD、動畫推導、鏡頭／導播、DesignExporter 搬到 `engine/presentation/`，`GridCache` 搬 `engine/renderers/grid/`，`GridSystem` 只留查詢（點格快取由 renderer 注入 `HexSpatialLookup`）；`triggerHitFlash`／`triggerHitShake` 移到 `engine/core/ViewCommands.ts`；`visualStatus`／`hitFlashTimer`／`visualOffset` 收進 `agent.view`（`animState`、`trailHistory` 有模擬端寫入者，留原處）。`tests/LayerBoundary.test.ts`：模擬端 → 表現端 import 36 → 0（只准 0）。驗證：619 測試、保真與 main 數值完全相同、e2e:ui 全過。報告 `docs/PRESENTATION_LAYER_REPORT.md`。
- e2e 樣式快照修正（`63c4808`）：UI 批次移除左上齒輪後快照仍找它（那批 push 前沒跑 e2e:ui）；改從系統選單開，基準只刪該鍵。
- 展示模式戰鬥結束／換圖卡頓（`f5e33f0`）：長幀對齊 CPU 取樣，全部是地形 `bakeBlock`（2560×1440 每塊 4～9 ms）。烘焙預算原本按「16 ms 時間窗」重置，一幀內烘到一半就過期重置，從來擋不住長幀；改為每幀（`TerrainRenderer.beginFrame`）。縮圈塌陷改了鄰格邊緣遮罩→新鍵無級距可借 → 超預算時借同一格上一次的 sprite。換圖 IN／OUT 期間無可借用者延後一幀（`TRANSITION_BAKE_BUDGET_MS` 12）。展示探針 3 次：無 > 40 ms 的地形長幀（原 300／660 ms）；保真數值不變。探針在 `tools/ui-e2e/out/_scratch_terrain_stats.mjs`、`_scratch_longframe.mjs`。
- ECS-lite S4 常數拆檔（Gemini 執行 `b591451`～`649cd8b`，主代理審查後合併）：`constants.ts` 1,447 行拆成 `constants/` 10 個領域檔，`constants.ts` 只剩轉發，185 個 import 端不變；`tests/ConstantsBarrel.test.ts`＋`tests/constants-snapshot.json` 鎖住 86 個匯出名稱與值。審查：舊檔每一行都在新檔（多重集合比對），只漏一段 `UNIT_SHADOW` 說明註解（已補回 `4a8b137`）；保真與 br-soak 與改前相同。`AGENTS.md`／`CLAUDE.md`／`METHODOLOGY.md` 改指向 `constants/*.ts`。報告 `docs/CONSTANTS_SPLIT_REPORT.md`。
- BGM：五張地圖專屬戰鬥曲＋紅方勝利曲換成 Orcs Victorious（舊的變調版 `victory_red.ogg` 刪除）。CC0 四首、CC-BY 兩首（熔岩 Wolfgang_ 4.0、沙漠 Hitctrl 3.0，已致謝）。OpenGameArt 網站故障，頁面資訊取 Wayback 快照、檔案直接下載靜態路徑。響度 −11 LUFS、Vorbis q2，BGM 總量 14.05 MB（上限 15 MB）。
- 技能正確性修正＋三種新效果（Gemini 執行 `68f9e87`～`5b959a6`，主代理審查後合併）：`Skill.ccSelf`／`ccSelf2`（每次施放只對施法者套用一次，取代「增益打到敵人就轉給自己」）；新效果 `HASTE`（移速與冷卻遞減 ×(1+v%)）、`REFLECT`（受敵方技能直接傷害後反彈真實傷害，不連鎖、不含 DOT）、`LIFESTEAL`（與技能 VAMP 相加），上限 `EFFECT_LIMITS`；資料照表修正（稜鏡反射、尖刺防禦、疾風祝禱、嗜血狂熱、惡魔降臨、猩紅血月、神聖干涉改真無敵、3 個描述），42 個技能補 `element`（新增 3 火、4 虛空會生成危害區）。`tests/SkillDataIntegrity.test.ts` 違規 56 → 0。審查：保真 6/6 與 main 數值相同（`battle_frozen` 未變，不需重錄）；實戰 3 輪各 40 秒三種新效果都有觸發、0 頁面錯誤。報告 `docs/SKILL_FIX_REPORT.md`。使用者實機聽過新 BGM，全部 OK。
- 文件與檔頭清理（使用者 10/20 要求）：已完成的 Gemini 提示詞 5 份與被取代的稽核／設計文件 7 份移到 `docs/archive/`，連結同步更新；`STATE_OWNERSHIP_DESIGN`、`ECS_LITE_ASSESSMENT`、`VFX_PIPELINE_MAP` 開頭加「現況」；`AGENTS.md` 補模擬／表現層邊界、`agent.effects`、`agent.view` 規則與目錄樹，README 目錄樹改成 S2 後的樣子；程式註解的 `constants.ts 的 X` 改指 `constants/<領域>.ts`（19 行），舊欄位名與已刪類別的註解修正。稽核腳本：路徑存在性＋舊識別字＋檔頭類別名。
- 檔頭瘦身（主代理親自做，`b63f1da`）：71 個方框檔頭刪掉「上游／下游」、呼叫端清單、實作位置清單與過時的 tick 順序，只留職責＋不變式（−162 行，只改註解）；測試檔頭不再指向提示詞文件。
- 技能平衡輪（Gemini 執行 `99d0531`～`ccaf42b`，主代理審查後合併）：150 個技能改了 90 個，全部只動數值欄位（以模組載入逐欄比對 main，非數值變動 0）；紅方普攻／主動／奧義的威力、射程、詠唱整體上調，藍法與部分藍奧義下修。主代理重跑標準量測（各 1000 場 seed 1）：藍方勝率一般 48.4%、交換 51.7%、合併 50.0%，p50 17.3 s，高頻技能勝率差超標 0 筆，同職業紅藍輸出差最大 −22.9%（法師）。`battle_frozen` 因戰鬥軌跡不同重錄（`2829472`，差異集中在單位／浮字／特效，5 張地形照舊）。工具：`npm run balance:sim`／`balance:report`（`tools/balance/`），持續傷害記錄 `effects.DOT.sourceId` 供歸屬統計。報告 `docs/BALANCE_REPORT.md`、基準 `docs/BALANCE_BASELINE.md`。
- 文件防過時（10/20）：刪除 `docs/archive/`（45 份）與已完成輪次的提示詞／報告 22 份，程式註解與文件裡的引用改寫或拿掉；新增 `tests/DocDrift.test.ts`：文件與註解裡的 repo 路徑、md 相對連結、方框檔頭第一行的名稱都必須存在，已移除的狀態欄位名（`tests/legacyEffectFields.ts`，與 `EffectFieldsRatchet` 共用）不得出現在註解與文件（WORKLOG 為歷史，不檢查）。順手修：`worker.md` 的 Facade 路徑、`types.ts` 效果槽位註解、兩個檔頭名稱（`FACTION_SKINS`、`GameRenderer`）。保留：`MOBILE_UI_AUDIT`（仍有未修項）、`STATE_OWNERSHIP_DESIGN`、`COORD_GUARD_FINDINGS`、`DEPTH_ORDER_FINDINGS`、`PERF_LIFECYCLE_FINDINGS`（程式註解引用的理由）。

### R. 2026-10-20 合約分層（Harness² 方法移植，雲端工作階段 `claude/funny-cori-xqw4jq`）
- 研究 `google-research/harness2`（任務層 Propose–Probe–Compose、經驗層反思庫、8 種 harness 元件與成本排序），只移植方法，不裝框架（DECISIONS §4）。
- 新增 skill 4 個（`.claude/skills/`）：`render-verify`、`rebaseline-fidelity`、`agent-prompt`（INV／DOM 分段、寫查證過的事實、提示詞範本）、`review-round`（每個改動一行 kept／revised／dropped＋證據、收尾、合約效果表）；METHODOLOGY §3 的流程搬進 skill，CLAUDE.md 加觸發表。
- hook（`tools/hooks/agent-guardrails.mjs`）：改到渲染／生命週期檔案時每個工作階段提醒一次實跑（新增 PostToolUse）。主代理審查時改成不卡自動長鏈：雲端版本的「push／main 上 merge／重錄基準一律跳確認」改為只有破壞性 push（強推、`--tags`／`--all`、刪分支）跳確認，重錄基準改成 PostToolUse 事後提醒取證清單；`merge\b` 會誤攔 `git merge-tree`／`merge-base` 也一併消失；唯讀子代理（explorer／reviewer）不再因提到排序鍵、閃爍而被要求寫 RenderSpec。
- 新增 `tools/ui-e2e/runtime-smoke.mjs`：真實 rAF 跑一場戰鬥，檢查 0 頁面錯誤、有單位、`battleTime` 前進、畫布有變（抓凍結畫面）；雲端 Chromium 實跑通過。
- 新增 `tests/HarnessContract.test.ts`（skill 觸發句、子代理模型、hook 腳本存在、hook 判定 7 組情境）；`DocDrift` 加掃 `.claude/skills`。
- 長指令觀測與重試（10/21）：Gemini 兩度無限等待已結束的指令（2 小時、70 分鐘；IDE 收不到開 vite／瀏覽器指令的完成通知）。新增 `tools/agent/run.mjs`：前景包裝長指令，log 最後一行 `EXIT=<代碼>`＋`status.json`（含心跳），逾時結束自己的子程序樹（回 124），`--check <名稱>` 印狀態與下一步；`AGENTS.md` §7 加逾時表與「卡住就 --check、同一步兩次失敗就記報告跳下一個任務」；`agent-prompt` 範本同步。`tests/AgentRunner.test.ts` 驗證成功／失敗／逾時殺孫程序／--check。
- 奧義規格化（Gemini UA 與 UA6，主代理審查後合併 `3061fbc`）：見 `docs/VFX_PIPELINE_MAP.md` §4.20。審查決定：kept → 色彩改動（依據：技能 `element`）、`mb_u2` 專屬配方（依據：原與 `rb_u1` 共用同一配方）；revised → 舊 C6（依據：總表上全場奧義貼地半徑 550～720 px 蓋滿畫面），改成上限＋STORM 散布（UA6），使用者否決命中時的範圍格閃光（詠唱預警已足、瞬發奧義看到也無用）。驗證：657 項測試、保真 6/6、perf 斷言、smoke 全過。
- 奧義有感（Gemini UF，主代理審查後合併 `c7df349`）：見 `docs/VFX_PIPELINE_MAP.md` §4.21。審查修正 `e211b83`：聚光重抽震動亂數（改沿用主畫布變換）、橫幅漸層 `as unknown as` 型別造假、`typeof engine.isValid` 防禦式寫法（測試假引擎補 `isValid`）。驗證：673 項測試、保真 6/6（與 UF0 相同）、perf 斷言、smoke、`--feel` 全畫面圖。
- 實作代理分段等待（10/21）：UA6 在 10 秒的 smoke 之後停了 6.5 小時（IDE 把工具呼叫轉背景、代理交出回合）→ `run.mjs --detach／--wait`（`2af6435`）；UF 時發現 IDE 終端機的 Job 會在指令返回時收掉 detached 子程序（狀態永遠 starting，`--wait` 呼叫 30 次）→ Windows 改經 WMI `Win32_Process.Create` 啟動（父程序 WmiPrvSE，不在 Job 內），starting 超過 10 秒回報 `STATE=LOST` 並給前景改跑指令（`d4345e5`）。
- 奧義回饋（10/21，主代理，`85d01c2`）：詠唱暗場＋聚光移除——奧義詠唱只有 0.1～2 秒，來不及聚焦，只看到畫面亮暗快速交替（VRR OLED 上像閃爍），實作在 `c7df349` 可取回；規則改為詠唱短於 5 秒不做全畫面亮度變化（ART_SPEC §6、RenderSpec §11）。使用者最喜歡的 `mb_u1` 黑洞、`rr_u2` 核彈依 `6927b68` 之前的舊版構圖做回（VFX_PIPELINE_MAP §4.21），UltSpec C1～C8 0 新違規；`ult-sheet --feel` 加 `--ids`／`--times`。
- 背景管線現代化（Gemini BG，主代理審查後合併 `f887910`）：參數集中 `BACKGROUND_FX`／`BACKGROUND_COLORS`、每幀 0 次建漸層（快取）、星星大小亮度改雜湊、靜態層依 dpr 烘焙、品質階層（Tier 2 減半、Tier 3 只畫靜態層）、`tests/BackgroundRenderer.test.ts`。審查決定（`2f8c3c7`）：revised → 光點改回 `arc`（依據：拆解探針，16px sprite 縮放 `drawImage` 每次背景多約 0.08 ms，是成本變 2～4 倍的主因）；revised → 地平線光暈改成目的矩形固定、縮放取樣範圍（依據：整張縮放在脈動縮小時兩側露出硬邊）。bg-probe 開視窗 2560×1440 每次背景（main／Gemini 版／修完）：VOID 0.033／0.089／0.033、FOREST 0.033／0.122／0.033、ICE 0.089／0.189／0.089、MAGMA 0.022／0.089／0.022、DESERT 0.044／0.100／0.033。保真 6/6 PASS；`battle_frozen` 0→0.308 是星星不再耗用 `Math.random`、保真 harness 的亂數序列位移，未重錄。

  | 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
  | :-- | :-- | :-- |
  | `AGENTS.md` §7＋`run.mjs --detach／--wait`（WMI 啟動） | 40 分鐘跑完約 30 個長指令，0 次 LOST、0 次卡住等待（`tools/ui-e2e/out/agent-logs/*-bg*`） | helped |
  | 提示詞的文字停下條件（保真變差就停、bg-probe 不得高於改前） | BG3／BG4 保真變差、bg-probe 變 2～4 倍仍繼續，報告寫「無遺留」 | no effect |

- 近戰攻擊與受擊特效（Gemini MF，主代理審查修正後合併 3c9d06f）：見 docs/VFX_PIPELINE_MAP.md §4.22、報告 docs/MELEE_FX_REPORT.md。18 招近戰普攻補齊目標處揮擊（FX_SWING_* 刀弧／下壓重擊／尖端閃光，取代 8 招空序列與直線光束 SLASH_CONNECT），7 招近戰主動技新增專屬命中包（data/vfx/registry/melee_parts.ts），	ests/MeleeFxSpec.test.ts M1～M4 違規 32 → 0。審查修正（3dbd265）：revised → 還原 SkillSequences.ts 主動技區段並將 7 招專屬特效掛回 ACTIVE_VISUALS[id].impactFx（依據：SkillExecutor.ts:234 的 ownHit 規則使無投射物主動技在 HIT_FX 只播陣營預設小打擊、不播 isualHitEffect；MF4 誤以為會疊兩次而全域去重，導致 7 招新特效實機完全沒播、另有 24 招主動技主特效消失，也是 battle_frozen 0.50% FAIL 的根因）；revised → MeleeFxSpec M3 加驗實機可達、M4 改比對 HIT_FX 實際播放特效、補無投射物主動技 impactFx 回歸測試；revised → sr_a3 治療圖騰紋章與液滴改 ASH_POISON。驗證：685 項測試、保真 6/6 PASS（battle_frozen 回到 0.305／0.32%，不需重錄）、perf 護欄、smoke、重拍 melee_after.png。
- 實機驗收批次（10/22，使用者確認）：近戰特效、勝利音樂、背景管線、平衡輪、導播鏡頭抖動、單一格閃爍共 6 項實機確認 OK（刪除 docs/MELEE_FX_REPORT.md、docs/BALANCE_REPORT.md、docs/ULT_FEEL_REPORT.md）；技能新效果實機可用（「戰場有點混亂，不過暫時先這樣」記進 HANDOFF §4）；奧義回饋「視覺還是太弱，原版的體積感很強，現在都太虛化」排入 HANDOFF §2「奧義體積感強化」；3 個暫緩的奧義 C1 違規併入「位移技能軌跡」輪（docs/DASH_MOTION_AGENT_PROMPT.md）一起清零。
- 位移技能軌跡＋近戰前衝＋奧義 C1 歸零（Gemini DM，主代理審查修正後合併 `7315658`）：報告 `docs/DASH_MOTION_REPORT.md`。`tr_u3`／`wr_u3`／`wb_u5` 詠唱調至 0.3 s 清零 `tests/ult-spec.baseline.json` C1；`MotionCommands.dashTo` 寫入朝目標爆發初速（`DASH_BURST_SPEED: 380`）與上下坡高度差補償，下坡給予起跳初速（`DASH_HOP_VZ: 140`），`SkillExecutor` 突進前由 `PhysicsSystem.recordTrailPoint` 記錄殘影起點；近戰單體與前踏主動技呼叫 `MotionCommands.lungeToward`（`MELEE_LUNGE_OFFSET_PX: 14`、`MELEE_LUNGE_SPEED: 220`）。審查修正（`dc56395`）：revised → `PhysicsEngine.stepPhysics` 下坡高度差吸收量改依安全落速上限（`FALL_DAMAGE_THRESHOLD * 0.85`）封頂（依據：6 層 144 px 高崖下衝時 `z += 144` 若全數進入自由落體，落地 `vz = -479.8` 會自摔扣 168 HP；封頂後高崖下衝仍走拋物線且自傷為 0），並同步更新 `RenderSpec.ts` §3 與 §10。驗證：696 項測試、保真 6/6 PASS（`battle_frozen` 0.305／0.32%，不需重錄）、perf 護欄、smoke 全過。
- 行為樹優化與技能強度重調（Gemini BT，主代理審查修正後合併 `2405b6b`）：報告 `docs/BT_OPT_REPORT.md`。消除 4 類 AI 行為異常（非施法期間友軍目標殘留 `2040 -> 0` ticks、自身中心 PBAOE 空放 `11 -> 0` 次、對 `>=95%` HP 友軍空補與自殘補自己 `15 -> 0` 次、遠距空開短效自身增益），並同步重調法師／戰士等技能數值。審查修正（`c2d70aa`）：revised → `ChaseTarget(slot < 2)` 對非敵對技能改回傳 `FAILURE`（依據：滿血時治療／增益技能落入 `ChaseTarget` 對敵走位回傳 `SUCCESS` 會吞掉 Tick、阻斷輔助放普攻，或讓 `sr_a3` 治療圖騰衝入敵陣 2 格）；revised → `forceAiUpdate = true` 由純幾何查詢 `TargetingSystem.getImpactArea` 移至施法完成／中斷唯一收尾入口 `CastingEngine.resetCaster`；dropped → 移除 `sr_a3` 允許在滿血友軍旁空放的特例硬編碼；revised → 微調 `mb_u1`／`mb_u5` 威力使 2000 場對稱模擬 6 項平衡指標全數 PASS（藍方勝率一般 46.6%、交換 48.8%、合併 47.7%，p50 16.9 s，高頻技能勝率差超標 0 筆、同職業紅藍差最大 12.3%）。`battle_frozen` 因選標與傷害浮字改變重錄（`57e5089`，5 張地形 0 差異）。驗證：707 項測試、保真 6/6 PASS、smoke 全過。

### S. 2026-10-23～25 專案清理第一階段（`feat/project-cleanup` 合併進 main）

結論：清掉多餘的 export 和孤立模組，修了三個功能問題和座標排序；全庫逐檔語義審計沒有完成，未讀清冊和 SINK／VOID 轉入 HANDOFF。主代理是 Codex Argon／Astra 加 Gemini 3.8H，最後一段由 Claude 審查。

- **功能修正**：
  - F01 `d951930`：施法者死亡時取消還沒放完的施法序列。
  - F02 `fbe56ca`：單體技能序列鎖定目標的即時位置，因此重錄 `battle_frozen`（`b9622b3`，五地形 hash 不變）。
  - F03 `dd85241`：技能編輯器數值先暫存草稿，`UPDATE_SKILL` 加邊界驗證。
- **清理**：C01–C05（私有化型別、helper、查表常數，移除未用 export）、C02 退役 `GlowSpriteCache`（−218 行）、C03 移除 `tintStrength`；H01–H05 檔頭與文件對齊；AUDIT01 收斂四個 export、隔離測試障礙物。
- **座標（COORD-R1）**：
  - `96b5ea5`：depth oracle 改照 `ObstacleSprite` 取樣。
  - `8f7ef65`：排序距離改成未壓扁平面。
  - `cc056b0`（主審）：非對稱滯後——進入前格立即切換，原始格穩定不變才放開。
  - coord-guard 穩定錯序 19→7（只套 8f7ef65 時是 25），static 7→1。Gemini 報告的組別數字有誤，以 `docs/PROJECT_CLEANUP_COORD_R1_REVIEW.md` 為準。
- **合約**：Codex 派工表、hook 第 7 條強制 `--model`／`--effort`、專案 `.codex/config.toml`（`a2820d7`、`15a4e99`，合併 `cb15d46`）。Codex Sol／high 做跨模型審查，10 條意見採納 8 條。
- **收尾**：刪除已完成的提示詞（CLOSE02、COORD_R1、F01）與被取代的報告（A0、AUDIT01、C01–C05、CLOSE02、COORD_R1、F01–F03、H01–H05、V01）。保留清冊 CSV、COORD_R1_REVIEW、NEXT_PLAN、兩份 ULT 提示詞。後續再刪一批：A0 資料連同一次性產生工具 `tools/audit/cleanup-a0-inventory.mjs`、`MOBILE_UI_AUDIT.md`、`SKILL_NAMES.md`，以及本機分支 `feat/ult-volume`（`5fd0c8d`，UV1–UV4 沒合併）。未追蹤的舊提示詞與審查（27 份）移到 `C:\Git\_asset_staging\docs\archive-2026-10-25\`。`ULT_REDESIGN_PLAN.md` 因為兩份 ULT 提示詞會讀，改為進版控。
- **驗證**：lint、788 個測試、build、runtime-smoke、perf:guard（保真 6/6，`battle_frozen` 0.000）。

  | 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
  | :-- | :-- | :-- |
  | COORD_R1 提示詞的文字停下條件（「新錯序無法解釋則 B 未完成」） | Gemini 照樣交付，報告把 CORPSE×TERRAIN 4→15 寫成 5→1（`coord-r1-*/coord_guard.json`） | no effect（再次印證 METHODOLOGY §4 第 8 條） |
  | hook 第 7 條（Codex 呼叫必須寫模型與強度） | 合併前只有主代理手動呼叫，還沒攔過真實派工 | no effect（尚無樣本） |
  | Codex 跨模型審查 harness | 找出 3 個 hook 繞過方式和 skill 範本矛盾，Claude 自審沒抓到 | helped |

### T. 2026-10-25～26 奧義時序與視覺重製（ULT-T01 `feat/ult-timing` 合併 fb67049；ULT-V01 `feat/ult-visual` 合併 17cbacd，分支已 push）

結論：50 招奧義有效詠唱至少 1.5 秒，並全部重做成充能式的魔法構造體演出；實戰探針抓到並修掉兩個回歸；天降類改成詠唱結束就必中；粒子預算放寬到 630／1000。報告 `docs/ULT_VISUAL_CLAUDE_REPORT.md`，逐招設計 `docs/ULT_VISUAL_MATRIX.csv`。

- **ULT-T01**：`COMBAT_PARAM.ULT_MIN_CAST_SEC` 1.5，資料、技能編輯器、施法事件、讀條一致。
- **ULT-V01 視覺**：
  - 13 種構造體造型、`spiral` 零件、`PartAnim.rise` 高度關鍵影格。
  - 全 50 招 `charged`，資產從詠唱開始播。天降類的特效命中對齊真正的傷害時刻（`ultImpactDelay`）。
  - 共用命中包只給傷害技，另有單體版。
  - 美術方向：召喚物是半透明能量構造體，自然現象用粒子與煙（記憶 `ult-art-direction-magic-volume`）。
- **實戰探針** `tools/vfx/ult-battle-probe.mjs`：5 地圖 × 50 招時序與殘留、移動目標、同場多奧義、打斷、重置全部 PASS。
  - 修掉的回歸：單體技命中發射器留在目標舊位置（b49cf08，RenderSpec §4.1 新增「已生成粒子跟隨」）；打斷後仍在原命中時刻爆開（改成每次序列有編號 `seqRun`）。
- **玩法（使用者選 B，DECISIONS §5）**：天降類詠唱結束就必中，落點與目標在詠唱結束時記下（ab306eb）。
- **效能**：新工具 `tools/ui-e2e/perf-particle-budget.mjs`。預算 240／380 → 630／1000、物件池 350 → 1000，大範圍危害場生成爆發每幀每場最多 12 格（80a7d32）。8 招同時：略過特效 290 → 0，p95 12.3 → 12.2 ms、p99 15.8 → 19.3 ms。`perf:frames` 那次開在副螢幕無效，HANDOFF §2 待重跑。
- **驗證**：lint、811 個測試、build、runtime-smoke、perf:guard 全部通過；保真與 UI 基準沒有重錄。
- **收尾**：刪除 `ULT_TIMING_AGENT_PROMPT.md`、`ULT_VISUAL_CLAUDE_AGENT_PROMPT.md`，以及只有這兩份提示詞在讀的 `ULT_REDESIGN_PLAN.md`。

### U. 2026-10-26 雷射改投射物、手機記憶體兩輪（合併 3de15a0、d3c924a、7dd59d0）

結論：遠程光束只留給奧義；iPhone 長跑被系統回收分頁的主因找到並修掉，模擬 iPhone 版面的存活畫布由約 1.6 GB 降到約 0.4 GB。

- **雷射改投射物**（f98b875）：12 招普攻／主動技改成真投射物、6 種新飛行物外觀，tr_a5 改近身命中爆發；`tests/BeamUltOnly.test.ts` 把守；`battle_frozen` 依取證流程重錄（5a8fc24）。
- **GroundDrape 畫布池整理**（4a51934）：大範圍奧義把離屏畫布撐到 2048² 後從不釋放，佔 567 MB；改成每 120 幀整理（沒用到的釋放、過大的縮小）。同時粒子上限依品質階層縮放（`VFX_BUDGET.TIER_BUDGET_RATIOS`）。`perf-lifecycle-soak.mjs` 新增 `--device=iphone`。
- **單位圖集只留 0.5 倍**（39b1025）：選層級的縮放不含鏡頭與 DPR，永遠選 0.5，全尺寸、全尺寸白閃與 0.25 從未被畫到；拿掉後單位圖集 186 → 58 MB，原圖不再持有。保真全過、未重錄。
- **實機**：使用者回報 iPhone「應該沒事」；奧義觀感「先這樣」；雷射改投射物、近戰前衝、行為樹 OK；衝刺殘影太快看不清（HANDOFF B 線 R2）。
- **收尾**：刪除 `BT_OPT_REPORT.md`、`ULT_TIMING_REPORT.md`、`PROJECT_CLEANUP_NEXT_PLAN.md`（三個執行包都完成）。

### V. 2026-10-26 R1 特效零件快取依品質階層給上限（合併 7e3516d）

結論：桌機特效壓力情境的零件快取不再抖動（headless 探針第 2、3 輪擠出 79／5 → 0／0，工作集約 178 MiB）；手機與觸控裝置維持 96 MiB。

- Codex Sol／medium 在獨立 clone `C:\Git\_wt_r1` 實作：`VFX_PARTS.MAX_BYTES_BY_TIER`／`MAX_ENTRIES_BY_TIER`（桌機 224 MiB／576，階層 2／3 為 96 MiB／320）、探針 `tools/ui-e2e/part-cache-probe.mjs`。
- 主代理審查補修：品質階層開場是 0、跑順不降階，iPhone 會吃到桌機上限；新增 `isMemoryConstrainedDevice()`（`pointer: coarse`）與 `CONSTRAINED_MIN_LIMIT_TIER = 2`。
- 驗證：沙盒外完整 `npm test` 825 項、lint、build、runtime-smoke 通過；`perf:guard` 由 Codex 跑過（補修只影響觸控裝置）。
- **主螢幕 `perf:frames`（238 Hz，主代理自跑）**：`battle_vfx_storm` 三輪擠出 0／0／0（改前 151／150／100），最長幀 320.7 → 66.7 ms，1% low 19.1 → 35.8 FPS，median 8.4、p95 16.7 ms 不變；快取 167～184 MB。每輪重新載入頁面，約 240 次未命中都是冷啟動烘焙，剩下 45～67 ms 的長幀歸因同為 VFX Script，推測是冷烘，暫不處理。`battle_calm` 1% low 52.7、`showcase` 58 FPS。報告 `R1_PART_CACHE_REPORT.md` 已刪。
- 派工教訓：Codex workspace-write 沙盒連獨立 clone 的 `.git` 都唯讀，無法 commit，由主代理代為 commit；`AgentRunner.test.ts` 在沙盒內必失敗。`agent-prompt` skill 待更新。

### W. 2026-10-26 BAL-02 平衡重跑（合併 a4e8f47）

結論：天降必中與雷射改投射物後藍方掉到 45.7%，Gemini 3.8H 調 15 招數值後回到 49.9%（一般 49.3%／交換 50.4%），p50 17.4 秒，勝率差超標 0 招。

- 報告 `docs/BAL02_REPORT.md`（改前／改後表、15 招改動理由、§5.2 機制缺口建議）；BAL0 基準併入報告，`BAL02_BASELINE.md` 與提示詞已刪。
- 主代理審查：只改數值欄位、皆在幅度上限內；重跑標準量測與報告逐字一致；lint／824 項測試／build 通過。
- `battle_frozen` 依取證流程重錄（a2ca5e9，先合入 main 的 R1 再重錄）：單位、血條、浮字、特效與導播鏡頭次像素平移；5 張地形 0 重錄、全過。
- 合約：`agent-prompt` skill 的 Codex 段改為「獨立 clone＋複製 node_modules、沙盒內不 commit、測試排除 AgentRunner」（R1 三次派工卡在沙盒寫入與 `.git` 唯讀）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| BAL02 提示詞把標準量測固定成指令＋「與背景數字 ±0.5% 不一致就停」 | Gemini BAL0 重現 44.0／47.4，主代理重跑最終數字逐字一致 | helped |

### X. 2026-10-27 R2 衝刺殘影停留（合併 53f2901）

結論：衝刺殘影原本只在速度 > 300 px/s 時畫，衝刺 0.13 秒內就減速，殘影一閃即逝；改成高速結束後留在路徑上 0.3 秒淡出，可見時間 0.20 → 0.52 秒。

- `UnitFrameStore` 保存最後一組殘影的世界座標，依 `battleTime` 淡出（暫停不流逝）；軌跡峰值 ≥ `AFTERIMAGE.LINGER_MIN_PEAK_SPEED`（600 px/s，近戰前衝最高 540）才停留。走路、近戰前衝殘影維持 0。RenderSpec §10 同步。
- 探針 `tools/ui-e2e/dash-afterimage-probe.mjs`（wb_a2、wr_a3、mb_a3＋走路、前衝對照組）。
- 驗證：沙盒外完整 `npm test` 836 項、lint、build、runtime-smoke；Codex 跑 `perf:guard`（`battle_frozen` 0.001，未重錄）、`verify:coords` 通過。
- 派工：第一版提示詞把 `rb_a4`（冰霜陷阱）誤列為衝刺技能，Codex 照停下條件停下；以 `--resume-last` 更正後完成。`DASH_MOTION_REPORT.md`、`R2_DASH_AFTERIMAGE_REPORT.md` 已刪。

### Y. 2026-10-27 獅心／灰燼 20 套 skin 正式整合（合併 fe7a9e5）

結論：兩陣營五職業男女 20 套動畫接進遊戲，女性啟用（男女各半），圖集依陣容載入、換隊釋放；模擬 iPhone soak 穩態與改前相同。

- GPT（Codex App）完成試烘焙審查後的整合（S0～S3：離線工具與 `art-source/faction-skins/`、0.5 倍出貨圖集＋manifest `atlasScale`、按陣容載入並行 2、離場釋放、殘影染色快取清除）。審圖用二進位檔（約 35 MB）沒有進 main。
- **記憶體根因**（主代理）：A→B→A 換隊探針顯示應用持有的畫布不累積（圖集固定 20 張約 58 MB），渲染程序卻每換一次隊多約 10 MB——`<img>` 解碼的點陣被瀏覽器依網址快取，20 套輪流上場就一直長。改成 `fetch → createImageBitmap`、烘完 `close()`（8e140f1）：6 輪換隊渲染程序 183→181 MB（原 204→326）；iPhone soak 穩態 2046.2 MB（main 2047.1、GPT 版 2209.6）。GPU 程序 560～830 MB 擺盪屬瀏覽器紋理快取，main 相同。
- **外觀契約**（使用者核准，af0fe0c）：`SHIELD_VISUAL.height` 80→82（圖集未就緒時的預設高度）；護盾範圍測試排除死亡動作（死亡單位不畫護盾）；頭頂容許 8／2→12 px（法師帽 +11.9、戰士坦克改髮型 −4.8；20 套平均與公式差 0.2 px）。
- 驗證：843 項測試、lint、build、smoke、`perf:guard` 通過；300 場模擬改前改後逐場一致（體型不消耗模擬亂數）；`battle_frozen` 取證重錄（ae7d9c1，只有單位圖案變）。
- 合約教訓：給 GPT 的提示詞寫目標＋硬限制，不細拆任務；提示詞要它 `rebase` 與 `AGENTS.md` 衝突，已改成「main 只新增文件就繼續」。提示詞與整合報告已刪。

### Z. 2026-10-27 R4 網格效果優先序（合併 b9bed4a）

結論：同一格的地面資訊只留一層完整填色（縮圈預警／背水一戰 > 詠唱預警 > 危害液面 > 狀態底色 > 縮圈染色／地塊光），次要層降透明或不畫；探針場景中疊兩層以上的格子 19 → 0。

- `engine/renderers/grid/GroundPriority.ts`：256 種旗標組合預先解析成倍率表，`GridRenderStrategy` 每幀唯一寫入逐格表（重用 typed array）；`GridOverlays`／`HazardPainter`／`ZoneRenderer` 只讀倍率。RenderSpec §12。
- 施法者腳下的 AOE 詠唱不再同時畫預警染色與 AOE 指示；詠唱預警改用施法者陣營色（原本全部用第一個施法者的技能色）。玩家射程只留邊線。
- 縮圈預警填色上限：設計稿 0.4 實測變土黃、警示感太弱，使用者看 0.75／0.55／0.40 三格對照後選 **0.55**（ced6b95）。
- 驗證：沙盒外完整 `npm test` 848 項、lint、build、smoke、`verify:coords`、perf A/B 通過；`battle_frozen` 取證重錄（1aec89b，只有預警／詠唱格變），5 張地形未重錄。
- 提示詞與報告已刪。

### AA. 2026-10-27 R3 屍體滑行排序：診斷後不修

- Codex（Sol／medium）只做 R3-0 量測與分類，沒有找到有證據支持、能把 CORPSE×VFX 減半的修法，照停下條件停止；主代理判定不修（DECISIONS §5 2026-10-27）。
- 預設參數下：全部振盪 84、CORPSE×VFX 24、static 1；`--order` 穩定錯序 42 段／196 pair-frames／wrongFrames 421。後者與 COORD-R1 的參數不同。改用 COORD-R1 參數（`--sink --flicker --order --seeds=2 --seedStart=1 --seconds=10 --orderSeconds=10 --biomes=FOREST,VOID,MAGMA --orderBiomes=FOREST,VOID,MAGMA`）在 9b39bde 重量：判定 726,262 pair-frames、穩定錯序 9 段（34）、wrongFrames 105、振盪 65（COORD-R1 cc056b0：701,554／7（23）／131／93）。CORPSE×TERRAIN 仍是同一具屍體的 6 段（20），另有 AURA×TERRAIN、TERRAIN×UNIT、HAZARD×UNIT 各 1 段（3～8 幀）。**沒有退步**，不派二分搜尋；`PROJECT_CLEANUP_COORD_R1_REVIEW.md` 已刪。

### AB. 2026-10-28 R5 手機模擬量測工具（合併 b652615）

結論：新增 `tools/ui-e2e/perf-mobile-emu.mjs`（iPhone 14 Pro 版面＋CDP CPU 降速、真實 rAF、品質階層不釘死），取代在手機上開 `?perf`。只新增工具，產品程式碼沒動。

- 第一份基準（合併 skin、R2、R4 之後，headless dev server）：4 倍 CPU 展示模式平均 64.7／1% low 13.2 FPS，5.4／7.5／28.7 秒降到階層 1／2／3；8 招奧義平均 75.3／1% low 11.6 FPS、全程階層 3。1 倍 CPU 全程階層 0（展示 215／58 FPS、奧義 185／43 FPS）。用法、限制與完整數字在 `docs/R5_MOBILE_EMU_REPORT.md`（保留作基準）。
- 只能模擬 CPU 與版面；GPU、WebKit、iOS 記憶體回收以實機為準。

### AC. 2026-10-28 累計擊殺播報（合併 d334abd）

結論：連殺音效改用 PVPSound 的 UT 播報語音，只放本機。新增「累計擊殺」：全場首殺 First Blood，個人第 2～6 殺依序 Killing Spree、Rampage、Dominating、Unstoppable、Godlike，7 殺以上 MASSACRE（`KILL_SPREE` 事件只有音效；畫面文字仍是 5 秒窗口的 DOUBLE～PENTA KILL，不出聲）。

- 音檔在 `public/assets/audio/local/Kill/kill_1～7.mp3`：Epic 版權、無散布授權，已 gitignore（測試檢查），不列 manifest，不得 commit、push 或部署（`ASSET_LEDGER.md` §7）。`CueDef.synth` 改為選填，沒有合成後備的 Cue 缺檔時靜音。
- 試過但放棄：程序化合成提示音（Codex 實作，使用者聽了不要）、Kokoro-82M 與 Chatterbox TTS（語氣平、會念錯）。兩個 PVPSound GitHub repo 都沒有授權條款，網路上說它是 CC-BY 的說法不涵蓋遊戲原聲。
- 參考：PVPSound 有兩套計數——Multi Kill（16 秒內，Double→Monster）與 Kill Streak（60 秒內，Killing Spree→Godlike），另有 Payback（90 秒內復仇）。我們的 `KILL_STREAK_WINDOW` 是 5 秒，戰棋節奏下可能偏短。
- 疊音修正（合併 36f20e9）：使用者實機聽到好幾句同時播。原因是全場每個單位都會播報，PVPSound 只算玩家本人的擊殺並排隊依序播。改成 `CueDef.exclusive` 互斥群組：播報同時只有一條，高階打斷低階、同階或低階丟掉（不補播）；新那條缺檔時不打斷。
- 開關（合併 c63286f）：音訊設定加「擊殺播報」開關，預設關閉（`AUDIO.DEFAULT_ANNOUNCER_ENABLED`），關閉時引擎丟掉 ANNOUNCER 群組並停掉正在播的。視窗用 HEAD 檢查 7 個本機檔的 content-type 都是音訊才顯示開關（dev server 對缺檔回 index.html），所以沒有本機檔的 clone 看不到。使用者實機聽過，2026-10-28 結案。

### AC. 2026-10-28 手機效能：CPU 歸因與後處理降階（合併 8191bbd）

- **歸因**：iPhone 版面、CPU 4 倍、有 GPU 的視窗模式錄 CPU profile（探針 `tools/ui-e2e/out/_scratch_cpuprof.mjs`，未進 repo）：主執行緒 99% 忙碌；地塊／網格 23～25%（`drawBlock` 10%）、瀏覽器原生 26～29%、其他渲染 17～20%、特效 12～13%、單位 6～9%、模擬 2%。降到品質階層 3 仍滿載，瓶頸是繪製呼叫數。headless 沒有 GPU 時 `drawImage` 會被軟體點陣化高估，歸因要用 headed。
- **地塊烘焙 Phase 2**：計畫擬好但使用者決定先放（HANDOFF §4）。
- **後處理降階**（9153f7b，主代理直接改）：轉場色差與戰鬥結束模糊＋灰階都要複製整張畫布再套 filter，品質階層 2／3 改成跳過，戰鬥結束只留壓暗（`RENDER_QUALITY.POST_FX_MAX_TIER = 1`）。866 項測試、保真全過；`perf:guard` 首跑 FOREST 顆粒 A/B 1.22 屬 vsync 雜訊，重跑兩次 1.00。手機模擬單次量測：展示 1% low 13.2 → 15.6 FPS，但奧義段（改動碰不到）同樣差了約 2.6 FPS，單次雜訊同量級，效果要多次取平均才能確認。

### AD. 2026-10-28 核心寶石藏到角色後面（合併 5acca84）

結論：新 skin 的投影中心落在 Q 版大頭的臉上，半透明寶石蓋住臉。投影成形後的核心改在角色之前畫（`UnitCorePainter` BEHIND 層，被角色擋住），光暈放大 `CORE_VISUAL.behindGlowScale` 1.6，施法與受擊（新 `hitGlow` 0.6 × hitFlashTimer 比例）時從輪廓邊緣透出；實體寶石（拖曳、幽靈、出生前）仍在 FRONT 層，出生期間兩層交叉淡入淡出。位置與 `getCoreAnchor` 不變（投射物起點改前改後相同）。主代理直接改（84b95e7）；866 項測試、smoke、`perf:guard` 全過（battle_frozen 0.194，未重錄）。沙漠地面上施法背光偏淡，主要靠腳下法陣辨識。

### AE. 2026-10-28 R6 近戰高低差規則 A＋縮放（合併 ef93c09）

結論：射程 1 的技能每差一層高度算一格距離（只能打同一層相鄰格），遠程保留高地加成；手動縮放不再被導播拉回，滾輪／雙指改乘法。

- 射程 SSOT `TargetingSystem.getEffectiveRange`：近戰回傳 `射程 − 層數`；射程顯示 `checkIsRange` 改呼叫同一函式（座標棘輪刪 1 筆）。原本高處近戰被高地加成到可砍 3 格外、低打高保底 1 的錯一併消失。
- 選目標：Codex 原本把「沒有同層可站鄰格／走不到」的敵人直接排除；使用者指出行為樹本來就靠追擊尋路與突進／拉取技能接近，主代理改成扣分（`COMBAT_PARAM.MELEE_UNREACHABLE_PENALTY` 1500），自己有可用的突進或拉取技能時不扣分，A* 只對暫列第一的候選跑。br-soak 10/10、0 次發呆。
- 縮放：`UI_SETTINGS.CAMERA_ZOOM`（0.4～3.0、導播 0.45～1.6、滾輪 1.15 倍／100 px）；引擎 `CameraSystem` 是唯一來源；雙擊／雙點或換戰鬥交回導播。
- 平衡（未調數值）：藍方 49.9% → 52.7%、p50 18 秒、超標 3 招 → HANDOFF A 的 BAL-03。
- 與 main 的核心顯示（§AD）、連殺播報合併後：879 項測試、lint、`perf:guard`、smoke 通過；`battle_frozen` 取證重錄（3358aac）。
- 派工：提示詞把 `tests/*.baseline.json` 整個列為受保護，棘輪要求刪除已修好的項目時 Codex 停下；規則改成「基準只准刪除不再出現的項目」。

### AF. 2026-10-28 BAL-03 近戰高低差規則後的平衡（合併 32ec5de）

結論：R6 近戰規則 A 讓藍方升到 52.7%、3 招法師奧義超標；GPT（Codex App，目標導向提示詞）調數值後藍方 51.1／53.0／合併 52.0%，p50 17.9 秒，超標 0 招，同職業差距最大 18.9%（治療）。主代理重跑標準量測逐字一致。

- 改動（只有數值，皆在 ±50% 內、射程不跨 1／2 線）：紅方近戰普攻約 10 招 power +25%；`mr_u3` power 620→900、cost 100→80；`mr_u5` 630→500；`mb_u3` cost 100→85；藍方一招主動技 cast 1.2→1.0、power 320→350；紅方治療 3 招 +20～33%。報告 `docs/BAL03_REPORT.md`（保留）。
- 驗證：lint、build、879 項測試（`AgentRunner` 時序測試在高負載下偶發失敗，單獨重跑 7/7）、保真 6 張全過（`battle_frozen` 0.000，不用重錄）、br-soak 由 GPT 跑 10/10。
- 合約效果：GPT 用目標導向提示詞一次跑完，沒有中途停下詢問；主代理誤把 R7 提示詞提交到它的分支，事先提醒後它保留了該提交。
- `BAL03_AGENT_PROMPT.md`、`R6_MELEE_ZOOM_REPORT.md` 已刪。

### AG. 2026-10-28 R7 大逃殺格界屍體閃爍（合併 6f83ce4）

結論：屍體擊飛滑行達到 `MAX_SLIDE` 後，舊算法每幀用隨時間變化的位移向量重新正規化，浮點末位誤差（約 1e-14 px）讓停在格界上的屍體腳下格在兩格之間交替；旁邊是塌落格時高度在 24 與 −286 之間來回，畫面閃爍。改成用固定初速方向直接求封頂終點（`deathMotion.ts`，6 行），封頂後腳下格切換 55 → 0、高度往上跳 15 → 0。

- GPT（Codex App）在獨立工作樹做；沒有用到已否決的修法（高度 clamp、排序鎖、速度過濾）。RenderSpec 與檔頭同步，新增 DeathMotion 測試要求封頂後每幀座標完全相同。
- **推擠飄移沒有重現**：隔離探針（真實 StackingResolver＋PhysicsEngine，四單位同格）被擠開的單位 0.5 秒內回到新格中心，屬正常過渡；沒改推擠程式，留待使用者提供實機情境（HANDOFF B）。
- 驗證：GPT 在 810dd50 跑全套（300 場逐場相同、座標各項不增加、br-soak 10/10、perf:guard）；主代理在合併 BAL-03 後的 main 補跑 300 場合併前後逐場相同、880 項測試、保真 6 張全過（`battle_frozen` 0.000）。`TerrainBlockCacheBudget` 測試偶發失敗一次，重跑皆過（HANDOFF B）。
- 合約效果：目標導向提示詞＋「300 場逐場不變」這條會失敗的硬限制，讓 GPT 在推擠沒有證據時沒有硬改。

### AH. 2026-10-29 OPT-01 第一批：死碼、部署閘門、工具清理、縮圈修正（合併 85d5708、edf2d71、55c76cd、1a2ba4d）
- 計畫在 `docs/OPTIMIZATION_PLAN.md`。O0 補完清查：Codex Luna 因環境沒有 `rg`、中文亂碼而沒有產出，改用 explorer 子代理（可達性、data 魔法數字、素材路徑）。
- O1（`973e337`，Codex Luna）：刪 `DUAL_STRIKE`、`VISUAL_SLASH`、5 個沒人呼叫的 `useEngineCommands` 輔助函式、`WindowId` 的 `skillDb`／`vfxMap`、多餘匯出、`VFXValidator` 的 `console.log`、`game.ts` 的 `as any`；knip 歸零。`PAUSE_GAME`／`RESUME_GAME` 有測試在用，保留。
- O2（`b14f940`）：`package-lock.json` 進版控；部署改 `npm ci`、Node 24，build 前跑 lint＋test。要 push 後才驗得到 CI。
- O3a（`d2983c9`）：刪 49 支沒有入口的一次性腳本（還原：`git checkout ab8e92c -- <path>`）；新增 `tests/ToolsReferenced.test.ts`。
- O4b（`1b85051`，Codex Sol）：ZoneSystem Z1 預警格每幀強制 AI 決策、Z2 `minRadius`≠1 時背水一戰壞掉、Z3 最終階段可能切斷地圖、Z4 自寫 LCG、Z6 魔法數字。batch-sim 200 場藍方 54.5%→55.0%、平均 20.6→20.5 秒；br-soak 20/20；新增 `tests/ZoneShrink.test.ts`。
- 合約效果：`worker` 子代理的 3 檔上限與 Facade 禁令讓它拒絕 12 檔的 O1（正確擋下，改派 Codex）；O4b 的「不准把勝率調回來」硬限制沒有被觸發（差異只有 0.5 個百分點）。

### AI. 2026-10-29 OPT-01 O4a 規則數值具名化（合併 432f6a8）
- Codex Sol：AI、戰鬥、狀態、地圖、移動、物理 29 檔的 189 個未命名數字搬進 `constants/`（新檔 `constants/ai.ts`；`DAMAGE_RULES` 等），只搬不改值。batch-sim 200 場 seed 1 改前兩次一致、改前改後 61,058 欄位一致。掃描器總數 1,216→1,027。
- 新增 `tests/MagicNumberBudget.test.ts`＋`tests/magic-number-budget.json`：每檔未命名數字只減不增。
- 順帶發現未改：`PhysicsEngine` 的 `isAirborne || z > 0.1` 後半看似多餘。

### AJ. 2026-10-29 OPT-01 O3b＋O5a 雜湊統一與詠唱預警對稱（合併 b763c56、O5a 見 git log）
- O3b：刪 `BAL03_REPORT`、`R5_MOBILE_EMU_REPORT`；清冊凍結；`npm run perf:mobile`；`game.ts` 的「危險決策」只在 `forceAiUpdate`（剛被預警叫醒）時記。
- O5a（Codex Sol）：`engine/math/hash.ts` 收容 8 份確定性亂數／雜湊；`tests/Hash.test.ts` 用舊程式碼的黃金值鎖住（Synth 連續 10 萬次相同）；`tests/NoLocalHash.test.ts` 擋 `engine/math` 以外的特徵常數。同環境 A/B 六張保真場景逐像素相同。
- Z5：詠唱預警不再假設玩家是藍方；`ActiveZone.isEnemy`→`team`，紅藍都用進度波紋＋施法者陣營色（與 `GroundPriority.castColorAt` 同源），刪 `ZONE_RENDER.ENEMY_*`。`battle_frozen` 只在預警遮罩內變動（22,750 px，遮罩外 0），保真仍 PASS，未重錄。
- 教訓（寫進 `render-verify`）：保真數字跨次執行會漂移，「畫面沒變」要用同環境 A/B 證明；第一次派工因為拿兩次執行比容差而白停兩輪。測試裡的 `git ls-files` 加 `-c safe.directory`（Codex 沙盒 clone 擁有者檢查）。

### AK. 2026-10-29 OPT-01 O5b 特效參數具名化
- Codex Sol：`PartBakers`／`PartSpec` → `data/vfx/parts/partConfig.ts`；`VFXFactory`、`UnitShatter`、`CombatVFXHandler`、`VFXPhysics`、`SequenceSystem`、`VFXSystem`、`ProjectileRenderer` → `constants/vfx.ts`。共 259 個（`PartBakers` 181→8）。零件總表 52 件 0 差異；六場景同環境 A/B 逐位元相同；perf:guard 通過。
- 第一次 A/B 探針在未改碼時 FOREST 就有 61 萬像素差異，Codex 正確停下；改用 O5a 證明穩定的腳本後通過。

### AL. 2026-10-29 OPT-01 O6 UI 顏色改用樣式代碼
- Codex Luna：components 9 檔＋`AnnouncerSystem` 的 85 個顏色字面值 → `data/ui/tokens.ts`（`UI_LITERAL_TOKENS`，`gen:tokens` 產生 `styles/tokens.css`）或 `constants/palette.ts`（`TEAM_COLORS` UI 強調色、`ANNOUNCER_TEXT_COLORS`）。e2e:ui 樣式基準 0 差異、未重錄。Tailwind 任意色 class 保留。
- `MagicNumberBudget` 測試加上 `tests/color-literal-budget.json`（顏色只減不增）。
- 第一次因沙盒 git 擁有者檢查直接停下；之後提示詞一律寫 `git -c safe.directory`（`agent-prompt` skill 已記）。

### AM. 2026-10-29 OPT-01 O5c 程序工廠、地形、HUD 參數具名化
- Codex Sol：`UIFactory`、`EnvironmentFactory`、`CoreFactory` 等程序工廠，`TerrainRenderer`／`TerrainLoopAtlas`／`ObstacleSpriteStore`／`TerrainBlockCache`、`NoiseLib`、`background`、`PostProcessor`、`tactical`、`hud`、`FrozenPainter` 共 347 個數字＋`UltWorldRenderer` 9 個顏色 → `constants/{terrain,render,units,hud,vfx}.ts`、`materialConfig`、`vfxPalette`。同環境 A/B 31 張（六場景＋五張地形全景＋20 張底座特寫）0 差異；perf:guard 通過。

### AN. 2026-10-29 OPT-01 O5d 音訊、導播、座標數學、data 函式
- Codex Sol：`Synth` 音色 → `data/audio/synthPatches.ts`；`AudioEngine`／`AudioSystem`、`DirectorSystem`、`AnimationSystem`、`VisualMath`、`TrajectoryMath`、`RenderList`、`RenderStats`、`useGameApp` 等 → `constants/*`；`SkillSequences`、`selectSpriteFrame` 函式內預設值 → 檔內具名物件。13 檔預算降到 0。
- 證據：`tests/SynthGolden.test.ts`（18 種音色，搬前寫好、搬後不改字通過）；六場景＋10 格導播序列同環境 A/B 0 差異；`verify:coords` 固定種子結果相同；perf:guard 通過。主代理把 `RenderSpec` 規格文字改成「實際數值（常數名）」。

### AO. 2026-10-29 OPT-01 O7 架構白皮書＋OPT-01 結案
- O7（Codex Sol）：`docs/ARCHITECTURE_WHITEPAPER.md` 依現行程式碼重寫（14 章、每條附出處、數值用 `{{常數路徑}}` 下載時代入）；`DesignExporter` 改用 `?raw` 載入，系統選單項目改名「下載架構白皮書」，一次下載白皮書＋`RenderSpec` 座標規格；`tests/WhitepaperDrift.test.ts`。刪掉舊版無法由程式碼支持的宣稱（PRODUCTION_READY、絕無轉型、背水一戰中者即死等）。
- **更正**：OPT-01 清查時說白皮書「2025-12-24 起沒有 UI 入口」是錯的——主代理只搜了 `components/`、`hooks/`，漏掉根目錄 `App.tsx:84`（`onDownloadSpec={actions.downloadSpec}` → `SystemMenu`「匯出設計規格」）。功能一直可用；O7 沿用並改善，無損失。之後清查入口要含根目錄 `App.tsx`、`index.tsx`。
- `tools/ui-e2e/windows.e2e.mjs`「DRAFT bodyType」寫死 `MALE`，10-27 男女各半後約一半機率失敗；改成只檢查 `MALE`／`FEMALE`。
- **OPT-01 總結**（2026-10-28～29，O0～O7）：未命名數字 1,231→115、顏色字面值 135→49（`MagicNumberBudget`、`color-literal-budget` 只減不增）；8 份雜湊統一到 `engine/math/hash.ts`（`NoLocalHash`）；刪 49 支無入口腳本（`ToolsReferenced`）；knip 歸零並列入驗收；部署前跑 lint＋test（lockfile 進版控）；縮圈兩個行為 bug（Z1 每幀強制 AI、Z2 背水一戰在 minRadius≠1 時壞掉）與最終階段切斷地圖；詠唱預警紅藍對稱；白皮書重寫。所有「只搬不改值」的輪次都以 batch-sim 逐欄位相同、黃金值測試或同環境 A/B 逐像素相同證明。
- 合約效果：「同環境 A/B」取代「和上次數字比容差」後，O5b～O5d 三輪一次過；`git -c safe.directory` 寫進提示詞後沒有再卡沙盒。`worker` 子代理的 3 檔上限正確擋下 12 檔任務。

### AP. 2026-10-29 收尾、實機問答與修正（Codex 週額度剩 4%，改用 Sonnet 子代理）
- 合約：派工表加「Codex 不足 → general-purpose Sonnet 子代理＋獨立 clone」；HANDOFF §1 不再記 commit 快照，`review-round` 收尾要逐行重讀 §1（§1 停在 10-26 三天的根因）；AGENTS 補 `pushEvent` 佇列與 VFX 零件參數位置；CLAUDE.md 單一寫入者改成「單一擁有者或 domain 模組組」。
- `Agent` 回到純資料：`saveState`／`reset` 移到 `engine/core/AgentLifecycle.ts`；刪重複的 `PAUSE_GAME`／`RESUME_GAME`（遊戲暫停走 `START_GAME`／`STOP_GAME`）；`TerrainBlockCacheBudget` 偶發失敗根因是沒固定時鐘（卡頓 ≥4 ms 超過烘焙預算），已固定。
- 單位 manifest 508 KB→142 KB（緊湊 JSON，內容逐項相同）。
- 近戰攻擊格（見 HANDOFF §2 B）、轉場不閃＋圖集預載＋不借上一張地圖地塊、詠唱頭光 0.85→0.28、衝刺殘影加強；`battle_frozen` 因近戰走位改變重錄一次（取證 `tools/ui-e2e/out/battle_frozen_old_new_diff.png`，地形 5 張未動）。
- **事故**：移除子代理工作樹時 `git worktree remove --force` 順著 `node_modules` junction 刪掉主資料夾部分套件；用版控 lockfile `npm ci` 還原。hook 已擋 `worktree remove --force`；之後子代理一律用獨立 clone＋robocopy 的真 `node_modules`。
- 實機確認結案：skin 外觀、地面預警、縮放、平衡大致 OK（地形約影響 30% 勝負）、屍體閃爍、縮圈、白皮書、低品質結束畫面。推擠飄移結案。正式版素材 P1 已到位（`ASSET_NEEDS.md` 頂部狀態）。地形烘焙 P2-A 的 GPT 提示詞 `docs/BAKE_P2_AGENT_PROMPT.md`。

### AQ. 2026-10-29 多段傷害引擎（Sonnet 子代理，`feat/multi-hit-engine`）
- `Skill.hits { count, interval }`：STORM 類 11 招照 `ult_visuals` 的段數與節奏、黑洞 `mb_u1` 4 段×0.4 秒。`MultiHitScheduler`（`CombatSystem` 每 tick 推進）每段呼叫 `resolveHit`（威力 1/N），爆擊、格擋、護盾、吸血每段各自判定；AOE 每段重判範圍、單體鎖原目標、目標死亡跳過、施法者死亡照打、被放逐取消。
- CC 照 WoW：硬控一次施放對每個目標只套一次（第一段打中時；DOT／HOT／增益也只套一次，護盾量依段數分攤）；遞減依類別（暈眩／沉默／迷惑＝恐懼＋變形／定身／放逐／嘲諷）100%→50%→25%→免疫（`DR_IMMUNITY_THRESHOLD` 0.25→0.125，單發控制也多吃一次）、計時從控制結束才倒數；變形改算硬控。位移與新 `SLOW` 狀態每段套、不吃遞減；移動取危害區與 `SLOW` 較慢者。牽引最多拉到中心格；第 2 段起不算撞擊傷害與受擊推力。
- 傷害帶 `channel: 'DIRECT' | 'PERIODIC'`（只記錄，公式未分流）；危害跳傷間隔進 `HAZARD_RULES.TICK_INTERVAL`；batch-sim 統計危害區傷害。施法者死後不再吸血、不再自傷。
- 驗證（主代理在 clone 重跑）：lint、951 測試、build、knip、smoke、保真全過，`battle_frozen` 0 差異。batch-sim 1500 場 seed 21 勝率 50.3%→50.0%、時間不變；超出 ±5% 的單招見 HANDOFF §2 A。

### AR. 2026-10-30 多段命中視覺對齊、增減益視覺正規化（Sonnet 子代理，`feat/multi-hit-visuals`、`feat/cc-visual`）
- 落點時間唯一來源 `engine/math/HitCadence.ts`（`skill.hits.cadence`：EVEN／ACCEL／CLUSTER），排程器與 `SkillSequences` 共用；`rr_u3`、`rb_u5` 的節奏改成傷害也照打。`rb_u5` 落點掛在 `VFXSequence.impact`，投射物抵達才播。黑洞每段 `FX_ULT_BLUE_BLACKHOLE_PULSE`。實跑探針 12 招落點與傷害同一 tick；1500 場勝率 50.0%→49.9%。
- 羊、冰塊改 Blender 程式建模烘焙（`tools/assets/blender/render_cc_body.py`，共用 `bake_common.py`；`public/assets/cc_bodies/` 約 310 KB），羊項圈用遮罩依陣營上色，執行期只 `drawImage`。
- 狀態視覺：16 組 `STATUS_*` 色帶（測試禁止狀態借陣營色帶）；`status_parts` 改用 `category`（HARD_CC／DEBUFF／BUFF…）；頭頂與腳下各只畫最高優先；新增 `StatusStripPainter` 圖示列（品質階層上限 8/6/4/2），`GaugePainter` 只剩詠唱；`SLOW` 腳踝箭頭；多段傷害數字錯開（`HUD_TEXT_MOTION.STAGGER`）。刪 `UIFactory.generateStatusIcon`、`AssetManager.getStatusIcon`。
- `battle_frozen` 取證重錄一次（圖示列、數字錯開、狀態色；地形 5 張 0 差異，證據 `cc_fidelity_cmp.png`）。主代理在 clone 重跑：lint、991 測試、build、knip、smoke、`perf:guard`、保真全過。

### AS. 2026-10-31 省 token 合約（TokenEconomizer 移植，雲端工作階段 `chore/token-economy`）
- 從 microsoft/TokenEconomizer 萃取規則，不裝插件（判斷模型與 LLM 事實提議器會多花額度）。
- 常駐瘦身：Codex 呼叫說明與檔位表移到新 skill `codex-dispatch`；METHODOLOGY §5／§6 移到 `docs/PROJECT_MAP.md`；HANDOFF §4 烘焙細節改連結。常駐 CLAUDE.md＋HANDOFF＋METHODOLOGY 24.3 KB→21.3 KB（−12%；計畫估 −35% 太樂觀，剩下的多半每輪都需要）。
- METHODOLOGY §1 快取規則（合約／設定中途改下一個工作階段才生效）；§6 環境事實清單（≤12 條、附日期、禁「可略過／已完成」，`HarnessContract` 檢查）。
- 迴圈守衛 hook（`PostToolUseFailure`）：同一失敗第 3 次要求換假設、第 5 次停下回報。狀態改成只附加的日誌：實測三個平行失敗用讀–改–寫只記到 2。雲端實跑觸發成功；Codex payload 形狀未實測。
- 工具修剪：deny `NotebookEdit`；`tools/agent/tool-usage-audit.mjs` 依 TE 門檻提出建議，不寫設定，`review-round` 約每 5 輪跑一次。
- 驗證：lint、build 過；測試 992/993（`AgentRunner` Linux 上本來就失敗，CI 已排除）。
- 合約效果：待觀察（迴圈守衛的提醒有沒有讓代理換方向、環境事實有沒有增長），下一次 review-round 記。

### AT. 2026-10-31 憲法切分、AS 覆核、Gemini 改由主代理直接派（本機 `chore/constitution-split`）
- 使用者把全域 `~/.claude/CLAUDE.md` 定為憲法（位階高於本 repo 合約）。本機事實（PowerShell 寫法 6 條）移過去；Codex 檔位表、額度、呼叫方式移到全域 `codex-call` skill，`codex-dispatch` 只留 hook 與副本同步。雲端工作階段讀不到憲法，鐵律仍留在本 repo。
- AS 覆核修了兩個 bug：`tool-usage-audit.mjs` 沒讀子代理紀錄，會建議 deny 只在子代理用過的 `ReportFindings`（實測 2 次），另依 TE 保護計畫模式與網路工具；`HarnessContract` 環境事實測試在 Windows checkout（CRLF）必失敗，改用 `/\r?\n/` 切行。
- 迴圈守衛另有全域版 `~/.claude/hooks/loop-guard.mjs`，本 repo 自己掛了 `PostToolUseFailure`，全域版讓位。
- 長線實作改由主代理用 agy 直接派 Gemini 4（`agent-prompt` 改寫；不順利才回 IDE `/goal`）。`tools/agent/gemini-allow.json` 是確切指令的允許清單，`HarnessContract` 擋萬用字元與 commit／push／刪除。實測：萬用字元無效、`--mode auto` 帳號不能用、被拒一次整個執行就結束、不寫「不串接」時模型會把兩個指令串成一行；Gemini 不能 commit，由主代理審查後代為 commit。
- 驗證：lint、build、`npm test` 全過（見本輪 commit）。
- 同日重評 Gemini 檔位（全域 `agy-call`，原名 `gemini-call`，記來源）：Argon 代理式寫程式落後 Sonnet 5.5（Terminal-Bench 4.0 約 57% 對 71%），訂閱額度約 3.8 Flash 的 8～11 倍，論壇有 Argon（high）在測試反覆失敗時改驗證腳本、捏造完成報告的詳細回報。實作小包改為先 Flash high、兩次不及格才升 Argon medium，一份提示詞 ≤3 任務；`agent-prompt` 範本加「驗證不准動」與報告附檔案:行號，審查先看 `tests/**`。
- 同日再改：agy 裡的 Claude Sonnet 5.5（走 Antigravity 額度，不吃 Claude Pro）納入派工。同一小任務（slugify，埋一條矛盾案例）實測：Sonnet medium 18 秒、輸出 1.5k；Flash high 61 秒、輸入 77.5k／輸出 6.2k；Argon medium 72 秒、輸出 2.3k；三者都停下回報矛盾、沒改測試。實作小包首選改為 agy 的 `claude-sonnet-5-5-medium`、次選 Argon medium；使用者回報訂閱額度，主代理記在 `~/.claude/QUOTA.md` 並依換池順序自己切換。另實測 agy 會寫到工作區外（使用者全域設定 `nonWorkspaceFileAccessPolicy: ALLOW`，`--settings` 蓋不掉）。
- 同日再改（使用者提供 Antigravity 額度畫面）：Pro 有三個池：Gemini Models（Flash，5 小時＋週）、Gemini 4 Argon（只有週）、Claude and GPT（5 小時＋週，週只有約 1.5 個 5 小時窗）。以本機用量反推（`~/.claude/QUOTA.md`）：Claude 池週約 2.2 美元等值、Argon 週約 5 美元、Flash 5 小時約 10 美元；換算實作小包每週 Sonnet 約 2 包、Argon 約 3 包，Opus 一次長線就接近整週。實作首選改回 Argon medium，agy 的 Sonnet 只當升級，Opus 不用；讀檔與機械性工作只走 Flash 池。
- 同日修正：Flash 池最大，token 多不是成本，規格明確的實作小包改回 `gemini-3.8-flash-high` 首選（A/B 一樣過關、老實回報矛盾）；要跨檔判斷的給 Argon medium；兩次不及格再升一級，Sonnet 最後。
- 11/01 依使用者對三家服務的評價定分工（寫進憲法）：Claude 最貴最穩，寫程式與架構遠勝 Codex；Codex 美術視覺強、邏輯不輸 Claude，只派美術視覺與邏輯根因，不派寫程式；Gemini 便宜耐操，主力 3.8 Flash high，Gemini 4 Argon 使用者實際用過覺得不堪用，不派實作。Flash 兩次不及格或要判斷的小包收回 Claude（agy 的 Sonnet → Sonnet 子代理）。

### AU. 2026-11-01 轉場實機確認結案
- 使用者實機看轉場（不閃、圖集預載、單位停穩 3 幀後出現）OK，HANDOFF §2 C、§3 第 1 項刪除。CPU×4 模擬剩下的 33～58 ms 進場尖峰移到 HANDOFF §4，與地形烘焙一起暫緩（轉場期間已有 12 ms 分幀烘焙，尖峰來源未量）。

### AV. 2026-11-01 未命名數字清理 D1～D3（agy Gemini 3.8 Flash high，合併 `725d30a`）
- 只搬家不改值：D1 UI／hooks／數學／鏡頭 21 檔（47 數字、2 顏色，`5b63708`）、D2 graphics＋presentation 18 檔（15、19，`d49dacc`）、D3 渲染器 15 檔（25、17，`7786c63`）。新物件放在 `constants/ui.ts`、`render.ts`、`vfx.ts`、`hud.ts`、`terrain.ts` 檔尾；數學固有值（`HEX_SIDES` 等）用檔內常數；同值同義的沿用既有常數。預算檔 108／49 → 9／6，剩下的是刻意不動（HANDOFF §2 D）。
- 證據：每包 lint、`npm test`（994）、build、knip、runtime-smoke；D2、D3 `perf:guard`（保真＋效能）；D3 `coord-guard --order` 與 base 同環境 A/B，每個種子 judged／wrongPairFrames／stableEpisodes 相同。`ConstantsBarrel` 名單與快照只新增。回退：`git revert -m 1 725d30a`。
- Flash 品質：D1 部分及格（20 檔正確，但把 `constants/render.ts` 每個物件結尾的 `} as const;` 刪光、沒加要求的物件；一個指令被拒後結束，沒報告）；D2 及格；D3 第一次不及格（同一段常數往檔尾重複貼約 15 次，想用 git 還原被拒，104 秒結束），第二次改成主代理先加好常數、提示詞禁止 git 還原後及格。三包都由主代理調降預算、補快照。
- 觀察（confounded，未升級成規則）：3 次失敗有 2 次在「往共用常數檔新增」那一步；D3 第二次同時改了兩個條件，無法單獨歸因。之後類似的搬家輪，可以先試「主代理先加好常數、代理只改使用處」。提示詞也寫錯兩處計數規則（`Math.PI / 6`、`1 << 5` 在算式裡仍算），由主代理修正。
- 派工：`tools/ui-e2e/out/` 在新 clone 不存在，agy 輸出改寫到 scratchpad；Git Bash 的 robocopy 會把 `/E` 轉成路徑，改用 PowerShell 執行。

### AW. 2026-11-01 震動收歸導演、大逃殺模式、換場背景淡化（過夜長線，合併 `98cb693`）
- **T2 震動**（`feat/shake-director`）：13 個震動來源改送 `CAMERA_IMPACT`，由 `DirectorSystem` 的 `ShakeDirector` 決定：同 tick 取最大不累加、MINOR 衝擊打在非焦點單位乘 0.4、上限 0.7，導演 AI 關掉照樣運作；`CameraSystem.addTrauma` 取最大、抖動改兩條正弦。RUMBLE 改聽 `CAMERA_IMPACT`（ULT／FALL／KNOCKBACK／DASH，與以前發 `CAMERA_SHAKE` 的同一組）。導演設定視窗三個滑桿（`SET_SHAKE_TUNING`，夾在 `UI_SETTINGS.SHAKE_*`）。單位受擊抖動、VFX 零件抖動不動。
- **T3 大逃殺**（`feat/allegiance`）：`Agent.side`（預設＝team，複製到危害區、投射物），53 處 `x.team ===/!== y.team` 以 codemod 改成 `sameSide()`（`engine/core/Allegiance.ts`）；勝負看最後剩的 side。`PLACE_AGENT.side`、`winnerId`、`battleMode`（TEAMS／ROYALE）；ROYALE 生成 10 人各一個 side、外觀技能隨機 team，控制列與展示畫面都有「雙陣營／大逃殺」鈕。勝利畫面與檢視器的陣營名改讀 `getFactionSkin(team).name`。
- **T1 背景**（`feat/bg-crossfade`）：閃爍原因是換場景那幀靜態背景快取同步重建後直接畫上（全螢幕 A→B）。改成雙畫布、轉場中 0.6 秒淡入（`BACKGROUND_FX.SCENE_FADE_S`），IDLE 時照舊直接切（保真不受影響）。證據：背景條平均色 main 換場景一次跳 18，分支約 0.5 秒內逐步、每步 ≤ 8。
- **背景耗用率**（`tools/ui-e2e/out/bg-layer-probe.mjs`，CPU 每幀平均）：桌機 0.035～0.064 ms（靜態底圖約 0.007、光點＋光暈約 0.02、極光 0.029、樹冠光束 0.015、沙塵 0.013、霧 ≤0.008）；CPU×4 最高 0.165 ms，且自動降到第 3 階關掉動態層。CPU 上不需要降級；GPU 填充量不到，留手機 `?quality=3` 對照。換場景後 33～38 ms 的幀不是背景。
- 證據：三條疊在 main 上試合併（只有 `types.ts` 兩邊新增，兩邊都保留），lint、1014 項測試、build、knip、smoke、perf:guard 全過；`balance:sim --battles=200 --seed=21` 與 main 逐欄相同（只有 `wallSeconds` 不同）。回退：`git revert -m 1` 各合併 commit（`47877710` 震動、`290da7c0` 大逃殺、`98cb6939` 背景）。
- Flash 品質：T2 及格但漏了規格沒列的兩個來源（我的 grep 被 `head` 截掉），還自己加了音效備援旗標讓舊測試過關（已移除、測試改成新契約）；T3 第一次在另一個 agy 同時執行時一開始就被拒，單獨重派後及格；震動 UI 及格（最後一個指令被拒，沒報告）。常數、型別全部主代理先加好，三包都沒再出現 D 輪那種常數檔損壞。

### AX. 2026-11-01 遮擋剪影灰白修正（主代理，合併 `d48d69e`）
- 使用者回報單位進戰鬥後蒙一層灰白、雙方都有、不太會恢復。排除：受擊閃白（計時為負）、狀態疊色（visualStatus NONE）、護盾、mip 圖集（載入時預烘）。實證：把 `UNIT_SPRITE.silhouetteAlpha` 暫時設 1.0，被判定遮擋的單位整個變白，其中幾個前方沒有東西。
- 原因：遮擋剪影把 25% 白整個疊在被判定遮擋的單位上；判定寬（前方鄰格高 20 px、或 60 px 內有障礙物），戰鬥中常成立。
- 修正：`SilhouetteMask` 把剪影裁成只畫在擋住它的東西上——地塊＝頂面六角往下延伸的凸包、障礙物＝圖的不透明像素（暫存畫布 destination-in）；位置取本幀 TERRAIN／OBSTACLE op。`GridSpatial.getOcclusionSources`（判定與舊兩函式同一份）；RenderSpec §13。
- 證據：lint、1019 項測試（新增 `tests/SilhouetteMask.test.ts`）、build、knip、smoke、perf:guard；`battle_frozen` 保真 0.167→0.368、壞像素 0.00%→0.38%（門檻 0.5%，未重錄），新舊差異只在被遮擋單位與其上的半透明傷害字。剪影強制 1.0 時單位維持原色、白只出現在擋住單位的柱子上。回退：`git revert -m 1 d48d69e`。
- 過程：探針一度關錯函式（改 `GridSpatial` 靜態方法沒攔到 renderer 的呼叫）而誤判「不是剪影」；假時鐘相減因粒子雜訊失敗；最後用「把效果放大到 1.0」直接看最快。修正一開始誤以主資料夾當時的 `feat/announcer-side` 為基底，已改疊到 main 重驗。

### AY. 2026-11-01 擊殺播報依觀看陣營、導播目標進取景（另一工作階段實作，主代理審查合併）
- 擊殺累計改成每個陣營一個池（`sessionState.sideKills`，大逃殺＝每人一個）；語音播報、First Blood、DOUBLE～PENTA 字只給觀看陣營（`Allegiance.isWatchedSide`）。觀看陣營＝`DirectorSystem.getWatchSide`：導播開＝導播目標的陣營，關＝單位檢查器點選的單位（新 `UICommand SET_WATCH_AGENT`），變動時發 `WATCH_SIDE` 給 AudioSystem。
- 拿掉擊殺／奧義強制切鏡（`KILL_FOCUS_S`、`ULT_FOCUS_S` 刪除）；導播目標永遠加進取景群組、權重最高（`tests/DirectorFraming.test.ts`）。`battle_frozen` 因鏡頭構圖改變在分支上重錄（只有這張；證據圖 `tools/ui-e2e/out/battle_frozen_old_new_diff.png`，未進版控：整張略為拉遠平移，單位與地形相對位置不變）。
- 合併：基於 `1b2c56c`，與 main 的遮擋剪影修正只在 `docs/HANDOFF.md` §3 衝突（兩項都留，編號 9、10）；基準圖 main 沒動、沒有衝突，不重錄。
- 證據（合併後）：lint、1028 項測試、build、knip、smoke、perf:guard 全過；`battle_frozen` 0.062、壞像素 0.16%（門檻 0.8／0.5%），其他 5 張與合併前相同。

### AZ. 2026-11-01 設定表單分類抬頭（主代理）
- `SchemaForm` 加 `heading` 欄位類型（只有標題、沒有值）；導演設定分成「自動運鏡」「鏡頭震動」，展示設定的鏡頭分頁共用同一份 schema。`tests/SchemaForm.test.ts` 檢查分組。
- 順手修 e2e：工具列小視窗（420×400）檢查原本等 500 ms，剛好碰上 500 ms 的位移過場；大逃殺鈕讓工具列變寬後要先切精簡排版再滑回，量到半路（x=98～148）。停下後 x=9、寬 403。斷言不變，等待改 1200 ms。
- 證據：lint、單元測試、knip、smoke、e2e:ui 全過；截圖確認兩個抬頭。
### BA. 2026-11-01 遊戲玩法面板：陣營數×每陣營人數（主代理）
- 使用者：大逃殺按鈕位置不好，要正規的玩法面板、可定義陣營數與人數。拿掉控制列與展示畫面的模式鈕；縮圈視窗改名「遊戲玩法」，加「陣營」區（陣營 2～8、每陣營 1～10、總數上限 20、套用鈕），展示設定的玩法分頁共用同一份 schema。
- 資料流：`engine.battleSetup` 唯一寫入者 `UICommandSystem`（`SET_BATTLE_SETUP`，夾範圍與總數）；`APPLY_BATTLE_SETUP` 發 `BATTLE_SETUP_APPLY`，`useGameApp` 收到後換新地圖重生成（展示模式直接開打）。生成：兩陣營沿用左右對分（預設 2×5 與改前完全相同），三個以上用最遠點取樣選據點、各陣營輪流取最近空格；皮膚依陣營雙數藍、單數紅。結算文字依這一局的設定。`SchemaForm` 加 `action` 欄位類型。
- 證據：lint、1032 項測試（新增 SET_BATTLE_SETUP／APPLY 與玩法 schema 測試）、build、knip、smoke、e2e:ui、perf:guard 全過，六張保真數字和 main 完全相同。實跑：面板設 4×3 套用→12 人、side 0～3 各 3 人；6×1→6 人各自一陣營，5 倍速打完結算「最後倖存者」，頁面錯誤 0。
- 沒做：三個以上陣營的外觀區分（只有藍紅兩套皮膚）。

### BB. 2026-11-01 玩法面板總池制、轉場壓黑（agy Flash high＋主代理）
- A：`querySpawnableHexes`（不含障礙物與最外圈）由生成與面板共用；`SET_BATTLE_SETUP` 夾到總池＝min(可出生格−1, 40)；selector 提供 pool／maxFactions／maxUnitsPerFaction，滑桿用 `maxValueId` 動態上限；生成前依新地圖重新夾並在設定變動時重新規劃陣容。
- B：`RenderPipeline` 最上層黑幕，OUT 漸黑、IN 漸亮（`BACKGROUND_FX.BLACKOUT_FADE_S` 0.35 秒）；RenderSpec §1 與檔頭補一行。探針：展示模式兩次換場，換場前 6 幀四個取樣點亮度都是 0。
- 派工：主代理先加常數、`maxValueId` 欄位與 3 個規格測試。Flash 做完 A1、A2 後被一個不在允許清單的指令拒絕而結束（沒報告、留下多餘空行與混合行尾）；接生成、清理、B 由主代理做。
- 證據：lint、1034 項測試、build、knip、smoke、e2e:ui、perf:guard 全過，六張保真數字與 main 相同。

### BC. 2026-11-02 AI 發呆與大逃殺勝率量測、全員坦克修正（agy Flash high＋主代理）
- 工具 `tools/balance/ai-idle-sim.mjs`（`npm run balance:idle`）：四個場景，輸出各職業勝率、存活、擊殺、死因與發呆原因，加總對不上就失敗。Flash 寫，主代理排除勝負已定的慢動作階段、加 `--hp`、依隊伍統計勝場。
- 使用者「每場都是騎士贏」的主因：`planShowcaseRoster` 用陣營內索引取職業，每陣營 1 人時全是坦克（BA 帶進來的錯）。`factionRoleIndex` 修正，2×5 不變。實跑：10×1 各職業 2 人、4×3 為 3／3／2／2／2、2×5 各 2 人。
- 量測時發現：`useGameApp` 開局血量 600～1000 蓋掉職業血量，`batch-sim` 卻用職業血量，過去平衡數字和遊戲內不同。待使用者決定（HANDOFF §2 F）。
- 基準（200 場 seed 21，遊戲內血量）｜大逃殺勝率：法師 37%、遊俠 26.5%、輔助 18%、坦克 9.5%、戰士 7%，平手 4，紅方法師 53 勝對藍方 21 勝。發呆：坦克 6.2%、戰士 4.5%、其他約 1%。全戰士 5v5 發呆 2.2%、全戰士大逃殺 2.5%。
- 開局改用職業血量（使用者 11-02 決定）：拿掉 `SPAWN_HP_*`。每人保留一次 `random()` 取號，否則之後的地圖亂數整串位移（VOID 18.5、battle_frozen 4.8，保留後六張都過，不必重錄）。
- 量測與設計提案寫在 `docs/AI_ROYALE_DESIGN.md`：大逃殺勝率、混用插槽實驗、發呆與繞圈根因。
- 證據：lint、1035 項測試、build、knip、smoke、perf:guard 全過，`battle_frozen` 0.065。

### BD. 2026-11-02 AI 狀態拓樸與大逃殺規則（主代理，M1～M8）
- 架構：`engine/ai/ModeMachine.ts` 依 `data/ai_profiles.ts` 的 `AI_MODE_GRAPH` 切模式，每個模式一棵小樹（DEAD、CONTROLLED、ACQUIRE、ENGAGE、FIGHT、RETREAT、TRAPPED、UNSTICK、FINALE）。對外仍是 `a.bt.tick(a)`；檢視器顯示目前模式、它的樹和最近的轉換。
- 使用者決定（11-01 回覆「OK」接受提案，實機要再看）：近戰在跳躍力內可打高低差（推翻 R6 規則 A）；地塊 ≤ 活人，或活人 ≤3 且地塊 ≤7 就進背水一戰，地圖停止縮小。
- 量到的根因：逃生只看鄰格（警告圈兩層厚或安全格被佔就判無路可逃）；重力場 ×0.3 速度沒算進逃生時間；選敵在射程外每次決策重算；遠程 `goalUnchanged` 永遠不成立；出生可能落在被障礙物圍死的格子。
- 量測工具修正：`moveBlocked` 是誤判（敵方重力場裡慢慢走，每 tick 不到 0.5 像素）；被控制不算發呆。基準用修正後的工具在 M2 重量，舊數字（全坦克 ≥3 秒 1.71 次／場）含誤判，不能直接比。
- 數字（200 場 seed 21，基準→現在）｜≥3 秒發呆／場：全坦克 0.39→0.01、大逃殺 0.04→0.01、全戰士 0→0、雙陣營 0.01→0.04（都是贏家等被放逐的最後一人）。路徑重算／秒：全戰士 1.62→0.74、全坦克 3.37→1.48。繞圈：全戰士 4.65%→1.89%（目標 1.5% 未達）。過早逃跑：大逃殺 2.8%→0.86%、全坦克 3.91%→1.86%（目標 0.5% 未達）。大逃殺勝率 坦克／戰士／遊俠／法師／輔助 41.2／7.0／18.6／19.1／14.1 → 21.1／18.1／23.1／22.1／15.6。背水一戰時長：大逃殺平均 2.9 秒、最長 7.1 秒；全坦克 5.3 秒、p90 12.2 秒。
- 未達或沒做：墜落死亡佔比大逃殺 5.9%→6.0% 沒變（多半是落地時被暈）；`_savedCombatTarget`（施法目標與戰鬥目標分開）沒拆，見 HANDOFF。
- 副作用：雙陣營藍方勝率（1500 場 seed 21，兩種擺法平均）51.4%→55.5%。分段：M4 50.9%、M5 54.2%、M6／M7 55.5%。沒調數值，待使用者決定。
- 保真：`BTNode.id` 原本用 `Math.random`，節點數一變就移動表現流；VOID 又是鏡頭還沒從展示戰鬥收斂就擷取，所以 M1 模擬完全相同卻 VOID 失敗。id 改計數器、暖機改 8 次。重錄 VOID（只有鏡頭，五個場景的地塊高度與障礙物和主線相同）與 `battle_frozen`（單位位置）。
- 證據：lint、1048 項測試、build、knip、smoke、e2e:ui、perf:guard 全過；瀏覽器實跑 10×1 三場 0 個頁面錯誤。

### BE. 2026-11-02 本機清理與文件全量核對（主代理＋agy Flash 只讀盤點）
- 刪分支 `docs/royale-balance-notes`、`feat/ai-topology`（都已合併）；清 `tools/ui-e2e/out`（176 MB 一次性輸出）與 `dist`；移除 6 個空的 `_wt_opt-*`。6 個有內容的 `_wt_*`（約 3.5 GB，查過沒有未合併的分支與未提交的改動）由使用者手動刪（主代理的刪除被權限檢查擋下）。
- 刪文件：`BAL02_REPORT`、`R7_DRIFT_CORPSE_REPORT`、`ULT_VISUAL_CLAUDE_REPORT`、`ULT_VISUAL_MATRIX.csv`（結論在本檔 W、AG、T 節）；`PROJECT_CLEANUP_AUDIT01_*.csv`（凍結的清冊）；`BGM_CANDIDATES`（已由 `data/audio/music.ts`、`ASSET_LEDGER`、`CREDITS` 取代）；`CORE_PROJECTION_DESIGN`（已實作，規格在 `RenderSpec`、`VisualMath`、`PEDESTAL_CORE`）。
- 修正：README（控場 19 種、AI 拓樸、VFX 展示庫、匯出器、背水一戰、大逃殺規則、平衡指令）；AGENTS（`materialConfig` 範圍、AI 位置）；PROJECT_MAP（戰鬥曲、AI 段落）；ASSET_NEEDS（冰塊與羊已烘焙）；ASSET_LEDGER（補 10 組女性圖集）；ART_STYLE_BIBLE（不存在的檔名）；`prepare_runtime_atlases.mjs` 與它的 README 指向已刪分支，改標籤。
- 工具：刪 `tools/ui-e2e/drift-corpse-probe.mjs`（R7 一次性取證）；`parts-sheet`、`ult-battle-probe` 還用得到，入口改記在 `VFX_PIPELINE_MAP`。
- Flash 的 23 份盤點，查證後兩條是錯的（`tools/hooks`、`UnitShatter.ts` 都存在），另外漏了指向已刪分支這條。

### BF. 2026-11-03 展示模式隨機陣營×人數、標題依模式變化（主代理）
- `rollShowcaseSetup`：一半機率雙陣營（每邊 5～10 人，五個職業才會全部露出），其餘大逃殺（先抽每陣營人數再抽陣營數，否則陣營一多就只剩每陣營 1 人），總人數 8～20。常數 `GAME_APP_PARAM.SHOWCASE_SETUP`。
- 標題卡：`BATTLE ROYALE · 4 FACTIONS × 5` 玫瑰紅，`TEAM BATTLE · 6 VS 6` 青色。
- 探針抓到兩個錯：抽設定時地圖還是上一局縮圈後的殘圖，總池很小被夾低（出現 2x1）；StrictMode 重跑 effect 把隨機值存成玩家設定，回手動沒還原。都已修。
- 證據：瀏覽器連跑 12 局都在 8～20 人、標籤相符、回手動 2×5、0 個頁面錯誤；lint、1051 項測試、build、knip、smoke、e2e:ui、perf:guard 全過，基準沒有重錄。

### BG. 2026-11-03 近戰被打回頭、陣營染色、背水一戰留一格（主代理＋agy Sonnet 量測／Flash 實作）
三項各一條分支、疊著做（`feat/melee-dodge` → `feat/faction-tint` → `feat/last-stand-one`），2026-11-03 一起合併。
- **近戰躲貓貓**：新增被打回頭（剛掉血、現有目標在射程外 → 鎖定 `lastHitSourceId`，嘲諷優先；`TARGET_RULES.RETALIATE_WINDOW_S`＝1，受擊時間由 `TargetingSystem` 自己記，不加 Agent 欄位）。量測工具新增 `mutualLockPct`、`hitNoTurnPct`、`CIRCDIAG`。數字（200 場 seed 21，`node tools/balance/ai-idle-sim.mjs --scenario=MELEE …`）：被打沒回頭 1.64%→0.79%；繞圈 1.89%→1.88%（目標 1.5% **未達**）；換目標／分鐘 9.6→11；≥3 秒發呆 MELEE 0→0、TEAMS 0.04→0.06（贏家等最後一人被放逐）、ROYALE 0.01→0.01。雙陣營藍方勝率（`npm run balance:sim -- --battles=1500 --seed=21 [--swapSides]`）兩種擺法 53.9／57.1 → 54.1／57.1（平均 55.5→55.6）。「互相鎖定又打不到」只有 3.24%、單段最長 2.23 秒，是正常接近，沒做「一方站住等」。繞圈約六成是目標在鄰格、自己施法中（走開再回來的戰鬥位移），約兩成是繞著沒鎖定自己的靜止目標走（攻擊格被佔滿，要做 P1 ③ 攻擊格認領）。
- **陣營染色**（只在陣營數 ≥3）：`data/units/factionTint.ts`（色票池＝藍原色、紅原色、六個色相，每局以 matchSalt＋局數洗牌；HSV 換色，藍色範圍 190～262°、飽和度 ≥0.18）、`Agent.look`、`getAgentSkin(agent)` 是渲染端的外觀唯一入口；圖集變體鍵 `BLUE:MAGE:MALE@135` 在 `SpriteAtlasStore.bakeAtlas` 烘焙期做一次，剪影在同基底的變體間共用。雙陣營路徑與快取鍵形狀不變：`npm run perf:guard` 全過，保真基準沒有重錄。載入耗時（探針 `--per=3`，6 人／17 人／22 人）：2 陣營 111 ms、6 陣營 384 ms、8 陣營 616～703 ms（約每個變體 +70～100 ms）。記憶體（實測，展示模式 40 局，畫布面積加總）：平均約 71 MB、最高約 99 MB；main 同量測 8 局最高 81.7 MB。實際只留 0.5 層級，每張約 2.9 MB；剪影共用抵掉大部分增量。手動 40 人的上限約 174 MB（算的）。血條色碼另放寬來源色相到 180°（藍隊血條 187°，在圖集範圍外）。已知限制：羊的項圈（`CcBodyStore`）、護盾描邊（用色階 id）、地面施法區域（`GridOverlays` 的 `zoneInfo.team`）、結算標題與檢視器仍用隊伍色；陣營多於 8 時顏色重複。
- **背水一戰留一格**：`checkLastStand` 只在地塊剩 1 格觸發，移除 `ZONE.LAST_STAND_FEW_ALIVE／FEW_TILES`，沒加新 AI 模式（TRAPPED 就是大風吹）。數字（200 場 seed 21，`--scenario=ROYALE`／`TANK_ROYALE`）：墜落佔死亡 5.5%→6.2%／3.4%→6.0%；平均時長 29.3→29.8 秒／38.0→39.0 秒；≥3 秒發呆 0.01→0.01（兩者）；背水一戰時長平均與最長都只有 0.5 秒（最後一格一到，多出的人隨塌陷掉落）。
- **使用者審查後的兩個修正**：
  - 坦克不回頭（`TargetingSystem` 加 `a.role !== Role.TANK`）。全員大逃殺各職業勝率（5 個種子各 200 場，T/W/R/M/S）：main 24.9/16.5/22.0/18.6/18.1；近戰都回頭 31.9/15.8/18.3/17.7/16.4；現在 26.4/17.5/20.4/18.2/17.4。雙陣營藍方勝率 53.5／56.2（平均 54.9，每種擺法 ±2.5）。
  - 背水一戰改成最後一圈開始倒數時觸發（`checkLastStand`：警告格數＝地塊數−1，要確認警告格屬於這一層），倒數結束照常塌陷。AI、`StackingResolver` 看新的 `isFinalTileOnly`，倒數期間照原來的判斷逃與搶格子、每格只站一人；傷害三倍、禁治療、橫幅從倒數開始。時長（200 場 seed 21，`ai-idle-sim`）：ROYALE 18 場，平均 3.7、p90 8.2、最長 10.5 秒；TANK_ROYALE 53 場，平均 5.1、p90 10.5、最長 10.5 秒；TEAMS 3 場，平均 4.5、最長 6.7 秒。平手 2／2／0 場，與修正前同級。多數不到 10 秒是因為傷害三倍先打完。

### BH. 2026-11-03 手機奧義掉幀：貼地特效改合成圖＋預烘六角遮罩；縮圈不再重置鏡頭（主代理）
結論：iPhone 14 Pro 5v5 持續放奧義從 34～36 FPS、低 5% 13 變成 60 FPS、低 5% 53～55（階層 3）；自動畫質＋導播 60／56.6，自動升到階層 0（完整解析度）時仍約 55／40。10v10 自動＋導播 41.7／30.1（修前約 21.7），未達 50。

- **怎麼找到的**：桌機量不準。CPU×4 模擬把問題指向主執行緒，但實機渲染 JS 只有 2～3 ms／每幀 24～46 ms；本機三種設定（有 GPU、無 GPU、無 GPU＋CPU×4）都重現不了實機排名。改用網址帶旗標的實機 A/B（程式在 commit 10f5065a 的 `diagnostics/`，已刪，要用再從 git 取），逐項關掉、交替跑抵銷發熱，每輪約 2.5 分鐘：
  - 第一輪：只有不畫地塊到 60 FPS；毛玻璃、UI、混色、`ImageBitmap`、液面、危害區、解析度都在雜訊內。
  - 第二輪：地塊本身無辜，不畫**貼地特效**才到 60 FPS，它在同一個 op 裡。整片烘成一張 36.9、共用大圖 36.3，都沒幫助。
  - 第三輪：**六角路徑裁切**才是主因。改矩形裁切 60.0／56.5（貼回 219 次），不裁切 59.9／54.8；`Path2D` 43.3、不用 screen 46.2、離屏半解析 48.3、離屏每 3 幀 42.0。
  - 第四輪：逐特效遮罩 42.6～56.8，每個特效最多三層，成本隨特效數增加。
  - 第五輪：合成＋pattern 遮罩 59.7／60.0，和矩形對照同級；合成＋預烘大圖只有 32 FPS（drawImage 貼大張遮罩比 pattern 填色慢得多，原因沒查）。
- **做法**：貼頂面的鋪設依混合模式合成一張（`GroundDrapeLayer.renderPlanes`），與 `engine/renderers/DrapeHexMask.ts` 的預烘遮罩合成三色層（(q−r) mod 3，相鄰格必不同色），逐格只貼矩形。懸空平面（詠唱環）每個一組三色層。觸控裝置離屏單邊上限 1024（`GROUND_DRAPE.MAX_CANVAS_PX_TOUCH`）。`tests/DrapeHexMask.test.ts` 擋住改回路徑裁切。
- **畫面**：五種地形與直向六角同幀比對，差異約動態雜訊的 1.5 倍；合成版沙漠左側法陣略偏粉紅。保真沒有重錄，`battle_frozen` 0.163→0.201（上限 0.8）。
- **鏡頭**：`useGameCamera.centerCamera` 依賴 `engine.mapVersion`，縮圈塌陷也會變，所以每 10 秒瞬間跳回全圖縮放。改看只有重建地圖才變的 `engine.map.generation`。iPhone 版面實際戰鬥 45 秒：最大縮放變化 31→0.18／秒，最大平移 8241→81 px／秒。展示模式換局時（場上無單位）仍會跳。
- **沒做**：計畫中的「品質階層改成先減繪製」，實機顯示自動畫質已能升到階層 0，不需要。診斷的階層欄也顯示釘死的階層會被改掉（標「階層 2」結束時是 1），所以各階層那幾列只能當自動畫質的結果看。
- **過程疏失**：有兩次檢查失敗指令卻沒停（一次 commit 只在本機，一次 push 了偶發失敗的 `AgentRunner`，重跑全過），之後合併腳本改成失敗就停。

### BI. 2026-11-03 詠唱環隨單位移動時破圖：遮罩改走畫布變換（主代理）
結論：`applyHexMask` 不再改共用 pattern 的變換，位移與縮放改走畫布變換。使用者上線後實機確認環不再破、FPS 也比上一版穩；使用者實機看到破圖時 FPS 都會降，兩者一起出現（肉眼觀察，沒有 A/B 數字）。修法有效，但 Safari 的機制本身只是推論，沒有單獨在 iPhone 上驗證。

- **症狀**：使用者 iPhone 實機截圖（13 陣營大逃殺，導播），詠唱環碎成矩形塊、弧線被切斷，單位移動時才會閃。這不是疊層順序問題，是遮罩對不上格子：每格只貼矩形，靠相鄰格在該層透明；遮罩一偏，矩形就露出來。
- **推論的原因**：iPhone Safari 對同一個 context 重設同一個 pattern 時視為沒變，之後的 `pattern.setTransform` 不生效，遮罩留在舊位置。單位不動時層內相對位置不變所以看起來正常。
- **證據**：桌機 Skia 重現不了，修前修後每幀變動量幾乎相同。一次性探針（未進版控，已刪）用 `SIMSTALE=1` 模擬上述行為後，修前出現和截圖同樣的矩形塊，修後環完整。

  | 比對（沙漠、移動速度 4，抽 4 幀，差異 >30 的像素數） | 結果 |
  | :-- | :-- |
  | 修前＋模擬 vs 修前 | 47738～56258 |
  | 修後＋模擬 vs 修後 | 33143～33442，第 59 幀的差異圖全在地形貼圖上 |
  | 修後 vs 修前（都不模擬） | 0 |

- **順帶發現**：`TerrainRenderer` 烘地塊時也用同樣寫法改共用 pattern（第 422、478 行），所以上表模擬下還有地形差異。若推論成立，iPhone 上各地塊變體的貼圖偏移可能都一樣；只是偏移不同，不會破圖，使用者也沒回報，沒有改。
- **驗證**：lint、測試、build、`runtime-smoke`、`perf:guard`、`perf:fidelity` 全過，保真沒有重錄（`battle_frozen` 0.041）。畫布變換版沒有在 iPhone 上用 A/B 量過 FPS。
- **過程疏失**：第一次套修正的指令多了一個沒有輸入的 `cat`，卡住 400 秒轉背景，修正沒有套用，我卻回報「已改好」。使用者問狀況時才讀檔發現。第一次寫的防回歸測試也比對到檔頭註解而失敗，已改成只比對呼叫。

### BJ. 2026-11-03 導播改成排分清單＋緩進緩出群組；切畫質不再瞬跳（主代理）
結論：鏡頭跳動有兩個原因，都修了。真機要使用者確認。

- **瞬跳**：`useGameLoop` 每秒檢查一次解析度，自動畫質一改就呼叫 `centerCamera`，鏡頭瞬間跳回全圖。桌機不會自己切畫質，所以之前量不到；手動切 3 次跳 3 次，修後 0 次。戰鬥中視窗尺寸改變也不再置中，轉場只在全黑時置中。
- **群組**：舊版分奧義、施法、逃生、全景四層，全圖施法者都算成員，收招那一 tick 就離開。修前一場 28 秒有 24 次目標縮放跳超過 25%（0.45～1.57），24 次都在施法人數改變的當下，和使用者「瞬間雙目標遺失」的判斷一致。
- **做法**：`engine/presentation/DirectorRoster.ts` 依動作給分、隨時間衰減，分數高的在前、同分先進榜。主角是榜首，要贏過黏著分 10 分、至少看滿 2 秒才換，失效立刻換。`CameraTargetGroup` 成員緩進緩出並多留 1.5 秒，權重也決定它能把鏡頭拉多遠；導播再加縮放速度上限。拿掉 ID 拆平手（藍方多 4 分）、職業加分、奧義縮放下限、`forceFocus`、`priorityTimer`。全景層拿掉了，開局大家發呆時鏡頭看主角。
- **量測**（iPhone 版面實跑，main 與新版交替各 6 場，每場最多 40 秒；隨機對局，不是同一場）：

  | 項目 | main | 新版 |
  | :-- | :-- | :-- |
  | 目標縮放跳超過 25%（這項有速度上限，等於必然是 0） | 139 | 0 |
  | 實際縮放方向反轉 | 45 | 15 |
  | 主角在畫面內（6 場平均） | 90% | 97% |
  | 主角的目標在畫面內 | 83% | 89%（有一場 65%） |
  | 奧義施法者在畫面內 | 80% | 91% |
  | 主角換人次數 | 39 | 56 |

  主角換人變多了：舊版選定後鎖 2.5～4 秒，新版最短 2 秒。實機覺得太跳就調高 `MIN_HOLD_S` 或 `STICKY_SCORE`。看過新版移動中 16 張連續畫面，沒有裁掉單位。
- **保真**：`battle_frozen` 依新取景重錄（獨立 commit）。舊圖放大 1.195 倍對齊後，戰場差異從 36.2 降到 5.5，剩縮放重取樣的細邊與大小固定的 HUD。五張地形基準沒動。
- **過程疏失**：查突進時說「12 個戰士都帶突進，6 場只放 1 次」是錯的：`play()` 依 `skillIds` 重建 `skills`，探針改 `skills` 被蓋掉了。改 `skillIds` 重跑是 21 次施放。第一次量鏡頭的探針也忘了開局，先交出過一份 0 單位的數字。

### BK. 2026-11-03 技能效果契約：每種效果都用真引擎驗過（主代理）
結論：新增 `tests/SkillEffectContract.test.ts`（35 項），用真的引擎跑 tick，看單位行為和數值，每個控制都有對照組。查到 3 個真問題並修好，修之前前兩個測試確實失敗。

- **變羊**：只有物理和畫面在讀，單位照常施法、走路。改走 `Effects.isIncapacitated`（暈眩、變羊共用）。
- **無敵**：擋得住直接傷害，擋不住持續傷害和危害區。改在 `applyDirectDamage` 擋，真實傷害（墜落、反噬）照扣。
- **`sr_a5`**：漏寫 `ccType`，補成原本數值的持續治療。
- **有效但原本沒驗過的**：暈眩、放逐、定身、沉默、恐懼、嘲諷、致盲、易傷、護盾、持續傷害與治療、加速、緩速、反傷、吸血、擊退、拉引、突進、燃魔、回魔、斬殺、反噬、自我控制、多段命中、四種危害區。
- **平衡**：1500 場 seed 21，藍方 803→797 勝，`mr_a3` 43.6%→45.3%（單次 n≈300，在誤差內）。
- **架構**：不是標準 ECS。`Agent` 是 74 個欄位的純資料類別，效果是固定槽位，系統依序跑，沒有元件或查詢。技能效果最多 2 個控制加 2 個附帶效果，`CCManager` 用 switch 分派，屬性還會隱性產生危害區。目前不重寫，靠契約測試守住。

### BL. 2026-11-04 技能管線重建：狀態機、動作清單、機動槽（主代理設計與引擎，Flash 實作機制與資料）
結論：技能改成四個時機的動作清單，描述承諾但沒做的機制全部真的做了，每個單位多一個機動槽。設計在 `docs/SKILL_PIPELINE_DESIGN.md`。

- **重構段（不改玩法）**：技能狀態機、狀態阻擋表、150 招遷移到動作清單、隱性危害區變明寫資料。`npm run balance:fingerprint` 180 場全部相同；故意讓恐懼不擋施法時 91 場不同、測試失敗 3 項。
- **機制**：穿透、破盾、必中、低血增傷、隨機傷害、驅散、機率、隨機負面、彈跳連鎖、直線貫穿、交換位置、瞬移、後撤、陷阱，`tests/SkillMechanics.test.ts` 每項都有對照組。圖騰沒有另做地面物件：`sr_a3` 描述是範圍回血，現況就是。
- **機動槽實戰（90 場，含 30 場大逃殺）**：遊俠、法師、輔助後撤的目標距離 1.6～1.7→3.4～4.2；戰士突進 3.7→1.4。鉤子用真引擎驗過（距離 4→1）；統計當下量不到，因為投射物還沒到。每個單位每場放 1.7～3.9 次。
- **平衡（只有 5v5，數值還沒調）**：藍方 54.7%（seed 21，兩邊站位各 750 場：靠左 52.4%、靠右 57.1%），平均約 19 秒。**更正（11-04）**：原本寫 51.9% 是錯的，當時下 `--swap`，`batch-sim` 只認 `--swapSides`，參數被忽略，1500 場全是靠左站位。後面各招的極端值來自那次單邊的 1500 場。奧義 `rr_u3` 63、`sb_u5` 61，`rr_u1` 40、`mr_u3` 41。主動 `rb_a4` 59、`wb_a2` 59，`mr_a3` 37、`rr_a5` 41。普攻 `sb_b2` 58，`rr_b2` 37、`tr_b2` 39。機動 `tb_m1` 56，`tr_m2` 45、`rr_m1` 45。機動技每招每場放 0.3（`mr_m2`）～2.0（`tr_m1`）次。
- **實跑**：`runtime-smoke` 通過；機動技連續畫面（鉤、突進、推開各 6 張）沒有破圖，頁面錯誤 0；`perf:guard` 通過（17.5 ms）。`battle_frozen` 重錄，地形 5 張沒變。
- **和設計不同的地方**：`wb_a5`、`rb_a3` 原訂多段，主動技沒有多段視覺支援，改單發；`mb_u3` 原訂加 200 傷，會違反奧義視覺規則 C7，先不加。兩項都留給平衡輪。
- **順手修的錯**：第一包資料把緩速寫成 30（`SLOW.value` 是比例），審第二包時發現，連測試一起改。`hasGapCloser` 改成只算拉人：突進爬不上牆，算進去會讓單位鎖定打不到的目標。
- **派工**：Flash high 跑 4 包（測試遷移 11 分鐘、機制兩包 13、18 分鐘、資料 19 分鐘），全部一次過，碰到無權改的項目都停下回報。做法：主代理先加好型別、寫好紅色驗收，Flash 只補實作。

合約效果：

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 提示詞附主代理先寫好的紅色驗收與型別，測試列為受保護 | 4 包都沒動驗收；3 包回報了無權解決的失敗（`tb_b2` 關鍵字、`DashSkillVisuals`、`flatSkill` 型別） | helped |
### BM. 2026-11-04 導播改框主角與目標：三種景別、鏡頭視窗（主代理設計與驗收，agy Flash high 實作兩包）
結論：鏡頭不再框全場，只框主角和它的目標。手機「比這一對該有的遠 30% 以上」從 55% 降到 23%（大逃殺 54%→14%），桌機 87%→3%。手感要使用者實機確認。

- **起因**：使用者覺得鏡頭莫名拉很遠、剩少數人又不拉近，也看了自己舊的 FCS 3D 導播。探針量到兩個不同原因：拉遠有 82～91% 是群組算的（奧義範圍中心、已離場與已死成員占 68～86%），活著 5 人以上時群組解出的縮放幾乎等於框全場；不拉近是鏡頭太慢（跟隨時間常數 4 秒、縮放 5 秒），剩兩人的階段只有 1.5～3 秒。
- **做法**：
  - `DirectorFight`：只有主角和目標決定鏡頭。主角還在走路且目標超過 `WALK_TARGET_RADIUS_PX` 時先不框目標；舊目標多留 `MEMBER_LINGER_S`，死者立刻離開。
  - `ShotZoomController`：特寫、中景、全景三種景別，縮放不再連續呼吸。往外差到 `SHOT_OUT_MARGIN`、往內要有 `SHOT_IN_MARGIN` 才換；換過後 `SHOT_MIN_HOLD_S` 內不再拉近，有人倒下時解除。每次換景別是一次緩進緩出。縮放長寬分開算，比較時用未夾的值，否則桌機永遠拉不近。
  - `CameraWindow`：焦點在框內鏡頭不動；Y 的框比 X 大，跳躍、擊飛不點頭。`FocusBlend`：換主角時焦點一次緩動。
  - 接戰前才框全部人。主角倒下時接它正在打的人，鏡頭留在同一場架。別處的奧義不再拉鏡頭，主角看滿 `ULT_CUT_HOLD_S` 才能被奧義搶走，`MIN_HOLD_S` 2→5。`directorMax` 1.6→2.2，跟隨與縮放剛度 0.25／0.2→3／4。刪 `CameraTargetGroup` 與縮放死區。
- **第一版不及格**：照原規格把「正在打主角的人」也框進來，手機 81% 停在全景，縮放比舊版還遠，反轉 12.8 次／分。探針 `主角到目標距離中位 219 px`，只框這一對放得下，才改成一對。也驗證了 FCS 的核心：戰鬥只看一對，Target Group 只用在佈陣。
- **量測**（新舊同一把尺，隨機對局，不是同一場；手機 5v5 各約 90 秒、大逃殺 4×3 各約 90 秒、桌機 5v5 各 72 秒）。最後一次調校把 `SHOT_OUT_BLEND_S` 0.7→1，之後只重跑測試與保真，這張表沒重量：

  | 項目 | 手機 5v5 舊→新 | 手機 4×3 舊→新 | 桌機 5v5 舊→新 |
  | :-- | :-- | :-- | :-- |
  | 縮放中位 | 0.61→0.71 | 0.63→1.15 | 1.25→2.20 |
  | 比主角＋目標遠 30%+ | 55%→23% | 54%→14% | 87%→3% |
  | 主角在畫面內 | 89%→94% | 83%→95% | 100%→99% |
  | 主角的目標在畫面內 | 85%→92% | 89%→96% | 100%→99% |
  | 奧義施法者在畫面內 | 0.87→0.64 | 0.82→0.75 | 1.00→0.87 |
  | 畫面內單位數中位 | 7→5 | 7→5 | 13→7 |
  | 換主角（次／分） | 22→14.5 | 24.6→15.4 | 25→15.8 |
  | 縮放方向反轉（次／分） | 9.4→13.2 | 7.5→8.3 | 12.5→1.7 |
  | 鏡頭螢幕速度 P95（px／秒） | 27→151 | 28→152 | 46→430 |
  | 畫面中心 1/4 短邊內沒有單位 | 6%→10% | 7%→36% | 0%→12% |

  變差的項目：別處的奧義較常拍不到（設計取捨）；鏡頭換位比以前快；手機反轉略多；這一對拉開時畫面中心是空的。剩 2 人的樣本太少（5v5 只有 2 秒），不能當結論；大逃殺剩 2 人 27 秒，縮放 1.16，比該有的遠 30%+ 0%。
- **驗證**：lint、1340 項測試、build、knip、smoke（battleTime 0.52→4.57）、`perf:guard` 全過。看過手機與桌機移動中各 16 張連續畫面。`battle_frozen` 依新取景重錄（獨立 commit）：舊圖放大 2.08 倍對齊後差異 43.63→7.29，剩邊緣重取樣與大小固定的 HUD；五張地形基準沒動，數字和改前相同。
- **派工**：主代理先加常數、型別、紅色驗收，Flash high 兩包都一次過，沒動驗收（第一包 24 項、第二包 16 項）。之後依量測改的一對取景、景別門檻由主代理直接做。第一次派工因為 clone 裡沒有 `tools/ui-e2e/out/` 而沒真的啟動。
- **探針疏失**：第一次探針照舊按 `START SIMULATION`，離開展示模式，打完一局就停，240 秒只有 12 秒交戰；已作廢重跑。
### BN. 2026-11-04 導播拉近後 iPhone 分頁一直被回收：貼地畫布改成借還（主代理）
結論：BM 推上去後使用者的 iPhone 顯示「重複發生問題」。iPhone 解析度（393×852、DPR 3）實跑，畫布記憶體最高 957～1147 MB，上一版 666 MB。修後連跑 8 局最高 589 MB。Safari 的實際上限量不到，分頁不再被回收要使用者實機確認。

- **根因**：`GroundDrape` 的懸空平面（詠唱環）畫布綁在登記陣列的位置上，平面換個位置就多開一組（來源圖加三色層共 4 張），要整整 120 幀沒用到才放掉；尺寸又隨縮放平方變大。鏡頭拉近後 1024²×144 張，`GroundDrape` 單獨 208 張、737 MB。上一版鏡頭遠，同樣的洩漏只到 640²×80 張，所以之前只是偶爾被回收。
- **修法**：畫布組每幀借還（`PlaneSurface`），同時有幾個平面就只有幾組；觸控裝置每個平面單邊上限 `MAX_PLANE_PX_TOUCH` 640、地塊烘焙倍率上限 `MAX_SCALE_TOUCH` 2。桌機不受影響，`battle_frozen` 0 差異，五張地形數字不變。
- **量測**（同一支探針 `tools/ui-e2e/out/mem-probe.mjs`，隨機對局）：

  | 項目 | 上一版（BM 之前） | BM | 借還 | 借還＋上限 |
  | :-- | :-- | :-- | :-- | :-- |
  | 畫布最高（MB） | 666 | 957～1147 | 700 | 589 |
  | 畫布中位（MB） | 464 | 581～600 | 499 | 497 |
  | `GroundDrape`（MB） | — | 737 | 224 | 97 |
  | 地塊 `TerrainRenderer`（MB） | — | 148 | 105 | 58 |
  | 跑了幾秒 | 80 | 60～80 | 80 | 200 |

  現在最大的是 `VFXPartStore` 236 MB，它有依品質階層的位元組上限，這輪沒動。
- **驗證**：lint、1343 項測試（新增 `tests/GroundDrapePool.test.ts`，舊的 `GroundDrape` 跑同一份會失敗）、build、knip、smoke、`perf:guard` 全過；看過 DPR 3 手機移動中連續畫面，詠唱環沒有破圖。
- **BM 的疏失**：BM 推送前只比了鏡頭數字，沒量記憶體，而 HANDOFF 早就記著手機分頁會被回收。放大鏡頭會讓所有依裝置縮放配置的畫布變大，動到縮放範圍時要跑 `mem-probe` 比對。
### BO. 2026-11-04 音訊喚醒：手勢每次都試、被打斷能回來（主代理設計與驗收，agy Flash high 實作）
結論：使用者 iPhone 有時完全沒聲音，要重新整理才有機會恢復。真瀏覽器重現兩個卡死點，修後都能自己回來；iOS 上是否解決要使用者實機確認。

- **根因（程式碼與重現）**：
  - 手勢只聽 `pointerdown`、`keydown`，而且只試一次。依 HTML 規範觸控的 `pointerdown` 不算使用者手勢，`resume()` 可能無效，但 `isUnlocked` 照樣設 true、監聽也移除，之後怎麼點都不再試。這點桌機 Chromium 重現不出來（合成事件照樣喚醒），是依規範推論。
  - `resume()` 只認 `suspended`；iOS 被來電或其他 App 打斷時是 `interrupted`，回不來。探針：context 被停之後再點，仍是 `suspended`。
  - `blur` 把總音量淡到 0，只有 `focus` 會恢復。探針：`blur` 後回到頁面、再點畫面，總音量都還是 0。
  - context 停住時 `playCue` 照樣建立 source，`onended` 不會來，24 個發聲槽被佔滿。
- **修法**（只動 `engine/audio/AudioEngine.ts`）：手勢監聽 `pointerdown`、`pointerup`、`touchend`、`click`、`keydown`，整個生命週期都在；`isUnlocked` 只在 context 真的跑起來才設；`statechange`、回到頁面、`pageshow`、解除靜音都會試著喚醒；總音量在回到頁面、`pageshow`、手勢時也會恢復；context 沒在跑時音效直接丟掉。頁面隱藏時不喚醒。
- **驗證**：新增 `tests/AudioWake.test.ts` 19 項（派工前 12 項失敗）；lint、測試、build、knip、smoke 全過。`tools/ui-e2e/out/audio-wake-probe.mjs` 用真自動播放政策跑：被停之後 context 回到 `running`；`blur` 後回到頁面總音量 0→0.64。
- **派工**：主代理先加常數、寫紅色驗收，Flash high 一次過，沒動驗收。主代理收尾把兩份重複的恢復邏輯併成 `tryResume`，拿掉多餘的 `typeof res.then` 防護，整理混雜的行尾。
- **沒做**：解碼或下載失敗會讓音檔整場標記失敗（`failedAssets`），這輪沒有證據是它，沒動；音樂有合成鋪底，不會全靜音。iPhone 側邊靜音開關會關掉 Web Audio，重新整理也救不回來，要改得用 `navigator.audioSession`，是產品決定，留給使用者。
- **實機回饋（同日）**：導播焦點、拉近、景別頻率、畫質、記憶體都 OK，分頁不再回收。通常穩定 40～60 FPS，20 人岩漿低於 20。
- **實機確認（11-05）**：使用者確認音效喚醒好了。
- **收尾（11-05）**：`mem-probe` 收進 `tools/ui-e2e/`，掛 `npm run perf:mem`，沒有單位或頁面出錯時退出碼 1；iPhone 解析度跑 40 秒，畫布最高 472 MB。README 的數字對照資料與型別：170 招、9 種元素、19 種狀態、17 種動作、12 招多段都對；「19 種控場」改成「19 種狀態」，因為其中有增益；「7 種彈道視覺」實際是 20 種外觀（6 種形狀、4 種飛行軌跡）。

### BP. 2026-11-04 UI 全面改版（主代理設計與審查，agy 多線、Sonnet、GPT Astra 與 Sol 參與）
結論：UI 改成純投影加共用元件庫，視窗層級、毛玻璃材質、行為樹獨立視窗、開場標題都照使用者要求做完。實機手感待使用者確認。

- **驗收（合併前最後一次，feat/ui-refresh）**：`npm test` 1371 項通過；`npm run audit:ui -- all` 43 檔 0 違規；`e2e:ui`、`e2e:gallery` 全過；`perf:fidelity` 六場景通過且未重錄；`perf:guard` 通過。8 種視窗最大化 0/384 遮擋，巢狀模糊 0，小於 24px 的控制項 0，原生 `<select>` 0。
- **架構**：`hooks/useEnginePort`（`useView`、`useViewOf`、`useCommands`）是 UI 碰引擎的入口；`engine/systems/ui/views/` 放 selector；選取改 `hooks/useSelection`；`session.timeScale` 移除。`types.ts` 的 `ViewCommand`／`GameCommand` 分類是給下一輪用的。
- **元件**：`components/ui/primitives/`，`?ui-gallery` 可看全部（動態載入）。原生 `<select>` 換 Radix，emoji 換 lucide。
- **基準**：樣式基準重錄兩次，各自獨立 commit，最後一次只動 `showcase_card`、`showcase_enter_btn`。
- **順手修的**：手機寬度下重新註冊視窗會蓋掉開啟狀態，START 因此消失；`drag pan` 從固定座標起手，隨機地圖上會按到單位或障礙物而偶發失敗，改從空格起手。
- **派工數字**：agy 同時跑 4 條可行；agy 的 Claude 池一個大包就吃光 5 小時窗（L3 中途 429，主代理補完）；GPT 視覺審查抓到最大化視窗蓋住子視窗。最後一輪 GPT 回報 5 項，修 3 項，1 項看截圖判定誤報（log 字型），1 項是素材（見 HANDOFF）。
- **上線後使用者回報（11-05）**：視窗卷軸拖不動，因為 8px 的縮放把手整條蓋在 8px 的卷軸上，內容改成讓開把手。選單文字重疊與沒靠左，因為 `cn` 不解 class 衝突，`h-auto`、`justify-start` 輸給按鈕內建值；`Button` 加 `size="auto"`、`align`，稽核加 `button-override` 規則。Playwright 無頭模式預設隱藏卷軸，e2e 改驗點擊落點，真拖動用探針另跑（捲動 0 到 5145）。
- **手機實機（11-05）**：播放列的「開始」「速度」文字佔位，版面換成兩列又被撐大。改純圖示單列，桌機與手機同一套版面，寬度隨內容；靜態稽核與 e2e 都加了檢查。
- **主代理犯的錯**：兩次用 `;` 把 commit 接在測試後面，測試失敗仍提交，事後補修正 commit。

### BQ. 2026-11-05 機動技射程與落點（主代理清查、驗收與修正，GPT Sol 實作）
結論：機動技不再吃高度，突進與後撤改成範圍內選落點，機動擊退與鉤子不再把人弄出場。5v5 每場墜落死 0.60→0.17～0.20，大逃殺 100 場 145→37。手感待實機確認。

- **起因**：使用者問站高地會不會飛全場或掉場外。探針：突進 5→7 格、鉤子 6→8 格（地圖 8～9 × 10～11 格）；突進沒有格數上限；後撤一半落在警告格；鉤子把人拉過施法者；墜落死約 70% 死前 4 秒內被機動技移動過。
- **做法**：`engine/systems/combat/LandingPlanner.ts`（合法落點與評分分開，手動選落點時可直接用）；`getSkillRange` 統一技能射程；`ActivationMet` 沒有落點就不放；`npm run balance:mobility` 是實戰驗收，含次數下限。
- **量測**（200 場，seed 31；`npm run balance:mobility`，seed 47 同樣全過）：

  | 項目 | 改前 | 改後 |
  | :-- | :-- | :-- |
  | 機動突進 最大位移 | 7 格 | 5 格 |
  | 機動突進 目標超過資料射程 | 22.9% | 0.6% |
  | 機動突進 隔空打中（最遠距離） | 22.5%（8 格） | 0（1 格） |
  | 機動突進 沒動也沒貼身 | 未單獨量（位移為 0 共 16.9%） | 4.5% |
  | 機動突進 每場次數 | 1.66 | 1.67 |
  | 後撤 落警告格 | 49.7% | 0 |
  | 後撤 貼場邊 | 49.9% | 0.6% |
  | 後撤之後墜落死 | 21 次 | 0 |
  | 後撤 每場次數 | 2.6 | 2.45 |
  | 瞬移 落警告或危害 | 41.7% | 0 |
  | 鉤子穿過施法者／拉出場 | 107／5 次 | 0 |
  | 機動擊退推出場 | 59 次 | 0 |
  | 每場墜落死 | 0.60 | 0.17 |

- **其他實測**：藍方勝率靠左 52.4→52.9%、靠右 57.1→58.4%（seed 21，各 750 場，±3.6%）。`balance:idle` 100 場（seed 21）：雙陣營墜落死 54→23、發呆占比 0.76→0.68%；大逃殺墜落死 145→37、發呆占比 0.44→0.38%，最長連續發呆 2.46→4.99 秒（只比最長一筆，沒追原因）。`npm test` 1399 項通過；lint、knip、build、`runtime-smoke`、`perf:guard` 通過。`battle_frozen` 重錄（地形 5 張通過），`tools/balance/fingerprint.baseline.json` 重錄（180 場全部不同，行為刻意改變）。
- **審查時主代理改的**（GPT 交回時 2 項門檻沒過、5 項測試失敗，它照停下條件回報，沒有動驗證）：已經貼身還換格（`DashMotion` 抓到）；`ActivationMet` 每個 AI 週期都先跑規劃，改成便宜條件先看、冷卻與詠唱中不跑；奧義也被改成要貼身才打中，違反定案，收回只限機動技；單體鉤子改走六角直線，才會正好停在身邊；`calculateKnockback` 的 boolean 聯集參數拿掉。
- **這輪多修的**：`mb_m1`、`mr_m1`、`sb_m2`、`sr_m2` 射程 3，先跳開再判定射程，幾乎打不中描述承諾的近敵，改成打跳開前瞄準的目標。這幾招的傷害與緩速因此變多，平衡輪要看。
- **驗收門檻改過一次**：「突進位移為 0 ≤3%」改成「沒動也沒貼身 ≤5%」。目標自己走到身邊時不動是對的；剩下的 4.5% 多半是詠唱 0.2～0.3 秒內路被擋（200 場 15 次：路被擋 13、目標跑出射程 1、目標已死 1）。試過選定目標後再確認落點，兩組種子數字完全不變，已拿掉。另外探針改成沒移動不算落點、已在虛空裡的單位不算被拉出場，兩項都是量測錯誤（瞬移 2.08%、拉出場 1 次都來自這裡）。
- **沒做**：大逃殺的 `balance:mobility` 門檻（探針只跑 5v5）；手動選落點的 UI；彈跳等其他技能的平衡。
- **回退**：這輪的 commit 各自可 revert（驗收、實作、基準重錄、文件）；只想恢復機動擊退出場，把 `CCManager.calculateKnockback` 的 `ringOut` 改回 `kind === 'KNOCKBACK'`。
## 3. 更早的輪次與審查修補

- **效能四（2026-10-12 合併）**：`?perf` HUD、`perf:frames`／`perf:attribution`、去 `shadowBlur`、`VFX_BUDGET`。我調過品質治理器門檻（`RENDER_QUALITY.DOWN_MS` 14／`UP_MS` 9）。當時列的殘留熱點（`TextPainter`、`ProjectileDrawer`、`ProceduralPainter` 等）已在 2026-10-19 全部清除或零件化（§3 K）。
- **美術（合併）**：KayKit 預渲染精靈 10 張（`public/assets/units`，manifest 在同目錄）＋地形貼圖 10 張＋粒子貼圖 5 張；體型軸 `Team×Role×BodyType`（MALE 有素材）。
- **AI Studio 的「美術修正輪」（`8c014d1`）— 我審查後修補的重點**：
  1. **畫面凍結**：`useGameApp` 在 React StrictMode 清理時立刻 `engine.destroy()` 並重用 → 引擎永遠停止。已改為**延後一個 tick 銷毀、重新掛載則取消**。
  2. **誤刪必要檔案**：它把 `ImperialTokenFactory`／`CovenantTokenFactory`（仍負責單位腳下底座與職業圖示）當舊管線刪掉，底座變成實心圓。已從 `b4b0b20` 復原（連同 `MaterialPainter`、`imperial.ts`／`covenant.ts`／`types.ts`／`index.ts`、`materialConfig.ts`、`UnitFactory.ts`）。
  3. **地形烘焙卡頓**（熔岩地圖個位數 FPS 的主因）：快取鍵含浮動相位×縮放級距，容量滿時**整個清空**造成重烘焙風暴。已加「每時間窗烘焙預算＋借用相鄰縮放級距 sprite」與「只丟舊縮放級距」（`RENDER_CACHE.BAKE_BUDGET_MS`／`BAKE_WINDOW_MS`、`TerrainBlockCache.ts`）。**使用者仍需在熔岩圖實測**；若仍卡，開 `?perf` 重現後在 console 貼 `JSON.stringify(window.__PERF_SPIKES__)`（尖峰記錄器已內建，含各階段耗時與 `terrainCache` hits／misses／evictions）。
  4. **BGM 疊音**：AI Studio 的共享引擎＋擁有者計數＋請求序號修法**使用者已確認修好**。
  5. 其他：角色大小 `UNIT_SPRITE.targetHeightCanvasUnits=59`（護盾稜柱為上限，測試遍歷全部影格）；護盾高度現在**自動貼合角色頭頂**（`SHIELD_VISUAL.headMargin`、`computeShieldGeometry`，飛行單位跟隨 body center）；`battle_frozen` 基準因單位變大已重錄一次（5 個地形基準仍 0 差異）。

### BR. 2026-11-06 單位狀態美術與 Inspector 狀態面板（GPT Astra 設計與原型、GPT Sol 實作，agy Sonnet 與 Sol 初審，主代理裁定）
- 使用者要求：狀態表現在模型本身，不在單位身上貼圖示（第一版身側符號被否決），參考 LoL。原型三輪，使用者只採用點名的：暈眩（頭上小星環＋失衡）、變羊（Blender 重烘、腿剩 30%、無項圈）、定身（粗藤蔓）、燃燒（火舌附身）、中毒（全身染綠＋泡泡）。其餘狀態、圖示列、血條、浮字維持原樣（同環境 A/B 0 像素差異）。未採用的原型與評語見 HANDOFF N。
- 中毒用固定 8 頁的外觀快取（8.0 MiB），draw 路徑無逐單位裁切、filter、離屏；20 人實戰 8 種外觀同時中毒，顯色後退回原色 849→0 幀，首次顯色最多晚 13 幀。定身改四段深度帶，不再重疊兩次。
- 資料：`StatusQueries` 正規化 17 槽＋護盾、`STATUS_OBSERVATION` 顯示用觀測事件（不派送 HUD／音效）與 `StatusPresentationSystem` 記錄來源；放逐不再被 Inspector 當成死亡。指紋三模式 60/60 相同，觀測開關 3600 tick 的 sourceId、DR、RNG 零差異。
- Inspector STATUS 分頁新增 ACTIVE EFFECTS：依 CONTROL／DAMAGE & WEAKEN／RECOVERY & PROTECT 分組，剩餘時間、施加者、來源跳轉（只改選取，不改觀看陣營）；手機底部面板。面板圖示用正確置中重烘，圖示列的舊烘焙不動。
- 驗證（GPT 在沙盒、主代理在沙盒外補跑完整測試）：lint、build、knip、audit:ui、e2e:ui（style 0 差異）、runtime-smoke、verify:coords、perf:guard、perf:mem。iPhone 實機未測。

### BS. 2026-11-07 美術輪關卡與驗證四級（主代理，借鑑 awesome-gamedev-agent-skills）
- 新增 `art-round` skill：先寫視覺系統簡報，先讓一個代表素材通過，才成組量產；並列出風格跑掉的訊號（跑掉就回基準圖重做）。起因是狀態美術第二、三版整組做完才被整組否決（BR）。新增 `tools/assets/art-board.py`：把候選圖以實際高度貼在真實戰場截圖上，附灰階與放大格；候選沒有透明像素時退出碼 1。
- 驗證分四級（實跑／靜態／備妥未跑／未驗證）寫進 `agent-prompt` 回報格式與範本、`review-round` 審查與 HANDOFF §3、`render-verify` 回報。
- 驗證：`art-board.py` 用羊素材加四張保真截圖實跑，並測試不透明候選（退出碼 1）、缺檔（退出碼 2）；`npm test` 147 檔 1462 項通過；lint 通過；Codex 副本已同步。

- 探針狀態快照 `tools/ui-e2e/lib/diag.mjs`：`captureDiag` 讓截圖和狀態 JSON 一定是同一幀，`createScenario` 逐步檢查中間狀態、0 單位直接判失敗、結尾印 `Summary:` 並回傳退出碼；寫進 `render-verify` §5。一次性探針實跑：3 步通過時退出碼 0，加一步故意失敗時退出碼 1，截圖上的追蹤 ID 與 JSON 過濾出的單位一致。檢查腳本盤點：runtime-smoke、fidelity、coords、perf-ab、audit:ui、e2e:ui、perf:mem、fingerprint、mobility 失敗時都已經回非零，不改。

| 合約改動 | 實際造成的行為差異 | 判定 |
| :-- | :-- | :-- |
| `art-round` skill、驗證四級 | 尚未有一輪用過；下一個美術輪（羊重做，HANDOFF F）再判定 | no effect（待觀察） |
| `render-verify` §5 探針快照與情境鏈 | 尚未有一輪用過 | no effect（待觀察） |

### BT. 2026-11-09 圖示列置中修正；I-3 攻擊格認領查無根因、撤銷（主代理）
- `StatusStripPainter.bakeIcon` 把零件錨點放在 `c + (w/2 − anchorX)·k`，外框中心反而偏兩倍；旋轉零件的位移向量也要跟著轉。一次性探針（烘焙 60 px）：外框中心最大偏移 22→3.5 px，被裁圖示 4→0（BANISH、VULNERABLE、BURN、HASTE），對照圖肉眼確認。runtime-smoke 通過、perf:guard 通過、lint／test／build 綠。
- I-3 基準（main 31cbd7a5，`ai-idle-sim` 200 場 seed 21）：全戰士繞圈 1.03%（目標 1.5% 已達；HANDOFF 的 1.90% 是 11-03 的數字）、路徑重算 0.40／秒、≥3 秒發呆 0。雙陣營戰士繞圈 3.54%。在 CIRCDIAG 加「目標鄰格是否全被佔」標記重跑 TEAMS：前 14 類繞圈樣本全部是鄰格有空位（佔滿 0 秒），約 6 成是目標在鄰格、自己沒在走路卻有位移（攻擊或技能位移），約 4 成是走路中繞著靜止目標（有空格）。攻擊格認領沒有對應的根因，不做；診斷改動只在一次性 clone，沒進版控。

### BU. 2026-11-09 可玩地基 L1 指令佇列＋L3 固定步長（主代理）
- `engine/core/CommandQueue.ts`：戰鬥中的 `GameCommand` 排到下一個 tick 開頭套用（`GameEngine.tick` 開頭 `uiCommands.flushQueued()`），連同 `state.time.tick`（新欄位，唯一寫入者 `TimeSystem.tick`）記進 `engine.commands.log`；畫面指令（`VIEW_COMMAND_TYPES`，型別檢查與 `ViewCommand` 一致）立即套用不記錄；`STOP_GAME`、`SET_TIME_SCALE`、`SET_BATTLE_SETUP`、`SET_SHOWCASE_MODE` 戰鬥中也立即套用，立即套用前先清佇列保持順序。`clear()` 清紀錄。
- `engine/core/FixedStep.ts`＋`useGameLoop`：每個 tick 固定 1/60 秒（`GAME_LOOP_PARAM.SIM_HZ`），倍率只決定每幀跑幾個 tick，上限 15（`MAX_TICKS_PER_FRAME`，取代 `MAX_ACCUMULATOR_MS` 250）。
- `tests/CommandQueue.test.ts` 9 則：步長規劃、佇列時序與順序、同種子＋紀錄重播出同一場（600 tick，含戰鬥中的 `EDIT_AGENT`、`SET_OBSTACLE`）、不送指令結果不同（防空測）、倍率 5 倍與 1 倍結果相同。`UltCastTiming` 一則改成送指令後跑一個 tick 再檢查（語意改變，規則不變）。
- 驗證：lint、`npm test`、build、knip 通過；`balance:fingerprint` TEAMS／ROYALE／SQUADS 各 60/60 完全相同；runtime-smoke、perf:guard 通過；實跑探針（真實 rAF）battleTime／真實時間在 0.5／1／5 倍是 0.50／1.00／4.97，戰鬥中的 `EDIT_AGENT` 先排隊、下一幀套用並記錄。還沒在手機上試高倍率（5 倍時每幀跑 5 個 tick）。

### BV. 2026-11-10 20 人岩漿掉幀：實機 A/B 四輪查無單一原因；固定階層修正（主代理）
- 做法：`diagnostics/PhoneAB.ts`（`?phoneab`，已刪，要用從 git 取 commit db9cb667）合併進 main 推上 Pages，使用者在 iPhone 跑。岩漿 20 人、每 4 秒一對奧義、不死。
- 第一輪（固定階層 1、無導播、無縮圈，每段 14 秒）：現況 52.8 FPS，關液面 49.0／34.9、關漂浮 40.3、關環境粒子 36.9、三項全關 39.8、沙漠 48.0；FPS 隨發熱 52.8→34.9；JS 2.2～4.3 ms 對每幀 19～29 ms。液面不是原因（BH 那輪的「液面在雜訊內」量的是沒有液面的沙漠）。
- 第二輪（每項前後夾基準）：階層 0 色調分級 45.3 對 52.3／52.8；導播 49.7（手機上沒拉近）；縮圈 42.0、低 5% 19.8（基準低 5% 36.5／25.9）；實際設定 43.5、低 5% 20.6、自動降到階層 3。
- 第三輪（縮圈全開，每段 24 秒）：關警告疊層 17.8 ms 對 24.5／23.1；塌陷後 1.5 秒平均和警告期相同；每次塌陷重烘 27～54 塊地塊。
- 第四輪（比較警告格畫法）：現況 19.6／18.2／20.9／25.0 ms，不切混色 23.0、不 save 18.2、**關警告 22.0**——推翻第三輪；同設定的現況四次相差 6.8 ms。
- 結論：成本分散在 GPU，沒有單一開關能救；這套量法的雜訊約 ±3.5 ms，第三輪的 6 ms 是雜訊。沒改渲染。
- 修正：`createQualityGovernor` 自己記一份釘死狀態，執行期 `setPinnedTier` 會被它的 `forceSetQualityTier` 蓋掉（第一輪「不漂浮」結束在階層 3、BH 的「釘死的階層會被改掉」都是這個）。現在尊重模組層釘死值，`tests/RenderQuality.test.ts` 加一則。只影響診斷，正式遊玩不呼叫 `setPinnedTier`。

### BW. 2026-11-17 優化開案書 S1 平衡工具步長對齊、S2 開戰快照＋種子（主代理）
- **S1**：`tools/balance/` 的 batch-sim、ai-idle-sim、sim-fingerprint、mobility-probe 預設步長改讀 `GAME_LOOP_PARAM.SIM_HZ`（1/60），`--dt` 保留做 A/B；依 tick 寫的門檻改成秒（指紋取樣 0.5 秒、idle-sim「在走」15 px／秒）；工具改傳 `GameEngine({ audio: false })`。`tests/BalanceToolStep.test.ts` 擋寫死的 1/30。指紋基準重錄（獨立 commit），之後連跑兩次 180/180 相同。
- S1 停下條件沒觸發：`balance:idle` 200 場改前後（TEAMS／MELEE／ROYALE）發呆與繞圈差距都在 0.4 個百分點內（TEAMS 戰士繞圈 3.46→3.33%、MELEE 1.17→0.80%）。`balance:sim --battles=400 --seed=21`：dt 0.0167、藍方 55.2%、平均 19.1 秒、24.1 秒跑完。
- **S2**：`engine/core/MatchSnapshot.ts` 實作 `captureMatch`／`restoreMatch`／`matchStartOf`／`battleLogOf`；`CommandQueue` 記起點（`beginMatch`／`endMatch`／`battleLog`）。`START_GAME` 只在 tick 0（開新的一場）擷取快照、播種、設體型鹽；tick > 0 是暫停後繼續（`togglePlay` 用 STOP／START 暫停），不重擷取。沒給種子時 `UICommandSystem.freshSeed` 產生並寫回紀錄。`RESET_GAME` 有起點就還原快照（地形與佈陣不再重新生成），`CLEAR_BOARD` 丟掉起點。
- 跟著改的隱藏狀態：①引擎技能庫改成出廠副本（`factorySkills`，以前是淺拷貝，`UPDATE_SKILL` 會改到 `DEFAULT_SKILL_DB` 和別的引擎）；②`AgentManager.matchSalt` 從靜態欄位改成每顆引擎一份（`engine.agentManager.matchSalt`，初值 0），靜態版讓同一行程的第二顆引擎體型跟著上一顆的種子跑；③`clear()` 補清 `state.finalHex`；④`addAgent` 加 `idOverride`、`GameEngine` 加 `entityCounter`／`restoreEntityCounter`（Facade 刻意變更）。
- `hooks/useGameApp.ts` 改用 `engine/math/rng.ts` 的佈陣流（`setupRandom`，獨立 mulberry32 狀態，首次使用時由 Math.random 起始），刪掉對齊舊序列的空抽；外觀鹽改用 hook 自己的 `lookSaltRef`。測試的 `new GameEngine()` 改 `{ audio: false }`（音訊測試除外，57 檔）。
- 改到的既有測試（不在受保護清單）：`SimState.test.ts`、`CommandQueue.test.ts` 開戰帶種子；`SkillEditor.test.ts` 改成驗出廠值不被改；`BodyTypeEditor.test.ts` 鹽改由 START_GAME 決定。所有權表 `hp` 的 lifecycle 加 `MatchSnapshot.ts`。
- 驗證：S2 契約 13 則全過；lint、`npm test`（這個分支全過）、build、knip、`balance:fingerprint` 180/180 相同；runtime-smoke battleTime 0.53→4.60；一次性生命週期探針（真實頁面）：展示模式換局換種子、0 單位站在障礙物上，手動開戰→暫停→繼續（種子不變）→RESET（地形與站位還原）→重開（新種子）全過、0 頁面錯誤。
- 兩項待決定由開案的 Fable 工作階段裁決（使用者授權）：①`battle_frozen` 只重錄這一張（獨立 commit，渲染碼 diff 為空、其他 5 張未重錄；重錄前兩次差 0.074，重錄後兩次 0.000）；保真工具擲骰前固定佈陣流。②選 A：職業→移動數值只在 `AgentManager.applyRoleMotion`，生成與 `EDIT_AGENT` 換職業共用（以前換職業只改 `role`，還原快照會分歧，TANK→MAGE 1.1/2/2/0 對 0.95/1/0/1）；`tests/RoleEditSnapshot.test.ts` 驗每個職業換過後還原重播相同。換職業後 `hp`／`maxHp`／體型仍是舊職業的（既有行為）。

### BX. 2026-11-17 優化開案書 S3 回放、seek／undo、基準回放檔（主代理）
- `engine/core/Replay.ts`：`stepSimulation` 是模擬前進的唯一入口（固定步長 `SIM_STEP_S` 只定義在這裡），`useGameLoop`、`sim-fingerprint` 與平衡工具預設路徑都改叫它（`--dt` 的 A/B 仍直接 tick），`simFingerprint.ts` 的 `DT` 改讀它。`exportReplay`／`startReplay`／`seekTo`／`takeOver`／`undoLastCommand`，S3 契約 7 則全過。
- 回放閘門：session 掛在 `engine.commands.replay`，擋不擋只看 `session.active`；`UICommandSystem` 在回放中丟掉外部的 `GameCommand`，不影響模擬的除外（`CommandQueue.isSimNeutral`：STOP／START（繼續）／`SET_TIME_SCALE`／`SET_SHOWCASE_MODE`），這幾種也不進回放檔、不餵、undo 不算。紀錄播完並超過 `endTick`、或引擎因勝負自己停下，回放自動結束（展示流程之後的清盤不會被擋）。
- 快轉：`EventBus.mute` 只放行 `UI_COMMAND`（匯流排上其他監聽者全是表現層），`GameEngine.fastForwarding` 讀它，tick 裡跳過 `director.update` 與視覺事件。seek 完發 `REPLAY_SEEKED`，renderer `resync()`＝`reset()` 去掉鏡頭重設。seek／undo 前丟掉排隊中的指令（`discardPending`）。
- **修了既有 bug（Facade 刻意變更）**：暫停後繼續（tick > 0 的 `START_GAME`）以前會重跑開局重設：戰鬥時間歸零（猝死計時、延遲傷害、多段排程跟著錯）、戰鬥紀錄被清空、AI 全部重建、動作打斷。現在 `play()` 在 tick > 0 只恢復運轉。`SET_AGENT_SKILL` 改成當下換上技能物件（以前要等暫停後繼續才生效）。「開戰前／開戰後」收成單一判斷 `GameEngine.battleStarted`（運轉中或跑過 tick）：`play()` 繼續、`START_GAME` 是否開新的一場、`addAgent` 是否當場備妥技能與 AI、`SET_AGENT_SKILL` 是否當場換技能物件都讀它（暫停中放的單位以前靠繼續時重跑 `prepareForBattle` 補 AI）。`tests/Replay.test.ts` 7 則：其中 3 則在沒修 `play()` 時失敗，「暫停中放單位／換技能／換職業後繼續並回放」與「開戰前換技能不留洞」2 則在沒有 `battleStarted` 時失敗。
- UI（使用者 11-17 定案：回放是結算畫面多一個按鈕，外觀照既有規範）：結算畫面（`VictoryOverlay`）加「回放這一場」（從開戰快照重播，含戰中指令）與「存回放」，樣式同既有的整寬次要按鈕；播放列維持原樣；系統選單只加「載入回放」（`engine/presentation/ReplayIO.ts`，選檔／下載／`public/replays` 讀取，版本不同在主控台警告）。重新開始、隨機戰場、下一關、再戰、切模式會先結束回放。回放控制由組裝層直接呼叫 `Replay.ts`，不走 `UICommand`（它們換掉整場，本身不是這一場紀錄裡的指令）。接手（`takeOver`）目前沒有 UI，留給 G3。實跑（`victory-probe.mjs`）：回放播到底 → 結算畫面存回放（endTick 1830、seed 3）→ 回放這一場 → 再播到底 tick、勝方、倖存者都相同，0 頁面錯誤。
- 基準場景：`tools/replay/record-bench.mjs` 錄 `public/replays/bench-magma-20.json`（岩漿 10v10、13×11、seed 3、1830 tick／30.5 秒、藍勝）；`?replay=<檔名>` 開機直接播；`perf:frames` 加情境 `replay_magma20`，`PERF_SCENARIOS` 可只跑指定情境。模擬改了（G1、G2）它仍播得出來，但已不是同一場。
- 驗證：lint、`npm test` 3077 則、build、knip、`balance:fingerprint` 180/180 相同；runtime-smoke battleTime 0.53→4.58；perf:guard 保真 6 張與效能護欄通過；`e2e:ui` ALL PASSED、`audit:ui -- all` 0 違規。一次性探針（真實頁面，`tools/ui-e2e/out/replay-probe.mjs`）：`?replay=` 載入 20 人岩漿 → 播到 tick 1200 → `seekTo(900)`（粒子 75→0）→ 存回放 → 播到底 tick 1830、藍勝 → 重新整理（展示模式）→ 選檔載入 → 播到底 tick 1830、藍勝、倖存者與血量相同，0 頁面錯誤；實點按鈕（`buttons-probe.mjs`）：回放中 `EDIT_AGENT` 被擋 → 按接手 → 指令在 tick 319 生效、接手鈕消失 → 按回到開頭 → 帶著 tick 319 的指令重播到底，0 頁面錯誤。seek 後第一幀的紫格與冰刺是 tick 900 當下真的存在的 ICE（剩 0.18 秒）與 GRAVITY 危害，0.2 秒內消失，不是殘留。`perf:frames` 的 `replay_magma20` 只跑過 8 秒冒煙（refreshRate 233），還沒當基準量。
### BY. 2026-11-18 優化開案書 R1 畫面插值（主代理）
- **先量（結案條件沒過，所以做）**：一次性探針 `node tools/ui-e2e/out/r1-interp-probe.mjs [interp=0]`（headed 真實 rAF，`skip=K`＝每 K 個 vsync 交一幀；239 Hz 主螢幕在另一個工作階段跑批次時實際只有 75～192 Hz）。修前移動中位移為 0 的幀：約 165 Hz 61～65%、約 118 Hz 46～50%；40 FPS 位移變異係數 0.26～0.42。開案書的門檻是 < 5% 且 < 0.15。
- **前後對照**（同一探針；指標＝每幀畫出位移 ÷（模擬每 tick 速度 × 幀時間／步長），只取模擬等速段，理想 1；三段的變異係數）：

| 設定（實測 Hz） | 不插值 `interp=0` | 契約字面（直接用 alpha） | 現在 `(gap−1+alpha)/gap` |
| :-- | :-- | :-- | :-- |
| skip1（75～192） | 0.65／1.46／1.64 | — | 0.004／0.006／0.000 |
| skip2（79～118） | 0.79／1.02／1.04 | — | 0.002／0.005／0.004 |
| skip4（46～59） | 0.28／0.21／0.20 | 0.40／0.09／0.50 | 0.001／0.002／0.006 |
| skip6（33～39） | 0.25／0.27／0.23 | 0.35／0.60／0.47 | 0.002／0.003／0.001 |

  位移為 0 的幀：修後 0～0.8%。純模型（等速，40 FPS）：不插值 1、2 交替，字面 alpha 2、1 交替，現在恆 1.5。
- **契約修正**：R1 第 2 則原本要求跨 5 個 tick 時直接用 alpha，實測比不插值更抖；回報後由 Fable 改成 `(5−1+0.5)/5`（`fix/r1-contract` 的 `0efe8f57`，本分支 cherry-pick），R1 四則全過。
- **作法**：`useGameLoop` 算 `acc/step`（沒在跑或暫停給 1）→ `GameRenderer.update` → `RenderPipeline` → `UnitFrameStore.build(..., { tick, alpha })`。store 記每個單位上一個看到的 tick 的腳點（含 physics 與屍體擊飛）與腳下高度，在排序鍵、腳下格、殘影之前插值；血條錨點改讀插值後的位置。起點是模擬狀態不是上一幀畫的位置，中間沒看到的 tick 以直線帶過。不插值：剛出現、tick 倒退、拖曳預覽、平均每 tick 超過 `UNIT_FRAME.INTERP_SNAP_PX_PER_TICK`（＝`HEX_SIZE`）。`?interp=0` 關閉（`RENDER_QUALITY.INTERP_QUERY_KEY`）。RenderSpec §3、UnitFrame 檔頭同步。
- **沒插值的**：physics.z（跳躍高度）、投射物（不經 UnitFrame，開案書列為停下條件）、跟著單位的粒子與發射點／受擊點（讀模擬位置，最多早一個 tick）。看得出來再處理。
- **驗證**：lint、`npm test` 1543 則、build、knip；`balance:fingerprint` 180/180 相同；runtime-smoke battleTime 0.52→4.55、0 頁面錯誤；perf:guard 保真 6 張與效能護欄通過。保真插值開／關數字相同（FOREST 0.651 等是既有差異；`__stepFrames` 的場景不受影響）。看圖：`tools/ui-e2e/out/r1-frames-shot.mjs` 連續 16 幀畫布，`r1-sheet.py` 拼成 `tools/ui-e2e/out/r1-shots/sheet-{on,off}{1,6}.png`；40 FPS 走路每幀間距平均，約 165 Hz 交戰中衝刺殘影黏在路徑、被牽引的單位平順、貼身排序正確，血條、底座、詠唱環不脫離，沒有殘影或跳動。實機（239 Hz、iPhone）比 `?interp=0` 還沒做（HANDOFF §3）。

### BZ. 2026-11-18 優化開案書 G2 施法目標與戰鬥目標分開（主代理）
- `Agent.castTarget` 只放友軍施法的目標；`a.target` 從此只表示戰鬥目標（敵人）。對敵與地面施法維持 `castTarget = null`，瞄準照舊讀 `a.target`／`targetHex`（契約註解與驗收都只針對友軍，沒有擴大範圍）。
- 唯一寫入者 `SkillStateMachine`：選招經 `aimCastAt`（前搖中不改，因為行為樹在前搖中照常每次決策重跑選招）、`endWindup` 清空；所有權表登記為 `single`。施法管線一律經 `castAim()`（`castTarget ?? target`）讀：`CombatSystem` 起手與結算（紀錄、`CAST_START` 目標、預警區、轉向、天降快照）、`CastingEngine` 轉向與結束後重新決策、`SkillExecutor`、`SkillActions` 的 DASH、`ProjectileSystem`、`ZoneSystem`、行為樹 `IsTargetInRange`／`MoveToOptimal`。`TargetingSystem` 的友軍黏著改讀 `castTarget`（不改的話黏著會默默消失）。
- 刪掉 `restoreCombatTarget`（11 處呼叫）與暫存戰鬥目標欄位。`CastPushPull` 地面推拉起手時照舊清 `a.target`，但不再事後找回施法前的目標，由 `HasTarget` 下次決策重新選敵。
- 新測試：`tests/CastTargetSplit.test.ts` 用完整 tick 跑一次友軍治療，前搖一開始就把友軍補到門檻以上（前搖中的選招會選不到人），拿掉前搖凍結時會失敗（突變檢查過）；`tests/SimBusListeners.test.ts` 規定模擬層（systems／ai／physics／core／math）只准監聽 `Replay.FAST_FORWARD_ALLOW` 放行的事件（現為 `UI_COMMAND`），`AudioSystem` 列允許清單。`FAST_FORWARD_ALLOW` 改為匯出。`BTOptimization` 兩則改寫成新語意。
- 量測（400 場 seed 21，改動前→後，雜訊 ±4.9 個百分點）：藍方勝率 55.2%→56.1%、靠右 57.8%→56.4%（平均 56.5%→56.25%），平均長度 19.1→19.4 秒、19.3→19.3 秒。`balance:idle` 200 場：TEAMS 各職業發呆 1.1/1.0/0.5/0.5/0.6%→1.0/0.8/0.5/0.3/0.5%，繞圈最大變動 +0.16 點（坦克 2.59→2.75%），輔助的目標切換每分鐘 38→7.1 次（以前每次對友軍施法都換一次 `a.target`）；ROYALE 發呆與繞圈都在 ±0.16 點內。開案書 G2 寫的是 600 場 ±1.5 點，這次照派工單用 400 場與雜訊門檻。
- 指紋：改動後 TEAMS 6/60、ROYALE 19/60、SQUADS 3/60 相同（預期會變），獨立 commit 重錄，之後連跑兩次 0 差異。lint、`npm test` 161 檔 1547 則、build、knip 全過；G2 契約 4 則真的通過，S2、S3 契約維持通過。
- 留下的：`engine/renderers/grid/GroundPriority.ts` 的 `isCasterCenteredTelegraph` 仍讀 `targetHex ?? target`，註解說要和建立預警區的來源一致；現有技能沒有「單體、帶 AOE 半徑、對友軍」的組合（170 招查過），所以結果不變。這一輪渲染線有 R1 在跑、不能動渲染檔，之後動到那裡時改讀 `castAim`。

### CA. 2026-11-18 優化開案書 R2 對局流程移出 React（主代理 Fable）
- 一局接一局的流程（結算停留、退場、換圖、進場、等圖集、生成、開戰）搬進 `engine/systems/match/MatchFlowSystem.ts`，用真實時間推進（`useGameLoop` 每個畫面呼叫一次），取代 `useGameApp` 的巢狀 `setTimeout`。排陣容、抽地圖、放單位在 `engine/systems/match/Deployment.ts`（純函式，亂數由呼叫端傳入），展示回合與手動的骰子、下一關、套用設定共用。
- 階段多半由引擎狀態當場推導（打完了＝`RESULT_HOLD`、開戰了＝`PLAYING`、否則 `LOBBY`），流程只記計時階段，而且不監聽 `engine.bus`：回放、跳轉、手動重開都不用通知它（`tests/SimBusListeners.test.ts` 維持通過）。結算結果在進結算那一刻鎖存，轉場清盤後 UI 仍讀得到。
- UI 改讀 `selectSessionView`、`selectBoardView`（`engine/systems/ui/views/session.ts`）：hook 的 session 狀態、單位數輪詢、地圖寬高與場景的鏡像欄位全部刪掉；階段一變流程就發 `MATCH_PHASE`，UI 立刻刷新（`refreshEngineViews`），hook 自己送完指令也立刻刷新。
- 轉場階段由流程持有：`GameRenderer.update` 每幀讀 `engine.matchFlow.transition`，`GameCanvas` 不再收 props，進場開始時的鏡頭置中改聽 `MATCH_PHASE`。等圖集由組裝層注入 `isRosterReady`，下一批陣容用 `MATCH_ROSTER` 公布。
- 亂數：展示回合全部來自注入的 `nextSeed`（陣營設定、地圖大小、出生格用這一局的本地序列 `createRandomStream`；地圖生成器與場景抽選讀模擬流，換圖前先重設；開戰給 `START_GAME` 種子）。手動骰子維持全域佈陣流與原本的抽號順序。
- 行為改變（四項，都是刻意的）：平手也會進下一局（以前 `winner` 是 null 就卡住）；分頁在背景時流程跟著停，回來從停下的地方接著走（`GAME_APP_PARAM.FLOW_MAX_FRAME_MS` 限制每個畫面最多前進 100 毫秒）；分出勝負後播放鈕一律不動作（以前藍方獲勝時擋不住，因為 `Team.BLUE` 是 0）；編輯面板的地圖寬高顯示引擎實際的值（夾過範圍的）。
- 轉場時間（`tools/ui-e2e/out/r2-flow-probe.mjs`，展示模式不按 START，改動前→後）：結算停留 2011～2023→2004～2007 毫秒、退場 1199～1203→1198～1201、進場 1504→1498～1500、進場後到開打 9～10→9～12；事件順序相同（清盤→退場、清盤→進場＋換圖、進場結束→開打）。連跑 6 局 0 頁面錯誤（dev server 開著 StrictMode）。
- 驗證：R2 契約 6 則真的通過；`npm test` 161 檔 1547 則、lint、build、knip；`balance:fingerprint` 180/180；`runtime-smoke`；`perf:guard`（保真 6 張沒重錄，`battle_frozen` 0.000；效能比值 0.99～1.00）；`?replay=bench-magma-20.json` 開機正常；手動模式實跑 8 項（進手動、骰子、打完結算停住、結算按回放、切回展示沿用玩家設定）全過。
- 展示旗標（`SET_SHOWCASE_MODE`，音訊在聽）在流程送完清盤、佈陣、開戰指令之後才公布，同一個值不重複公布：音訊處理那些指令時還是切換前的模式，提示音與選曲和以前一樣（先公布的話，進手動時會多一聲點擊音）。
- 新測試 `tests/MatchFlow.test.ts`（7 則，無畫面）：轉場期間仍讀得到上一局的結果與陣營設定、平手進下一局、一個畫面隔 10 秒不跳過階段、手動結算停住、重開後立刻讀不到舊勝方、切進展示沿用玩家設定且回手動還原、展示旗標的公布順序。`tests/RngSplit.test.ts` 的掃描範圍加上 `engine/systems/match`。
- `MapEditorToolbar` 的 `mapW`／`mapH` 只有介面宣告，沒有輸入框在用，所以改成從引擎讀不影響任何輸入。
- `npm run e2e:ui` 在工作樹裡有一項「no console/page errors」失敗：兩個字型檔經 `node_modules` 連結回 403（Vite 不服務工作樹以外的路徑），其餘全過、樣式快照 0 差異；這是工作樹環境造成的。在主資料夾（暫時切到這個版本）重跑：暖機後連兩次 242 項全過，`npm run audit:ui -- all` 44 檔 0 違規。剛切換版本後的第一次會在開頁就逾時（`page.goto` 8 秒，Vite 快取是冷的），先跑一次 `runtime-smoke` 暖機就不會。
- 開機 effect 在 StrictMode 下跑兩次、各開一個展示回合（和以前一樣）：陣容局數計數器因此在擲骰時是 3，`battle_frozen` 的體型靠它固定；改成只跑一次會讓那張基準變動。

### CB. 2026-11-18 優化開案書 U1 視窗可用模式改成 `modes`（主代理 Fable）
- `WindowDef` 的 `visibleInShowcase`／`visibleInManual`／`visibleOnGameOver` 三個布林換成必填的 `modes: readonly AppMode[]`；`data/ui/windows.ts` 十個視窗照 2026-11-17 的布林換算（契約 U1 的換算表），行為不變。
- `filterWindowDefsByMode` 改成查表（`def.modes.includes(mode)`）；`RegisteredWindows`、`SystemMenu`、`getRegisteredWindows` 收 `AppMode`，不再各自用 `showcase`／`manual`／`gameover` 字串。
- 目前模式只在一處決定：`appModeOf(SessionView)`（`engine/systems/ui/views/session.ts`）：展示模式＝`SHOWCASE`，手動分出勝方＝`GAME_OVER`，否則 `MANUAL`；`App.tsx` 的結算判斷也改讀它；選單（`SystemMenu`）維持原本「有勝方就收起」的條件（展示模式從分出勝負到下一局開打之間也收起），沒有併進 `appModeOf`。`PLAY`、`REPLAY`、`EDIT` 留給 G3、S3、G5。
- 契約檔修正（作者修改，`MANIFEST.json` 已更新）：`R.contract.test.ts` 的 U1 換算檢查原本直接讀三個布林，型別拿掉之後通不過型別檢查，改成在測試裡自己宣告舊欄位。
- 驗證：U1 契約 2 則真的通過；`npm test` 162 檔 1554 則、lint、build、knip；`npm run e2e:ui` 241 項通過、樣式快照 0 差異，剩下 1 項是工作樹字型檔 403（環境，見 §2 CA）。

### CC. 2026-11-18 優化開案書 G3 玩家操控，第一片（主代理 Fable）
- 控制者決定模式圖：`AISystem.buildAI` 依 `agent.controller` 選 `AI_MODE_GRAPH` 或新的 `PLAYER_MODE_GRAPH`（`data/ai_profiles.ts`）；外部仍只呼叫 `a.bt.tick`。玩家圖四個模式：陣亡、受控（和 AI 圖同一批條件）、`HOLD`（沒指令：原地堅守，不追不逃，普攻打得到人就打）、`ORDER`（執行 `Agent.order`；這一刻做不了就留在這個模式裡照堅守做，指令留著，不來回切模式）。兩個模式都先看嘲諷（`ObeyTaunt`）：被嘲諷時去打嘲諷者，蓋過指令與堅守，和 AI 單位的規則一致。`ModeMachine` 遇到不在這張圖裡的模式就從起點重新開始（換控制者時用）。
- 指令是 `GameCommand`：`SET_CONTROLLER`、`ORDER_MOVE`／`ORDER_ATTACK`／`ORDER_CAST`／`ORDER_STOP`，自動進佇列、進紀錄、可回放、可 undo。`UICommandSystem` 只驗證（單位要存在、活著、是玩家控制；目的地要在地圖上且不是障礙物；攻擊目標要是活著的敵人；施放的槽位要有技能）；`Agent.order` 的寫入只在新的 `engine/core/Orders.ts`。
- 執行節點在 `engine/ai/BTRegistry.ts`（`OrderMove`、`OrderAttack`、`OrderCast`，加上 `HoldGround`、`ObeyTaunt`），內部呼叫 AI 用的 `SkillReady`、`IsTargetInRange`、`CastSkill`、`ChaseTarget`、`MoveToOptimal` 與 `aimCastAt`，沒有複製決策碼。施放指令在 `SkillStateMachine.commitSkill`（技能真的放出去）才清掉，被打斷、冷卻中、魔力不足都留著。
- `engine/game.ts`（Facade）改一個條件：有指令的單位每個 tick 都決策，到了、目標沒了才能當下反應。AI 單位沒有指令：`balance:fingerprint` 180/180 相同、沒重錄。
- 開戰前下的指令存進開戰快照（`MatchUnitSnapshot.order`，可省略欄位；`types/Match.ts` 的版本規則改成「增減必填欄位才改版本號」），所以「先下指令再開戰」的一場用回放檔重播結果相同（`tests/PlayerOrders.test.ts`）。
- UI 第一片：Inspector 多一列 PLAYER CONTROL 開關（附提示「點地面移動、點敵人攻擊」）；點擊規則寫在 `engine/systems/ui/tapIntent.ts`（純函式），`useGameInput` 只負責送出；戰術層對「還沒起步的移動指令」也畫目的地標記（原本選取單位的路徑與目標連線就會顯示其餘部分）。技能施放的 UI 留第二片。
- 契約檔修正（作者修改，`MANIFEST.json` 已更新）：`ORDER_CAST` 那則驗收原本等 `CAST_START` 事件，但第 2 槽是普攻、`CombatSystem` 對普攻不發那個事件；而且目標在 9 格外，走到之前就被隊友打死。改成先把目標血量加厚，再驗證「進入該槽前搖」且「該槽進了冷卻」（被打斷的普攻不進冷卻）。
- 驗證：G3 契約 9 則真的通過，S2、S3、R、U1 契約維持通過；`npm test` 164 檔 1573 則（新增 `tests/PlayerOrders.test.ts` 13 則、`tests/TapIntent.test.ts` 6 則）、lint、build、knip；`balance:fingerprint` 180/180；`runtime-smoke`；`perf:guard`（保真 6 張沒重錄）；`npm run audit:ui -- all` 0 違規；`npm run e2e:ui` 樣式快照 0 差異（工作樹裡剩 1 項字型檔 403，見 §2 CA）。
- 實跑（`tools/ui-e2e/out/g3-play-check.mjs`，每次是不同的隨機戰場；選取、開關、開戰前下指令這幾項每次都過，戰鬥中的幾項在單位途中被暈、被恐懼或鏡頭移動時會偶發不成立，確定性的驗證以 `tests/PlayerOrders.test.ts` 與 `e2e:ui` 為準）：點選單位 → 開 PLAYER CONTROL → 開戰前點空地（指令成立、畫出目的地）→ 開戰後走到、指令清掉 → 堅守不動 → 戰鬥中點敵人（攻擊指令、鎖定目標）→ 指令都在紀錄裡 → 0 頁面錯誤。
- 預設對局會碰到的既有機制都補了測試（`tests/PlayerOrders.test.ts` 共 13 則）：縮圈時站在警告格上下指令走得出去；目的地塌掉就清掉移動指令；嘲諷蓋過指令、指令留著；堅守中被推開，強制位移照常發生（強制位移不設 `isMoving`，不會被堅守取消）；被定身時留在 `ORDER` 模式不抖動；暫停時下的指令繼續後照做，回放相同。
- `npm run e2e:ui` 加了 4 項玩家操控檢查（開關切換控制者、選取中的玩家單位點空地產生移動指令、下指令後選取不變、切回 AI 清掉指令），共 245 項通過。行為樹視窗對玩家單位畫的是玩家圖，新節點都有中文標籤；手機尺寸的 Inspector 那一列排版正常。
- 已知的行為（都照契約的定義，試玩後再看要不要改）：堅守時射程內沒有敵人就不動，被遠程打不會還手；堅守的單位站在即將塌陷的格子上不會自己走開，會掉下去；移動指令的目的地被佔著時指令留著、每個 tick 重試；戰鬥中才接手的單位按重開後會變回 AI（重開還原的是開戰當下的快照）。

### CD. 2026-11-19 G3 試玩回饋：鏡頭跟著操控的單位、場上標示（主代理 Fable）
- 使用者回饋：不知道自己控的是哪一隻，鏡頭要專注在操控的單位上，選取或 UI 要有視覺輔助。
- 導播（`engine/presentation/DirectorSystem.ts`）：玩家操控的單位優先當主角，不看排分、不等最短時間，別處的奧義也不搶鏡；有好幾個玩家單位時跟點選中的那一個（`SET_WATCH_AGENT`）。取景以它為中心（以前是「主角和它的目標」的重心，主角常偏在一側），四周至少看得到 `DIRECTOR_PARAM.PLAYER_VIEW_RADIUS_PX`（約 3.5 格，要看得到周圍才能點地面）；它的目標比較遠就撐到框得進目標，最多到遠景。開戰就跟著它，不先看全場。切回 AI 後導播恢復自己選主角。
- 標示（`engine/renderers/tactical.ts`）：玩家單位腳下一圈脈動的金色光圈加淡淡的底色（畫在血條之下），頭上一個上下浮動的金色箭頭（畫在血條之上，人擠在一起也不會被蓋住）；不必選取就看得到，開戰前場上只有核心時箭頭貼著核心上方。位置全部讀 `UnitFrame`，`RenderSpec` 已加一列。
- 看圖調過一輪：第一版箭頭畫在血條之下，被旁邊單位的血條蓋住；光圈 3 px 細線在岩漿地形上不明顯。改成箭頭在 HUD 之後畫、光圈加粗到 4 px 並加底色、鏡頭改成以單位為中心。
- 驗證：`tests/DirectorPlayerFocus.test.ts` 4 則（一直是主角、開戰就框在它身上且留得出視野、多個玩家單位跟點選的、切回 AI 恢復）；`npm test` 165 檔 1577 則、lint、build、knip；`balance:fingerprint` 180/180；`runtime-smoke`；`perf:guard`（保真 6 張沒重錄：沒有玩家單位時畫面不變）；`e2e:ui` 246 項全過、`audit:ui` 0 違規。實跑截圖確認開戰前與戰鬥中都看得到光圈與箭頭、單位在畫面中央。
### CE. 2026-11-19 優化開案書 G4 AI 圖鍵型別化與 profile（子工作階段）
- **鍵有型別**：`BTRegistry` 的 `BTConditions`／`BTActions` 標註成 `Record<BTConditionKey, …>`（兩個鍵清單是字面量聯集，少一個、多一個鍵都是編譯錯誤）。開案書寫的 `satisfies` 做不到：表內節點互相呼叫（`BTConditions["X"]`）會讓表型別循環，TS 靜默把整張表推成 `any`，鍵型別失效（用 `const x: number = BTConditions` 驗過不報錯）。`data/ai_profiles.ts` 的 `BTDef`／邊／圖改成可換鍵型別的泛型：本檔手寫的常數用 `BTNodeKey`／`BTConditionKey`（打錯鍵是編譯錯誤），`BTDef`／`AIModeGraph` 保持寬鬆字串，給外來資料（編輯器載入、存檔）與契約測試用，要先過驗證。
- **`validateModeGraph`**（`engine/ai/ModeGraphValidation.ts`）：initial、邊兩端、`when`／`unless` 恰好一個且在登錄表、`onFailure`、小樹鍵、組合節點至少一個子節點；`AISystem.buildAI` 建樹前呼叫，不合格丟錯，刪掉 `console.warn` 加假節點的做法。
- **profile**：`AI_PROFILE_BY_ROLE`（`data/ai_profiles.ts`）是職業對圖的唯一一張表，五個職業都指向 `AI_MODE_GRAPH`；玩家單位仍用 `PLAYER_MODE_GRAPH`。
- 驗證：`npm run lint`、`npm test`（165 檔 1576 則）、`npm run knip`、`npm run build` 全過；`npm run balance:fingerprint` TEAMS／ROYALE／SQUADS 各 60/60 identical。新測試 `tests/ModeGraphKeys.test.ts`（`@ts-expect-error` 打錯鍵、壞圖被回報）。
### CF. 2026-11-19 優化開案書 U2 bundle 切分與體積預算（Sonnet 子工作階段）
- **做了什麼**：`components/ui/window/windowRegistry.tsx` 的十個視窗本體改 `React.lazy`，`Suspense` 的 fallback（`EmptyState`「LOADING」）放在 `ToolWindow` 裡面，所以第一次開視窗時外框立刻出現、不跳版面；`hooks/useGameApp.ts` 的 `downloadSpec` 改成按下才動態 import `DesignExporter`（白皮書原文 `?raw`、常數表跟著離開進入點）；`vite.config.ts` 加 `manualChunks`（`vendor-react`、`vendor-ui` 兩包）；新增 `tools/check-bundle-budget.mjs`，掛在 `npm run build` 後面。
- **前後對照**（`npm run build`，gzip 為 vite 輸出）：

| | 進入點 JS | 進入點 gzip | 首次載入總 gzip（進入點＋preload） |
| :-- | :-- | :-- | :-- |
| 切分前（本包 main） | 1,364.30 kB | 422.48 kB | 422.5 kB（單一 chunk） |
| 只做延遲載入 | 1,195.91 kB | 360.10 kB | 360.1 kB |
| 加 `manualChunks`（現況） | 846.76 kB | 249.8 kB | 371.7 kB（`vendor-react` 69.4 kB、`vendor-ui` 52.5 kB 可跨部署快取） |

  延遲載入的視窗各自成 chunk（`SkillDbTab` 13.1 kB、`UnitInspectorBody` 6.6 kB、`DesignExporter` 26.9 kB 等）。TanStack Virtual、Radix Select 跟著 `SkillDbTab`／`UnitInspectorBody` 一起離開進入點的部分已離開；仍在進入點用到的 Radix 在 `vendor-ui`。首次造訪總下載量沒有變少（比切分前少約 50 kB 是白皮書與視窗內容延後），好處在每次部署後重複造訪只重抓 250 kB。開案書預期進入點 gzip 280～300 kB，實際 250 kB 較好；build 的 500 kB 警告只剩引擎主包（846 kB，開案書允許）。
- **預算**：`tools/check-bundle-budget.mjs` 量 `dist/index.html` 指到的進入點與 modulepreload，gzip 後進入點 ≤ 257.5 kB（實測 249.8 ×1.03）、首次載入總和 ≤ 383.2 kB（實測 371.7 ×1.03）；超過退出碼 1，`--print` 只印數字。調高預算要在這裡寫理由。
- **驗證**：`npm run lint`、`npm test`（164 檔 1573 項）、`npm run build`（含預算）、`npm run knip`、`npm run balance:fingerprint`（3 組各 60/60 identical）、`node tools/ui-e2e/runtime-smoke.mjs`（開發伺服器，StrictMode 下引擎推進、畫布變化）、`npm run perf:guard`（fidelity 與 perf-ab 全過，基準未動）、`npm run audit:ui -- all`（0 違規）、`npm run e2e:ui`（只剩已知的工作樹 403「no console/page errors」，樣式快照與各視窗項目全過）。
- **已知（開發模式限定）**：Vite 開發伺服器第一次遇到延遲載入視窗裡新的相依時會做「依賴重新最佳化」並整頁重載，e2e 在乾淨快取的第一輪 `db` 視窗曾因此失敗一次（頁面被重載、手動模式狀態掉了），快取建好後不再發生。正式 build 不受影響。
- **回退**：單一 commit，`git revert`。
### CG. 2026-11-19 優化開案書 U3 UI 小修（Sonnet 子工作階段）
- **`testId` 欄位**：`TabItem`、`SegmentedOption` 多了選填的 `testId`，直接寫在分頁／選項按鈕上；展示設定的四個分頁與四個方向鍵不再用 label 裡的 span 帶識別。順手去掉方向鍵選項的空 span（它在 flex 裡多佔一個 gap，圖示偏左約 2 px）。e2e 的選擇器 `showcase-tab-matrix` 改成 `showcase-tab-visual`（巢狀的 matrix span 本來就是同一個分頁），`ui-remount-audit.mjs` 的分頁名單同步。樣式快照 0 差異。
- **`dbSignature` 結案不做**：量測（`node` 微基準，240 個技能、每個 5 欄位，2000 次暖機後跑 20000 次）每次 0.0198 ms、簽名 9059 字元；每秒 10 次共約 0.2 ms，是 16.7 ms 一幀的 0.1%以下。要改成版本號得在 `UPDATE_SKILL` 與 `MatchSnapshot` 還原（`skillDB.length = 0; push(...)` 原地改寫）兩處以上都加一，漏一處技能下拉就不更新，風險大於 0.2 ms 的收益。再有證據顯示它進了前十名再重開。
- **平板觸控縮放把手**：左、右、下把手仍是 44 px 厚，但改成跨在邊框上：內側只留 `HANDLE_INNER_PX_COARSE`（12 px），其餘 32 px 在視窗外側；視窗貼齊螢幕邊時，外側取螢幕剩餘空間（最少 0），內側相應加厚。上緣把手維持 8 px 不外伸。因為把手在視窗外，觸控模式（粗指標、非窄版、非最大化、非收合）的視窗根節點不再 `overflow-hidden`，內容區自己加 `rounded-b-ui-window` 裁切。滑鼠與桌機路徑完全不變，樣式快照 0 差異。
  - 前後量測（`E2E_ONLY=tablet-edge npm run e2e:ui`，1180×820 觸控；820 寬以下是底部面板沒有把手）：視窗內側被把手蓋住 45 px → 13 px（12 px 加 1 px 邊框）；視窗右、左、下緣內 14 px 的點擊從命中把手改成命中內容；把手外側 8 px 的點命中把手，拖曳它視窗寬 640 → 580。
  - 新 e2e `runTabletEdgeSuite`（7 項）；`constants-snapshot.json` 加一個新鍵。
- 驗證：lint、`npm test` 164 檔 1573 則、build、knip、`audit:ui -- all` 全過；`npm run e2e:ui` 只剩「no console/page errors」一項（工作樹字型經 `node_modules` 連結 403，環境造成），其餘全過。
### CH. 2026-11-19 優化開案書 U4 技能下拉加搜尋（agy Gemini 4 Neon high 試跑）
- **做了什麼**：新 primitive `components/ui/primitives/Combobox.tsx`（Radix Popover＋輸入框，沿用 `SelectOption`／`SelectProps`，層級用 `UI_Z.POPOVER`；方向鍵、Home／End、Enter、跳過 disabled、中文輸入法組字中不攔鍵），進 Gallery；`UnitStatusTab` 的技能槽改用它。預設文字在 `data/ui/labels/primitives.ts`（代理原本寫在元件裡，主代理移過去）。沒用 TanStack Virtual：技能數幾十個，`max-h-72` 捲動就夠，開案書的「超過約 150 行改 `cmdk`」沒觸發（146 行），不加依賴。
- **派工方式**：主代理先寫紅色驗收（`tools/ui-e2e/ui-gallery.e2e.mjs` 的 combobox 14 項，受保護），agy `gemini-4-neon-high` 實作，12 分 24 秒一次過，沒碰驗收。執行者評估與額度記在全域 `agy-call` 的 `MODELS.md`。
- 驗證：worktree 內 gallery e2e ALL PASS、lint、`npm test` 1580 則、knip。合併後在主資料夾（CH＋CI 一起）重跑：lint、`npm test` 167 檔 1586 則、build（預算內：進入點 252.5／257.5 kB）、knip、`balance:fingerprint` 三組各 60/60、gallery e2e、`e2e:ui` ALL PASSED、`audit:ui -- all` 0 違規。未驗：技能槽本身沒有專屬互動 e2e（只有 Gallery 那一顆），手機上輸入法與底部面板的手感待實機。
- **回退**：merge commit `git revert -m 1`。
### CI. 2026-11-19 DECISIONS 拆出 ADR（agy Orchestrator（Neon）試跑）
- **做了什麼**：架構級決策拆成 `docs/adr/0001`～`0022`（一決策一檔：背景／決定／放棄的做法／後果／證據），規則與範本在 `docs/adr/README.md`；背水一戰的改版拆成 0009（已取代）→ 0010。`docs/DECISIONS.md` 改成索引＋小決定，章節標題（§1～§5、「AI 與大逃殺」、「UI」）保留，其他檔的「DECISIONS §4」引用不用改。合併：0001（禁 3D 後端＋特效預烘）、0007（保真基準＋同環境 A/B）。查不到的欄位照規定寫「原紀錄沒有寫」。
- **閘門**：`tests/AdrIndex.test.ts`（主代理先寫的紅色驗收）檢查編號連續、狀態三種寫法、五個章節、取代鏈雙向一致、索引連到每一份、DECISIONS 錨點還在。
- **派工方式**：agy `gemini-pro-orchestrator-neon`（Neon 規劃、Hydrogen 執行），22 分一次過；Orchestrator 不收 `--effort`。
- 驗證：AdrIndex、DocDrift、`npm test` 1586 則。
- **回退**：merge commit `git revert -m 1`。
### CJ. 2026-11-20 清理與合約校正 C1（主代理 Opus，使用者同意）
- **清理**：移除 `.claude/worktrees/` 剩下 3 個已合併工作樹（先 `rmdir` junction）、刪 15 條已合併本機分支、刪 `C:\Git` 下 7 個本專案舊 clone（`_wt_director_shot`、`_wt_mobility`、`_wt_skill_design`、`_wt_skill_pipeline`、`_wt_status_art`、`_wt_status_visuals`、`_wt_ui_hero`，HEAD 都已在 main）與 `_agent_allow`（11-03 舊紀錄）；封存 3 個閒置工作階段。狀態美術原型先複製到 `C:\Git\_asset_staging\art\`（逐檔比對相同）再刪。**刪掉沒讀過的未追蹤檔**：`_wt_skill_design` 的 `docs/_argon_design.md`、`_argon_err.txt`、`_argon_result.json`、`MOBILITY_DESIGN_AGENT_PROMPT.md`、`SKILL_AUDIT_AGENT_PROMPT.md`（舊輪的 Argon 輸出與提示詞，只核對 HEAD 在 main）。遠端 `origin/docs/skill-table` 已合併但沒刪（刪遠端分支算 push）。
- **C1**：`CLAUDE.md` 拿掉 Pro 方案字樣（改 Max 5x）、Codex 可派整包設計＋實作（和全域 `codex-call` 一致；查過 DECISIONS 與 `docs/adr` 沒有「Codex 不派實作」的紀錄，10-26 的額度決策反而是實作優先派 Codex）、補一段「動手原則」給雲端工作階段；`agent-prompt`、`codex-dispatch` 跟著改，Codex 副本已同步。HANDOFF §1 額度那段、§4 地形烘焙的派工對象一起更新。
- 合約效果紀錄：

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| `agent-prompt` 改成 Neon 檔位、加 `--print-timeout` 與「先建 `tools/ui-e2e/out/`」 | 本輪 R3 第一次派工因輸出資料夾不存在立刻結束，補建後一次跑完 | 還沒有改後的派工可對照 |
| `CLAUDE.md`／`codex-dispatch` 允許 Codex 實作 | 本輪沒派 Codex（見底） | no effect（尚未觸發） |

### CK. 2026-11-20 編輯器換職業時血量、魔力上限跟著換（主代理 Opus）
- `AgentManager.applyRoleChange`：上限取自和生成同一處（`UNIT_DB`、大逃殺 `spawnHp`），現有血量、魔力照比例縮放（開戰前滿血換完仍滿血；活著的不會變 0）；同一指令另給 `maxHp`／`hp` 仍會覆寫。體型（男女外觀）不由職業決定，維持原值。
- 驗證：`RoleEditSnapshot` 加 2 則（沒有修正時 3 則有 2 則失敗）；lint、`npm test` 1583 則、build、knip、`balance:fingerprint` 三組各 60/60。
- **回退**：分支 `fix/role-edit-vitals` 單一 commit，`git revert`。

### CL. 2026-11-20 優化開案書 R3 導播避讓手機底部 UI（agy Gemini 4 Neon high＋主代理審查）
- **做了什麼**：`hooks/useViewInsets.ts`（只在 `GameCanvas` 掛一次）量底部面板（窄螢幕的 `ToolWindow`）與播放列蓋住畫布的高度，變了才送 `SET_VIEW_INSETS`；`DirectorSystem.buildFrame` 的縮放與死區改用 `effectiveViewport()`，焦點移到露出區域中央；手動置中（`useGameCamera.centerCamera`）用同一份 insets。型別與清理規則在 `engine/math/insets.ts`（模擬端的 `UICommandSystem` 存值也要用，不能 import 表現端；代理原本在兩處各寫一次，主代理收成一處）。契約 R3 改 `done`；所有 `pending()` 呼叫都沒了，代理順手刪掉 `ContractPending.pending`（knip 會擋），下一個契約空殼要用時再加回來。
- **派工**：agy `gemini-4-neon-high`，第一次因 `tools/ui-e2e/out/` 不存在立刻結束，補建後一次跑完，沒碰契約與驗收。
- 驗證（實跑）：契約 R3 3/3、新測試 `DirectorViewInsets` 3 則、lint、`npm test` 1584 則、build、knip、`balance:fingerprint` 60/60×3、`runtime-smoke`、`perf:guard`（保真 6 張通過；FOREST 0.651，main 同機量 0.627，漂移範圍）、代理跑的 `e2e:ui`（第二次熱快取 ALL PASSED）與 `audit:ui -- L1～L4`。手機模擬探針（390×844 DPR 3、戰鬥中、玩家單位、打開 Inspector）：main 主角 y=421、面板上緣 188（被蓋住）；分支 y=92、insets.bottom=656。沒驗的列在 HANDOFF §3。
- **回退**：分支 `feat/r3-view-insets` 單一 commit，`git revert`。

### CM. 2026-11-20 優化開案書 G1 技能平衡第一輪（主代理 Opus）
- **量法**：`batch-sim` 每種站位 1500 場，種子 21 與 77 各一組（共 6000 場）；同一種子的單技能勝率差主要由它被抽到的那幾場陣容決定（換數值也不太動），所以只看兩個種子都超標的。
- **結果**：藍方勝率 種子 21：54.5／55.4 → 49.5／51.1；種子 77：56.1／56.8 → 53.0／51.2；合併 55.6% → 51.2%。對戰時間中位數 17.7 → 18.2 秒。大逃殺（`ai-idle-sim` 200 場）平均 26.6 → 26.55 秒，各職業發呆、繞圈比例差不多。改了哪些技能列在 commit 訊息。
- **沒達標**：單技能勝率差 ±5% 以內。兩個種子都超標：紅方 `mr_u4`、`sr_a4`、`mr_a5`、`rr_u3`、`tr_b4` 偏強（削了 10～20% 仍在 +6% 左右），`rr_u1` 約 −9%（處決傷害被目標剩餘血量封頂，加威力反而每次施放傷害下降，已還原，列為設計題）。`tr_b2`、`sr_a4` 的持續時間被 `SkillMechanics` 測試固定，這兩項沒改。
- **派工**：主代理自己做（判斷題）；顧問（Fable）提醒把「整體勝率」與「單技能拉平」分開調、補種子 77 的基準、設迭代上限，照做。
- **回退**：分支 `balance/g1-skills` 兩個 commit（數值、指紋重錄），一起 `git revert`。

### CN. 2026-11-20 實機確認清單結案（使用者）
- 使用者確認 HANDOFF §3 的 9 項都過了，清單清空：R3 導播避讓手機底部 UI（CL）、技能下拉搜尋（CH）、玩家操控的鏡頭與標示（CD）、對局流程移出 React 含音訊（CA）、工具視窗延遲載入與平板把手（CF、CG）、畫面插值（BY）、狀態美術與面板（BR）、機動技落點（BQ）、技能管線（BL）。

### CO. 2026-11-20 優化開案書 R4 嘲諷、加速零件方向；刪舊控制條（agy Gemini 4 Neon high＋主代理審查）
- 主代理先加型別與空殼（`engine/renderers/status/StatusDirection.ts`、`status_parts` 的 `orient`）與紅色驗收 `tests/StatusDirection.test.ts`（9 則），再派 Neon high。第一次派工在開工檢查就停：提示詞寫了舊計時欄位名（`DocDrift` 擋）、空殼多匯出一個型別（knip 擋），都是主代理的錯；修好重派一次完成。
- `StatusOrchestrator` 每幀算方向（嘲諷＝指向嘲諷者的腳點，加速＝`path[0]` 的格心，靜止依 `facing`），`drawPartLayer` 收 `orientAngle`：有方向時 rotation＝方向−nativeAngle、rise 沿反方向；沒傳時輸出不變（保真 6 張通過，沒重錄）。主代理補：沒有 `mapConfig` 時加速不給方向。
- 刪 `BarPainter` 讀舊計時欄位的控制條與型別。`fx-shot.mjs` 加 `STATUS:TAUNT`／`STATUS:HASTE`。
- 驗證：`tests/StatusDirection.test.ts` 9/9、lint、build、knip、smoke、`perf:guard` 通過；截圖上嘲諷標記太小，倒三角轉向沒有用肉眼確認（HANDOFF §3）。
- **回退**：`git revert` R4 的合併 commit。

### CP. 2026-11-20 優化開案書 G1 技能平衡第二輪（主代理 Opus）
- 拆解（seed 21，兩種站位各 1500 場，每招拿掉一個部件）：`mr_u4` 拿掉毒區 +7.8→−2.0%、`rr_u3` 拿掉火區 +6.1→−0.3%、`mr_a5` 回魔 35→18 +6.1→+0.9%、`sr_a4` 拿掉燃魔 +6.5→+3.4%、`tr_b4` 暈眩 0.5→0.25 只 +5.8→+4.8%。第一輪削威力推不動，是削錯部件。
- v1（部件削一半）藍方 52.5%；v2 加削 `rb_a1` 暈眩、`rb_u4` 定身，幾乎無效（52.4%）；v3（定案）：`mr_u4` 毒區 6→4 秒、`rr_u3` 火區 5→3.5 秒、`sr_a4` 燃魔 18→12、`mr_a5` 回魔 35→28、`rb_a1` 冰區 1.5→0.75 秒（勝率差 +6.3→+2.1／−1.8%）。藍方 seed 21 50.6%、seed 77 52.2%，平均 51.4%；對戰時間中位數 18.2～18.3 秒。指紋重錄。
- 大逃殺 `ai-idle-sim --scenario=ROYALE` 300 場 seed 21：基準勝率 10%，奧義與主動技裡偏強的有 `tb_a1`、`sb_u4`、`rr_u3`、`sb_a1`、`tb_a5`、`sr_a2`、`mr_u4`（z>3），偏弱 `rb_u1`、`wr_a1`；普攻與機動技綁職業，勝率反映職業強弱。樣本小，沒調。
- 沒達標：單技能 ±5%（HANDOFF J）。量測檔在 `tools/ui-e2e/out/g1r2-*`（不進版控）。
- **回退**：`git revert` G1 第二輪的合併 commit（數值與指紋一起）。

### CQ. 2026-11-20 優化開案書 U5 熱路徑配置（量完結案，主代理 Opus）
- 臨時探針（CDP `HeapProfiler.startSampling`，間隔 4 KB）：20 人戰鬥，前 20 秒 19～20 人在場，配置共 1.7 MB；前三名 `BattleLogger.log` 19.5%、`vfx/state.getParticle` 14%、`RenderList.next` 9.7%。60 秒版（單位會被斬殺、墜落、縮圈，20→6 人）2.5 MB，排名相同。
- 開案書的三個候選（`getTerrainHeight` 組字串、tick 開頭 `agents.filter`、`getSpatialHazardsAt`）都不在前 10 名，照本包規則不改。

### CR. 2026-11-20 站在敵方危害區上依風險決定去留（ADR 0023，主代理 Opus，使用者提議看血量）
- 原本 `WantsRetreat`、`IsInUrgentDanger`、`IsInWarningZone` 各自判斷「腳下有敵方危害就走」，和縮圈警告格同等對待；全場型危害幾乎沒有安全格，整隊在持續時間內一直找路。
- 新模組 `engine/ai/HazardRisk.ts`（參數 `constants/ai.ts` `HAZARD_RISK`）：留到結束的傷害 ≥ 血量 × 0.7、或血量 < 30%（會扣血時）、或出口 ≤ 1 步 → 走；其他留下繼續打。BT 的三個條件改呼叫它（`mustLeaveHazard`）。縮圈警告格不變。驗收 `tests/HazardRisk.test.ts`（7 則）。
- 平衡（兩種站位各 1500 場）：藍方 seed 21 50.6→50.7%、seed 77 52.2→52.5%；`mr_u4` 勝率差 +5.6→+3.0%（21）、+4.2→+2.7%（77），`rr_u3` +4.6→+4.3%、+5.8→+5.3%，`mr_a2` 沒變。
- `ai-idle-sim` 200 場 seed 21（main 對照）：TEAMS 撤退時間坦克 6.03→4.13%、戰士 3.76→2.74%、遠程 3.41→2.50%、法師 3.95→3.56%、輔助 4.29→3.19%；攻擊時間略增；發呆、過早逃跑沒有變差；尋路呼叫每秒約 +20%（坦克 1.06→1.30）。ROYALE 同方向。
- 驗證：lint、build、knip、smoke、指紋重錄後 PASS；`npm test` 只有 `AgentRunner` 時序測試在整套負載下逾時（單獨跑 7/7 通過）。
- 沒做：尋路、選目標、落點仍各自判斷「這格有沒有敵方危害」（ADR 0023 後果），第二階段再看。
- **回退**：`git revert` 這個 commit（含指紋）。

### CS. 2026-11-20 接近敵人時扛得住的危害格可以走（ADR 0024，主代理 Opus）
- `HazardRisk.hazardTolerable`（不致命且血量不低、或不扣血）成為「這格危害能不能接受」的唯一判斷；去留判斷改以它為底。尋路扛得住的格加 `PATH_RULES.TOLERABLE_HAZARD_COST` 2 分（原一律 15 分），`MovementSystem` 路徑檢查、`bestAdvanceCell`、重新站位只排除扛不住的格，`TargetingSystem` 的「危險中」同步。機動技落點與逃生尋路照舊。`tests/HazardRisk.test.ts` 加 3 則（共 10 則）。
- 平衡（對照第一階段 §2 CR，兩種站位各 1500 場）：藍方 seed 21 50.7→51.0%、seed 77 52.5→52.6%；`rr_u3` +4.3→+2.8%（21）、+5.3→+5.8%（77），`mr_u4` +3.0→+2.3%、+2.7→+3.6%，方向不一致，在雜訊內。
- `ai-idle-sim` 200 場 seed 21：尋路呼叫每秒降 7～10%（坦克 1.30→1.21、法師 0.65→0.61），撤退與攻擊時間持平；TEAMS 最後一圈撤退時間 10.2→6.8%。
- 結論：AI 規則已經不是危害技能偏強的原因，剩下是傷害本身。
- **回退**：`git revert` 這個 commit（含指紋）。

### CT. 2026-11-23 嘲諷標記不再指向嘲諷者（主代理 Opus，使用者實機回饋）
- 使用者：像 WoW 一樣，嘲諷只要有標記，被嘲諷的單位走過去打嘲諷者就是效果。`status_parts` 的嘲諷倒三角拿掉 `orient`（固定尖端朝下），`StatusOrient` 只剩 `MOVE`；`StatusDirection`、`StatusOrchestrator` 刪掉找嘲諷者的分支與 frames context；`tests/StatusDirection.test.ts` 改成驗嘲諷不帶方向（6 則）。加速的速度線照舊（HANDOFF §3 待回饋）。
- 驗證：lint、`npm test`、build、knip、runtime-smoke、`perf:guard`（保真 6 張沒重錄）、`balance:fingerprint` 180/180；`fx-shot --keys=STATUS:TAUNT` 截圖看得到倒三角朝下。
- **回退**：`git revert` 這個 commit。

### CU. 2026-11-23 PLAY 模式開案、契約 P0、瞄準放慢 P2（主代理 Opus，Fable 經 API 終審）
- 使用者定前提：一隻主角、桌機優先、即時＋選目標時放慢、獨立 PLAY 模式、按鈕＋點目標；終審後追加：機動技點地面或單位、主角陣亡觀戰到結束、沒指令時自動反擊。開案書 `docs/plans/play-mode.md`、ADR 0025。
- Fable 這週用完，第一次經 Console API 點數做終審（`api-call` skill，single 模式）：16000 token 全被思考用掉、沒有正文（US$1.10）；加到 40000 重送完成（US$1.45）。總評「先改幾處再開工」，照改：瞄準狀態放引擎（`SET_AIM`、`engine.state.aim`，原本只放 React，Canvas 疊層讀不到、放慢沒人重設）、開新局取消瞄準、`SessionView.playHeroId`、`isCastTarget` 讓 HUD／點擊／`ORDER_CAST` 共用、兩則驗收的時序（等 `GAME_START` 次數、戰鬥中 `exitPlay` 要 tick）、P5 前提自檢、點擊容差放表現層。
- 契約：`tests/contracts/PLAY.contract.test.ts`（P1 五則、P2 四則、P5 六則＋前提自檢），`status.ts` 加 P1、P2、P5。
- P2：`SET_AIM` 只收玩家單位、有技能的槽；`effectiveTimeScale` 給固定步長與 `renderer.update`。實跑探針（`tools/ui-e2e/out/aim-slowmo-probe.mjs`）每秒 tick 60.7 → 17.9（0.295 倍）→ 60.4。lint、`npm test` 1618 則、knip、build（進入點 254.4／257.5 kB）、smoke、指紋 180/180、`perf:guard` 全過。
- 既有耦合（回報、沒處理）：`targetTimeScale` 有三個寫入者（`UICommandSystem`、`VictorySystem`、`engine/game.ts`）。
- **回退**：P2 與契約各一個 commit，`git revert`。

### CV. 2026-11-23 G1 第三輪：tr_b4、sr_a4 拆解（主代理 Opus，只量沒改）
- 量法：獨立 clone 用 `tools/ui-e2e/out/g1r3-driver.mjs` 每個變體改一處技能資料，`batch-sim` 種子 21、77 各兩種站位 1500 場（共 28 段，約 60 分鐘）。同一種子裡沒動到的招，勝率差在變體間浮動約 ±1 點，這是雜訊量級。
- 現況（危害區 AI 兩階段之後，§2 CR、CS）：藍方 51.0％／52.6％；`tr_b4` +4.7／+8.1％、`sr_a4` +4.1／+6.8％，種子 21 都已回到 ±5％ 內。
- `tr_b4`：拿掉暈眩 −2.9／−3.0 點，威力 88→72 只 −1.0／−0.7 點。強在暈眩（打斷施法），不在傷害。
- `sr_a4`：拿掉重力區 −6.9／−9.3 點（變成 −2.8／−2.5％）；拿掉易傷 −2.4／−0.4；拿掉燃魔 −1.5／−1.8；威力減半 −0.8／−1.6。強在重力區。
- 兩個種子同方向都超出 ±5％ 的現在是：`sb_b4` −7.7／−8.9％、`sb_b1` +6.0／+5.0、`rb_u4` +5.9／+5.1、`rr_b1` +5.3／+5.8、`rb_u2` +5.2／+5.3（`rr_u1` 已接受偏弱）。`sb_b4`「淨化之光」是傷害技卻驅散**減益**，打在敵人身上等於沒有附加效果（讀資料，推論）。
- 沒改任何數值，等使用者決定（HANDOFF J）。

### CW. 2026-11-23 PLAY P1 對局流程、P3 點擊容差、P5a 選目標規則（主代理 Opus＋Sonnet 子代理）
- P1（Opus）：Sonnet 子代理回報「完成、全綠」，但它的 commit 只改了一行檔頭、契約狀態仍是 pending；主代理比對 diff 發現後自己實作。`planPlayRoster`、`deployRoster` 回傳生成的單位 id、`beginPlayMatch`／`equipHero`；從 PLAY 回展示不把 PLAY 的陣營設定記成玩家的。`tests/PlayFlow.test.ts`：主角倒下對局照打、導播改跟別人、照常結算。
- P5a（Opus）：`queryCastTargeting`／`isCastTarget`（機動技＝可點地面、射程 0＝自身、範圍技＝可點地面、其他＝點單位）；`resolveTap` 的瞄準與 PLAY 點擊規則；`ORDER_CAST` 驗證改用 `isCastTarget`。PLAY 契約三包全部 done，程式裡沒有 `ContractPending` 空殼了。
- P3（Sonnet 子代理，主代理審 diff 後 cherry-pick）：`engine/renderers/frame/UnitPick.ts` 是「點到哪個單位」的唯一判斷（身體框＝腳底到血條錨點、半寬＝框高×0.35、容差滑鼠 4／觸控 14 螢幕像素、重疊選排序鍵最前面）；`hooks/pickAgentAt.ts` 是輸入層唯一入口，沒點到才退回格子。RenderSpec 加一列。容差是估的，等實機調。
- 整合分支 `feat/play-integ` 驗證：`npm test` 173 檔 1624 則、lint、knip、build（進入點 255.2／257.5 kB）、`balance:fingerprint` 180/180、runtime-smoke、`perf:guard`（保真 6 張）、`audit:ui -- all` 0 違規、`e2e:ui` 253 項全過、樣式快照 0 差異（第一次跑在 db 視窗出現 React「Invalid hook call」，當時多個 Vite 行程同時在跑，重跑全過，推論是相依套件重新最佳化的偶發）。
- **回退**：各包一個 commit，`git revert`。

### CX. 2026-11-23 G1 第三輪：sb_b4 驅散方向修正（主代理 Opus，使用者選 1）
- `sb_b4`「淨化之光」是傷害技，原本驅散**減益**，打在敵人身上沒有附加效果；改成驅散敵人的**增益**（`DISPEL` polarity `BUFF`），`tests/SkillMechanics.test.ts` 同步。
- 量測（`batch-sim` 種子 21、77 各兩種站位 1500 場，改前為 §2 CV 的 base，`tools/ui-e2e/out/g1r3-compare.mjs`）：`sb_b4` 勝率差 −7.7／−8.9％ → −3.8／−6.6％；藍方 51.0／52.6％ → 51.8／53.2％（兩種子平均 52.5％，超出目標帶 50±1.5％ 約 1 點；單一種子的信賴區間約 ±1.8％）；平均時長 19.5／19.8 → 19.6／19.9 秒。改後兩個種子都超標的只剩 `rr_u1`（已接受偏弱）與 `rr_b1` +6.0／+5.0％。
- 指紋重錄（改前 36 場不同），重錄後連跑兩次 PASS；lint、`npm test` 1624 則、knip、build 通過。
- **回退**：`git revert` 這個 commit（數值、測試、指紋一起）。

### CY. 2026-11-23 PLAY 模式長鏈：P7 自動反擊、P4 入口與選主角與結算、P5 戰鬥 HUD、P6 e2e（主代理 Opus，使用者：排長鏈做完）
- P7：`Agent.stance`（HOLD／COUNTER，唯一寫入者 `SET_STANCE`，開戰快照可省略欄位）；玩家圖堅守模式先試 `CounterAttack`（最後打自己的敵人 `lastHitSourceId` 在 `PLAY_PARAM.COUNTER_LEASH_HEX` 8 格內就普攻追打）。PLAY 主角設 COUNTER，手動模式維持 HOLD（契約 G3 不變）。驗收先用種子 72 沒抓到「追」：攻擊者貼身、原地就還手，探針看清後改用攻擊者在 3 格外的種子 73；堅守那組改看「自己有沒有起步」（擊退不算）。
- P4：展示標題卡多 PLAY 鈕 → 選主角（職業＋四槽 Combobox，預設隨機）→ 開戰；PLAY 中收起播放列與編輯工具列；結算 PlayResult（VICTORY／DEFEAT／DRAW）。「職業＋隊伍能帶哪些技能」收成 `SkillQueries.roleSkills`，AgentManager 改用它（指紋不變）。勝負判斷放 `session.ts`：放 `views/play.ts` 會把技能標籤表拉進進入點（量到 +1.1 kB）。
- P5：`PlayHUD`（血魔、四技能鈕含冷卻與不能放的原因、1～4、S、空白鍵、Esc／右鍵取消、主角倒下後觀戰 ×1／×2／×4）；`selectHeroBar` 是唯一資料來源（內容沒變回同一個物件）；戰術層 `drawAimTargets` 畫可選目標圈（RenderSpec 加一列）；`ORDER_CAST` 成立時 `UICommandSystem` 取消瞄準。手機 390 寬第一版 HUD 超出畫面，改成窄螢幕血魔條換一列、技能鈕縮小。
- P6：`e2e:ui` 加 PLAY 套件（桌機、手機各一輪，`E2E_ONLY=play` 可單跑）。手機那輪兩個時序問題修在驗收的等待方式（提示列等它出現；射程內施放指令會立刻放完，改看指令紀錄）。
- 驗證：`npm test` 175 檔 1629 則、lint、knip、build（進入點 256.1／257.5 kB；PlaySetup、PlayResult、PlayHUD 各自延遲載入）、`audit:ui` 0 違規、`e2e:ui` 271 項全過與樣式快照 0 差異、runtime-smoke、`perf:guard`（保真 6 張）、`balance:fingerprint` 180/180。第一次完整 e2e 的 Inspector 組 5 項 EDIT_AGENT 失敗，單獨跑兩次、重跑完整都過（HANDOFF D 的時序偶發同類）。
- 沒驗的：手感（放慢 0.3 倍、點擊容差 4／14 px、按鈕大小）只有截圖與探針，等使用者實機。
- **回退**：各包一個 commit，`git revert`。

### CZ. 2026-11-24 PLAY 射程 0 機動技修正、大逃殺加樣本、工具佈陣提案（主代理 Opus，使用者：照順序開跑）
- **Pages 部署**：11-22、11-23 有 3 次在最後的 deploy 步驟失敗（lint、測試、build、上傳都過，GitHub 端回「No artifacts named github-pages」）；重跑最新一次成功，PLAY 已上線。
- **射程 0 的機動技**（HANDOFF §3 那項「6 招射程 0 沒專門驗」）：`tb_m2`、`mb_m2`、`sb_m1`、`tr_m2`、`mr_m2`、`sr_m1` 都是自身周圍半徑 1 的擊退，沒有位移，卻因為 `castTargeting.targetModeOf` 先判斷 MOBILITY 而進了 UNIT_OR_GROUND。探針：點 3 格外的地面，主角走到差 1 格就停住挨打，15 秒內 12 種情況（6 招 × 點地面／不帶目標）都沒放出。改成先判斷射程 0（SELF，按一下就放）；敵人貼身時 13～19 tick 放出、敵人被推到 4 格。`tests/PlayerOrders.test.ts` 加一則（修前紅、修後綠）。SELF 技能身邊沒敵人時會一直等（G3 的既有設計），沒改。
- 驗證：lint、`npm test` 175 檔 1630 則、build、`E2E_ONLY=play npm run e2e:ui` 全過。
- **大逃殺加樣本**（只量沒改）：`ai-idle-sim --scenario=ROYALE --battles=1500`，種子 21、77 各一次（各約 140 秒）。職業勝率（每場 2 人，期望 20%）：坦克 13.5／15.5%、戰士 10.6／10.2%、遠程 24.2／27.3%、法師 27.0／25.3%、輔助 24.0／21.0%。單技能和同職業同槽的其他招比（奧義、主動技；`tools/ui-e2e/out/royale-z.mjs`，不進版控），兩個種子都同方向 |z|≥3 的：偏強 `tb_u3`（21.8／23.4% 對 7.4／8.1%）、`tb_a1`（24.5／23.4% 對 10.0%）、`tr_a4`、`tb_a5`、`wr_u5`、`wr_a5`、`wr_a3`、`rr_u2`；偏弱 `tb_u2`（1.0／4.3%）、`mb_u3`（1.5／4.2%）、`sr_u3`、`tr_a3`。CP 的 300 場名單裡 `tb_a1`、`tb_a5` 這次也偏強；`rr_u3` 只有種子 21 超標。
- **工具佈陣開案書**：API 點數的 Fable 5.2 寫 `docs/plans/tool-deployment.md`（single 附 9 個檔）。第一次 high、上限 40000：思考用掉 36882，正文只寫到 §1 就截斷（$2.03）；第二次 medium、上限 48000、限制篇幅，end_turn（$1.36）。等使用者決定（HANDOFF L 第 4 項）。
- **回退**：射程 0 的修正一個 commit，`git revert`。

### DA. 2026-11-24 PLAY 瞄準引導、機動技選目標分三種、預警參數（主代理 Opus，使用者：問顧問、用現成資源、照推薦分三種、調共用預警參數）
- 盤點（顧問確認方向）：射程格（`GridRenderStrategy.checkIsRange`）、游標格（`useGameInput` 的 `hoveredHexRef`，本來就在 UI 層）、施法範圍（`getImpactArea`＋Cast 疊層）、目標圈（`drawAimTargets`）都已存在，這輪只接線；撤回上一版提案的 ADR、手機兩段確認、按兩次自動施放、虛線。
- 機動技點地面探針（14 招）：鉤拉、擊退對空地照樣放出；突進只往點的方向走 1 格；後撤退 1 格、方向和點哪裡無關。改成照 `castMotion` 分三種（突進／瞬移＝UNIT_OR_GROUND、後撤＝SELF、其他照一般規則），契約 P5 與 MANIFEST 同步。
- 接線：`castTargeting.aimedCast` 是解析 aim 的唯一處；`tapIntent.hoverHexOf` 讓瞄準中的游標格＝點下去會施放的位置（同一個 resolveTap）；技能鈕頂端對象色帶讀 `TACTICAL_COLORS`；目標圈游標下那一個加粗（`AIM_RING_FOCUS_WIDTH`）。
- 範圍預覽一開始看不見：頁面裡直接 import 模組查證，旗標都對（Cast＋Range），是外觀問題——射程與施法範圍同格都用 screen 疊格邊會洗成白色；冰原、沙漠上 screen 會把同色系填色吃掉。`GroundPriority` 加「同格有施法範圍時射程讓開」，`GRID_OVERLAY.RANGE` 填色 0.1→0.35、新增 `CAST_BLEND` source-over。沙漠、VOID 清楚，冰原可辨但偏弱。
- 驗證：lint、`npm test` 175 檔（`AgentRunner` 時序偶發一次，單獨重跑過）、build、knip、runtime-smoke（battleTime 0.52→4.60）、`perf:fidelity` 6 張（`battle_frozen` 取證後獨立重錄，地形 5 張 0 差異）、`perf-ab --assert` 通過。截圖探針 `tools/ui-e2e/out/aim-shots.mjs`（不進版控）。
- 沒驗的：手感與預警會不會太搶眼，等使用者實機。`onCast` 位移判斷散在 `SkillExecutor`、`BTRegistry`、`SkillStateMachine` 三處（既有耦合，沒動，待提案）。
- **回退**：`git revert` 重錄那個 commit 與功能 commit（順序：先重錄、後功能）。

### DB. 2026-11-24 夜間長鏈：游標格每幀重算、後撤實放、部署查證、兩份提案（主代理 Opus，使用者：你處理、可跑的長鏈就安排、有問題問顧問）
- 顧問指出今晚上線功能的兩個缺口。① 游標格只在 pointermove 更新：滑鼠不動按 1～4 或單位走開時預覽停在舊位置。`useGameInput` 記最後一個滑鼠位置（觸控放開／離開畫布清掉；觸控這條沒實測，Playwright 用的是滑鼠，未驗證），GameCanvas 每幀 `refreshHover`，仍走 `hoverHexOf`。探針 `tools/ui-e2e/out/aim-stale.mjs`（不暫停、滑鼠停在敵人身體上方不動、比對畫出的格子＝現在點下去的範圍）：修前 5/5 失敗（7 格只對上 2～3 格）、修後 5/5 通過。② 後撤類機動技 6 招實放：敵人在 2 格內 13 tick 放出、退 2 格；沒敵人時指令掛著約 4.7 秒後才放（只回報，沒改）。
- `balance:fingerprint` 180/180（今晚引擎相關改動沒動到模擬）。
- PLAY e2e 偶發「點敵人沒送出指令／手機畫面沒敵人」：HEAD 3 次 1 次、改後 3 次 2 次，同類，3 次的樣本分不出差異（HANDOFF D）。
- 部署：重跑失敗的錯誤是「Multiple artifacts … count is 2」（actions/deploy-pages#338）；第一次就失敗的「No artifacts」原因未定（失敗與成功的間隔都是 0 秒）；11-22 起 push 7 次第一次失敗 6 次、dispatch 2/2 成功。workflow 拆 build／deploy 兩個 job，**只在本機 commit，沒 push**（commit 訊息裡的「7 次失敗 5 次」算錯，以這裡為準）。
- 提案：`docs/plans/oncast-motion-decoupling.md`（只寫文件）。工具佈陣開案書補 P0 查證 12 條（explorer 子代理讀碼）：放置順序會影響抽技能 → 觸發 §2.3 停下條件，等使用者決定。
- 其他：`play-mode.md` 加 2026-11-24 註記（P5 規則已改）；記憶加「先用現成管線資源」。
- **回退**：游標格修正一個 commit；workflow 一個 commit（未 push）；文件 `git revert`。

### DC. 2026-11-24 PLAY 介面手機版清查、主畫面入口交換鈕、主角輪廓光（主代理 Opus，使用者：排長鏈做完、入口改成小交換符號）
- 清查（iPhone 14 Pro Safari 可視區 393×659、852×361，觸控）：直向選主角職業列右溢 19 px；橫向選主角面板 418 px 高、開戰鈕在畫面外；直向技能名被截成一個字、HUD 150 px；橫向 HUD 佔高度 34%；主畫面標題卡橫向頂出上緣 36 px。原因：技能鈕用 `className={cn(...)}` 覆寫 Button 的高度、對齊（UI 定義禁止，`ui-audit-static` 只認兩種 className 寫法所以沒抓到）；HUD 用 Tailwind `sm:`（640）、其他畫面用 `useCompactViewport`（900）兩套斷點；只看寬度不看高度；手機底部面板用了真模糊。舊 e2e 的手機輪是 390×844、沒觸控、只查左右。
- 驗收先改紅：`ui-audit-static` 補認 `cn(...)` 與 `sm:` 前綴（修前抓到 PlayHUD 1 處）；PLAY e2e 改成桌機＋iPhone 直／橫（觸控），檢查四邊出界、文字截斷、HUD 高度 ≤ 22%、技能圖示、觸控取消瞄準、結算畫面版面；`E2E_PLAY_VIEWS` 可只跑某個版面。
- PLAY HUD：單列；技能鈕只放技能圖示（沿用檢查器的 `SkillIcon`，投影加 `visual`、`color`）＋快捷鍵數字＋對象色帶，名稱在 title 與瞄準提示；尺寸讀新 token `--ui-play-*`（觸控 48 px），排法在 `index.css` 的 `.play-hud`；手機純色外殼。觀戰倍率改 Segmented；PlayHUD 列進 `CONTROL_BAR_FILES`。瞄準提示移到上方中間，顯示技能名，觸控只寫「點選目標」，多一顆取消鈕。結果：直向 338×94、橫向 458×66（佔 18%）。
- 選主角：窄畫面與手機橫向職業只放文字；手機橫向改兩欄（面板 242 px 高）。文字表移到 `data/ui/labels/play.ts`（PLAY，延遲載入）與 `showcase.ts`（主畫面入口，首屏）。
- 主畫面入口：兩顆大鈕改成一顆入口鈕＋交換鈕（lucide `ArrowLeftRight`），在 START SIMULATION／PLAY 之間切換，預設模擬（9 支工具腳本都點 START SIMULATION）。手機橫向標題卡和入口並排貼底。換入口時不重掛按鈕：重掛會重播上浮動畫，Playwright 點擊時把 `overflow:hidden` 的根捲動 16 px（e2e 抓到）。
- PLAY 中不畫導播攝影機框（DIRECTOR_CAM_FEED、TRK_ID）。
- 主角輪廓光（`engine/renderers/units/UnitOutlinePass.ts`）：精靈／變羊本體畫出來那一刻記下剪影切片與畫布變換，tactical overlay 之後、血條之前在最上層補金色描邊（實線 2 px＋光暈 4 px，CSS px，`UNIT_OUTLINE`）；剪影圖集和受擊閃白共用一次查詢，不用 shadowBlur。站在障礙物、別的單位後面也看得到輪廓。RenderSpec「玩家單位標示」同步。
- 進入點預算：main 256.7 kB，改完 257.57 kB 超標；拆出 showcase 文字表、精簡輪廓程式（外框改用中心＋半寬、拿掉 beginFrame、flush 併進 tactical-overlay 計數範圍）後 257.5 kB 剛好過，**幾乎沒有餘裕**。
- 驗證：lint、`npm test` 175 檔 1634 則、build（預算過）、`audit:ui` 0 違規、`E2E_ONLY=play` 三個版面全過、runtime-smoke（battleTime 0.52→4.57）、`perf:guard`（保真 6 張過；第一次 VOID／FOREST 超標是剛 build 完的負載，重跑全部 16.7 ms 過）、完整 `e2e:ui` 310 項全過（含樣式快照）、knip。截圖探針 `tools/ui-e2e/out/play-iphone-probe.mjs`、`home-probe.mjs`、`outline-shots.mjs`（不進版控）。
- 收尾複查（顧問）：屍體也走 `SpriteUnitRenderer.draw`（`UnitDeathPainter`），拿掉 `hp > 0` 會讓倒下的主角留金邊，加回 `outlineKindOf`；為了預算再省兩處（外框只留光暈寬、`resetTransform`），進入點 257.5 kB 過。外框改寫後在 HEAD 重拍輪廓（桌機 DPR 2、手機，含變羊）對得上；`npm test` 1634、runtime-smoke、knip 重跑過。
- 沒驗的：iPhone 實機（Safari 的合成行為、手感、輪廓粗細）。好幾招共用同一個 `visual`，圖示會一模一樣（例：遠程三招都是箭），只靠快捷鍵與色帶分。
- **回退**：一個 commit，`git revert`。

### DD. 2026-11-24 PLAY 技能鈕兩字縮寫、技能圖示美術輪代表素材（主代理 Opus，使用者：縮寫和每招一個圖示都要）
- 縮寫規則（`data/ui/labels/play.ts` 的 `skillShortLabel`，唯一判斷處）：四字名取後兩字（招式本身：斬擊、彈射、閃現），後兩字以「之」開頭改取前兩字（淨化之光→淨化），三字名取前兩字（震盪箭→震盪），8 招例外表（撞名或不成詞）。先比過前兩字規則：同職業不同槽撞名 24 組（法師可能四招都是「奧術」），後兩字 6 組。`tests/SkillShortLabel.test.ts` 4 則：都是兩字、不以「之」開頭、同一個主角可能同時帶到的技能不撞名（不分陣營，比 PLAY 抽法嚴）、是原名的子字串。修前紅（5 組撞名），加例外後綠。
- HUD：技能鈕圖示 28 px（新 token `--ui-play-slot-icon`）＋下面一行縮寫（`--ui-font-num`）；投影加 `skillId`。DECISIONS「UI」操作列純圖示那條記下這個例外（使用者 11-24）。e2e 加「四顆鈕都有兩字縮寫且不重複」。
- 進入點預算又超 6 bytes（投影在首屏包）：拿掉投影裡沒人讀的 `cost` 與 `mp`（`mp` 是整數、幾乎每個 tick 變，原本會讓 HUD 多重繪），257.5 kB 過。
- 驗證：lint、`npm test` 176 檔 1638 則、build（預算過）、`audit:ui` 0、knip、`E2E_ONLY=play` 三個版面過（直向「畫面裡沒有敵人」一次，是 HANDOFF D 的已知偶發，單獨重跑過）。手機截圖看過縮寫（直、橫）。
- **技能圖示美術輪（art-round，停在代表素材關卡）**：現行圖示依 `visual` 只有 7 種，而且好幾招的技能色接近黑（`mb_u1` 奧術漩渦、`wr_u5` 毀滅重擊），現在的圖示在原尺寸幾乎看不見。沒有生圖工具、Codex 這週不給本專案，代表素材用本機已有的 lucide 線條圖（ISC，`node_modules/lucide-react`，約 2170 個）。對照板 `tools/ui-e2e/out/icon-board.png`（產生：`node tools/ui-e2e/out/icon-board.mjs`，不進版控）：遠程（藍）、法師（藍）、戰士（紅）各四顆，三列＝現行／A 白線色底（底＝技能色壓暗、白線）／B 色線暗底＋光暈，原尺寸貼岩漿戰場、放大 3 倍、灰階。主代理先看：B 和現行一樣，技能色太暗的兩招看不見；A 每種顏色都清楚、灰階也分得出。等使用者選。
- **回退**：一個 commit，`git revert`。

### DE. 2026-11-24 技能圖示美術輪：每招一個圖示（主代理 Opus，使用者：妳決定就好）
- 選風格 A「白線色底」（art-round §3 第 4 點，使用者交給主代理）：對照板 `tools/ui-e2e/out/icon-board.png` 上，B 和現行一樣，技能色接近黑的招（`mb_u1` 奧術漩渦、`wr_u5` 毀滅重擊）在原尺寸看不見；A 線條固定白色，每種技能色都清楚，灰階也分得出。沒派 agy：對照表是一張資料表，一個上下文就做得完，用測試驗收。
- 對照表 `data/ui/skillGlyphs.ts`：170 招各指定一個 lucide 線條圖（共 114 種），同一職業 34 招不重複（兩陣營一起算）。`tests/SkillGlyphs.test.ts`：每招都有、只有這些招、圖在已安裝的 lucide 裡而且是正式名稱（`angry`、`music`、`waves` 是轉發別名，改成 `face-angry`、`eighth-notes`、`waves-horizontal`）、同職業不重複、JSON 和表與 lucide 原始資料一致。先紅（JSON 還沒產生）後綠。
- 不把線條打進程式包：lucide 會被分到預載的 `vendor-ui`，初始載入預算只剩約 2.6 kB。改成 `npm run gen:skill-glyphs`（`tools/assets/gen-skill-glyphs.mjs`）把用到的圖抽成 `public/assets/ui/skill_glyphs.json`（26 kB），`hooks/adapters/skillGlyphs.ts` 第一次要用時才下載。`SkillIcon` 有對照就畫徽章（`.skill-glyph`：底＝技能色壓暗到 55%、外框＝技能色、白線），還沒載完或沒有對照（編輯器新增的技能）用舊的程序圖示。檢查器與 PLAY HUD 同一個元件。進入點與初始載入預算都過。
- 沒換的：戰場上單位頭頂的詠唱量表（`GaugePainter`，畫布）仍是舊圖示；換它是渲染線，`battle_frozen` 保真基準可能要重錄，留在 HANDOFF。
- 驗證：lint、`npm test` 177 檔 1642 則、build（兩個預算都過，JSON 有複製到 dist）、`audit:ui` 0、knip、完整 `e2e:ui` 313 項全過（含樣式快照）、手機直橫截圖看過（四顆圖示都不一樣，暗色技能也看得到）。ASSET_LEDGER §6b 記 lucide（ISC）。
- **回退**：一個 commit，`git revert`；只想退回舊圖示，刪 `public/assets/ui/skill_glyphs.json` 也會自動退回。

### DF. 2026-11-24 推上 main 後 Pages 建置超出進入點預算，地圖編輯工具列改延後載入（主代理 Opus，使用者：推上）
- DC～DE 四個 commit 快轉進 main 並 push（c9045c54..c53554c2）。Pages 的 build job 失敗：CI 算出進入點 gzip 257,502 bytes，預算 257,500（本機同一份是 257,499，兩邊 zlib 差幾個 bytes）。線上仍是上一版。
- 門檻不能放寬（CLAUDE.md），所以找首屏用不到的東西搬出進入點：用 source map 看進入點組成，引擎本來就要在首屏跑（展示模式），UI 裡 `MapEditorToolbar`（原始碼 10 kB）只在手動模式（HUD 開著）出現，改成 `React.lazy`（和 PLAY 畫面、工具視窗同一種做法）。進入點 257.5 → 256.6 kB，初始載入 380.6 → 379.8 kB，留出約 0.9 kB 餘裕。
- 驗證：lint、`npm test` 177 檔 1642 則、build（兩個預算過）、knip、完整 `e2e:ui`：第一次第一頁就逾時（開發伺服器冷啟動），重跑 312 項過、1 項失敗＝PLAY iPhone 直向「畫面裡沒有敵人可瞄準」（HANDOFF D 的偶發），單獨重跑直向又失敗一次。這次在同一個版面連兩次，比之前頻繁，記進 HANDOFF。
- **回退**：一個 commit，`git revert`。

### DG. 2026-11-24 PLAY 主角標示：輪廓 50%、腳下橢圓換成地塊光（主代理 Opus，使用者：輪廓太強改 50%、有輪廓就不要橢圓、腳下用網格的特效發亮）
- 輪廓：`UNIT_OUTLINE.HERO.ALPHA` 0.5，貼回時乘上去。腳下橢圓（`TacticalRenderer.drawPlayerRings`）與 `TACTICAL_DRAW.PLAYER_RING_*` 六個常數刪掉；瞄準圈原本借用光圈的脈動速度，改成自己的 `AIM_RING_PULSE_SPEED`。
- 腳下那格：沿用現成的地塊光（`GridOverlays` 的 LIGHT 層，screen 疊色），`GridRenderStrategy` 在 agents 迴圈記下主角所在格（`agent.q／r`），寫進那格 TERRAIN op 的 `oLightCol／oLightInt`。誰要標示只在 `UnitOutlinePass.outlineKindOf` 判斷（改成 export，輪廓與地塊光共用）。強度 `TILE_LIGHT` 1.25 × `GAIN` 0.4 = 0.5，已經頂到共用的 `GRID_OVERLAY.LIGHT.MAX_ALPHA`，沒動。
- **修到的舊 bug**：`RenderOp.clear()` 沒重設 `oLightCol／oLightInt`（以前沒人寫入所以沒發現），池子重用後上百格都亮。補重設，`tests/RenderOpClear.test.ts` 擋（修前紅、修後綠）；探針量到修後一幀只剩主角那一格。
- 看圖（`tools/ui-e2e/out/marker-biomes.mjs`，五種地形各一張主角特寫，桌機 DPR 2、RTX 4070）：岩漿、森林、冰原、虛空清楚，沙漠最淡（金色疊橘黃）。虛空那張亮格在主角旁邊：不暫停連拍（`marker-burst.mjs`，主角走路中每 250 ms 一筆）量到邏輯格和腳位換算的格最多差 1 格，只在走進下一格那一刻切換，是「站的那一格」的正常行為，沒改。地塊光優先序最低（`GroundPriority`：預警、施法範圍、危害、狀態地色、縮圈都會蓋過），主角被變羊、站上紅格時腳下不亮，只剩輪廓與箭頭；列進 HANDOFF §3 給使用者實機看，沒動優先序。
- RenderSpec「玩家單位標示」、`constants/terrain.ts`（`PLAYER_MARK` 註解）、DECISIONS「UI」同步。
- 驗證：lint、`npm test` 178 檔 1643 則、build（進入點 256.7／257.5 kB）、runtime-smoke（battleTime 0.52→4.57）、`perf:guard`（保真 6 張過，`battle_frozen` 0 差異）、`E2E_ONLY=play` 三個版面全過。沒驗的：iPhone 實機。
- **回退**：一個 commit，`git revert`。

### DH. 2026-11-25 PLAY 操控手感：實測延遲來源、MOBA／RTS 對照、ADR 0026、K1 玩家指令打斷規則（主代理 Opus，K1 實作 agy Gemini 4 Neon high；使用者：控制不貼手、研究 MOBA／RTS、問答定規則、合併 K1）
- 研究（`docs/plans/control-feel.md`）：探針 `tools/ui-e2e/out/input-latency3.mjs`（不進版控）量到傳導鏈本身 1～3 tick；延遲來自玩家指令沿用 AI 規則：普攻前搖中下移動等前搖走完（中位數 0.48 秒，10 筆）、走路中改向等 `REPATH_MIN_S`（中位數 0.23 秒，10 筆）、冷卻／魔力不足／自身技身邊沒敵人時乾站不普攻（魔力只靠出招累積，魔力不足會卡死）；輸入層放開才送、漂移超過 8 px 指令不見。使用者問答定案寫成 ADR 0026，拆 K1～K4（§7）。
- K1（Neon 約 16 分鐘，7 則紅色驗收一次全綠、沒動測試）：打斷規則集中在 `Orders.orderInterrupts`；取消走 `SkillStateMachine` 新的 CANCEL 邊；`MovementSystem.allowImmediateRepath`；`ORDER_CAST` 依 `playerCastRefusal` 拒收、HUD 變暗並在上方提示原因（`PLAY_TEXT.CAST_BLOCK_*`）；SELF 招直接放，`targetModeOf` 搬到 `SkillQueries`。
- 主代理審查補兩處：取消前搖原本不發事件，詠唱字與詠唱序列會殘留 → 新事件 `CAST_CANCEL`（`CombatSystem.cancelCast` 發，`announcesCast` 與 CAST_START 共用判斷；HUD 直接收掉詠唱字、`SequenceSystem.cancel`）。普攻冷卻被當成拒收，反擊中普攻鈕幾乎一直變暗（PLAY e2e 抓到）→ 普攻冷卻不拒收（攻擊間隔，MOBA 也不拒收），加一則驗收。舊測試「冷卻中下的施放指令不會被丟掉」與 ADR 0026 相反，移除。
- 改後：普攻前搖中下移動，固定種子模擬 23 次有 22 次 1 tick 內換路；剩 1 次是路被隊友擋住、先照堅守打一下（ADR 0022 既有設計，沒改，改了可能來回抖動）。走路改向 4 筆都 1 tick。瀏覽器探針換很多場後頁面會當（main 同樣會，第 27 輪），樣本因此小。
- 驗證：lint、`npm test` 179 檔 1650 則、build（進入點 257.2／257.5 kB，只剩 0.3 kB）、knip、`balance:fingerprint` 180／180 相同、runtime-smoke、`E2E_ONLY=play` 三個版面過（iPhone 直向「畫面裡沒有敵人」偶發一次，單獨重跑過）。沒驗的：實機手感。
- **回退**：`git revert 3a59fc62`（K1 實作）；驗收在 `bceb2eb1`。

### DI. 2026-11-25 PLAY 操控 K2 奧義詠唱逐步扣魔、K3 桌機滑鼠與 Quick Cast（主代理 Opus，實作 agy Gemini 4 Neon high 兩條並行；使用者：照 session-002 開 K2、K3，合併）
- 前置（主代理，`7d955603`）：播放列 `PlaybackHUD` 在展示與 PLAY 模式是隱藏的，改 `React.lazy`，進入點 257.2 → 255.5 kB；`windows.e2e.mjs` 支援 `--only=<組>`、新增 `npm run e2e:play`（允許清單只收確切指令）。完整 `e2e:ui` 314 項過。
- K2（Neon 約 6 分鐘，10 則紅色驗收全綠、沒動測試）：`SkillStateMachine` 新增 `drainsManaDuringWindup`（tag ULT，扣魔、結算、魔力檢查共用）與 `windupDuration`（`beginWindup` 與扣魔共用）；每 tick 扣 `cost × min(dt, castTimer) ÷ 時長`、扣到 0 為止，完成只加 `gain`；前搖中的奧義不算魔力不足；不新增 Agent 欄位。`BTRegistry` 386、1007 行與 `TargetingSystem` 166 行的 `a.mp >= s.cost` 是既有重複判斷，沒動。
- 指紋重錄（`cedd9f7a`）：改前 180／180 全不同（取樣含 mp）；`--dump=TEAMS:0` 比對 main，第一個差異在第 15 幀，只有詠唱奧義中的單位 mp 不同。`balance:sim` 兩種子各 1000 場（±3.1%）藍方勝率：種子 1 50.0 → 50.2%、種子 21 50.8 → 51.5%，平均每場 +0.1 秒，雜訊內。
- K3（Neon 約 19 分鐘，PointerGesture 8 則與 e2e K3 11 項全綠、沒動測試）：`tapIntent.pointerGesture` 對應表（PLAY 滑鼠左鍵按下即下令、中鍵拖鏡頭、右鍵拖鏡頭或點一下取消瞄準；觸控與非 PLAY 照舊）；`resolveQuickCast` 與瞄準中 `resolveTap` 共用 `resolveAimCast`；`useGameInput` 照手勢分派，`PlayHUD` 的 window `contextmenu` 監聽移除（右鍵取消只在輸入層）。Quick Cast：`components/ui/play/playPrefs.ts` 唯一擁有者（localStorage，預設關；鍵名放這裡而不是 `constants/ui.ts`，因為 `UI_PIN` 受 `ConstantsBarrel` 快照鎖定），選主角畫面開關（非觸控才顯示），`App` 持有 ref 接 `GameCanvas`→`useGameInput` 與 `PlayHUD`。附帶消失：PLAY 暫停時滑鼠左鍵拖會變成編輯用的拖單位（`MOVE_AGENT`）。
- 紅色驗收的 e2e 全在暫停中做、監聽 bus 記錄送出的 UI_COMMAND，避開「敵人移動中點偏」偶發。寫的時候踩過：鍵 1～4 對應槽位順序是 ULT／ACTIVE／BASIC／MOBILITY，開局按 1、2 會被魔力拒收，所以改用普攻槽（鍵 3）；左鍵點的空地要離單位 ≥3 格，否則會點到身體框。
- agy 第一次派 K2 時，第一步就用終端機讀派工單被拒、整次結束（派工單裡「讀檔用內建工具」那句它還沒讀到）；`-p` 直接寫明後重派就正常。
- 驗證（`integ/k2k3`，主資料夾）：lint、`npm test` 181 檔 1668 則、build（進入點 256.1／257.5 kB）、knip、`balance:fingerprint` 180／180 相同、runtime-smoke（battleTime 0.52→4.65）、完整 `e2e:ui` 324 項全過。沒驗的：桌機實機手感、iPhone。
- **回退**：K3 `git revert 3be5a80d`；K2 `git revert bbb0eb52 cedd9f7a`（要一起退，指紋跟著實作）；播放列延後載入在 `7d955603`。

### DJ. 2026-11-25 PLAY 操控 K4 觸控（主代理 Opus，實作 agy Gemini 4 Neon high；使用者：照 session-003 開 K4，合併）
- 紅色驗收（主代理，`a25bad46`）：`tests/PointerGesture.test.ts` 改寫觸控一則、加 `multiPointerGesture`、`resolveSkillDrop` 共 8 則紅；`windows.e2e.mjs` 的 `runPlayTouchChecks` 用 CDP `Input.dispatchTouchEvent` 送真的觸控（`page.click`／`page.mouse` 在 `hasTouch` 裡仍是滑鼠指標），iPhone 兩版面各 11 項，main 上紅 4 項（單指滑動、兩指平移、技能鈕拖曳兩項），其餘是防退化（點按下令、第二指取消、捏合在 main 已成立；捏合本來就在 `useCameraControl`，不另做）。探針前提：畫布真的收到 `touch`、真的同時兩指。
- 實作（Neon 約 16 分鐘，`302b64e6`，沒動驗收）：`tapIntent` 的 PLAY 觸控 `ORDER_ON_UP`（放開位置下令）、`multiPointerGesture`（只有 PLAY 觸控剛好兩指是鏡頭）、`resolveSkillDrop`（不在畫布或不能接指令＝取消；在畫布上走 `resolveQuickCast`，沒目標＝留在瞄準）；`useGameInput` 兩指中點位移送 `CAMERA_PAN`；`quickCastRef` 改成 `PlayPointerPort`（`quickCast`、`hoverAt`、`dropSkill`）；`PlayHUD` 技能鈕拖曳（超過拖曳門檻才送 `SET_AIM`，拖曳後補發的 click 抑止、鍵盤 click 照舊）；`.play-slot` `touch-action: none`。附帶消失：PLAY 暫停中單指從單位身上滑動會變成編輯用的拖單位（`MOVE_AGENT`）。
- e2e 前提加固（主代理，`8642ed11`、`b1db24f9`，斷言不變）：敵人只選腳下 56 px 內沒有別的單位的、點腳下往上 12 世界 px（腳下在身體框下緣，會落到上一格空地：HANDOFF D「瞄準時點敵人沒送出指令」的來源之一）、取目標前等鏡頭停下、空地與滑動起點要在畫布上；觸控檢查移到 HUD 出現後立刻做（主角較晚會先倒下）、開頭清掉殘留瞄準、結束時交還導播縮放；「瞄準時點敵人」改比點擊前後的施放筆數。修前完整跑偶發 2～4 項，修後 iPhone `e2e:play` 連兩次、完整 `e2e:ui` 一次全過。一次直向技能鈕拖放沒送出施放（留在瞄準），原因未明，加診斷後沒再出現。
- 驗證（`integ/k4-touch`，主資料夾）：lint、`npm test` 181 檔 1675 則、build（進入點 256.4／257.5 kB）、knip、`balance:fingerprint`、runtime-smoke、完整 `e2e:ui` 346 項全過。沒驗的：iPhone 實機；拒收槽不能拖、SELF、觸控筆、非 PLAY 觸控只有讀碼與單元測試。
- **回退**：`git revert 302b64e6`（e2e 前提加固的兩個 commit 可留著）。

### DK. 2026-11-25 K4 後續：PLAY 連點不重設縮放、非 PLAY 右／中鍵拖出畫布後游標格停更新（主代理 Opus；使用者：PLAY 關掉雙擊重設、直接 commit 到 main）
- 部署：`73b8956b` 的 Pages 第一次就成功（run 45634376593）。11-24 拆成 build、deploy 兩個 job 後 push 6 次，deploy 步驟 5/5 第一次成功，唯一失敗是 build job 的進入點預算（DF）。
- 游標格（`hooks/useGameInput.ts`）：`handlePointerDown` 先把指標記進 `activePointers` 才判斷 `IGNORE` 就 return；這種指標沒有 capture，在畫布外放開時畫布收不到 `pointerup`，那筆紀錄留著，K4 加的提早 return（`IDLE` 且有按著的指標）就一直擋掉懸停。改成 `IGNORE` 不記（從根源修，不加指標類型判斷）。探針（`tools/ui-e2e/out/hover-stale-probe.mjs`，不進版控；非 PLAY、右鍵與中鍵各一次：畫布上按下、拖到按鈕上放開、回畫布掃 9 點數游標格非 null）：修前 0/9、0/9，修後 9/9、9/9；不按鍵移出移回的對照 7/9～9/9（展示鏡頭會動，部分點落到地圖外）。沒處理的邊角：已有觸控按著時再按 `IGNORE` 的滑鼠鍵，仍走多指標分支、沒有 capture。
- 雙擊／雙點重設縮放（`hooks/useCameraControl.ts`）：PLAY 模式連點是連續下令，`dblclick` 與觸控雙點不再交還導播（`tapResetsZoom`，讀 `engine.matchFlow.isPlay`）；手動、展示模式照舊。`tests/CameraInput.test.ts` 加一則（真的 `MatchFlowSystem.startPlay`），拿掉判斷時會紅（2 次重設）。
- 驗證（主資料夾）：lint、`npm test` 181 檔 1676 則、build（進入點 256.5／257.5 kB）、runtime-smoke、完整 `e2e:ui` 全過。沒驗的：實機（HANDOFF §3）。
- **回退**：`git revert` 這個 commit。

### DL. 2026-11-25 K1～K4 Fable 終審（API）與三項修正（主代理 Opus，終審 Fable 5.2 走 API 點數 $2.09；使用者：Fable 開案、終審用 API，修 #1～#3）
- 終審：單次請求附 `bceb2eb1^..HEAD` 的程式與測試 diff、`useGameInput.ts`、`tapIntent.ts`、ADR 0026、`control-feel.md`、`AGENTS.md`（輸入 86826、輸出 34828 token）。報 4 項 important，主代理讀碼查證 3 項成立；第 4 項（拖技能鈕時主角陣亡，`dragRef` 殘留）不成立：結算時 `PlayHUD` 整個卸載（`App.tsx`），觀戰期間沒有技能鈕。其餘（既有 bug、架構、低信心）記在 HANDOFF §2 PLAY 那條。
- #1 奧義詠唱中換目標乾站：同一招前搖中的施放指令只要不是延續同一個前搖（換目標、換格），會取消前搖、已扣的魔力不退，但拒收判斷在取消前做、把它當成延續而跳過魔力檢查，新指令就因魔力不足在 `OrderCast` 原地等回魔。改成先組指令，`orderInterrupts(...).cancelWindup` 為真時用取消後的狀態判斷（`playerCastRefusal` 加 `restartsWindup`，`resourceBlock` 的 `isThisWindup` 改成參數）：魔力不夠就拒收、不打斷。
- #2 瞄準卡在放不了的槽：瞄準中那一槽進冷卻後，點目標被靜默拒收、瞄準不清；再按同一顆鈕只跳「冷卻中」。改成施放被拒收時，瞄準的是同一槽就結束瞄準（`UICommandSystem`，仍是 `state.aim` 唯一寫入處）；`PlayHUD.pressSlot` 拒收時若按的是瞄準中的那一顆，先送 `SET_AIM null`。
- #3 滑鼠 chord：同一個滑鼠已按著一顆鍵時再按或放另一顆，瀏覽器只發 `pointermove`（`button` 是變化的那顆）。`useGameInput` 把按下、放開的手勢起止抽成 `beginGesture`／`endGesture`／`resetGesture`，`pointermove` 用 `tapIntent.mouseChordChange`（按鍵位元表只在 `tapIntent`）判斷：按下＝放棄目前手勢、照那顆鍵開始（左鍵照樣下令）；放開的是目前手勢的那顆＝照放開結束（右鍵點一下照樣取消瞄準），再由還按著的鍵接手、不下令。
- 紅色驗收（主代理先寫）：`tests/PlayReviewFixes.test.ts` 4 則（#1、#2 各一則紅、一則防退化），紅在要驗的那一行；`PointerGesture.test.ts` 加 `mouseChordChange`、`heldMouseButtons` 3 則；`windows.e2e.mjs` 的 K3 桌機加 3 項（右鍵拖中按左鍵下一筆指令、放開右鍵後左鍵不拖不下令、左鍵按著時右鍵點一下取消瞄準），main 上 3 項全紅。
- 驗證（`fix/k-final-review`，`C:\Git\_wt_k3_input`）：lint、`npm test` 182 檔 1683 則、build（進入點 256.9／257.5 kB）、knip、`balance:fingerprint`（TEAMS／ROYALE／SQUADS 各 60/60 相同：`resourceBlock` AI 也在用，行為沒變）、runtime-smoke、完整 `e2e:ui` 346 項過（另 3 項：chord 驗收本身的落點問題，改完後 `e2e:play` 連兩次 chord 三項都過；K4 點按、滑動是既有偶發，見下）。chord 驗收第一版把右鍵拖到開頭取的空地座標，前面拖過鏡頭（還會被畫面邊緣夾住），左鍵常落到地圖外：改成右鍵按著不拖、按之前重取空地。探針（`tools/ui-e2e/out/chord-probe.mjs`，不進版控）：右鍵按著時按左鍵，main 0/2 送出指令、分支 3/3；觸控點按分支 4/4。
- HUD 那一半的 #2 探針（`tools/ui-e2e/out/hud-aim-probe.mjs`，不進版控；瞄準某槽 → 冷卻 99、魔力 0 → 再按那顆鈕）：main 瞄準留著、分支瞄準結束。
- e2e 偶發：K4 單指點按／滑動有三種失敗。① 放開時原本的空地座標已不在地圖上（`tapNow.hex` null，取目標後鏡頭又動了）；② 敵人走進那一格（送出 `ORDER_ATTACK`）；③ 格子正確、事件序列正常（`pointerdown`、`pointerup`），卻沒送出指令，原因未明。同一資料夾只跑 `iphone-landscape` 交替 A/B 各 3 次：main 失敗 2 次（滑動沒指令一次、②一次）、分支 0 次；分支加內部紀錄只跑兩種 iPhone 版面 5 次全過。③ 只在先跑桌機的完整套件裡出現（分支 10 次有 3 次、main 5 次 0 次），差異還不足以下結論，可能是真的 bug。K3「左鍵按下送移動」與「瞄準時點敵人」在 main 也偶發（主角倒下或點偏）。沒驗的：實機（HANDOFF §3）。（11-26 更正見 §2 DM：③ 是真的 bug；「只在完整套件出現」不成立；② 推論是敵人身體框、沒有單獨抓到。）
- **回退**：`git revert` 這一輪的 commit。

### DM. 2026-11-26 PLAY 點己方身體框蓋住的地面不再被吞掉（主代理 Opus；使用者：追 K4 e2e 偶發 ③，根因回報後選「A＋B 都修」）
- 根因（DL 的 ③）：放開點那一格是空地，但落在主角或隊友的身體框裡（身體框比格子高，再加觸控容差 14 px）。`pickAgentAt` 身體框優先，`resolveTap` 在 PLAY 對己方單位一律回 `NONE`，移動指令被吞掉。確定性重現（`tools/ui-e2e/out/k4-bodybox-repro.mjs`，不進版控；PLAY 暫停中找這種點、CDP 真觸控點一下）：iPhone 直、橫各 10 場，這種點 10/10 沒送指令，對照的空地點 10/10 送出 `ORDER_MOVE`；畫面上可走空地被己方身體框蓋住的比例直向 19.4%、橫向 11.0%（敵方 7.5%、9.0%，n≈1.9 萬點）。e2e 原本選的空地（`k4-e2e-ground.mjs`，各 30 場）落在己方框裡直向 2 場、橫向 5 場，就是 ③ 的來源；桌機滑鼠也會中（紅色驗收在桌機重現），所以 DL 寫的「只在完整套件出現」不成立。DL 的 ②「敵人走進那一格」推論是落在敵人身體框，沒有單獨抓到。
- A（產品，`engine/systems/ui/tapIntent.ts` 的 `resolveTap`）：PLAY 不瞄準時點到己方單位，指標那一格不是它站的格子就落到原本的點地面判斷（地圖上、非障礙物＝`ORDER_MOVE`）；那一格就是它站的格子、或點到非 PLAY 照舊。那一格站著別的單位（前面的隊友蓋住後面的敵人或隊友腳下）時也是 `ORDER_MOVE`：`UICommandSystem` 本來就收有人的格子、走得過去才走，測試釘住現狀；要不要改成攻擊那格的敵人是新規則，沒做。敵人身體框照舊攻擊；瞄準中走 `resolveAimCast`，沒改（同類問題，HANDOFF §2 PLAY 等使用者決定）。契約 P5 原樣通過。
- B（e2e，`tools/ui-e2e/windows.e2e.mjs` 的 `playScreenTargetsNow`）：選空地改用產品自己的 `renderer.unit.pickAgent`＋觸控容差＋`K3_PICK_SLACK_PX`（6 px），取代「離所有單位 3 格」的估法；另外回傳 `behind`（己方身體框本體蓋住的空地），K3 桌機、K4 兩種 iPhone 各加一項「點己方身後的地面送出移動」。
- 紅色驗收（改 A 之前）：`tests/TapIntent.test.ts` 加 3 則（真的開一場 PLAY），2 則紅在要驗的那一行；第 3 則原本紅在前提：戰鬥中 `SET_OBSTACLE` 排到下一個 tick 才套用，測試改成 emit 後 `flushQueued()`。`e2e:play` 新增三項全紅（`behindSent: []`）。
- 驗證（`fix/play-tap-own-body`，`C:\Git\_wt_k3_input`）：lint、`npm test` 182 檔 1686 則、build（進入點 256.9／257.5 kB）、knip、runtime-smoke；完整 `e2e:ui` 349 項過，新增三項全過，另 3 項紅：桌機 Quick Cast、iPhone 直向技能鈕拖放與「瞄準時點敵人」，都是瞄準路徑（`resolveAimCast`／`resolveSkillDrop`，這次沒動），是既有偶發；接著重跑 `e2e:play` 100 項全過（含這 3 項）。沒驗的：實機（HANDOFF §3）。
- **回退**：`git revert` 這一輪的 commit。
### DN. 2026-11-26 瞄準中點己方身體框蓋住的地面、onCast 位移判斷收進 SkillQueries（主代理 Opus；使用者 11-26 積壓卡片：瞄準「照樣改」、onCast「同意動工」）
- 瞄準（`engine/systems/ui/tapIntent.ts`）：DM 的判斷抽成 `ownBodyOverGround`（PLAY、己方、指標那一格不是它站的格子），`resolveTap` 的移動與 `resolveAimCast` 共用這一處。`resolveAimCast` 先看點到的單位是不是這招的目標（是就對它施放，治療點隊友照舊），不是且 `ownBodyOverGround` 成立就落到地面判斷（UNIT_OR_GROUND 的招對那一格施放）；Quick Cast、技能鈕拖放、`hoverHexOf` 預覽都走 `resolveAimCast`／`resolveTap`，一起跟上。`tests/TapIntent.test.ts` 加 2 則（真的開一場 PLAY）：範圍技點主角／隊友身後空地＝對那格施放、預覽同一格；點己方自己站的格子、地圖外、單體技點己方身體框＝不動作。
- onCast（照 `docs/plans/oncast-motion-decoupling.md`）：`SkillQueries` 匯出 `castMotion`、新增 `movesSelf`、`hasCastAction`；`motionOfAction` 用 `never` 窮舉，`CastAction` 加新種類沒處理就編譯失敗。`SkillExecutor` 的 `mobilityDash`（仍只認 DASH）、`retreated`（`castMotion === 'BACK'`）、不前衝條件（`!movesSelf`），`SkillStateMachine` 的定身擋招（`movesSelf`）都改讀它。資料裡的 `onCast` 都只有一個動作（BLINK 2、DASH 3、RETREAT 6），同義替換。
- 驗證（主資料夾 main）：lint、`npm test` 182 檔 1689 則、build（進入點 257.0／257.5 kB）、knip、`balance:fingerprint`（TEAMS／ROYALE／SQUADS 各 60/60 相同）、`e2e:play` 100 項全過。沒驗的：實機（HANDOFF §3）。
- **回退**：`git revert` 這一輪的 commit（瞄準與 onCast 各一個）。
### DO. 2026-11-27 PLAY 指令路徑三項耦合（開案書 `docs/plans/play-order-decoupling.md`；研究與 D0～D3 實作 Fable 5.2 子代理，審查與合約其餘四處主代理 Opus；使用者 11-26：第 1 項選 A、D1／D2 動工）
- 研究：Fable 讀 Game Programming Patterns（Command、Event Queue、State）、OpenRA、0 A.D.、Unity／Android 的拖曳門檻；結論是不改走 `engine.bus`（回放快轉時 bus 靜音，ADR 0019 禁止模擬層訂閱），改把職責放回擁有者。
- D1（`55a0cd8f`）：`currentTelegraph` 只由 `SkillStateMachine` 寫：`beginWindup` 多收預警格參數、`endWindup` 清掉，`CombatSystem`、`CastingEngine` 不再寫；登記進 `AGENT_FIELD_OWNERS`。新測試 `tests/TelegraphOwnership.test.ts`（先紅後綠）。審查時把重複的「會不會預警」判斷收成 `SkillQueries.announcesCast`，`CombatSystem` 與測試都讀它（`7c3d853e`）。
- D2（`756e8822`）：拖曳門檻收成 `tapIntent.isPastDragSlop`；`useGameInput` 兩處直接讀，`PlayHUD` 經 `PlayPointerPort` 讀（元件不能 import 引擎模組）。埠還沒填時當成還沒開始拖。
- D3（`48b1c6ce`）：`UICommandSystem.applyPlayerOrder` 搬成 `engine/systems/orders/OrderIntake.ts` 的 `applyOrder`，`UICommandSystem` 回到只驗證；ADR 0027。合約「系統之間只透過 `engine.bus`」改寫成「改別的系統的狀態呼叫擁有者的 API，bus 只通知、模擬層不訂閱」：`AGENTS.md`（Fable）、`CLAUDE.md`、`docs/METHODOLOGY.md`、`.claude/agents/reviewer.md`、`.codex/agents/reviewer.toml`（主代理；子代理不改主代理合約）。合約改動下一個工作階段才生效。
- 驗證：D0 逐 tick 探針（`tools/ui-e2e/out/order-ab.mjs`，不進版控；3 種子、89 道 `ORDER_*`，取消前搖 16、立即換路 15、拒收 8、預警格出現 14／清掉 13）D1、D3 後和基準 `cmp` 相同；`balance:fingerprint` 每包 180/180；`perf:fidelity` 六張 PASS、改前改後數字相同；runtime-smoke 過。審查後重跑（`_wt_play-orders`）：lint、`npm test` 183 檔 1695 則、build（進入點 257.0／257.5 kB）、knip、指紋 180/180；主資料夾 `e2e:play` 100 項全過。沒驗的：實機（行為不變，無新項目）。
- **回退**：反向 `git revert` 這四個 commit（`7c3d853e`、`48b1c6ce`、`756e8822`、`55a0cd8f`）。
### DP. 2026-11-27 工具佈陣收斂（開案書 `docs/plans/tool-deployment.md`、ADR 0028；P0～P4 與判準、情境表 Fable 5.2 子代理，P5 收尾、P6、審查主代理 Opus；使用者 11-26 同意動工含 P5）
- 五支無畫面工具（`simFingerprint.ts`、`ai-idle-sim.mjs`、`batch-sim.mjs`、`mobility-probe.mjs`、`record-bench.mjs`）的佈陣改走新入口 `tools/sim/headlessBattle.ts` 的 `buildHeadlessBattle`，它只組合 `Deployment.ts` 的 `planRoster`／`deployRoster`；對戰規模只留 `SIM_SCENARIOS` 一份。引擎、`data/`、`constants/`、`types.ts` 零修改。`tests/HeadlessBattle.test.ts` 驗入口並掃描 `tools/balance`、`replay`、`sim` 不得自己佈陣。
- 停下兩次：① P2／P3 的「新值落在舊版三種子最小～最大」判準有約一半機率誤判（20/105 值在外）。主代理加跑 ai-idle TEAMS 種子 4～9 改前改後（`node tools/balance/ai-idle-sim.mjs --scenario=TEAMS --battles=200 --seed=N`），合併種子 1～9 後各職業勝率 |z|≤0.75、idle% 差 ≤0.1 點，判為雜訊，開案書 §3.2(c) 改成兩比例 z 檢定（|z|<2）。swapSides 3000 場×3 種子合計 A +0.69（±1.46）、B −0.35（±2.06），在雜訊內，沒動 `Deployment.ts`。② P5 讓 `PlayerOrders`（縮圈）、`PlayerStance`（反擊）兩則測試變紅：它們靠種子湊站位。改成明寫前提（縮圈：全部原地堅守、縮圈掃到誰就由誰當主角；反擊：找攻擊者在 2 格到 `COUNTER_LEASH_HEX` 之間的種子），新舊佈陣下都過。種子 73 在新站位下攻擊者 9 格外，照規則不追，不是 bug。
- P5：預測（改前寫定）TEAMS 0/60、SQUADS 0/60、ROYALE 60/60，結果一致；重錄後逐筆比對基準 TEAMS 60、SQUADS 60、ROYALE 0 場變，180/180。
- 工具輸出從這一輪起和舊紀錄不能直接比（分界 `31c74032`）；新工具和遊戲同樣左邊陣營先放。
- 驗證（`integ/2026-11-27`，DN、DO、DP 三條合在一起）：lint、`npm test` 184 檔 1704 則、build（進入點 257.0／257.5 kB）、knip、`balance:fingerprint` 180/180、runtime-smoke 過。`e2e:play` 四次 2／2／3／0 項紅，main（`08f81481`）交替跑兩次 3／2 項紅，失敗項目都是 K3／K4 既有偶發（HANDOFF §2 D），判為偶發。
- **回退**：反向 revert；P3 依賴 P2 與情境表收斂（`5ba85f97`），先退後者之後的 commit；P5 程式與基準同一個 commit，不用 `--record` 回退。
### DQ. 2026-11-28 畫面打光：WebGL2 打光與後製通道（ADR 0029 取代 0001；開案書 `docs/plans/visual-experiment.md`、`docs/plans/lighting-pass.md`；主席 Fable 5.2，階段 A～E 由排程工作階段跑；Codex 做 F0 探針、F3 長條圖工具、盲評與 F4 調查；使用者 11-27「畫面好很重要」、11-28「0001 改」「你全權處理弄好你滿意就回主線部署」）
- **結論**：使用者說戰場「亂而平」。量測（`npm run perf:layers`）證實 FOREST、ICE、DESERT 的環境比單位亮；只調烘焙打光在 64 px 下看不出差別、只在 Canvas 2D 壓暗做不出衰減與投影。改成世界照舊用 Canvas 2D 畫，之上加一個 WebGL2 通道打光：冷環境光加月光、每個單位一盞暖色點光、地面投影與接觸暗部、特效與玩法標示不受壓暗、特效照亮周圍、泛光、色調映射。
- **做法**（`engine/renderers/lighting/`，參數只在 `constants/lighting.ts`）：`RenderPipeline.draw` 在通道啟用時把世界畫進離屏的世界畫布，每畫完一個 op 呼叫 `LightingPass.tag` 記遮罩（直立物幾何、特效、玩法標示，半解析度；地塊本體不重畫）並收集點光與投影物；`present` 上傳、打光、後製、貼回主畫布。疊層與 HUD 照舊畫在主畫布，不打光。不引入任何函式庫。
- **開關與退路**：預設桌機開、觸控裝置關；`?lit=0`／`?lit=1` 覆寫。WebGL2 或 `EXT_color_buffer_float` 拿不到、只有軟體算圖（`failIfMajorPerformanceCaveat`）、render target 建不起來、context 遺失時走原路徑。自適應品質降到解析度階層（`RENDER_QUALITY.LIT_MAX_TIER`）時釋放通道、這個頁面不再打開（網址明寫 `lit=1` 時不關）。
- **量測**（每個數字的指令在 `docs/plans/lighting-pass.md` §7）：
  - 盲評（兩位 Sonnet `reviewer`，匿名、左右隨機的對照板，取低分，六張平均）：打光關 3.5、開 5.2；兩位六張都偏好打光版。體積感與材質兩項開關同分（40 px 的單位上看不出來）。第一位在四張圖給打光版的可讀性 1 分（關是 2 分）：光池外的單位與暗處的格線要找；之後把單位保底受光與環境光調高，這次調整沒有再送評。
  - 內顯（無頭 Edge 不加旗標選到 AMD 內顯、1280×720）：打光讓 33 FPS 掉到 17；約 30 秒內自動關掉，回到 56 FPS（關掉後品質階層也降了）。
  - 桌機 RTX 4070、2560×1440：特效壓力下平均少約 7 FPS（被 56 Hz vsync 釘住，沒有每幀毫秒數）。
  - 手機模擬（只降 CPU 4 倍）：平均 FPS 少三到四成，所以觸控裝置預設關。iPhone 實機沒量。
  - 關閉打光時 `npm run perf:fidelity` 六張的數字和 main 逐位數相同（VOID 0.296、FOREST 0.659、ICE 0.302、MAGMA 0.614、DESERT 0.500、battle_frozen 0.177）。
- **工具**：`perf:layers`（分層亮度與彩度；`--assert-order` 在 Canvas 2D 路徑有 12 筆明度順序違反，沒有調到變綠）、`perf:vfx-strip`（技能特效連續格，決定性）、`perf:lit`（打光開關對照與 `--walk N` 連續幀）。`render-fidelity` 與凍結幀探針的網址固定帶 `lit=0`（基準只對應 Canvas 2D 路徑）；`windows.e2e.mjs` 加 `--force_high_performance_gpu`（不加時選到內顯，打光讓指標類檢查 14 項逾時；加了之後 352 項全過）。`perf-frames` 加 `PERF_QUERY`、`perf-mobile-emu` 加 `--query`。
- **保留與丟掉**：
  - kept -> 烘焙主光與色帶收進 `bake_common.py`（`ea1935e5`）-> 重構前後原始 PNG 逐像素 0 差異。
  - dropped -> 烘焙打光預設 `--lighting`（`bac6c919`，已 revert）-> 兩位評審 64 px 下都分不出來。
  - dropped -> Canvas 2D 內壓暗、降彩、背景、縮圈格、六角光池（`4454108b`～`315a17e0`，`e5f994f3` 還原）-> 和打光通道疊加會太暗；數值留在 `visual-experiment.md` §9～§12。
  - dropped -> 離線打光原型（`819386b8` 的探針）-> 引擎版取代。
  - kept -> F3 技能特效抽樣結果、F4 本機圖生 3D 調查 -> HANDOFF §2 O 的待辦還要用（`docs/plans/visual-experiment/`）。
- **驗證**（`exp/visual-lighting`，合併前）：lint、`npm test` 184 檔 1704 項、build（進入點 257.4／257.5 kB）、knip、`perf:guard`（保真六張、效能護欄）、`runtime-smoke`（預設與 `lit=0`）、`e2e:ui` 352 項全過、`perf:lit` 六張與 60 幀連續畫面 0 個頁面錯誤。主席看過：五群系與戰鬥幀的對照、60 幀走路條（光與影子連續）、本機預覽的展示模式與編輯模式。沒驗的：iPhone 實機、WebKit、context 遺失路徑、長時間遊玩、PLAY 模式的實際手感。
- **回退**：`git revert -m 1` 合併 commit 回到純 Canvas 2D；只想關掉效果的話把 `RENDER_QUALITY.LIT_DEFAULT_ON` 改成 false（程式留著、預設不載入）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| ADR 0029 取代 0001；`AGENTS.md` §1 第 4 點、`CLAUDE.md` 架構不變式、`METHODOLOGY.md` §2 改成「WebGL 只用在 `engine/renderers/lighting/`，不引入渲染函式庫」 | 排程工作階段照這條把 WebGL 程式碼限定在一個目錄、沒有引入函式庫（`git diff main --stat` 只有 `lighting/` 三個檔用到 GL） | helped |
| 全域 `art-benchmark` skill（開案先定標、交圖盲評） | 第一輪盲評就判 F1 不量產，省掉整組重烘；排程工作階段的第一位評審派工單洩漏了版本，靠「盲評要匿名」這條才發現並重評 | helped |
| 排程任務的派工單寫「驗收失敗兩次就停、不改驗收」 | C1 的 0 差異驗收第一種做法沒過，它照備案改做法而不是放寬門檻（`lighting-pass.md` §7 C1） | helped |
### DR. 2026-11-28 打光常開：拿掉自動關閉、所有裝置預設開、context 還原後繼續打光（ADR 0030；主席 Fable 5.2；使用者 11-28 實機回饋「沒兩下就被關掉了，不論如何都不可以被關掉」「預設開，然後我們要優化特效系統」）
- **結論**：DQ 上線當天使用者在桌機看到打光很快被關掉。重現後確認不是選到內顯：一般 Chrome 視窗用的是 RTX 4070，打光開著 45～192 FPS，幀率短暫低於 45 就觸發 `LIT_MAX_TIER` 的自動關閉，關掉後 56～229 FPS。照使用者的決定拿掉自動關閉，手機也預設開；之後的效能工作改成降打光自己的成本（開案書 `docs/plans/lighting-cost.md`，等使用者選先做哪一包）。
- **做法**：`LightingGate` 不再讀品質階層與裝置類別（`requested()` 只看網址與 `RENDER_QUALITY.LIT_DEFAULT_ON`）；刪 `RENDER_QUALITY.LIT_MAX_TIER` 與 `LightingPass.dispose`。跑不動時自適應品質照舊降解析度，打光通道的畫布跟著變小。
- **順帶修到的錯**：用 `WEBGL_lose_context` 觸發 context 遺失再還原，還原後 `lost` 一直是 true、打光回不來。原因是擴充在還原後失效，`EXT_color_buffer_float` 只在建構子啟用一次，render target 建不起來就被判成永久停用。改成 `createResources` 每次重建都重新啟用；同時接受 `EXT_color_buffer_half_float` 當備援（中間貼圖是 RGBA16F）。
- **量測**（探針都不進版控，在 `tools/ui-e2e/out/`）：
  - 線上版時間軸：`node tools/ui-e2e/out/lit-timeline-probe.mjs "https://avalon-ash.github.io/Group-Battler-FFT-Final/" 75`（一般 Chrome 視窗、不加 GPU 旗標、2544×1345；顯示卡字串 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)`）：第 48 秒 `__LIGHTING__` 變 `shed`。
  - 階層與 context：`node tools/ui-e2e/out/lit-timeline-probe.mjs local 3 --torture`：階層 0→1→2→3→2→0 全程 `active`，世界畫布 2544×1345 → 1908×1008 → 1272×672 再回來；context 遺失時 `lost` true、畫面是未打光的原路徑、戰鬥照跑；還原後 `lost` false、畫面恢復打光（截圖 `tools/ui-e2e/out/lit-always-on/lost-vs-restored.png`）。修正前還原後 `lost` 仍是 true。
  - 內顯：同一工具加 `--lowgpu --size=1280x720`，48 秒（`ANGLE (AMD, AMD Radeon(TM) Graphics …)`、1264×625、開發伺服器）：全程 `active`，第 8 秒起在階層 3，之後 30～41 FPS（第 0 秒 8 FPS、第 8 秒 13 FPS 是降階前）。
  - 觸控模擬：加 `--touch --gpu`（393×660、DPR 3、`pointer: coarse`）：沒寫 `lit` 就是 `active`。
  - 打光成本逐項關閉：見開案書 §2（場景不穩，只當初步證據）。
- **手機解析度的畫布記憶體**（`node tools/ui-e2e/mem-probe.mjs 60 "mute&quality=0"` 與 `… "mute&quality=0&lit=0"`，393×852、DPR 3、品質階層釘 0，各三次，中位／最高 MB）：打光開 818／925（4 局）、458／525、431／490；打光關 403／479、482／606、358／475（其餘都 3 局）。同設定三次之間就差到一倍（抽到的場景不同），打光開關的差在這個雜訊之內；打光通道自己的畫布是 7 張 10 MB（第一次那筆記成 21 張 21 MB，工具用呼叫堆疊歸類，把經過 `tag` 建立的別的快取也算進去）。GL 貼圖工具量不到，DQ 的估算（階層 0 約 44 MB）沒有變。
- **沒驗證的**：iPhone 實機（幀數、發熱、分頁回收、真實的 context 遺失）、WebKit 上兩個擴充的支援；`EXT_color_buffer_half_float` 那條路在桌機沒有被走到（桌機有 `EXT_color_buffer_float`）。
- **驗證**（`feat/lit-always-on`）：lint、`npm test`、build（進入點 257,372／257,500 位元組）、knip、`runtime-smoke`、`perf:guard`（保真六張過、效能護欄過）、`e2e:ui`、`e2e:play`、`perf:lit` 全部退出碼 0（紀錄 `tools/ui-e2e/out/gates-lit-always-on.log`，未進版控）。
- **回退**：revert 這個 commit 回到「桌機開、觸控關、降到解析度階層就關」；只想關掉效果的話把 `RENDER_QUALITY.LIT_DEFAULT_ON` 改成 false。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| ADR 0030（只改 0029 的預設與自動關閉一條，0029 維持採用） | 還沒有後續工作用到 | unverified |
### DS. 2026-11-28 打光成本 C0、C1：量測工具與直立物遮罩（開案書 `docs/plans/lighting-cost.md`；主席 Fable 5.2；使用者 11-28「處理效能部分到你滿意，視覺也是，我只有一個需求，現代化」）
- **結論**：使用者的假設是「最大成本是舊的仿光效特效」。量到的是：打光讓每幀 4.75 → 9.94 ms，八成以上花在用 Canvas 2D 重畫遮罩，著色器量不出來，特效類 op 全部加起來不打光 0.65、打光 2.23 ms。這個渲染器執行期沒有多邊形，面數不影響打光；貴的是貼圖次數與畫布之間互相讀取。仿光效零件改成光仍然值得做（少畫、省快取記憶體、光會照到場景），排在開案書 C2。
- **C0**：`npm run perf:lit-cost`（`tools/ui-e2e/lit-cost.mjs`）。凍結戰鬥的固定場景、每種做法開新頁面畫相同的幀、逐幀同步推進後強制顯示卡做完再計時；量的是真實時鐘（保真工具的假時鐘會把每幀量成 16.67 ms，第一次就踩到）。場景不同或頁面出錯時退出碼 1。
- **C1**（都在 `engine/renderers/lighting/LightingPass.ts`）：
  - kept -> 直立物的章先蓋在暫存畫布上各自的格子裡，整幀畫完才一次貼進幾何遮罩（`beginItem`／`endItem`／`flushItems`）-> 完整打光 9.94 → 8.81 ms；`perf:lit` 六張每張 92 萬像素只差 0～4 個像素。
  - kept -> 剪影的透明度改由呼叫端決定（`SpriteUnitRenderer`、`PolymorphPainter` 只畫形狀；遮擋剪影在 `SilhouetteMask` 設 `UNIT_SPRITE.silhouetteAlpha`；打光遮罩用 `LIGHTING.GEO.UNIT_COVERAGE` 0.68 畫一次，等於原本 25% 畫 4 次）-> 8.81 → 8.70 ms，在雜訊內；`perf:fidelity` 六張過，打光畫面只差單位邊緣的半透明像素（0.3～1.3%）。沒有載到圖集時的備援圓形剪影現在也是 25%（以前是不透明白）。
  - kept -> 蓋章 `source-in` 改 `source-atop`（格子已裁切到章的矩形，結果相同、不用另開一層）-> 量的時候機器有別的負載，分不出差別。
  - dropped -> 改用跟直立物一樣大的小暫存畫布（假設整張畫布被改寫前要先複製）-> 變慢，完整打光 9.94 → 11.37 ms；成本跟畫布被讀幾次成正比，不是跟畫布大小。
- **量測**（`npm run perf:lit-cost`，RTX 4070、2560×1440、開發伺服器；完整表在開案書 §2.1、§4.1）：完整打光 9.94 → 8.14 ms，不打光 4.75 → 4.63 ms，打光的額外成本 5.19 → 3.52 ms（少三成）。同做法重跑差約 ±0.1 ms；機器有別的負載時整組一起慢三成，所以每次連對照組一起量。
- **驗證**（`perf/lighting-cost`）：lint、`npm test` 1704 項、build（進入點 257,371／257,500 位元組）、knip、`runtime-smoke`、`perf:guard`（保真六張的數字和 main 相同：ICE 0.302、MAGMA 0.614、DESERT 0.500、battle_frozen 0.177；效能護欄過）、`perf:lit`（同版本連拍兩次 0 差異）都過。`e2e:ui` 兩次各 1 項紅、`e2e:play` 三次 2 次各 1 項紅，都是 PLAY 瞄準與拖放技能（Quick Cast 目標不同、拖放沒送出指令）；同一天在 main 上 `e2e:play` 三次也是 2 次各 1 項紅（同一類），判定是既有的偶發（HANDOFF §2 D），不是這一輪造成。
- **補驗**（commit 之後，main 與分支同一個工作階段各拍一次）：遮擋剪影那一幀有 4 個被擋住的單位，Canvas 2D 路徑 0 差異；`perf:lit -- --walk 60` 靜止六張差 0.27～1.3%、連續格差 2.4%，都在單位輪廓邊緣；強制每個直立物幀中途貼一次，和正常版差 0～18 個像素（手機直向約 16 個直立物就會走到這條路）。行為改變一處：剪影現在跟著出場淡入、墜落淡出變淡，以前固定 25%。
- **還沒到的**：目標是打光的額外成本低於 2 ms，現在 3.52 ms。點光約 0.09 ms 一盞（9 盞 0.84 ms），所以「光暈零件一對一換成點光」會比現在貴，C2 要先量不帶投影的光與特效餘光兩條路。
- **回退**：revert 這個 commit；`perf:lit-cost` 的 `item_*` 做法會跟著失效（它們修補 `beginItem`／`endItem`）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 開案書寫「每次連不打光的對照組一起量，不跨次比絕對值」 | 同一輪第二次量測全組慢三成，靠對照組才沒把負載干擾當成改動的效果 | helped |

### DT. 2026-11-28 打光成本第二批 P1～P6：量測修正、遮罩成本的去向、光的成本（開案書 `docs/plans/lighting-cost.md` §8；主席 Opus 5.5，分支 `perf/lighting-cost-2`；使用者 11-28「妳安排，到明天之前所有額度都妳調用，我要結果」）
- **結論**：目標（打光的額外成本 3.52 → 2 ms 以下）**沒有達到，正式路徑沒有改動**。修正量測工具之後，同一份程式（和 main 相同）的額外成本是 3.06～3.29 ms（6 次執行），3.52 有一部分是第一頁偏差。剩下的成本是遮罩上的 2D 重畫（瓶頸在 Chrome 的 GPU 行程）；這一批想到的精確等價做法都量過，沒有一個超過雜訊。最大的一項（貼地鋪設重畫進特效遮罩約 1 ms）比它的呼叫數該有的貴，成因沒查明，是下一步。3.52 → 約 3.1 是量測更正，不是改善。2 ms 以下要等鋪設查明、C5（精靈由顯示卡成批畫），或接受畫面差異。這台機器今天 `direct` 5.6～5.9 ms（§8 要求 4.6～4.9；使用者的 Chrome 同時佔顯示卡 3D 約 14%），所以只比同一次執行裡的差：完整打光 ÷ 不打光 1.54～1.59 倍（C1 之後 1.76 倍是第一頁偏差下的數字）。
- **P1（工具，`tools/ui-e2e/lit-cost.mjs`）**：
  - kept -> 正式量測前先跑一個不計時的頁面 -> 第一個頁面固定比後面慢 0.3～1 ms（同一次執行 `full` 7.66／8.01／12.87、`full_again` 7.31／7.01／11.86 ms）；C1 的各項差與「點光 0.09 ms 一盞」都帶著這個偏差。
  - kept -> `--repeat N`（做法輪流開頁面合併）、`noise` 改成同一段在不同頁面間的差、`full_again`／`direct_again` 對照組、表尾印 `full − direct`、`--shot` 每個做法存一張截圖（驗做法有沒有畫出它說的東西）。
  - kept -> 細項做法：上傳拆背景／遮罩／世界、地塊遮罩拆疊層／鋪設、鋪設拆平面／懸空平面，以及 P2～P4 的假設測試（每個都能重跑）。
- **細項**（`--repeat 2`，開案書 §4.2 完整表）：遮罩重畫 2.36 ms，其中貼地鋪設逐格重畫進特效遮罩 0.91（另兩次 0.98、1.02）、特效類 op 0.63、單位 0.33、障礙物 0.16；挖洞、基礎疊層、點光、背景上傳都在雜訊內。上傳的成本是點陣化遮罩累積的繪製（每張遮罩上傳兩次不變貴）。1280×720 額外成本 2.41 ms，2560×1440 3.06 ms：大部分跟像素數無關。Chrome 追蹤：瓶頸在 GPU 行程的主執行緒（Skia 送出 2D 繪製、WebGL 指令），頁面的 JS 每幀只多約 0.6 ms；遮罩裡的鋪設每幀約 90 次貼圖、58 次 save、7 次 clip（約 11 µs 一次，光暈貼圖約 5.6 µs）；平面、懸空平面兩條路各自拿掉都讓 Skia 送出時間 3.0 → 1.4～1.5 ms，不能相加，成因沒查明。
- **P2、P3**（遮罩與上傳；全部 dropped，正式路徑沒有改動，表在開案書 §4.2）：
  - dropped -> 上傳改 `texSubImage2D` -> 同一次執行和舊路徑比 +0.29 ms（雜訊 0.33）；第一次量到的 −0.84 是第一頁偏差。
  - dropped -> 遮罩延後到世界畫完再重畫、地塊遮罩先畫、鋪設不切換混合模式 -> +0.03、−0.21（雜訊 0.90）、−0.01 ms。
  - dropped（沒做，先量上限）-> 三張遮罩合成一張上傳、背景不經 GL、玩法標示改在著色器擋、鋪設改 WebGL 畫 -> 上傳兩次不變貴、背景上傳 +0.02、挖洞 −0.06、上傳鋪設圖層就要 0.68 ms。
- **P4**（光的成本，只量，開案書 §5.1）：多 16／32／64 盞光（帶投影 +0.06／+0.20／+0.16 ms，64 盞範圍 300 +0.13，不帶投影 +0.00／−0.19／+0.09）都在雜訊附近；同樣數量的光暈貼圖（世界＋特效遮罩各一次）+0.31／+0.81／+0.72 ms。桌機上點光比光暈貼圖便宜，「0.09 ms 一盞」是第一頁偏差。建議 C2 在打光開啟時把 `glow` 零件改成點光；「不帶投影」是為手機做的假設（桌機分不出），要先處理 64 盞上限與取捨規則。C3、C4 建議不做（待終審）。用 `--shot` 確認光真的有畫出來（64 盞換掉 18 萬～147 萬像素）。
- **P6**（Sonnet 子代理，只讀）：`docs/plans/gpu-sprites-survey.md`，47 列 painter 的 Canvas 2D 功能與檔案行號；op 數是實測、每 op 呼叫數是讀碼推算。主席審過後提交。
- **P5**（Sonnet 子代理，只查不修）：`tools/ui-e2e/windows.e2e.mjs` 加 `--lit=0`（網址多接 `&lit=0`）。`npm run e2e:play` 打光開／關交替各 5 次（每次 100 項）：開 5 次中 3 次紅、共 3 項；關 5 次中 2 次紅、共 5 項（一次連鎖紅 4 項）。紅的都是 iPhone 觸控 K4 的點擊、點身後地面、拖放技能鈕、瞄準時點敵人，兩組都有；這個樣本分不出偶發紅和打光有關（`tools/ui-e2e/out/p5-e2e.md`、`p5-lit-*.log`、`p5-nolit-*.log`）。前提由主席另外驗過（`tools/ui-e2e/out/p5-litcheck.mjs`，同樣的無頭 Edge 與啟動參數）：桌機與 iPhone 橫向檢視預設 `__LIGHTING__` = `active ANGLE (NVIDIA … RTX 4070 …)`，加 `lit=0` 是 `null`。
- **驗證**（分支相對 main 沒有任何 `engine/`、`constants/`、`data/`、`components/`、`hooks/`、`tests/` 的差異；`git diff --stat main -- engine constants data components hooks types.ts constants.ts tests` 為空）：lint、`npm test` 1704 項、build（進入點 257.4／257.5 kB）、knip、`runtime-smoke`（0 頁面錯誤、引擎在跑、畫面在變）、`perf:guard`（保真六張 VOID 0.296、FOREST 0.659、ICE 0.302、MAGMA 0.614、DESERT 0.500、battle_frozen 0.177，和 main 相同；效能護欄過）。`perf:lit -- --walk 60` 和 `lit-main-walk/` 比：靜止六張 0.27～1.28%、連續格 2.38%，和 DS 補驗記的 C1 差異同量；`lit-main-walk/` 是 C1 合併前拍的，所以這是 C1 的差，不是這一批的。同版本連拍兩次差 0～2 個像素。幀中途貼圖的路徑（`flushItems`）沒有改，沒有重驗。HEAD 上 `npm test` 1704 項過；`npm run e2e:ui` 一次 1 項紅（PLAY iPhone 直向 K4「點己方身後地面送出移動指令」，`behindSent: []`），和 P5 兩組都出現的偶發同一類，沒有為它改程式。
- **回退**：這一批只動了量測工具與文件；revert 各 commit 即可。`perf:lit-cost` 的新做法靠成員名稱修補 `LightingPass`、`GroundDrapeLayer`（`blitPlane`、`drawPlaneOnTile`、`drawOnTile`、`planes`、`entries`），改名會直接失敗。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 開案書 §8「同一份程式重跑兩次的差當雜訊，改動的效果要超過它才算」 | 主席照做才發現第一頁偏差（`full_again`），把 `texSubImage2D` 的 −0.84 ms 判成偏差而不是收進正式路徑 | helped |
| 開案書 §8「做不到 2 ms 也要交出量到的最好結果與原因」 | 主席沒有為了達標去做會動畫面的近似（鋪設不跟逐格高度），停在精確等價的做法都試完 | helped |

### DU. 2026-11-28 打光成本第三批 Q1～Q4：仿光效零件改成光（ADR 0031；開案書 `docs/plans/lighting-cost.md` §9；主席 Opus 5.5，分支 `perf/lighting-cost-2`；使用者 11-28「仿光效特效全面改光效通道」「現代化」，同日「新製程需求和舊 ADR 衝突時主代理直接決定」）
- **結論**：打光開啟時，柔邊、加法的 `glow` 零件改登記成點光（不帶投影）、只畫縮小核心；打光關閉時畫面與保真數字和 main 相同。桌機量測場景每幀只有 3～9 個柔邊 glow，光暈改成光的開關差在雜訊內，打光的額外成本 3.07～3.21 ms（第二批 3.06～3.29），沒有變大也沒有變小。外觀只調一次初值（範圍 2.5 → 6、強度 3 → 12），定調待原工作階段看對照板（`tools/ui-e2e/out/c2-boards/`，`INDEX.md` 列每一格）。
- **Q1**（Sonnet 子代理實作，主席審 diff）：首屏 5 個元件改成直接 import 單一 primitives 檔，進入點 gzip 257,365 → 253,581 位元組（`npm run build`），`e2e:ui` 全過（commit `210b501f`）。
- **Q2 機制**（commit `ebbd545c`）：
  - kept -> 「哪些零件是仿光效」只在 `PartSpec.partLight`；「貼圖還是光」只在 `drawPart`，依畫布角色（`PartLightSink.roleOf`）：世界畫布登記成光、特效與玩法標示遮罩照同一個 op 世界那一趟的盞數一一對應、其他畫布照舊 -> 單元測試 `tests/PartLight.test.ts` 7 項；`perf:lit-cost` 與 `perf:vfx-strip` 讀 `LightingPass.partStats`，遮罩對不上的 op 數在量測場景與 50 招奧義都是 0。
  - kept -> 登記口 `engine/renderers/lighting/PartLightSink.ts` 在進入點、不讀 `LIGHTING`（核心縮放由 sink 回傳）-> 進入點 253,581 → 253,999 位元組，預算 257,500。
  - kept -> 上限 `PART_LIGHT.MAX` 64 和單位的 `MAX_LIGHTS` 分開算 -> 單位的光不會被擠掉。
  - kept -> `PART_LIGHT.MAX` 0 等於改前 -> 暫設 0 跑 `npm run perf:lit -- --walk 60`，和改前分支 `lit-branch-walk/` 比：靜止 0～1 px、連續格 2 px；對照板的「改前」用這個設定。
- **Q3 對照板**（commit `96d9a9c6`）：`perf:vfx-strip` 加 `--lit`、`--lighting`、`--out`。7 招（F3 點名的 `sb_a1`、`rb_u1`、`wb_a1`；50 招奧義掃過後零件光最多的 `rr_u3` 每幀 30.5、`mb_u2` 18.2、`mr_u5` 9.1；投射物 `mb_a1`）× 4 版本（改前、只有光、光＋核心、草擬值光＋核心）。F3 那三招每幀最多只有 1 個柔邊 glow：它們的同心圓環與白閃是 ring、rays、硬光暈，不在這次範圍。只有 `rr_u3` 撞上限（29 幀）；命中後相鄰幀平均差 9.56 → 9.70～9.73，和沒撞上限的 `mb_u2`（5.32 → 5.18～5.50）同量級，看不出上限造成的閃爍。
- **Q4**：ADR 0031（狀態：採用；修訂 0029「特效一律走預烘焙零件」在打光開啟時的做法，0029 其他各條不變，不標取代），`docs/DECISIONS.md` 加索引，開案書 §4.3 增補。
- **驗證**：lint、`npm test` 1711 項、build（進入點 254.0／257.5 kB）、knip、`runtime-smoke` PASS；`perf:guard` 保真 VOID 0.296、FOREST 0.659、ICE 0.302、MAGMA 0.614、DESERT 0.500、battle_frozen 0.177（和 main 相同），效能護欄過；`perf:lit -- --walk 60` 和改前比 VOID 1.082%、battle_frozen 0.328%、連續格 2.522%，其餘四張 0（差異是光，看過 VOID 那一塊：單位旁地面多一塊藍光）；`e2e:ui` 一次 1 項紅（PLAY iPhone 直向 K4「點己方身後地面送出移動指令」，送出的格差一格），和 DT 的 P5 兩組都出現的偶發同一類，沒有為它改程式。
- **沒驗的**：手機（iPhone）的成本與外觀；光暈多的奧義單獨量時間；context 遺失或 render target 建不起來那一幀（已登記成光的零件那一幀只剩核心）。
- **既有耦合（回報，沒處理）**：hex 色碼解析有三份：`data/ui/tokens.ts` 的 `hexToRgbChannels`（這次用它）、`TerrainLoopAtlas.parseHex`、`PartBakers.withAlpha`。
- **回退**：revert `96d9a9c6`、`ebbd545c`；只想關掉不 revert 時把 `LIGHTING.PART_LIGHT.MAX` 設 0（等於改前）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單 §9「外觀由原工作階段看圖決定，線主席調一次初值就停」 | 主席看到草擬值幾乎沒有受光後只調一次（6／12），保留草擬值那一列在對照板上，沒有反覆調 | helped |

### DV. 2026-11-28 幾何遮罩改由 WebGL 畫（C5 第一片；ADR 0032；開案書 `docs/plans/gpu-geo-mask.md`；主席 Opus 5.5，分支 `feat/gpu-geo-mask`；使用者 11-28「現代化」「精靈由顯示卡畫」，同日「舊的管線真的沒用了可以拔掉，不需要併行」）
- **結論**：打光開啟時，幾何遮罩（單位剪影、障礙物）不再用 Canvas 2D 暫存畫布蓋漸層章、整張上傳，改由 GL 一趟 instanced quad 畫進遮罩貼圖；舊路徑與比對用的旗標已刪。同一幀新舊幾何遮罩內部 alpha、g 0 差，r／b 最多 2（FOREST、ICE、MAGMA）；最終畫面差超過 8 的像素在單位與障礙物邊緣。成本在雜訊內（新舊同一次執行 −0.25 ms，雜訊 0.66）：這一片是之後法線圖、特效遮罩、世界本體走同一條 instance 路的地基，不是省時間的那一步。
- **機制**（commit `fe44cf45`）：
  - kept -> `engine/renderers/SpriteCapture.ts`：painter 貼精靈的唯一出口（`SpriteUnitRenderer`、`PolymorphPainter` 的剪影分支、`RenderDispatcher` 的 OBSTACLE 本體與加法疊層）；擷取畫布（1×1、不點陣化）上只記來源圖、來源矩形、目的矩形、變換、不透明度、混合 -> 單位剪影的影格、mip、目的矩形、傾斜、翻滾、淡入淡出全部只在 painter 裡，打光目錄不重算；`tests/SpriteCapture.test.ts` 3 項。
  - kept -> `engine/renderers/lighting/GeoMaskGpu.ts`：每張擷取到的貼圖一個 instance（五個 vec4），同一張圖的連續 instance 一次 `drawArraysInstanced`，順序＝繪製順序、一律預乘 source-over；章的 r、g、b 在片段著色器解析計算（`shaders.ts` `GEO_VERT`／`GEO_FRAG`）-> 量測場景每幀 28 個 instance、26 次繪製。
  - kept -> 圖集第一次用到時上傳成 `gl.ALPHA` 貼圖 -> 量測場景 22 張 13,498,780 位元組；RGBA 是 53,995,120，比對結果相同。
  - kept -> `perf:lit`（`lit-shots.mjs`）加 `--query`、`--out`（兩種設定各拍一組逐像素比）。
  - 修正（commit `20536300`）-> 障礙物加法疊層原本用 `ONE, ONE` -> 比對在 ICE（7 個疊層）、MAGMA（16 個）量到障礙物內部 r／b 差到 113（章的顏色加到超過覆蓋率；FOREST 那一幀沒有疊層，第一輪沒抓到）；改成 source-over 後內部 ≤2。`SpriteCapture` 不再記混合模式。
- **比對**（探針 `tools/ui-e2e/out/geo-compare.mjs`、`geo-pixdiff.py`，不進版控；完整表在開案書 §6）：
  - 同一幀兩條路的幾何遮罩（`readPixels` 讀著色器實際取樣的貼圖，2560×1440）：FOREST 3 幀內部 alpha、g 0 差、r／b ≤2，alpha 差 >2 的 561～635 px（直立物約 11.7 萬 px），0～2 個單位帶旋轉；ICE 3 幀（33 個 instance，含 7 個疊層）221～310 px；MAGMA（42 個，含 16 個疊層）491 px（直立物 2.1 萬），內部同樣 0／0／≤2；差異在邊緣與疊層光暈那一圈（看過 FOREST、MAGMA 的差異圖）。
  - 旗標關和 main 的 `perf:lit`：打光 6 張 0 px、連續格 10 px（差 1）。旗標開和關：1.1～4.0% 像素有差，差 >8 的 69～635 px，在單位與障礙物邊緣（兩個單位重疊的邊也算）；差 1 的約 3.4 萬 px 散在直立物周圍，推論是泛光與特效餘光把邊緣差異抹開（沒有拆開驗）。
- **刪舊路徑**（commit `77f31973`）：`beginItem`／`endItem`／`flushItems`、`makeStamp`、暫存畫布與幾何遮罩畫布、它們的上傳、`GEO.STAMP_SIZE`、`?geogpu` 旗標、`lit-cost` 的 `item_no_stamp`／`item_no_cell`／`geo_gpu`。遮罩貼圖建不起來時整個通道停用（同 render target）。
- **驗證**（HEAD）：lint、`npm test` 1714 項、build（進入點 254.4／257.5 kB）、knip、`runtime-smoke` PASS；`perf:lit -- --walk 60` 刪舊路徑後和刪前的 GL 路徑 0～1 px，`lit=0` 和 main 0～2 px，疊層修正後和舊路徑差 >8 的 69～635 px 在邊緣；`perf:guard` 保真 VOID 0.207、FOREST 0.695、ICE 0.359、MAGMA 0.668、DESERT 0.529、battle_frozen 0.000，效能護欄過。**保真數字和以前記的 0.296／0.659／0.302／0.614／0.500／0.177 不同，但同一天 main 跑出完全相同的六個數字**（`fe44cf45` 也相同，battle_frozen 擷取圖 main 與分支 0 px 差）：是環境漂移（今天的瀏覽器 158.0.4370.45；以前沒記版本，瀏覽器更新是可能的原因，沒查證）；以後比 main 要同一天各跑一次。`lit-cost` 改過的做法（`no_upload`、`no_mask_upload`、`mask_upload_twice`）在 HEAD 各跑 10 幀沒有錯誤（`--frames 10 --windows 1`）。`e2e:ui` 跑三次：`77f31973` 上第一次 3 項紅（PLAY 桌機 K3「左鍵拖曳只送一個指令、不拖鏡頭」、iPhone 橫向 K4「技能鈕拖到敵人放開」、iPhone 橫向「瞄準時點敵人」），重跑全過；HEAD 上 3 項紅（PLAY 桌機 K3「Quick Cast 畫面裡沒有敵人」、iPhone 橫向 K4 拖放技能鈕、iPhone 橫向瞄準時點敵人）。後兩次的紅都在 PLAY 觸控／瞄準的已知偶發類；K3 左鍵拖曳那一項不在已知清單裡，只出現一次（三次裡），沒有為它改程式。
- **量測**（`node tools/ui-e2e/lit-cost.mjs --repeat 2`，RTX 4070、2560×1440）：新舊同一次 full 9.915、geo_gpu 9.665（−0.25，雜訊 0.656）、direct 6.544、full_again 9.965 ms；刪舊路徑後單獨一次 full − direct 3.30 ms（不和前一次比）。
- **沒驗的**：iPhone／WebKit（`gl.ALPHA` 從畫布上傳、instanced 繪製）；第一次用到圖集那一幀的上傳卡頓（量測都有暖身）；手機顯示卡記憶體多一份 alpha 圖集；變羊、暈眩的單位沒有特地放進比對的幀（擷取走的是同一個 painter，旋轉的單位有 0～2 個）；context 遺失與還原。
- **既有的（回報，沒改）**：幾何遮罩的單位腳底用 `UnitFrame.footX／floorY`（不含轉場位移、不經 `snap`），世界畫布上的單位畫在 `snap(op.ty)`，差次像素、轉場中差一個轉場位移；GL 路徑照舊沿用。障礙物加法疊層：舊路徑先以 lighter 加進自己那一格再 source-over，GL 一律 source-over（`20536300`），疊層光暈和本體都半透明的那一圈 alpha 不同（1 −（1 − a₁）（1 − a₂）對 min(1, a₁ + a₂)）。
- **回退**：依序 revert 文件 commit、`20536300`、`77f31973`（回到兩條路並存，`?geogpu=1`）、`fe44cf45`（回到 main）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「單位剪影的來源矩形要有單一出處的查詢介面，不要在打光目錄裡重算」 | 主席沒有在打光目錄算影格與變換，改成讓 painter 經 `SpriteCapture` 交出貼圖參數；旋轉、翻滾、淡出的單位不用另寫一份就對得上（比對內部 0 差） | helped |
| 派工單「新舊兩條路輸出的幾何遮罩要能比對」＋顧問「比著色器實際取樣的貼圖」 | 探針同一幀兩條路都畫、用 `readPixels` 讀兩張貼圖，不經 `getImageData` 的解預乘；邊緣與內部分開數 | helped |

### DW. 2026-11-28 打光畫面的保真基準、保真漂移的來源（輪班 QUEUE 第 2 包 lit-baseline；主席 Opus 5.5 子代理，分支 `feat/lit-baseline`；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：`render-fidelity.mjs` 多一組打光開啟（`lit=1`）的基準 `tools/ui-e2e/baseline/fidelity-lit/`（同樣的六張），`npm run perf:guard` 兩組都驗；Canvas 2D 那組一個位元組沒變。同一張顯示卡上同版本重拍是 0 差，門檻定在 mean 0.01、bad 0.01%。今天保真數字的漂移查到來源：無頭 Edge 沒固定時選到的顯示卡不同（推論，見下），現在兩組都固定用高效能 GPU。
- **機制**：
  - kept -> `--lit`（commit `bd4d1138`）：網址 `lit=1`、基準與輸出另一個資料夾、門檻 `LIT_LIMITS`；等 `__LIGHTING__` 回報 `active` 才拍，拿不到就失敗（不會靜靜退回 Canvas 2D）。錄製時把 `UNMASKED_RENDERER_WEBGL` 寫進 `gpu.json`，比對時顯示卡不同直接失敗（著色器輸出依顯示卡而不同）。兩組每次都印 `[fidelity] gpu:`，每張當前畫面存 `out/fidelity[-lit]/<scene>_curr.png`。
  - kept -> 基準（commit `15a63cf3`，`node tools/ui-e2e/render-fidelity.mjs --lit --record`）：RTX 4070；錄製時 battle_frozen 兩個 context 0 差。和 Canvas 2D 那組並排在 `tools/ui-e2e/out/lit-baseline/c2d_vs_lit_sheet.png`（看過：六張都是打光後的畫面）。
  - kept -> `perf:fidelity:lit`、`perf:fidelity:record:lit`，`perf:guard` 改成兩組都驗（commit `2a731725`）；`rebaseline-fidelity` §3 寫重錄打光那組的做法（`--record` 只補缺的圖，要重錄先刪）、別台機器在這一步失敗要照實回報。
  - kept -> Canvas 2D 那組也固定 `--force_high_performance_gpu`（commit `7cfc66c1`，可單獨拿掉）。
- **門檻怎麼定的**（全部 RTX 4070，同一個晚上）：

  | 情況 | 指令 | mean（六張） | bad |
  | :-- | :-- | :-- | :-- |
  | 同版本重拍 5 次 | `node tools/ui-e2e/render-fidelity.mjs --lit` ×5 | 全部 0.000 | 0.00% |
  | 同版本換 AMD 內顯 | `out/` 探針加 `--force_low_power_gpu --lit` | 0.075～0.132 | 0.00%（嚴格比對 ≤0.001%） |
  | `EMISSIVE_GAIN` 1.2→1.1 | `npm run perf:guard`（暫改後 `git checkout` 還原） | VOID 0.011、ICE 0.002、MAGMA 0.013、FOREST／DESERT 0、battle_frozen 0.241 | 0.00% |
  | `EMISSIVE_GAIN` 1.2→1.0 | `node tools/ui-e2e/render-fidelity.mjs --lit` | 0.021／0.000／0.004／0.023／0.000／0.414 | 0.00% |

  同一張卡上雜訊是 0，所以門檻不是雜訊的倍數，是輸出看得出來的最小一階：mean 0.01、bad 0.01%（1280×720 約 92 px 差超過 24）。`EMISSIVE_GAIN` 1.1 讓 VOID、MAGMA、battle_frozen 紅、`perf:guard` 退出碼 1（Canvas 2D 那組照舊過、效能護欄沒跑到）；放得過的是六張都低於 0.01 的改動（例：1.1 時的 ICE 0.002）。這 5 次是錄完後幾分鐘內連拍的，隔幾小時或隔天是不是仍然 0 還沒量（DX 重量一次）。
- **漂移的來源**：今天同一份 main 的 Canvas 2D 保真在 18:41 前是 0.296／0.659／0.302／0.614／0.500／0.177（`out/q3-guard.log`、`gate_perf_guard.log`），19:43 後是 0.207／0.695／0.359／0.668／0.529／0.000（`geo-fid-head1.log` 起）。同一份程式只改啟動旗標（`out/fidelity-drift-probe.mjs`）：強制 AMD 內顯 0.295／0.659／0.303／0.615／0.500／0.160，強制 RTX 4070 和不帶旗標（這次選到 RTX）都是 0.207／0.695／0.359／0.668／0.529／0.000。地形五張和下午那組差 ≤0.001，所以推論下午沒固定時落在內顯；battle_frozen 0.160 對 0.177 沒對上，這 0.017 的來源沒查。不是 HUD 字型邊緣：同一張卡上重拍是 0 差。全域環境事實寫的「無頭 Chrome／Edge 預設選 AMD 內顯」今晚沒有成立（不帶旗標選到 RTX），沒改全域檔，回報給指揮。
- **驗證**（HEAD `7cfc66c1`）：`npm run lint` 過；`npm test` 1714 項 1 項紅（`AgentRunner` 時序，Windows 專用的已知偶發），單獨重跑 `npx vitest run tests/AgentRunner.test.ts` 7 項過；`npm run build` 過（進入點 254.4／257.5 kB）；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS（battleTime 0.52→4.57 s）；`npm run perf:guard` Canvas 2D 0.207／0.695／0.359／0.668／0.529／0.000（和今天 main 20:06 的 `npm run perf:fidelity` 相同，兩邊都是 RTX 4070）、打光六張 0.000、效能護欄過；`git diff --quiet main -- tools/ui-e2e/baseline/fidelity` 退出碼 0。`npm run e2e:ui` 兩次各 2 項紅，全在 PLAY 觸控／瞄準的已知偶發類：第一次 iPhone 直向與橫向 K4「技能鈕拖到敵人放開」（直向打到另一個敵人 RED-0009、橫向沒送出指令），第二次 iPhone 橫向 K4「點己方身後地面」「單指滑動」（都沒送出指令，點都在 y=100）；這一包沒改 PLAY 與輸入程式，留給 DX。
- **沒驗的**：別台機器（`gpu.json` 不同會直接失敗，這是刻意的）；隔幾小時以上的雜訊；瀏覽器或顯示卡驅動更新後的數字。
- **回退**：`git revert 7cfc66c1`（只拿掉 Canvas 2D 固定顯示卡）；整包依序 revert 文件 commit、`7cfc66c1`、`2a731725`、`15a63cf3`、`bd4d1138`。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「門檻要定得住漂移，先連拍量同版本的差再定」 | 先量才發現同一張卡上是 0、漂移來自換顯示卡，改成固定顯示卡＋`gpu.json` 擋，而不是把門檻放大去吃漂移 | helped |
| 顧問「紅色驗收要用最後的門檻、經 `perf:guard` 再跑一次」 | 第一次 `EMISSIVE_GAIN` 實驗用的是門檻 0；改成 0.01 後重跑才確認紅的是哪三張、`perf:guard` 退出碼 1 | helped |

### DX. 2026-11-28 PLAY e2e 的偶發紅：取樣和產品不是同一把尺（輪班 QUEUE 第 3 包 e2e-play-flake；主席 Opus 5.5 子代理，分支 `fix/e2e-play-flake`，從 `feat/lit-baseline` 尾端開；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：偶發紅全是測試的取樣問題，沒找到產品的錯；只改 `tools/ui-e2e/windows.e2e.mjs`，斷言一條沒改。改前 `npm run e2e:play` 3 次 3 次紅，改後 10 次 0 紅、`npm run e2e:ui` 一次全過。
- **根因**（量到的標「實測」，推的標「推論」）：
  1. 實測：暫停後鏡頭還朝目標指數緩動（每 100 ms 走剩下的約三成）；舊的靜止判定「每 100 ms 動 < 0.5 px」放行時還剩約 1～1.5 螢幕 px（探針 `out/cam-drift-probe.mjs`，iPhone 橫向兩次：每 100 ms 3.6→0.5 px）。取在格界或地圖邊附近的點，點下去時換格：K4 輕點取樣時是 (-5,1)、點下去那一刻是 (-6,1)；另一次是 null（落到地圖外），兩次都在暫停中（`running: false`）。
  2. 實測：敵人的點用 `px`、`py − 邏輯格高度` 估腳點，和產品的身體框（`UnitPick` 讀 `UnitFrame`）對不上：浮空的單位 `physics.z` 約 43，框底比估的腳點高 40～45 世界 px；走在高低差上的腳下高度和邏輯格差到 12（探針 `out/pick-geom-probe.mjs`，兩局 20 個單位）。「點腳下往上 12 px」對浮空單位點在身體下方的地面。
  3. 實測：「瞄準時點敵人」在即時進行中做（其他 K3／K4 都在暫停中），敵人會走、導播會移鏡頭；它用的也是第 2 點的估法，而且只取第一個在畫面裡的敵人，可能被前面的人蓋住。
  4. 實測：它失敗時留下瞄準，K3 沒有像 K4 一樣開頭清掉：瞄準普攻時點空地不下令、再按技能鍵變成取消，K3 後面 6 項跟著紅（`out/e2e-flake/base_1.log` 桌機 7 項紅就是這樣）。
  5. 實測：改用第 2 點的命中確認後，手機上常常沒有「確認點得到」的敵人（五個敵人互相 19～32 px 擠在一起，舊的「離別人 56 px」篩選全部刷掉），或沒有己方身體蓋住的地面（主角在畫面邊緣）。
  - 沒查清的：改前一次 K4 拖放落點離敵人 3 格（`base_2.log`）。捏合後縮放 400 ms 內就停、位置不動（探針 B），導播在暫停中 4 秒不改鏡頭目標（`out/cam-pan-probe.mjs`），兩者都排除；浮空單位在捏合後的縮放 1.24 下差約 53 px，只解釋得了一部分。改後 13 次沒有再出現。
- **改了什麼**（commit `5a28f976`）：
  - 鏡頭靜止判定改成「畫面最遠的點（離中心 760 px）每 100 ms 動 < 0.05 px，含縮放」，最多等 5 秒；有沒有停（`settled`）寫進目標物件，失敗時看得到。
  - 敵人的點：從腳下往上試 12、24、36、48 世界 px，取第一個經 `renderer.unit.pickAgent` 確認的點（不加容差是它、加觸控容差也還是它、`elementFromPoint` 是畫布）；離別人最遠的先試。拿掉 56 px 篩選。
  - 畫面裡沒有可點的敵人或己方身後地面時，`CAMERA_SNAP` 到最孤立的敵人或主角再取一次（原本只有 K4 拖放有）。
  - 「瞄準時點敵人」改在暫停中做，恢復後照舊看指令紀錄；K3 開頭清掉留下的瞄準。
  - 失敗訊息多記局面（模擬在不在跑、主角血量、勝負、瞄準、鏡頭、焦點）與每個敵人的位置。
  - 試過又拿掉的：檢查期間關掉導播（`SET_DIRECTOR_ENABLED`）。探針證明暫停中導播不動鏡頭，不需要。
- **驗證**（HEAD `5a28f976`，之後只改了一行註解）：

  | `npm run e2e:play` | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
  | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- |
  | PASS／FAIL | 100／0 | 100／0 | 100／0 | 100／0 | 100／0 | 100／0 | 100／0 | 100／0 | 100／0 | 100／0 |

  （`out/e2e-flake/final_1..10.log`，21:00～21:24 連跑）。改前同一份測試：`base_1..3` 3 次 3 次紅（7、1、1 項）、`diag_1..3` 3 次 2 次紅；這一包開始前 `feat/lit-baseline` 上 `npm run e2e:ui` 2 次各 2 項紅（DW）。改後中間版本 `fix3`、`fix4` 共 6 次 5 次全過，1 次紅是第 5 點（沒有己方身後地面），補了 `CAMERA_SNAP` 到主角。
  `npm run e2e:ui` 352 項全過；`npm run lint`、`npm test`（1714 項）、`npm run build`（進入點 254.4／257.5 kB）、`npm run knip` 過；`node tools/ui-e2e/runtime-smoke.mjs` PASS；`npm run perf:guard` Canvas 2D 0.207／0.695／0.359／0.668／0.529／0.000、打光六張 0.000（錄完後約 1.4 小時，DW 說要重量的那一次）、效能護欄過。以上重工作都在 21:33 前跑完（B 線 21:45 後才開始烘焙）。`git diff --stat feat/lit-baseline...HEAD` 只有 `tools/ui-e2e/windows.e2e.mjs` 與文件。
- **沒驗的**：實機觸控（這一包只改無頭 e2e）；改前那次 3 格的拖放落點（見上）。
- **回退**：`git revert 5a28f976`（回到舊取樣，偶發紅回來）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「先重現、定位根因、再修；不改驗收內容去湊」 | 先加局面記錄重跑，才看出 K4 是在暫停中換格（鏡頭還在動）、K3 一串紅是前一項留下的瞄準，不是單位在走 | helped |
| 顧問「改完要證明命中點真的和產品一致，查浮空單位那 40 px 是不是產品的錯」 | 探針量到是 `physics.z` 約 43 的浮空單位，身體框照畫的位置，不是產品的錯 | helped |

### DY. 2026-11-29 換很多場後頁面會當：是探針自己的錯（輪班 QUEUE 第 10 包 soak-hang；B 線 Opus 5.5 子代理，分支 `fix/soak-hang`，工作樹 `_wt_soak_hang`；指揮合併時寫本節）

- **結論**：產品沒有當。舊探針 `input-latency3b.mjs` 的三個等待迴圈只會等模擬時間前進；一場打完 `VictorySystem` 呼叫 `engine.stop()`、PLAY 的結算畫面不自己換場，`page.evaluate` 就永遠回不來。「第 27 輪」是迴圈序號不是場數；重現時在第 1 場就卡住，頁面 90 秒內照畫 17,801 幀。三個迴圈加「引擎停了就跳出」後整輪跑完（115 s，exit 0）。
- **產品長跑**：`npm run perf:soak -- --mode=<showcase|play-ui|play-direct> --lit=<1|0>` 三種換場 × 打光開關各 56～61 場，沒有一次當、停住或變慢。工具自我驗證（`--inject-leak`，每場多留一張 2048² 畫布）30 場會紅。
- **renderer 行程記憶體**（`npm run perf:soak-raw`，不經 Playwright、展示 1×）：開頭幾分鐘長到 0.9～1.1 GB，之後約 +9 MB／分還在慢慢長，沒量到真正持平；打光關掉也長（8.5 分 20 場：lit=1 198→1,080 MB、lit=0 197→943 MB）；分頁進背景時瀏覽器放到約 505 MB。懷疑是 2D 畫布點陣工作集（存活畫布約 1,050→2,100 張、120→150 MPx，30 場後大致平；長的是 VFXPartStore、CoreFactory／UnitFactory、UnitIndicatorPainter）；GL 貼圖、ImageBitmap、JS heap 都平。手機會不會因此被回收分頁沒量。
- **Playwright 下 browser 行程每抓一次單位圖集多留一份**（每場約 +9.3 MB，關分頁才放）：不經 Playwright 三次都平，指向工具；所以 `perf:soak` 現在在 main 上會因 browserMB、rendererMB 紅，**不是閘門**，判紅條件沒為了綠改。
- **指揮抽查**：讀 diff（只改 `tools/ui-e2e/` 的 `soak.mjs`、`soak-raw.mjs`、`lib/lifecycle-probe.mjs`（`procMemory` 移來共用）、`perf-lifecycle-soak.mjs`、`package.json` 兩個 scripts，與 `docs/plans/soak-hang.md`）；合併結果上 lint、`npm test` 過。B 線在工作樹跑過 knip、build（254.4 kB）、`runtime-smoke`。
- **HEAVY 互斥的違規**（B 線自己記在 `.agent/shift/LOG-B.md`）：23:17～23:22、23:29～23:42、00:28～00:29 有和別的線重疊的可能；那幾段別條線量的幀時間只當參考。
- **沒驗**：iPhone／Safari、有頭瀏覽器、正式建置；`--reuse-atlas-blob` 沒跑；play-ui 每場多約 2.4 個 CDP 監聽的來源沒查。細節與提案在 `docs/plans/soak-hang.md` §7、§8。
- **回退**：revert 本節的合併 commit（只有工具與文件）。

### DZ. 2026-11-29 打光看得到的缺陷：屍體的光（輪班 QUEUE 第 4 包 lit-defects；主席 Opus 5.5 子代理，分支 `feat/lit-defects`；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：四項做了一項。4a 屍體與死亡時的光做了（`fee39db1`）；4b 狀態層不被壓暗試了兩種做法，盲評不過、不做；4c 精靈形狀的月光影子試了三版，盲評不過、擱置；4d 地塊側面沒做（評估不必動排序與座標，提案可以直接照做：`docs/plans/lighting-pass.md` §7 G，連同「被前方高地塊擋住的單位遮罩多一塊」一起修；這一輪的時間花在 4b、4c 的三輪盲評）。
- **4a 機制**（kept -> `fee39db1`）：以前 `LightingPass.tag` 對 CORPSE 直接返回，死亡那一幀單位離開幾何遮罩（保底受光、彩度跳成環境的）、點光瞬間消失；逐幀條帶看到單位在死亡白閃後先變黑再彈回。現在：`deathMotion.computeDeathFade`（純函式，只由 `deathTimer` 導出倒下進度 `fall` 與精靈淡出 `alpha`／`sink`）是唯一出處，`UnitDeathPainter` 改讀它（行為不變，Canvas 2D 保真 0 變化）；屍體經 `UnitRenderSystem.drawCorpseSilhouette`（同一個死亡 painter 的剪影，經 `SpriteCapture`）和活人同一類進幾何遮罩、在特效與標示遮罩挖洞；點光乘 `1 − fall`（倒下動畫 0.75 秒內熄掉）；屍體不當投影物。光跟精靈淡出的版本也拍了（死後約 4.3 秒才開始減弱）：屍體頂著和活人一樣亮的光池躺著，分不出誰還活著，不採用。RenderSpec §1 尾段、`LightingPass` 檔頭同步。
- **4a 驗證**：對照板 `tools/ui-e2e/out/lit-defects/4a/`（`death-strip.mjs`：凍結戰鬥第 40 幀殺掉離其他人最遠的單位，-6～+340 幀逐格裁切；`before`＝main、`after_fall`＝採用、`after_body`＝跟精靈淡出）。盲評兩位 Sonnet（`blind/4a_r1.png`、`4a_r2.png`，新版一上一下）都判新版較好（7 對 5），理由都是「舊版 0～6 幀單位突然變黑再彈回」。`npm run lint` 過；`npm test` 1714 項過；`npm run build` 過（進入點 254.5／257.5 kB）；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS；`npm run perf:guard` 過：Canvas 2D 0.207／0.695／0.359／0.668／0.529／0.000（和 22:41 在同一分支改前跑的 `npm run perf:fidelity` 相同）、打光六張 0.000（保真畫面在第 36、120 幀，第一個死亡在第 310 幀，所以不必重錄）、效能護欄過（工作樹 `C:\Git\_wt_lit_defects_gate`，23:40 前後；主資料夾收尾再跑一次見下）。
- **成本**（`node tools/ui-e2e/lit-cost.mjs --repeat 2 --only direct,full_again,direct_again`，RTX 4070、2560×1440，HEAVY 由 A 線獨占時量，時間見表）：主程式與 4a 在同一次 HEAVY 占用裡交替量兩輪（01:00 前後，工作樹 `C:\Git\_wt_lit_defects_gate` 依序切 `2899d5b1`、`fee39db1`），只比同一頁組裡的差：

  | 輪 | 版本 | full − direct | full_again − direct_again | 最大雜訊欄 |
  | :-- | :-- | --: | --: | --: |
  | 1 | main `2899d5b1` | 3.01 | 3.97 | 4.15 |
  | 1 | 4a `fee39db1` | 4.21 | 3.12 | 2.13 |
  | 2 | main | 3.18 | 4.35 | 3.29 |
  | 2 | 4a | 3.37 | 3.00 | 1.73 |

  四個數平均 main 3.63、4a 3.43 ms，差在雜訊內（同一版本兩個參考之間就差到 1 ms），量不出 0.2 ms 這一級；4a 只在有屍體時多畫一次剪影、多一盞光（量測場景 1 具屍體）。之前 22:47、00:40 兩次量到的（2.33 ms、5.05／6.51 ms）都有別條線的瀏覽器同時在跑（C 線 LOG 00:40 寫「獨占」的量測和我的 HEAVY 重疊），不採用。
- **4b 不做**：狀態層（`StatusOrchestrator.draw`：狀態零件、護盾）畫在世界畫布、被當成環境打光。試一：重畫進特效遮罩，半透明護盾把底下單位的光池換成自發光，盾裡的單位反而變暗，主席看 `4b/cmp_strip.png` 就否決。試二（`b1e8a934`，本機分支 `backup/lit-defects-4b`）：打光時改在 `present` 之後以同一個相機變換畫主畫布（不受光、不降彩），打光基準 battle_frozen 因此變 0.045（狀態層有出現在那一幀）。盲評（`blind/4b_close_*`、`4b_board_*`）：一位兩張都判新版較差（護盾變淡、回血光球與加速拖尾失去零件光與泛光），一位拉近判新版較好（盾裡的單位不再發白）、整盤分不出。照規則不留，打光基準沒重錄。
- **4c 擱置**（`54606caa`，本機分支 `backup/lit-defects-4c`）：地面像素的月光影子改讀一張 GL 畫的影子貼圖：同一批幾何遮罩 instance 當成轉向月亮的看板投到腳底平面（照螢幕平面的看板投，月光從側面來時只剩細線，`4c/dbg_shadow.png`）。三版：原寬（盲評一位判冰原較差：影子太淡、碎）；加四角柔邊（主席看圖太淡，沒送評）；寬 1.6、柔邊 0.75（盲評一位判沙漠較差、低信心：岩柱旁的方塊暗區；另三個判斷是較好或分不出）。對照板 `4c/close/`（`shadow-shot.mjs`）。兩位評審在新舊兩版都看到岩柱與冰晶腳下一塊方正、階梯邊的暗塊，不是這一項造成的，沒查。
- **量測的干擾**：22:59～23:49 HEAVY 互斥有幾段失效（指揮通知：B 線凍結分段時頁面照跑、一支殘留 node 占用），那段時間量的成本差不採用；保真與 runtime-smoke 是逐像素或功能判定，不受影響。A 線的 HEAVY 輪詢從 60 秒改成 15 秒（60 秒時連續四次被 B、C 搶先）。主席用 PID 結束過兩個自己留下的殘留行程（`batch2.sh` 39276、`heavy.sh` 22212）。
- **收尾驗證**（主資料夾，HEAD 是 4a 加文件）：01:03～01:20：`node tools/ui-e2e/runtime-smoke.mjs` PASS（battleTime 0.52→4.60 s）；`npm run perf:guard` 過（Canvas 2D 0.207／0.695／0.359／0.668／0.529／0.000、打光六張 0.000、效能護欄過）；`npm run e2e:ui` 352 項全過；`npm run e2e:play` 100 項全過。文件 commit 前 `npm run lint` 過；`npm test` 第一次 2 個檔紅（`StatusResume` 整檔載入失敗、`AgentRunner` 時序），單獨重跑 9 項全過，第二次全跑只剩 `AgentRunner`（Windows 專用的已知偶發），當時 B、C 線也在跑。
- **看到、沒處理的**：屍體淡出中段還有一次小跳變。幾何遮罩的覆蓋率是 `GEO.UNIT_COVERAGE` 0.68 × 精靈淡出的不透明度，著色器以 0.5 為界判斷是不是直立物，所以淡出到約 0.735（死後約 4.62 秒）時屍體在一幀內從「單位」翻成「地面」，保底受光與彩度一起掉（逐幀條帶 `tools/ui-e2e/out/lit-defects/4a/fadecheck_death_strip.png`，276→277 幀看得出藍披風變暗、變灰；那時屍體已淡掉約三成）。死亡那一刻的跳變（這一項要修的）已經沒有。要修得讓著色器的「單位」權重連續（會動到所有單位的邊緣、要重錄打光基準），或讓覆蓋率不跟淡出走（跳變搬到最後一幀、而且淡出時地面會照單位打光），兩個都沒做。另外 `UnitDeathPainter.draw` 把 `globalAlpha` 設成淡出值（不是乘上去），所以屍體在特效與標示遮罩挖洞的強度是 1.0 × 淡出，活人是 0.68，兩者不一致。打光保真基準沒有蓋到屍體（畫面在第 36、120 幀），4a 的外觀沒有基準保護。
- **沒驗的**：iPhone；屍體在 PLAY 主角死亡觀戰時的樣子；4d 提案沒有原型。`lit-cost.mjs` 的對照組是包住 `drawSilhouette` 來關掉單位遮罩重畫，屍體現在走 `drawCorpseSilhouette`，那些對照組關不到它（量測場景 1 具屍體）。
- **回退**：`git revert fee39db1`。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「淡出進度取自既有死亡動畫的擁有者，不另記時間」 | 把 `UnitDeathPainter` 裡的區域計算抽成 `computeDeathFade`，painter 與打光都讀它；兩種光曲線都只由 `deathTimer` 導出，可以拍兩版比 | helped |
| 派工單「有一位認為變差就不留」 | 4b、4c 各自有一位判某張較差（其他判斷偏好新版），照規則不留，程式留在本機分支 | helped |
| 顧問「4b 要在正好是 4b 的樹上錄、4c 先停放」 | 4c 先 stash，4b 在工作樹切到它的 commit 拍、跑打光保真，兩項差異沒混在一起 | helped |

### EA. 2026-11-29 打光的方塊暗影、屍體淡出跳變、4c 重評（輪班 QUEUE 第 12 包 lit-shadow；A 線 Opus 5.5 子代理，分支 `feat/lit-shadow`，從 main `d2e89615` 開、中途合進 `498329f0`；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：三項做了一項。12a 方塊暗影查到來源並修好（`c3d8c7f8`，盲評兩位都沒判較差）；12b 屍體淡出跳變修好了，但三版做法都會動到所有直立物的邊緣，第三版盲評一位多張低信心判較差，照規則不留（本機分支 `backup/lit-shadow-12b` `1a24fd05`）；12c 4c 接在 12a 上重評，一位多張低信心判較差，照規則擱置（本機分支 `backup/lit-shadow-12c` `c100717b`）。
- **12a 來源**（探針 `tools/ui-e2e/out/lit-shadow/close-shot.mjs`，凍結戰鬥、拉近 2.4 倍，可在頁面裡暫改 `LIGHTING` 欄位分離成因，`--geo` 讀出 GL 幾何遮罩）：把月光影子、全部投影、接觸暗部、邊光、單位點光各自關掉，暗塊都還在；打光關閉（`lit=0`）時那裡是前方高地塊的側面；幾何遮罩把那塊標成直立物（`close/zoom_DESERT.png`、`close/zoom_ICE.png`：lit／off／geo 三欄）。原因：障礙物（與單位）的精靈下半部被前方高地塊蓋住，`LightingPass.tag` 不重畫地塊，幾何遮罩不知道它被擋，那些地塊像素被當成直立物打光（法線朝鏡頭，吃不到月光），邊緣是半解析度遮罩放大後的階梯。這正是 HANDOFF §2 O 第 3 點「被前方高地塊擋住的單位遮罩會多一塊」，障礙物也一樣。
- **12a 做法**：地塊 op 在 `GeoMaskGpu` 裡當遮擋物：地塊柱的外形與頂面中心和遮擋剪影同一套（`SilhouetteMask.columnShape`、新的 `columnTopOf`，RenderSpec §13），先只寫深度（深度＝本幀 op 順序，24 位元深度，掛在幾何遮罩的 render target 上），直立物貼圖再做深度測試（不寫深度，直立物之間照舊 source-over）。掉落中的地塊（`op.z < 0`，淡出中）不當遮擋物。不改排序鍵與座標，RenderSpec §1 尾段、`GeoMaskGpu`／`LightingPass` 檔頭同步。特效、玩法標示遮罩的挖洞仍不受地塊擋；岩柱旁沿地面找投影物的月光影子仍有階梯邊（16 步取樣，評審在 12a 新版也看到）。
- **12a 驗證**：近拍 `close/cmp12a_DESERT.png`、`cmp12a_ICE.png`；`perf:lit` 對照板 `tools/ui-e2e/out/lit-shadow/before/`（改前）與 `a12/`（`node tools/ui-e2e/lit-shots.mjs --walk 60 --out lit-shadow/a12`），打光那欄只差障礙物腳下被地塊擋住的區域（各場景 657～1889 個像素，`a12` 對 `before` 逐像素比）。盲評兩位 Sonnet、九張板（`blind/12a_*`，左右對調，答案在 scratchpad）：一位 8 張判新版較好、1 張分不出；一位 7 張較好、2 張分不出（其中沙漠近拍「分不出、微偏舊版、低信心」）。沒有人判較差。
- **12a 閘門**（主資料夾，HEAD `c3d8c7f8`）：`npm run lint` 過；`npm test` 186 檔 1714 項過（第一次 `AgentOwnership` 把新欄位名 `order` 當成 Agent 欄位，改名 `opOrder`）；`npm run build` 過（進入點 254.6／257.5 kB）；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS；`node tools/ui-e2e/perf-ab.mjs --assert` 過（ratio 1.00，04:14～04:17；這段 HEAVY 的那一行在我占用中被刪掉，不知道是誰，量測期間 B 線的 LOG 寫它 04:14:18 已放掉）。
- **保真（今晚文字漂移，不重錄、不碰基準）**：容差照指揮的定義，用分支起點（`d2e89615`，引擎與 `498329f0` 相同）連拍兩次（`tools/ui-e2e/out/lit-shadow/fid2.sh start1`、`start2`，02:51、02:57），兩次之間的差就是容差：Canvas 2D 只有 ICE 23 px（最大差 2 級）、battle_frozen 26 px（2 級），其餘 0；打光那組 ICE 14 px（1 級），其餘 0。另外今晚參考點（指揮的 `night-ref-2899`）對 start2 是 ICE 30 px，所以 ICE 容差取三對裡最大的 30 px。判定腳本 `tools/ui-e2e/out/lit-shadow/pixeq.py`（逐像素，退出碼判）：
  - Canvas 2D 六張（`fid/a12/c2d`）對 start1、start2、night-ref 三個參考都在容差內（`python pixeq.py <ref> fid/a12/c2d --tol ICE:30:2,battle_frozen:26:2` 退出碼 0；最多是 ICE 21 px／2 級）。
  - 打光六張對 start2：VOID 1123、FOREST 740、ICE 827、MAGMA 916、DESERT 2016、battle_frozen 156 個像素不同，差異圖 `fid/a12/litdiff/*_refdiff.png`、合併裁切 `fid/a12/litdiff_crops.png`：五個群系都只在障礙物腳下被前方地塊擋住的區域（預期元素）；battle_frozen 是畫面下方一個單位臉部的一條細帶（156 px、最大差 7 級），推測是被擋掉的那一小塊遮罩在半解析度邊緣的取樣，沒逐像素查證。`perf:fidelity:lit` 因此五張超門檻（battle_frozen 0.018 是今晚起點本來就有的文字漂移）——打光基準待白天照 `rebaseline-fidelity` §3 重錄，這一輪沒碰 `tools/ui-e2e/baseline/`。
- **12a 成本**（`node tools/ui-e2e/lit-cost.mjs --repeat 2 --only direct,full_again,direct_again`，RTX 4070、2560×1440，工作樹 `C:\Git\_wt_lit_shadow_gate` 在同一次 HEAVY 占用裡依序切 `498329f0`、`c3d8c7f8` 兩輪，腳本 `tools/ui-e2e/out/lit-shadow/batch-cost.sh`，輸出 `cost.log`）：
  | 輪 | 版本 | full − direct | full_again − direct_again | 最大雜訊欄 |
  | :-- | :-- | --: | --: | --: |
  | 1 | main `498329f0` | 3.00 | 2.96 | 0.53 |
  | 1 | 12a `c3d8c7f8` | 2.95 | 3.35 | 1.64 |
  | 2 | main | 2.97 | 2.91 | 0.89 |
  | 2 | 12a | 3.00 | 3.05 | 1.04 |

  四個數平均 main 2.96、12a 3.09 ms，差 +0.13 ms，在雜訊內（同一版本兩個參考之間就差到 0.4 ms，雜訊欄到 1.6 ms），沒超過 0.2 ms 的上限，但也量不出這一級。顯示卡字串四次都是 RTX 4070。這段占用的 HEAVY 那一行也在中途被刪掉（放掉時已不存在），B 線同時段的 LOG 沒寫在跑東西。
- **12b 不留**：以前著色器用 `step(0.5, 覆蓋率)` 判斷是不是直立物；屍體覆蓋率是 `GEO.UNIT_COVERAGE` 0.68 × 淡出值，淡出到 0.735 那一幀整具屍體從單位翻成地面。量法：`tools/ui-e2e/out/lit-shadow/death-strip.mjs`（第 250～300 幀逐格），`lumjump.py` 算屍體方框的平均亮度、相鄰幀最大差，門檻 2.5 級（`lit=0` 同一段自然起伏最大 1.36 的約兩倍）。改前 8.33 級（276→277 幀），紅。三版：
  1. 權重＝覆蓋率 ÷ 0.68（夾到 1）：跳變消失；盲評一位判新版死亡板較好，另一位沙漠近拍判新版較差（岩柱邊多一圈橘色亮邊，中低信心）。
  2. smoothstep 窄帶 [0.6, 0.85]：淡出最陡那一幀仍跳 2.60 級，過不了自己的門檻，沒送評。
  3. 線性帶 [0.55, 0.9]（`UPRIGHT_RAMP`，帶中間約等於舊門檻）：最大跳 2.22 級（落在 285 幀，三個版本與 `lit=0` 都有的自然起伏），`lit=0` 死亡連拍和改前逐像素相同（`UnitDeathPainter` 的 `globalAlpha` 改成乘上去，主畫布不變）。盲評兩位新評審、十二張板（`blind/12bs_*`）：死亡板兩位都判新版較好；靜態畫面只差 1 px 的輪廓明暗，一位偏好新版的暗輪廓，另一位偏好舊版較亮的輪廓，七張低信心、一張中信心（森林近拍）判新版較差。照規則不留。
  結論：只用覆蓋率一個數，邊緣的反鋸齒和屍體的淡出分不開，任何連續權重都會動到所有直立物的邊緣。要再做，得把淡出另外帶進幾何遮罩（例如另一個通道），讓沒有屍體的畫面和現在逐像素相同，只拿死亡板去盲評；那是遮罩格式的改動，沒做。
- **12c 擱置**：`54606caa` 接到 12a 上（`GeoMaskGpu` 衝突合併：`iStamp.w` 給影子不透明度、`iOrder.x` 給 op 順序；幾何遮罩的 render target 掛深度，月光影子那一趟不做深度測試，因為影子落在之後才畫的地塊上）。對照板 `c12/`、近拍 `close/*_c12_base.png`，和 12a 比。盲評兩位新評審、十一張板（`blind/12c_*`）：一位冰原兩張、VOID 近拍判新版較好，其他分不出；另一位沙漠近拍、森林全景判新版較好，冰原兩張、沙漠全景、凍結戰鬥判新版較差（都是低信心，理由是舊版沿地面找投影物的長影「方向感、立體感較強」），連拍兩位都看不出閃爍。照規則擱置。
- **HEAVY**：每一行帶 PID（`tools/ui-e2e/out/lit-shadow/heavy.sh`，60 秒輪詢）；單次占用都在 10 分鐘內，批與批之間隔 2 分鐘。第一次探針外層用 `timeout 600` 包住等待迴圈，排隊時被殺，什麼都沒跑；之後只把 `timeout 540` 包在實際指令上。
- **e2e**：`npm run e2e:play`（04:26，HEAD `c3d8c7f8`）ALL PASSED，100 項全過。
- **沒驗的**：iPhone；`e2e:ui`（12a 不動單位邊緣，只跑 `e2e:play`）；單位走到高台後面時遮擋物邊緣的接縫（`--walk 60` 那段沒有經過高台）；地塊柱的外形是凸包，不是地塊精靈的實際像素，地塊頂面邊緣的細節差一兩個像素。
- **回退**：`git revert c3d8c7f8`（遮擋物只加在 `GeoMaskGpu` 與 `LightingPass.tag` 的地塊分支，`SilhouetteMask.columnTopOf` 是抽出來的同一個計算，回退不影響遮擋剪影）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「先查明來源再修」 | 先用暫改 `LIGHTING` 的變體逐項關掉，五種光與影都排除後才讀幾何遮罩，找到真正的成因（不是影子） | helped |
| 指揮「保真容差用起點連拍兩次的差」 | ICE、battle_frozen 有 23～30 px 的同版本差，逐像素相同的要求會讓不打光的畫面也判紅；照容差判，三個參考都過 | helped |
| 派工單「有一位判較差就不留」 | 12b 第三版、12c 各有一位多張低信心判較差，另一位偏好新版；照規則不留，程式在本機分支 | neutral |

### EB. 2026-11-29 打光下的技能特效（輪班 QUEUE 第 16 包 vfx-fix；A 線 Opus 5.5 子代理，分支 `feat/vfx-fix`，從 main `35e74b3e` 開、合進 `90fdec3f`；規格 `docs/plans/vfx-relook.md`；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：留了四項：S5 特效亮部保色相（`9774c952`，ADR 0033）、S3 奧義命中包藍方改皇家藍（`51ac6eb3`）、S4 冰封格降亮度（`60ace32b`）、`sb_a1` 矮光柱（`0a1c1853`），另有 knip 收尾 `20551ae6`。不留四項（程式在本機分支）：S1、S2、`rb_u1`、`wb_a1`。S6 查到成因不是特效，只寫提案。S7 與其餘逐招沒做。盲評一律兩位 Sonnet `reviewer`、左右對調、答案鍵在 scratchpad，有一位判較差就不留。
- **工具**（不進版控，`tools/ui-e2e/out/vfx-fix/`）：`fxm.py`（規格的 bright／white／chroma／cover，加上 `chFix`＝打光關那一格「亮而且和第 0 格不同」的像素上的平均彩度，人口固定、去掉靜態的亮格線）、`patch.py`（評審點名的區域依改前亮度分段的亮度與彩度）、`cmp.py`（同一招多個版本的連續格並排）、`sceneblind.py`（`perf:lit` 整畫面盲評板）、`heavy.sh`／`run.sh`（HEAVY 帶 PID）、`fid2.sh`＋`pixeq.py`（保真逐像素）。長條都是 `node tools/ui-e2e/vfx-strip.mjs <招> --biome VOID --lit --out vfx-fix/<名>`，12 招＝`tb_u1 tb_a1 wb_u1 wb_a1 rb_u1 rb_a1 mb_u1 mb_a1 sb_u1 sb_a1 rr_u3 mb_u2`。
- **S5 降彩在哪一步**（VOID 6～12 招，同一晚的 `base_lit0_VOID`／`base_lit1_VOID` 對照）：
  - 規格的候選二（著色時 `envChroma` 對半覆蓋特效的降彩）：暫時把降彩的權重改成 `min(1, 遮罩×4)`，12 招的彩度比 0.00～0.04 的變化（`t_chroma4`）。`--lighting '{"BASE":{"envChroma":1}}'` 不能用：`LightingPass.lookFor` 依群系快取，執行中覆寫不到（`diag_env1` 和改前逐像素相同）。
  - 零件光（`PART_LIGHT.MAX 0`）、覆蓋率（`GLOW_COVERAGE 4`）：`chFix` 變化 ≤ 2。
  - 候選一（合成的逐通道 filmic）：只把特效像素換成保色相的曲線，`chFix` 就回來大半（`sb_a1` 13.9 → 25.3、`rb_a1` 22.4 → 38.3、`mb_u2` 21.0 → 43.9、`tb_u1` 23.8 → 38.3；打光關 30.4／40.8／41.9／39.8）。原因：特效的線性值＝畫出來的顏色 × `EMISSIVE_GAIN` 1.2 × 曝光 1.25，逐通道過 filmic 後低通道被抬、高通道被壓，例如 sRGB (0.6, 0.9, 1.0) 的冰青出來是 (0.80, 0.92, 0.94)，彩度 102 → 37。
- **S5 做法**：著色器把特效權重（和受光混合用的同一個 `glow`）寫進 HDR 貼圖 alpha；`COMPOSITE_FRAG` 對權重 > 0 的像素另算特效的曲線：乘 `FX_TONE.EXPOSURE ÷（EMISSIVE_GAIN × 曝光）`，映射後最大通道低於 `HUE_FROM` 0.45 時和環境同一條（含分色），到 `HUE_TO` 0.85 逐步換成「最大通道走 filmic、三通道同比例」的保色相版本；`EXPOSURE` 1.5＝改版前同亮度。權重 0 的像素走 `if` 外面，和改前位元相同。ADR 0033（部分修訂 0029「色調映射」那一條），DECISIONS 索引。
- **S5 第一版不留**（`EXPOSURE 1`、肩部 0.8 起、整段保色相，`v_e10`）：數字最好（12 招亮區都 ≤ 打光關的 1.03 倍），但盲評一位判 `sb_u1`（白核變大）、`mb_u1`（紫色地塊少了暗部彩度）比改前差。`patch.py mb_u1 31`：改前亮度 < 120 的像素彩度 改前 133、第一版 95、打光關 108——filmic 的暗部本來會加強彩度，整段保色相把它拿掉了。改成「中間調照舊、只換亮部」後同一區 129.7（`h_e15`），亮部 25 → 60。
- **S5 數字**（`python fxm.py base_lit0_VOID base_lit1_VOID h_e15`，VOID 打光，括號是打光關）：

  | 招 | 亮區 改前 → 新 | 命中彩度 改前 → 新 | `chFix` 改前 → 新 |
  | :-- | --: | --: | --: |
  | `tb_u1` | 13138 → 10423（9787） | 39.2 → 40.7（39.8） | 23.8 → 37.6（39.8） |
  | `tb_a1` | 2723 → 2221（1527） | 21.4 → 20.5（39.9） | 22.4 → 25.3（39.8） |
  | `wb_u1` | 12933 → 8903（7299） | 29.7 → 33.4（41.7） | 29.7 → 34.6（41.7） |
  | `wb_a1` | 10054 → 7804（7902） | 15.8 → 13.9（23.5） | 14.0 → 11.4（18.6） |
  | `rb_u1` | 7260 → 4553（5581） | 28.9 → 31.5（50.9） | 27.4 → 34.1（50.9） |
  | `rb_a1` | 14514 → 12051（12871） | 25.0 → 31.1（41.1） | 22.4 → 37.5（40.8） |
  | `mb_u1` | 12083 → 6233（6507） | 21.4 → 21.2（21.5） | 20.4 → 35.0（21.0） |
  | `mb_a1` | 8435 → 5183（6465） | 26.8 → 30.7（58.3） | 23.5 → 29.9（56.8） |
  | `sb_u1` | 7261 → 6536（4669） | 25.4 → 26.4（37.7） | 21.8 → 30.3（36.6） |
  | `sb_a1` | 8983 → 7983（7518） | 15.6 → 25.7（32.6） | 13.9 → 25.5（30.4） |
  | `rr_u3` | 6654 → 3630（3568） | 71.3 → 60.0（82.7） | 49.4 → 74.5（83.8） |
  | `mb_u2` | 42473 → 31930（33050） | 27.1 → 35.5（42.0） | 21.0 → 43.3（41.9） |

  規格門檻（亮區 ≤ 打光關 1.2 倍、命中彩度 ≥ 打光關 80%）12 招過 3 招（改前 0 招）；亮區超的是 `tb_a1`（S6，單位頭）、`wb_u1` 1.22、`sb_u1` 1.40。規格的命中彩度只算亮度 ≥ 200 的像素，亮區縮小時人口跟著變（第一版亮區最小、彩度數字最好，卻被評審判差），所以判定以盲評為準，數字門檻沒全過，寫在這裡不改門檻。森林、冰原（`fi_old_*` 對 `fi_new_*`，6 招，舊版用 `--lighting '{"FX_TONE":{"HUE_FROM":2,"HUE_TO":3}}'` 在同一次重現改前位元相同的畫面）：亮區 12 筆都下降，彩度 10 筆上升，`rr_u3` 兩筆下降（83 → 70、62 → 50，評審判 `rr_u3` 差不多）。看圖沒有暗邊（`c_fi.png`）。
- **S5 盲評**（Sonnet `reviewer`，兩個資料夾 `blind2_r1`／`blind2_r2` 左右對調，評分表在看圖前定稿；每次呼叫最多 9 組、看完一組就寫，避免圖被換出——第一輪全組一次給，兩位各掉 5～6 組沒評，補評後才完整；答案鍵 scratchpad `key2_r*_*.json`）：
  - O 組（改前打光 對 新打光，12 招）：判新較好 11 次（`mb_u2`、`sb_a1`、`rb_a1`×2、`wb_u1`、`rb_u1`×2、`wb_a1`×2、`mb_u1`，其餘差不多），判新較差 0 次。理由多半是「冰青還在、改前是奶白平塗」。
  - 同一輪 L 組（改前打光 對 打光關）偏好打光關 9 次、8 招；N 組（新打光 對 打光關）偏好打光關 4 次、3 招（`tb_a1` 兩位都是，評審點的是施法者頭部發白＝S6；`tb_u1`、`mb_u2` 各一位）。
  - 整盤 `perf:lit` 六場（第一輪 P 組，`board_P01`～`P06`）：兩位六張都判差不多、沒有退步。**注意**：P 組評的是第一版（`lit_after`），不是留下的版本；留下的版本權重 0 的像素一樣不經新分支，`lit_before` 對 `lit_after2`（`node tools/ui-e2e/lit-shots.mjs --out vfx-fix/lit_after2`）六場 `_off` 0 px，`_lit` 只差 VOID 2466、FOREST 665、ICE 1661、MAGMA 3373、DESERT 1346、battle_frozen 10508 px（最大 71 級），都在特效與熔岩發光地塊上，沒有再送評。
- **S5 閘門**（HEAD `9774c952` 同內容）：`npm run lint` 過；`npm test` 186 檔 1714 項過（`constants-snapshot.json` 加 `FX_TONE`）；`npm run build` 進入點 254.6／257.5 kB；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS；`node tools/ui-e2e/perf-ab.mjs --assert` 過。
- **S5 保真**：`npm run perf:fidelity` 過（0.207／0.695／0.359／0.668／0.529／0.002，和起點相同）；逐像素對起點（`fid/start1` 對 `fid/s5b`）只有 ICE 9 px／2 級（起點連拍兩次之間是 MAGMA 1 px，S5 不碰 Canvas 2D，判為雜訊）。打光六張（差異圖 `fid/s5b/litdiff/`）：VOID 2801、ICE 842、MAGMA 2825、battle_frozen 42307 px，都在特效、熔岩發光地塊（貼地鋪設進特效遮罩）上；FOREST、DESERT 0。打光基準（含 12a 的差異）待白天重錄。
- **S5 成本**（`node tools/ui-e2e/lit-cost.mjs --repeat 2 --only direct,full_again,direct_again`，RTX 4070、2560×1440，工作樹 `C:\Git\_wt_vfx_fix_gate` 依序切 `90fdec3f`、`9774c952`，兩次 HEAVY 占用各一輪，腳本 `batch-cost.sh`、輸出 `cost_s5_1.log`／`cost_s5_2.log`）：full − direct／full_again − direct_again：main 2.85／3.08、2.91／2.97，S5 2.93／3.04、2.97／2.95；平均 main 2.95、S5 2.97 ms，差 +0.02 ms，雜訊欄最大 0.80，在雜訊內、未超過 0.2 ms。
- **S6 查因（只寫提案）**：`tb_a1` 施法者的頭在第 0 格（還沒有任何特效）就已經是一團白（`c_tb_a1_b.png`），所以不是護盾或特效遮罩。逐層關（`s6_*`，`--lighting` 每幀讀得到的欄位），量第 0 格施法者頭部 16×15 px 的平均亮度：打光關 187、現況 236、`UNIT_LIGHT.INTENSITY 0` 178、`UNIT_FILL 0` 230、`BLOOM.STRENGTH 0` 230（規格的 `cover` 是和第 0 格比，頭在第 0 格就白了，不適合當這項的驗收）。成因：單位自己的腳前光（高 95、往前 40）離頭部最近，頭部受光約是腳的 1.6 倍，銀髮這類淺色精靈 × 光 × 曝光過了 filmic 的肩部就成了暖白。這是 HANDOFF §2 O 第 2 點「單位的受光」，影響所有單位，規格 S6 的改法（特效下的單位改走受光）對它無效。提案：單位像素的受光設上限（或自己的光不照自己的上半身），用 `perf:lit` 整盤對照板與「光池外認不認得出單位」一起盲評，獨立一包做。
- **S1 不留**（`backup/vfx-fix-S1` `63300a8d`）：`buildActiveOrMobilitySeq` 給主動技序列 `hitAt = min(詠唱, ACTIVE_SEQUENCE.OMEN_LEAD 0.25)`，陣營預兆（第一個動作）不動、其餘動作延後 `hitAt`。逐格差（`s1_before_*` 對 `s1_after_*`，10 招）：沒有投射物的招預兆提前 6 格；投射物招（`rb_a1`、`mb_a1`、`mr_a1`）預兆提前到命中前 10 格（出手前 0.25 s ＋ 飛行），命中時已淡掉；`rr_a1`、`sr_a1` 沒有詠唱、不變。盲評（`blind_s1_r*`，8 招）：`mb_a1` 兩位都判改前較好（改前命中時目標腳下還有藍色點線六角）、`sb_a1` 一位判改前較好；`tr_a1`、`wb_a1`、`sb_a1` 各一位判新版較好，其餘差不多。提案：只對沒有投射物的招提前。
- **S2 不留**（`backup/vfx-fix-S2` `d16b7b2b`）：`flash()` 改柔光、半徑 ×0.6、`alpha` 0.65、`scaleTo` 1.0。6 招亮區 −20～−40%。盲評（`blind_s234_r*` A 組）：判新版較好 9 次，`wb_b1`、`wr_a1` 一位判改前較好（改前命中處有明確的最亮點）。原因：打光下柔光 glow 是零件光（ADR 0031），只畫 35% 的核心，小招的命中點就沒了亮點。第二版（半徑上限 32、小招照原尺寸，`s2b_*`）自己看圖同樣沒有亮點（`c_s2b.png`），沒有送評。提案：flash 保留一個小硬核、外圈才用柔光，或讓 flash 不轉成零件光。
- **S3**（`51ac6eb3`）：`ultImpact`／`ultImpactSingle` 加 `glowRamp`，藍方柔光與火星改 `LION_ARCANE`，環與放射留 `LION_HOLY`；紅方不變。在真正的 commit 上重拍（工作樹 `9774c952` 對 `51ac6eb3`，`gate_s3r_*`）：`tb_u1` 亮區 10423 → 10285、`mb_u2` 31930 → 31549，`rb_u1`、`wb_u1` 數字不變（逐格有差）。盲評（B 組，4 招）兩位八次都差不多。
- **S4**（`60ace32b`）：冰封危害地面光 0.35 → 0.2、冰塊 0.7 → 0.45、冰晶 0.95 → 0.8。真正的 commit 上重拍（`51ac6eb3` 對 `60ace32b`，`gate_s4r_*`）：`mb_u2` 亮區 31549 → 27965（打光關 33050）、`rb_a1` 12051 → 11201、`rb_a4` 11110 → 9927、`mb_a4` 2301 → 2180，彩度持平或略升。盲評（C 組，4 招）兩位八次都差不多。**commit 訊息裡的數字是疊在 S2 試驗版上量的**（`s4_*`），以這裡為準；送評的板子也是那一版，方向和重拍相同。
- **`sb_a1`**（`0a1c1853`）：新資產 `FX_ACTIVE_BLUE_HOLY_MEND`（腳下升到肩的矮光柱 `LION_LIGHTNING` 寬 20、高 24＋金環 26），`active_visuals` 的 `impactFx` 改指它；`HOLY_SMITE` 留給其他三招。VOID 打光 `cover` 11 → 2、亮區 7983 → 1208、彩度 25.7 → 30.8、`white` 4471 → 463（規格門檻 ≤ 200 沒過，剩下的白是陣營預設小打擊與狀態）；森林、打光關同方向。盲評（`blind_sk_r*`，虛空打光、森林打光、虛空打光關）兩位六次都判新版較好，一位提到新版命中偏小、在森林裡只剩頭頂一點光。
- **`rb_u1` 不留**（`backup/vfx-fix-rb_u1` `a15c10d8`，照規格 6.2：主冰稜 64 → 20 高、往外推、半透明，矮冰脊 36 → 14，加金色細六角）：`cover` 13 → 13，擋住目標的主要是冰凍狀態的冰塊，不是冰稜（`c_sk.png`）。盲評一位三張都判改前較好（改前的大六角冰柱「一看就是冰封」，新版冰罩裡一團白橘光）。
- **`wb_a1` 不留**（`backup/vfx-fix-wb_a1` `087d49d5`）：序列加 `anchorOnCaster`（只有射程 0 的技能生效，判斷和 `SkillExecutor.castCenter` 同一個 `SkillQueries.centersOnCaster`），`VisualSystem` 讀它決定錨點，RenderSpec §4.1 加一條；新資產 `FX_ACTIVE_BLUE_BLADE_WHIRL`（兩道鋼銀劍弧繞施法者、一格的環、金火花）。逐像素確認 opt-in 版和送評版相同、其他五招和改前相同（`scope_V1`）。盲評：虛空打光（H 組）兩位都判新版較好；森林打光一位判改前較好（新版在森林太弱、看不出範圍），打光關兩位都判新版較好。照規則不留。
- **提案：射程 0 技能的序列全面錨在施法者**（通用版，`an_*`）：現在序列畫在 CAST_START 的 targetId（castAim，射程 0 的自身技能也指向敵人），和結算中心（施法者所在格）不一致。全面改後盲評（G 組 5 招＋`wb_a1`）：判新版較好 6 次、改前較好 2 次（`tb_u1`、`wr_a1` 的爆光改蓋在施法者身上）、差不多 2 次。要做得先把這些招的命中爆光縮小。
- **保真與閘門（最後一次，HEAD `20551ae6`，主資料夾，`batch-final.sh`）**：`npm run perf:fidelity` 過（0.207／0.695／0.359／0.668／0.529／0.002，和起點相同）；Canvas 2D 六張逐像素對起點只有 ICE 7 px／1 級（S5 那次 9 px／2 級，起點連拍 MAGMA 1 px；S3、S4、`sb_a1` 的特效不在保真場景裡，判為雜訊，差異圖 `fid/final/c2ddiff/`）。打光六張（`fid/final/litdiff/`）VOID 2801、ICE 825、MAGMA 2825、battle_frozen 42307 px，FOREST、DESERT 0：看過 battle_frozen 的差異圖，是詠唱法陣、範圍格特效與被特效疊到的單位局部（特效權重最多約 0.45 的單位像素也走特效曲線），其他三場是熔岩、發光地塊；單位被特效疊到時的外觀由 O 組盲評（0 次判較差）擔保；`perf:fidelity:lit` 照預期紅（含 12a），基準白天重錄，沒碰 `tools/ui-e2e/baseline/`。`node tools/ui-e2e/runtime-smoke.mjs` PASS；`node tools/ui-e2e/perf-ab.mjs --assert` 過。`npm run lint`、`npm test`（186 檔 1714 項）每個 commit 前都跑過；`npm run build`（進入點 254.6／257.5 kB）與 `npm run knip`（無輸出）在 S5 與最後的 HEAD `4f94ab07` 跑過，中間的 commit 沒有逐一跑。
- **e2e**：`npm run e2e:play`（06:52，HEAD `20551ae6`）ALL PASSED，100 項全過。`e2e:ui` 沒跑（不動 UI 與單位）。
- **沒驗的**：S3、S4 只拍了虛空打光（打光關、森林、冰原沒拍）；iPhone／WebKit（著色器多一個分支、HDR 貼圖 alpha 的寫入）；20 人混戰下的特效亮度；奧義命中後 1.4 s 之後的殘留（長條 60 格上限）；S5 的盲評只在虛空，森林、冰原只看數字與兩張圖。
- **偏離協議**：派工單要 S6「修法是著色器或遮罩就做」：查到成因是單位自己的腳前光，修了會動到所有單位與群系（HANDOFF §2 O 第 2 點），所以只寫提案沒做。S3 commit 訊息說的「之後 flash 共用」與 S4 commit 訊息的數字已過時（S2 沒留；數字疊在 S2 試驗版上），以本節為準，沒改寫歷史。停在這裡的原因是這一班的上下文用量，不是時間；其餘逐招與 S7 交給下一棒（`.agent/handoffs/session-013.md`）。盲評第一輪一次給評審 30 組，兩位各有 5～6 組的圖被換出、沒評，補了兩位新評審評缺的那幾組（同一個資料夾、同一份評分表）；之後每次最多 9 組。S3、S4 的長條與盲評是疊在 S2 試驗版上做的（上面已重拍）。HEAVY 每次都帶 PID、沒有出現「not ours」。
- **回退**：`git revert 0a1c1853 60ace32b 51ac6eb3 9774c952`（各自獨立；S5 回退後 ADR 0033 要標已取代或刪索引）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「先查明降彩在哪一步」 | 規格的兩個候選各關一個：著色降彩幾乎沒影響，合成的逐通道 filmic 是主因；也查出 `--lighting` 覆寫 `BASE` 會被快取擋住 | helped |
| 顧問「同一輪加打光關對照組」 | 偏好打光關的減少能歸因到 S5，而不是評審換人 | helped |
| 派工單「有一位判較差就不留」 | S1、S2、`rb_u1`、`wb_a1` 都是多數判好、一位判差，照規則不留；理由都具體（預兆淡掉、命中點沒亮點、冰柱更清楚、森林太弱），可以直接當下一輪的修法 | neutral |

### EC. 2026-11-29 單位受光重新設計（輪班 QUEUE 第 18 包 unit-light；A 線 Opus 5.5 子代理，分支 `feat/unit-light`，從 main `cd3da5e8` 開；開案書 `docs/plans/unit-light.md`；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論（第四輪之後，最終）**：四輪盲評都沒有全過，停在分支 `feat/unit-light-r4`，等使用者決定；第四輪在本節最後。
- **前三輪的結論**：程式做完、閘門過，**盲評三輪都沒有全過**（每輪都有一位評審在某一張判新版較差），照派工單停在本機分支、不建議直接合併；第三輪一位 0 張判較差、22 個判斷偏新版，另一位 16 對 5 偏新版，判較差的集中在 VOID（暗藍底）的打光板。法線圖（第 5 步）因為新受光沒過盲評而沒做。
- **定標**（開案書 §2）：Dead Cells 的 3D→2D 角色管線（以公開重現 Broxxar/PixelArtPipeline 的 `ToonLitSprite.shader` 讀碼：一盞方向主光，背光面換成環境色）、Cinderwatch（`C:\Git\_art_study\cinderwatch.md`，讀碼：冷色月光＋弱冷補光，暖色點光只當局部、衰減加常數不爆亮）、Octopath Traveler HD-2D（訪談：特效出手時同時放點光照角色）。方向：單位自帶只打在單位上的角色光，腳前光只負責地上光池，特效光照舊打單位。評分錨點在開工前寫進開案書 §3，三輪沒改。
- **做法**（`7e403842`，一個 commit）：
  - `UNIT_KEY`（新）：只打在單位像素上的方向主光，`DIR` [−0.85, 0.35, 0.4]（左側、略偏鏡頭，和 Blender 烘焙的太陽同側），`INTENSITY` 1.8，`WRAP` 0.1，色 [1, .95, .88]；主光看到的法線左右彎另放大 `BEVEL_GAIN` 2.5 倍（`GEO.BEVEL` 也管障礙物的月光，不動它）；`FOOT_SHADE` 0.9／`FOOT_REACH` 30 把腳邊的補光與主光壓一點。不算投影（成本）。
  - `UNIT_LIGHT.ON_UNIT` 0.2（新）：腳前光打在單位身上只剩兩成，地上的光池不變；`PART_LIGHT.ON_UNIT` 1（特效照舊）。著色器 `lightFrag` 多一個 `mix(1, uUnitLight, s.unit)`。
  - `UNIT_FILL` [0.46, 0.46, 0.5] → [0.2, 0.21, 0.27]（偏冷，背光面）。
  - `PEDESTAL_INFO` 1（新）：活著的單位的棋座（陣營色框）以玩法標示的權重另畫進玩法標示遮罩（`UnitRenderSystem.drawPedestal`＝`UnitShadowPainter.drawBase`，和 `draw` 同一段程式；墜落淡出抽成 `applyFallAlpha` 共用），身體再把它挖掉。改前棋座被當成地面壓暗、降彩，打光下金框／紅框幾乎看不見（新舊版都一樣，第一輪一位評審在光池外板點名「棋座混濁」）。RenderSpec §1 加一句，`LightingPass` 檔頭同步。副作用：身體只把玩法標示遮罩挖掉 `GEO.UNIT_COVERAGE` 0.68，壓在棋座上的下半身還留約三成的「照畫出來的顏色」（`w2/` 對 `p10/` 只差 `PEDESTAL_INFO`，差異圖 `ped_*.png`：變的是棋座和下半身）；玩法標示遮罩不受地塊遮擋，單位站在較高的前方地塊後面時棋座可能透出地塊側面，這批畫面裡沒有那種站位，沒驗到。
  - **回退**：`--lighting '{"UNIT_LIGHT":{"ON_UNIT":1},"UNIT_KEY":{"INTENSITY":0,"FOOT_SHADE":1},"UNIT_FILL":[0.46,0.46,0.5],"PEDESTAL_INFO":0}'` 和改版前逐像素相同（在 HEAD `7e403842` 重拍 `rb_head/` 對 main 程式拍的 `old_zoom/`：六張中五張 0 px、VOID 1 px 差 1 級，和同一版本連拍的雜訊同級）；要整個拿掉就 `git revert 7e403842`。
- **工具**：`lit-shots.mjs` 加 `--lighting`（頁面裡改 `LIGHTING`，`overrideLighting` 從 `vfx-strip.mjs` 移到 `lib/frozen-battle.mjs` 共用）、`--zoom k`（鏡頭是整盤的 k 倍，對準存活單位的平均腳底）、`lit-shots.json` 多存單位的螢幕位置。量測腳本在 `tools/ui-e2e/out/unit-light/`（不進版控）：`um.py`（單位方框亮度、左右半、彩度）、`units.py`／`crops.py`（逐單位裁切）、`blind.py`（匿名板）。
- **調參經過**（整盤 ×2.5 近拍 `--zoom 2.5`，`um.py` 是單位方框中位數，方框含少量背景，只比相對值）：
  | 版本 | 主光 | 補光 | 腳前光打單位 | 其他 | body | 左/右 | 彩度 藍／紅 |
  | :-- | --: | --: | --: | :-- | --: | --: | --: |
  | 打光關 | — | — | — | | 71.4 | 0.99 | 65.7／53.1 |
  | 改前 | 0 | 0.46 | 1 | | 87.1 | 0.94 | 62.6／63.0 |
  | v1（主光偏正面） | 0.8 | 0.18 | 0.2 | DIR [−.6,.55,.6] | 76.7 | 0.99 | 57.2／52.3 |
  | v10（第一輪） | 1.5 | 0.11 | 0.1 | 側光、BEVEL 2.5、FOOT .8 | 70.1 | 1.25 | 56.9／48.4 |
  | 第二輪 | 1.6 | 0.18 | 0.2 | WRAP .1、FOOT .9、棋座 1 | 76.6 | 1.14 | 61.2／52.3 |
  | 第三輪（現值） | 1.8 | 0.2 | 0.2 | 同上 | 78.4 | 1.14 | 61.6／52.6 |
  主光偏正面（v1～v3）左右幾乎沒差（左/右 ≈ 1.0）：遮罩估的法線左右彎只有 ±0.4，所以改成幾乎側光、另放大彎度。試過背光側的冷色邊光（`RIM` 0.5／0.8），近拍看不出來，拿掉沒留。
- **頭部過曝**（`tb_a1` 施法者第 0 格頭部 16×15 px 平均亮度，`vfx-strip --skill tb_a1 --biome VOID`，方框 (87,93)–(103,108)）：打光關 194.3、改前 239.8、第一輪 212.1、第二輪 223.9、現值 226.7。
- **光池外板**（定義在開案書 §4：同一組覆寫關掉所有點光，`UNIT_LIGHT.INTENSITY 0`、`PART_LIGHT.MAX 0`、`GLOW_LIGHT.STRENGTH 0`）：單位方框 body 改前 56.9、現值 69.6、打光關 71.4；彩度 改前 43.6（紅方 32.8）、現值 52.6（紅方 39.6）、打光關 60.7（紅方 53.1）。
- **對照板**（`tools/ui-e2e/out/unit-light/`）：改前 `old/`（`node tools/ui-e2e/lit-shots.mjs --walk 60 --out unit-light/old`，main 的程式）、`old_zoom/`、`old_dark/`；現值 `new3/`（含 `battle_frozen_walk.png` 60 格）、`new3_zoom/`、`new3_dark/`；各輪 `new_*`、`new2_*`。移動中 60 格看過（`walk_cmp3.png`）：沒有跳動、沒有亮邊。一般鏡頭（`old/` 對 `new3/` 的 VOID、FOREST，`full_cmp.png`）：棋座成了清楚的藍金／紅色小座，沒有貼紙感；白髮騎士不再發光；VOID 的紅方黑衣單位比改前暗。
- **死亡那一刻**（`tools/ui-e2e/out/lit-shadow/death-strip.mjs`，HEAD 與回退覆寫 `--set` 同一批，輸出 `death/`）：擊殺前後 −4～24 格，兩版都在第 0 格整個換成死亡特效（棋座由死亡動畫拿掉，不是打光的跳變）；這一格的亮度跳 HEAD 57.8、回退 67.9（死亡閃光）。淡出段 250～300 格 `lum-jump` 兩版都是 2.46，而且逐格數值完全相同：量的方框沒落在屍體上，這個數字不算數；看圖（`fade_cmp.png`）兩版都沒有看得出的跳變。12b 的跳變在新受光下有沒有變大，沒有有效數字。
- **盲評**（兩位 Sonnet `reviewer`，每輪換新評審，同一組 9 張板、第二位左右全部對調，答案鍵在 scratchpad；板子 `blind_r{1,2,3}{a,b}/`）：每張板問體積感、光池外認不認得出職業與陣營、整體好不好看三題。9 張＝近拍打光板 4 張（新對舊，VOID、FOREST、MAGMA、battle_frozen）＋光池外板 3 張（新對舊，ICE、DESERT、FOREST）＋光池外新版對打光關 2 張（VOID、MAGMA）。
  | 輪 | 評審 | 判新版較好／判較差（27 個判斷中） | 判較差（哪張、哪題、信心） |
  | :-- | :-- | --: | :-- |
  | 1 | A | 15／2 | battle_frozen 打光板體積（低）；VOID 光池外對打光關辨識（低） |
  | 1 | B | 13／5 | VOID 打光板三題（低）；VOID 光池外對打光關辨識（高）、整體（低） |
  | 2 | A | 15／6 | MAGMA 打光板三題（低）；VOID 光池外對打光關三題（低） |
  | 2 | B | 17／2 | DESERT、FOREST 光池外板體積（低） |
  | 3 | A | 16／5 | VOID 打光板三題（辨識高）；FOREST 光池外板體積（低）；VOID 光池外對打光關辨識（低） |
  | 3 | B | 22／0 | 無 |
  評審的話：改前版本「白髮騎士頭部過曝成一團白光」「單位被暖光染橘、藍色被洗掉」三輪都被點到；新版被點的是「在暗藍底（VOID）偏暗、偏平」「亮岩漿底上單位融進去」。
- **閘門**（HEAD `7e403842`）：`npm run lint` 過；`npm test` 186 檔 1714 項過（`tests/constants-snapshot.json` 的 `LIGHTING` 跟著新欄位更新）；`npm run build` 過（進入點 254.7／257.5 kB）；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS；`node tools/ui-e2e/perf-ab.mjs --assert` 過；`npm run e2e:play`（08:03）ALL PASSED，100 項全過。
- **保真**：`npm run perf:fidelity`（Canvas 2D）過，VOID 0.207、FOREST 0.695、ICE 0.359、MAGMA 0.668、DESERT 0.529、battle_frozen 0.002，和今天 main 相同。`npm run perf:fidelity:lit` 紅：五個群系的數字和同一時段 main 一樣（main 自己也紅：vfx-fix 之後打光基準還沒重錄），分支對 main 的 curr 逐像素比，五個群系 0 px（這組畫面沒有單位，看過 `DESERT_curr.png` 確認）；battle_frozen 60,095 px 不同（>8 級 21,486 px），差異圖 `tools/ui-e2e/out/unit-light/fidlit_bf_diff.png`：只在單位與棋座上（含頭頂一點泛光），地形與障礙物沒動。沒有重錄、沒碰基準。
- **成本**：`node tools/ui-e2e/lit-cost.mjs --repeat 2 --only direct,full_again,direct_again`，RTX 4070、2560×1440，主資料夾在 HEAVY 占用裡切 `git checkout main`／`feat/unit-light` 交替四次（腳本 `tools/ui-e2e/out/unit-light/batch-cost{1,2,3}.sh`，輸出 `cost_*.log`）：
  | 順序 | 版本 | full − direct | full_again − direct_again | 最大雜訊欄 |
  | :-- | :-- | --: | --: | --: |
  | 1 | main `cd3da5e8` | 2.99 | 2.80 | 0.39 |
  | 2 | 分支 `7e403842` | 3.21 | 3.13 | 0.34 |
  | 3 | main | 2.83 | 3.28 | 0.54 |
  | 4 | 分支 | 3.11 | 3.15 | 1.32 |

  平均 main 2.98、分支 3.15 ms，差 +0.18 ms，兩輪方向相同（分支兩次都高於 main 兩次的 `full − direct`），貼著 0.2 ms 的上限；同一版本兩次之間差到 0.45 ms，單次不能下結論。多出來的推論是棋座每個單位多畫一次進玩法標示遮罩（Canvas 2D，9 個單位）與著色器幾個運算，沒有拆開量。顯示卡字串四次都是 RTX 4070。
- **沒驗的**：iPhone；`e2e:ui`；一般鏡頭（單位約 25～40 px 高）下的盲評（這次的板子都是 2.5 倍近拍）；`?lit=0` 路徑不受影響（棋座那一筆只在打光的 `tag`），但沒有另外跑 `lit=0` 的 e2e；屍體淡出跳變（12b）有沒有變大沒有有效數字（量的方框沒落在屍體上）；單位站在較高前方地塊後面時棋座會不會透出。
- **偏離協議**：派工單的停點是「三輪不過就停」，停了；但現值在第三輪兩位合計 38 對 5 偏新版，所以回報裡寫成「交給指揮／使用者決定」而不是「不合併」。棋座進玩法標示遮罩不在派工單列出的做法裡，是為了「保住陣營色」加的，動到 `engine/presentation/unit/UnitSystem.ts` 與 `UnitShadowPainter`（不改任何繪製點）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「先定標再調」 | 定標時決定「腳前光只照地面、單位另外有角色光」，之後三輪只調數值，沒有回頭改方向 | helped |
| 顧問「工具先做、舊板先拍」 | 改前板子是 main 的程式拍的，回退覆寫又在分支上逐像素對回去，新舊比較不必互相信任 | helped |
| 派工單「有一位判較差就再調、三輪不過就停」 | 每輪都有一位在 VOID 判較差，第三輪另一位 0 張判較差；照規則停 | neutral |

#### EC 第四輪（最後一輪；2026-11-29 08:15～09:30，A 線 Opus 5.5 子代理，分支 `feat/unit-light-r4`，從 main `bfa07024` 開）
- **結論**：**兩個 commit 都沒過通過條件，停在分支，留給使用者決定**。通過條件在開工時寫進開案書 §6 並先 commit（`c116898c`），之後沒改。光模型：一位評審 10 個判斷判新版較差（一般鏡頭 VOID、DESERT、ICE、FOREST 與 VOID 近拍）。棋座：一位評審 1 個低信心判較差（MAGMA 整體「金框像貼紙」），其餘 23 個判斷較好或差不多。
- **拆 commit**（從 `feat/unit-light` `0291e0a9` 逐檔 checkout 再拿掉另一邊的段落，非互動）：`c116898c` 工具＋開案書、`6fcc6d84` 光模型、`21c504a6` VOID 群系覆寫、`6968bf67` 棋座。拆完對 `0291e0a9` 比 `constants`、`engine`、`tests`、`tools/ui-e2e/{lit-shots,vfx-strip}.mjs`、`lib/`：只差 main 新加的 `heavy-lock.mjs`（VOID 之前驗的）。光模型那棵（`21c504a6`）單獨 `npm run lint`、`npm test` 1714 項過。舊分支 `feat/unit-light` 留著；棋座 commit 改順序前的版本在 `backup/unit-light-r4-ped`。
- **棋座的遮擋**（探針 `tools/ui-e2e/out/unit-light/ped-occlude.mjs`：把一個單位搬到「前方鄰格比它高、頂面高出 36 px」的格子，同一幀拍 `PEDESTAL_INFO` 0／1）：**透出**。玩法標示遮罩不受地塊擋，棋座的形狀在前方地塊的側面照原色、不打光（`ped_FOREST_cmp2.png`）。一般鏡頭的 DESERT 也有（藍法師棋座右下一塊橘色亮斑，`r4c_desert_diff.png`），前三輪的對照板都帶著它。修法：之後畫的地塊柱在棋座矩形內從玩法標示遮罩挖掉自己（`LightingPass.hidePedestalsBehind`，外形同幾何遮罩的遮擋物 `columnShape`，矩形 `UnitShadowPainter.baseRect` 和 `drawBase` 同一個原點），和世界畫布的先後一致；不改排序、繪製點與 RenderSpec 的協議（RenderSpec §1 那一句補上）。修後地塊側面 0 變動（`ped_FOREST_fix.png`）；`PEDESTAL_INFO` 0 時修前修後逐像素相同。
- **VOID**：補光與主光的顏色、強度搬進 `LightingLook`（`unitFill`、`unitKey`、`unitKeyIntensity`；`LIGHTING.UNIT_FILL`、`UNIT_KEY.COLOR`／`INTENSITY` 刪掉，不留兩份），`BIOME.VOID` 補光 [0.26, 0.25, 0.24]、主光 [1, 0.86, 0.70] × 2.0。試過（只拍 VOID，`r4v_*`、頭部 `r4h_*`）：
  | 版本 | 補光 | 主光 | body | 紅方彩度 | tb_a1 頭部 |
  | :-- | :-- | :-- | --: | --: | --: |
  | 改前（舊版覆寫） | 0.46 | 0（腳前光 1） | 79.2 | 57.2 | 239.8 |
  | 第三輪 | [.2,.21,.27] | 1.8 | 71.3 | 34.1 | 226.7 |
  | 補光 .28 | [.28,.29,.36] | 1.8 | 72.7 | 34.2 | 228.6 |
  | 主光 2.3 | 同第三輪 | 2.3 | 74.6 | 34.9 | 231.9 |
  | 中性補光 .36 | [.36,.32,.22] | 1.8 | 73.3 | 35.9 | 229.4 |
  | 暖主光 2.2 | [.26,.25,.24] | [1,.86,.70]×2.2 | 73.7 | 37.3 | 230.5 |
  | 腳前光打單位 .45 | 同第三輪 | 1.8 | 76.4 | 42.1 | 235.6 |
  | **採用** | [.26,.25,.24] | [1,.86,.70]×2.0 | 72.4 | 36.7 | 228.5 |
  （`um.py` 單位方框中位數，一般鏡頭，方框含背景，只比相對值。）頭部上限 230（開案書 §6）把主光與腳前光卡住：能拉近改前的只有「腳前光打單位」，它正是頭部過曝的來源。其他群系逐像素不變（BASE 同值）。`lib/frozen-battle.mjs` 的 `overrideLighting` 改完會清掉 `LightingPass` 的群系外觀快取（以前改 BASE、BIOME 不生效）；舊版覆寫 `{"PEDESTAL_INFO":0,"UNIT_LIGHT":{"ON_UNIT":1},"UNIT_KEY":{"FOOT_SHADE":1},"BASE":{"unitFill":[0.46,0.46,0.5],"unitKeyIntensity":0},"BIOME":{"VOID":{"unitFill":[0.46,0.46,0.5],"unitKeyIntensity":0}}}` 在 HEAD 拍的六張和 main 的程式拍的 `old/` 逐像素相同（>2 級 0 px）。
- **屍體淡出跳變**（`death-strip-r4.mjs`＝lit-shadow 那支加「`--set` 後清快取」，第 250～300 幀逐格；`lumjump.py` 的方框先畫在格子上看過，落在屍體上，`r4_death_box.png`）：舊版覆寫 8.33 級（276→277，和 12b 量到的改前值相同）、HEAD 3.66（276→277）、只有光模型 3.66。通過（≤ 8.33）。死亡條內建的方框（`death.json` 的 `lum`）落在屍體下方，三版都是 2.46，不採用。
- **成本**（`node tools/ui-e2e/lit-cost.mjs --repeat 2 --only direct,full_again,direct_again`，RTX 4070、2560×1440，`batch-r4cost.sh`、`batch-r4cost2.sh`，兩次 HEAVY 占用，每次 main → 光模型 `21c504a6` → 加棋座 `6968bf67` 各一次，共兩輪）：
  | 版本 | 第 1 輪 full−direct／again | 第 2 輪 | 平均 |
  | :-- | :-- | :-- | --: |
  | main `bfa07024` | 2.82／3.04 | 2.95／2.99 | 2.95 |
  | 光模型 | 2.99／3.39 | 2.99／2.94 | 3.08 |
  | 光模型＋棋座 | 3.05／3.07 | 3.02／3.00 | 3.04 |
  合計 +0.09 ms（≤ 0.2，過）。光模型 +0.13、棋座 −0.04（相減，在雜訊內；沒有「只有棋座」的樹：沒試把棋座 commit 單獨 cherry-pick 到 main，用相減算）。顯示卡字串六次都是 RTX 4070。
- **對照板**（全部在 HEAD `6968bf67` 用 `--lighting` 切版本，`batch-r4b.sh`）：`b_old`（舊版覆寫）、`b_old_zoom`、`b_light`（`PEDESTAL_INFO` 0，含 `battle_frozen_walk.png` 60 格）、`b_light_zoom`、`b_ped`（現值，含 60 格連拍，看過沒有跳動）。
- **盲評**（兩位新的 Sonnet `reviewer`，沒看過前三輪；板子 `blind_r4a/`、`blind_r4b/`（第二位左右全部對調），L01～L08 光模型、P01～P06 棋座，`blind_r4.py`；答案鍵與解碼在 scratchpad）：
  | 組 | 評審 | 新版較好／差不多／較差 | 判較差（板、題、信心） |
  | :-- | :-- | --: | :-- |
  | 光模型（24 判斷） | A | 8／12／4 | VOID 一般鏡頭體積（高）與整體（低）；MAGMA 近拍體積（低）；MAGMA 一般鏡頭體積（低） |
  | 光模型 | B | 1／13／10 | VOID 一般鏡頭三題、VOID 近拍三題、DESERT 體積與整體、ICE 與 FOREST 辨識（全部低信心） |
  | 棋座（12 判斷） | A | 6／5／1 | MAGMA 整體（低，「金框在熔岩上像貼紙」） |
  | 棋座 | B | 10／2／0 | 無 |
  評審的話：B 說舊版「暖色邊光那一邊的敵方（深色髮、紅髮）臉和身體較有明暗、較認得出，沒暖光那一邊偏灰偏平」「（新版）紅方法師近乎黑塊」；兩位都點名舊版「白髮騎士頭部燒成純白、五官消失」。棋座兩位都說底座附近的地塊沒有不自然的亮塊。
- **閘門**（HEAD `6968bf67`）：`npm run lint` 過、`npm test` 186 檔 1714 項過、`npm run build` 過（進入點 254.8／257.5 kB）、`node tools/ui-e2e/runtime-smoke.mjs` PASS、`node tools/ui-e2e/perf-ab.mjs --assert` 過、`npm run perf:fidelity`（Canvas 2D）過且六張數字和第三輪的 main 相同（VOID 0.207…battle_frozen 0.002）、`npm run e2e:play`（09:13，HEAD `a77a53e5`＝`6968bf67`＋文件）ALL PASSED。`npm run perf:fidelity:lit` 紅，main（同一次占用裡切過去跑）也紅、五個群系數字相同；分支對 main 的 curr 逐像素：五個群系 0 px，battle_frozen 33,257 px（>8 級 21,486），差異圖 `r4_fidlit_bf_diff.png`。沒重錄、沒碰 `baseline/`。
- **沒驗的**：iPhone；`e2e:ui`；`?lit=0` 不受影響（棋座與地塊挖洞都只在打光的 `tag`）但沒另外跑 `lit=0` 的 e2e；棋座遮擋只在一個人工擺的站位與五個群系的一般鏡頭看過，單位走上走下高台的連續畫面沒看。
- **偏離協議**：開工前一次 `node tools/ui-e2e/lit-shots.mjs --help` 誤跑了整組拍攝（約 30 秒），沒有占 HEAVY（當時 HEAVY 檔不存在）。拆 commit 後棋座 commit 用 `--amend` 併入遮擋修正，之後用 `reset --hard` 回光模型 commit、再 cherry-pick 棋座，把 VOID 排在棋座之前（自己的分支，舊版留 `backup/unit-light-r4-ped`）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 派工單「通過條件開工時寫死、最後一輪」 | 盲評結果出來後沒有調整空間，直接停；棋座只差一個低信心判斷也照寫好的條件不收，交給使用者 | neutral |
| 派工單「棋座的遮擋先拍近拍」 | 找到前三輪板子裡就有的透出（DESERT 一般鏡頭），修掉 | helped |
| 派工單「一般鏡頭為主」 | 近拍時看不出的「暗底上紅方深色單位讀不出」在一般鏡頭被一位評審集中指出，光模型的問題比前三輪看到的大 | helped |
### ED. 2026-11-29 畫布記憶體的減量：丟掉的畫布明確釋放、換色變體共用讀回（輪班 QUEUE 第 19 包 canvas-release；A 線 Opus 5.5 子代理，分支 `perf/canvas-release`，從 main `94e3e0e5` 開；依據 `docs/plans/canvas-workset.md` §6；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：P1 `67fd96c3`、P2 `59333af4`，都不改外觀。P1 讓 GPU 行程與畫布估計的峰值往下（各一次，方向對，但落在 B 線五次跑的帶子邊上，見下表）；P2 讓換色變體的讀回少約三成（真實展示流程兩次 3 分鐘：31%、33%，見下面「P2 實際省多少」），renderer 在 GC 前的峰值雜訊大，量不出差別（照實寫）。P3（降解析度，會改外觀）沒做。
- **P1 做法**：`engine/graphics/CanvasUtils.ts` 加 `releaseCanvas`（寬高設 0）與 `isCanvasReleased`，三檔都用它。
  - `TerrainBlockCache`：`clear`、`evictOtherScales`、`evictOtherThemes` 丟的 sprite 都釋放。確認沒人引用的方法：`git grep` 這個快取的 entry 在快取外只有 `TerrainRenderer.lastSpriteByTile`（當 `tileFallback` 傳回來）；它只在 `TerrainRenderer` 自己呼叫 `clear`／`evictOtherThemes` 時一起清，快取內部的三條路（材質簽章變了的 `clear`、容量滿的 `evictOtherScales` 與 `clear`）它不知道。釋放後再 `drawImage` 會丟 `InvalidStateError`，所以 `get` 不借用已釋放的 `tileFallback`，那一格改成強制烘焙（轉場中照舊延後）；`getStats` 加 `staleTileFallbacks` 計數。同一幀稍早已經畫過的不受影響（`drawImage` 當下取來源快照，GroundDrape 一直這樣做）。
  - `GlowTextCache`：淘汰與 `clear` 釋放；呼叫端（`HUDRenderer:73`、`TextPainter:129/212/219`）都是取了當場畫、不留參照。
  - `UnitAfterimagePainter`：本來就在釋放（`onRelease`、超量淘汰），只改走共用函式，行為不變。
  - 既有的重複沒動（回報）：`GroundDrape`、`SpriteAtlasStore` 仍各自寫 `width = height = 0`。
  - 測試 `tests/CanvasRelease.test.ts`（9 項：各條丟棄路徑都釋放、已釋放的 `tileFallback` 不再被傳回、活的照借）。
- **P2 做法**：`SpriteAtlasStore` 的讀回只在換色變體（三個陣營以上，`hue` 不是 null）發生，內容是逐像素、有條件的 HSV 換色相（`retintRgb`）：合成運算重現不了逐位元相同，`getImageData` 也沒有讀進既有緩衝的 API。同一基底的換色變體讀回的原圖像素相同，所以同一基底還有別的換色變體在等著烘焙時，原圖整張讀一次留在 `retintSources`，各變體從它複製一段到共用的 `retintWork`（寬 × 256 列）換色、寫回；每個 job 結束與 `syncRoster` 時，沒有變體在等的基底就丟。沒有同基底在等時照原樣分段讀、就地換色。留著的像素不會比原本的垃圾多（原本 n 張就是 n 份讀回）。測試 `tests/AtlasRetintShare.test.ts`（假畫布：兩條路寫進換色畫布的值逐位元相同、讀回一半、批次結束後不留）。
  - `PoisonMaterialStore` 沒改：每格讀回的是不同的來源格，結果依來源而變，沒有可共用的讀回；跨陣容保留頁面內容的收益只在同一鍵被釋放又回來、頁面還沒被別人占走時，又要假設重烘的圖集逐位元相同，這一輪不做。讀回量 11.1～14.7 MPx／20 場（三次 workset）。
  - 沒採用的：只讀影格矩形（影格覆蓋圖集 84～89%，最多省約 15%）；跨陣容常駐原圖像素（10 個藍方基底 × 2.7 MB ≈ 27 MB 常駐，換掉的是會被 GC 收的垃圾，手機上不划算）；`ImageDecoder`／WebGL 讀回（半透明像素的預乘來回和現在不同，Safari 也沒有）。
- **記憶體**（`node tools/ui-e2e/canvas-workset.mjs --lit=1 --minutes=8.5 --matches=20 --out=<名>`，外面包 `node tools/ui-e2e/with-heavy.mjs --who=A ...`；摘要 `node tools/ui-e2e/out/canvas-release/sum.mjs <名>`，t ≥ 30 s 的普查列；畫布 MB＝存活畫布像素 × 4 B，釋放過的畫布寬高 0 算 0；RTX 4070 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 …)`，各一次）：

  | 跑法 | 場 | 畫布 MB 中位／最大 | GPU MB 中位／最大 | renderer MB 中位／最大 | GC 後 renderer | 地塊 sprite MB 中位／最大 | 讀回 MPx（單位圖集／中毒） |
  | :-- | --: | :-- | :-- | :-- | --: | :-- | :-- |
  | 改前 `cr_before_lit1`（= main `94e3e0e5`） | 21 | 835／1316 | 2094／3213 | 970／988 | 509 | 127／553 | 82.2／11.1 |
  | P1 `cr_p1_lit1` | 21 | 759／1142 | 1983／2570 | 768／971 | 510 | 140／335 | 63.6／14.7 |
  | P1＋P2 `cr_p2_lit1` | 22 | 716／1187 | 1967／2641 | 827／1047 | 493 | 130／378 | 19.3／11.4 |

  讀法：B 線同條件五次（`canvas-workset.md` §2）GPU 最大 2380～2560、畫布估計最大 1090～1171，這次改前那一次（3213／1316）在帶子之上，所以「P1 讓 GPU 峰值降 600 MB」不能照算，只能說方向對、改後落回帶子裡。地塊 sprite 的最大值 553 → 335／378 是直接的（改前包含丟了還沒回收的、改後丟了就是 0）。讀回欄**不能**直接拿來比：展示模式的陣容是隨機的，改前與 P1 這兩次都沒有 P2，單位圖集讀回就差 82.2 對 63.6（換色烘焙約 124 對 96 次＝讀回次數 373／289 ÷ 每張 3 段），P1＋P2 那次的 19.3 有一大部分是那一輪換色變體少。P2 實際省多少看下一條。renderer 在 GC 前的峰值 988／971／1047、GC 後 509／510／493 都在雜訊內（B 線同條件 928～1022、491～500）。
- **P2 實際省多少、原圖像素留多久**（`node tools/ui-e2e/out/canvas-release/retain-probe.mjs --minutes=3`，展示模式打光、時間倍率 5，包住 `bakeAtlas` 數換色烘焙與「不共用時要讀的像素」（每次 `img.width × img.height`），包住 `getImageData` 只算 `SpriteAtlasStore` 的；每 100 ms 取樣 `retintSources`）：兩次。第二次換色烘焙 95 次，不共用要讀 70.8 MPx、實際 47.7 MPx，省 33%；第一次 118 次、實際 61.0 MPx（當時沒記不共用的量，以每次 0.746 MPx 推約 88 MPx，省約 31%）。和陣容模擬的上限 34%（`sim.ts`：2000 個展示陣容，每陣容換色變體 5.61 個、換色基底 3.68 個）一致。`retintSources` 不是 0 的取樣 1.6%／1.3%，最多同時 3／4 個基底（10.6／12.8 MB，含工作緩衝），連續最久 1.2／1.0 s，結束時 0：只活在載入那一陣子，不是常駐快取。
- **手機畫布**（`node tools/ui-e2e/mem-probe.mjs 420`，iPhone 解析度、DPR 3、打光預設開，展示模式不固定種子；量的是存活畫布的寬×高×4，寬高 0 不計）：main 兩次 中位 478／476、最高 597／698 MB；分支兩次 中位 496／492、最高 706／621 MB。量不出差別：最高那一刻的組成兩邊都可能是地塊 sprite 600～770 張活在快取裡（main 第二次 724 張 104 MB、分支第一次 665 張 126 MB），是那一刻的場景與縮放；四條時間線同一時刻差到 ±100 MB，中位的 16 MB 差在這個範圍內。
- **畫面**：
  - `npm run perf:fidelity`（Canvas 2D）過，六張 0.207／0.695／0.359／0.668／0.529／0.002 同 main；逐像素對 main 只有 ICE 7 px／1 級。
  - 打光那組（`node tools/ui-e2e/render-fidelity.mjs --lit`，對基準照舊是紅的，main 也紅）逐像素比 main：main 連拍兩次之間 ICE 3 px／1 級；分支兩次對 main 兩次的四個配對，`main_lit_2` 對 `br_lit_1` 六張 0 px，其餘只有 ICE 3～10 px／1 級。
  - `node tools/ui-e2e/lit-shots.mjs --walk 60 --out canvas-release/<名>` 前後各兩次：main 對 main 12 px／2 級（`battle_frozen_walk`），分支對 main 10～38 px、分支對分支 36 px，都 ≤ 2 級、都在 ICE、MAGMA 與走路長條；沒有一個配對是 0，同一份程式連拍也不是 0，判為雜訊。
  - 換色：`node tools/ui-e2e/out/canvas-release/retint-probe.mjs --tag=<名>`（10 個藍方基底 × 2 色相，直接呼叫 `bakeAtlas`，第一個色相時第二個在等）：mip 雜湊 main 對分支 20／20 相同，`getImageData` 14.9 → 7.5 MPx。
  - 長跑截圖（`node tools/ui-e2e/out/canvas-release/shots.mjs --minutes=8 --every=20 --tag=br_shots`，展示模式打光、時間倍率 5，每 20 秒一張共 24 張，看縮圖板 `br_shots/sheet0.png`、`sheet1.png`）：沒有缺地塊、空白或破圖，光暈字（DOUBLE／TRIPLE KILL、詠唱字）正常，暗的幾張是換場轉場。結束時 `TerrainRenderer.store.getStats()`：misses 8053、evictions 7708、fallbacks 221194、deferrals 11673、`staleTileFallbacks` 0。
- **閘門**（HEAD `59333af4`）：`npm run lint` 過；`npm test` 188 檔 1724 項過；`npm run build` 進入點 255.1／257.5 kB；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS（0 page errors）；`node tools/ui-e2e/perf-ab.mjs --assert` 過；`node tools/ui-e2e/windows.e2e.mjs --only=play` ALL PASSED。
- **長跑**（`node tools/ui-e2e/soak.mjs --mode=showcase --lit=1 --minutes=8.5 --out=cr_soak_br.json`）：52 場，沒有 HANG、STALL、SLOW；判定 GROWTH 是 rendererMB（293 → 566，ρ 0.98），`soak-hang.md` 開頭記著 main 也是這樣結束（renderer 工作集，不是閘門）；canvasMPx 前 10 場中位 148.5 → 後 10 場 151.9、GPU 1974 → 1924 沒有長。頁面錯誤一筆 `Failed to load resource: 404`（截圖探針另外聽了所有 ≥ 400 的頁面回應，0 筆，同一行錯誤照樣出現：不是頁面發的請求，像是瀏覽器自己要 favicon；main 上沒跑 soak 對照）。
- **沒驗的**：iPhone／WebKit 上釋放與讀回垃圾的實際效果（桌機數字）；`staleTileFallbacks` 只在截圖探針那一次 8 分鐘桌機讀過（0），手機（觸控、地塊倍率上限較低）沒讀；`npm run e2e:ui`、整套 `npm run perf:guard`（三段各自跑了）、main 上的 soak 對照沒跑；`--walk 60` 沒有達到字面上的「0 差」（main 對 main 也不是 0）；每個量測只跑一次（P2 的讀回差很大，P1 的峰值差和雜訊同量級）。
- **偏離協議**：`with-heavy.mjs` 用 `npm` 當子指令在 Windows 會 `spawn npm ENOENT` 當掉、HEAVY 留著（內容是自己的那行，比對後刪掉，改用 `node tools/ui-e2e/windows.e2e.mjs --only=play`）；工具沒改。`perf:soak` 沒有截圖功能，截圖用臨時探針 `tools/ui-e2e/out/canvas-release/shots.mjs`。
- **回退**：`git revert 59333af4`（P2，只動 `SpriteAtlasStore` 與它的測試）、`git revert 67fd96c3`（P1）；兩者獨立。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 顧問「改前批次先跑完再動 `engine/`」 | 改前的 workset、保真、walk、`perf:mem`、換色探針都是乾淨的 main，每一項都有改前的對照 | helped |
| 顧問「`lastSpriteByTile` 是外部持有者」 | 找到一條會在釋放後 `drawImage` 0 寬畫布的路，先寫了紅色測試再修 | helped |
| 派工單「量不出差別就照實寫」 | renderer 峰值寫成量不出；P1 的 GPU 峰值注明改前那次在帶子之上 | neutral |

### EE. 2026-11-29 打光的特效遮罩搬到 GL 遮罩串流（輪班 QUEUE 第 13 包 gpu-vfx-mask；A 線 Opus 5.5 子代理，分支 `feat/gpu-vfx-mask`，接手被停的半成品 `26432658`、合進 main `34db843b`；開案書 `docs/plans/gpu-vfx-mask.md` §5；ADR 0034；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：S0 `ec57a371`（地基，外觀不變）、S2 `863d3db8`＋`b20daead`（特效遮罩整張進串流、刪 Canvas 2D 特效遮罩）都收。凍結戰鬥的打光額外成本（`full − direct`，三視窗平均）main 3.19～3.48 → S2 2.22／2.27（平均少 1.13 ms）；鋪設多的第 3 視窗 4.48～4.94 → 2.17～2.88。**沒全過的兩項**（照實寫，見下面「驗收」）：相鄰那一對 s2d／mainD 只差 0.92；奧義 `mb_u2` 放出那個視窗只少 0.86／0.98（`rr_u3` 少 1.34）。S1、S3、S0b 沒做（派工單）。打光保真基準沒重錄：S2 之後六張仍在門檻內（battle_frozen mean 0.007 ≤ 0.01、bad 0%）。
- **接手**：半成品裡用不到 S0 的（鋪設暫存、六角裁切）先拿掉、S2 再從 `26432658` 取回；`MaskRecorder` 的路徑欄改名（`AgentOwnership` 把 `path` 當成 Agent 欄位）、`drawImage` 參數個數具名；`vfx-strip --lit` 原本要求 S0 沒有的 `fxBlits`，S0 先拿掉、S2 加回；ADR 0034 草稿把 S2 寫成已採用、證據列了不存在的 `DrapeMaskGl.ts`，改寫成 S0 範圍，S2 做了再補後果。合 main 的衝突只在 `LightingPass.ts` 檔頭、單位分支（棋座與挖洞記錄兩邊都留）、`shaders.ts` 的 uniform 宣告。
- **S0 做法**：`MaskStream`（一張遮罩解析度 RGBA8，r＝特效、g＝玩法標示；instance：來源貼圖、變換、來源矩形、不透明度、通道、混合、凸裁切的半平面）、`MaskRecorder`（1×1 Canvas 2D 換掉自己的 `drawImage`、`save/restore`、路徑與 `clip`，painter 照原樣跑一次，記下每次貼圖；記不下來的計數）、`AlphaTextureCache`（幾何遮罩與串流共用的來源貼圖快取）。S0 只把直立物挖洞放進串流（兩個通道的內容都還在 Canvas 2D，串流恆為 0、著色器取聯集）。**S0 的保真 0 差只證明沒有 GL 狀態外洩**，不證明記錄與串流正確（正確性在 S2 用逐像素比對驗）。
- **S2 做法**：
  - 特效、投射物、危害、光環：`LightingPass.tag` 在記錄畫布上重跑同一個 painter（零件光把記錄畫布當遮罩畫布，照世界那一趟的盞數一一對應），記下的貼圖依繪製順序進串流 r 通道。直立物挖洞與障礙物的加法疊層也只進 r（以前同時進兩張 Canvas 2D 遮罩；玩法標示遮罩的挖洞照舊在 Canvas 2D）。`glowCtx`、它的上傳、著色器的 `tGlow` 刪掉，著色器的特效覆蓋率只讀串流 r。
  - 貼地鋪設：`GroundDrape` 多一個入口 `maskOnTile(sink, …)`，和 `drawOnTile` 共用同一段逐格邏輯（格子、範圍、來源矩形、混合只有一份）；遮罩那一趟不讀三色層，平面第一次用到時 `DrapeMaskSink.beginPlane` 開一張 GL 暫存、成員照世界那一趟的畫法在記錄畫布上再畫一次（`paintPlane`、`paintRaised`，世界那一趟也改用它們），每一格一筆：暫存裡的來源矩形、平面的混合、六角裁切的中心（＝三色層烘遮罩那一點，公式在 `blitPlane`／`blit` 裡由同一組數字算）。六角形狀 `DrapeHexMask.DRAPE_HEX_RADIUS` 和三色層的預烘遮罩共用；施法者那格的後半矩形也是同一組數字（`drawPlaneOnTile` 算一次，Canvas 2D 用來 `clip`、遮罩那一趟交給 sink）。
  - 記錄畫布自己累積變換（`translate`、`scale`、`rotate`、`transform`、`setTransform` 照 Canvas 2D 定義，`save/restore` 一起存取），不讀原生 `getTransform`（每次配置一個 DOMMatrix）。量起來沒有差（`mask_time` 前後在雜訊內），留著是因為少配置。
  - 成本、奧義、50 招掃描與第一次 `mask_compare` 都在 `863d3db8` 量（暫存池改最適配的 `b20daead` 之前）；保真、walk、`mask_compare` 第二次（`cmp2-*`、`cmp3-*`）與閘門在 `b20daead` 之後。
  - **暫存貼圖重配的 GPU 同步**：第一版每次長大都 `checkFramebufferStatus`，一次約 7～9 ms（`mask_time` 的 `allocMs`：第 1 視窗每幀 1.64 ms）；改成 2 的次方長、暫存不問完整性（RGBA8 是 WebGL2 規定一定能當 render target 的格式）後 ≈0，`full − direct` 2.45／2.47 → 2.22／2.27。之後暫存池改成最適配＋`TEX_IDLE_FRAMES` 閒置回收（原本依開的順序指派、只長不縮，幾張都可能長到平面大小）。上限仍是「同時需要的張數 × 各自看過的最大尺寸」：一張長到平面大小之後每幀都被小暫存借走，就永遠不閒置、不縮。
  - lit-cost：`drawOnTile` 類對照組改包 `maskOnTile`（`terrain_no_drape`、`direct_no_drape`、`full_no_drape`）、`ctx` 為 null 的遮罩那一趟（`blitPlane` 等）；`item_no_cut` 系列改成丟掉記錄畫布的挖洞；`no_upload` 每幀 3 張；畫 Canvas 2D 特效遮罩的診斷（`count_glow`、P4 光暈）改成丟錯。新增 `mask_compare`（每幀照 ADR 0034 之前的畫法畫一張 Canvas 2D 參考特效遮罩，和串流 r 逐像素比，分內部與邊）與 `mask_time`（特效 tag、鋪設、串流 GL 各段的毫秒，GL 用 `gl.finish` 夾住）。
- **成本**（`node tools/ui-e2e/lit-cost.mjs --paired --repeat 2 --only direct,direct_no_drape,full_no_drape,terrain_no_drape,no_fx_tag --tag <名>`，外面包 `with-heavy.mjs --who=A`；main 與分支交替（`tools/ui-e2e/out/vfxmask/run-s0.sh`、`run-alt.sh`），每次 RTX 4070 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 …)`；數字是 `paired` 欄，括號 `pairedNoise`；`out/lit-cost-<名>.json`）：

  | 執行 | `full − direct` | 第 1／2／3 視窗 | `terrain_no_drape` | `no_fx_tag` | `full_no_drape − direct_no_drape` |
  | :-- | --: | :-- | --: | --: | --: |
  | mainA（13:57） | 3.48 (0.22) | 2.84／2.45／4.84 | −1.18 | −0.55 | 1.76 |
  | S0 s0a（13:52） | 3.54 (0.19) | 2.96／2.82／4.80 | −1.17 | −0.64 | 1.73 |
  | S0 s0b（14:02） | 3.71 (0.15) | 3.20／2.76／4.88 | −1.23 | −0.66 | 1.92 |
  | mainB（14:07） | 3.37 (0.94) | 2.78／2.75／4.94 | −1.50 | −0.58 | 1.41 |
  | S2 s2c（14:42） | 2.22 (0.33) | 2.49／2.02／2.17 | −0.08 (0.27) | −0.27 (0.25) | 1.59 |
  | mainC（14:46） | 3.46 (0.03) | 2.90／2.72／4.82 | −0.84 | −0.49 | 1.84 |
  | S2 s2d（14:51） | 2.27 (0.32) | 2.05／1.91／2.88 | −0.29 (0.01) | −0.18 (0.29) | 1.62 |
  | mainD（14:56） | 3.19 (0.07) | 2.72／2.36／4.48 | −1.23 | −0.48 | 1.57 |

  讀法：S0 對 main 兩次都高 0.06～0.34，在 main 那列雜訊（0.94）內，判「不增加超過雜訊」。S2：每一次都比每一次 main 低，兩次 S2 對四次 main 的平均各少 1.16、1.11；相鄰配對 s2c−mainC −1.24、s2d−mainD −0.92。少掉的幾乎都是鋪設：拿掉鋪設之後的打光額外成本（最後一欄）兩邊都是 1.4～1.9，S2 沒動到；鋪設多的第 3 視窗少約 2 ms。`terrain_no_drape` 一次在雜訊內、一次 −0.29（雜訊 0.01，雜訊估得太小），`no_fx_tag` 兩次在雜訊內。s2a／s2b（暫存重配修正前）2.45／2.47。
- **剩下的錢花在哪**（`node tools/ui-e2e/lit-cost.mjs --only mask_time --frames 30 --windows 3 --tag time6`，凍結戰鬥，每幀 ms，三個 30 幀視窗）：特效 op 重跑 painter 0.39～0.53、鋪設 0.23～0.43（其中成員畫進暫存 0.09～0.21、逐格 0.07～0.09）、串流 GL（`gl.finish` 夾住）0.07～0.15；每幀 189～243 筆、139～204 段、暫存 5.7～7.9 張。都是 JS（painter 重跑），這個做法裡沒有便宜的槓桿。
- **奧義**（同上加 `--only direct,no_fx_tag --ult <招> --frames 20 --windows 8`；`run-ult.sh`、`run-ult2.sh`；每視窗 `full − direct`，視窗 5＝放出）：

  | 招 | main | S2 |
  | :-- | :-- | :-- |
  | `rr_u3` | 2.98 4.38 3.95 3.89 **5.00** 4.36 4.44 3.46 | 1.51 1.64 1.96 2.44 **3.66** 2.98 3.02 3.05 |
  | `mb_u2`（第一次） | 2.85 2.70 1.72 2.80 **4.08** 3.19 1.93 2.77 | 2.97 1.80 1.98 1.88 **3.22** 1.66 1.55 2.18 |
  | `mb_u2`（第二次） | 2.77 2.53 2.03 2.97 **4.24** 2.65 2.03 2.29 | 2.79 2.19 1.56 2.08 **3.26** 1.98 1.57 1.87 |
  | 不放（`rr_u3 --ult-nocast`） | 3.02 2.56 2.51 2.60 **2.85** 2.08 2.16 2.71 | 2.39 2.51 1.63 1.67 **1.73** 1.66 1.90 1.53 |

  視窗 5：`rr_u3` 少 1.34、`mb_u2` 少 0.86／0.98（**未達開案書 §5.4 的 1 ms**）、不放的控制少 1.12。也就是說省下的是鋪設那一份（平時就有），奧義本身多出來的那一段沒有變便宜：`mask_time --ult mb_u2` 放出後特效 op 重跑 painter 每幀 0.7～0.83 ms（一幀記 370～440 筆）。
- **畫面**：
  - **記錄與串流對不對**（`node tools/ui-e2e/lit-cost.mjs --only mask_compare [--ult <招> --frames 20 --windows 8] --no-warm-page --tag cmp2-<名>`；內部＝3×3 內兩張都平滑（最大減最小 ≤ 8），軟邊漸層算內部；遮罩像素、0～255）：凍結戰鬥 60 幀、`rr_u4`（光束）、`mr_u4`（危害）、`mb_u5`、`rr_u3` 各 160 幀，內部差 > 8 的像素合計 0／0／43／0／53（160 幀、每幀 92 萬像素），內部最大差 8～11；邊上差 > 8 的每幀約 450～900 px，最大 94～180。**180 那一點查了**（`lit-cost` 加了最大單點的位置與裁圖，`--ult rr_u4` 重跑，`out/lit-cost-cmp3-rr_u4-mask-peak-t249.png`）：遮罩 (631, 471)、參考 180、串流 0，是光束（`PartPainter.drawBeam` 逐段 `drawImage` 的分段四邊形）兩段接縫上一個兩邊都沒蓋到的像素：GL 相鄰兩段的頂點各自算、浮點差一點，剛好落在縫裡的像素中心就沒人畫（Canvas 2D 有反鋸齒，接縫是半透明的淡線）。不是挖洞或混合的錯；光束上週期性的短線差異也是同一個接縫（兩邊的畫法不同）。沒修。最差幀（`out/lit-cost-cmp2-*-mask-compare-t*.png`，左＝參考、右＝差異圖、藍＝內部）看到的是鋪設六角的邊、格與格接縫、光束與特效外緣；大面積的危害平面上只有 ±1 的捨入。**沒逐一看 180 那一幀**（工具只存每次最差總和那一幀，最大單點不一定在它上面）。
  - `npm run perf:fidelity`（Canvas 2D）過，六張 0.207／0.695／0.359／0.668／0.529／0.002，和 ED 記的 main 相同。
  - `npm run perf:fidelity:lit` 過（S2 之後）：VOID、FOREST、ICE、MAGMA、DESERT mean 0.000、battle_frozen 0.007，bad 都 0%；**基準不用重錄**。
  - `node tools/ui-e2e/lit-shots.mjs --walk 60 --out vfxmask/walk-<名>`（分支 `b20daead` 對 main，同一個小時）：打光關六張 0 px（ICE 2 px／1 級）；打光開 355～954 px、差 > 8 的 0～12 px、最大 15（battle_frozen 6152 px／25 px／14）；走路連續格 44285 px、差 > 8 的 101 px、最大 25，放大看在六角邊與特效外緣（`out/vfxmask/walk_crop.png`、`walkdiff_*.png`）。
  - 50 招奧義（`node tools/ui-e2e/vfx-strip.mjs --lit --skill <50 招> --out vfxmask/strip-s2`）：每一招記錄畫布的 `nonBlit`、`badClip`、`badBlend`、`badState`、`unsupported`、`tempFailed` 全 0，`fxBlits` 都大於 0，退出碼 0。
- **閘門**（HEAD `b20daead`）：`npm run lint` 過；`npm test` 189 檔 1728 項過；`npm run build` 進入點 255.6／257.5 kB；`npm run knip` 無輸出；`node tools/ui-e2e/runtime-smoke.mjs` PASS（0 page errors）；`npm run perf:guard` 過（兩組保真加效能護欄）；`node tools/ui-e2e/windows.e2e.mjs --only=play` ALL PASSED。`e2e:ui` 沒跑。
- **回退**：S2 整片 `git revert b20daead 863d3db8`（回到 S0：特效遮罩回 Canvas 2D；`docs` 那幾個 commit 把 S2 寫成已收，只收 S0 時要另補文件）。S0 要連半成品一起退：`git revert ec57a371 26432658`（`MaskStream`、`MaskRecorder`、`AlphaTextureCache` 抽出都在 `26432658` 進來，`ec57a371` 只是在它上面的修正；只退 `ec57a371` 會停在沒驗過、四項測試紅的半成品）。lit-cost 對照組、`mask_compare`／`mask_time` 跟著退。
- lit-cost 每列加 `maskBad`（記錄畫布記不下來的繪製，§5.5），不是 0 就失敗；`cmp3-rr_u4`（凍結戰鬥＋奧義）為 0。
- **沒驗的**：iPhone／WebKit 上記錄畫布覆寫 context 方法、instanced 繪製、`gl.ALPHA` 上傳、暫存 RGBA8 不問完整性；第一次用到某張零件圖那一幀的上傳（桌機量不到，`out/vfxmask/upload-bench.mjs` 的計時解析度不夠）；context 遺失還原後的串流（`createResources` 重建，沒觸發過）。
- **既有的重複（回報，沒動）**：`SpriteCapture`（幾何遮罩，painter 主動呼叫）與 `MaskRecorder`（串流，覆寫 context 方法）回答同一個問題，ADR 0034「放棄的做法」記了理由，合併列為後續；`UnitSystem.drawAura` 施法者那格的六角仍自己寫 `HEX_SIZE + GROUND_DRAPE.CLIP_EXPAND_PX`（`DRAPE_HEX_RADIUS` 之前就在）。

| 合約改動 | 實際造成的行為差異（在哪看到） | 判定 |
| :-- | :-- | :-- |
| 顧問「S2 先量成本再收尾」 | 先量出第一版只少 0.97、`mask_time` 才找到暫存重配的 7～9 ms 同步，修完少 1.13 | helped |
| 顧問「內部判斷太嚴」 | `mask_compare` 內部改局部平滑後，軟邊特效才真的被檢查到（內部像素占參考非零像素 37～57%） | helped |
| 派工單「做不到 1 ms 就不收」 | 平均過、相鄰一對 0.92、奧義 `mb_u2` 0.86／0.98：照實寫在結論，留給指揮判斷 | neutral |

### EF. 2026-11-29 輸入與音訊的三個既有缺陷（B 線 Sonnet 5.5 子代理，分支 `fix/input-audio`，工作樹 `_wt_soak_hang`，從 main `34db843b`；文件 `docs/plans/input-audio.md`；指揮合併時寫本節）

- **編輯模式觸控拖障礙物時放第二指，障礙物會消失**（`7224f171`）：拖曳一開始就先 `REMOVE_OBSTACLE`，第二指落下時手勢被取消卻沒補回；拖單位也會留下預覽姿勢。修法：`tapIntent.dragAbortCommand` 還原被拖的東西（障礙物放回原格、單位在原格重新提交），`useGameInput` 在多指分支先送它再重設手勢；`multiPointerGesture` 不再看 `isPlay`，觸控兩指在 PLAY、手動、編輯都平移鏡頭（DECISIONS「UI」）。受保護的 `tests/PointerGesture.test.ts` 原本釘著「非 PLAY 兩指＝CANCEL」，照派工單的規則改了斷言，新增 `dragAbortCommand` 三則。e2e：`windows.e2e.mjs --only=edit-touch`（新增 `runEditTouchSuite`）修前障礙物與單位兩項紅，修後連跑 3 次各 9 PASS。
- **後撤類 SELF 機動技**（`d8e13366`）：目標格設在腳下是設計，真正的錯是主角沒有戰鬥目標時射擊那一半落空（不射、不致盲）。修法 `aimRetreatShot`：戰鬥目標活著就不動；沒有或已死就借 `FindOptimalTarget` 挑一個，挑到射程外或已死的丟掉（後撤技出手後不檢查射程，不丟會變無限射程）；挑不到只後撤。`tests/PlayerOrders.test.ts` 新增兩則（TARGET／NONE／DEAD 都射中、FAR 只後撤）。這等於玩家按鈕多做一件事，要回退可以單獨 revert 這個 commit。
- **音訊**（`b7e6905d`）：`failedAssets` 改成記失敗次數與時間，`AUDIO_ASSET_RETRY`（`MAX_ATTEMPTS` 3、`MIN_INTERVAL_MS` 5000）；音效在要播時補試，音樂另排一個計時器（`destroy` 會清），成功後換掉合成鋪底。`tests/AudioEngine.test.ts` 新增 6 則。
- **驗證**：B 線在工作樹跑 lint、`npm test`（1735 則）、build、knip、`windows.e2e.mjs --only=play`（99 PASS，1 FAIL 是工作樹字型 403 的已知環境問題）；指揮在合併結果上重跑 lint、test、build。
- **沒驗**：iOS Safari 真實兩指事件順序（只有 CDP 觸控模擬）；真實網路故障下的音訊；玩家按後撤技時挑到的敵人是不是玩家想射的那個；HANDOFF 的「身邊沒敵人時後撤指令掛約 4.7 秒」沒重現。
- **回退**：三個 commit 互不相依，各自 revert。

### EG. 2026-11-29 打光的玩法標示遮罩搬到 GL 遮罩串流（S3；A 線 Opus 5.5 子代理，分支 `feat/mask-stream-s3`，從 main `6744aac6` 開、中途合進 `22b4591f`；開案書 `docs/plans/gpu-vfx-mask.md` §5.2；ADR 0034；使用者 11-28「現代化」，輪班授權見 `.agent/shift/PROTOCOL.md`）
- **結論**：S3 收（`60c84981`＋`0be07c40`）。最後一張 Canvas 2D 遮罩（`infoCtx`）、它的上傳、`tag` 裡對它的重畫都刪掉；打光開啟時只剩世界與背景兩張畫布上傳。打光保真六張仍在門檻內（battle_frozen 0.007，和 S2 一樣），基準沒重錄；Canvas 2D 那組逐像素和 main 相同。`full − direct`（夾頁差）main 2.08／2.33 → S3 1.84／2.04（每次 S3 都比每次 main 低，平均少約 0.27 ms，和兩次 main 之間的差同量級）。S1 沒做（見 HANDOFF）。
- **做法**：
  - `MaskRecorder` 多記三種繪製：純色凸多邊形 `fill`（純白來源圖 `LIGHTING.MASK_SOLID` 貼在多邊形外框、裁成那個多邊形，和現在的裁切取交集；地塊基礎疊層的狀態底色、區域內側、地塊光都是六角 `fill`，開案書寫的「純色六角」就是這條，沒有另寫 instance 類型）；純色、miter 接角的封閉凸多邊形 `stroke`（每條邊一塊梯形：外緣與內緣反鋸齒，兩端接角的分角線乘 `HARD_EDGE` 成硬邊，相鄰兩塊不重疊；背水一戰的外框）；三參數 `drawImage`（原尺寸，棋座 `UnitShadowPainter.drawBase`；`MaskStream.addRecorded` 依貼圖尺寸補寬高）。不透明度＝`globalAlpha` × 顏色本身的 alpha。每次記錄起點的填色、描邊重設成 Canvas 2D 預設（`LIGHTING.MASK_DEFAULT_STYLE`，`hidePedestalsBehind` 沒設顏色）。漸層、圖樣、開放路徑、虛線、bevel 接角照舊計數不畫。
  - `MAX_CLIP_PLANES` 10 → 12：`hidePedestalsBehind` 是棋座矩形 `clip`（4）裡填地塊柱外形（`columnShape`，FLAT 是 8 邊）。
  - `LightingPass.tag`：OVERLAY op、地塊基礎疊層（`GridOverlays.drawOverlays`）、棋座（`PEDESTAL_INFO` 權重當記錄起點的不透明度）、`hidePedestalsBehind` 在記錄畫布上照原樣跑，進 g 通道；直立物挖洞一次記錄同時寫 r、g（`CUT_CHANNELS`，同一個 painter、同一個 `UNIT_COVERAGE`）；障礙物的加法疊層跟著進兩個通道，和 S2 時串流 r 與 `infoCtx` 各畫一次的結果相同（行為沒變，只是少跑一次 painter）。地塊 op 的疊層那一段在鋪設 `maskOnTile` 之前 flush（記錄不能巢狀）。著色器的玩法標示覆蓋率改讀 `tStream.g`，`tInfo`、`infoTex`、`TEX_INFO` 刪掉；遮罩尺寸改存 `maskW`／`maskH`。
  - `hidePedestalsBehind` 的記錄起點用 `source-over`、`clip` 之後才切 `destination-out`：lit-cost 的 `item_no_*cut` 靠「起始混合是 `destination-out`」認直立物挖洞。
  - lit-cost：新增 `mask_compare_info`（每幀照 S3 之前的畫法在 Canvas 2D 參考畫布畫玩法標示遮罩，和串流 g 比；在還有 `infoCtx` 的程式上改和 `infoCtx` 比，當校準）；`item_no_cut`／`item_no_info_cut`／`item_no_glow_cut` 改成丟掉或只留一個通道的挖洞記錄；`terrain_no_overlay` 改認記錄畫布；`no_upload` 每幀 2 張；`no_mask_upload`、`mask_upload_twice` 在 S3 之後丟錯（沒有 Canvas 遮罩可量）。`maskBad` 與 `vfx-strip` 的失敗計數排除新的 `infoBlits`（筆數，不是失敗）。
- **比對**（`node tools/ui-e2e/lit-cost.mjs --only mask_compare_info,mask_compare --tag s3-cmp`，外面包 `with-heavy.mjs --who=A`；凍結戰鬥三個 120 幀視窗；內部＝3×3 內兩張都平滑；遮罩像素 0～255）：
  - 校準（main 程式，參考對 `infoCtx`，`--tag s3-calib`）：內部最大差 1、差 > 8 的 0，邊上最大 8（16 px > 2）。參考畫布是 `willReadFrequently`（軟體點陣化），和 GPU 畫布有 ±1 的捨入。
  - S3 的 g 通道：**內部差 > 8 的像素三個視窗都是 0**，內部最大 4／4／6（差 > 2 的內部像素 19／5／49，120 幀合計）；邊上差 > 8 的 8626／3146／3406 px（120 幀合計），最大 57。差異圖（`out/lit-cost-s3-cmp-mask-compare-t448.png`、`-mask-peak-t255.png`）：最大單點在棋座外框的邊；內部的小差集中在縮圈預警格（柔光格）上，是 GL 線性取樣（沒有 mipmap）和 Canvas 2D 高品質縮小取樣的差。
  - 背水一戰（`fill`＋`stroke`）在真的瀏覽器裡（lit-cost 新的 `last_stand`：每個 OVERLAY op 都畫背水一戰六角；`--only mask_compare_info+last_stand --tag s3-laststand`）：`maskBad` 0（填色、描邊都記得下來），內部差 > 8 的 0、內部最大 6～8；邊上差 > 8 的每幀約 5,700 px、最大 119～138，差異圖（`out/lit-cost-s3-laststand-mask-peak-t155.png`）是整圈外框均勻的細線，接角沒有縫。原因是反鋸齒模型：外框只有約 1～3 個遮罩像素寬，Canvas 2D 算的是面積覆蓋率，串流取兩條邊反鋸齒的最小值，細於約 2 像素的線會一處偏厚、一處偏薄。背水一戰平常不會出現，沒修；要修就把描邊的覆蓋率改成「兩條邊的覆蓋率相加減 1」。
  - 同一次的 r 通道（`mask_compare`）：內部差 > 8 的 0／0／62，最大單點 180＝S2 記過的光束接縫（同一點、同一 tick），和 S2 一樣。
- **畫面**（`node tools/ui-e2e/lit-shots.mjs --walk 60 --out s3/shots-<名>`，main `6744aac6` 與分支 `60c84981` 同一個小時；逐像素 `out/s3/pxdiff.py`，最大通道差）：
  - 打光關六張：五張 0 差，ICE 最大 2（沒有差 > 2 的像素）。
  - 打光開六張：差 > 2 的 30～152 px、差 > 8 的 0～23 px、最大 6～15（ICE 152／23／15、battle_frozen 49／4／14）。
  - 走路連續格（60 幀、2000×1080）：差 > 2 的 981 px（0.045%）、差 > 8 的 95 px、最大 18；疊圖（`out/s3/diff/walk_overlay_crop.png`）看在棋座外框、地塊標示的六角邊與單位輪廓上，內部沒有。
  - 50 招奧義（`node tools/ui-e2e/vfx-strip.mjs --lit --skill <50 招> --out s3/strip`，同 EE 的清單；施法範圍格這類只在詠唱時出現的玩法標示也在裡面）：每一招 `nonBlit`、`badClip`、`badBlend`、`badState`、`unsupported`、`tempFailed` 全 0，`fxBlits` 1233 以上、`infoBlits` 30～3955，退出碼 0。
  - `npm run perf:guard`：Canvas 2D 那組 0.207／0.695／0.359／0.668／0.529／0.002（和 EE 記的 main 相同）；打光那組 VOID 0.001、FOREST 0.000、ICE 0.000、MAGMA 0.001、DESERT 0.000、battle_frozen 0.007，bad 都 0%：**基準不用重錄**。
- **成本**（`node tools/ui-e2e/lit-cost.mjs --paired --repeat 2 --only direct,no_overlay_tag,terrain_no_overlay --tag s3-<名>`，外面包 `with-heavy.mjs --who=A`；main 兩次在改程式之前、S3 兩次在合 main 之後；每次 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 …)`；`paired` 欄，括號 `pairedNoise`）：

  | 執行 | `full − direct` | `full` 頁平均 | `terrain_no_overlay` | `no_overlay_tag` |
  | :-- | --: | :-- | --: | --: |
  | main1（17:47） | 2.08 (0.05) | 7.86～8.05 | −0.11 (0.09) | +0.01 (0.13) |
  | main2（17:51） | 2.33 (0.12) | 7.95～8.12 | −0.19 (0.06) | −0.12 (0.09) |
  | S3 after1（18:16） | 1.84 (0.10) | 7.44～7.75 | −0.26 (0.11) | −0.16 (0.02) |
  | S3 after2（18:20） | 2.04 (0.04) | 7.56～7.63 | −0.18 (0.03) | +0.02 (0.09) |

  讀法：`full − direct` 每次 S3 都比每次 main 低（平均 2.21 → 1.94），差 0.27 比各列雜訊大、但和兩次 main 之間的差（0.25）同量級，判「不增加，可能少約 0.2～0.3」。時間是 `[heavy]` 占鎖的時刻；main 與 S3 沒有交替跑（main 兩次在前、S3 兩次在後半小時），S3 那兩次已含合進來的 main `22b4591f`（只動 `engine/game.ts` 兩行事件順序）。`full` 頁本身少約 0.4（同機、相隔半小時，不是夾頁）。`terrain_no_overlay`、`no_overlay_tag` 改後仍在 −0.26～+0.02：玩法標示的內容本來就只值 0.1～0.3（開案書 §2 的 0.29～0.39），S3 之後剩下的是 painter 在記錄畫布上重跑的 JS。
- **§5.4 的 S3 條件**（同上，`--only direct,no_overlay_tag+terrain_no_overlay+item_no_info_cut --tag s3-combo`，一次）：玩法標示遮罩整個拿掉（OVERLAY、地塊疊層、挖洞）只比 `full` 少 0.15（雜訊 0.21），**落在雜訊內**；同一次 `full − direct` 1.78 (0.16)。
- **閘門**：`npm run lint`、`npm test`（191 檔 1747 項）、`npm run knip`（第一次抓到 `colorAlpha` 多匯出，`0be07c40` 修）在最終 HEAD；`npm run build`（進入點 256.1／257.5 kB）、`npm run perf:guard`（兩組保真加效能護欄，`813e188f`）、`node tools/ui-e2e/runtime-smoke.mjs` PASS（0 page errors）、`node tools/ui-e2e/windows.e2e.mjs --only=play` 100 PASS、ALL PASSED（`0be07c40`）都在同一份引擎程式上（之後只動文件與 lit-cost 的 `last_stand`）。`e2e:ui` 沒跑。
- **沒驗的**：iPhone／WebKit（同 EE：記錄畫布覆寫 context 方法、instanced 繪製、`gl.ALPHA` 上傳）；背水一戰的外框（`stroke`）在真實戰鬥裡沒看過（凍結戰鬥與保真場景都沒有背水一戰，只用 `last_stand` 強制畫過，見上）；漸層或圖樣填色的玩法標示（目前沒有，會計數不畫）；context 遺失還原後的 g 通道。
- **回退**：`git revert 0be07c40 60c84981`（玩法標示遮罩回 Canvas 2D；lit-cost、vfx-strip 的對應改動跟著退）。

### EH. 2026-11-29 PLAY 剩下的小問題（B 線 Sonnet 5.5 子代理，分支 `fix/play-leftovers`，工作樹 `_wt_soak_hang`，從 main `6744aac6`；文件 `docs/plans/play-leftovers.md`；指揮合併時寫本節）

- **後撤 SELF 技身邊沒敵人時掛約 4.7 秒**：K1（11-25）之前的觀察，K1 起 `OrderCast` 的 SELF 分支直接放。同一份探針 K1 前六招起手 tick 107～164、現行全是 0；`tests/PlayerOrders.test.ts` 補「起手 ≤2 tick、60 tick 內退至少 1 格」（在 K1 前的樹上跑會紅）。
- **`CAST_CANCEL` 收尾（真缺陷，`8fe2a2ea`，改 Facade `engine/game.ts` 兩行順序）**：`tick` 開頭先 `flushQueued()`（玩家下令 → `cancelCast` 推 `CAST_CANCEL`），之後才清空 `events`，事件在結尾送出前就被洗掉，`VisualSystem` 的 `sequences.cancel` 與詠唱字收尾在戰鬥中從沒跑過。修法：清空移到 `flushQueued()` 之前。`tests/CastCancelCleanup.test.ts` 修前紅、修後綠；完整 `npm test` 沒有指紋或回放測試變動。連帶：戰鬥中 `PLACE_AGENT` 的 `SPAWN` 事件現在會送達（以前也被洗掉），沒看畫面。音效是一次性取樣，沒有殘留可修。
- **K2 之前錄的回放**：格式本來就有 `v` 與 `build`，`ReplayIO` 載入時算 `versionMismatch`、只在 console 警告；實測 K2 前錄的檔在現行重播 `identicalToRecording=false`。新增 `tests/ReplayIO.test.ts` 3 則；畫面提示與格式加 `rules` 欄位是提案，待使用者同意。
- **驗證**：B 線在工作樹跑 lint、`npm test`（1746 則）、build（256.1 kB）、knip、`runtime-smoke`、`windows.e2e.mjs --only=play`（99 PASS，1 FAIL 是工作樹字型 403）；指揮在合併結果上重跑 lint、test、build。
- **沒驗**：取消奧義詠唱後粒子是否真的不再爆開（只驗到事件送達、清除函式有跑）；暫停中下的指令那一 tick 的 `CAST_CANCEL` 仍會被清掉；戰鬥中放置單位的 `SPAWN` 畫面。
- **回退**：`8fe2a2ea` 可單獨 revert；其餘只有測試與文件。

### EJ. 2026-11-29 回放的規則版本與畫面提示（B 線 Sonnet 5.5 子代理，分支 `feat/replay-rules`，工作樹 `_wt_soak_hang`，從 main `22b4591f`；使用者 11-29 同意改回放格式；文件 `docs/plans/play-leftovers.md` §3；指揮合併時寫本節）

- **做法**：`ReplayFile.rules?`（選填），值是 `tools/balance/fingerprint.baseline.json` 去掉 CR 後的 sha1 前 12 碼，`vite.config.ts` 建置時算好、`define: __RULES_ID__` 注入（比照 `__BUILD_ID__`）。`exportReplay` 寫入；`isReplayFile` 接受沒有這欄的舊檔。`ReplayIO.check` 回傳 `versionMismatch`、`rulesMismatch`、`mayDiffer`：規則不同一定提示；沒有 `rules` 的舊檔視為規則未知，build 也不同才提示；規則相同、build 不同時靜默。提示是 `components/ui/ReplayNotice.tsx`（`React.lazy`，沿用 `FactionWarning` 的卡片樣式，英文「Recorded with older rules — playback may differ」，可關閉、不擋操作）。
- **限制**：規則改了卻沒重錄指紋基準時，`RULES_ID` 不變、不會提示；沒有自動閘門檢查（`npm test` 不比對基準檔）。只因工具佈陣、步長這類原因重錄基準也會讓所有舊回放被提示（誤報不漏報）。
- **效能基準回放**：`public/replays/bench-magma-20.json` 沒有 `rules`、build 是舊的，所以會提示；`perf-frames.mjs` 的 `replay_magma20` 場景載入後先按掉提示（卡片有 `backdrop-filter`）。這一行沒跑過 `perf:frames`；其他量測工具不用這份回放。
- **驗證**：`tests/ReplayIO.test.ts` 11 則（新增 8 則，修前 7 則紅）；e2e `runReplayNoticeSuite`（`--only=replay-notice`，五種組合、可視區、關閉、關掉後回放繼續）全過。B 線在工作樹跑 lint、`npm test`（1754 則）、build（256.4 kB）、knip；`--only=play` 另有 PLAY K4 偶發一項（單跑 iPhone 橫向那組過）與工作樹字型 403。指揮在合併結果上重跑 lint、test、build。
- **沒驗**：真的 K2 之前錄的回放的畫面；手機版面；`perf:frames` 的 `replay_magma20` 數字。
- **回退**：revert 本節的合併 commit；新欄位選填，舊檔照常載入。

### EK. 2026-11-29 文件對齊與清理（B 線 Opus 5.5 子代理，分支 `chore/docs-tidy`，工作樹 `_wt_soak_hang`，從 main `44468ce3`；使用者：「把落後文件補齊；整理專案，把沒用的剔除」）
- **補齊**：HANDOFF §1 打光段與工具清單、§2 只留還開著的（PLAY 操控、O 第 2／3／5／8 點、D、K）、§3 加今晚上線的六項；PROJECT_MAP 補打光模組、`releaseCanvas`、回放規則與新量測工具；DECISIONS 補單位受光收下、回放 `rules`；VFX_PIPELINE_MAP 加「打光開啟時」一節；白皮書、視覺路線圖補打光；BAKED_RENDERING_DESIGN 的「WebGL 絕對禁止」改成 ADR 0029 的界線；`backup/*` 分支在現行文件改成 `archive/*` 標籤（使用者 11-29 把分支轉成標籤）。HANDOFF §1「下一個節號」那條與 §2 O 第 1 點沒動（A 線 drape-hexclip 會改）。
- **刪掉**：`docs/BAKE_P2_AGENT_PROMPT.md`（規則搬進 BAKED_RENDERING_DESIGN §4.2）、`docs/plans/oncast-motion-decoupling.md`（已完成，DN）。HANDOFF D 的「Pages 部署」那條：拆 job 後 11-24～11-29 push 33 次第一次就成功（`gh run list --workflow deploy.yml --limit 40`），照它自己寫的條件刪掉。
- **補記（原本只寫在 HANDOFF §2 O 第 5 點）**：打光那組保真基準 11-29 重錄（`765d449c`，直接在 main 上、接在 unit-light 合併 `5a6174fe` 之後）：12a、vfx-fix、unit-light 之後；重錄前照 `docs/plans/fidelity-text.md` §7 白天驗證（主顯示器 DISPLAY1；加文字旗標白天對半夜 0 差，ICE 7～15 px 雜訊；不加旗標白天對舊基準 0 差，凌晨的文字漂移是螢幕休眠時主顯示器換成內顯）；Canvas 2D 那組沒重錄（battle_frozen 在旗標下 0.002）；重錄後 `perf:guard` 全過。差異圖在工作樹 `_wt_lit_plan` 的 `tools/ui-e2e/out/rebase-lit/`（不進版控）。
- **閘門**（工作樹，HEAD 在文件 commit 之前）：`npm run lint`、`npm run knip`、`npm run build`（進入點 256.4／257.5 kB）、`npm test`（191 檔 1755 項）都 exit 0。不動程式，沒跑 e2e、perf。
- **回退**：revert 本分支的 commit（只有文件）。

### EM. 2026-11-30 新渲染器第 1 步：地基（主席 Fable 5.2，分支 `feat/r3d-foundation`，從 main `e3ca6ba6`；開案書 `docs/plans/render-arch.md` §5.1 第 1 步，ADR 0037、0038）

- **做了什麼**：網址帶 `?r3d=1` 時，世界由 `engine/render3d/Render3D` 畫在主畫布下面的 GL 畫布，主畫布清成透明、只畫疊層與 HUD；沒帶旗標時走原本的 `RenderPipeline`，行為不變。現在 3D 場景裡只有單色的受光參考地塊（一個 `InstancedMesh`，讀真實地圖的格與高度）加主光陰影；單位、特效、障礙物還沒接。
- **座標（K1、K2）**：`engine/render3d/WorldSpace.ts` 是唯一的轉接；1 個場景單位＝`HEX_SIZE` 像素，相機仰角＝`asin(ISO_SCALE_Y)`，都是導出值（`constants/render3d.ts`）。規格寫進 `RenderSpec` §15。震動位移收成 `CameraSystem.getViewCenter` 一個出口，`applyTransform` 與 3D 相機都讀它。
- **新舊共用**：`RenderPipeline` 抽出三個公開方法 `prepareWorld`（建 `UnitFrame` 與 `RenderList`，不畫）、`drawOverlays`、`drawBlackout`；舊的 `draw` 改成呼叫它們。`Render3D` 用同一份，不另建。
- **搬進來的**：試作頁的 `WebGLRenderer` 後端與後製（泛光、AgX、4 倍多重取樣、半浮點）、半球光＋主光＋補光、貼圖上傳計數。`WebGPURenderer` 留在試作頁；點光池等第 6 步。
- **畫布怎麼疊**：`GameCanvas` 在新渲染器下外層是 grid，主畫布與 GL 宿主同一格、主畫布有定位，所以宿主在下面；不用 z-index（第一版用 `-z-10` 被 `tests/UIBoundary.test.ts` 擋下，而且 `isolate` 會把勝利畫面的層級關住）。
- **守門**：`tests/WorldSpace.test.ts`（400 組隨機取樣對 `applyTransform`＋`getIsoVisualY`，含震動、兩種六角排列、四種畫布尺寸；另驗深度順序）、`tests/Render3DContract.test.ts`（three 只在 `engine/render3d/`、試作頁、工具 import；座標換算只在 `WorldSpace`；不以畫布當貼圖來源；開關那一側不 import three）、`tests/LayerBoundary.test.ts` 把 `engine/render3d/` 列為表現端。
- **實跑**（`node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`，RTX 4070）：`__R3D__` active、GL 幀數 240 → 1202、19 個 draw call、緩衝 1280×720 半浮點、畫布來源上傳載入 0／穩態 0、模擬 context 遺失後還原 1 次並繼續畫；對位頁（裝置像素比 2、縮放 1.37、視窗 901×633）7 顆標記最大差 0.047 邏輯像素（容許 0.5）。對位檢查先用錯的做法驗過：把 GL 畫布故意拉寬 4 像素會判紅（3.77 像素）。預設路徑的 `runtime-smoke` 也過。同一頁再驗三次都過：視窗縮到 641×455（緩衝 1282×910）、放大到 1103×771（緩衝 2206×1542）、模擬 context 遺失並還原之後，最大差都是 0.029 像素；還原後標記畫得出來，畫面不是黑的。截圖時只留 GL 畫布可見（放大視窗後播放列浮在畫面中間，會蓋住標記）。
- **舊管線的保真**（`npm run perf:guard`，定稿後重跑，RTX 4070）：Canvas 2D 六張 meanAbsDiff 0.207／0.695／0.359／0.668／0.529／0.002（門檻 0.8），打光六張 0.001／0.000／0.000／0.001／0.000／0.007（門檻 0.01），效能對照全過。**同一天、同一張顯示卡在 main（`e3ca6ba6`）各跑一次 `perf:fidelity` 與 `perf:fidelity:lit`：十二張的 meanAbsDiff、badPixelPct、未對齊的 strict 平均（到小數四位）和分支逐項相同。**沒有做同一次執行內的逐像素 A/B。
- **iPhone 基本驗證**（`npm run ios:sim`，`index.html?r3d=1&mute`）：全綠；穩態畫布上傳 0 次／1493 幀、貼圖記帳 84.4 MB、畫布記帳 75.3 MB 661 張（舊 store 仍在模組載入時建畫布，還沒清）、內顯平均 124 FPS、WebKit 0 錯誤。場景只有地塊，這個幀率不代表之後。
- **閘門**：`npm run lint`、`npm test`（193 檔 1765 項）、`npm run knip`、`npm run build`（進入點 255.9／257.5 kB，main 同次量 255.4；three.js 不在首頁預載）。`e2e:ui` 沒跑（預設路徑的 DOM 與 class 沒變，只多一個條件式）。
- **看得到、沒做**：影子邊緣有階梯（陰影相機包整個戰場、1024²）；地塊沒有漂浮、崩塌、轉場落下與各地形配色（第 2 步）。清單在 `docs/plans/render-arch/ARCHITECTURE.md` §11。
- **順帶看到、沒動**：`GameCanvas` 的放置預覽與拖曳疊圖在 `renderer.draw` 之後又 `ctx.scale(dpr, dpr)` 一次，而舊管線結束時主畫布的變換還留著一次 dpr；裝置像素比不是 1 時位置可能偏（讀碼推論，沒實測）。
- **稽核書點到、這一步就收掉的**（`docs/plans/walls-audit-recommendations.md` A1、A2.3）：上傳計數器整頁只裝一次（重複建立不會把 WebGL 的 prototype 包兩層）；預算測試只掃已追蹤的檔，所以新檔先 `git add` 再跑過一次 `npm test`。
- **回退**：revert 本節的 commit；新渲染器整個在旗標後面，`RenderPipeline` 的抽段與 `getViewCenter` 是等價重排。

### EN. 2026-11-30 新渲染器第 2 步：地形（主席 Fable 5.2，分支 `feat/r3d-terrain`，從 main `376a4e51`；開案書 `docs/plans/render-arch.md` §5.1 第 2 步，稽核計劃 `docs/plans/walls-audit-response.md` A2.1）

- **做了什麼**：`?r3d=1` 下真實地圖的地塊有五個地形的配色、漂浮、崩塌、轉場落下。兩個 commit：`d6ef9d89`（A2.1）、`a3451835`（群系表與工具）。沒帶旗標的預設路徑不變。
- **A2.1（地塊讀 TERRAIN op）**：`TerrainMesh` 不再讀 `engine.getTerrainHeight`，每根柱子對應 `RenderPipeline.worldOps`（新開的唯讀介面）裡的一個 TERRAIN op；`WorldSpace.fromTileOp` 把 `op.ty − 格心 py` 的螢幕位移（轉場、漂浮、崩塌掉落）全部換成高度，地面位置不動，所以頂面投回螢幕＝`(op.tx, op.ty − op.th)`，和 `TerrainRenderer` 畫的同一點、同一個時間點。op 夠用，沒有另外公開繪製用高度。柱子是剛體（柱深＝`op.th`＋`R3D_TILE.BASE_DEPTH`）；崩塌淡出規則集中成 `RenderList.terrainFallFade`，舊管線當 alpha、新渲染器當亮度（instance 沒有逐根的不透明度），到 0 不畫。沒有新增 `floatBobAt`／`isFloatingBiome` 的呼叫端；`engine/render3d/` 進了 `CoordinateProtocol` 的 `VISUAL_SCOPE`；`Render3DContract` 加一條「不查地形高度」。`RenderSpec` §15 加「地塊」。
- **群系表**：`constants/render3d.ts` 的 `R3D_BIOMES`，五個 `textureType` 各一列（背景、半球光、主光、補光、霧、曝光、地塊頂面與側面底色、每格亮度雜訊），取代暫定的 `R3D_LOOK`。唯一的套用點 `engine/render3d/lighting/BiomeLook`：照 `engine.currentScene.textureType` 套到背景、線性霧、三盞光、曝光、地塊材質，換地形時整組內插 0.5 秒。方向照開案書 §2.1「黃昏的桌上模型」：環境光偏冷壓低、主光偏暖、背景近黑。地塊加了頂面外圈的倒角（當格線）、頂面與側面分兩個材質、每格固定的亮度雜訊；柱深 3.5 → 2.4。
- **配色怎麼定的**：主席看 `npm run r3d:shots` 的對照板調了三輪（第一輪冰原太亮、熔岩太暗；第二輪熔岩太橘和沙漠太像、陰影處的藍太飽和；第三輪收下）。只有地塊、沒有單位與特效時定的，第 6 步重看。
- **量到的**（`npm run r3d:shots`，1600×900、DPR 1、RTX 4070，12×8 的隨機地圖 169 格；頂面中心 7×7 像素的 Rec.709 亮度，0～255）：VOID 63.7、FOREST 70.3、ICE 91.9、MAGMA 53.5、DESERT 80.1（舊管線的地塊亮度預算是 45～90）。漂浮：戰鬥時間前進 1 秒，VOID、MAGMA 有像素變動，FOREST、ICE、DESERT 逐像素相同。每張圖畫的柱數＝地圖格數（169），21 個 draw call，穩態畫布上傳 0。地圖每次執行不一樣（鏡頭縮放 0.78～0.89），亮度數字跨次會差幾點。
- **新工具**：`npm run r3d:shots`（`tools/ui-e2e/r3d-shots.mjs`）：五個地形各拍合成與只有 GL 兩張、量頂面亮度；轉場（暫時蓋掉 `matchFlow.transition`，進場退場各 3 張）與崩塌（前排六格各給一個掉落深度）只拍圖給人看；上面的檢查不過就退出碼 1。
- **順帶修的量測工具**：`runtime-smoke --query=r3d=1` 的對位檢查偶發紅（某次 3.449 px）：高低差讓兩顆標記在畫面上靠到一顆落進另一顆的搜尋框，重心被拉偏。改成選標記時要求畫面上的點彼此隔開（搜尋框半邊長的 1.6 倍），容許值 0.5 px 與顏色門檻都沒動；失敗時印出每顆的偏差。修後連跑 3 次都是 0.047 px。
- **實跑**（都在主資料夾、RTX 4070）：`runtime-smoke --query=r3d=1`（active、對位 0.047 px、context 遺失還原、穩態畫布上傳 0）與不帶旗標的 `runtime-smoke` 過。`npm run perf:guard`：Canvas 2D 六張 meanAbsDiff 0.207／0.695／0.359／0.668／0.529／0.002（門檻 0.8，和 EM 那次同值），打光六張 0.001／0.000／0.000／0.001／0.000／0.007（門檻 0.01），效能對照過。`npm run ios:sim`（`index.html?r3d=1&mute`）：全綠；穩態畫布上傳 0 次／1459 幀、貼圖記帳 84.4 MB、內顯平均 121.6 FPS、WebKit 0 錯誤 132 幀。畫布記帳 140.2 MB 524 張（EM 那次 75.3 MB 661 張）：這些是舊 store 在模組載入與抽陣容時建的畫布，新渲染器沒有建畫布（契約測試擋），差在哪沒查。警告一則：用到裝置設定檔沒有的擴充 `OES_texture_float_linear`、`WEBGL_multisampled_render_to_texture`（EM 那次有沒有這則沒記）。
- **閘門**：`npm run lint`、`npm test`（195 檔 1776 項）、`npm run knip`、`npm run build`（進入點 255.9／257.5 kB，沒變）。新測試：`tests/Render3DTerrain.test.ts`（頂面投到 Canvas 2D 的同一點、剛體、崩塌淡出、0 根、戰場範圍）、`tests/Render3DBiome.test.ts`（每個地形一列、每個欄位都送出去、內插、頂面受光亮度不超過泛光門檻的 0.6）、`WorldSpace.test` 加 `fromTileOp` 的 400 組取樣。
- **誰做的**：開案時打算把「`TerrainMesh` 改讀 op」與截圖工具派給 agy Neon；實際上前者只有三十幾行、後者是調配色當下就要用的，兩者都接在主席寫好的紅色驗收後面，主席自己做了，沒有派工（Gemini 池 5 小時窗當時剩 31.8%，接近偏低線）。
- **看得到、沒做**：3D 地塊沒有貼圖、地表細節、液面、崖邊亮邊、島嶼底座的鐘形深度；背景只有單色（舊的星河、極光、環境粒子不畫）；崩塌中的格是變暗不是變透明；霧跟著鏡頭走、不是高度霧；陰影處的頂面只吃半球光，顏色偏冷偏飽和；影子邊緣的階梯（EM 就有）。清單在 `docs/plans/render-arch/ARCHITECTURE.md` §8、§11 第 5 點。
- **真的換場實跑過一次，抓到並修掉一個看得見的錯**（展示模式、時間 4 倍，等到 OUT→IN 而且換了地形，逐幀記轉場、黑幕、場景地形、套用的地形與內插進度、柱數）：換場發生在 IN 的第一幀（黑幕 0.95），外觀從那一幀開始內插 0.5 秒，但黑幕 0.3 秒就退完、新地圖的地塊從 T＝0.10 就升上來，所以有 23 幀（約 0.4 秒）看得到新地圖帶著上一個地形的顏色。修法：轉場中（`matchFlow.transition` 不是 IDLE）換地形直接套用，不內插（`BiomeLook.update` 的第三個參數；`tests/Render3DBiome` 加一則）。修後同一支探針：看得到世界的幀裡套用的地形≠場景地形 0 幀、還在內插 0 幀，頁面錯誤 0；主席看了 IN 開頭的三張截圖，熔岩的地塊以熔岩的顏色升上來。編輯器裡直接換場景（沒有轉場）仍內插 0.5 秒。
- **沒驗**：真的縮圈崩塌在 `?r3d=1` 下的連續畫面（工具是把狀態塞進去拍靜止圖）；編輯器換場景時 0.5 秒內插的畫面（只有單元測試）；POINTY 排列的地圖；使用者還沒看過圖。圖存在 `docs/plans/render-arch/terrain/`。
- **收尾審查與盲評（同一天，第三個程式 commit）**：
  - **diff 審查**（`reviewer` 子代理，Sonnet）找到一個真的缺陷，是主席這一步自己造成的：`runtime-smoke` 對位檢查裡加的診斷行插在 `if` 與 `else if` 之間，把「偏差超過容許值就判紅」那個分支變成死碼（之前三次 0.047 px 的數值是真的，但檢查已經擋不住錯位）。已修成同一個區塊裡先判紅再印診斷；反向驗證：把容許值暫時改成 0.01，退出碼 1 並列出失敗，還原 0.5 後通過。其餘照修：倒角的法線改用單位柱裡的斜度（原本比實際斜度陡，高台更明顯）；`r3d:shots` 判斷漂浮地形改問 `VisualMath.isFloatingBiome`（原本工具裡另列一份）；霧的濃度是 0 時拿掉霧，不把遠端設成無限遠；每格亮度雜訊的說明改成實情（整根柱子一起）。審查確認沒問題的：舊管線的三處改動是等價搬移、測試只加嚴、`fromTileOp` 的公式。
  - **盲評**（開案書 §2.3 的評分表裡只有地塊時評得了的五項；對照板 `docs/plans/render-arch/terrain/board_step2_current_new_cinderwatch.jpg`：現況的打光基準｜新渲染器｜Cinderwatch，評審不知道哪一欄是新的；每輪兩位，`reviewer` 子代理加 Codex `gpt-6.2-sol`／medium，使用者 11-30 經指揮轉達「codex 可以當視覺驗收用」）。第一輪：兩位都判新版在「找指定格」「體積與材質」多數地形較差，一位另判森林、沙漠的調子太亮太飽和、熔岩和沙漠太像。照意見改了一輪：格線（頂面外圈的倒角）自己一個材質與顏色，群系表加 `tileRim`、`rimGlow`（虛空藍、冰原霜白、熔岩橘會自己發一點光，森林與沙漠是比頂面亮的同色系）；頂面中心亮、邊上暗；每格雜訊加大；森林、沙漠、冰原頂面壓暗，熔岩頂面改炭灰。第二輪：「找指定格」兩位都給新版 2 分（現況 1 分，沙漠一位給 1），「看出高低差」新版不低於現況；仍判較差的是「體積與材質」（Codex：森林、冰原、熔岩、沙漠四格；另一位：熔岩一格）與沙漠的「整體調子」（一位）。兩位的理由相同：頂面是素色，沒有冰裂、熔岩裂紋、沙粒。取低分算，這一項沒過；兩輪做完照指揮的規則記下來繼續。第二輪之後只再做評審點名的小調整（熔岩格線的光 0.5 → 0.3，冰原、沙漠頂面再壓一階），沒有再評。
  - **留給第 6 步的**（評審具體寫的下一步）：頂面要有材質（貼圖或程序紋理：熔岩的暗紅裂隙微光、冰的霜邊、沙岩側壁的沉積層、森林頂面下露一窄帶土）；高低交界的接觸暗部（崖腳一條窄暗帶）；虛空與冰原同是冷色、縮小後最像。
  - **最後的數字**（`npm run r3d:shots`，條件同上）：頂面亮度 VOID 57.9、FOREST 65.4、ICE 90.2、MAGMA 44.1、DESERT 82.9；23 個 draw call（多了格線那個材質）。圖：`docs/plans/render-arch/terrain/sheet_step2_five_biomes_and_transition.jpg`（五個地形與一張進場轉場）、`collapse_step2.png`（前排六格崩塌中）。
  - **重跑的閘門**：lint、`npm test`（195 檔 1776 項）、knip、build（255.9／257.5 kB）、兩種 `runtime-smoke`、`r3d:shots`、`ios:sim`（全綠；畫布記帳這次 68.2 MB 483 張，上次 140.2 MB：隨抽到的陣容變，確認不是這一步的東西）。`perf:guard` 沒重跑：第一次跑完之後沒有再動舊管線會執行到的程式。中間有一次 `npm test` 紅在 `AgentRunner` 的時序測試（METHODOLOGY §6 記的那個），單獨重跑通過；那次的文件 commit 是用 `&&` 接在篩過的輸出後面，所以紅的時候照樣提交了（METHODOLOGY §4 第 15 條又犯一次，內容只有文件）。
- **回退**：revert 本節的 commit（三個程式、兩個文件）；新渲染器整個在旗標後面。`RenderDispatcher` 改讀 `terrainFallFade` 是等價搬移（保真十二張和 EM 同值）。

### EO. 2026-11-30 新渲染器第 3 步：單位（主席 Fable 5.2，分支 `feat/r3d-units`，接在 `feat/r3d-terrain` 之後；開案書 `docs/plans/render-arch.md` §5.1 第 3 步）

- **先做的事**：指揮彙整的 `integ/overnight`（韁繩、文件、邏輯、介面與音訊四條線）併進 `feat/r3d-terrain`（`a91db1e3`，自動合併無衝突），併完 lint、knip、build、`npm test`、兩種 `runtime-smoke`、`r3d:shots` 都過，才從它開 `feat/r3d-units`。
- **做了什麼**：`?r3d=1` 下每隻單位是一個套皮膚的 3D 模型：依陣營、職業載入，位置與高度讀 `UnitFrame`，六種動作（待機、走路、攻擊、施法、受擊、死亡）、面向、跳躍與擊飛、死亡倒下淡出下沉、掉出場外淡出、受擊閃白、真的陰影。三個 commit：`7884fe87`（契約與驗收）、`9e4fed11`（實作）、`b73bce56`（審查修正）。沒帶旗標的預設路徑畫面不變。
- **接法（為什麼這樣接）**：
  - **位置**：`WorldSpace.fromUnitFrame`，和地塊的 `fromTileOp` 共用 `fromDrawn`（畫的 Y 與地面點的差全部算成高度）。單位站在格心時和那格 TERRAIN op 的頂面是同一個場景點，轉場落下與漂浮時跟著地塊動，沒有第二份換算。
  - **姿勢**：`UnitPose.computeUnitPose` 每幀由模擬狀態與戰鬥時間導出，clip 的時間直接設定再求值，不累加真實時間、不做交叉淡入。試作頁是用 mixer 累加加輪播，那樣暫停、倍速、seek、回放會和模擬脫鉤，所以沒照搬。
  - **動作判定只有一份**：從 `selectSpriteFrame` 抽出 `selectUnitAnim`（哪個動作＋動作自帶的進度），精靈選格只把它換成格。這動到舊管線：用 20000 組隨機單位狀態比對抽出前後的選格輸出逐項相同（六種動作都抽到），`perf:guard` 十二張保真在門檻內。
  - **型錄**：`data/units/appearance/unitModels.ts`（陣營、職業、體型 → 檔；動作 → clip）。動作表是 `tools/assets/blender/role_cfg.py` 的鏡像，`tests/UnitModelCatalog.test.ts` 逐項比對並打開每個 glb 驗 clip 存在。
  - **大小**：模型縮放＝精靈的頭頂高度（`projectionHeadHeight`）÷ `R3D_UNIT.MODEL_HEAD_TOP`（2.2，量十個皮膚檔的頭頂得到的），沒有沿用試作頁的 0.62；血條錨點與點選身體框由同一個頭頂高度導出，截圖上血條在頭頂正上方。
  - **上傳記帳**：模型比第一幀晚到。`UploadCounter` 加載入窗（`beginLoad`／`endLoad`），圖集在窗內由 `Backend.uploadTexture` 立刻上傳，算載入；`runtime-smoke` 的穩態上傳仍要求 0。
- **§6 那張表**：本體相關的列在這一步定了，其餘標「第 4 步」或「未做」，全文在 `docs/plans/render-arch/ARCHITECTURE.md` §6。這一步之後還看不到的：棋座、核心寶石、狀態外觀（含變羊、冰凍）、殘影、剪影、特效與障礙物；純繪製的小動態（出生下落、待機浮動、高速前傾、奧義脈動、受擊位移、暈眩搖晃）沒帶過來。
- **誰做的**：主席做契約與驗收（座標函式、姿勢、型錄、共用動作判定、載入窗、紅色測試 15 項、`runtime-smoke` 第 8 項、派工單）；場景層 `UnitLayer`、合併 `UnitMerge`、載入 `UnitModelStore` 與接進 `Render3D` 派 agy `gemini-4-neon-high`（獨立 clone `C:\Git\_wt_r3d_units`），一次過：7 分 02 秒、輸入 18.2 萬／輸出 3.4 萬 token、沒有被拒的指令，只動了允許的四個檔，測試與驗收工具沒被改。主席審 diff 後補兩處（型錄查不到職業的檔算載入失敗、載入失敗留一行警告）。
- **審查**（reviewer 子代理，Sonnet／high，審 `a91db1e3..9e4fed11`）：`selectSpriteFrame` 抽出前後逐行比對沒有不等價的輸入；座標與正負號對過舊 painter。確認的缺陷都在 `UnitLayer`，已修並各補一個測試（在修正前的程式上是紅的）：
  - 移除單位時沒釋放每隻複製出來的骨架（骨頭貼圖只有 `Skeleton.dispose` 會放），每次重開、每次放逐都漏一張。
  - `transparent` 切換時沒設 `needsUpdate`。**實跑和審查的推論不一樣**：探針先讓單位活著畫、再進淡出，拍不透明度 1／0.5／0.1 三張和空場比，修正前後差異量都是 1.00／0.53／0.16，淡出本來就看得到。原因是模型材質是雙面的，three 在雙面透明的路徑會自己重編。修正仍然留著，讓單面材質也成立。
  - 沒併的零件會被換成圖集材質：改成只換原型材質的網格（現在十個檔沒併的零件都是 0）。
- **審查提到、沒改的**：
  - 這一幀不畫的單位（放逐中）直接從場景拿掉，回來時重新複製一份（放逐不是每幀的事，修了骨架釋放後不漏）。
  - 面向經 `selectSpriteDirection`，它自己記著上次換向的時間（南北向 120 ms 的滯後）：seek 之後的頭 120 ms 面向可能和連續播到那裡時不同，精靈也是這樣。`UnitPose` 的檔頭照實寫了。
  - 施法時間為 0 的技能會讓進度是 NaN、傳進骨架（舊管線同樣會拿到 NaN 的格）；資料裡最小的施法時間是 0.2，沒有證據，不加保護。
  - 型錄是動作表的第三份（`role_cfg.py`、試作頁 `proto3d/unitCatalog.ts`、這份）：這份有測試對著 Python 那份與 glb；試作頁那份是凍結頁的，隨試作頁刪除。
- **量到的**（主資料夾）：
  - `runtime-smoke --query=r3d=1`：10 隻、每隻 1 個網格、沒併的零件 0、腳底對位 0.000 px（context 遺失還原後也是）、圖集上傳 loading 10／steady 0、43 個 draw call、約 11.2 萬個三角形。**反向驗證**：把模型抬高 5 px，第 8 項判紅（6.850 px＝5 × 縮放 1.37）。
  - `r3d:shots`：兩陣營各五個職業十隻都畫；戰鬥時間不動時連拍兩張 0 像素變動，往前 0.37 秒有 5.9 萬像素變動。
  - `ios:sim`（`index.html?r3d=1&mute`，在 `b73bce56` 的 build 上）：全綠；穩態畫布上傳 0 次／1535 幀、貼圖記帳 137.8 MB（上限 192）、畫布記帳 70.1 MB 570 張、內顯平均 127.9 FPS、WebKit 0 錯誤。貼圖記帳隨抽到的陣容變：前一次（`9e4fed11`）是 111.2 MB；第 1 步只有地塊時 84.4 MB，十個模型變體的圖集全載入約多 53 MiB，所以 138 左右就是單位這一項的上限。離 192 的上限剩約 54 MB，第 4 步的零件圖要算進這個餘額。 有一則警告（用到設定檔沒有的擴充 `OES_texture_float_linear`、`WEBGL_multisampled_render_to_texture`，不判紅）：這兩個是 three 的 `WebGLExtensions.init` 一律探詢的，第 1 步就有，不是單位新依賴的。
  - context 還原後的上傳記帳（`runtime-smoke` 新加的斷言）：還原後圖集重傳 10 次算在還原，穩態仍是 0。
  - **移動中的連續畫面**（臨時探針 `tools/ui-e2e/out/_r3d_units_motion_probe.mjs`，不進版控）：沙漠、擲骰的陣容、開打 2.7～5.3 秒固定鏡頭每 150 ms 連拍 10 張，主席看了其中一張原尺寸與整張縮圖：單位站在格面上、血條在頭頂、有倒下的屍體與攻擊姿勢，沒看到 T-pose 或浮空。逐幀數字：沒載好 0、腳底到血條錨點的距離固定 141～142 px（＝頭頂高度 59＋血條間距 24，乘縮放 1.7）、10 幀裡面向翻了 1 次。展示模式跑到一次真的換場（沙漠 → 冰原，四倍速）：整場最多 9 具屍體、0 頁面錯誤、每一幀 op 數＝畫的＋沒載好的＋不畫的；換場時場上本來就沒有單位（新陣容在轉場結束後才出現，18 隻第一幀就全部畫了），所以「單位跟著地塊升降」只有單元測試驗過，實跑沒有遇到。
  - `perf:guard`（在 `7884fe87` 上，RTX 4070）：Canvas 2D 六張 0.207／0.695／0.359／0.668／0.529／0.002（和 EM、EN 同值），打光六張最大 0.007，效能對照過。之後的兩個 commit 只動 `engine/render3d/`、測試與工具，沒重跑。
- **閘門**（`b73bce56`）：lint、knip、build（進入點 255.9／257.5 kB）、`npm test`（211 檔 1874 項，全過）、兩種 `runtime-smoke`、`r3d:shots`。新測試：`tests/Render3DUnitPose.test.ts`（13）、`tests/Render3DUnits.test.ts`（18）、`tests/UnitModelCatalog.test.ts`（6）。
- **圖**：`docs/plans/render-arch/units/units_lineup_step3.jpg`（十個陣營職業）、`units_battle_step3.jpg`（開打 3.5 秒；單位身上疊著的深色圓盤是 HUD 的圓形詠唱量表 `GaugePainter`，本來就有，鏡頭拉到 2.4 倍所以很大）。材質是能看的預設（卡通色帶三階加最低受光），照指揮的安排沒做盲評，外觀定調等使用者看過第 2、3 步的圖。
- **沒驗、看得到的**：
  - 截圖只看了森林一個地形、桌機；女性體型、三個以上陣營的換色、變羊中的單位只有計數或沒看。
  - 淡出中的屍體影子不跟著變淡，淡完那一刻影子才消失。
  - 轉向是瞬間的（四個方向之間跳 90 度）。
  - 模型第一次出現時的著色器編譯與十個檔（約 21 MB）的下載沒量；載入中的單位那幾幀看不到（探針的 pending）。
  - context 還原後才第一次出現的模型變體，圖集重傳會被算成穩態上傳。
  - 擊飛、跳躍、掉出場外、有單位在場時的轉場，這幾種的畫面沒有逐一看到（連拍那 10 張裡沒有刻意觸發）；屍體淡出看了三張。
- **回退**：revert 本節的三個 commit；`selectUnitAnim` 的抽出是等價改寫，要單獨留著也可以。新渲染器整個在旗標後面。獨立 clone `C:\Git\_wt_r3d_units`（含 agy 的報告 `docs/R3D_UNITS_REPORT.md`）還在，確認不需要後可以整個刪掉（裡面的 `node_modules` 是實體複製，不是 junction）。

### EP. 2026-11-30 稽核書的四條非渲染線：韁繩 H、文件 D、邏輯 L、介面與音訊 U（各線是 Sonnet 5.5 子工作階段，指揮 Fable 5.2 彙整在分支 `integ/overnight`，使用者 11-30 早上同意後合併進 `main`；稽核書 `docs/plans/walls-audit-recommendations.md`，計劃 `docs/plans/walls-audit-response.md` §3；指揮寫本節）
- **H 韁繩**（8 個 commit，`a4a6fb5e`～`c4b8ed6b`）：hook 的渲染路徑補 `engine/render3d/`、新渲染器另有驗證提醒、npm 安裝規則改看 `node_modules` 是不是真的 junction；預算與雜湊測試改掃含未追蹤檔；常數快照退役（`ConstantsBarrel` 改驗轉發檔只轉發、沒有重名匯出）；預算檔清殘骸並收緊；派工範本補兩條固定條款；`.codex` 預設模型對齊派工表；agy 允許清單補 `audit:ui -- all`。
- **D 文件**（3 個 commit，`0e6bf48f`、`bc534bff`、`b207fe44`）：核心文件、六個方框檔頭、落後的行內註解對齊現在的程式；程式面只刪一個空的 `if`。
- **L 邏輯**（12 個 commit，`21f76905`～`d42f6763`；指紋基準只重錄一次，`9560483e`）：C2.1 開戰、重開、清盤時重置戰鬥系統（落下中的奧義、投射物）；C2.2 驅散與清洗走和到期相同的附屬狀態清理；C2.3 恐懼逃離施加恐懼的人，不再借用嘲諷來源；C2.4 持續傷害記擊殺歸屬，致死當下進死亡流程，那一 tick 不再回血、行動；C2.5 致死的一擊（含斬殺）之後不再對目標套控制與位移；C2.6 機動槽的追擊退路不再吞掉出手，中斷詠唱照 `HazardRisk` 判危害；C1 #4 突進起跳改呼叫 `PhysicsEngine` 的 API；C1 #5 假物件池換成工廠函式 `createGameEvent`（`pushEvent` 不再漏 `side`、`crit`）；C2.13 前半（天降奧義的落下資料移到 `ULT_FALL`）；C2.8 只刪走不到的死者分支。藍方勝率 51.0% → 50.9%（L 線回報的數字，指揮沒重量）。
- **U 介面與音訊**（17 個 commit，`f7f950bb`～`752da657`）：C2.12 音訊（存活人數、左右聲像、重複觸發的音效；音訊設定視窗改走 selector 與指令，儲存只留一個寫手）；C2.10 音訊那一半（回放快轉不播 UI 音效）；C2.11 React（視窗動作與指令物件的參考在重繪之間穩定、展示模式首屏不下載播放列的區塊、關著的工具視窗不掛監聽、selector 快取以引擎為鍵、技能列不再每次掃目標單位；「播放列第一次露面才掛上」做了又撤回）；C1 #6（UI 稽核掃到 `components` 的 `.ts` 與 `data/ui/labels`、加 `cjk-title` 規則、三處中文標題改大寫英文）。
- **驗證**：整合後在 `integ/overnight`（`e4a01f72`）跑 lint、`npm test` 206 檔 1825 項、knip、build 進入點 255.7／257.5 kB、`balance:fingerprint` 與新基準一致、`npm run audit:ui -- all` 0 違規。L、U 的 diff 各由 Sonnet `reviewer` 子代理複核；H 的 hook diff 與 D 由指揮讀過。併進渲染分支後指揮在 `feat/r3d-units`（`cfa56db3`）重跑：lint、`npm test` 211 檔 1874 項、build 進入點 255.9／257.5 kB、`runtime-smoke`（帶與不帶 `r3d=1`）、`perf:guard`（兩組保真與效能護欄）都過。完整 `e2e:ui` 跑兩次：第一次和文件測試同時跑，紅 5 項；單獨重跑 377 過、1 紅（`touchmove` 的主控台訊息，11-29 在 `main` 上就有）。knip 過，`balance:fingerprint` 三種模式各 60 場全部相同。
- **行為會變、等使用者看的**：持續傷害每一跳都把「最後打我的人」改成下毒者（中毒時「被打回頭」找下毒者）；小場面第一個人倒下就進緊張曲；重設後不再播開戰音效。
- **沒做與已知缺口**：列在 HANDOFF §2 0b。
- **回退**：各線的 commit 可以單獨 revert；L 線的行為修正要 revert 得連指紋基準 `9560483e` 一起重錄。

### EQ. 2026-11-30 新渲染器第 4 步：畫家橋（主席 Fable 5.2，分支 `feat/r3d-bridge`，接在 `feat/r3d-units` 的 `e366f915` 之後，沒合併沒 push；開案書 `docs/plans/render-arch.md` §5.1 第 4 步，ADR 0039）
- **做了什麼**：`?r3d=1` 時，特效、投射物、格線標示、危害區、棋座、核心、單位身上的零件、狀態外觀、障礙物、貼地鋪設（法陣、震波、施法預警）與詠唱環都畫得出來。現有的 painter 一行沒重寫：記錄端 `engine/renderers/bridge/BridgeCapture`（鋪設在 `BridgeDrape`）每幀讓 painter 在記錄畫布（`lighting/MaskRecorder`）上跑一次，寫成型別化紀錄 `BridgeFrame`（來源圖、仿射、混合、平面、段、裁切）；3D 那一側 `engine/render3d/bridge/`（`BridgeGeometry`、`BridgeTextures`、`BridgeLayer`）把紀錄畫成做深度測試、不寫深度的四邊形。預設路徑（沒帶旗標）不變。
- **決定**（ADR 0039，開工前先量了兩個數字，`docs/plans/render-arch/bridge-measure.md`）：貼地或直立是明確標記（`drawPart` 的 `ground`、`PlaneMark`），不從矩陣猜；直立＝立在地面線上的鉛直面，照所屬的段往鏡頭或往後推 `R3D_BRIDGE.UNIT_DEPTH_PX`；貼地＝水平面；鋪設逐成員逐格、裁成那一格的六角，詠唱環整個一片交給深度測試；來源圖第一次被橋用到時在宣告的載入窗裡上傳一次；混合三種（OVER、ADD、SCREEN）。手機的世界解析度由 DPR 2 降到 1.5（`R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED`，指揮 11-30 同意）。
- **怎麼做的**（主席寫契約、型別、空殼、紅色驗收與派工單，實作派 agy `gemini-4-neon-high`，一包一個獨立 clone，主席審 diff 後代為 commit）：

  | 包 | 內容 | agy 耗時 | 結果 |
  | :-- | :-- | :-- | :-- |
  | bench | `?bench=auto` 自動量測頁與三份固定回放（`public/replays/bench-*.json`） | 沒記 | 一次過；它指出派工單寫錯一件事（正式版沒有 `window.__TACTICAL_ENGINE__`），主席補 `engine/core/ActiveEngine` |
  | capture | 記錄端 `BridgeCapture` | 965 秒 | 它照規定停下回報驗收工具的兩處誤判（用矩陣猜平面、單位身上貼地零件的高度）；主席改工具並補「懸空的貼地零件」規則後過 |
  | gl | 3D 那一側三個檔與著色器 | 536 秒 | 12／15 過；剩 3 項是主席把容許值寫成雙精度（頂點緩衝是 Float32），它沒改測試、照實回報，主席改容許值 |
  | drape | 貼地鋪設與懸空平面、`r3d:drape-check` | 1264 秒 | 一次過，含反向驗證 |

- **數字**（都在主資料夾，括號是指令）：
  - 記錄對不對（`npm run r3d:capture-check`）：兩個種子 33,252 筆和舊管線同一幀真的畫的逐筆對上，缺 0、多 0、記不下來的 0。鋪設（`npm run r3d:drape-check`）：88,660 筆，(成員, 格) 71,463 對全有紀錄，平面、高度、裁切、位置的錯 0。兩支工具都做過反向驗證（故意弄錯會紅）。
  - 預設路徑不變（`npm run perf:guard`）：Canvas 2D 六張 0.207／0.695／0.359／0.668／0.529／0.002、打光六張 0.001／0.000／0.000／0.001／0.000／0.007，和這一步開工前逐字相同；效能護欄過。
  - iPhone 基本驗證（`ios:sim`，`index.html?r3d=1&mute`，40 秒，量測點 A 的替身）：貼圖與 renderbuffer 記帳 **106.3 MB**（上限 192；貼圖 75.8＋renderbuffer 30.5），穩態畫布上傳 0，內顯跑手機畫布平均 103.3 FPS，畫布記帳 335.4 MB 980 張（上限 384），WebKit 0 錯誤。
  - 鋪設剛接上時貼圖記帳是 191.7 MB：零件圖照主畫布的 DPR 3 烘、世界只用 DPR 1.5 畫。`BridgeTextures` 改成受限裝置上像素數到 `R3D_BRIDGE.DOWNSCALE_MIN_PIXELS` 的來源圖先縮到世界解析度再上傳，降到 106.3 MB。
  - 一幀的量（桌機 1280×720，展示模式）：四邊形 120～870 筆、繪製呼叫 160～670 次（一段＝同一張來源圖、同一種混合、同一個裁切）；橋的貼圖同時約 150～400 張、23～70 MB。
- **工具的改動**：`runtime-smoke` 加第 10 項（橋有在畫、記不下來的 0、貼圖數＝上傳 − 釋放），對位標記改排到橋之後畫；`ios-sim` 把「橋的首次上傳」和「穩態畫布上傳」分開判（穩態的規則仍是 0；首次上傳每秒超過 2 次警告、平均每幀 0.5 次判紅），舊版遊戲照樣判紅；`r3d:shots` 的地形檢查先關掉橋那一層（探針 `setBridgeVisible`）；新工具 `r3d:capture-check`、`r3d:drape-check`、`bench:record`、`bench:check`。
- **審查**：Sonnet `reviewer` 子代理讀整個 diff，預設路徑沒找到行為改動。修了四項：純色填色的顏色是 sRGB 值卻當線性色用（頂點著色器轉線性）；新渲染器下狀態層拿不到地圖設定、加速的速度線沒有方向（`prepareWorld` 每幀設）；來源圖寬高是 0 時不記；裁切上限兩處各寫一份（加相等的測試）。沒修的列在下面。
- **沒做與已知缺口**：
  - **橋的首次上傳偏多**：`ios:sim` 量到每秒 15.6 次（警告）。零件圖是戰鬥中才烘的（一場 122～222 張，靜態列不出來），貼圖閒置 600 幀又會釋放重傳。每一次在 WebKit 上是一次畫布讀回，實機那次要看會不會卡；可做的：開場先烘列得出來的零件、閒置改用時間算、把小圖併成圖集。
  - **繪製呼叫偏多**（一幀到 670 次；開案書估 50～140）：一張來源圖一段。要降得把零件圖併成圖集、裁切改成頂點屬性；留給量測之後的最佳化。
  - 貼圖是預乘 alpha 的 sRGB 圖，解碼後半透明邊緣比 Canvas 2D 略暗；混合在線性空間做，和 Canvas 2D 的結果不會逐像素相同。第 6 步定調時一起看。
  - 單位身上「懸空的貼地零件」的高度是從畫的位置推的（環的中心在單位軸線上才準）；要準得讓 `drawPart` 自己帶高度。
  - 每幀熱路徑還有配置（`MaskRecorder.drawState`、`drawImage` 的剩餘參數、`bridgeInputs()` 的物件）；`UnitSystem.drawBridgePart` 和 `drawAssembly` 各寫了一次零件的順序；掉落中的地塊不記格線標示（舊管線會畫）。
  - 變羊（POLYMORPH）在新渲染器下長什麼樣沒看過（本體精靈不經橋，3D 模型有沒有藏起來沒驗）；殘影、剪影不經橋。
  - 量測點 A 的長跑（`bench=auto` 三份回放各跑完）沒做；使用者 11-30：實機最後一起測。
  - 畫布記帳 335 MB（上限 384）：舊的圖集與零件 store 在新渲染器下照樣建畫布，第 7 步清。
- **回退**：`git revert` 這一步的 commit（`ddb1ed44`..本節那一個）；`drawPart` 的 `ground`（`2e343db3`）是等價改寫，可以留。

### ER. 2026-11-30 新渲染器第 5 步：HUD 與戰術疊層的收尾（主席 Fable 5.2，分支 `feat/r3d-bridge`，接在 EQ 之後，沒合併沒 push；開案書 `docs/plans/render-arch.md` §5.1 第 5 步）
- **結論**：疊法第 1 步就做了（主畫布清成透明疊在 GL 畫布上，`RenderPipeline.drawOverlays` 照原樣呼叫），這一步沒有要新寫的程式；做的是在新渲染器下把整套介面測試跑一遍，確認疊層與 HUD 的功能都在。
- **數字**：`npm run e2e:ui:r3d`（`windows.e2e.mjs --r3d`，網址帶 `r3d=1`）377 項過、1 項紅；紅的是「no console/page errors」的 `touchmove` 主控台訊息，11-29 在 `main` 不帶旗標就有（HANDOFF §2 0b）。PLAY 的操控、瞄準、觸控、回放、編輯器、Inspector 各組在新渲染器下都過。
- **工具**：`windows.e2e.mjs` 加 `--r3d`，npm script `e2e:ui:r3d`、`e2e:play:r3d`；`runtime-smoke` 固定用高效能顯示卡（指揮 11-30 重跑時落在 AMD 內顯；現在顯示卡字串印在「r3d active」那一行，這次是 RTX 4070）。`r3d:shots`、`bench:check` 經 `lib/perf-common` 本來就固定；`ios:sim` 的限制趟故意用內顯。
- **主畫布的解析度**：手機上限 DPR 2 本來就是（`RENDER_QUALITY.MAX_DPR`）；`runtime-smoke` 的觸控頁量到主畫布 DPR 2、世界 1.5（worldScale 0.75）。
- **測試看不到、新渲染器下還缺的**（都掛在舊的精靈繪製上，新渲染器不畫精靈；排進第 7 步）：PLAY 主角的輪廓光（`UnitOutlinePass` 由 `SpriteUnitRenderer` 餵）；變羊的羊（`PolymorphPainter`）；殘影與剪影。還畫在 2D 疊層、之後要搬進 GL 的：奧義命中光爆（`UltWorldRenderer`）；震動色差、勝利與轉場的模糊、色調分級（第 6 步的後製）。

### ES. 2026-11-30 新渲染器第 6 步前三項：地塊材質、影子、單位遮蔽（主席 Fable 5.2 定標與調參，機制派 Sonnet 5.5 子代理，盲評 Codex 只讀；分支 `feat/r3d-bridge`，沒合併沒 push；開案 `docs/plans/render-arch/look.md`）
- **狀態：機制都進去了，盲評兩輪後還有三項沒到 3 分，照開案 §6 停下回報，沒有再調。**零件光、泛光、調色還沒開始。
- **做了什麼**：
  - A 地塊（`8ea9c00f`）：側面三層地層色帶（交界每柱抖動）、頂面世界座標取樣的程序圖樣（斑塊與裂紋）、格間暗縫，都在 `engine/render3d/scene/terrain/TerrainShading`，參數在群系表與 `R3D_TILE`。地塊仍是一個 InstancedMesh、三次繪製，沒有新貼圖。舊管線的地形貼圖沒沿用（子代理查過：是 2D 疊加用的 webp，要在受光面上重做混合與變體，還要進貼圖記帳）。
  - C 單位（`6be16f68`）：匯出管線用 Cycles 把環境遮蔽烘進頂點色再乘腳下的接觸漸層，十個 glb 重新匯出（合計 +2.16%）；`UnitMaterial` 在 `MeshToonMaterial` 上加遮蔽與邊緣光（`R3D_UNIT.AO_STRENGTH` 0.8、`RIM_*`）。
  - B 影子：只做了桌機陰影圖 2048²（受限裝置維持 1024²）。陰影相機貼合可見範圍、影子濃度的量測沒做。
  - 主席調的數值：補光 ×2.5、側面上下亮度 0.95／0.3；第一輪盲評後地面環境光 ×2.6、虛空／森林／熔岩的側面底色 ×1.7／1.6／1.4（`4febd92e`）。
- **數字**（`npm run r3d:shots`，五個地形依序虛空、森林、冰原、熔岩、沙漠）：朝光÷背光側面亮度 4.3／3.5／2.2／2.6／2.8（門檻 1.4；調之前 16.4／19.1／2.6／8.3／4.8，背光面近黑）；單格頂面亮度標準差 8.5／8.5／6.3／7.5／6.3（門檻 4，改前約 0）；頂面中心亮度都在 45～90；只有地塊時繪製呼叫 23 次，和改前一樣。lint、knip、`npm test` 217 檔 1927 項、build、兩種 `runtime-smoke` 過。這一項做完後 `ios:sim` 與 `perf:guard` 沒重跑。
- **盲評**（兩位 Codex `gpt-6.2-sol`／medium 只讀，取低分；A＝舊管線、B＝新渲染器；錨點在 `look.md` §3；報告與對照板在 `docs/plans/render-arch/look/`）：

  | 項目 | 第一輪 B（A） | 第二輪 B（A） |
  | :-- | :-- | :-- |
  | 體積 | 4（3～4） | 4（3～4） |
  | 可讀性（地塊） | 4～5（2～4） | 4（2～3） |
  | 材質 | 3～4（3～4）；冰原 B 3 對 A 4 | 虛空 3、森林 4、沙漠 4；**冰原 2、熔岩 2（A 都是 4）** |
  | 影子 | **2**（冰原 3） | **2**（虛空、冰原有一位給 3） |
  | 單位本體 | 排隊 4、戰鬥 3（舊 3、3） | 排隊 4、戰鬥 3 |
  | 單位可讀性 | 排隊 3、戰鬥 2（舊 4、3） | **排隊 2、戰鬥 2**（舊 4、3） |

- **評審指出、還沒處理的**：背光處最深的幾根柱子仍接近黑（影子 2 分的理由）；冰原頂面像藍灰石板、少了階緣的霜；熔岩頂面少了亮的裂芯，要靠紅邊才認得出；單位被前景的樹冠與較高的格子擋住時找不到（舊管線有剪影，新渲染器還沒有；障礙物是不受光的直立板）；戰鬥中有棋座和單位的腳錯開，容易把棋座那格當成單位所在格（沒查是移動中的正常現象還是橋的高度推算錯）。
- **回退**：各項是獨立的 commit，可以單獨 revert；十個 glb 跟 `6be16f68` 一起。

### ET. 2026-11-30 第 6 步補盲評沒過的三項，第三輪盲評（主席 Fable 5.2 定調與審查，機制派 Sonnet 5.5 子代理，盲評 Codex 只讀；分支 `feat/r3d-bridge`，沒合併沒 push；指揮 11-30 裁定先補這三項）
- **狀態：材質過了；影子與單位可讀性第三輪仍有 2 分，照指揮的規定停下回報，不自己調第四輪。**
- **做了什麼**：
  - 背光側面的保底亮度、冰原的霜帶與霜斑、熔岩的裂芯發光（`473c3061`）：側面輸出取 `max(受光, sideFloor × 淡出)`，環境光沒動；背光最暗的取樣 11.4／3.9／14.6／12.5／4.3 → 16.0／17.1／20.0／15.1／21.3（門檻 12）；熔岩格內最亮 98 低於格線亮邊平均 131。冰原「頂面崖邊那一圈霜」沒做（鄰格高度要另外帶進 instance）。
  - 棋座與單位的腳錯開（`1ec8de62`）：子代理量了兩個種子 5,026 筆，螢幕位置新舊管線相同（地面單位棋座到腳底都是 8.00 px、最大差 0；模型腳底對 2D 公式最大差 0.0000 px）。評審看到的大差距是飛行的法師（懸浮 55 px）與擊飛，舊管線一樣，是設計。**真的錯在深度**：棋座套了「懸空的貼地零件」的高度推算，水平面被抬高 8 px，蓋住靴子與小腿；改成貼在腳下高度，`r3d:capture-check` 的期望同步（41,130 筆過，還原修正時 643 筆紅）。
  - 被擋住時的剪影（`6448ec68`）：障礙物（OBSTACLE 段）改成寫深度；每隻單位多一個共用幾何與骨架的剪影網格（白 25%，沿用舊管線的常數），深度反向測試，用模板緩衝讓單位擋單位與自己擋自己不出剪影。`npm run r3d:xray-check`：高格後 5,088 px、樹後 4,652 px 往剪影色移動，沒被擋住 0 px；反向驗證兩種都紅。和舊管線的差異：沒有 `isRunning` 條件（編輯模式也出）、沒有階差 20 以下不出的預篩。
- **閘門**（`6448ec68`）：lint、knip、`npm test` 217 檔 1932 項、build、`r3d:capture-check`、`r3d:drape-check`、`r3d:xray-check`、兩種 `runtime-smoke`、`r3d:shots`、`perf:guard`（兩組保真 12 個數字不變、效能護欄過）。`ios:sim`（`r3d=1`，40 秒）：貼圖記帳 93.6 MB（上限 192）、穩態上傳 0、橋的首次上傳每秒 8.1 次（警告）、內顯 82.4 FPS（第 4 步做完時 103.3）、WebKit 0 錯誤。
- **第三輪盲評**（兩位 Codex `gpt-6.2-sol`／medium 只讀，取低分；對照板 `docs/plans/render-arch/look/board_terrain_r3.jpg`、`board_units_r3.jpg`，報告 `judge_r3_a.txt`、`judge_r3_b.txt`）：

  | 項目 | B 或 Q（新） | A 或 P（舊） | 過不過 |
  | :-- | :-- | :-- | :-- |
  | 體積 | 4（五個地形） | 3～4 | 過 |
  | 地塊可讀性 | 4 | 2～4 | 過 |
  | 材質 | 3（虛空、森林、冰原、沙漠）～4（熔岩一位） | 3～4 | 過（都到 3；森林、冰原、沙漠各有一位判舊的 4 較好） |
  | 影子 | **2**（虛空、森林、熔岩、沙漠；冰原 3） | 兩位都寫「看不出」 | **沒過** |
  | 單位本體 | 3～4 | 3 | 過 |
  | 單位可讀性 | **2**（兩位各有一列給 2，另一列 3） | 3 | **沒過** |

- **評審的原話**（沒過的兩項）：影子：「以森林右前緣和沙漠中央偏左的鋸齒狀黑影為樣本，提高暗部亮度、加一點冷色，再把邊緣收得稍柔。做到影內仍看得出頂面、側壁和六角共邊」「把近黑改成冷暗色，讓陰影裡仍讀得到頂面紋理與格邊，並柔化跨格的鋸齒邊」。單位：「樹冠遮到頭或肩時局部淡出，露出頭肩與至少一段底座邊」「樹冠擋住身體時，讓遮擋處顯出連續的頭、肩與底座輪廓，並保住紅藍陣營識別」「上列中央重疊的藍帽與紅方前排……稍提帽沿、肩甲的朝光邊，壓深下緣」。
- **主席的判讀**（不是評審的話）：前兩輪我把「影子」當成背光的側面在修，評審第三輪寫清楚扣分的是**投在頂面上的影子**：近黑、邊緣鋸齒。這正是開案 §4 B 項裡沒做的那一半（影子濃度與柔邊、陰影相機貼合可見範圍）。剪影有出來，但是白色、25%，評審要的是看得出陣營；樹冠本身也沒有淡出。
- **盲評的對照欄我做錯過一次**：前兩輪單位板的對照欄（P）用的是第 3 步的新渲染器截圖，不是舊管線；錨點寫的是「3 分＝不比舊管線差」。第三輪改成舊管線的兩張戰鬥畫面，錨點沒動。前兩輪的單位分數不能和第三輪直接比。
- **還沒做**：影子的濃度、顏色與柔邊；剪影帶陣營色、樹冠遮住單位時淡出；零件光、泛光、調色；陰影相機貼合可見範圍。
- **回退**：三個 commit 可以單獨 revert。

### EU. 2026-11-30 第 6 步第四輪：投影的保底與柔邊、剪影的陣營色與樹冠淡出（主席 Fable 5.2 審查與調參，機制派 Sonnet 5.5 子代理，盲評 Codex 只讀；分支 `feat/r3d-bridge`，沒合併沒 push；指揮 11-30 裁定這是最後一輪自己調）
- **狀態：第四輪仍有三格 2 分，照指揮的規定停下，對照板交給使用者看。**零件光、泛光、調色還沒開始。
- **做了什麼**：
  - 投影（`a7421c6b`）：群系表 `shadowFloor`（影子裡的頂面保有一階偏冷的亮度，環境光沒動）；鋸齒的原因是 PCF 半徑原本是 1、邊緣只有 1.4～1.8 px 寬（陰影圖像素已小於 1 px，不是解析度不夠），半徑改桌機 4、受限裝置 3（常數分開，陰影圖尺寸不變）。`r3d:shots` 加四項量測：影內÷受光頂面 0.24～0.48 → 0.46～0.51（門檻 0.35～0.6）、邊緣過渡寬 1.4～1.8 → 2.3～2.7 px（門檻 2）、影內亮度標準差 4.5～6.4（門檻 3）、鏡頭平移 1 px 影子區差異 0.7～1.1%（門檻 2%）。陰影相機貼合可見範圍沒做。
  - 剪影（`4d3d91c8`）：每個陣營色一個剪影材質（色取自棋座的陣營色，往白混 0.15、不透明度 0.65）；`RevealZones`（單位頭肩的位置，既有的錨點）是唯一的判定來源，橋的著色器對障礙物在這些區域淡出並讓出深度，上限 8 隻，繪製呼叫不增加。舊管線與 HUD 沒有可以共用的同一個判定（子代理查過，報告寫了理由）。`r3d:xray-check`：紅藍剪影色相差高格後 151°、樹後 93°；頭肩範圍淡出開比關多看到 1,189／2,482 px 的單位本體；範圍外差異 0。
  - 來源圖縮放的錯（同一個 commit）：品質降階把主畫布壓到低 DPR 時 `worldScale` 回到 1，畫家橋的大張來源圖就不縮了（一次 `ios:sim` 量到貼圖記帳 170.9 MB）；改成「世界的 DPR ÷ 烘焙的 DPR」。
- **閘門**（`4d3d91c8`）：lint、knip、`npm test` 217 檔 1939 項、build、`r3d:capture-check`、`r3d:drape-check`、`r3d:xray-check`、兩種 `runtime-smoke`、`r3d:shots`、`perf:guard`（兩組保真 12 個數字不變、效能護欄過）。
- **替身量測**（`ios:sim`，`r3d=1`，40 秒，隨機對局，這一輪共五次）：穩態畫布上傳都是 0；貼圖記帳 83.9／170.9／117／167.8 MB 與上一輪的 93.6（上限 192）：**場次之間差到兩倍，最高離上限只剩 24 MB**，要用固定回放（`bench=auto`）量才知道最壞的一場，還沒做；畫布記帳 229～295 MB（上限 384）。
- **內顯 FPS 的下降查不出是哪一項**：第 4 步做完 103.3，第 6 步第二輪後 82.4，這一輪 76.7／70.1／68.0／66.4（警戒線 45、判紅 30）。子代理做了歸因（現況 70.5／62.5、剪影關 66.7／63.2、障礙物不寫深度 74.1／74.4、兩者都關 49.8／64.7、淡出關 70.4／71.5）：同一個設定兩次就差 8 以上，除了「障礙物不寫深度」可能高幾 FPS 以外都分不出來；它量的時候另一個代理也在跑測試。隨機對局加上同時有別的工作，這組數字不能當結論；要固定回放、機器空下來再量。這段期間加進去會花 GPU 的有：地塊頂面的程序圖樣（片段著色器）、單位的遮蔽與邊緣光、每隻單位多一次剪影繪製、障礙物寫深度與淡出、陰影的柔邊取樣。
- **第四輪盲評**（兩位 Codex `gpt-6.2-sol`／medium 只讀，取低分；對照板 `docs/plans/render-arch/look/board_terrain_r4.jpg`、`board_units_r4.jpg`，報告 `judge_r4_a.txt`、`judge_r4_b.txt`）：

  | 項目 | B 或 Q（新） | A 或 P（舊） | 過不過 |
  | :-- | :-- | :-- | :-- |
  | 體積 | 4（五個地形） | 3～4 | 過 |
  | 地塊可讀性 | 4 | 2～4 | 過 |
  | 影子 | 3（虛空、森林、冰原、熔岩）；**沙漠 2** | 1～2 或看不出 | 四個過，沙漠沒過 |
  | 材質 | 3～4；**冰原一位給 2、一位給 3** | 3～4（冰原 4） | 冰原沒過 |
  | 單位本體 | 3～4 | 3 | 過 |
  | 單位可讀性 | 上列 3；**下列（戰鬥）2** | 3 | 戰鬥沒過 |

- **評審的原話**（沒過的三格）：沙漠影子：「中下方落差的暗部較弱，主要靠淺邊辨認階梯」「前中偏右幾個落差旁的暗部偏短、偏硬……讓投影沿下層頂面延伸一小段，暗部帶冷灰並保留砂粒」。冰原材質：「左下大片平地只看得到淡淡的雲斑，冰的辨識度下降。A 上半部階梯的白霜沿著落差分布，單看地塊就能認出冰原」「B 的灰藍頂面更接近冷色石板」。戰鬥可讀性：「左側樹冠只露出部分人物，右下深色帽子和後方土壁的明度也接近」「左側角色被樹冠切掉身體，右側藍帽角色又和下方底座分離，所在格難判……讓地面投影落在對應的六角頂面，和藍色底座對齊」。兩位都註明：單位板四格的鏡頭、站位、遮擋不同，「看不出 Q 下列的可讀性落差有多少來自單位畫法」。
- **主席的判讀**（不是評審的話）：影子的修法方向對了（四個地形從 2 到 3），沙漠是保底把本來就淺的沙色影子抬得太淡。冰原缺的是「霜沿著落差分布」，就是上一輪沒做的頂面崖邊那一圈（要把鄰格高度帶進 instance）。戰鬥可讀性剩兩件事：樹冠淡出只開在頭肩，評審要看到連到底座的輪廓；飛行單位（法師懸浮）和棋座分開、影子沒落在棋座那一格，這在舊管線也一樣，但 3D 裡更明顯。單位板不是同一個場面，這一項用現在的板子量不準。
- **回退**：兩個 commit 可以單獨 revert。

### EV. 2026-11-30 新渲染器用固定回放重量貼圖記帳與 FPS（主席 Fable 5.2 派 Sonnet 5.5 子代理量，只量不改；分支 `feat/r3d-bridge`，沒合併沒 push；指揮 11-30 指示在等使用者看對照板時先做這件）
- **結論：過關表的兩個硬條件在最重的固定回放下都沒過，而且第 4 步做完時就沒過；之前用隨機對局的 `ios:sim` 沒量到。**報告全文 `docs/plans/render-arch/measure-fixed-replays.md`（量法、雜訊表、每次量測的指令；原始 JSON 130 份在量測用的 clone `C:\Git\_wt_r3d_meas\tools\ui-e2e\out\meas\`，沒進版控）。
- **量法**：`?bench=auto` 一頁跑一份固定回放（`bench-20`、`bench-40`、`bench-40-ult`），量 dist，手機條件同 `ios:sim` 的限制趟（393×695、DPR 3、觸控、CPU 降速 2 倍），內顯與 RTX 4070 各量、每種設定三次。**品質階層要釘住（`?quality=0`）**：不釘的話世界緩衝在第 11 秒左右 590→786→393 跳動，數字不穩，貼圖記帳峰值還會更高。
- **貼圖記帳**（上限 192 MB；三次的值，內顯）：20 人 174.5／176.4／188.4；40 人 221.5／222.2／221.4；**40 人加奧義 240.4／253.1／256.4（超過 48～64 MB）**；第 4 步做完的版本同一份回放 239.5～246.3。不釘階層時最高 282.6（降階那一瞬間 renderbuffer 變 54.2 MB）。峰值不是載入的瞬間：第 15～31 秒都在 242 MB 的平台上。
  - 最壞一場的來源：畫家橋的零件圖（`VFXPartStore.bake`）123.9 MB，約一半；單位模型圖集 53.3（十張 1024² 含 mip）；場景 renderbuffer 30.5；其餘場景貼圖 16.7；障礙物精靈 12.5；液面 8.3；陰影圖 4.0。
  - 壓法（子代理提的，都還沒做）：MSAA 4→2 省 14.1（量的）；單位圖集降到 512² 約省 40（算的）；橋的零件圖長邊上限 512 約省 30（算的）；橋的貼圖改成有預算上限的 LRU，上限 100 MB 約省 50（算的）；閒置釋放改 180 幀沒用（量的：峰值在到期之前）。
- **FPS**（內顯，三次平均，括號是三次的最大差）：20 人：第 4 步 102.3（2.9）→ 現在 64.5（5.0），**掉 37%，遠大於雜訊**；RTX 4070 136.2 → 121.5。40 人：現在 44.0（沒有第 4 步的對照）。**40 人加奧義：26.4 → 23.2，低於判紅的 30；RTX 4070 也只有 25.9 → 22.3**，兩張顯示卡差不多，瓶頸在 CPU：繪製呼叫中位數約 2,500（40 人約 1,100、20 人約 460；開案書過關表是 40 隻 ≤ 140）。
  - 歸因（逐 commit 各 build 各量三次，20 人、內顯）：地塊圖樣 98.5、單位遮蔽 99.0、陰影圖 2048 98.7、背光保底與霜 95.6，都在雜訊邊緣；**`6448ec68`（剪影、障礙物寫深度、模板緩衝）一步掉到 67.9**；影子柔邊 66.7。單獨關掉剪影、障礙物深度、柔邊、圖樣、遮蔽各只回來 2～4.5 FPS；**只拿掉模板緩衝就回到 85.6**，再關剪影與障礙物深度到 90.6。也就是掉的 37% 裡大半是「場景緩衝多了模板」這一件事（多重取樣的 DEPTH24_STENCIL8），不是剪影本身。
- **主席的判讀**：一、繪製呼叫是最大的問題（第 4 步 WORKLOG 記過「一幀到 670 次」，那是 10 人的展示局；40 人加奧義是 2,500 次），要把畫家橋的來源圖併成圖集、裁切改成頂點屬性才降得下來，這原本排在第 8 步的最佳化，現在看是過關的前提。二、併圖集同時能收貼圖記帳（零件圖是最大的一塊）。三、剪影要換一個不用模板緩衝的做法。四、之前每一步跑的 `ios:sim` 用的是 10 人左右的隨機展示局，量不到最壞的情況；之後的閘門要改用固定回放並釘住階層。
- **沒量的**：40 人的第 4 步對照；實機；每幀 GPU 時間；壓法的組合。

### EW. 2026-11-30 最重回放的每幀 CPU 拆解與舊管線基準（主席 Fable 5.2 派 Sonnet 5.5 子代理量，只量不改；分支 `feat/r3d-bridge`，沒合併沒 push；指揮 11-30 指示開合批之前先交這兩樣數字）
- 報告全文 `docs/plans/render-arch/measure-cpu-breakdown.md`（量法、雜訊、每個數字的指令；原始輸出在量測用的 clone `C:\Git\_wt_r3d_meas\tools\ui-e2e\out\cpu\`，沒進版控）。條件同 EV（dist、`?quality=0`、手機視窗、CPU 降速 2 倍）。**這一天的絕對 FPS 比 EV 那次慢約三成**（同一個 dist，內顯 40 人加奧義 13.6 對 23.2，原因沒查），所以只在這一份報告內互相比；插了計時的 build 再慢 13～16%，佔比可信、絕對值偏慢。
- **一幀的拆解**（40 人加奧義，內顯，插計時的 build 一幀 71.8 ms）：three 提交 28.4 ms（40%，其中陰影那一趟 1.0；提交裡 uniform 上傳約佔 47%）；記錄端 `BridgeCapture.capture` 15.9 ms（22%；裡面記錄畫布的攔截 55%、舊 painter 本身 38%、寫紀錄 7%）；模擬 6.8（9%）；主畫布的疊層與 HUD 3.7（5%）；單位 2.0；`prepareWorld` 1.9；橋的 3D 側組頂點與切段 1.3（2%）。RTX 4070 一幀 48.0 ms：提交 17.9（37%）、記錄 11.9（25%）。
- **拿掉一段看整體**（沒插計時的 build；原本內顯 16.7 FPS）：橋那一層不畫（記錄照跑）→ 內顯 32.0 FPS（三次最大差 0.6）、RTX 4070 35.3；整個橋不跑 → 內顯 49.4（2.0）、RTX 4070 89.9。也就是：**合批把提交降到接近 0，最重回放的上限約 32 FPS，剛過判紅線 30、還不到警戒線 45；剩下的差距在記錄端。**
- **每幀的紀錄有多少和上一幀相同**：完全相同 6.6%（40 人加奧義）、12.3%（40 人、20 人）；同形狀不看位置 15.0／25.2／22.8%。危害區加貼地鋪設佔最重回放紀錄的 71%，幾乎每幀都變。跳過不變的紀錄省不了多少。
- **舊管線同條件**（內顯；打光開／`lit=0`）：40 人加奧義 8.1／11.6 FPS，40 人 12.8，20 人 26.7；RTX 4070 打光開 15.5／30.8／81.6、`lit=0` 25.0／47.9／116.9。新渲染器現在是打光開的舊管線的 1.3～2.6 倍；對 `lit=0`：內顯最重回放 1.44 倍，RTX 4070 是 0.83～0.99 倍（比舊的略慢）。
- **主席的判讀**：一、合批有數字支持（提交佔一幀四成），但只做合批到不了警戒線，記錄端也要降。二、記錄端的大頭不是 painter 本身（38%），是記錄畫布攔截每一個 Canvas 2D 呼叫的成本（55%）；危害區與鋪設佔紀錄七成，而鋪設是「一個成員 × 每一格複製一次」，這個乘數可以搬到 GPU（一個成員一筆、在著色器裡照六角格裁）。三、替身的絕對值會漂（同一個 dist 兩天差三成），警戒線 45 是用試作頁校準的；舊管線在同一個替身上只有 8～12 FPS，而它 `lit=0` 在實機上是能跑的。最重回放到底要多少 FPS 才算過，得靠實機校準，替身只能比相對值。
- **沒量的**：內顯 20 人的兩個對照、內顯 `lit=0` 的 40 人與 20 人（同一步失敗兩次）；RTX 4070 的 profile。
