# 交接 session-007（2026-11-28 約 03:35，主席 Fable 5.2）

> **04:20 更新：這份交接已經作廢。** 使用者之後指示「不換班繼續作完」，原工作階段把剩下的步驟做完了：外觀調整、預設開關與自動關閉、閘門、盲評、收尾文件，合併進 `main`（`9c66bca5`）並 push，Pages 部署成功（run 46062101624）。`exp/visual-lighting` 已刪。現況以 `docs/HANDOFF.md`（§1 打光、§2 O、§3）與 `docs/WORKLOG.md` §2 DQ 為準；下面的內容只留作紀錄，不要照著做。

## 目標

使用者 2026-11-28 的授權（原話）：「我把你強度調到高了／你全權處理弄好你滿意就回主線部署／我睡醒看」。

這句話同時是「合併進 `main`」與「`git push`（觸發 GitHub Pages 部署）」的明確同意，條件是主席自己對成果滿意。在那之前的授權：「0001 改！畫面證明自己鎖死自己沒意義。抓眼睛最重要」「接進去跑看看」「你全權處理。退路都是 git」。

要交付的東西：WebGL2 打光通道（ADR 0029）在 `exp/visual-lighting` 調到好看、閘門全過、收尾文件寫完，合併進 `main` 並 push，確認 Pages 部署成功。

工作資料夾 `C:\Git\Group-Battler-FFT-Final`，分支 `exp/visual-lighting`（從 `main` 的 `3b2d083e` 分出）。開案書：`docs/plans/lighting-pass.md`（§7 有階段 A～E 的紀錄）、`docs/plans/visual-experiment.md`（§1～§14 是前情）。

## 已完成項目與 Commit Hash

都在 `exp/visual-lighting`，沒有合併、沒有 push。

| Commit | 內容 |
| :-- | :-- |
| `98606b0d` | 開案書 visual-experiment（定標、評分錨點） |
| `ea1935e5` | 烘焙的主光與三階色帶收進 `bake_common.py`（重構前後逐像素 0 差異） |
| `bac6c919` → `1e6406ce` | 烘焙打光預設 `--lighting`；盲評判定不量產，本工作階段已 revert |
| `4a9e2551` | 分層亮度探針 `npm run perf:layers`（F0） |
| `1f67d050` | 技能特效長條圖 `npm run perf:vfx-strip`（F3 前置） |
| `fa6ac90d`、`1a8cb675` | 盲評原文、F4 本機圖生 3D 調查（`docs/plans/visual-experiment/`） |
| `4454108b`、`827309d0`、`a27668b4`、`3f306294`、`315a17e0` | Canvas 2D 壓暗試作（已由 `e5f994f3` 全部還原成 main 的值） |
| `819386b8` | 離線 WebGL 原型 `tools/ui-e2e/lit-proto.mjs`、ADR 0029（提議） |
| `3e747dad` | 開案書 lighting-pass |
| `3f1ab0d8` | 階段 A：ADR 0029 採用、0001 標已取代，`AGENTS.md`／`CLAUDE.md`／`METHODOLOGY.md`／`DECISIONS.md` 同步 |
| `e5f994f3` | 階段 B：Canvas 2D 壓暗試作還原 |
| `96b18612` | 階段 C1：世界改畫離屏畫布，通道原樣貼回 |
| `be220bcd` | 階段 C2：打光與後製（`?lit=1` 才開） |
| `87e3cf54` | 階段 D：直立物遮罩、投影、接觸暗部 |
| `bdce4bf7`、`115f0153`、`396479ce` | 階段 E：量測與盲評（關 4.3、開 6.0；手機模擬 FPS 少三到四成） |

階段 A～E 是排程任務 `fft-lighting-pass-overnight` 在另一個工作階段跑的（01:40～02:45）。

## 精確中斷點

正在做「調外觀＋改預設開關＋跑閘門」，改動**還沒 commit**。

未提交的修改（都是這個工作階段做的，方向已看圖確認，要保留）：

