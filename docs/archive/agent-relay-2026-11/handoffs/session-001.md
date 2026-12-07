# 交接 session-001（2026-11-24，主代理 Opus）

## 目標
使用者最新回饋（PLAY 主角標示）：
1. 主角輪廓光太強，改成 50% 透明。
2. 有輪廓光就不要腳下的橢圓光圈。
3. 腳下改用「網格的特效發亮」：讓主角站的那一格發亮（沿用現成的地塊光 LIGHT 層），不另外畫東西。

做完要：本機驗證（截圖看三種以上地形）、閘門、WORKLOG 新節（下一個節號 **DG**）、commit；push 要另外問使用者。

## 已完成項目與 Commit Hash
都已在 main 並 push 到 origin（Pages 已部署成功，run 45401683457）：
- `5f4343ac` PLAY 手機版面清查、主畫面入口交換鈕、主角輪廓光（WORKLOG §2 DC）
- `890fde91` 倒下的主角不描邊；輪廓程式省位元組（DC 收尾）
- `a6668b45` 技能鈕兩字縮寫；圖示美術輪代表素材關卡（DD）
- `c53554c2` 每招一個技能圖示（白線色底，lucide，執行時載入）（DE）
- `2b288f15` 地圖編輯工具列延後載入，進入點回到預算內（DF；進入點 256.6／257.5 kB）

## 精確中斷點
本輪（主角標示調整）**程式已改完、未提交**，working tree 變更：
- `constants/hud.ts`：`UNIT_OUTLINE.HERO` 加 `ALPHA: 0.5`、`TILE_LIGHT: 1.25`（地塊光強度，不透明度＝min(GRID_OVERLAY.LIGHT.MAX_ALPHA 0.5, 強度×GAIN 0.4)）；刪掉 `TACTICAL_DRAW.PLAYER_RING_*` 六個常數，瞄準圈脈動改用新的 `AIM_RING_PULSE_SPEED: 4`。
- `engine/renderers/units/UnitOutlinePass.ts`：`outlineKindOf` 改成 export（輪廓與地塊光共用的唯一判斷）；貼回時 `globalAlpha = c.alpha * style.ALPHA`。
- `engine/renderers/grid/GridRenderStrategy.ts`：`_markerTiles`（agents 迴圈用 `outlineKindOf` 記主角格）→ TERRAIN op 寫 `oLightCol`／`oLightInt`。
- `engine/renderers/tactical.ts`：刪掉 `drawPlayerRings` 與呼叫（腳下橢圓）。
- `engine/renderers/RenderList.ts`：**修 bug**：`RenderOp.clear()` 原本沒重設 `oLightCol`／`oLightInt`（以前沒人寫入所以沒發現），池子重用後上百格都亮。已加重設；`marker-count.mjs` 量到修後一幀只剩主角那一格。
- `tests/RenderOpClear.test.ts`（未追蹤，新檔）：擋上面那個 bug；沒修時紅、修後綠（已驗）。
- `tests/constants-snapshot.json`：同步上面常數。
- `engine/renderers/RenderSpec.ts`、`constants/terrain.ts`（PLAYER_MARK 註解）、`docs/DECISIONS.md`（UI 那條改成「頭上箭頭＋輪廓光＋腳下地塊光」）：文字同步。

已跑：tsc、`npm test` 177 檔 1642 則（加新測試前）、build（進入點 256.6 kB 過）、knip。
**還沒做**：
- 看 `tools/ui-e2e/out/marker-desk-run{1,2,3}.png`、`marker-phone-run{1,2,3}.png`（修 bug 後重拍，三個隨機地形，開打 1.5 秒後暫停的主角特寫；修 bug 前的截圖都不算數）。重點看：地塊光在沙漠、岩漿（地形本身就是金黃）上分不分得出來；太弱就調 `TILE_LIGHT`（上限被 `GRID_OVERLAY.LIGHT.MAX_ALPHA` 卡在 0.5，要更亮得考慮那個共用參數，先問使用者）。
- `npm test`（含新測試）、`npm run perf:guard`、`node tools/ui-e2e/runtime-smoke.mjs`、`E2E_ONLY=play npm run e2e:ui`。
- WORKLOG §2 **DG**、HANDOFF 下一節號改 DH、§3 實機確認項更新（輪廓 50%、腳下地塊光），然後 commit；問使用者要不要 push。

## 已驗證的死路清單
- 進入點預算：不能放寬門檻（CLAUDE.md）；省位元組會被 CI 和本機 zlib 差幾 bytes 打敗（本機 257,499 過、CI 257,502 失敗）。要空間就把首屏用不到的元件延後載入（DF 的做法）。
- lucide 圖示不能直接 import 進元件：會進預載的 `vendor-ui`，初始載入預算只剩約 3 kB；改用 `public/assets/ui/skill_glyphs.json` 執行時載入（DE）。
- lucide 的 `angry`、`music`、`waves` 是轉發別名檔，沒有 `__iconData`；要用正式名稱。
- Git Bash 的 `node -e "..."` 雙引號裡有反引號會被當成指令替換執行（本輪踩過一次）；含反引號的文字先 Write 成檔再讀。
- Git Bash 會把開頭是 `/` 的參數改寫成 Windows 路徑（`/engine/...` → `C:/Program Files/Git/engine/...`）；vite ssrLoadModule 的路徑寫死在腳本裡。
- PLAY e2e「iPhone 直向畫面裡沒有敵人」是偶發（看隨機站位），DF 時連兩次；不是這幾輪改動造成的。

## 給下一棒的唯一啟動指令
```
讀 .agent/handoffs/session-001.md，從「精確中斷點」的「還沒做」第一項接著做（先看 marker-*-run*.png 判斷地塊光夠不夠亮），完成後 commit 並問使用者是否 push。
```
