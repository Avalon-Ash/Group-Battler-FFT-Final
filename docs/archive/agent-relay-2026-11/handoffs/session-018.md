# 交接 session-018（2026-12-03 凌晨，主席 Opus 5.5）

## 目標
接 `session-017.md` 一路做完（完整任務看該檔）：閘門 → 缺的畫面五項 → 沙漠影子與戰鬥中單位可讀性（先定標、再盲評）→ 更新 `docs/HANDOFF.md`、`docs/TODO.md` → 最後一次問使用者要不要部署。
- 中間不請使用者測手機、不逐步問。合併、push、部署分開問。換成預設畫面、清舊程式等手機過了再做。
- 外派先用 Codex，同時最多一個；渲染程式不要兩邊同時改。改 `CLAUDE.md` 先問使用者。
- 法陣漏塊沒有重現過，不要寫成修好了。
- 額度：12-03 00:05 查到 Claude 週池剩 19%（12/6 21:00 重設），Codex 這週剩很多（派文件包之前 99%）。

## 已完成項目與 Commit Hash
- `23c10908`（程式，`C:/Git/_wt_r3d_seams`，`feat/r3d-seams`）：修好 RenderSpec 那一行。lint 綠、vitest 2042 綠、build 過（進入點 256.9／257.5 kB）。
- `7b8dfb38`（文件，主資料夾 `feat/r3d-bridge`）：第 7 點文件分工。Codex 實作、主席審過，報告在 `.agent/tasks/docs-split-report.md`。HANDOFF 25 行；新增 `docs/TODO.md`；舊 HANDOFF 原文在 `docs/archive/`；WORKLOG 留原位標封存（搬了會讓 DocDrift 紅）；AGENTS.md、四個 skill 和 `.agents` 副本已同步，`art-round` 有定標關卡。已知紅一項：DocDrift 抓到封存原文提到 `UnitBatches.ts`（只在程式 clone），改之前就紅，兩條分支合起來才會好。
- 閘門（在 `23c10908`）：vitest、lint、boot、smoke、smoke3d、load、capture、drape、shots、xray、iossim、guard 全部退出碼 0。perf:guard 保真 12 個數字全 PASS（和上一輪逐項比對還沒做：數字在 `tools/ui-e2e/out/g/guard.log`）。

## 精確中斷點
1. **兩套 e2e 都跑完了，都有不該紅的**（`23c10908`，紀錄在 `tools/ui-e2e/out/g/e2e.log`、`e2e3d.log`）：
   - `e2e:ui`（舊畫面）342 過、14 紅。1 項是既有的 touchmove；另外不該紅的：Inspector EDIT_AGENT 4、`dead agent shows empty state`、PLAY desktop K3 7 項，連 touchmove 共 13 行 FAIL；程式自己報 14，差的 1 項沒查。
   - `e2e:ui:r3d`（新畫面）376 過、2 紅：既有 touchmove，加 `G3: tapping empty ground with a player unit selected issues a move order`。
   - 線索（還沒證實）：兩套紅的項目不同，EDIT_AGENT、K3 以前都有整串偶發紅的紀錄；跑的時候 Codex 和打包腳本也在用 CPU（`e2e` 那套尤其可能重疊，沒對過時間）。先在沒有別的重工作時各重跑一次；還紅就查根因，不要當偶發放行。