- `constants/lighting.ts`：新增 `INFO_COVERAGE` 2.6、`GLOW_COVERAGE` 1.8、`UNIT_FILL`、`GLOW_LIGHT`、`UNIT_LIGHT.ON_OBSTACLE` 0.45；調整 `UNIT_LIGHT`（強度 4.4、範圍 300、高度 95、前移 40、KNEE 0.10、顏色更暖）、`BASE`（環境光壓低、月光 1.0、`skyAmbient` 1.5）、`BLOOM.THRESHOLD` 1.0、`EMISSIVE_GAIN` 1.8；`BIOME` 加 FOREST（彩度 0.64）與 DESERT（彩度 0.7、月光與環境光往中性）。
- `engine/renderers/lighting/shaders.ts`、`LightingPass.ts`：`tag()` 多收 `drape`，地塊 op 的基礎疊層畫進玩法標示遮罩、貼地法陣畫進特效遮罩；單位同時從兩張遮罩挖掉自己；特效餘光（上一幀泛光縮小抹開後當光源，`tGlowA／B`）；單位保底受光；點光打在障礙物上減弱；render target 不完整或 context 遺失時 `blitUnlit` 原樣疊回。
- `engine/renderers/RenderPipeline.ts`：`lit?.tag(...)` 多傳 `this.groundDrape`。
- `constants/render.ts`、`LightingGate.ts`：`LIT_DEFAULT_ON` 改 true，觸控裝置（`isMemoryConstrainedDevice`）預設一律關；`?lit=0|1` 仍可覆寫。
- `tools/ui-e2e/render-fidelity.mjs` 網址固定加 `&lit=0`；`tools/ui-e2e/lib/frozen-battle.mjs` 的 `openFrozenPage` 預設 `&lit=0`（保真基準與分層探針只對應 Canvas 2D 路徑）。
- `tests/constants-snapshot.json`：`LIT_DEFAULT_ON` 與 `LIGHTING` 區塊已同步（用未進版控的 `tools/ui-e2e/out/sync-lighting-snapshot.mjs`；之後再改 `LIGHTING` 要重跑它）。

未追蹤：`.agent/`（交接檔，不進版控）、`.claude/launch.json`（本機預覽用的 dev server 設定，埠 5199；可留可刪，不要 commit 除非使用者要）。

未提交改動上已驗證的：`npm run lint` 過；`npm test` 1704 項過（快照同步後 `ConstantsBarrel` 單獨重跑過，整批還沒重跑）；`npm run build` 過，進入點 257.4／257.5 kB；`runtime-smoke` 預設（打光開）與 `--query=lit=0` 都 PASS；`node tools/ui-e2e/lit-shots.mjs` 六張 0 個頁面錯誤，圖在 `tools/ui-e2e/out/lit-engine/`（看過，森林、沙漠、冰原、岩漿、虛空都可接受）。

背景閘門（task `berfx32sp`）交接當下還在跑：`npm run perf:guard` 接 `npm run e2e:ui`，log 在 `tools/ui-e2e/out/gate_perf_guard.log`、`gate_e2e_ui.log`（每個檔最後一行是 `exit=`）。交接時看到 `ALL FIDELITY CHECKS PASSED`，perf-ab 正在跑。**這一輪的結果不能直接採信**：跑到一半時我做了一次 `git stash`／`git stash pop`（為了 revert `bac6c919`），來源檔短暫回到舊版，vite 可能熱重載過。下一棒要等它結束後重跑一次。

交接後補記（背景閘門 03:4x 結束，結果仍要重跑才算數）：`perf:guard` exit 0（保真六張全過、`[PERF_ASSERT] ALL performance guardrails PASSED`）；`e2e:ui` exit 1，2 項失敗，看到的一項是「no console/page errors：Invalid hook call」。這個 React 錯誤很像 vite 在測試中途熱重載造成的（就是我 stash 的那一下），但沒有證實；下一棒在來源檔不動的情況下重跑 `npm run e2e:ui`，還失敗就查是不是打光預設開啟造成的（加 `?lit=0` 對照）。

還沒做的（依序）：

