# PLAY 剩下的小問題（B 線，分支 `fix/play-leftovers`）

> 11-29：本文件提到的不進版控檔（`tools/ui-e2e/out/` 下的 `replay-notice.png`、`ogglen.cjs` 等）在工作樹 `_wt_soak_hang` 拆掉時搬到 `C:/Git/_asset_staging/evidence/wt_soak_hang_out/`。

> 日期：2026-11-29。從 main `6744aac6` 開出，一項一個 commit，不碰 `engine/renderers/**`、`engine/graphics/**`、`tools/ui-e2e/baseline/**`。

## 1. 後撤類 SELF 機動技，身邊沒敵人時指令掛著約 4.7 秒

- **結論：已經在 11-25 的 K1（`3a59fc62`）修掉，[封存交接第 3 節](../archive/HANDOFF-2026-12-02.md#3-待使用者實機確認)記的是 K1 之前（11-24）的觀察，現在重現不了。這一項只補回歸測試。**
- **為什麼會掛（K1 之前）**：後撤類機動技（`rb_m1`、`mb_m1`、`sb_m2`、`rr_m1`、`mr_m1`、`sr_m2` 六招）的資料都帶 `activation: { enemyWithin: 2 }`（AI 用：被貼身才後撤）。K1 之前玩家的 `ORDER_CAST` 對這類招走 `FindOptimalTarget`，它在 `TargetingSystem` 讀 `activation.enemyWithin`，2 格內沒有敵人就回 false，指令回 `standBy` 一直等到敵人靠近。
- **現在為什麼不掛**：`OrderCast` 的 SELF 分支（ADR 0026「自身技玩家下令直接放」）不問值不值得放；`castIfAble` 用的 `SkillReady` 走 `activationBlock`，它只看冷卻、魔力、控制、前搖，不看 `enemyWithin`（那是 BT 的 `ActivationMet`，只有 AI 的模式圖用）。
- **證據（指令與結果）**：同一份探針（把所有敵人移到 `max(range, enemyWithin) + 2` 格外、清掉主角的戰鬥目標、下 `ORDER_CAST`，記起手的 tick）跑兩個版本：
  - K1 前一個 commit（`3a59fc62^`，暫時工作樹，已移除）：六招起手 tick 為 107、164、164、107、164、164（敵人最近的距離 3～4，表示等到敵人走近才放）。
  - 現行 main：六招全部是 0（命令套用的那一個 tick 就起手），敵人最近距離 5～6。
- **測試**：`npx vitest run tests/PlayerOrders.test.ts`，新增「身邊沒有敵人（全在 activation.enemyWithin 之外）：每一招後撤技按一下都立刻起手」一則：技能清單、安全距離都從技能表算（射程 > 0、`castMotion === 'BACK'`），門檻 `RETREAT_ORDER_START_TICKS`（2）。
  - 修前紅：把這份測試放到 `3a59fc62^` 的暫時工作樹跑，`AssertionError: rb_m1 起手的 tick: expected 107 to be less than or equal to 2`。
  - 現行綠：`Tests 16 passed (16)`。
- **沒驗的**：真實戰鬥（不是把敵人搬走的測試局面）裡，主角被控制或剛放完別的招時按後撤鈕，起手要等 `RECOVERY`／`BUSY` 結束，這是既有且合理的行為，沒量；`hasLanding` 為 false（被擠在牆角、後面沒有落點）時指令會怎麼走，沒驗。

## 2. `CAST_CANCEL` 的音效與粒子收尾

- **結論：音效沒有殘留可修；粒子與詠唱字的收尾本來就寫好了，但 `CAST_CANCEL` 事件從來沒送到表現層——根因在 `engine/game.ts` 的 tick 順序（Facade 例外，單獨一個 commit，可單獨回退）。**
- **根因**：`GameEngine.tick` 開頭先 `uiCommands.flushQueued()`（套用玩家指令，`applyOrder` → `CombatSystem.cancelCast` 把 `CAST_CANCEL` 推進 `engine.events`），之後才 `this.events.length = 0`，等於把剛推進去的事件清掉；結尾的 `flushVisualEvents` 送出去的是空的。所以 `VisualSystem.flush` 裡 `CAST_CANCEL` 的 `sequences.cancel`（清詠唱序列的佇列與已生成粒子）、`EventHUDMapper` 的收詠唱字，在戰鬥中從來沒有真的跑過（K1 起）。`CAST_BREAK`（被打斷）不受影響，因為它是在 `updateEntities` 之內推的。
- **後果（推論，沒有看實機畫面）**：充能式奧義的粒子在詠唱開始就全部生成，靠自己的 delay 倒數；玩家取消詠唱後沒人清它們，會在原本的命中時刻爆開（`SequenceSystem.cancel` 的註解就是在防這件事）；詠唱字也沒收。
- **修法**：把 `this.events.length = 0` 移到 `flushQueued()` 之前（`engine/game.ts` 兩行：移一行、加一行註解）。上一個 tick 的事件在結尾已送完，開頭先清再套用指令，指令推進來的事件才留到這個 tick 結尾送出。
- **測試**：
  - `npx vitest run tests/CastCancelCleanup.test.ts`（新檔，2 則）：真實引擎，主角主動技前搖中下 `ORDER_STOP`：發 `CAST_CANCEL`（帶技能與施法者）且不發 `CAST_BREAK`；普攻前搖取消不發任何 `CAST_*`。修前紅：`expected [] to have a length of 1 but got +0`（探針前提「詠唱開始時有發 `CAST_START`」是綠的）；修後 2 則綠。
  - `npx vitest run tests/SequenceTargetBinding.test.ts`（新增 `CAST_CANCEL` 一則，鏡像既有的 `CAST_BREAK` 一則）：`VisualSystem.flush([CAST_CANCEL])` 後待派發的動作與詠唱序列已生成的粒子都清掉。這一則修前就綠（呈現端本來就對）；拿掉 `VisualSystem` 裡的 `|| event.type === 'CAST_CANCEL'` 它會紅（`expected 1 to be +0`），已試過再還原，所以它擋得住呈現端的回歸。兩則合起來才證明「事件有發、發了會收」。
  - 完整 `npm test`：190 檔 1743 則全過（回放與指紋相關的測試沒有任何一則變動，沒有重錄任何東西）。
- **這個修法的影響範圍**（`flushQueued` 期間能推事件的指令）：`grep` 找到的只有兩種：`ORDER_*`／`SET_CONTROLLER` 套用時取消前搖的 `CAST_CANCEL`，和戰鬥中 `PLACE_AGENT` 的 `SPAWN`（`agentManager.addAgent`）。前者是這次要修的；後者以前也被洗掉，現在戰鬥中放置的單位會多一個出場演出（本來就是這個事件的用途），是否可能在戰鬥中放單位沒查（`UICommandSystem` 有 `battleStarted` 的檢查，沒逐條讀）。`AnnouncerSystem` 讀 `engine.events`，它找的是擊殺類事件，不受影響。
- **音效那一半（查了，沒有殘留）**：`CAST_START` 只播一次性的 `SPELL_CAST`（`data/audio/cues.ts`，三個檔 0.633、0.546、0.154 秒，無循環、無持續音；用 `tools/ui-e2e/out/ogglen.cjs` 讀 Ogg 最後一頁的 granule position 算的）。音訊系統不聽 `CAST_BREAK` 也不聽 `CAST_CANCEL`，沒有「詠唱中持續的聲音」可停；取消時起手音最多多響不到 0.7 秒，和被打斷（`CAST_BREAK`）一致。要在取消時把起手音掐掉或淡出是新功能（要追蹤每個施法者的聲音實例），沒做；`AudioSystem` 的 `CAST_START` 同時在匯流排與 `GAME_EVENT` 各訂一次，靠 `throttleMs: 100` 擋成一次，這也沒動。
- **粒子那一半在 `engine/renderers/**`？** 否：序列收尾在 `engine/presentation/`（`VisualSystem`、`SequenceSystem`），沒有改，也沒有需要寫給渲染線的提案。
- **沒驗的**：真實畫面上取消奧義詠唱後粒子是否真的不再爆開（只驗到事件有送達、呈現端的清除函式有跑，沒有看畫面）；暫停中（`isRunning` 為 false）下的指令是立即套用，不經 `flushQueued`，那一 tick 的 `CAST_CANCEL` 仍會在下一個 tick 開頭被清掉（和修前相同，沒有擴大修）；戰鬥中放置單位的 `SPAWN` 現在送達，沒看畫面。

## 3. K2 之前錄的回放，用新規則重播會不同

- **結論：偵測早就有了（格式版本 `v`＋產生它的 `build`，載入時算 `versionMismatch`），不需要改引擎；重播確實會不同（實測）；唯一的缺口是提示只寫在 console、而且 `build` 每次部署都變，分不出「模擬規則真的改過」。缺口的修法是改檔案格式，屬提案，這一項沒改。**
- **現況（讀碼）**：`ReplayFile` 帶 `v: REPLAY_FILE_VERSION`（1）與 `build`（Vite 注入的 git 短雜湊，沒注入是 `'dev'`）。`isReplayFile` 只認 `v === 1` 與結構；`ReplayIO.check` 回傳 `versionMismatch = file.build !== BUILD_ID`；`useGameApp.playReplay` 看到不同只 `console.warn`，照樣播。回放檔的來源：`downloadReplay` 下載、選檔、`public/replays/<name>`（`?replay=`），所以舊檔可以進來。`public/replays/bench-magma-20.json`（11-18 錄，0 個指令，K2 之前）是目前唯一隨站台發布的回放。契約檢查：`tests/contracts/MANIFEST.json` 沒有回放相關項目。
- **證據（指令與結果）**：用暫時探針（不進版控）在 K2 合併前一個 main commit `7d955603`（`11db0d47^1`，暫時工作樹，已移除）錄一場（`buildBattle('TEAMS', 41)`、種子 4100、`battleScript` 佈陣，跑 1800 tick 內打完，`endTick=1027`、3 個指令）並存下結束時的 `stateOf`：
  - 在同一個 commit 重播：`replayed ticks=1027/1027 identicalToRecording=true`。
  - 在現行分支重播同一個檔：`replayed ticks=1027/1027 identicalToRecording=false`。
  所以 K2（奧義逐步扣魔，ADR 0026）之後，舊回放會走出不同的結局，而且載入時唯一的訊號是 `versionMismatch`（console 一行警告）。
- **測試**：`npx vitest run tests/ReplayIO.test.ts`（新檔，3 則，綠；偵測本來就在，不需要修前紅）：同 build 不標不符；別的 build 照樣載入並標 `versionMismatch`；`v` 不認得或缺欄位拒收。
- **為什麼不直接拒絕或在畫面提示**：`build` 每次 push 都變，用它拒絕等於拒絕所有舊檔（包括不影響模擬的 UI 改版）；畫面提示需要新的 UI 元件（現在沒有 toast 機制），而且還是分不出規則有沒有改。
- **提案（需要使用者同意，沒動手）**：
  1. `ReplayFile` 加一個 `rules` 欄位，值取自行為指紋基準檔（`tools/balance/` 的 `simFingerprint` 基準，模擬規則一改就必須重錄那份檔，所以它的雜湊自動代表「模擬規則版本」，不用靠人記得遞增）；`exportReplay` 寫入、`isReplayFile` 保持相容（缺 `rules` 的舊檔視為「規則版本未知」）。`ReplayIO.check` 把 `rulesMismatch` 和 `versionMismatch` 分開回傳。
  2. 載入時 `rulesMismatch` 才提示使用者「這份回放是舊規則錄的，重播結果可能不同」（做法：先在 `playReplay` 發一個 `ReplayNotice` 之類的狀態給 UI 讀，位置由 UI 設計決定），`versionMismatch` 但規則相同則靜默。
  3. 需要動的檔：`types.ts`（`ReplayFile`）、`engine/core/Replay.ts`、`engine/presentation/ReplayIO.ts`、`hooks/useGameApp.ts`、一個 UI 元件、`tests/Replay*.test.ts`；`public/replays/bench-magma-20.json` 要重錄（它是效能基準，不是行為基準）。
  4. 回退：新欄位是選填，刪掉欄位與提示即回到現況。
- **沒驗的**：K2 之後其他規則改動（K3 觸控、DM／DN 的點選規則）是否也讓舊檔不同沒分開量（它們不進模擬或只影響玩家指令）；有玩家指令的舊回放（含 `ORDER_*`）是否也走出不同結局沒測（這次那份有 3 個佈陣指令，沒有 `ORDER_*`）；`?replay=` 開機路徑沒在瀏覽器實跑。
- **已實作（2026-11-29，分支 `feat/replay-rules`，使用者同意加「規則版本」欄位）**：
  - `ReplayFile.rules?`（`types/Match.ts`）：選填；`exportReplay` 寫入 `RULES_ID`（`engine/core/Replay.ts`）；`isReplayFile` 接受沒有這欄的舊檔、`rules` 不是字串則拒收。
  - **規則版本的來源**：`tools/balance/fingerprint.baseline.json` 內容（去掉 CR 後）的 sha1 前 12 碼，`vite.config.ts` 建置時算好，用 `define: __RULES_ID__` 注入，比照 `__BUILD_ID__`；瀏覽器不讀基準檔。去掉 CR 是因為這台（CRLF）與 CI（LF）換行不同會算出不同的值。選它的理由（讀 `git log` 確認）：K2（`cedd9f7a`）、G1 數值、危害區 AI 這些改了模擬結果的 commit 都同時重錄了它；UI、素材改版不動它。讀不到檔時是 `'unknown'`，沒注入（例如腳本直接跑 TS）時是 `'dev'`。
  - `ReplayIO.check` 回傳 `versionMismatch`（build 不同）、`rulesMismatch`（檔有 `rules` 且和現在不同）與 `mayDiffer`（要不要提示）：規則不同一定提示；沒有 `rules` 的舊檔視為「規則未知」，只有 build 也不同才提示；規則相同、build 不同靜默。`public/replays/bench-magma-20.json` 沒動（沒有 `rules`、build 是 `19be49c6`），所以 `?replay=bench-magma-20` 現在會顯示提示：那份是效能基準、不是行為基準，提示卡片用 `.mat-blur`（`backdrop-filter`），會一直蓋在畫布上，所以 `tools/ui-e2e/perf-frames.mjs` 的 `replay_magma20` 場景載入後先按掉提示（一行；**這一行沒跑過 `perf:frames`**，因為它吃 HEAVY、A 線在量打光；要用 `perf:frames` 之前先確認該場景的數字與提示出現前同量級）。
  - 畫面：`hud.replayNotice`（`hooks/useGameApp.ts`）→ `components/ui/ReplayNotice.tsx`（延遲載入，進入點 256.1 → 256.4 kB），文字「Recorded with older rules — playback may differ」，沿用 `FactionWarning` 的卡片樣式、`IconButton` 關閉鈕，外層 `pointer-events-none` 不擋操作；`playReplay` 依 `mayDiffer` 設定，`leaveReplay`（重開、換圖、切模式）清掉。console 警告保留（只在 `mayDiffer` 時）。
  - 測試：`tests/ReplayIO.test.ts` 加 8 則（`RULES_ID` 等於基準檔雜湊、`exportReplay` 寫入 `rules`、`check` 四種情況加規則不同且 build 不同、`rules` 非字串拒收），修前 7 則紅（`stash` 掉實作後 `rulesMismatch` 是 `undefined`）。`node tools/ui-e2e/windows.e2e.mjs --only=replay-notice`（也包在 `--only=play`）：網路層把 bench 換成指定 build／rules，五種組合各一次，出現與否、關閉鈕、不擋操作、在可視區內都過；截圖 `tools/ui-e2e/out/replay-notice.png`（不進版控）。
  - **限制與沒驗的**：(1) **「規則一改就必須重錄」只靠慣例，沒有自動閘門**：`npm run balance:fingerprint`（`tools/balance/sim-fingerprint.mjs`）有差異時退出碼 1，但沒有任何測試、hook 或 CI workflow 呼叫它（grep `AGENTS.md`、`.claude/`、`.github/`、`tools/hooks/`、`package.json` 只有 `package.json` 的 script 一行）；`npm test` 也不比對基準檔。規則改了卻沒重錄，`RULES_ID` 不會變、舊回放不會被提示。這是偏離提案原文「不是的話換來源」的地方：留用，理由是手動遞增的版本常數更容易忘；要補閘門可把 `balance:fingerprint` 放進 `perf:guard` 或 CI。(2) 反過來，只因工具佈陣或步長這類「玩法沒改」的理由重錄基準，也會讓所有舊回放被提示（保守方向，誤報不漏報）。(3) 指紋只涵蓋 `SIM_SCENARIOS` 的三種情境與固定種子，沒涵蓋到的規則改動（例如只在 PLAY 玩家指令才走的路徑）不會讓雜湊變。(4) 沒有用「真的 K2 之前錄的回放」跑過畫面（e2e 是換掉欄位的 bench 檔）。(5) 手機版面沒截圖（只驗 1280×800）；卡片寬度 `w-11/12 max-w-md`、位置 `top-24` 與 `FactionWarning` 相同。(6) 提示沒有自動消失，要使用者按關閉或離開回放。

## 閘門與環境

- 第 1 項測試後來又加了一條：起手後再跑 60 tick（`RETREAT_ORDER_SETTLE_TICKS`），主角至少退 1 格（位移真的落地，六招都過）。
- `npm run lint`、`npm run build`（進入點 256.1／257.5 kB）、`npm run knip`、`npm test`（191 檔 1746 則）皆 exit 0，沒有接管線。
- `node tools/ui-e2e/with-heavy.mjs --who=B --what=play-leftovers-e2e-play -- node tools/ui-e2e/windows.e2e.mjs --only=play`：99 PASS、1 FAIL（`no console/page errors`，字型檔經 `node_modules` junction 回 403，已知的工作樹環境問題）。`engine/game.ts` 動了 tick 內事件清空的順序，所以另跑 `runtime-smoke`：PASS（0 page errors，引擎前進，畫面變動）。
- 三點 diff（`git diff main...HEAD --stat`）沒有 `engine/renderers/**`、`engine/graphics/**`、`tools/ui-e2e/baseline/**`；`engine/game.ts` 是唯一的產品程式變動（Facade 例外，見 §2）。
