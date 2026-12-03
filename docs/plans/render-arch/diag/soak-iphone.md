# 當掉分辨：soak（2026-12-02 上午，iPhone 14 Pro，iOS 18.7，使用者跑）

> Cloud Run revision `tactical-os-00012-fxd`＝`feat/r3d-seams` `c918b5c8`（不含 M1）。`?r3d=1&bench=soak`：手機預設、同一分頁不重載，量 10 分鐘。

## 原始回報
```
TACTICAL.OS bench soak
UA: ... iPhone OS 18_7 ... | DPR 3 | Canvas 393x695 | Build c918b5c8 | MSAA 0 | tier 0
CRASHED (page died mid-group and the tab reloaded while it stayed in front; group skipped, no numbers): soak (died before the first progress save)
RE-RUN (tab went to the background, then reloaded; counted as evicted, not crashed): soak
```

## 讀法（主席）
- 第一次：分頁轉到背景後被重載（RE-RUN）。**使用者確認當時有離開 Safari**：算被系統回收，不算新渲染器當掉。
- 第二次（重跑）：在前景死掉，而且**死在第一次存進度之前**。量測頁進入量測迴圈的第一幀就會存進度（`BENCH_PARAM.PROGRESS_SAVE_MS` 的計時從頁面載入算起，第一幀就超過），所以分頁死在**載入階段**：抓回放檔、載模型、圖集與貼圖的載入期上傳、著色器編譯，還沒開始跑戰鬥。
- 所以不是「玩久了才當」。和桌機量測一致的方向：記帳峰值出現在開頭（`memory-desktop.md`：開打 30 秒內到 410 MB 後持平）。M1（2D 畫布少約 100 MB）這次沒有上線，要用含 M1 的建置重跑才知道有沒有幫助。
- `?bench=reload` 還沒跑。

## 下一趟
含 M1 的建置已部署：revision `tactical-os-00013-79n`＝`b1d1ef92`（12-02 上午，使用者同意）。重跑 `?r3d=1&bench=soak` 看載入階段還會不會當。

## `e6adedb7`（revision 00017，12-03）

`CRASHED: soak (died in measuring, about 429s into the group)`。前景、同一分頁沒重載。每 5 秒存一次進度，所以大約死在第 429～434 秒。同版 `?bench=reload` 18 輪當 1 次，大約死在該輪第 4～9 秒。長跑這種死法是新的；原因沒有證實。

### 桌機查證（12-03，`e6adedb7`，模擬 iPhone）

- 長跑 30～572 秒（取樣 19 次）：貼圖 81.2～81.6 MB、畫布 78.8～89.5 MB、頂點緩衝 23.4 MB、GC 後 JS heap 51.0～55.1 MB，頂點緩衝／VAO／程式數量不變。這些項目沒看到持續累積；瀏覽器與驅動內部的記憶體沒量，不能推論 iPhone 也沒有。滿 10 分鐘由 heavy 鎖結束，沒有跑到報告頁。
- 另跑 90 秒量吞吐（60～90 秒，1,699 幀）：`bufferSubData` 共 3.92 GB，約 130 MB/s、每幀 2.3 MB；影像上傳 8 次、0.57 MB；新開畫布 718 個（約 24 個/秒）。前一次量測頁面中斷（當時外層時限 115 秒、排隊 94 秒），原因未證實；重跑 0 錯誤。
- 音效：程式只在 context 為 running 且解鎖後建節點，播完 disconnect，有 voice 上限。依程式判斷不像原因，沒在 iPhone 驗。（已更正，見下。）
- 最值得先查的是每幀頂點上傳量與重複開畫布；和 iPhone 閃退的因果都沒證實。
- 探針 `tools/ui-e2e/out/soakmem.mjs`、`churn.mjs`（程式 clone，不進版控）；指令 `npm run perf:heavy -- --what=churn -- node tools/ui-e2e/out/churn.mjs`。

### 獨立檢查與更正（12-03）

全文：[Codex 報告](crash-review-codex.md)。Codex 沒拿到主席結論；session 紀錄裡 `diag/`、`HANDOFF.md` 只出現在檢查單本身。