1. 重跑閘門：`npm run lint && npm test && npm run build && npm run knip`、`node tools/ui-e2e/runtime-smoke.mjs`、`npm run perf:guard`、`npm run e2e:ui`（`e2e:play` 有既有偶發，見 HANDOFF §2 D）。閘門跑的時候不要動來源檔、不要 stash。
2. 自己看會動的畫面：`node tools/ui-e2e/lit-shots.mjs --walk 60`；本機預覽 `.claude/launch.json` 的 `tactical-dev`（`http://localhost:5199`，預設就是打光開）看開戰前編輯模式、PLAY 模式、換場景轉場、結算模糊。
3. 盲評：重拍六張後做匿名、左右隨機的對照板，兩位 `reviewer` 子代理（Sonnet）各自獨立評，取低分；目標是戰鬥幀打光開高於關、可讀性那項不低於 1。評分表在 `visual-experiment.md` §3。
4. 清理：刪 `tools/ui-e2e/lit-proto.mjs` 與 `package.json` 的 `proto:lit`（引擎版已取代；ADR 0029 的證據改列 commit `819386b8`，`layer-luma-probe.mjs` 第 12 行與 `visual-experiment.md` §13、`lighting-pass.md` 開頭的引用一併改）；`docs/F0_LAYER_PROBE_REPORT.md`、`docs/F3_VFX_STRIP_REPORT.md` 的結論寫進 WORKLOG 後刪除（`visual-experiment.md` §7 有引用前者）。
5. 文件：ADR 0029「後果」那句「預設開或關…由使用者決定」改成已決定（桌機開、觸控關）；`docs/plans/lighting-pass.md` §7 加一段這一輪的調整與結果；`docs/WORKLOG.md` 加 §2 DQ（含合約效果紀錄表，因為動了 `AGENTS.md`、`CLAUDE.md`）；`docs/HANDOFF.md` 更新 §1、§2，§3 加實機要看的項目（iPhone 加 `?lit=1` 看幀數與畫面、桌機看光影）。`docs/ARCHITECTURE_WHITEPAPER.md` 要不要補一段看 `tests/WhitepaperDrift.test.ts`。
6. 分批 commit（程式、工具、文件分開；訊息結尾 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`），然後合併進 `main`（`git checkout main && git merge --no-ff exp/visual-lighting`），在 main 上再跑一次 lint／test／build，`git push origin main`。
7. 確認部署：`gh run list --workflow=deploy.yml --limit 1`；deploy 步驟失敗就 `gh workflow run deploy.yml --ref main`（HANDOFF §2 D）。CI 只跑 lint 與單元測試。
8. 最後回報給使用者（繁體中文）：合併與 push 的 commit、部署結果、量到的數字、沒驗證的事（iPhone 實機、WebKit、context 遺失路徑）。

## 已驗證的死路清單

- **只調烘焙打光（輪廓光、遮蔽、金屬亮帶）**：64 px 原尺寸下和現況分不出來，兩位評審都判不量產。已 revert。
- **只在 Canvas 2D 裡壓暗環境加六角光池**：做得到明暗，做不到衰減、投影、受光面；使用者看過說不夠，已還原。
- **用亮度門檻判定特效自發光**：森林地塊彩度與沙漠岩柱亮度都高過特效，整片草地會被當成發光。要用遮罩（`LightingPass.tag`）。
- **世界畫在透明底再貼回、期望關閉打光時 0 差異**：邊緣半透明混合會差一點；C1 的做法是關閉時完全不走離屏路徑。
- **點光高度 35（原型值）**：地面受光角度太斜，光池幾乎看不到、樹反而被打亮。現在是 95。
- **沙漠用共用的藍色月光加彩度 0.5**：沙變粉紫。已用群系覆寫處理。
- **Codex 在獨立 clone 同時跑兩個任務**：第一個任務的殼層指令全部沒回應、白跑一次；單獨跑就正常。Codex 週額度 11-28 00:46 已重設，但 HANDOFF 記使用者 11-23 說本專案這週不用 Codex，沒有新指示前不要用。
- **Bash heredoc 寫含反斜線或 `\n` 字面值的腳本**：會被吃掉。用 Write 工具寫檔再執行。
- **閘門在跑時 stash 或編輯來源檔**：vite 會熱重載，結果不可信。

## 給下一棒的唯一啟動指令

```
cd C:\Git\Group-Battler-FFT-Final; git branch --show-current; git status --short; Get-Content tools\ui-e2e\out\gate_perf_guard.log -Tail 3; Get-Content tools\ui-e2e\out\gate_e2e_ui.log -Tail 3
```

確認在 `exp/visual-lighting`、未提交的檔案和「精確中斷點」列的一致之後，從「還沒做的」第 1 項開始。
