# 輸入與音訊三個既有缺陷（B 線，分支 `fix/input-audio`）

> 日期：2026-11-29。從 main `34db843b` 開出，一項一個 commit，不碰 `engine/renderers/**`、`engine/graphics/**`、`tools/ui-e2e/baseline/**`。
> 範圍策略（`AGENTS.md`「No large blast radius」）：第 1 項動 `engine/systems/ui/tapIntent.ts`、`hooks/useGameInput.ts`、`tests/PointerGesture.test.ts`、`tools/ui-e2e/windows.e2e.mjs` 四個檔，加 `tests/PlayerOrders.test.ts`、`AudioEngine` 等各項自己的檔；每項檔案互不重疊，先在這裡寫明再動手。

## 1. 編輯模式觸控拖障礙物時放第二指，障礙物消失

- **成因**：拖障礙物的流程在滑過觸控門檻時就送 `REMOVE_OBSTACLE`（原格先清空），放開時才 `SET_OBSTACLE` 到落點或放回原格。第二根指標落下時，`handlePointerDown` 的多指分支把 `interactionMode` 設成 `IDLE`（非 PLAY 觸控的 `multiPointerGesture` 是 `CANCEL`），沒有任何地方補回 `SET_OBSTACLE`；之後 `resetGesture` 又把 `draggedObstacleRef` 清掉，障礙物就永遠不在了。拖單位同一條路：預覽姿勢（`px/py`、`dragOverQ/R`）留在拖曳位置，沒人提交也沒人清。
- **修法**：
  - `tapIntent.dragAbortCommand(drag)`：障礙物回傳原格的 `SET_OBSTACLE`、單位回傳原格的 `MOVE_AGENT`（既有指令，會清預覽姿勢與 `dragOver`）；規則只在 `tapIntent`，輸入層只轉送。
  - `useGameInput.abortDragAndReset`：第二指落下的分支先還原再 `resetGesture`，然後才依 `multiPointerGesture` 進入兩指平移鏡頭。
  - **規則改動（派工單明示）**：`multiPointerGesture(pointerType, activeCount)` 不再看 `isPlay`：觸控剛好兩指一律 `CAMERA_TWO_FINGER`（原本只有 PLAY，手動與編輯是 `CANCEL`）。`tests/PointerGesture.test.ts` 原本釘著 `multiPointerGesture(false, 'touch', 2) === 'CANCEL'`（檔頭標「執行代理不得修改」），這一條依派工單改了，並新增 `dragAbortCommand` 三則。捏合縮放本來就在 `useCameraControl`，與模式無關，沒動。
  - ADR 0026 的文字（「兩指拖曳與捏合控制鏡頭」寫在 PLAY 輸入對應那條）沒改；這次是把同一個規則擴到非 PLAY，要不要補 ADR 或 DECISIONS 由指揮決定。
- **測試**：
  - 紅綠：`node tools/ui-e2e/windows.e2e.mjs --only=edit-touch`（新增的 `runEditTouchSuite`，沒有動 K4 那一段）。用 CDP `Input.dispatchTouchEvent` 送真的觸控；先驗探針前提（畫布收到 `pointerType: touch`、拖曳真的開始＝原格障礙物已不在、真的同時按過兩根）。
  - 修前：障礙物項 `{"atStart":false,"atDrop":false}` 紅、單位項 `px/py` 留在拖曳位置且 `dragOverQ:0` 紅，探針前提全綠。
  - 修後：兩項綠（`{"atStart":true,"atDrop":false}`；單位 `px/py` 與開始前相同、`dragOver` 為 null）。
  - 單元：`npx vitest run tests/PointerGesture.test.ts`。
- **e2e 的穩定度**：每次手勢前現場重掃並確認那個螢幕點落在目標格（取樣點取格子中心，不取第一個掃到的邊緣點）；另外斷言兩指移動時送出了 `CAMERA_PAN`（手動模式兩指確實平移鏡頭）。
- **沒驗的**：真手機（iOS Safari）的兩根手指事件順序；第二指是筆或滑鼠時沿用 `CANCEL`，障礙物同樣會被還原（abort 在多指分支最前面，不看指標種類），但沒有用滑鼠＋觸控混合實測；PLAY 模式本來就不能拖障礙物，沒有改變。

## 2. 後撤類 SELF 機動技的目標格設在腳下

- **結論：目標格設在腳下本身不是錯，真正的缺陷是主角沒有戰鬥目標時射擊那一半落空。**
- **讀碼與實測**（暫時探針，已刪）：`OrderCast` 的 SELF 分支（ADR 0026：SELF 招玩家下令直接放）`aimCastAt(a, null)` 後把 `targetHex` 設成腳下。後撤的位移由 `planRetreatLanding` 在出手時重算，與 `targetHex` 無關，所以腳下沒影響。但後撤技（`rb_m1`、`mb_m1` 等六招）本身是 `SINGLE` 的射擊加位移：射擊對象取 `castAim(a)`＝`castTarget ?? target`。主角手上有戰鬥目標時（反擊中、剛下過攻擊指令）射擊照常命中（`SkillExecutor` 的 `retreated` 讓後撤後免射程檢查）；**沒有戰鬥目標時（剛走路、目標死了）`CAST_START` 的目標是 `ground-<腳下>`，沒有投射物、沒有傷害、沒有致盲**，只後撤。控制組：先讓主角有目標，同一招同一局面會發射、致盲。
- **修法**：`BTRegistry.OrderCast` 的 SELF 分支，射程 > 0 時呼叫 `aimRetreatShot`：
  - 戰鬥目標還活著：不動它（不改玩家鎖定的目標）。
  - 沒有戰鬥目標或已死：借 AI 同一個 `FindOptimalTarget` 挑目標；**挑到射程外（或死的）就丟掉**，戰鬥目標還原成空，只後撤、不射。這一條是顧問覆核時指出的：後撤技出手後不檢查射程（`SkillExecutor` 的 `retreated`、`ProjectileSystem.spawnProjectile` 都沒有），`FindOptimalTarget` 對單體敵方技最後會退到 `updateTarget`，不看射程，所以不加這條會變成無限射程的致盲（探針：敵人全在 6 格外、射程 4，修了第一版後仍然致盲了最遠的敵人）。
  - 射程 0 的招不受影響。
  - 這只讓玩家按鈕與技能資料描述一致，沒有新增選目標規則；若認為「沒目標時該不該射」是玩法問題，這個 commit 可以單獨回退。
  - **沒改**：戰鬥目標還活著但在射程外時，後撤技照舊會射它（既有行為，`retreated` 的設計就是「退開了仍打得到出手時鎖定的目標」）。
