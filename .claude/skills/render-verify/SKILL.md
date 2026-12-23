---
name: render-verify
description: 改到渲染或引擎生命週期之後的本機實跑驗證（runtime-smoke、perf:guard、r3d 檢查、截圖、coord 檢查）。改了 engine/renderers、engine/render3d、engine/graphics、engine/presentation、data/vfx、VisualMath、useGameApp 或 renderer/game facade，要宣告完成或審查這類 diff 之前使用。
---

# 渲染／生命週期實跑驗證

lint／test／build 全綠曾經交出凍結的畫面（METHODOLOGY §4 第 1 條）。宣告完成前依序跑完，任何一步失敗就停下找根因，不加安全網。

## 1. 靜態檢查
```bash
npm run lint && npm test && npm run build
```

## 2. 實跑（必做）
```bash
node tools/ui-e2e/runtime-smoke.mjs --shot            # 預設跑 4 秒真實 rAF（含對位、context 復原、手機尺寸）
node tools/ui-e2e/runtime-smoke.mjs --query=ults=0    # 有開關的功能，帶上對應的 query
```
- 只有 3D 一條渲染路徑（ADR 0066）。`engine/renderers/` 的畫法經畫家橋畫進 3D，改那裡也是改 3D 的畫面。
- 檢查：0 個頁面錯誤、有單位、`battleTime` 前進、相隔數秒的兩張畫布不同（抓凍結）。
- `--shot` 存到 `tools/ui-e2e/out/runtime-smoke.png`；需要人眼判斷時才讀這張圖（少截圖，省額度）。
- 使用者機器用 `msedge`；雲端容器設 `E2E_BROWSER_PATH=/opt/pw-browsers/chromium-1194/chrome-linux/chrome`。雲端畫面只能證明「有在動、沒報錯」，美術判斷留給使用者實機。

## 3. 畫面與效能
```bash
npm run perf:guard      # ＝ r3d:fidelity：五地形、一場凍住的混戰、一張玩家下指令的畫面，各兩張（3D 畫布、合成後），逐像素比對
```
- 證明「這次重構沒有改到畫面」就靠它：同一張顯示卡上正常是 0 差異，門檻只吸收驅動程式的雜訊（數字在 `docs/plans/render-arch/MEASUREMENT.md` §11）。不過時新、舊、差異圖在 `tools/ui-e2e/out/r3d-fidelity/`。
- 只能在錄製它的顯示卡上比（`tools/ui-e2e/baseline/r3d-fidelity/meta.json`）。別台機器寫「畫面比對未驗（顯示卡不同）」，不改基準。
- 不過而變動是預期的：**不准直接重錄**，改走 `rebaseline-fidelity` skill。
- 它看不到的：動態（移動、施放的連續畫面）、手機解析度、有開關的功能。改到那些另外截連續格自己看。
- 另外幾支照改動範圍跑：`npm run r3d:shots`（五地形截圖檢查，釘一般光）、`r3d:xray-check`、`r3d:load-check`、`r3d:boot-check`（失敗畫面與讀取頁；改到 `Render3DGate`、`index.html` 或 context 遺失的處理時跑）、`r3d:unit-washout`（單位被光洗白的比例）、`r3d:nan-check`（掃鏡頭找整片黑的壞像素；改到著色器、法線或模型時跑）。目前已知紅的項目列在 `docs/HANDOFF.md` §1，新出現的紅才算這次引入。
- 幀時間量測（`perf:frames`）只在使用者主螢幕跑，雲端與副螢幕的數字不可信；桌機量測一律用 RTX 4070。

## 4. 動到位置／高度／排序／發射點時再加
- `npm run verify:coords`（單位漂浮與陷進地裡）；`tests/CoordinateProtocol.test.ts` 的基準只減不增。
- 確認同一個 commit 已同步更新 `engine/renderers/RenderSpec.ts` 與所改檔案的方框檔頭。

## 5. 專題探針
現存可沿用的截圖腳本：`tools/ui-e2e/r3d-fidelity.mjs`（固定種子＋`__stepFrames` 的範本）、`runtime-smoke.mjs`。新的一次性探針寫在 `tools/ui-e2e/out/`（不進版控，AGENTS §3）；要長期保留就掛 npm script。
- **截圖要配同一幀的狀態**：用 `tools/ui-e2e/lib/diag.mjs`。`captureDiag` 在同一次 evaluate 裡取畫布和引擎狀態（battleTime、鏡頭、單位的格子／座標／血量／AI／效果），寫成同名的 `.png`＋`.json`；判斷時兩邊互相對照，數字對但畫面舊、畫面對但規則錯都要抓。
- **多步驟行為用情境鏈**：`createScenario` 從固定狀態出發，每一步推進固定幀數，再擷取並檢查中間狀態（例：施放 → 位移 → 落點 → 沒掉出場外），不只看最後結果。場上 0 個單位會直接判失敗（METHODOLOGY §4.11），結尾印 `Summary:` 行並回傳退出碼。修完用同一條情境重跑。

## 回報格式
一行一項：`lint/test/build`、`runtime-smoke`（battleTime 起訖）、`perf:guard`（各場景差異像素數）、`verify:coords`（有跑才寫）。沒跑的寫「未跑＋原因」。每一項標驗證四級（實跑／靜態／備妥未跑／未驗證，定義在 `agent-prompt` 回報格式）；手機與實機項目沒在實機跑過的，只能標「備妥未跑」或「未驗證」。
