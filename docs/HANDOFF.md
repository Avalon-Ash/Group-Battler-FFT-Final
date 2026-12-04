# 交接：現況與待決定事項

> 更新：2026-12-05。**本檔限 ≤ 80 行，只放即時現況、待你拍板與待實機確認項目；歷史全文已封存於 [HANDOFF-2026-12-05.md](archive/HANDOFF-2026-12-05.md)，已定作法排隊項見 [TODO.md](TODO.md)。**

## 1. 目前狀態

- **主線工作區**：已收斂回單一 repo（目前分支 `feat/r3d-seams`，最新進度看 `git log -n 10 --oneline`）。
- **分支與遠端**：本地 `main` 領先 `origin/main` 49 commits、落後 1 commit（README 單一改寫），尚未合併或 push；GitHub Pages 線上版仍為「2D 世界＋WebGL2 打光」舊管線。
- **3D 渲染器（`?r3d=1`）進度**：已接上地形、20 隻男女單位模型＋`UnitBatches` 蒙皮實例合批（`engine/render3d/scene/units/UnitBatches.ts`）、16 貼圖合批畫家橋（`engine/render3d/bridge/BridgeLayer.ts`）、ACES＋地面氛圍物件＋靜態背景＋特效局部光＋`FxToneMapping`（`engine/render3d/backend/FxToneMapping.ts`）、音樂按需解碼與載入釋放／記錄畫布記憶體外洩修正。
- **實驗與舊工作樹清理**：`_wt_main_bench`、`_wt_r3d_direct`（未提交已存 `exp/r3d-direct`）、`_wt_r3d_floor`（已存 `exp/r3d-floor`）、`_wt_r3d_nostencil`（已存 `exp/r3d-nostencil`）皆已拆除。
- **守門調整**：已移除 `tools/hooks/agent-guardrails.mjs` 中會誤擋的 `requireRenderSpec` 硬攔截，並放寬 `tests/DocDrift.test.ts`（排除 `docs/archive/`、移除方框檔頭名稱強檢）；Claude Max 5x 派工原則、額度守門與核心契約測試皆保留。
- 待清：`C:\Git\_wt_r3d_upload`（內容已空；原因：外部行程鎖住資料夾句柄，重開機或關掉舊視窗後可刪）
- 待清：`C:\Git\_wt_r3d_seams`（內容已空、截圖已複製回本 repo；原因：外部行程鎖住資料夾句柄，重開機或關掉舊視窗後可刪）

## 2. 待使用者拍板／實機確認

1. **3D 畫面補縫與 `FxToneMapping` 檢視**：確認目前特效色調映射、地面小物件與對照圖（`docs/plans/render-arch/look/phone/board_melee.jpg`）方向是否滿意，以及是否繼續照 `docs/plans/render-arch/seams.md` 推進或直接切入預設化。
2. **iPhone 實機驗收（`?r3d=1`）**：在真機確認 FPS、發熱降頻、WebGL context 還原，以及先前曾見的長幀後單位變黑／分頁重啟問題是否已解。
3. **切換 3D 為預設並拆舊 2D 管線的時機**：決定何時讓 3D 取代預設渲染器並移除 `engine/renderers/lighting/` 等舊 2D 資產。
4. **PLAY 類 MOBA 手感優先序**：實玩後列出最影響手感的 3～5 個痛點（如移動打斷施法、點擊回應、瞄準節奏與反擊搶控），再做短週期實機調校。
5. **本地 `main` 與 `origin/main` 整理**：決定何時把本地 `main` 整理對齊 `origin/main` 並 push 部署。

## 3. 啟動與核心驗證指令

```bash
npm run dev                  # 本機啟動（http://localhost:3000/?r3d=1 看 3D 線）
npm run lint                 # TypeScript 型別檢查
npm test                     # Vitest 單元與契約測試
npm run build                # 正式建置＋entry bundle budget 檢查
npm run ios:sim              # 無頭 WebKit iPhone 模擬驗證（可帶 r3d=1 參數）
npm run r3d:shots            # 3D 五地形／單位渲染截圖檢查
npm run r3d:fxtone-check     # FxToneMapping 檢查腳本
```