- **測試**：`npx vitest run tests/PlayerOrders.test.ts`，新增一組「後撤類機動技（射程 > 0，選目標方式 SELF）的射擊那一半」兩則：TARGET／NONE／DEAD 三種都要射中並後撤；FAR（所有敵人在射程外）只後撤、不致盲、不留戰鬥目標。紅綠：原本程式 NONE 紅（`expected 0 to be greater than 0`）；第一版修法 DEAD 與 FAR 紅；現行綠。另探針確認射擊後再跑 180 tick 主角沒有自己開始普攻（`a.target` 留著不會觸發自主攻擊，PLAY 沒指令時只反擊）。
- **沒驗的**：真實戰鬥中 `FindOptimalTarget` 挑到的敵人是不是玩家想射的那一個（單體敵方技走 `declaredTarget`＝`activation.enemyWithin` 內最近的威脅，其餘技能走 AI 的 `updateTarget` 評分）；`BLIND` 在測試裡用「剩餘時間 > 0」判斷，沒有逐一排除別的單位也會致盲（種子固定，修前 NONE／DEAD 為 0）；HANDOFF 提到的「身邊沒敵人時指令掛約 4.7 秒」**沒有重現也沒有查**（猜測是 `castIfAble` 的冷卻或射程判斷，與目標格無關，未驗證）。
- **出生保護的旁證**：開戰後前幾秒（`spawnTimer > 0`）所有投射物技能都不會發射（`ProjectileSystem.spawnProjectile` 直接 return），玩家在那段時間按後撤技同樣只位移；這是既有設計，沒動。

## 3. 音訊 `failedAssets` 整場不重試

- **成因**：`AudioEngine.failedAssets` 是 `Set<string>`，任何一次下載或解碼失敗就進集合，`loadBuffer` 與 `resolveBufferForCue` 都以此為由不再嘗試；音樂失敗時直接用合成鋪底到整場結束。
- **修法**：
  - `constants/audio.ts` 新增 `AUDIO_ASSET_RETRY`：`MAX_ATTEMPTS`（同一個檔最多 3 次，含第一次）、`MIN_INTERVAL_MS`（兩次至少隔 5000 毫秒）、`TIMER_MARGIN_MS`（音樂重試計時器的餘量 50 毫秒）。
  - `failedAssets` 改成 `Map<url, { failures, lastFailMs }>`；`canAttemptAsset` 判斷「沒失敗過，或次數未滿且隔夠久」；成功就刪紀錄。音效在每次要播時順便補試（`resolveBufferForCue`），不需計時器。
  - 音樂：`playMusic` 只在換場景時才被叫，所以失敗後在合成鋪底的同時排一個計時器（同時只有一個，記在 `fadingTimers`，`destroy` 一併清掉），到期補試**現在想聽的那一首**（排程後場景可能換了，它自己的失敗紀錄決定要再等或直接試），成功就換成真實曲目；次數用完不再排。
  - **重試窗口很短**：3 次、每次至少隔 5 秒，從第一次失敗起約 10 秒就放棄。夠擋瞬斷，擋不了斷網一兩分鐘；要更長就調 `AUDIO_ASSET_RETRY`（指數退避之類屬玩法／產品決定，沒做）。
- **測試**：`npx vitest run tests/AudioEngine.test.ts`（新增 `asset load retry` 一組 6 則：先失敗後成功能載入、間隔內不重試、一直失敗只試 `MAX_ATTEMPTS` 次、音樂鋪底後 playMusic 補試、音樂計時器自己重試、計時器等待中曲目換了仍補試現在想聽的、次數用完不再排並在 destroy 清除）。修前：前三則紅；音樂計時器的三則在補上計時器（與「補試現在想聽的」）前紅（`expected 1 to be greater than 1`、`expected 2 to be 3`、`expected 1 to be 2`）。`performance.now` 的 stub 只活在該組（`afterEach` 還原）；計時器那幾則用假計時器並讓 `performance.now` 與計時器一起小步前進（unlock 的背景預載也是計時器，時鐘若先跳過間隔它會把重試吃掉，測試就失去判別力）。
- **沒驗的**：真實網路的失敗型態（離線、404、解碼失敗）下的聽感；重試成功後音樂交叉淡化的實際聽感；`failedAssets` 不再保證「失敗＝永久」，若有別處（hook、測試）依賴它的集合行為，只在 `AudioEngine.ts` 內使用，已 `git grep` 確認。

## 閘門與環境

`npm run lint`、`npm test`、`npm run build`、`npm run knip` 結果與 `--only=play` 見回報。工作樹跑 e2e 時字型檔經 `node_modules` junction 回 403，「no console/page errors」那一項失敗是已知環境問題，沒有為它改程式。
