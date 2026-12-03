# 交接

## 1. 目前狀態

- **12-04。** 程式在 `C:/Git/_wt_r3d_seams` 的 `feat/r3d-seams`（`c107a8ac`）。文件在主資料夾的 `feat/r3d-bridge`。兩條分支都還沒合併進 `main`、沒 push。
- 查版本用 `git log -8 --oneline`、`git -C C:/Git/_wt_r3d_seams log -8 --oneline`。查工作目錄用 `git status -sb`。已定做法見 [待辦](TODO.md)。
- 新渲染器仍用 `?r3d=1` 開啟。這次補上並提交：女性模型、三個以上陣營的換色、奧義爆光、PLAY 主角輪廓、3D 變羊、沙漠岩柱調暗。只在桌機驗過，手機都沒看。
- Cloud Run 12-03 晚部署了 revision 00018（程式 `06f7849a`，使用者同意），iPhone `soak-ab` 三組各 10 分鐘跑完沒閃退，共兩趟（第二趟結束時音訊在播；仍不能證明是哪個改動有效）。重載 18 輪全過（一趟，機率上不足以證明修好）。前一版 00017（程式 `e6adedb7`），iPhone 重載 18 輪閃退 1 次（第 3 輪），沒過；長跑約 429 秒閃退，也沒過；自己玩還沒測。上一版 00016（`1fffc6ed`）iPhone 重載 18 輪過；長時間連戰沒驗。[重載紀錄](plans/render-arch/diag/reload-iphone.md) 桌機長跑其實一直變大，12-03 傍晚找到並修掉一個桌機原因（記錄畫布），手機未驗。Codex 檢查後撤回「音效不像原因」，「只載需要的模型」在最重回放幫助很小。閃退原因未證實。[Codex 檢查](plans/render-arch/diag/crash-review-codex.md) [長跑紀錄](plans/render-arch/diag/soak-iphone.md)
- 12-03 整套閘門跑在 `06f7849a`：`e2e:ui` 的 touchmove 紅（既有）、`bench-gate` 的繪製次數紅（改前也紅），其餘全過；`capture-check`、`drape-check`、`drape-clip`、`xray-check` 也過。
- 沙漠：只收了岩柱調暗。岩柱影子沒提交（見下面的問題）。單位補畫被否決。戰鬥中單位可讀性沒有改善。[第七輪結果](plans/render-arch/look/r7/RESULT.md)
- 待清：`C:/Git/_wt_r3d_upload`（`feat/r3d-ambience`，內容已收進 `feat/r3d-seams`，只剩未追蹤的 `tools/ui-e2e/out/`），回 `main` 那輪拆。
- 12-03 晚排程：A 地面光影 → 一趟手機（外觀、B 對照、C 試玩）→ 設預設 → 合併。Codex（gpt-6.1-sol）、Neon medium（13.4 萬 token）、顧問討論過；地面的新舊數字鏡頭不同，只當參考。**使用者說手機解析度不用提高。** Codex 週剩 5%（RELAY DIORAMA 在用，等他重置），重置前不派。
- 使用者選熔岩 A，ACES 與四地形跟調在 `08b771c7`。12-04 再做完 A2：地面小物件 `993e8a76`（`?decor=0` 關）、背景與局部光 `c107a8ac`（`?backdrop=0`、`?evlights=0` 關）。只在桌機模擬手機看過靜止圖與戰鬥截圖，手機效能未驗，未部署。局部光是四盞點光，最可能拖慢手機，慢就先關它。
- **接手先做**：`c107a8ac` 的整套檢查 00:27 在背景開跑，換班時過了 lint、build、兩種 smoke、`e2e:play:r3d`，`e2e:ui` 還在跑，其餘沒結果。先看 `_wt_r3d_seams/tools/ui-e2e/out/gates/*.log` 的時間與結尾；沒跑完就在 `_wt_r3d_seams` 跑 `bash tools/ui-e2e/out/final.sh`（含 260 秒記憶體）。跑完看 `git status`：hazard 會改 `docs/plans/render-arch/seams/hazard/`，要 `git checkout --` 還原。已知會紅：`e2e:ui` 的 touchmove、`bench` 的繪製次數（都是改前就紅；繪製次數可能再多，看增量）、`r3d:shots` 熔岩三項。
- 熔岩三項：亮度兩項是 A 的樣子，門檻待使用者定，不自行放寬；影子邊緣那項把 `crackGlow` 關掉重量一次。還要看單位移動中的連續畫面，再叫顧問，然後一次問使用者門檻與部署。
- 法陣漏塊沒有重現，不能算修好。已修的是貼地檢查報紅（光束收窄到零），裁切邊界有單元測試保護。
- 舊版打光的遮罩串流已在 `main` 回退。程式支線仍依賴它，整合方式見 [12-01 協調紀錄](plans/render-arch/coordination-2026-12-01.md)。
- 派工前查即時額度（`quota` skill）。外派先用 Codex，可以盡量用（使用者 12-03：最近常送重置），同時最多一個任務。渲染程式同時只在一處改。
- 12-03 的審查與派工規則已寫進 `AGENTS.md`、`CLAUDE.md` 與兩份 `.claude` skill。
- 手機過關後才切成預設畫面並清舊程式。

## 2. 需要使用者回答

- 檢查跑完後一次問：熔岩亮度門檻要不要跟著 A 改；要不要部署上手機一趟（外觀、關畫家橋對照、試玩一起看）。00018 的部署同意已用掉。
- 手機實測結果：00017 的重載與長跑都沒過，00018 的 soak-ab 兩趟、重載一趟都過；之後測冷啟動、換場、長跑、最重回放。測完再決定最重回放的 FPS 門檻；記憶體超標、必須降畫質時才請使用者選。合併、push 另外問。
- iPhone 系統紀錄已看，沒有蓋到兩次閃退；當時有別的遊戲佔大量記憶體。使用者 12-03：產品不能要求用戶先關其他 App，不做淨空手機的測試；目標是其他 App 開著也不閃退。桌機量到音樂全部解碼常駐（48 kHz 約 384 MB）。音樂已改成用到才解碼（148 MB，已部署在 00018）；飄字快取試過沒達標已撤回；頂點上傳少 63%、記錄畫布修正也已部署在 00018。下一步：手機冷啟動三次與自己玩。Codex 與 agy 都建議直接上機，不再查桌機。[解讀](plans/render-arch/diag/soak-iphone.md)
- 沙漠岩柱影子：使用者 12-03 同意先不加，等手機測完再談。[第七輪結果](plans/render-arch/look/r7/RESULT.md#影子為什麼沒有提交)
- [行為樹編輯器 G5](plans/optimization-2026-11.md#g5-行為編輯器) 的設計還要和使用者討論。手動模式是否放復原按鈕，以及突進落點是否也算瞬移，還沒定。

### 尚未回饋的實機確認

- 新渲染器最後一趟。看 iPhone 冷啟動、換場、長跑、最重回放與戰鬥畫面。[新渲染器實機細節](TODO.md#新渲染器)
- 現行版 PLAY。看桌機滑鼠、手機觸控、瞄準、技能取消與直橫版面。[PLAY 實機細節](TODO.md#play-與介面)
- 現行版打光與特效。看手機發熱、切回 App、暗底單位和大型技能。[打光與特效實機細節](TODO.md#舊版打光與特效)
- 其他還沒回饋的手感。看音效、速度線、導播換鏡與棋盤貼圖。[其他實機細節](TODO.md#其他回饋)
