# 換班：給下一任主席（Fable 5.2，11-29 21:00 週額度重設後）

寫於 2026-11-29 約 20:45，前任主席 Opus 5.5（這個工作階段從 11-28 跑到現在，上下文已滿，改由新工作階段接）。

## 一句話
使用者要**換架構**：世界改由 WebGL 直接畫（ADR 0035）。你的第一件事是寫新架構的開案書，重寫前先推一頁 iPhone 實機試作。

## 先讀
1. `docs/HANDOFF.md` §2 第 0 點（iPhone 卡頓與崩潰、換架構，最優先）。
2. `docs/adr/0035-webgl-world-renderer-direction.md`（方向、解除的禁令、放棄的做法）。
3. `docs/plans/ios-webgl-research.md`（WebKit 原始碼與 bug 的查證，含出處）。
4. `docs/plans/canvas-workset.md`（畫布清單：開案書要逐類回答「像素怎麼不經 2D 畫布到顯示卡」）。
5. `docs/plans/gpu-sprites-survey.md`、`docs/plans/gpu-geo-mask.md` §4 G4、`docs/plans/gpu-vfx-mask.md`（遮罩串流 S0～S3 的記錄器已證明特效、標示、單位都能錄成依繪製順序的 instance；缺的是來源圖管線）。
6. `.agent/shift/LOG.md` 11-29 19:2x 之後幾筆。

## 使用者 11-29 的決定（原話或選項）
- 「現在很多 AI 直接渲染 3D 無材質的都順得很，我們慢應該是原來架構上設計不合適，該換就換，因為現狀修起來不見得比較省。」
- 「合約不應該阻擋換架構，註解掉這些阻擋項」→ 已改 `CLAUDE.md`、`AGENTS.md`，渲染函式庫不再禁用、WebGL 不限 `lighting/`（下一個工作階段才生效）。可評估 PixiJS 等成熟函式庫，進入點預算（257,500 bytes）要在開案書重訂。
- **不還原**下午的遮罩串流（S0＋S2 `72e6cb9e`、S3 `58ba4fdd`）；**不推**暫時關手機打光的版本；線上 iPhone 在新架構上線前會一直崩，使用者知情。
- 早上 12:50 以前 iPhone 看還好（11-28 的打光，每幀整張上傳世界畫布那版）。
- 「技術問題就換技術解決，不要硬鑽」；有需要決定就問顧問；「碰到阻礙先上網找成品」。
- 合併與 push：今晚的過夜授權已過期，**照舊每次分開問**。

## iPhone 數字（使用者實機，iPhone 14 Pro、Safari）
- 打光開（線上 `44468ce3`）：展示模式 FPS 0.6、單幀最長 9.3 秒、換兩次場景「重複發生問題」。
- `?perf&lit=0`：不崩、16.5 FPS（1% low 13.9、frame 60.6 ms、world 1.57 ms）。和 11-09 的 41.7 條件不同，還沒判是不是退步。
- 模擬對照（A 線，桌機 iPhone 模擬，不是實機）：換場 3 次的遮罩來源上傳，早上 47 張、線上 581 張（多的是 `VFXPartStore` 零件畫布）；`AlphaTextureCache` 600 幀才淘汰（手機上等於不淘汰）；調度器 `IGNORE_FRAME_MS` 250 讓每幀都超過的手機永遠停在階層 0。

## 未合併、等你或使用者決定的
| 分支 | 內容 | 狀態 |
| :-- | :-- | :-- |
| `fix/iphone-stall`（`538cbd66`） | `?perf` 打光計數＋崩潰前飛行記錄（`LightingDiag.ts`），預設行為不變，閘門全過 | 沒合併；推上線要先問使用者。HANDOFF、WORKLOG 會和 main 衝突（它寫了 §2 O 第 0 項與 EL） |
| `fix/iphone-stall-on-revert`、`wip/iphone-stall-lite` | 還原後套診斷、試做的上傳預算（沒收） | 參考用 |
| `perf/drape-hexclip`（`d7760f35`、`5fc56433`） | S1 桌機鋪設提速，省量沒到驗收，不收 | ADR 草稿也叫 0035，和 main 撞號，要用就改號 |
| `feat/unit-normals` | 單位法線圖 | 留著，工作樹 `C:\Git\_wt_unit_normals` |

## 還沒驗、沒做的
- `e2e:ui` 在 main（20:0x）：376 PASS、1 FAIL＝「no console/page errors」，console 有三次 `Ignored attempt to cancel a touchmove event with cancelable=false`。可能是 B 線新加的編輯觸控 e2e（`runEditTouchSuite`）或「觸控兩指在所有模式平移鏡頭」的改動，沒查。
- `perf:frames` 的 `replay_magma20`（回放提示那一行「先按掉提示」）沒實跑。
- iPhone 上今晚所有改動都沒驗。
- `tools/ui-e2e/out/`（12 GB）沒清；工作樹 `_wt_lit_plan`、`_wt_soak_hang` 的證據已搬到 `C:\Git\_asset_staging\evidence\`。
- `victory_sting.ogg` 與 `victory_1.ogg` 內容重複，要不要合成一份待使用者。

## 輪班設施
`.agent/shift/`（PROTOCOL、QUEUE、LOG、LOG-B、LOG-C）是 11-28～29 用的，現在沒有 LOCK、沒有 HEAVY；QUEUE 已寫回 HANDOFF，可以不用。重工作互斥工具：`node tools/ui-e2e/with-heavy.mjs --who=<線> --what=<做什麼> -- <指令>`。

## 環境
- 主資料夾在 `main`（`1fa13e07`），乾淨。
- 保真工具已固定文字 gamma（`--disable-features=UseGammaContrastRegistrySettings`），打光基準 11-29 在 main 重錄過，`perf:guard` 全過。
- 全域憲法環境事實 11-29 補了兩條（PowerShell 5.1 的 `.ps1` 只寫 ASCII；螢幕休眠時主顯示器換成內顯會改文字 gamma）。
