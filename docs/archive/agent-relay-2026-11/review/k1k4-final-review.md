# 終審：PLAY 操控 K1～K4（ADR 0026）

你是 TACTICAL.OS（Vite + React 19 + TS + HTML5 Canvas 等距六角戰棋）的終審者。K1～K4 已合併並上線（GitHub Pages），只有主代理（Opus）審過。使用者馬上要在 iPhone 與桌機實機試玩。你的任務：在試玩前找出**真的會出錯的地方**。

## 範圍
- `k1k4-code.diff`：`bceb2eb1^..HEAD` 的程式變更（engine、hooks、components、data、types、css），21 個 commit。
- `k1k4-tests.diff`：同範圍的測試變更（紅色驗收與防退化）。
- 附上完整檔 `hooks/useGameInput.ts`、`engine/systems/ui/tapIntent.ts`（指標處理的主體，diff 看不出全貌時對照）。
- 規格：`docs/adr/0026-*.md`（決策）、`docs/plans/control-feel.md`（拆包與驗收）、`AGENTS.md`（架構不變式：Agent 純資料、系統只經 `engine.bus`、UI 只經 `UICommand` 寫入、一個狀態欄位一個擁有者、SSOT、不寫魔術數字）。

## 要找的
1. 正確性：指令打斷、立即換路、冷卻／魔力拒收、自身技直接放（K1）；奧義詠唱逐步扣魔、中途取消不退（K2）；桌機左鍵按下下令、右／中鍵拖鏡頭、右鍵點一下取消瞄準、Quick Cast（K3）；觸控單指放開下令、兩指平移、第二指取消、技能鈕拖曳施放（K4）。看狀態機邊界：詠唱中被控、死亡、暫停、結算、換場、主角陣亡觀戰、回放。
2. 指標事件的生命週期：capture／release、`pointercancel`、`lostpointercapture`、指標在畫布外放開、多指標混合（滑鼠＋觸控）、React 重新掛載後的殘留狀態。（已知且已修：非 PLAY 的 IGNORE 鍵殘留在 `activePointers`；PLAY 雙擊重設縮放已關。不用再報。）
3. 違反 AGENTS.md 架構不變式、或新增耦合（同一個判斷出現在兩處以上）。
4. 測試沒蓋到、但實機很可能遇到的情況（只列你判斷風險高的）。

## 不要的
- 風格、命名、註解措辭、「可以考慮」的重構。
- 沒有具體觸發情境的推測。

## 輸出（繁體中文，最多約 1500 字）
依嚴重度排序的清單，每項：
- 嚴重度：`important`（這次改動造成或變嚴重的 bug）／`pre_existing`／`nit`
- 位置：`檔案:行`（行號以完整檔或 diff 的 `+` 側為準）
- 觸發情境：具體操作步驟 → 錯誤結果
- 證據：引用的程式片段或推理鏈
- 建議修法（一兩句）
- 信心：高／中／低

最後一行寫：整體上線風險（低／中／高）與一句理由。沒找到 important 就直說，不要湊數。
