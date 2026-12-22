# 0061 直傷奧義的命中回饋：兩條管線共用一套，只動表現層

狀態：採用
日期：2026-12-22

## 背景

使用者 2026-12-21：「派Astra6.3H看目前特效，打擊感不太夠。先修奧義」「劍刃風暴比較明顯，還有隕石」。
改前量到：命中瞬間受擊者沒有姿勢變化，主特效蓋住受擊者，震動由配方預排、不看命中時刻。

## 決定

1. 直傷奧義（`power > 0`，35 招）的命中回饋集中在 `engine/presentation/vfx/UltContact.ts`，2.5D 與 3D 讀同一份狀態；參數只在 `data/vfx/ult_contact.ts` 的 `CONTACT`。
2. 是不是直傷只由 `openingBeat` 判斷，配方排程與執行期共用。個別奧義的風格寫在 `ULT_VISUALS[id].contact`。
3. 落地震動與專屬重擊聲（`ULT_IMPACT`）照出手時間送，全閃避、全吸收也送；受擊姿勢、描邊與破片只在真的扣到血時出現。
4. 只動表現層：不寫 `Agent`、不用模擬亂數、不改 `timeScale`。停頓只做在受擊者身上（最多 50 ms），不停全場。
5. 多段奧義首段與尾段加重，中段輕、不保持姿勢；重音之間留間隔。
6. 主特效的爆點對齊傷害那一刻，只在連續圖配方（`tools/assets/vfx-film/recipes.mjs` 的 `hit`）定，3D 即時與 2.5D 連續圖共用。`hit` 填「碰到目標、開始爆」的那格，不是最亮的一格；多段奧義第一下對 `hit`，`post` 取到收尾爆炸落在最後一下。改技能的段數或間隔時要重烘（`tests/LiveUlts.test.ts` 擋）。
7. 命中破片（`engine/renderers/ult/ContactBurst.ts`）畫在輪廓與 HUD 之間，避開其他單位的身體。

## 放棄的做法

- 全場定格：混戰時會讓沒被打到的單位一起停，多段奧義會累積成卡頓。
- 命中時把主特效退成半透明，讓受擊者露出來（前兩輪）：主特效當時早就炸開，讓位只讓畫面變空。爆點對齊之後命中格本來就看得到受擊者，這段程式已刪。
- 用「最亮的一刻」對齊傷害：最亮通常比觸地晚 0.1～0.6 秒，劍刃風暴的劍光因此早 0.45 秒炸開，數字和震動落在一個靜止的畫面上。

## 後果

- 命中附近的畫面全部改變；44 張奧義連續圖重烘 18 張。
- 2.5D 的受擊者在命中後約 0.1 秒是白色剪影加黑邊，比 3D 重；使用者 2026-12-22 選先上線、之後再看。
- 其餘 15 招奧義、小招與普攻沒有套用。

## 證據

- `engine/presentation/vfx/UltContact.ts`
- `data/vfx/ult_contact.ts`
- `engine/renderers/ult/ContactBurst.ts`
- `tools/assets/vfx-film/recipes.mjs`
- `tests/UltContact.test.ts`、`tests/UltLanding.test.ts`、`tests/LiveUlts.test.ts`