- 主席抽查對得上：`BridgeGeometry.ts:334-339` 每幀 8 份屬性整陣列重送（每格 400 B，含空的容量）；three 沒有 ranges 時整份送；`TerrainMesh.ts:286-290` 每幀 5 份；音效被搶佔時只斷 source、沒斷 gain／panner（`AudioEngine.ts:946-952`）。
- 每幀 2.3 MB 的算法成立；來源容量 5,632 格是 Codex 反推，沒量。上面「頂點資料」應讀作「送進顯示卡緩衝區的資料」，主要推定是畫家橋。
- 更正：桌機沒點畫面，音效仍持續建節點，所以「音效不像原因」撤回；iPhone 的解鎖狀態沒量。
- 更正：「這場只載需要的模型」在 bench-40-ult 只少一個檔，約省 1.3 MB，不當這次的主要修法。
- Codex 無法跑 git（回報 Not a git repository），兩版差異它沒看。
- 閃退原因仍未證實，建議先補手機診斷。

### iPhone 系統紀錄（12-03，使用者提供，主席解讀）

三份檔：JetsamEvent 08:51:13、JetsamEvent 09:11:26（`timeDelta` 11，照同一讀法前面 11 秒還有一份沒拿到）、WebContent cpu_resource 12-02 21:43。程序年齡用 24 MHz 換算（推定），只算手機醒著的時間，所以啟動時間是「最晚」，先後與間隔可信、幾點幾分不可信。原始檔含裝置識別碼，不進 repo。

- **沒有一份涵蓋兩次閃退**。08:51 那份 `timeDelta` 49333；若它是距上一份的秒數（我的讀法，沒有文件佐證），約 13.7 小時內沒有別的 Jetsam 檔。閃退也可能是 WebKit 自己收掉網頁，不一定留檔。不能證實也不能排除記憶體不足。
- 08:51 那份是測試後、遊戲分頁在背景時的整機記憶體吃緊：Safari 的 WebKit 程序都是 `suspended`，被 `sustained-memory-pressure` 收掉。不算新渲染器閃退。
- **測試時另一個遊戲佔了大半記憶體**：另一個遊戲最晚 07:49 啟動，08:51 時 2,404 MB（峰值 2,516）、狀態 active；機器總共 5.53 GB。它在測試當下佔多少沒有直接紀錄，但程序之後沒重啟。不能當成閃退原因：它佔很多像是手機被擠爆，閃退當下沒有 Jetsam 檔又不像，未定。
- 最大的網頁程序 589 MB（峰值 788），最晚 08:43:03 啟動，多半在貼出 soak 結果（08:38）之後；只用了 7.8 秒 CPU；是不是我們的頁面不知道。
- WebKit GPU 程序最晚 08:38:57 啟動，SafariWebExtension 差 1 秒啟動，Safari 主程式最晚 08:21:48 啟動：GPU 程序可能在長跑閃退那一刻換過，未證實。
- cpu_resource 是前一晚（12-02 21:40～21:43）：網頁 170 秒用了 90 秒 CPU（53%，上限 50%），`Action taken: none`；檔頭 ThermalPressure 20。緊接 00016 部署紀錄（21:35），多半是那趟 18 輪（推論），系統沒有因此收掉它。
- 解析腳本：程式 clone `tools/ui-e2e/out/review/jet.py`、`j2.py`。

### 記憶體大宗：音樂解碼後全部常駐（12-03，桌機，`e6adedb7`）

`census2.mjs`，模擬 iPhone、`?r3d=1&bench=soak`，各 40 秒，看網頁程序的 private bytes：

| | 網頁程序 | GC 後 | 解碼後音訊 |
| :-- | --: | --: | --: |
| 有音訊 | 2,086 MB | 1,955 MB | 74 檔、1,537 MB |
| `&mute`（完全不載音訊） | 505 MB | 381 MB | 0 |

