# 特效全面重評（2026-12-19 使用者指定，下一班開工）

## 使用者要的

原話（12-19）：

> 下一班把所有特效重新評估一次。我們畫的沒現在用這包好就萃取過來換掉，我們那是前幾代模型畫的暫代品本來就不太行
> 包含2D的UI特效，現在有NB3可以直接出透明圖該換就換。

「這包」是 Eteru v2026.12.7 的特效積木；NB3 是 Nano Banana 3（出圖工具，能出透明背景）。

## 這改變了什麼

- 現行特效是暫代品，不是要保護的基準。以前「已有同類零件就不做」的判斷作廢：[eteru-eval](eteru-eval.md) 表裡「不做：已有同類零件」「先不做：現行零件夠」共 23 個都要重比。`beam-tube` 就是這樣被誤判的。
- 比較一律放進真戰場並排看，不看總覽圖下結論。
- 參考版比較好就換。哪些換、怎麼換由主席看圖決定；合併進 `main` 與 push 仍要用卡片問使用者（兩題放同一張）。

## 範圍

| 類別 | 在哪 |
| :-- | :-- |
| 奧義 | `data/vfx/registry/ult_parts*.ts`、`data/vfx/ult_visuals.ts` |
| 小招、普攻、近戰、投射物 | `data/vfx/registry/` 的 `active_parts`、`basic_parts`、`melee_parts`、`shared_parts`；`data/vfx/projectile_visuals.ts` |
| 狀態、光環、危險格、地形氛圍 | `data/vfx/` 的 `status_parts`、`statusArt`、`faction_visuals`、`hazard_visuals`、`terrainAmbience` |
| 零件本身（上面全部的底） | `engine/renderers/vfxparts/PartBakers.ts`、`data/vfx/parts/partConfig.ts` |
| 2D 介面特效：戰場上 | `engine/renderers/hud/`、`engine/renderers/ult/`、`engine/renderers/status/`、`engine/presentation/hud.ts` |
| 2D 介面特效：網頁介面 | `index.css` 的動畫、`components/ui/`（`FactionWarning`、`VictoryOverlay`、`SystemMenu` 等） |

零件是共用的：改好一種零件，用到它的招一起變好。所以先比零件，再比個別的招。

## 已經換好，不重做

聖光結界（六角罩）、聚輝光柱（光砲）、灰燼穿心、血腥獵殺、死亡宣告、光速斬擊。做法與對照圖在 [eteru-eval](eteru-eval.md)。

## 建議的起點（可以換做法）

1. 先做一張總盤點：每種零件、每類介面特效各拍一張現況，和參考積木並排，標「換」「留」「要新做」。
2. 從用得最多的零件開始（環、火花、閃光、法陣、煙、火），再做分岔地裂（待辦已有做法），最後是個別的招與介面。
3. 透明貼圖可以考慮用 NB3 出：煙、火焰、法陣、刀光、飛濺、介面的勝利與警告裝飾。出圖前讀全域 `agy-call` 與 `gemini-api-call`；新檔記進 `docs/ASSET_LEDGER.md`。貼圖要能依陣營換色，也要算下載量。

## 不能動的

- 使用者定過的口味：奧義是半透明發光的能量構造體，不做實心物件；狀態表現在模型上，不在單位上堆圖示；播放列與工具列只有圖示、單列；介面標題不用中文；光束只給奧義。
- 授權：Eteru 是 Apache-2.0。照它的造形重畫只要在素材帳 §6c 記出處；直接搬程式或著色器，要附授權與版權聲明。授權不清楚的 6 個積木不用（名單在 eteru-eval）。
- 2.5D 和 3D 共用特效，兩邊都要看。新著色器要預熱，否則第一次施放會卡。
- 主程式檔只剩約 1 kB 就到上限（264.7 kB）。大量新增之前先騰空間，或讓特效資料延後載入；上限不放寬。
- 渲染工作同一時間只開一條。

## 工具

- 參考（只讀）：`C:\Git\_refs\sunnev-eteru-threejs-vfx-2026.12.7`，積木在 `src/blocks/`。
- 並排探針在 `tools/ui-e2e/out/blocks/`（不進版控，從專案根目錄執行）：`PORT=3301 node tools/ui-e2e/out/blocks/duel.mjs <招> <now|blk> <地形> [phone]`，環境變數 `R3D=0`、`CROWD=1`、`SPAN=1`、`FRAMES=1`。要比別的招，在檔案開頭的 `SET` 加一列。`sheet.mjs` 拍總覽，`board.py` 拼圖。
- 改畫面前先存現行版的圖，再動程式。
- 3D 的裁切外形要是凸的、邊不能退化，否則整個不裁切（`tests/LanceBeam.test.ts` 有例子）。

## 怎樣算完成

- 範圍表每一類都有結論，附真戰場對照圖；換掉的在森林、熔岩、冰原、混戰、手機尺寸、2.5D 都看過。
- lint、測試、建置、兩條管線實跑、`perf:guard` 通過；3D 另跑 `render-verify` 列的檢查，已知紅看 [交接](../HANDOFF.md)。
- 可以分批上線，每批送一次對照圖。
