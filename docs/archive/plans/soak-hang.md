# 換很多場之後頁面會當（soak-hang，2026-11-28～29）

> B 線主席 Opus 5.5（指揮派的 QUEUE 第 10 包）。分支 `fix/soak-hang`，從 main `3c3b869a` 開。不改渲染程式。
> 來源：`docs/HANDOFF.md` §2「瀏覽器探針換很多場（約 20～30 場）後頁面會當，main 也一樣，原因未查」，出處 `docs/archive/WORKLOG.md` §2 DH（K1 那一輪：「第 27 輪」）。
> 機器：RTX 4070（每支探針都印 `UNMASKED_RENDERER_WEBGL`，全部是 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 …)`）、Edge 158 無頭、開發伺服器。

## 1. 結論

> 注意：`npm run perf:soak` 現在在 main 上會以 exit 1（GROWTH）結束：browserMB 是 Playwright 下才有的（§5），rendererMB 是 §4 的工作集。它不是閘門，用法與怎麼讀見 §7。

1. **HANDOFF 那句「頁面會當」是探針自己的錯，產品沒有當。** 原探針的三個等待迴圈只靠模擬時間前進離開；一場打完引擎停機、`battleTime` 不再走，PLAY 的結算又不會自己換場，`page.evaluate` 就永遠不回來。重現時是第 1 場就卡（A 段第 12 輪），頁面一直活著（§2）。「第 27 輪」是迴圈序號，不是第 27 場。
2. **產品三種換場方式各跑 56～61 場，沒有一次當、停住或變慢**（HANG、STALL、SLOW 都沒出現；JS heap、DOM、監聽、GL 物件、匯流排訂閱、rAF 迴圈數都平），§3。
3. **長跑另外看到：renderer 行程私有記憶體開頭幾分鐘長得很快，之後變慢、但沒看到真正持平**（不經 Playwright、展示 1×，三次：8.5 分 1,080 MB（lit=1）、943 MB（lit=0）；長跑兩段各 11 分鐘前景，中間進背景 7 分：第一段 205 → 891 MB，進背景瀏覽器自己放掉到 505，回前景 30 秒回到 849，第二段結束 958 MB，最後 6 分鐘每分約 +9 MB）。lit=0 也長（和打光無關）。前景 11 分鐘內沒當、沒被回收；之後會不會持平沒量到（更長的連續前景沒跑）。看起來是內容變化時配置的繪圖工作集，不是 JS 物件；確切是哪一塊沒定位（§4、§8）。手機（記憶體小）會不會被系統回收分頁沒驗。
4. Playwright 下 browser 行程每抓一次單位圖集就多留一份（展示每場約 +10 MB）。**只在 Playwright 無痕分頁的遊戲裡看到**；不經 Playwright 的遊戲三次 browser 都平（§5）。是 DevTools 工作階段、無痕設定檔、還是 Playwright 的啟動旗標造成，沒有分開。

## 2. 原探針為什麼會「當」

當時的探針是 `tools/ui-e2e/out/input-latency3.mjs`／`input-latency3b.mjs`（不進版控，主資料夾還在）。3b 只比 3 多印一個 `[i:kind]`，所以「第 27 輪」是 A 段迴圈的序號 `i`。

讀碼：
- 探針的三個等待迴圈都只靠「模擬時間前進」離開：`measureMove` 的 `while (bt() - b0 < 3)`、普攻前搖的 `while (bt() - b0 < 4 && …)`、`watch` 的 `while (bt() - b0 < maxSim)`。
- 一場打完時 `VictorySystem.updateFinishing` 呼叫 `engine.stop()`，之後 `GameEngine.tick` 第一行 `if (!this.isRunning) return`，`battleTime` 不再前進。PLAY 的結算畫面不會自己換場（`MatchFlowSystem.update` 的 RESULT_HOLD 只在展示模式計時），要玩家按「再來一場」。
- 探針只在每一輪開頭查一次 `ensureAlive`，`page.evaluate` 沒設逾時；一場在等待迴圈裡分出勝負，就永遠等下去。

量測（`tools/ui-e2e/out/soak/latency3-watch.mjs`：原檔加看門狗，每 10 秒另開一個 evaluate 讀現場）：

| 跑法 | 結果 | 卡在哪 | 卡住時的現場 |
| :-- | :-- | :-- | :-- |
| 原檔（`FIX=0`，K=10） | 紅（看門狗 60 秒判卡住） | A 段第 12 輪（`idle`，`measureMove`），**第 1 場**（matches=1） | `isRunning=false`、`phase=RESULT_HOLD`、`battleTime` 停在 10.38；看門狗的 evaluate 每次都回來，rAF 照跑（90 秒 17,801 幀）＝頁面沒當 |
| 只在那三個迴圈加「引擎停了就跳出」（`FIX=1`） | 綠，exit 0，115 秒 | — | A 段 39 輪全跑完（中間換了 5 場），B 段四個職業都跑完 |

指令：`node tools/ui-e2e/out/soak/latency3-watch.mjs 10`（`FIX=1` 為對照），輸出 `latency3_fix0.log`、`latency3_fix1.log`（同資料夾）。

## 3. 長跑探針與產品的結果

工具：`tools/ui-e2e/soak.mjs`（`npm run perf:soak`，參數與判紅規則寫在檔頭）。三種換場方式：
- `showcase`：展示模式自己換場（產品首頁；探針只送 `SET_TIME_SCALE` 5 倍，走 `UICommand`）。
- `play-ui`：PLAY，每場打完按結算畫面的 `play-next-btn`（產品 UI 的路）。
- `play-direct`：PLAY，主角陣亡或分出勝負就直接呼叫 `engine.matchFlow.nextPlayMatch()`（舊探針的路；產品 UI 只有結算畫面那顆鈕會呼叫它，戰鬥中途換場是產品走不到的路）。

「開了新的一場」用開戰快照 `engine.commands.matchStart` 換了物件判斷（產品訊號），每場一列：牆鐘、場上單位數、場景、JS heap（強制 GC 後）、DOM、監聽（自己掛的計數＋CDP `JSEventListeners`）、存活畫布數與像素（依建立者分）、GL 物件存活數（包 `WebGL2RenderingContext` 的 create／delete）、匯流排訂閱、rAF 迴圈數、計時器、音訊節點、指令紀錄、戰鬥日誌、圖集條目與像素、圖集抓了幾次幾 MB、品質階層、每幀時間、browser／renderer／GPU 行程私有記憶體。

工具自我驗證：`--inject-leak`（每場在頁面多留一張 2048² 畫布）30 場紅 GROWTH，`canvasMPx` 前 10 場中位數 183.47 → 後 10 場 265.71、ρ 0.93（`selftest.log`）。

| 跑法（lit=1，倍率 5） | 場數 | 牆鐘 | HANG／STALL／SLOW | 紅的項目（前 10 場中位數 → 後 10 場） | 平的 |
| :-- | --: | --: | :-- | :-- | :-- |
| showcase | 56（55 列） | 564 s | 無 | browserMB 147.6 → 581.8（ρ 1.00）、rendererMB 392.5 → 715（ρ 0.95） | heap 58→57、DOM 80、監聽 185、GL 66→70、bus 16、rAF 1 |
| play-ui | 61（60 列） | 281 s | 無 | browserMB 89.4 → 243.2（ρ 1.00）、rendererMB 365.6 → 582.5（ρ 0.99）、CDP JSEventListeners 296 → 435（ρ 0.99） | heap 47→54、自己掛的監聽 189、GL 79→78、bus 16 |
| play-direct | 61（60 列） | 187 s | 無 | browserMB 86 → 171.2（ρ 1.00）；rendererMB 353 → 457（ρ 0.98，未過門檻） | 同上 |

| showcase lit=0（最終版工具） | 59（58 列） | 564 s | 無 | browserMB 150 → 600.8（ρ 1.00）；rendererMB 333.4 → 412.2（ρ 0.94，未過門檻） | 同上；GL 0（打光關） |
| play-ui lit=0 | 61（60 列） | 273 s | 無 | browserMB 87.5 → 232.2、CDP JSEventListeners 283 → 426（ρ 1.00）；rendererMB 303.7 → 377.5（未過門檻） | 自己掛的監聽 189 平 |
| play-direct lit=0 | 61（60 列） | 185 s | 無 | browserMB 88.1 → 177.2；rendererMB 278.1 → 345.6（未過門檻）；CDP 監聽 256 → 256 平 | 同上 |

圖集抓取劑量（lit=0 那三支，包 `window.fetch` 計 `/assets/units/*.webp` 的 content-length）：showcase 694 次 524.4 MB／59 場（每場 8.9 MB，browserMB 每場約 +9.3 MB）、play-ui 227 次 175.4 MB、play-direct 155 次 122 MB；browserMB 的斜率和劑量對得上。

Playwright 下 rendererMB：lit=1 的 showcase 392.5 → 715（紅），lit=0 的 showcase 333.4 → 412.2（未紅）；不經 Playwright 時 lit=1／lit=0 都長到 0.9～1.1 GB（§4）。打光可能讓它長得多一些，但 lit=0 也長，打光不是主因。

play-ui（lit 1 與 0 都是）CDP 的 JSEventListeners 每場多約 2.4 個、自己掛的監聽計數（不含 `once`）是平的；play-direct 不長。差別是 play-ui 每場會出現結算畫面、按鈕；疑似 PLAY 結算／HUD 元件每場留下 `once` 或掛在已移除節點上的監聽。沒查到是哪一個（§8）。

每場的前提都成立：每場都有 8～20 個單位、五種場景都出現過、場數由產品訊號數。

收尾三次量（原樣 → `Memory.simulatePressureNotification critical`＋GC → 關分頁）：showcase browser 619.3 → 619.3 → 59.3、renderer 713.5 → 792.7 → （分頁關了）；play-ui browser 262.5 → 261.4 → 54.6。

## 4. renderer 行程一直長（真實使用者也會碰到）

| 對照 | renderer 私有記憶體 |
| :-- | :-- |
| 不經 Playwright（自己起 Edge 無頭、一般設定檔、頁面上沒有任何 DevTools 工作階段；`out/soak/raw-browser.mjs` 只在工作樹，進版控的同一量法是 `tools/ui-e2e/soak-raw.mjs`），展示 1×、lit=1、8.5 分 20 場 | 198.2（1 s）→ 503.5（31 s）→ 1,079.9 MB（489 s），31 s 之後約 +68 MB／分，沒有平台 |
| 同上 lit=0（8.5 分 20 場） | 197.4 → 802.8（245 s）→ 931～943 MB（275～489 s 平） |
| 長跑：同上 lit=1，前景 11 分 → 背景 7 分 → 前景 11 分（`npm run perf:soak-raw -- <HEAVY 檔> 11 130 1`，48 場） | 205 → 713（214 s）→ 837（427 s）→ 891.5（609 s）；進背景 504.9（平 7 分）；回前景 849.2（30 s）→ 908.9 → 957.7 MB（結束，最後 6 分約 +9 MB／分） |
| PLAY 一場打完停在結算畫面（模擬停、畫面照畫；Playwright） | 383～399 MB，80 s 平 |
| Playwright 倍率 5：showcase／play-ui／play-direct（對場次與牆鐘的最小平方斜率） | 每分鐘 +42／+62／+55 MB（每場 +7.1／+4.6／+2.7 MB） |

讀法：
- lit=0 也長：和打光通道無關。
- 靜止畫面不長、背景分頁放掉一大塊、回前景很快長回來：像是內容一變（新場景、新陣容、新特效）就配置的繪圖工作集（2D 畫布快取、Skia 資源、解碼點陣），瀏覽器在分頁進背景時回收。記憶體壓力通知＋GC 沒放（713 → 793；這只在 Playwright 下量過），所以它不是 JS 物件。
- 存活畫布數從約 1,050 張長到約 2,100 張、像素 120 → 150 MPx，長的是 `VFXPartStore`、`CoreFactory`／`UnitFactory`、`VFXPartStore<UnitIndicatorPainter`（依建立者分的數在 `soak_*.json` 的 `canvasByWho`）；它們在 30 場後大致平。畫布像素若都在 renderer 裡（小畫布或 `willReadFrequently` 不上 GPU），150 MPx 約 600 MB，量級對得上，但「哪些畫布不在 GPU」沒驗。
- 懷疑的資源種類（沒定位到模組）：2D 畫布的點陣（VFX 零件、單位、地塊的快取畫布），其次是 Skia／解碼快取。GL 貼圖（GL 物件存活數 60～89 平）、ImageBitmap（存活 0）、JS 物件（heap 平）可以排除。

## 5. Playwright 下 browser 行程每抓一次圖集多一份（工具的）

`SpriteAtlasStore.decodeAtlasImage` 每次換陣容都 `fetch → blob → createImageBitmap → close`（存活的圖集條目展示平均 14 個、PLAY 9 個，每張 0.6～1.3 MB；每場實際抓幾次見 lit=0 那三支的 `fetch=` 欄，§3）。

| 對照（同一張 1,272,438 B 的 webp，120 次） | browser 私有記憶體 |
| :-- | :-- |
| Playwright 無痕分頁，照產品（`out/soak/fetch-mem.mjs`） | 56.1 → 216.8 MB（每次 +1.34 MB），關分頁 54.1 |
| 同上，每 20 次強制 GC | 54.9 → 216.5，GC 後不掉 |
| 同上，只讀 ArrayBuffer（不建 Blob） | 55.4 → 55.8 平（renderer 52.8 → 255.2，不經 Playwright 時掉回 41：也是工具的） |
| 不經 Playwright，照產品（`out/soak/fetch-loop.html`） | 60.1 → 232.2，停手 40 s 仍 228 |
| 不經 Playwright，只讀 ArrayBuffer | 60.5 → 64.8 平 |
| 不經 Playwright，**遊戲本身**展示 1× 8.5 分 20 場 | 61.9 → 66.5 **平** |

不經 Playwright 時，只有連續抓、沒有別的配置的迴圈頁會留；遊戲裡（三次）不留。Playwright 下遊戲裡也留，GC 不放、關分頁才放。所以長跑工具裡 browserMB 的紅，現有證據指向工具，但三個可能因素沒分開。（Chromium 內部是誰留著沒有驗，查了上游沒找到確定的已知問題。）

## 6. HANDOFF 那句的改寫建議

把「瀏覽器探針換很多場（約 20～30 場）後頁面會當，main 也一樣，原因未查」換成：
「頁面會當是探針自己的錯（等模擬時間前進、打完停機就永遠等，soak-hang.md §2），產品三種換場各 60 場沒當。renderer 行程記憶體開頭幾分鐘長到 0.9～1.1 GB，之後每分約 +9 MB 還在慢慢長（展示 1×、前景兩段各 11 分鐘，背景會放掉約 390 MB），前景 11 分鐘內沒當；手機會不會被回收要實機看。長跑回歸用 `npm run perf:soak`（Playwright 下 browserMB 的紅是工具的，見 §5）。」

## 7. 修法與提案

- 這包沒有改產品程式：原探針的問題在不進版控的一次性腳本，產品三種換場都沒當。
- 長跑探針 `tools/ui-e2e/soak.mjs`（`npm run perf:soak`）留下當回歸工具。用法：`npm run perf:soak -- --mode=showcase --lit=1 --heavy=<HEAVY 檔>`。**它現在對產品會紅（browserMB、rendererMB）**：browserMB 是 Playwright 的（§5），rendererMB 是 §4 的工作集，在 Playwright 下 56 場還沒到平台。我沒有把這兩項拿出判紅（不為了綠改驗收）；要拿它當閘門，得先決定 rendererMB 的上限怎麼定（建議：用 1× 不經 Playwright 的平台值，桌機約 1 GB），或只在 `--bare` 下看 browserMB。
- 提案（渲染線，不在這包動手）：要壓 renderer 工作集（手機才需要），先做一次「哪些畫布不在 GPU、各佔多少」的量測（Chrome 的 `chrome://tracing` memory-infra，或在探針裡依建立者列出畫布尺寸與 `willReadFrequently`），再決定是 VFX 零件快取設上限、還是換成 GPU 圖集。以 `perf:soak` 的 rendererMB 與 `raw-long.mjs` 的曲線當驗收。
- 圖集的 blob（§5）：使用者那邊沒有長，不用改。若要讓 Playwright 下的工具不紅，可以讓 `SpriteAtlasStore.decodeAtlasImage` 每張圖集只抓一次、留著編碼的 Blob 重用（20 張約 16 MB 上限；不能退回 `<img>`，檔頭記著 10-27 量過 `<img>` 會依網址留解碼點陣）。探針有 `--reuse-atlas-blob` 可以在工具裡模擬；11-29 canvas-workset 跑過（`docs/archive/plans/canvas-workset.md`）：Playwright 下 browser 行程 8.5 分鐘 72→72 MB（原樣 72→644 MB），已改成預設開（`--no-reuse-atlas-blob` 關）。

## 8. 沒驗的、不確定的

- iPhone／Safari：記憶體上限小，renderer 約 1 GB 的工作集會不會讓分頁被回收，完全沒量。
- 有頭的瀏覽器、正式建置（Pages 的快取標頭）沒跑；全部是無頭 Edge 158 加開發伺服器。
- play-ui 每場多約 2.4 個 CDP 監聽的來源沒查（量級小，60 場 +143 個，不會讓頁面當）。
- 一次性的對照腳本（`latency3-watch.mjs`、`raw-browser.mjs`、`fetch-mem.mjs`、`fetch-loop.html`、`paused-render.mjs`）只在工作樹的 `tools/ui-e2e/out/soak/`，不進版控；進版控的是 `soak.mjs` 與 `soak-raw.mjs`。
- `--reuse-atlas-blob` 11-29 已跑過並改成預設開（見 §7 與 `docs/archive/plans/canvas-workset.md`）。
- renderer 工作集具體在哪一塊沒定位（§4 只排除了 GL 貼圖、ImageBitmap、JS 物件）。
- 背景讓出時「模擬停了」的判斷：兩次讀 battleTime 都是 0（剛好在換場），偏弱；佐證是 visibilityState=hidden、場數 25→25 沒動、GPU 記憶體 7 分鐘不變。
- Chromium 為什麼在 Playwright 下留著每個 fetch 的 blob：查了上游沒找到確定的已知問題，沒驗。
- 量測期間 HEAVY 的違規與重疊（都記在 LOG-B）：23:17～23:22（凍結分段無效，頁面照跑但 HEAVY 已放）、23:29～23:42（被 TaskStop 留下的 node 可能和 bare、showcase 那兩支並行）、00:28～00:29（網址的 & 被 shell 拆開，兩個 Edge 並行且提早放鎖）、00:30～00:37（自己殘留的鎖占著）。showcase_lit1（第二次）那支的幀時間可能受影響，記憶體數字是各瀏覽器自己的。

