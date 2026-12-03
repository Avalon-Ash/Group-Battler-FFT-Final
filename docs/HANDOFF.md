# 交接

## 1. 目前狀態

- **12-03。** 程式在 `C:/Git/_wt_r3d_seams` 的 `feat/r3d-seams`。文件在主資料夾的 `feat/r3d-bridge`。兩條分支都還沒合併進 `main`、沒 push。
- 查版本用 `git log -8 --oneline`、`git -C C:/Git/_wt_r3d_seams log -8 --oneline`。查工作目錄用 `git status -sb`。已定做法見 [待辦](TODO.md)。
- 新渲染器仍用 `?r3d=1` 開啟。這次補上並提交：女性模型、三個以上陣營的換色、奧義爆光、PLAY 主角輪廓、3D 變羊、沙漠岩柱調暗。只在桌機驗過，手機都沒看。
- Cloud Run 12-03 部署了 revision 00017（程式 `e6adedb7`），iPhone 重載 18 輪閃退 1 次（第 3 輪），沒過；長跑約 429 秒閃退，也沒過；自己玩還沒測。上一版 00016（`1fffc6ed`）iPhone 重載 18 輪過；長時間連戰沒驗。[重載紀錄](plans/render-arch/diag/reload-iphone.md) 桌機長跑沒看到記憶體累積；Codex 檢查後撤回「音效不像原因」，「只載需要的模型」在最重回放幫助很小。閃退原因未證實。[Codex 檢查](plans/render-arch/diag/crash-review-codex.md) [長跑紀錄](plans/render-arch/diag/soak-iphone.md)
- 12-03 整套閘門跑在 `ea05e493`。兩套介面測試有既有的 touchmove 紅；新渲染器那套多一項 PLAY K4 紅，已在 `e6adedb7` 修（瞄準提示條不擋手指）。修完跑過 lint、單元測試、`e2e:play:r3d`、build，其他閘門沒重跑。
- 沙漠：只收了岩柱調暗。岩柱影子沒提交（見下面的問題）。單位補畫被否決。戰鬥中單位可讀性沒有改善。[第七輪結果](plans/render-arch/look/r7/RESULT.md)
- 法陣漏塊沒有重現，不能算修好。已修的是貼地檢查報紅（光束收窄到零），裁切邊界有單元測試保護。
- 舊版打光的遮罩串流已在 `main` 回退。程式支線仍依賴它，整合方式見 [12-01 協調紀錄](plans/render-arch/coordination-2026-12-01.md)。
- 派工前查即時額度（`quota` skill）。外派先用 Codex，同時最多一個任務。渲染程式同時只在一處改。
- 12-03 的審查與派工規則已寫進 `AGENTS.md`、`CLAUDE.md` 與兩份 `.claude` skill。
- 手機過關後才切成預設畫面並清舊程式。

## 2. 需要使用者回答

- 手機實測結果：00017 的重載與長跑都沒過，修好前不用再測；之後測冷啟動、換場、長跑、最重回放。測完再決定最重回放的 FPS 門檻；記憶體超標、必須降畫質時才請使用者選。合併、push 另外問。
- iPhone 系統紀錄已看，沒有蓋到兩次閃退；當時有別的遊戲佔大量記憶體。使用者 12-03：產品不能要求用戶先關其他 App，不做淨空手機的測試；目標是其他 App 開著也不閃退。等使用者同意開始減記憶體與補手機診斷。[解讀](plans/render-arch/diag/soak-iphone.md)
- 沙漠岩柱影子：使用者 12-03 同意先不加，等手機測完再談。[第七輪結果](plans/render-arch/look/r7/RESULT.md#影子為什麼沒有提交)
- [行為樹編輯器 G5](plans/optimization-2026-11.md#g5-行為編輯器) 的設計還要和使用者討論。手動模式是否放復原按鈕，以及突進落點是否也算瞬移，還沒定。

### 尚未回饋的實機確認

- 新渲染器最後一趟。看 iPhone 冷啟動、換場、長跑、最重回放與戰鬥畫面。[新渲染器實機細節](TODO.md#新渲染器)
- 現行版 PLAY。看桌機滑鼠、手機觸控、瞄準、技能取消與直橫版面。[PLAY 實機細節](TODO.md#play-與介面)
- 現行版打光與特效。看手機發熱、切回 App、暗底單位和大型技能。[打光與特效實機細節](TODO.md#舊版打光與特效)
- 其他還沒回饋的手感。看音效、速度線、導播換鏡與棋盤貼圖。[其他實機細節](TODO.md#其他回饋)
