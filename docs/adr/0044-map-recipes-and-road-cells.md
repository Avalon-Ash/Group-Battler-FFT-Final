# 0044 地圖用配方生成，路格是地圖資料並進開戰快照

狀態：採用
日期：2026-12-07

## 背景

地圖高度原本是單一頻率的 sin＋cos 加碗狀，每局都是同一種階梯環；障礙物長在一張固定的雜訊遮罩上。使用者 2026-12-06 決定：不做手工地圖，高低差與路用算的配置出來，靠障礙物與場景接合讓它看起來像設計過（`docs/plans/render-arch/scene-design.md` §5）。
開戰快照（0018）存地塊、高度、障礙物；路是新的地圖資料，回放與重置要能還原。

## 決定

- **配方是純函式**：`planMap(input)` 只吃半徑、佈局、地形與亂數來源，回傳每格層數、路格、錨點、障礙物格；不碰 `MapSystem`、不讀出生格。`MapGenerator.rebuild` 抽配方、呼叫它、把結果寫進 `MapSystem`。
- **切換配方只有一張表**：`MAP_RECIPE_WEIGHTS`（地形 → 各配方權重）。只有一個配方權重大於 0 時不多抽亂數，所以沿用 `BOWL` 的地形和改動前逐格相同。
- **`BOWL` 留著**：舊公式原樣搬進配方，當回退與新舊對照。
- **配方的不變量是測試**（`tests/MapRecipes.test.ts`）：路上相鄰兩格落差 ≤ 1 層；跳躍最小的地面單位從路走得到每個非障礙物格（用 `ClimbRule` 做廣度搜尋）；路與中心不放障礙物；左右兩翼平均層數差 ≤ 1。配方不靠全圖平滑保連通。
- **路格是 `MapSystem.roads`**：唯一寫入者是 `MapSystem` 自己的方法（生成器與快照還原呼叫 `setRoad`，`resetData` 清空，`removeTile` 刪該格）。模擬與 AI 不讀它，只有繪製層讀。
- **快照加選填欄位 `roads?`**，版本欄 `v` 不變：沒有這一欄的舊快照還原成沒有路。本檔補充 0018，不取代它。
- **障礙物屬於哪種結構（崖頂、坡道口、角落）不存**：模擬的障礙物種類不增加，繪製層要用時從路格與高度推。

## 放棄的做法

- 手工地圖或大塊預製片段：使用者否決；可玩格只有約 170 格，片段會一眼重複。
- 波函數塌縮：要一整套手工模組與相容表，成本高於配方加鄰居查表（scene-design §2.1）。
- 路當成新的地塊種類寫進模擬：路只影響外觀，進模擬會讓平衡與 AI 多一個變因。
- 連通不過就整張退回 `BOWL`：會把生成器的錯藏起來。

## 後果

- 沙漠改用 `TERRACE`（後方高地、崖線、兩處坡道）；其餘四個地形不變。回退＝把沙漠的權重改回 `BOWL`。
- 舊的固定回放還原自己的快照，看不到新地形。
- `balance:fingerprint` 在沙漠的場次會和基準不同；重錄與否見交接。
- 之後的配方（山口、後緣高台、中央脊道）各加一個函式與一列權重，不變量測試照樣套用。
- 首頁包的 gzip 預算因配方生成器上調（`tools/check-bundle-budget.mjs`）。

## 證據

- `engine/systems/map/recipes/planMap.ts`、`engine/systems/map/recipes/terrace.ts`
- `constants/mapRecipes.ts`
- `engine/systems/map.ts`（`roads`、`setRoad`）、`engine/core/MatchSnapshot.ts`、`types/Match.ts`
- `tests/MapRecipes.test.ts`
- `docs/plans/render-arch/scene-design.md` §5
- `docs/adr/0018-replay-snapshot-seed-commands.md`
- commit `8f4d0059`