- 差 1,574～1,581 MB，和解碼量 1,537 MB 對得上：**桌機上證實**。空白頁約 40 MB。
- 來源：`AudioEngine.preloadMusicTracks()` 開場後把全部音樂與音效解碼進 `bufferCache`，不釋放。九首長曲佔 1,424 MB。新舊渲染器都有這件事（舊版網頁程序約 1,660 MB，沒有另做靜音對照）。
- **手機是推算**：解碼取樣率跟裝置走，這台桌機換算是 192 kHz（329 MB／224 秒），iPhone 若是 48 kHz 約四分之一，全部約 384 MB、長曲約 356 MB。iPhone 有沒有成功解碼這些 ogg、實際取樣率都沒量。
- 和閃退的因果沒證實。
- 同一趟的普查：畫家橋容量固定 5,632 格，每幀最多用到 5,418 格、平均用 3,294 格（83,485,764 索引 ÷ 6 ÷ 4,224 幀，分母是 rAF 次數）。所以「只送有用範圍」省的是流量，不是記憶體，上限約四成。
- 新開畫布：1,806 次來自飄字（`GlowTextCache.getText`），280 次來自特效零件；存活約 23 MB 與 16 MB。

48 kHz 實測（`census3.mjs`，桌機把 AudioContext 設成 48000，40 秒）：解碼後 384.3 MB（74 檔），網頁程序 936 MB、GC 後 823 MB。和靜音的 505 MB 差 431 MB；桌機 48 kHz 已實測，iPhone 的取樣率與解碼成功與否仍未量。最長那首（224 秒）解碼 1.0 秒、82 MB，其餘長曲 0.13～0.34 秒。解碼後的音樂開場後不再增加，解釋不了跑久才閃退。GPU 程序：新版約 600 MB、舊版約 260 MB、空白頁約 130 MB，還沒拆。顧問看過：同意先做「用到才解碼、換曲就丟」與飄字畫布重複使用，待使用者同意。

### 音樂修正（12-03，程式支線最新提交，未部署）

- 只留氛圍曲、最近一首戰鬥曲、正在播、等著播；音效照舊。48 kHz 桌機實測：解碼常駐 384 → 148.1 MB，60～90 秒持平；氛圍曲與戰鬥曲各解碼一次（中間版本曾反覆解碼，已改掉）。
- lint、2,067 項測試、build、runtime-smoke、`e2e:play:r3d`、`perf:guard` 過。之後只刪了一個沒人用的常數，lint、測試、build 重跑過。換歌延遲沒有在手機驗。
- 飄字（技能名稱）快取：換淘汰順序加重用畫布，重烘 1,406 → 1,386；級距 0.25 → 918、0.5 → 601（種類 254，上限 192），沒達標，撤回，補丁在程式 clone 的 `tools/ui-e2e/out/glow-attempt.patch`。
- 「跑久才死」的原因仍未證實；下一項查 GPU 程序多出的約 340 MB。

### 記憶體分類（12-03，桌機 memory-infra，40 秒，`ab420a3f`）

| MB | 新版靜音 | 新版有聲 | 舊版靜音 |
| :-- | --: | --: | --: |
| 網頁程序 private footprint | 312 | 464 | 67 |
| GPU 程序 private footprint | 617 | 598 | 292 |
| 網頁：malloc | 146 | 149 | 42 |
| 網頁：canvas | 110 | 91 | 65 |
| 網頁：partition_alloc（含 ArrayBuffer） | 53 | 205 | 9 |
| 網頁：v8＋blink_gc | 92 | 90 | 約 10 |
| GPU：malloc／dawn／skia | 119／86／78 | 121／84／76 | 43／16／12 |

- 分類會重疊，不能直接加總；GPU 程序其餘多半是桌機驅動，換不到 iPhone。舊版這趟的戰場內容可能比新版少，差距只當參考。
- 手機 589／788 MB 那個網頁程序沒有校準（沒跑報告頁探針），寫成「手機沒有可用數字」。
- 下一步：畫家橋每幀上傳 2.3 MB（8 份屬性整陣列），交 Codex。

### 網頁程序一直變大：找到一個桌機原因（12-03 傍晚）

**更正**：前面「長跑沒看到累積」只看了貼圖、畫布、頂點緩衝、JS heap，沒看整個網頁程序。整個程序其實一直長。

| 桌機 Edge，模擬 iPhone，`?r3d=1&bench=soak` | 網頁程序（MB） |
| :-- | :-- |
| 修前，有聲 530 秒（`census6.mjs`） | 734 → 1,660；約 57、113、226、435 秒各跳 64、128、256、512 |
| 修前，靜音 260 秒（`leak.mjs`） | 408 → 957 |
| 關畫家橋 | 414 → 409 |
| 修後，靜音 260 秒 | 392 → 443 |
| 修後，靜音 530 秒 | 第 31 秒 604 → 591，持平（補描邊重設之前的版本；最終版只量 260 秒） |

