# 外部評估報告與本地整頓說明（2026-12-05）

> 對象：給接手／主導 `Group-Battler-FFT-Final` 的 Claude 主代理審閱。  
> 原則：全部敘述只基於實碼、`git` 歷史與實測指令結果；本檔刻意留在未追蹤狀態（未 commit、未 push），方便你直接 `git show` 審查三筆整理 commit，對有疑慮的單筆隨時討論或退回。

---

## 1. 緣起與不可動的前提

1. 使用者先要求針對 GitHub 遠端（`origin/main`）做一次不加情緒價值的工程評比，隨後告知最新 3D 線在本地工作樹，並授權進行本地整頓。
2. 整頓前已明確對齊四條硬限制：
   - **不丟任何程式碼與未提交實驗**：所有未提交改動先過檢查或完整 snapshot 進獨立 `exp/*` 分支並拉回主 repo，才拆多餘工作樹資料夾。
   - **不動 `main`、不 merge 進 `main`、不 `git push`**。
   - **保留 Claude Max 5x 派工原則與額度／安全守門**：不改寫 `CLAUDE.md` 的派工表、席位規則與鐵律，不拿掉 `[opus-ok]`、`[codex-cost-ok]`、`loopGuard`、防破壞性 `push`、防 junction `npm install`、防 `git worktree remove --force`。
   - **只拆真正高摩擦、已造成誤攔或情境污染的少數項目**，保留所有實質模擬與合約測試。

---

## 2. 初始評估報告（兩階段）

### 階段一：僅看 GitHub 遠端（`origin/main`）時的評級 — B（偏 B-～B+）

- **看得到的硬實力（A 級底盤）**：
  - 170 招資料驅動技能、四時機動作管線、決定性固定步長模擬與亂數分流、開戰快照＋指令紀錄回放（含 seek/undo）、AI 模式圖＋行為樹、無畫面批次平衡與指紋基準。
  - 15 個核心大檔抽查結果為 0 `as any`、0 `: any`、0 `@ts-ignore`、0 `TODO/FIXME`；CI（`lint` + `vitest` + `check-bundle-budget.mjs` + 部署）連續通過。
- **當時看到的扣分項**：
  - 遠端仍停在「Canvas 2D＋WebGL2 打光（iPhone 實測 0.6 FPS／分頁被殺、遮罩串流回退）」與「3D 新渲染器只到第 1/8 步」。
  - Repo 體積達 329 MB（二進位資產與大圖直接進 Git）、缺少 `LICENSE`、`tsconfig.json` 未開 `strict`（沒有 `strictNullChecks` / `noImplicitAny`）。
  - 遠端還留著多座高摩擦假牆與漏網模擬 bug（當時依據 `docs/archive/plans/walls-audit-recommendations.md` 的盤點）。

### 階段二：納入本地 `_wt_r3d_seams` 與本地 `main` 後修正 — 上修至 A-（85–88 分）

檢視本地端後確認先前的許多問題已在過去五天內推進或解決，綜合評級上修至 **A-**，渲染工程由 **C+ 跳升至 A-**：
- **3D 路線已過最硬的門檻**：`engine/render3d/` 已擴展至 38 個檔案，包含自寫 three.js r187 蒙皮實例合批（`engine/render3d/scene/units/UnitBatches.ts`，ADR 0043）、16 貼圖合批畫家橋（`engine/render3d/bridge/BridgeLayer.ts`，ADR 0042），將 40 人加奧義的 draw call 從 2,472 壓到 ~210。
- **資產、效果與記憶體修復**：20 隻男女模型壓成 12 MB（512 圖集）、3D 變羊、PLAY 金色模板輪廓、ACES＋地面氛圍物件＋靜態背景＋特效局部光＋`FxToneMapping`、音樂改按需解碼、記錄畫布外洩修復與載入／釋放管線。
- **舊假牆已拆一半**：`integ/overnight` 已將 63.6 KB 的 `constants-snapshot.json` 退役、把假物件池改為工廠函式，並修復該輪列出的邏輯 bug。

