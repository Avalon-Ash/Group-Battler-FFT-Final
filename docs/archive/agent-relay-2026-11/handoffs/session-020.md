# 交接 session-020（2026-12-03，主席 Opus 5.5；取代 session-019 草稿）

## 目標
接 `session-018.md` 一路做完（完整任務看它和 `session-017.md`）：e2e 的紅查清楚 → 缺的畫面五項 → 整套閘門 → 沙漠影子與戰鬥中單位可讀性（先定標、再兩位盲評）→ 更新 `docs/HANDOFF.md`、`docs/TODO.md` → 最後一次問使用者：要不要部署，以及 `CLAUDE.md`「文件分工」要不要照新分工改。
- 中間不請使用者測手機、不逐步問。合併進 main、push、部署都要使用者同意，分開問。改 `CLAUDE.md` 先問。換成預設畫面、清舊程式等手機過了再做。
- 外派先用 Codex，同時最多一個；渲染程式不要兩邊同時改。
- 法陣漏塊沒有重現過，不要寫成修好了。回覆繁體中文、簡潔。
- 額度：12-03 約 00:33 查到週池用了 81%（12/6 21:00 重設），5 小時窗用了 6%。

- **派工方式（交接寫完後，上層主席 local_60cbbf07 轉達使用者 12-03 指示，取代「自己做」）**：使用者原話「codex目前額度比較高，你派之前都應該看可用資源」。
  - 00:25 查到：Claude 週剩 19%、Fable 剩 13%、Codex 週剩 96%、Gemini 週剩 25%、agy 的 Claude/GPT 池 100%、API 點數約 $47。每包派出前重查。
  - 畫面的實作包（奧義爆光收尾之後的主角輪廓、變羊等）寫成派工單派 Codex，主席只審：目標、檔案範圍、紅色驗收、停下來問的條件、阻礙要寫進報告、不准改驗收或放寬門檻。檔位照 codex-call／codex-dispatch（整包實作 gpt-6.2-sol xhigh，加 [codex-cost-ok]）。
  - 合計同時最多一個 Codex 任務；Codex 在寫時主席不改那個資料夾、不跑 gates。Codex 不能 commit，由主席審 diff、實跑看畫面後 commit。
  - 省上下文：只讀這一包要用的段落，一包做完就 commit。換班時寫清楚正在派的包與派工單路徑。目前沒有派出任何包，也還沒有派工單。

## 已完成項目與 Commit Hash
都在 `C:/Git/_wt_r3d_seams`（`feat/r3d-seams`），沒合併、沒 push、沒部署。
- **`b928369e` e2e 的紅（第 1 點完成）**
  - Inspector EDIT_AGENT 4 項、dead agent、r3d 的 G3：測試的問題。探針 20 局有 3 局點到旁邊那隻、3 局的「空格」被別人的身體蓋住；改用產品自己的命中判斷後，同一支探針 20 局 0、0（`tools/ui-e2e/out/insp/probe.mjs`）。
  - PLAY desktop K3 的 7 項：主角先倒下。故意殺掉主角，紅的 7 項完全相同。改成操作檢查期間主角補血。
  - iphone-landscape 的技能鈕逾時（SCRIPT ERROR）：推測也是主角倒下，**沒有直接證實**；改後沒再出現。
  - 改後完整跑 `e2e:ui`、`e2e:ui:r3d`：各只紅既有的 touchmove。
  - PLAY 單獨跑 6 次有 1 次紅（r3d、iphone-landscape K4「a skill button and an enemy are on screen」，`foe: null`）：畫面上沒有可點的敵人，前提不成立。沒修，要記進 TODO。
  - perf:guard 12 個保真數字和上一輪（11-30 主資料夾 `out/_g_guard.log`）逐項相同。
- **`c53600d2` 女性模型**：20 隻在 `public/assets/units3d/`（12 MB）。順手修好藍方女性髮飾多出的棕色底板（打包時照有沒有蓋到透明像素標成裁切）。驗過 vitest、lint、load-check（20/20）、ios:sim，也看過圖。
- **`7139d20b` 三個以上陣營的顏色**：合批與半透明逐隻畫兩條路都看過圖，和舊版並排一致。驗過 vitest、lint；整套閘門沒跑。

