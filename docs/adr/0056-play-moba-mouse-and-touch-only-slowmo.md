# 0056 PLAY 桌機改 MOBA 滑鼠、放慢只留給觸控瞄準

狀態：採用
日期：2026-12-15

## 背景

使用者 12-15 試玩 PLAY 四類都卡，定手感標準為 MOBA 式：右鍵點地移動、指令即時打斷、技能鍵＋滑鼠指向直接放、不放慢；桌機與手機一樣重（`docs/plans/play-feel.md` §1、§2）。手機的操作同日由使用者自己寫定：點技能鈕第一下進慢動作選目標、連點兩下放最近目標、射程外技能鈕不亮。

現行規則：ADR 0025 讓所有瞄準都放慢（`effectiveTimeScale` 只看 `state.aim` 有沒有值）；ADR 0026 的「PLAY 輸入對應」讓桌機左鍵按下就下令、右鍵或中鍵拖鏡頭、右鍵點一下取消瞄準，Quick Cast 預設關。

## 決定

- 本 ADR 只修訂兩條：ADR 0025「放慢由 `aim` 推導」的觸發條件，與 ADR 0026「PLAY 輸入對應」裡桌機滑鼠與 Quick Cast 預設的部分。兩份的其他條文（瞄準狀態的擁有者、`isCastTarget` 單一判斷、打斷規則、拒收、奧義逐步扣魔、觸控對應、技能鈕拖曳）照舊有效。
- **桌機滑鼠（PLAY）**，規則只在 `tapIntent.pointerGesture`，多一個「現在是否在瞄準」的輸入：
  - 右鍵：不瞄準時按下就下令（點敵人＝攻擊、點地＝移動、點身體框蓋住的地面＝移動，和原左鍵同一個 `resolveTap`）；瞄準中按下＝取消瞄準、不下令。
  - 左鍵：瞄準中按下就施放（`resolveTap` 的瞄準分支）；不瞄準時拖曳＝拖鏡頭，點一下不做事。
  - 中鍵：拖鏡頭（不變）。筆電觸控板沒有中鍵也能用左鍵拖鏡頭。
  - 同時按兩顆鍵（chord）照原本的機制，換算時用同一個 `pointerGesture`。
- **Quick Cast 預設開**（`playPrefs.DEFAULT_QUICK_CAST`）：按技能鍵直接對游標下的合法目標或地點施放；游標下沒有合法目標時照舊進入瞄準。選主角畫面的開關保留；已經存過偏好的瀏覽器照存的值。
- **放慢只給觸控瞄準**：`AimState` 加選填旗標 `slowmo`，由 PlayHUD 依開始瞄準那次事件的 `pointerType === 'touch'` 帶入（點技能鈕、從技能鈕拖曳）；鍵盤與滑鼠開始的瞄準不帶。`effectiveTimeScale` 只在 `aim.slowmo` 為真時乘 `PLAY_PARAM.AIM_SLOWMO_FACTOR`。`SET_AIM` 的唯一寫入者仍是 `UICommandSystem`，它把旗標一起存下。
- 右鍵送出的仍是 `ORDER_MOVE`／`ORDER_ATTACK`，經 `OrderIntake` 的 `orderInterrupts`，即時打斷規則不另寫。
- 手機（觸控）不變：單指放開下令、兩指鏡頭、技能鈕點一下進慢動作瞄準、瞄準中再點同一顆放最近目標、射程外技能鈕變灰、技能鈕拖曳施放。

## 放棄的做法

- 把 ADR 0025、0026 整份標成已取代：兩份大多條文仍有效，依 `docs/adr/README.md` 的修訂規則（先例 0030、0031）新開一份、不填取代。
- 瞄準中右鍵＝取消並移動（部分 MOBA 的做法）：一鍵兩個效果，玩家只想取消時主角會亂跑；先只取消，試玩後再議。
- 不瞄準時左鍵點一下仍下令：左右鍵做同一件事，拖鏡頭和下令要靠拖動距離區分，回到 11-25 「游標漂移變拖鏡頭而丟指令」的問題。
- 引擎用 `matchMedia('(pointer: coarse)')` 判斷要不要放慢：觸控螢幕筆電兩種輸入都有，要看那一次事件的指標種類；引擎也不該讀瀏覽器。

## 後果

- 放慢仍只改每幀跑幾個 tick（ADR 0016），模擬結果與指紋不變；`slowmo` 旗標不進指令紀錄（`SET_AIM` 本來就不進）。
- 受保護的驗收照本 ADR 改：`tests/contracts/PLAY.contract.test.ts` 的 P2 放慢、`tests/PointerGesture.test.ts` 的滑鼠對應、`tools/ui-e2e/windows.e2e.mjs` 的 K3 滑鼠與 Quick Cast 預設；K4 觸控驗收不動。
- 習慣左鍵下令的玩家要改用右鍵；瞄準提示文字「Esc／右鍵取消」不變。

## 證據

- `docs/plans/play-feel.md`
- ADR 0016、0025、0026
- `engine/systems/ui/tapIntent.ts`、`hooks/useGameInput.ts`、`components/ui/play/PlayHUD.tsx`、`components/ui/play/playPrefs.ts`、`engine/core/FixedStep.ts`、`engine/systems/orders/OrderIntake.ts`