### 納入本地後仍留存的 4 個實質痛點

1. **工作樹與分支高度碎片化**：主資料夾停在 `feat/r3d-bridge`，`main` 與 `origin/main` 分岔（`ahead 49, behind 1`），最新 83 個 commit 與 9 個未提交的 `FxToneMapping` 檔案裸奔在 `_wt_r3d_seams`，旁邊還散落 `_wt_r3d_direct`（20 未提交）、`_wt_r3d_floor`（12 未提交）、`_wt_r3d_nostencil`（17 未提交）、`_wt_r3d_upload`、`_wt_main_bench`。
2. **`docs/HANDOFF.md` 膨脹至 63.9 KB**：被 `CLAUDE.md` 以 `@docs/HANDOFF.md` 常駐載入，裡面堆滿已凍結的 2D 打光長篇細項、過時的 ADR 0040 排程與已合併分支紀錄，極易讓新開工作階段被舊上下文帶偏。
3. **少數仍在製造誤殺或摩擦的機械護欄**：`requireRenderSpec` 會對 3D 或非 2D 任務做關鍵字硬拒絕；`DocDrift.test.ts` 沒有排除歸檔目錄，並強制檢查程式碼 ASCII 方框檔頭格式。
4. **PLAY 類 MOBA 手感線停擺，且 `tsconfig.json` 仍未開 `strict`**。

---

## 3. 本次整頓做了什麼、為什麼這樣做

### A. Git 收斂與工作樹清理（零遺失）

| 項目 | 處置方式 | 留存證據／位置 |
| :--- | :--- | :--- |
| `_wt_r3d_seams` 未提交 `FxToneMapping`（7 改＋2 新） | 先通過 `npm run lint` 與 35 項 `Render3DContract` / `Render3DBridge` / `ToolsReferenced` 測試，再單獨 commit | `feat/r3d-seams` commit `1ac728a8` |
| `_wt_r3d_seams` 未追蹤手機截圖（6 張 `*.png`） | 拆資料夾前完整複製回主 repo | `docs/plans/render-arch/look/phone/` |
| `_wt_r3d_direct`（未提交 20 項） | 全部 stage（排除 `.agent/`、`dist/`、`tools/ui-e2e/out/`）並 commit，fetch 回主 repo 後拆資料夾 | 分支 `exp/r3d-direct`（`894a5fd2`） |
| `_wt_r3d_floor`（未提交 12 項） | 同上備份後拆資料夾 | 分支 `exp/r3d-floor`（`8d8aa937`） |
| `_wt_r3d_nostencil`（未提交 17 項） | 自 `030ae1c6` 新開分支備份並 fetch 回主 repo 後拆資料夾 | 分支 `exp/r3d-nostencil`（`6b5df8a1`） |
| `_wt_main_bench`、`measure/main-bench` | 確認與主 repo `measure/main-bench`（`c72a0274`）一致後拆資料夾 | 分支留在主 repo |
| `_wt_r3d_upload`、`_wt_r3d_seams` 資料夾殘留 | 內部檔案已清空；因根目錄句柄被外部行程鎖住，依工作樹收尾規範**不強殺外部行程**，改記於 `docs/HANDOFF.md` `待清：` | `docs/HANDOFF.md` |

主資料夾 `C:\Git\Group-Battler-FFT-Final` 已切至 `feat/r3d-seams`；`main` 與 `origin/main` 全程未動。

### B. 拆掉 2 處假牆，保留真正安全網（commit `a4df226d`）

1. **移除 `tools/hooks/agent-guardrails.mjs` 中的 `requireRenderSpec` 硬拒絕（同步更新 `tests/HarnessContract.test.ts`）**：
   - **理由**：`requireRenderSpec` 只靠正則比對 prompt 字串是否出現 `engine/renderers`／`錨點` 卻沒出現 `RenderSpec`，就直接 `deny`。在世界渲染已轉向 `engine/render3d/`（`RenderSpec §15` 與 `WorldSpace`）的情況下，這條規則只會逼人往 prompt 塞通關關鍵字，卻提供不了實質架構檢查；同時，真正有用的「編輯渲染檔案後於該 session 提醒一次實跑驗證（`dueRenderReminders`）」已完整保留。
