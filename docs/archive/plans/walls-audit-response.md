# 稽核建議書的評估與計劃（主席，2026-11-30）

> 對象：`docs/archive/plans/walls-audit-recommendations.md`。這份是主席的回覆：哪些成立、怎麼做、誰做、什麼順序。
> 兩份都還沒進版控（稽核書註明不進第 1 步的 commit）；使用者同意計劃後，決定的部分寫進 HANDOFF 與 ADR。

## 0. 這份稽核可不可信

抽查 14 項，13 項和程式相符（指令都是 `git grep`／`sed` 讀原始檔）。不相符的：

- C1 #1 說「`constants/lighting.ts` 誤進主進入點，抽離可以騰出數 kB」：不成立。建置產物的主 chunk 裡沒有 `LIGHTING` 的鍵（`PART_LIGHT`、`PEDESTAL_INFO` 0 筆，都在 `LightingPass` chunk），Rollup 已經把它搖掉。
- A3 引的 `engine/renderers/vfxparts/ProjectilePartPainter.ts` 路徑不對（實際在 `engine/presentation/vfx/renderers/painters/`）。

結論：事實面可信，修法要逐項判斷；C2 的每一項動手前先寫出會紅的測試。

## 1. Track A（渲染線）

| 項 | 判斷 | 做法 | 時機 |
| :-- | :-- | :-- | :-- |
| A1 上傳計數器重複包裝 | 成立 | 已修：整頁只裝一次 | 第 1 步（已 commit） |
| A2.3 預算測試只掃已追蹤的檔 | 成立 | 第 1 步已先 `git add` 再跑過；測試本身改掃未追蹤檔歸韁繩線 | 已處理／韁繩線 |
| A2.1 漂浮呼叫端的白名單 | 成立，但不加白名單 | 3D 地塊改讀 `RenderList` 的 TERRAIN op：查過 `GridRenderStrategy` 對每一格都提交、沒有依視窗裁切（只有轉場位移超過 `CULL_OFFSET_PX` 才略過），`op.ty`＝格心 py＋轉場位移＋漂浮位移、`op.th`＝高度。把位移換回高度的那一步加在 `WorldSpace`。做的時候發現 op 不夠用（例如崩塌格的柱深），改由 `RenderPipeline` 公開繪製用高度。兩種都不新增 `floatBobAt` 呼叫端。同時把 `engine/render3d/` 加進 `VISUAL_SCOPE` | 第 2 步的第一件事 |
| A2.2 hook 對 `engine/render3d/` 的盲區與誤擋 | 成立，但不擋第 2 步 | hook 裡沒有任何 agy／gemini 的檢查，派工不經過它。歸韁繩線，盡早做 | 韁繩線 |
| A3.1 畫家橋和 `Render3DContract` 互斥 | 成立 | 見 §1.1 | 第 4 步開工前 |
| A3.2 用 `scaleY` 判貼地 | 成立（`partLightCore` 就是這樣判，`UnitAuraPainter` 的直立能量柱因此被當成貼地） | 見 §1.1 | 同上 |
| A3.3 混合模式盤點 | 成立（執行期特效的 `overlay`／`soft-light` 是 0 處，只在烘地形材質與 2D 背景；`screen` 有 14 處） | 見 §1.1 | 同上 |
| A3.4 結構化提交取代記錄器 | 部分採納 | 見 §1.1 | 量測點 A 之後再決定範圍 |
| A4 體積、契約測試讀檔、allow 清單、`GameRenderer` 沒有 destroy | 成立，都不急 | 體積現在 255.9／257.5 kB 夠用；其餘記進 HANDOFF，第 7～8 步處理（allow 清單歸韁繩線） | 第 7～8 步 |

### 1.1 畫家橋要改的地方（寫成 ADR 0039，修正 0038 的後果段與 `ARCHITECTURE.md` §5.3、§5.4、§5.6）

- **記錄器放哪**：改寫 2D context 的記錄器留在 Canvas 2D 那一側（`engine/renderers/` 底下，舊打光通道刪掉前共用），輸出型別化的四邊形紀錄；`engine/render3d/bridge/` 只吃紀錄，不碰 2D context。
- **來源圖上傳**：只准一個模組（橋的貼圖快取）以畫布為來源上傳，而且只在宣告的載入窗內。`Render3DContract` 的那一條改成「除了這個檔案，其餘不得…」；`UploadCounter` 加「開始載入／載入結束」，每場開戰的預載算載入，不算穩態。戰鬥中才第一次用到的零件：計數、列清單、超出允許清單就紅。
- **貼地或直立**：改成明確標記。op 給預設（貼地特效、玩法標示、鋪設＝貼地；其餘直立），`drawPart` 可以覆寫；沒標記又分不出的算「記不下來」並計數。幾何上不需要拆矩陣：K2 成立時，四個角在 2D 世界的位置加上「在哪個平面」就唯一對到 3D。
- **混合**：`lighter` 用加法（乘 HDR 增益）；`screen` 用 screen 型係數，不壓成純加法。場景緩衝是線性 HDR 再過色調映射，所以仍是近似：冰原、沙漠逐項比圖。`overlay`／`soft-light` 從清單拿掉。
- **稽核建議的「全部改成結構化提交」為什麼不現在做**：直接 `drawImage` 的出口有 20 多處，很多 painter 靠 `save`／`translate`／`rotate` 疊變換，記錄器白拿這些，而且已經在遮罩串流上線。做法是先在記錄器上給 `drawPart` 一條型別化的快速路徑（帶標記與零件鍵）；量測點 A 的數字回來後，依 CPU 成本決定要不要把更多出口改成直接提交。
- **不採納**：把 `UnitFrameStore` 和 `RenderList` 解耦。畫家橋到第 8 步之前都要 `RenderList`。
- **開工前先量兩個數字**（第 4 步的第一件事，量完才寫 ADR）：一場戰鬥用到幾張零件圖、幾 MB、能不能從出戰名單推出、戰鬥中 miss 幾次；沒有標記的繪製有幾類、幾筆。

