# 待辦事項（已決定作法・排隊中）

> 本檔記錄「作法已確定、排隊等待實作」的工作，做完即刪；尚待拍板或需實機確認的問題放在 [HANDOFF.md](HANDOFF.md)。

## A. 3D 渲染線收尾（作法：`docs/plans/render-arch/seams.md`）

- [ ] **補縫與外觀收尾**：依實機／對照圖回饋完成 `engine/render3d/` 視覺調校與 `engine/render3d/backend/FxToneMapping.ts` 收尾（開始條件：使用者確認 `feat/r3d-seams` 畫面方向）。
- [ ] **iPhone 真機檢查點**：部署測試版驗證 `?r3d=1` 實機 FPS、記憶體穩定度與 context 還原（開始條件：外觀與補縫收尾完成）。
- [ ] **切換預設並移除舊 2D 世界／打光管線**：確認 3D 達標後，將預設渲染切為 3D，清除 `engine/renderers/lighting/` 及相關舊 2D 繪製／遮罩碼以釋放維護與 bundle 空間（開始條件：iPhone 真機驗收通過且使用者同意）。
- [ ] **整理 `main` 與遠端同步**：視需要合併核准項目並決定是否對齊／推送至 `origin/main`（開始條件：使用者明確逐項同意）。

## B. PLAY 類 MOBA 手感線

- [ ] **蒐集前 3～5 個手感痛點**：請使用者實際遊玩 PLAY 模式，聚焦記錄操控卡手點（輸入緩衝、移動／施法取消、點擊命中容差、技能瞄準與反擊邏輯 `engine/systems/ui/UICommandSystem.ts`、`hooks/useGameInput.ts`）（開始條件：使用者提供實玩痛點清單）。
- [ ] **短週期手感調校**：直接針對痛點修改並由使用者當場重玩驗證，不額外疊加鎖死手感的機械式測試牆（開始條件：痛點清單確定）。

## C. 低優先技術債（不阻斷主線）

- [ ] **漸進啟用嚴格空值檢查**：評估在 `tsconfig.json` 分階段導入 `strictNullChecks`（優先覆蓋核心模擬層，取代部分脆弱的正則檢查）。
- [ ] **Repo 資產減肥與授權補齊**：評估將 `public/` 與大型二進位基準圖移出主 Git 歷史（LFS 或外部資產），並補上正式 `LICENSE` 檔。
