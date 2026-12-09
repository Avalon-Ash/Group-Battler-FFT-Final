[codex-cost-ok] 新渲染器（`?r3d=1`）的變羊：中了變羊的單位，3D 本體換成一隻 3D 羊。工作資料夾 `C:/Git/_wt_r3d_seams`（獨立 clone，分支 `feat/r3d-seams`）。全部用繁體中文，句子短、白話。

## 目標
現在同時畫 3D 原角色和一張 2D 羊。改成只有一隻 3D 羊；效果結束換回原角色；死掉的單位是原角色的屍體。舊渲染器的畫面完全不變。

## 先讀（只讀這些就夠）
- `AGENTS.md`、`engine/renderers/RenderSpec.ts` §15 的「單位」、所改每個檔案的方框檔頭。**改到位置、高度、縮放、排序、模板的規則時，在同一份改動裡同步更新 RenderSpec §15 與檔頭。**
- `data/units/appearance/unitModels.ts`、`engine/render3d/scene/units/UnitLayer.ts`、`UnitModelStore.ts`、`engine/renderers/units/painters/UnitBodyPainter.ts`。
- 驗收 `tests/Render3DSheep.test.ts`（先看它要什麼）。

## 已定的做法
- 型錄（`unitModels.ts`）是唯一知道「羊」的地方。新增並匯出：
  - `UnitModelSpec { clips; scale: number | null; recolor: boolean }`：`scale` null＝照頭頂高度導出（現在的算法），數字＝直接用；`recolor` false＝不吃陣營換色。
  - `UNIT_BODY_SWAPS`：外觀狀態（`SpecialVisualStatus`）→ `{ file, spec }`，現在只有 `POLYMORPH`：`sheep.glb`、clips `{ idle: 'Idle', walk: 'Walk' }`、`scale: 1`、`recolor: false`。
  - `unitModelSpec(file)` 取代 `unitModelRole`（拿掉舊的）。每個職業的 spec 是固定的物件，不每次配置。
  - `UnitModelChoice` 多一個 `spec`。`resolveUnitModel` 的參數多兩個選填欄位 `view?: { visualStatus }`、`hp?`：活著（沒給 hp 算活著）而且狀態在 `UNIT_BODY_SWAPS` 裡就回那一個。
  - `unitModelManifest()` 包含這些檔。
- `UnitModelStore.load` 的動作表改讀 `unitModelSpec(file).clips`；`UnitLayer` 的縮放、換色、`recolored` 統計改讀 `choice.spec`。別的檔不得出現「如果是羊」「如果是 POLYMORPH」的新判斷（`UnitBodyPainter` 既有的那一處除外）。
- `UnitLayer.applyAnimation`：要播的動作沒有 clip、退回待機時，照 `loopTime` 循環，不用一次性動作的進度。有 clip 的動作行為不變。
- `UnitBodyPainter`：附件模式（`attachmentsOnly`）遇到變羊，不畫 2D 羊、不畫精靈、不畫冰塊；其餘照舊。
- 換模型時實例本來就會重建，輪廓、剪影、合批應該自動跟上；不跟就修。

## 檔案範圍
可改：`unitModels.ts`、`UnitLayer.ts`、`UnitModelStore.ts`、`UnitModelSource.ts`（只改註解）、`UnitBodyPainter.ts`、`RenderSpec.ts`（只改 §15「單位」）。
不可改：`tests/**`、`tools/**`、`docs/**`、`public/**`、基準檔、門檻、其他程式。需要動到這些才能過就停下來寫進報告。

## 驗收（主席寫好的，受保護）
1. `npx vitest run tests/Render3DSheep.test.ts tests/UnitModelCatalog.test.ts tests/WorldGate.test.ts` 目前紅，要全綠。
2. `npm run lint` 退出碼 0。
3. `npx vitest run --exclude "**/AgentRunner.test.ts"` 全綠。
4. `npm run build` 退出碼 0（沙盒裡跑不了就寫進阻礙）。
看畫面、perf:guard、smoke 由主席在沙盒外跑，你不用跑，也不要宣稱跑過。

## 規矩
- 不改驗收、不放寬門檻、不為了過檢查加特例。不新增耦合：同一個判斷不在兩處重複；不留魔術數字；不用 `as any`；每幀的迴圈不配置、不 `console.log`。
- 不 commit、不 push、不切分支、不裝套件、不刪資料夾。git 一律 `git -c safe.directory=C:/Git/_wt_r3d_seams …`。只結束自己啟動的行程（記 PID）。
- 既有檔保持原行尾（很多是 CRLF），新檔 LF、UTF-8 無 BOM。未追蹤的 `.agent/`、`tools/assets/blender/export_sheep_glb.py`、`public/assets/units3d/sheep.glb`、`tests/Render3DSheep.test.ts` 不是你的，不要動。
- 不要提問，沒有人會答。

## 什麼時候停下來（寫報告後結束）
- 要改不可改的檔案、要改既有的模板規則、或做法和 RenderSpec 衝突。
- 同一個失敗試了 3 種不同假設仍不過。

## 報告
寫到 `C:/Git/_wt_r3d_seams/.agent/sheep-report.md`，60 行內：改了哪些檔、每項驗收的指令與退出碼、沒驗證的事、怎麼回退、「阻礙」一節（缺檔、指令不能跑、驗收跑不了都要寫，不要略過）。