2. **調整 `tests/DocDrift.test.ts`**：
   - 新增 `docs/archive/` 排除清單，讓封存歷史文件可以真實保留舊路徑與舊欄位名稱而不觸發漂移誤報（`WORKLOG.md` 原本就有同類排除）。
   - 移除「方框檔頭第一行模組名必須出現在程式碼中」的形式檢查；保留「有效文件／註解內的 repo 路徑必須存在」與「禁用舊狀態欄位」兩項實質檢查。
3. **明確未動、完整保留的防線**：
   - `CLAUDE.md` 第 1–68 行（角色定位、鐵律、架構不變式摘要、Max 5x 子代理與模型分級表、席位與授權、skill 觸發句表）。
   - `AGENTS.md`、`docs/METHODOLOGY.md`、`.claude/agents/*.md`、`.claude/skills/**`、`.codex/**`。
   - `agent-guardrails.mjs` 其餘全部規則：`[opus-ok]`、`[codex-cost-ok]`、`start_session` 必指定 `model`、防破壞性 `push`、防 junction `npm install`、防 `git worktree remove --force`、`loopGuard`、`dueRenderReminders`、`BASELINE_REMINDER`。
   - 全數合約與不變式測試（`RngSplit`、`LayerBoundary`、`UIBoundary`、`Render3DContract`、`LoadReleaseContract`、`AdrIndex`、`check-bundle-budget.mjs`）。

### C. 文件瘦身與分工重整（commit `89aa7966`）

- **零遺失封存**：將原本 63.9 KB 的 `HANDOFF.md` **一字不差**（SHA256 驗證一致）複製封存至 `docs/archive/HANDOFF-2026-12-05.md`。
- **重寫 `docs/HANDOFF.md`（壓縮至 3,415 bytes、≤ 80 行）**：只放三類資訊——當前分支與 3D／清理狀態、需使用者拍板或實機確認的 5 項問題、啟動與驗證指令。大幅降低每輪對話 `@docs/HANDOFF.md` 的無效上下文消耗，避免代理誤讀已凍結的 2D 舊帳。
- **建立 `docs/TODO.md`**：把作法已定、排隊中的任務明確切為 **A. 3D 渲染線收尾**、**B. PLAY 類 MOBA 手感線**、**C. 低優先技術債**。
- **`CLAUDE.md` 僅更新第 69–76 行 `## 文件分工`**：補上 `docs/TODO.md` 與 `docs/archive/` 說明。

---

## 4. 驗收證據與審查入口

三筆本地整理 commit 均已通過以下全套檢查（在最後一次修改後重跑）：

- `npm run lint`（`tsc --noEmit`）：exit `0`
- `npm test`（`vitest run`）：**238 個測試檔、2,091 項測試全數通過**（exit `0`）
- `npm run build`（`vite build && node tools/check-bundle-budget.mjs`）：exit `0`（`entry` 257.4 kB / budget 257.5 kB；`initial` 381.3 kB / budget 383.2 kB）

逐筆審查或退回入口（皆位於 `feat/r3d-seams`）：
1. `1ac728a8`：`feat(r3d): separate FX tone mapping pass and check script (FxToneMapping)`
2. `a4df226d`：`chore(guardrails): remove requireRenderSpec hard-deny and DocDrift box-header check, allow docs/archive`
3. `89aa7966`：`docs: archive 64KB HANDOFF, write concise HANDOFF (<=80 lines) + TODO, update CLAUDE.md doc map`

若對其中某一項拆牆或文件改法有不同意見，只需針對該單筆 `git show <sha>` 檢視或單獨調整，不影響其他工作或任何已保存的實驗分支。