2. **未提交（程式 clone）**：`tools/assets/blender/export_unit_glb.py`（減面）、`tools/assets/gltf/build-units.mjs`（未追蹤，打包，已修好女性檔太大）、`tools/assets/blender/export_sheep_glb.py`（未追蹤，3D 羊，**寫了還沒執行過**，重量測沒在跑時才跑 Blender）。`.agent/` 不進版控。主資料夾只有 `.agent/` 未追蹤。
3. **女性模型**：打包好的 20 隻在 `C:/Git/_asset_staging/proto3d_skin_export/packed_v2/`，共 12 MB（原本 10 隻 21 MB），每隻圖集 512²。要做：複製到 `public/assets/units3d/`；`unitModels.ts` 的 `UNIT_MODEL_DIR`、`UNIT_MODEL_FILES` 加 FEMALE、改檔頭；`tests/UnitModelCatalog.test.ts`；`R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES` 說明；看圖（紅方女法師辮子減過面）；跑 load-check、ios:sim。試作頁 `public/proto3d/units` 不動。
4. **三個以上陣營的顏色（設計好、沒寫）**：在 `UnitMaterial` 的 `map_fragment` 之後轉 sRGB、照 `FACTION_TINT` 門檻換色相、轉回線性，存成 `unitBase`；`emissivemap_fragment` 換成乘 `unitBase`（少取樣一次，兩者是同一張圖）。`#ifdef UNIT_BATCH` 用 varying，否則用每個材質自己的 uniform（`cloneUnitMaterial` 要給新的）。`UnitBatches` 的 aUnit 由 2 改 3 個數（骨頭起點、受光、色相；負數＝不換）。門檻數字讀 `FACTION_TINT`，不另寫。型錄的 `hueIgnored` 跟著改。
5. **奧義爆光（設計好、沒寫）**：把 `ultWorld.draw` 從 `drawOverlays` 搬到舊管線的 `RenderPipeline.draw`（呼叫 `drawOverlays` 之前，自己套鏡頭變換），新渲染器就不會重畫。`UltWorldRenderer` 拆出逐顆的 `drawImpact`；`BridgeInputs` 加 `ultWorld`；`BridgeCapture` 在狀態零件層之後逐顆記錄，`BridgeSegment.VFX`、直立、`planeY＝imp.y + 該顆半徑`。先確認 `imp.y` 是投影後、不含高度的地面 Y（來源 `SequenceSystem` 的 `target.y`）。
6. **主角輪廓（設計好、沒寫）**：新檔 `UnitOutline.ts`，誰要描邊只問 `outlineKindOf`。用模板的另一個位元（0x80，writeMask 只動它），不動 UNIT／剪影：第一次畫主角本體（不寫顏色、不測深度）設位元；第二次畫沿法線在畫面上擴 `WIDTH_PX` 的單色網格，模板不等於該位元才畫、畫了就設；第三次同法畫 `GLOW_WIDTH_PX`。順序排在剪影（renderOrder 2）之後。加進 `ShaderWarmup`。網格要重設 `layers.set(0)`（合批會把原網格的 layers 關掉）。
7. **變羊（查到現況）**：新渲染器現在同時畫 3D 原角色和一張 2D 羊。`UnitBodyPainter` 在 `attachmentsOnly` 時仍會呼叫 `PolymorphPainter.draw`。做法：型錄加羊（`sheep.glb`，clip `Idle`／`Walk`，縮放 1＝場景單位），`resolveUnitModel` 在 `view.visualStatus === 'POLYMORPH'` 時回羊，`attachmentsOnly` 時不畫 2D 羊也不畫冰塊。羊太醜就退而只藏 3D 原角色、留 2D 羊。檢查 `UnitTrail` 在變羊時要不要畫。
8. 每件各自 commit，動到位置、順序、模板要同一個 commit 更新 `RenderSpec` §15 與檔頭。五項做完重跑整套閘門。
9. 沙漠影子與可讀性：沒開始，先讀 `.claude/skills/art-round/SKILL.md` 的定標與全域 `art-benchmark`，盲評兩位（Codex 只讀＋另一位）。
10. 還沒問使用者的：`CLAUDE.md`「文件分工」一節要不要照新分工改（建議改法在報告「決策與建議」）。最後和部署一起問。

## 已驗證的死路清單
- `build-units.mjs` 在同一份文件上 `resample` 後接 `dedup`、`prune`：沒用，女性仍約 2 MB；要寫出再重讀一次（已改）。
- 把 `WORKLOG.md` 搬進 `docs/archive/`：DocDrift 會多出紅項，所以留原位。
- Codex 沙箱寫不了 `.agents`：同步腳本由主席跑。
- 閘門跑的時候改 `engine/`：會即時讀到，不可以。
- session-017 的死路清單仍有效（heredoc 寫反斜線會被吃、合批長大時不要 `geometry.dispose`、調色盤合不成每陣營一張）。

## 給下一棒的唯一啟動指令
讀本檔與 `session-017.md`，到 `C:/Git/_wt_r3d_seams` 先在安靜的機器上重跑兩套 e2e，把中斷點 1 的紅項弄清楚，再依中斷點 3～9 做完，最後一次問部署與 `CLAUDE.md`。