## 2. Track B

同意：全部凍結，隨第 8 步刪掉，不花時間修。

## 3. Track C、D：拆成四條非渲染線

共同規則：

- 各開獨立 clone（`C:\Git\_wt_<名>`）；合併前在主資料夾開 `integ/<名>` 跑全部閘門，再問合併。
- 渲染線擁有的檔案別條線不碰：`engine/render3d/**`、`engine/renderer.ts`、`engine/renderers/**`、`components/GameCanvas.tsx`、`hooks/useGameLoop.ts`、`constants/render*.ts`、`tests/CoordinateProtocol.test.ts`、`tests/Render3DContract.test.ts`、`tools/ui-e2e/runtime-smoke.mjs`。
- 受保護文件（HANDOFF、METHODOLOGY、DECISIONS、WORKLOG、CLAUDE.md、AGENTS.md、skill、hook）由主席改。
- 額度：Fable 計量 22%、時間進度 3%，超前。所以四條線的實作都派 agy（Neon、Hydrogen），主席只寫紅色驗收與審 diff；Gemini 池偏低才換 Sonnet 子代理。

| 線 | 內容 | 誰做 | 驗收 | 順序 |
| :-- | :-- | :-- | :-- | :-- |
| **H 韁繩** | A2.2 hook（`RENDER_PATH` 加 `engine/render3d/`、提醒分新舊、Max 5x 文案、用 `lstat` 判真的 junction）；A2.3 兩個測試改掃未追蹤檔；C1 #1 常數快照（**待決定**）；C1 #3 預算檔清殘骸並收緊；C1 #7 派工範本補兩條固定條款並同步 Codex 副本；C1 #2 的 `.codex` 模型對齊與常駐檔大小警戒線；`gemini-allow.json` 補 `ios:sim` | hook 與 skill 主席自己改（量小）；其餘 Neon medium | `npm test`、`npm run knip`、`tests/HarnessContract.test.ts` | 最先：它動的基準檔別條線都會碰，合併後別條線才分支 |
| **L 邏輯** | C2.1～C2.6、C1 #4、C1 #5、C2.13；C2.8 見下 | Neon high，一包 ≤ 3 項；每項先有會紅的測試 | 各項測試；指紋只重錄一次、commit 寫明原因；重錄後兩個種子跑 `balance:sim` 看勝率位移 | **待決定**（見下） |
| **U 介面與音訊** | C2.11 React 效能與生命週期、C2.12 音訊、C1 #6 UI 稽核盲區；C2.9、C2.10 會動到開局亂數與回放的指令分類，先確認指紋 0 差，有差就移到 L | Neon medium；e2e 在主資料夾跑 | `e2e:ui`、`audit:ui -- all`、相關單元測試 | H 之後 |
| **D 文件與檔頭** | D1。HANDOFF 瘦身到 15 kB 以下（凍結的 2D 打光後續搬到 `docs/plans/` 一個檔，不刪內容）、DECISIONS、AGENTS.md、`render-arch` 文件、`RenderSpec` 檔頭由主席改；README、白皮書、設計文件、其餘檔頭與行內註解派 Hydrogen | 主席＋Hydrogen | `npm test`（DocDrift）；動到程式檔的純註解改動另驗指紋 0 差 | H 之後；L、U 會改的檔案，檔頭由那條線順手修，D 不碰 |

L 線的三點說明：

- **時機**：改模擬會換規則雜湊。量測點 A、B 要用同一份固定種子的回放，所以 L 線要在錄那份回放（第 4 步之前寫 `bench=auto` 時）之前合併，否則就等量測點 B 之後，不能夾在中間。
- **真的錯和整理分開**：驅散漏清副狀態、恐懼的逃離對象、DOT 的擊殺歸屬與 0 血還能行動、死後還被上控、行為樹兩處條件，是行為錯。物理子步長（C2.8）只是每 tick 多跑一小步，改了數值會變，不值得為它單獨重錄指紋；這條線本來就要重錄時才順帶做。
- **`GameEventPool`（C1 #5）**：現況等於沒有池（從不歸還）。預設做法是照實拿掉池子、改成工廠函式並更新 AGENTS.md；先確認「漏拷貝 `side`／`crit`」是不是已經造成錯。

D2（舊 2D 專屬的文件與檔頭）等第 8 步。

## 4. 順序

1. 現在：第 1 步問合併。
2. H 線與渲染線第 2 步（地形）並行開始；H 合併後開 U、D（與 L，如果選現在做）。
3. 第 4 步開工前：量 §1.1 的兩個數字 → ADR 0039 → 才動畫家橋。

## 5. 要使用者決定的

1. 常數快照 `tests/constants-snapshot.json` 要不要退役（C1 #1）。它是一道護欄：改任何常數都要同步改這份 66 kB 的快照。主席建議退役，改成只驗「轉發檔只轉發、沒有重名匯出」。
2. L 線什麼時候做：現在（第 4 步錄量測回放之前合併），或等新渲染器量測點 B 之後。主席建議現在。
3. `tb_m1` 聖鎖牽引帶嘲諷，和「機動技不帶硬控」的規則矛盾：技能描述本來就寫「拉向自身並嘲諷」。主席建議留著，在規則文件記成例外。
4. 第 1 步（分支 `feat/r3d-foundation`）要不要合併進 `main`。
