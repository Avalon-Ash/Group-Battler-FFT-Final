# 0049 預設 3D、畫面選項正本表與自動退回

狀態：採用
日期：2026-12-09

## 背景

0048 決定 2.5D 與 3D 雙管線長期並存，但把「預設用哪一條、開關怎麼做」留給翻預設時另開一份。
使用者 2026-12-09 決定「預設開3D」，並經上層主席轉述「?r3d=1&light=low&cam=close 這種都是要作成設定可開關」。
在這之前，各個開關（`r3d`、`light`、`cam`、`tilt`、`fall`、`dots`）由各模組各自讀網址判斷。其中「要不要 3D」在 `Render3DGate` 與 `AutoBench` 各判一次。

## 決定

- **畫面選項正本表**：`constants/displayOptions.ts` 的 `DISPLAY_OPTIONS` 是唯一定義處。
  - 每一項記：網址參數名與開／關的值、預設、是否只對 3D 有效、切換要不要重載、面板圖示與英文短標。
  - 項目：渲染器（`r3d`）、低環境光（`light`）、鏡頭拉近（`cam`）、移軸（`tilt`）、飄落（`fall`）、網點（`dots`）。
  - 除錯旗標（`cover`、`sides`、`bell`、`obst3d` 等）不進表，留在網址。
- **解析與保存**：`engine/settings/DisplayOptions.ts` 是唯一解析處，也是唯一碰 `localStorage` 的地方。
  - 優先序：網址 > 已存設定 > 預設。
  - 一頁只解析一次；之後只由 ViewCommand `SET_DISPLAY_OPTION` 改。這個指令不進回放，也不進行為指紋。
  - 切換時把該鍵從網址拿掉（`history.replaceState`），重載後才不會被網址蓋回。
  - 讀的人（`Render3DGate`、`Render3D`、`LightMood`、`AutoBench`、設定面板）都讀解析結果，不自己讀網址。
- **預設值**：3D 開，低環境光開；其餘提案關。
  - `?r3d=0` 回 2.5D；`?light=0` 回一般光。
  - 2.5D 的打光不受影響（0029～0034 照舊）。
- **自動退回 2.5D**：由 `engine/render3d/RendererChoice.ts` 的純函式判斷。
  - WebGL2 不可用：在載入 three.js 之前判定。
  - 建立失敗，或 context 遺失後 `R3D_FALLBACK.RESTORE_WAIT_MS` 內沒還原：原因記進 `sessionStorage`，然後重載。2.5D 的素材在模組載入時就依選擇關掉了，所以只能重載。
  - 退回只在這個分頁有效，不改已存設定。關掉分頁重開會再試一次 3D。
- **量測與 e2e 工具釘 2.5D**：開頁經過 `tools/ui-e2e/lib/renderer-pin.mjs` 的 `pinRenderer`，網址沒寫 `r3d` 就補 `r3d=0`。
  - 保真基準、`perf:guard`、`e2e:ui` 不因為翻預設而重錄。
  - 3D 用自己的 `r3d:*` 檢查。`r3d:shots` 的亮度門檻是在一般光下定的，所以釘 `light=0`。

## 放棄的做法

- 各模組繼續自己讀網址，面板另外寫一套：同一個判斷會散在多處，和面板各說各話。
- 退回時把「3D 關」寫進已存設定：一次暫時的 context 遺失（手機切回 App）就會讓使用者永久降級。
- 不重載、在同一頁從 3D 切回 2.5D：2.5D 的單位圖集、地塊貼圖、打光通道在模組載入時就依選擇停用了，改成可熱切換屬於架構改動，好處只有省一次重載。
- 用 `navigator.webdriver` 讓自動化工具預設 2.5D：這是隱藏行為，工具和真人看到的預設不同；明確在網址釘住較可查。
- 網址參數名留在各功能的常數裡、正本表引用：`constants/render3d.ts` 會因此進入點（入口 gzip 多 8.3 kB，超出預算），所以把參數名搬進正本表。

## 後果

- 新增玩家可切的畫面選項時，在正本表加一項。面板、解析、保存會跟著有；讀的模組改讀 `getDisplayOptions()`。
- 新的量測或 e2e 工具開頁時要經過 `pinRenderer`，否則會跑在 3D 上。
- 3D 首次載入要多下載 three.js 與模型；入口預算照舊（翻預設後入口 261.3 kB／預算 264.7 kB）。
- 2.5D 對齊 3D 的外觀（使用者 12-09 排定）另開美術輪，不在本份。

## 證據

- `constants/displayOptions.ts`、`engine/settings/DisplayOptions.ts`、`engine/render3d/RendererChoice.ts`、`engine/render3d/Render3DGate.ts`
- `tests/DisplayOptions.test.ts`
- `tools/ui-e2e/lib/renderer-pin.mjs`
- `docs/adr/0048-dual-pipeline-coexistence.md`、`docs/TODO.md` 雙管線排程
