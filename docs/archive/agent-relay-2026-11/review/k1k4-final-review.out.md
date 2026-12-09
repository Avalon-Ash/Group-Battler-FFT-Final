=== api-call single model=claude-fable-5-2 in=86826 out=34828 cost_usd=2.087728 stop=end_turn ===
# K1～K4 終審：3 個 important 建議試玩前處理，另有 1 個低頻 important

以下全部來自讀 diff 與兩個完整檔，沒有實跑。`castIfAble`、`SET_AIM` 的處理、`planRetreatLanding` 不在材料內，相關推論已標信心。`useGameInput.ts` 的行號是約略值。

## 1. important｜奧義詠唱中改目標，主角乾站
- **位置**：`engine/systems/ui/UICommandSystem.ts:546`（拒收判斷）、`:105-106`（取消前搖）；`SkillStateMachine.ts:50-55`
- **觸發**：奧義詠唱到一半（魔力已扣一部分）→ 再按奧義鍵（鈕不暗）→ 點另一格或另一個敵人。開 Quick Cast 時，游標換格再按一次就會發生。
- **結果**：前搖被取消、魔力不退，新的 CAST 指令寫入。之後 `activationBlock` 回 `MANA`，主角走到射程內站著不普攻，直到玩家下別的指令。這正是 K1 要消除的乾站。
- **證據**：`playerCastRefusal` 在取消前評估，`isThisWindup && drainsManaDuringWindup` 會跳過魔力檢查。`applyPlayerOrder` 之後才取消，取消後 `mp < cost`。
- **修法**：指令會取消「同一槽的逐步扣魔前搖」時，改用取消後的狀態判斷（`mp < cost` 就拒收，不打斷）。
- **信心**：高

## 2. important｜瞄準停在被拒收的槽，戰場點擊全被吞
- **位置**：`components/ui/play/PlayHUD.tsx:97-100`；`UICommandSystem.ts:546`；`tapIntent.ts` 的 `resolveAimCast`
- **觸發**：按技能 → 點遠處敵人（主角走過去）→ 以為沒按到，再按一次同技能（進入瞄準）→ 主角放完，該槽進冷卻。
- **結果**：瞄準提示還在。點目標被引擎靜默拒收（`break` 在清 `state.aim` 之前）。點地面不會變移動。再按同一顆鈕只跳「冷卻中」就 return，走不到切換瞄準那一行。只能按 Esc、右鍵或提示上的小 X；手機只剩小 X。若 ADR 0025 的瞄準放慢仍生效，這段期間時間也一直慢著。
- **修法**：`pressSlot` 先處理 `aimSlot === slot.slot` 的取消，再看 refusal。ORDER_CAST 被拒收時，同一處把該單位的 aim 清掉。
- **信心**：中（前提是 `SET_AIM` 或其他地方沒有自動清，材料內看不到）

## 3. important｜滑鼠已按著一顆鍵時，再按另一顆不會下令
- **位置**：`hooks/useGameInput.ts` 的 `handlePointerDown`（約 139-189）、`handlePointerMove`
- **觸發**：PLAY 桌機，右鍵拖鏡頭還沒放開就按左鍵（快速操作時兩鍵重疊很常見）。
- **結果**：依 Pointer Events 規格，同一指標已有鍵按著時，再按別的鍵只發 `pointermove`，不發 `pointerdown`，所以指令直接掉。接著放開右鍵也不發 `pointerup`，模式停在 PAN，變成左鍵在拖鏡頭。反向（左鍵按著時右鍵取消瞄準）同樣無效。
- **證據**：兩個處理函式都沒讀 `e.buttons` 或 `e.button` 的變化。
- **修法**：在 `pointermove` 偵測 `buttons` 變化（`e.button !== -1`），交給 `pointerGesture` 分派。
- **信心**：高（機制）；頻率中

## 4. important（低頻）｜技能鈕拖曳中主角陣亡，`dragRef` 殘留
- **位置**：`PlayHUD.tsx:121`（`dragRef.current !== null` 就 return）；沒有 `onLostPointerCapture`
- **觸發**：拖著技能鈕時主角死亡，`bar.alive` 變 false，按鈕卸載，收不到 `pointerup` 或 `pointercancel`。
- **結果**：若 HUD 在下一場沒有重掛：
  - 觸控：之後所有拖曳施放失效，只剩點按。
  - 滑鼠（`pointerId` 固定）：游標滑過任一技能鈕就誤送 `SET_AIM`，要再點一次鈕才恢復。
  - 游標格也停在最後位置。
- **修法**：加 `onLostPointerCapture`，走和 cancel 相同的清理。`bar.alive` 轉 false 時清 `dragRef`。
- **信心**：中（取決於 HUD 是否跨場保留）

## 5. pre_existing｜編輯模式觸控拖障礙物時落下第二指，障礙物消失
- **位置**：`useGameInput.ts` 多指分支（約 141-154）
- **證據**：進入 DRAG_OBS 時已送 `REMOVE_OBSTACLE`。第二指把模式設成 IDLE，放開時不走回填的 `SET_OBSTACLE`。DRAG_UNIT 的暫態 `px/py` 同樣不還原。
- **信心**：高（非 PLAY，這次沒變糟）

## 6. nit｜架構
- `UICommandSystem.applyPlayerOrder` 直接呼叫 `engine.combat.cancelCast` 與 `engine.movement.allowImmediateRepath`，不經 bus；還新增寫入 `aiUpdateTimer`，多了一個寫入者。
- `cancelWindup` 在 `SkillStateMachine` 寫 `currentTelegraph`，`CombatSystem` 也寫同一欄位。
- `PlayHUD` 自己判斷滑鼠鍵與拖曳門檻（`pointerType === 'touch' ? TOUCH : MOUSE`），和 `useGameInput` 重複，也違反 `tapIntent` 檔頭的「輸入層不自行判斷」。
- `CAST_BLOCK_HINT_MS` 是元件內常數。

## 7. 測試沒蓋到、實機風險高的
- **後撤類 SELF 機動技（射程大於 0）**：`BTRegistry.ts:573-576` 把 `targetHex` 設成自己腳下，測試只蓋射程 0。若 `planRetreatLanding` 以 `targetHex` 當參考點，方向會是零向量。試玩時請先按一次確認。信心低。
- **`CAST_CANCEL` 的其他消費者**：只看到 HUD 文字與 `sequences.cancel` 接了。請 `git grep CAST_BREAK`，確認音效與蓄力粒子有沒有對應的收尾。信心低。
- **指標狀態機與拖曳生命週期**：`useGameInput` 的狀態機和 `PlayHUD` 的拖曳都沒有單元測試，只測了純規則。第 3、4 項都落在這個缺口。
- **舊回放**：K2 改變了純 AI 模擬。部署前存的回放若只有種子加指令紀錄，重播結果會不同。信心低（沒看到回放格式）。

整體上線風險：**中**。單純的點擊下令、兩指平移、拒收路徑在邏輯上沒看到問題；但第 1、2 項會重現「點了沒反應／主角乾站」，第 3 項會在快速操作時掉指令，正是這次要消除的體感。
