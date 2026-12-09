# 交接 session-006（2026-11-26，換班：上下文滿）

## 任務與使用者的話
- 追 K4 e2e 偶發「格子正確、事件正常卻沒送出指令」。根因已確認並回報，使用者選 **「A＋B 都修」**。
- 修到一半使用者說「等等」，接著說「你上下文滿了，寫交接」。合併、push 都還沒問、沒做。

## 根因（已確認）
放開點的格子是空地，但落在主角或隊友的身體框（含觸控容差 14 px）裡：`pickAgentAt` 身體框優先 → `resolveTap` 在 PLAY 回 `NONE`。細節、數字、指令在
`C:\Users\xino_\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_9c170452-c755-480b-a8d8-7d5085d29011\k4-e2e-rootcause.md`
（筆記裡「滑鼠沒重現過」已過時：下面的紅色 e2e 在桌機也重現了。）

## 目前狀態
- `C:\Git\_wt_k3_input`，分支 `fix/play-tap-own-body`（自 `66991e50`），**未 commit**：`tests/TapIntent.test.ts`、`tools/ui-e2e/windows.e2e.mjs`。`docs/K4_TOUCH_REPORT.md` 是舊的未追蹤檔，別動。
- `engine/systems/ui/tapIntent.ts` **還沒改**。主資料夾在 main、沒改（只有未追蹤的 `.agent/`）。
- B（e2e 選點）已寫完：`playScreenTargetsNow` 改用 `renderer.unit.pickAgent`＋觸控容差＋`K3_PICK_SLACK_PX` 選空地，多回傳 `behind`（己方身體框本體蓋到的空地）；K3、K4 各加一項檢查。
- 紅色驗收（修之前）：
  - `npx vitest run tests/TapIntent.test.ts`：2 紅 10 過。第 1 則紅在要驗的那一行。**第 3 則（蓋到地圖外或障礙物）紅在前提**（第 85 行 `hasObstacle` 為 false：這樣開的 PLAY 場 `SET_OBSTACLE` 沒生效，原因沒查），要改測試的造障礙方式。
  - `npm run e2e:play`（`out/dm-red.log`）：新增三項全紅（desktop K3、兩個 iPhone K4，`behindSent: []`）；另有既有偶發「iphone-portrait: tapping an enemy while aiming」。已跑完：共 4 紅（上述 3＋1），其餘全過，不用重跑。沒有背景工作還在跑。

## 剩下的步驟
1. 修第 3 則單元測試的前提。
2. 改 `resolveTap`（約 155～161 行），點敵人攻擊、非 PLAY 選取照舊，PLAY 那一行換成：
   ```ts
   if (!engine.matchFlow?.isPlay) return { kind: 'SELECT', agent: tapped };
   // PLAY：主角一直是選取中的單位。己方身體框會蓋到後面的地面，指標那格不是它站的格子就當地面
   if (!sameSide(tapped, selected) || (hex?.q === tapped.q && hex.r === tapped.r)) return { kind: 'NONE' };
   ```
   之後落到原本的地面判斷。同步改該函式註解與檔頭。契約 P5（`tests/contracts/PLAY.contract.test.ts` 約 329～339 行）依讀碼應原樣通過，不改它。
3. 閘門（在 clone）：lint、`npm test`、build（進入點上限 257.5 kB，上次 256.9）、knip、`node tools/ui-e2e/runtime-smoke.mjs`、完整 `npm run e2e:ui`（約 6 分鐘，背景跑）。既有偶發：桌機 K3 整串（疑似主角倒下，沒查）、「tapping an enemy while aiming」、技能鈕拖放、Quick Cast。
4. 文件：`WORKLOG.md` 新節 §2 DM；`HANDOFF.md` §2 D 刪掉 K4 點按／滑動偶發那段（其他偶發保留），§3 加一條實機確認（點主角／隊友身後的地面會移動）；`DECISIONS.md`「UI」一行。DL 的兩個說法要在 DM 更正：「只在完整套件出現」不成立；「敵人走進那一格」推論是敵框（沒單獨抓到）。
5. 分支上 commit，再**分開**問合併 main 與 push。

## 沒做、不在這次範圍
- 瞄準中對地面施放的招有同類問題（`resolveAimCast`），使用者沒決定。
- 完整套件裡其他偶發沒追。

## 坑
- 探針與 log 在 `C:\Git\_wt_k3_input\tools\ui-e2e\out\`（`k4-loop.sh`、`k4probe-7.log`、`k4-read.mjs`、`k4-probe.patch`、`k4-bodybox-repro.*`、`k4-e2e-ground.*`），不進版控。
- 額度很緊（session-005：Claude 週約 92%，11/29 21:00 重設），不派大包。
