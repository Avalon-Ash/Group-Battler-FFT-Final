---
name: render-verify
description: 改到渲染或引擎生命週期之後的本機實跑驗證（runtime-smoke、perf:guard、r3d 檢查、截圖、coord 檢查），2.5D 與 3D 兩條管線。改了 engine/renderers、engine/render3d、engine/graphics、engine/presentation、data/vfx、VisualMath、useGameApp 或 renderer/game facade，要宣告完成或審查這類 diff 之前使用。
---

# 渲染／生命週期實跑驗證

lint／test／build 全綠曾經交出凍結的畫面（METHODOLOGY §4 第 1 條）。宣告完成前依序跑完，任何一步失敗就停下找根因，不加安全網。

## 1. 靜態檢查
```bash
npm run lint && npm test && npm run build
```

## 2. 實跑（必做）
```bash
node tools/ui-e2e/runtime-smoke.mjs --shot            # 預設跑 4 秒真實 rAF
node tools/ui-e2e/runtime-smoke.mjs --query=glow=1    # 有開關的功能，帶上對應的 query
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1     # 3D 管線（含對位、context 復原、手機尺寸）
```
- **雙管線都要驗**（ADR 0048、0049）：網頁預設是 3D，但工具經 `tools/ui-e2e/lib/renderer-pin.mjs` 開頁，網址沒寫 `r3d` 就釘在 2.5D。所以不帶 query 的那條驗的是 2.5D，3D 要明寫 `--query=r3d=1`。改到兩邊共用的部分（模擬的呈現、特效、HUD、`engine/presentation`）兩條都跑；只改 `engine/render3d` 至少跑 3D 那條，只改 `engine/renderers` 至少跑 2.5D 那條。
- 檢查：0 個頁面錯誤、有單位、`battleTime` 前進、相隔數秒的兩張畫布不同（抓凍結）。
- `--shot` 存到 `tools/ui-e2e/out/runtime-smoke.png`；需要人眼判斷時才讀這張圖（少截圖，省額度）。
- 使用者機器用 `msedge`；雲端容器設 `E2E_BROWSER_PATH=/opt/pw-browsers/chromium-1194/chrome-linux/chrome`。雲端畫面只能證明「有在動、沒報錯」，美術判斷留給使用者實機。

## 3. 保真與效能
```bash
npm run perf:guard      # 保真 Canvas 2D 6 張 + 打光 6 張 + perf A/B；失敗的畫面在 tools/ui-e2e/out/fidelity/、out/fidelity-lit/
```
- 打光那組只能在錄製它的顯示卡上比（`baseline/fidelity-lit/gpu.json`）；別台機器在這一步失敗時寫「打光保真未驗（顯示卡不同）」，不改基準。
- 保真失敗而變動是預期的：**不准直接重錄**，改走 `rebaseline-fidelity` skill。
- 要證明「畫面沒變」（重構、搬常數），不能拿兩次執行的 meanAbsDiff 比：同一台機器、不同次執行就會漂移（2026-10-29 O5a：程式碼沒變，`battle_frozen` 0.001→0.164）。做法是同環境 A/B：同一次執行裡切換改前（HEAD）與改後程式碼，各截同一組場景，逐像素比較，要 0 差異；刻意的畫面變更則用遮罩證明差異只在預期範圍內。
- 幀時間量測（`perf:frames`）只在使用者主螢幕跑，雲端與副螢幕的數字不可信。
- `perf:guard` 與保真基準只涵蓋 2.5D。改到 3D（`engine/render3d`、`constants/render3d.ts`、3D 素材）另跑：`npm run r3d:shots`（五地形截圖檢查，釘一般光）、`npm run r3d:xray-check`、`npm run r3d:load-check`、`npm run r3d:unit-washout`（單位被光洗白的比例）、`npm run r3d:nan-check`（掃鏡頭找整片黑的壞像素；改到著色器、法線或 3D 模型時跑）。目前已知紅的項目列在 `docs/HANDOFF.md` §1，新出現的紅才算這次引入。

## 4. 動到位置／高度／排序／發射點時再加
- `npm run verify:coords`（`--flicker` 查振盪）；`tests/CoordinateProtocol.test.ts` 的基準只減不增。
- 確認同一個 commit 已同步更新 `engine/renderers/RenderSpec.ts` 與所改檔案的方框檔頭。

## 5. 專題探針
現存可沿用的截圖腳本：`tools/ui-e2e/faction-shot.mjs`（固定種子＋`__stepFrames` 的範本）、`render-fidelity.mjs`、`runtime-smoke.mjs`。新的一次性探針寫在 `tools/ui-e2e/out/`（不進版控，AGENTS §3）；要長期保留就掛 npm script。
- **截圖要配同一幀的狀態**：用 `tools/ui-e2e/lib/diag.mjs`。`captureDiag` 在同一次 evaluate 裡取畫布和引擎狀態（battleTime、鏡頭、單位的格子／座標／血量／AI／效果），寫成同名的 `.png`＋`.json`；判斷時兩邊互相對照，數字對但畫面舊、畫面對但規則錯都要抓。
- **多步驟行為用情境鏈**：`createScenario` 從固定狀態出發，每一步推進固定幀數，再擷取並檢查中間狀態（例：施放 → 位移 → 落點 → 沒掉出場外），不只看最後結果。場上 0 個單位會直接判失敗（METHODOLOGY §4.11），結尾印 `Summary:` 行並回傳退出碼。修完用同一條情境重跑。

## 回報格式
一行一項：`lint/test/build`、`runtime-smoke`（battleTime 起訖）、`perf:guard`（各場景 meanAbsDiff）、`verify:coords`（有跑才寫）。沒跑的寫「未跑＋原因」。每一項標驗證四級（實跑／靜態／備妥未跑／未驗證，定義在 `agent-prompt` 回報格式）；手機與實機項目沒在實機跑過的，只能標「備妥未跑」或「未驗證」。
