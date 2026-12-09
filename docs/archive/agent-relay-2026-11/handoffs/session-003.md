# 交接 session-003（2026-11-25，主代理 Opus）

## 目標
PLAY 操控對齊 MOBA／RTS（ADR 0026）。規則與拆包：`docs/plans/control-feel.md` §6、§7。K1、K2、K3 已合併並 push；剩 K4 觸控。

## 已完成（都在 main，已 push 到 `d101392a`，Pages 部署 build／deploy 一次成功）
- `7d955603` 播放列延後載入（進入點 257.2 → 255.5 kB）、`npm run e2e:play`（`windows.e2e.mjs --only=play`）、允許清單
- K2 奧義逐步扣魔：`bbb0eb52` 實作、`cedd9f7a` 指紋重錄（WORKLOG §2 DI）
- K3 桌機滑鼠＋Quick Cast：`3be5a80d`（`tapIntent.pointerGesture`、`resolveQuickCast`、`components/ui/play/playPrefs.ts`）
- `d101392a` WORKLOG §2 DI、HANDOFF 收尾

## 精確中斷點
K4 還沒開工。使用者還沒做 K1～K3 的桌機實機確認（HANDOFF §3 第一、二條）。

## 下一步：K4 觸控（照 `agent-prompt` skill，先寫紅色驗收再派 agy Neon high）
- 規則（ADR 0026）：觸控單指**放開**時在放開位置下令（單指滑動不再變拖鏡頭）；兩指拖曳／捏合控制鏡頭；第二根手指落下就取消還沒送出的單指指令。技能鈕可從按鈕拖到目標放開施放（拖回按鈕取消），和「點鈕再點目標」並存。
- 手勢規則接著寫在 `engine/systems/ui/tapIntent.ts` 的 `pointerGesture`（目前觸控一律 `TAP_ON_UP`；`tests/PointerGesture.test.ts` 第二則「PLAY 觸控照舊」K4 要由主代理改寫成新規則，那是受保護的驗收，代理不能改）。觸控的範圍要只限 PLAY（手動／編輯模式的觸控拖單位、拖障礙、塗刷照舊）。
- `hooks/useGameInput.ts`：多指目前 116 行直接回 IDLE、沒有捏合；`activePointers` 已有。捏合縮放要找現有的鏡頭縮放 UICommand（先 grep `CAMERA_ZOOM` 或 `useGameCamera`），不新造。
- 技能鈕拖曳在 `components/ui/play/PlayHUD.tsx`；放開時的目標判定要走 `resolveQuickCast`（同一條規則），游標位置用拖曳的觸點，不是 `lastHoverPointerRef`（觸控沒有懸停）。
- e2e：`PLAY_VIEWS` 的 iphone 兩個版面 `hasTouch`；Playwright 多點觸控要用 CDP `Input.dispatchTouchEvent`（`page.touchscreen` 只有單指 tap）。照 K3 的寫法暫停中做、監聽 bus。已知偶發：iPhone 的「tapping an enemy while aiming」「an enemy is on screen to aim at」。
- 進入點 256.1／257.5 kB：`useGameInput` 在進入點裡，K4 若超過約 257.0 先找首屏用不到的元件延後載入。
- 工作資料夾：`C:\Git\_wt_k3_input`（真的 `node_modules`，在 `feat/k3-mouse` 舊分支上）可重用：`git fetch origin main` 後 `git checkout -b feat/k4-touch origin/main`。`C:\Git\_wt_k1_orders` 也可重用或刪掉。

## 已驗證的死路與坑
- agy 第一步可能用終端機讀派工單而被拒、整次結束：`-p` 直接寫「用內建檔案工具（不是終端機指令）讀 <路徑> 並照做。終端機只能跑派工單 §0 列出的確切指令。」
- PLAY 槽位順序是 ULT／ACTIVE／BASIC／MOBILITY（鍵 1～4）；開局按 1、2 會被魔力拒收，e2e 用普攻槽（鍵 3）。
- e2e 點空地要離單位 ≥3 格，否則點到身體框。
- 暫存的紅色測試不能放 `tools/ui-e2e/out/`（vitest 與 tsc 會掃到），放 scratchpad。
- 瀏覽器探針換約 20～30 場後頁面 Target crashed（main 也會）。
- `AgentRunner` 時序測試高負載偶發。

## 額度（11-25 08:46，未重查）
Claude 週 85%（Fable 100%，11/29 21:00 重設）；Gemini 池約 79%（本輪 K2＋K3 兩包 Neon high 約用掉 60 萬 token）。實作派 agy Neon，主席省著用。

## 給下一棒的唯一啟動指令
```
讀 .agent/handoffs/session-003.md，照「下一步」開 K4 觸控（agent-prompt skill，先寫紅色驗收再派 agy Neon high），審查後問使用者是否合併。
```
