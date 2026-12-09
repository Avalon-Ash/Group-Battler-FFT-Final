# 派工單：地塊知道鄰格落差——冰原霜沿崖唇、全地形崖邊亮邊與接觸暗部（Neon high，可寫）

無人值守：不要寫計畫、不要等確認，現在就動手。讀檔、列目錄、搜尋只用檔案工具，絕不用終端機。只准改這個資料夾（`C:\Git\_wt_r3d_seams`）裡的檔案。不 commit。

## 目標
新渲染器（`?r3d=1`）的地塊是 instanced 六角柱，每根柱子不知道鄰格比它高還是低，所以：
- 冰原的霜只能畫成整片的斑塊（2026-12-02 盲評判「落在格心、和崖邊不相干的圓白斑」）。評審要的是**霜在有落差的崖唇（頂面靠近較低鄰格的那一圈邊）最濃、往格心快速淡出**。
- 舊管線有、新渲染器沒帶過來的：鄰格高度遮罩的**崖邊亮邊**與**崖腳接觸陰影**（`docs/plans/render-arch/ARCHITECTURE.md` §11 第 5 點 `op.tEdge`）。

使用者 2026-12-02 同意這一包。

## 先讀
- `AGENTS.md`（一個概念只定義在一處、不寫魔術數字）。
- `engine/render3d/scene/terrain/TerrainMesh.ts`（instance 屬性 `aTile` 的做法）、`TerrainShading.ts`（頂面與側面的著色器片段，`uFrostPatch`、`uFrostSide`）、`constants/render3d.ts` 的 `R3D_TILE`、`R3D_BIOMES`（群系表：每個地形一列；套用點 `engine/render3d/lighting/BiomeLook.ts`）。
- 舊管線怎麼算鄰格落差：`engine/renderers/` 底下產生 `op.tEdge` 的地方（用搜尋找 `tEdge`），**沿用同一份鄰格判定，不要另寫一份**；若它和渲染器綁太緊，抽成共用的純函式，兩邊都讀它。

## 成品
1. 每根柱子多帶「六個方向的鄰格各低多少」（或等價的、可在著色器裡內插出「這一點離有落差的邊多近、落差多大」的資料），instance 屬性，和 `aTile` 一樣的做法。地圖或高度改變時跟著更新（漂浮地形、崩塌、轉場都要對）。
2. 頂面：
   - 冰原：霜的濃度＝靠近「有落差的邊」的程度 × 落差大小，往格心淡出；原本整片的霜斑（`frostPatch`）降到很低或關掉。參數進群系表或 `R3D_TILE`，有名字。
   - 全地形：有落差的頂面邊緣一圈亮邊（強度在群系表，可為 0）。
3. 側面：崖腳（被較高鄰格擋住的柱身下段）的接觸暗部（強度在群系表）。
4. 繪製呼叫不增加（地塊仍是一個 instanced mesh）。

## 驗收（全部要過）
- 你先寫測試（`tests/` 新檔）測鄰格落差資料的純函式：平地全 0；一根比鄰格高 N 的柱子，對應方向的值＝N；邊界格沒有鄰格的方向視為「不是落差」或依舊管線的規則（照舊管線，寫明）。**先確認它在實作前是紅的**。
- `npm run lint`、`npm test`（全部）、`npm run build`（進入點不超過 257.5 kB）。
- `npm run r3d:shots`：PASS（五個地形的所有現有檢查，含「繪製呼叫不比改前多」）。
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`：PASS。
- `npm run perf:guard`：PASS（舊管線不受影響）。
- 產出前後對照：`npm run r3d:shots` 改前、改後各跑一次（加 `--out cliff-before`、`--out cliff-after`），回報裡寫兩次的輸出資料夾路徑，主席自己看圖與盲評。

## 停下來回報（不要想辦法繞過）
- 同一個驗收失敗兩次。
- 要改 `tests/`、`tools/ui-e2e/` 底下任何既有檔才過得了。
- 舊管線的鄰格判定抽不出來（說明卡在哪）。

## 韁繩
- 不准改既有的測試、驗收腳本、基準檔；不准放寬門檻。不准 mock、不准空的 `catch`。
- 只結束你自己啟動的行程（記 PID）。

## 只能跑這些指令（每個單獨一次呼叫，字串照抄，不加 `cd`、不串接）
- `npm run lint`
- `npm test`
- `npm run build`
- `npx vitest run tests`
- `npm run r3d:shots -- --out cliff-before`
- `npm run r3d:shots -- --out cliff-after`
- `npm run r3d:shots`
- `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`
- `npm run perf:guard`

## 回報
改了哪些檔（檔案:行）、鄰格判定沿用了哪裡、每個驗收最後一次的輸出尾段、測試先紅的證據、兩個對照資料夾路徑、沒做到的與原因。