- 原因：`MaskRecorder` 的 1×1 記錄畫布從不顯示，painter 每秒約 7.3 萬次原生 save／restore（成對，最深 4 層），Chromium 一直累積不送出。獨立頁：1,200 萬次 20 → 389 MB，每輪清空 23 → 136 MB。
- 修法：原生 save 滿 4,096 次就在下一次 `begin()` 清空畫布；`begin()` 的描邊狀態從預設開始。更徹底的做法（不呼叫原生 save／restore）沒做。
- 舊管線的數字前後條件不同（604 → 888 對 87 → 112），不能比。
- Codex（gpt-6.1-sol）與 agy（Hydrogen）只讀審查：桌機原因可信；iPhone 有沒有同樣累積未證實；和重載第 3 輪約 4 秒的閃退應該無關。同類候選：`SpriteCapture.ts:56`，查引用只有舊管線用，沒動；`BarPainter`、`SoftTile` 未查證；`AudioEngine` 搶佔時確實沒斷 gain／panner，影響未量。清空每秒約 18 次，iPhone 成本沒量。agy 用 422k token、Gemini 週池 20.7% → 19.7%。
- 435 秒那一跳和手機 429 秒閃退時間接近，關聯未證實。

### 每幀傳輸量（桌機，`dc06c370`）

每幀 2.128 → 0.789 MB（−63%）。最重回放 45 秒：橋 2,005,740 → 772,216 B，橋同步 0.81 → 0.75 ms。同一定格幀 0 像素差。記憶體幾乎沒變（網頁 520 → 518、GPU 604 → 593 MB），不是記憶體修正。退路：程式 clone 的 `tools/ui-e2e/out/upload-stage1.patch`。

### 檢查結果（記錄畫布修正的提交）

- 過：lint、build、2,068 項測試、兩種 runtime-smoke、`e2e:play:r3d`、boot、load、hazard、hazard-order、`perf:guard`、`perf:fidelity`。
- 紅：`e2e:ui` 的 touchmove（既有）；`bench-gate` 的 draw calls 157／167／165（改前 `ab420a3f` 是 172／166／150，也紅）。

### 00018（`06f7849a`）iPhone `?r3d=1&bench=soak-ab`（12-03 晚，使用者跑）：三組各 600 秒都跑完，沒閃退

| 組 | 平均 FPS | 1% low | 最長一幀 ms | 繪製回呼 ms | context 遺失 |
| :-- | --: | --: | --: | --: | --: |
| soak-default | 45.5 | 23.1 | 133 | 5.52 | 0 |
| soak-mute | 45.2 | 25.9 | 106 | 5.88 | 0 |
| soak-bridge-off | 59.7 | 35.0 | 114 | 2.80 | 0 |

- 報告沒有 CRASHED、RE-RUN；沒有更早的 429 秒閃退。一趟不能證明修好，也分不出是音樂、少送資料還是記錄畫布的功勞。
- 音訊狀態是 interrupted／suspended，這趟沒驗到正在播放的聲音；解碼資料有載入（141.21 MB）。
- 橋貼圖 41.9～42.1 MB，穩態上傳 0。default 的 FPS 曲線 20 段由 47.6 到 45.5，mute 持平 45.5。
- 最重回放：關畫家橋快約 14 FPS。沒有記憶體數字。
- 這趟之後還沒驗：重載 18 輪、冷啟動、自己玩（有聲見第二趟）。

第二趟（同一版，12-03 晚，使用者跑）：三組又都跑完，沒有 CRASHED／RE-RUN，context 遺失 0。

| 組 | 平均 FPS | 1% low | 最長一幀 ms | 音訊狀態（結束時） |
| :-- | --: | --: | --: | :-- |
| soak-default | 45.7 | 25.9 | 146 | running |
| soak-mute | 44.9 | 24.1 | 109 | 靜音 |
| soak-bridge-off | 59.7 | 34.9 | 120 | suspended |

- 有聲 10 分鐘這次結束時音訊是 running（中途是否一直在播沒有紀錄）。兩趟合計畫家橋開著的 40 分鐘沒閃退。
- default 曲線：前 13 段 47.6，第 15～19 段 43.5，最後 45.5；兩趟都在後段略降，原因未查。