## 精確中斷點
1. **奧義爆光：程式寫完，未提交**（`git status` 裡的 7 個修改檔＋未追蹤的 `tests/BridgeUltImpact.test.ts`）。
   - 做法：爆光移出共用的 `drawOverlays`，舊管線的 `draw` 自己畫；新渲染器由 `BridgeCapture` 逐顆記成新段 `BridgeSegment.ULT_IMPACT`（加法、直立、planeY＝imp.y＋半徑）。`RenderSpec` §15 與檔頭已同步。
   - 已驗：lint 綠（寫測試前的狀態）、其他 2042 個測試綠、平地近拍看過（三種顏色都是完整的圓，比舊版明顯一些）。**沒驗**：高低差地形會不會被前面的高地塊切掉、真的戰鬥裡放出來的樣子、`perf:guard`（動到舊管線的繪製位置）、`r3d:capture-check`。
   - **唯一的紅是新測試自己**：假畫布缺 `save`、`restore` 等方法，`MaskRecorder` 建構失敗。`tests/MaskRecorder.test.ts` 有現成的 `fakeCtx()`，照它補。
   - `RenderPipeline.draw` 的註解現在有兩個「4.」，順手改編號。
   - `out/bridge_ref/BridgeGeometry.ts`（不進版控）補過一行，否則 lint 紅。
2. **主角輪廓：沒動手**。照 session-018 第 6 點，再加三件：模板要同時設 `stencilFuncMask` 與 `stencilWriteMask`（本體會把整個值寫成 1、剪影會加一）；硬邊法線外擴可能在轉角裂開，先看特寫，裂了就改成往 `UNIT_OUTLINE_SAMPLES` 個方向各偏移畫；粗細是 CSS px，要乘 worldScale 與 bufferScale。
3. **變羊：沒動手**。未追蹤的 `tools/assets/blender/export_sheep_glb.py` 還沒執行過（重量測沒在跑時才跑 Blender）。照 session-018 第 7 點，但有四個已知的坑：
   - `UnitModelStore.load` 用職業查 clip，查不到職業就丟例外；型錄要能給「這個檔自己的 clip 表」。
   - `UnitLayer` 對每隻都用「頭頂高度 ÷ MODEL_HEAD_TOP」縮放；羊的縮放是 1，也要由型錄給，不要寫「如果是羊」。
   - 羊要進 `unitModelManifest()`，不然第一次變羊算成開門後上傳。`tests/WorldGate.test.ts`、`UnitModelCatalog.test.ts` 要跟著改。
   - 羊不吃陣營換色；主角變羊時實例會重建，輪廓要跟著。羊的檔名不符合 `build-units.mjs` 的 `SKIN_FILE`，不要經過它的職業檢查。
4. **五項做完重跑整套閘門**：背景 `bash tools/ui-e2e/out/gates.sh`，約 25 分鐘，期間不改原始碼。
5. **第 9 點（沙漠影子與可讀性）：沒開始**。先讀 `.claude/skills/art-round/SKILL.md` 的定標與全域 `art-benchmark`，盲評兩位。
6. **文件：沒更新**。主資料夾 `docs/HANDOFF.md`、`docs/TODO.md` 還是舊的；TODO 第 37 行「PLAY 與 Inspector 的偶發紅」要改成上面的結論。
7. 未追蹤：兩個資料夾的 `.agent/`（探針與交接，不進版控）、上面兩個檔。背景沒有還在跑的指令。
8. 看圖工具：`node tools/ui-e2e/out/insp/close.mjs <輸出名> <female|hues|hero|sheep|任意> [--old]`，擺好單位近拍兩張到同資料夾；`hero` 與 `sheep` 兩種情境已寫好、還沒用過。`--biome=` 沒有作用，地形是隨機的。變體：`close_fade.mjs`（半透明）、`close_burst.mjs`（爆光）。

## 已驗證的死路清單
- Inspector 組單獨跑 6 次全綠不代表沒問題：點錯的機率約 15%，要用探針數局數。
- 長的 bash heredoc 裡放 python（含中文與單引號）會解析失敗，整段不執行：python 用 Write 工具寫成檔案再跑。
- Blender 匯出的 `alpha_threshold` 進不了 glb，只會標成 BLEND（4.2 之後），所以裁切在打包腳本標。
- 用 `ps | grep gates.sh` 等背景完成：Git Bash 的 `ps` 看不到參數，會立刻返回；改看紀錄檔最後一行。
- 等 e2e 時另外改 `engine/`：開發伺服器會即時讀到，不可以。
- session-017、018 的死路清單仍有效。

## 給下一棒的唯一啟動指令
讀本檔與 `session-018.md`，到 `C:/Git/_wt_r3d_seams` 先修好 `tests/BridgeUltImpact.test.ts` 的假畫布、補驗奧義爆光並 commit，再依「精確中斷點」2～6 做完，最後一次問使用者部署與 `CLAUDE.md`。
