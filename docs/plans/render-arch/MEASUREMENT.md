# 新渲染器的量測流程（2026-11-30）

> 開案書 `docs/plans/render-arch.md` §5.1 的配套。使用者 2026-11-30：接受「全部做完再量」的風險；一定要量的那幾步要先設計好流程；不能每次都要他拿手機跑。
> 這份文件定三件事：哪幾步一定要上實機、其餘每一步用什麼替身、替身的數字怎麼對回 iPhone。

## 1. 四層量測

| 層 | 是什麼 | 什麼時候 | 誰跑 | 回答什麼 |
| :-- | :-- | :-- | :-- | :-- |
| L0 架構檢查 | 計數與行為：穩態每幀畫布上傳、記錄畫布記不下來的繪製、draw call 與四邊形數、context 遺失復原 | 每一步、每次 commit 前 | 自動（本機無頭瀏覽器） | 有沒有踩到事後補不回來的錯 |
| L1 替身量測 | 這台機器的內顯（弱顯示卡）跑手機畫布尺寸；Playwright 的 WebKit 跑同一頁；**自己做的 iPhone 基本驗證 `npm run ios:sim`（§8）把這幾項加上上傳偵測與記憶體記帳一次跑完並判紅綠** | 每一步做完 | 自動（本機） | 片元成本大概在哪；WebKit 引擎會不會畫錯或報錯；有沒有踩到 iPhone 已知會出事的型態 |
| L2 iOS 模擬器 | GitHub Actions 的 macOS 機器開 iOS 模擬器裡的 Safari | 接上之後每次 push（還沒建，見 §5） | 自動（雲端） | 真的 iOS 版 WebKit 能不能跑、畫面對不對 |
| L3 實機 | 使用者的 iPhone 14 Pro，開一個網址、等它自己跑完、按一次複製 | **只在兩個量測點**（§2） | 使用者 | 真實的幀率、發熱、記憶體、會不會被回收 |

L0～L2 不需要手機。L3 只有兩次是一定要的；另外只有在 L1 掉到警戒線以下時才多請一次（§3.3）。

## 2. 一定要上實機的兩個量測點

| 量測點 | 在開案書 §5.1 的哪一步之後 | 為什麼非量不可 | 過了才能做什麼 |
| :-- | :-- | :-- | :-- |
| **A：畫家橋接上特效** | 第 4 步做完（特效、投射物、貼地鋪設、格線標示都由 GL 畫） | 這是新路線獨有、試作頁沒量過的成本：大量半透明四邊形疊在一起。Apple 的顯示卡是分塊延後渲染，疊色的成本和桌機內顯不成比例，替身在這裡最不可信。也是重新校準 L1 的時機 | 繼續第 5 步之後；不過關就先處理（降特效解析度、合批、限制同屏數量）再往下 |
| **B：功能齊了** | 第 7 步做完 | 開案書 §5 的過關表（20 分鐘長跑、發熱後、換場 20 次、記憶體）只有實機量得到 | 改預設、刪舊渲染器、進最佳化 |

其餘各步（地基、地形、單位、HUD、光與後製）不上實機：它們的成本型態在 M0 試作頁已經量過（iPhone 全開 58.8 FPS），用 L1 守住不退步即可。

### 2.1 實機那一次怎麼跑（使用者只做三件事）

1. 關低耗電模式，Safari 開量測網址（`…/?r3d=1&bench=auto`；量測點 A、B 各一個固定網址）。
2. 放著等它自己跑完（畫面上有進度與預估剩餘時間）。中途切走沒關係，切走的時間不算進統計，但那一段要重跑，頁面會自己處理。
3. 跑完按「複製回報」，貼回對話。

**現況（2026-11-30，第 4 步寫好了量測點 A 的部分）**：網址 `…/?r3d=1&bench=auto`（不帶 `r3d` 就量舊管線，回報裡渲染器寫 `canvas2d`）。程式在 `engine/bench/`（帶 `bench` 才延後載入），劇本與參數在 `data/bench/benchPlans.ts`，三份固定回放 `public/replays/bench-20.json`、`bench-40.json`、`bench-40-ult.json` 由 `npm run bench:record` 產生（模擬規則改了要重錄，`tests/BenchReplays.test.ts` 會紅）。跑完的回報頁有「COPY REPORT」與「RUN AGAIN」（進度存在這個分頁的 sessionStorage，要重跑按它）。出錯時訊息寫在畫面上。驗收 `npm run bench:check`（短秒數把整個劇本實跑一次；`node tools/ui-e2e/bench-check.mjs --dist` 在正式建置上跑）。**還沒有的**：量測點 B 的 20 分鐘長跑與換場那一組、「切到背景再回來 3 次」的提示。**要知道的**：一份回放只有 21～40 秒，播完從頭再播，重播那一幀的停頓會算進「最長一幀」；量測時鏡頭停在回放還原後的位置。

頁面自己做的事（`bench=auto`，要在第 4 步之前寫好）：

- 固定種子的回放當劇本（同一局、同一串技能），不是隨機展示，兩次量測才比得起來。
- 依序跑幾組設定，每組先暖機再量，結果存在 `sessionStorage`（換設定要重新載入）：
  - 量測點 A：`20 隻`、`40 隻`、`40 隻連放奧義`，各 2 分鐘。
  - 量測點 B：上面三組，加 `40 隻 20 分鐘長跑`（中間自動換場 20 次）。切到背景再回來 3 次要使用者手動做，頁面提示什麼時候做。
- 每組記：中位 FPS、p95 幀間隔、1% low、單幀最長、每 30 秒一筆的曲線、draw call、四邊形數、穩態上傳次數、context 遺失與還原、iOS 版本。
- 最後一頁把全部組合成一份文字，一顆複製鈕。

回報貼回來後，主席把數字記進 `docs/plans/render-arch/` 並對照過關表；放寬任何門檻都要問使用者。

## 3. L1 替身量測

### 3.1 內顯當弱顯示卡

這台機器有兩張顯示卡：RTX 4070 與處理器內建的 AMD Radeon。無頭瀏覽器加 `--force_low_power_gpu` 就用內顯，加 `--disable-frame-rate-limit --disable-gpu-vsync` 解除幀率上限。視窗設成 iPhone 的大小（393×695、裝置像素比 3 → 畫布 1179×2085）。

數字看**平均 FPS（10 秒內的幀數 ÷ 10）**，不看中位數：解除上限後繪製指令會先排隊再一次卡住，幀間隔是雙峰的，中位數會虛高（實測中位 454 FPS、平均 45 FPS）。`gl.finish()` 在這個環境不會真的等顯示卡做完，試過沒用。

### 3.2 校準（2026-11-30，試作頁 `proto3d.html`，同一組設定）

設定：`WebGLRenderer`、40 隻套皮膚、8 盞點光、DPR 3、PBR、描邊、陰影、泛光、反鋸齒、霧、HUD。

| 裝置 | 畫布 | 結果 |
| :-- | :-- | :-- |
| iPhone 14 Pro（Safari 27.2，實機） | 1179×2085 | 中位 58.8 FPS（封頂 60）、p95 18.0 ms |
| 這台的內顯（AMD Radeon，無頭 Edge） | 1179×2085 | 平均 45.3 FPS |
| 這台的 RTX 4070 | 1179×2085 | 平均 571 FPS |

同一頁預設設定（40 隻、4 盞光、無描邊）在內顯：DPR 3 平均 80.8 FPS、DPR 1.5 平均 147 FPS。

讀法：這組工作量下 iPhone 至少是內顯的 1.3 倍快（iPhone 被 60 Hz 封頂，真實倍數量不到）。所以內顯是**偏保守的替身**。

### 3.3 警戒線

- **內顯在手機畫布尺寸下的平均 FPS ≥ 45**：預期 iPhone 維持封頂，不用上實機。
- **30～45**：記下來，主席判斷是哪一塊造成的；連續兩步都在這一段就請使用者多跑一次實機。
- **< 30**：停下來查，不往下一步做。

這條線只有一個校準點，而且是不透明物為主的場景。量測點 A 的實機數字回來後要重新校準一次（那時場景裡有大量半透明特效），並把新的對照寫回 §3.2。

### 3.4 Playwright 的 WebKit

`npx playwright-core install webkit` 已經裝在這台機器（WebKit 27.2 引擎的 Windows 版）。實測試作頁跑得起來：有 WebGL2、有半浮點附件、沒有 WebGPU、畫面正確。

- 用途：WebKit 引擎特有的著色器編譯錯誤、API 行為差異、主控台錯誤，可以每一步自動抓。
- 不能用來量效能：同一頁只有 23 FPS，它不是 iOS 的行程模型與顯示卡路徑。
- 不是 Safari：不會重現只在 iOS 才有的問題（記憶體被回收、畫布上傳的讀回成本）。

## 4. L0 架構檢查（每一步都跑，紅了就不往下）

| 檢查 | 門檻 | 怎麼量 |
| :-- | :-- | :-- |
| 穩態每幀「畫布或由畫布產生的 `ImageBitmap` → 貼圖」上傳 | 0 次 | 攔 `texImage2D`／`texSubImage2D`（WebGPU 是 `copyExternalImageToTexture`），載入完成後計數。試作頁的 `proto3d/stats.ts` 已有，搬進新渲染器（`UploadCounter`）。「載入」＝第一幀畫完之前，加上之後宣告的載入窗（`beginLoad`／`endLoad`，第 3 步加的：比第一幀晚到的單位模型圖集在窗內由 `Backend.uploadTexture` 立刻上傳）；context 還原後一小段時間內的重傳另外計（`restore`） |
| 記錄畫布記不下來的繪製 | 0 筆（有就列出是哪個 painter 的哪種繪製） | 沿用 `MaskRecorder` 的計數 |
| 戰鬥中才第一次上傳的零件圖 | 0 張（過渡期允許，但要列出清單） | 同第一列，分開計「載入」與「穩態」 |
| 全幀 draw call | 20 隻 ≤ 90、40 隻 ≤ 140（開案書過關表；ADR 0052 起只當警示，判紅看每幀） | `renderer.info` |
| context 遺失後復原 | 還原後照常畫、接回戰局 | `WEBGL_lose_context` |
| 同一份回放新舊渲染器的模擬結果 | 逐 tick 相同 | 既有的回放與指紋工具 |

**怎麼跑（2026-11-30，第 1 步起）**：`node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1`。它在新渲染器下多驗五件事：`window.__R3D__` 是 active（印出顯示卡字串，退回舊管線會紅）、GL 幀數在走、穩態畫布上傳 0 次、GL 緩衝與 CSS 尺寸等於主畫布、模擬 context 遺失後復原並繼續畫；另外開一頁（裝置像素比 2、鏡頭有平移與縮放、視窗寬高取奇數）放標記球，驗兩張畫布對位（契約 K2，容許 0.5 邏輯像素）。第 3 步起再多驗單位（第 8 項）：模型都載好（沒載好 0、載入失敗 0）、場景裡有單位、每隻一個網格（沒併的零件 0）、op 數＝畫的＋沒載好的＋不畫的；對位那一頁比每隻活著的單位腳底（探針 `unitPoints`）和 Canvas 2D 公式 `(footX, drawY − physics.z)`，容許 0.5 邏輯像素；context 還原後圖集的重傳要算在還原（`restore` > 0）、穩態仍是 0。記不下來的繪製、首次上傳的零件圖、回放等價三列要等畫家橋接上才有東西可驗。動到這支工具後做一次反向驗證（故意弄錯、確認會紅）。

## 5. L2 iOS 模擬器（還沒建，值得試一次）

GitHub Actions 的 macOS 機器可以開 iOS 模擬器並用 `xcrun simctl openurl booted <網址>` 讓模擬器裡的 Safari 開頁；頁面把回報送到同一台機器上的小伺服器，再用 `xcrun simctl io booted screenshot` 截圖。這是真的 iOS 版 WebKit，不需要手機。

- 能回答：iOS 的 Safari 能不能跑、有沒有錯誤、畫面對不對。
- 不能回答：效能（顯示卡是主機虛擬化的）、記憶體被回收（模擬器不會像實機那樣殺行程，WebKit bug 253172 的回報裡模擬器的 GPU 行程長到好幾 GB 都沒事）。
- 沒驗證的：現在的 macOS 26 執行環境裡模擬器的 WebGL 能不能用（2024 年 macOS 13 的環境不行、macOS 14 可以，WebKit bug 278277）；公開 repo 的 macOS 分鐘數夠不夠。
- 要做的話是一個工作流程檔加一支接收回報的小腳本；第一次要 push 才能試，push 要問使用者。

## 6. 查過、目前不用的

| 做法 | 為什麼不用 |
| :-- | :-- |
| 雲端真機（BrowserStack Live 每月約 29～39 美元、TestMu AI 有個人免費額度、TestingBot） | 是真的 iPhone 上的 Safari，可以從 Windows 遠端操作。要花錢或要使用者開帳號；量測點 A、B 用使用者自己的手機已經夠。使用者想要完全不碰手機時再開 |
| Appetize.io 等線上模擬器 | 只是模擬器（和 §5 同樣的極限），免費額度每月 30 分鐘 |
| 從 Windows 自動操作使用者的實機（Appium、safaridriver） | 都要一台 Mac 當中介，這裡沒有 |
| Chrome 的手機模擬（改視窗大小與 UA） | 引擎還是 Chromium，只模擬尺寸；現有的 `perf:mobile` 就是這種，上次 iPhone 崩潰它完全沒抓到 |

## 7. 出處

- BrowserStack：從 Windows 在真機 Safari 上測試與除錯（https://www.browserstack.com/guide/debug-iphone-safari-on-windows ）；Playwright 的 WebKit 不是 Safari 本體（https://www.browserstack.com/guide/playwright-safari ）
- 模擬器不會重現記憶體回收：WebKit bug 253172（https://bugs.webkit.org/show_bug.cgi?id=253172 ）
- GitHub Actions 上模擬器與 WebGL：WebKit bug 278277（https://bugs.webkit.org/show_bug.cgi?id=278277 ）；macOS 26 執行環境（https://github.blog/changelog/2026-02-26-macos-26-is-now-generally-available-for-github-hosted-runners/ ，2026-02-26）
- 線上模擬器與真機雲的比較（第三方整理，價格以官網為準）：https://codersera.com/blog/ios-browser-emulator-a-comprehensive-guide
- 自動操作實機要 Mac：Appium 文件（https://appium.github.io/appium.io/docs/en/writing-running-appium/web/mobile-web ）
- 本機實測：`tools/ui-e2e/out/render-arch/probe-engines.mjs`（臨時探針，不進版控；接上新渲染器時收進 `tools/ui-e2e/`）

## 8. 自己做的 iPhone 基本驗證（`npm run ios:sim`，2026-11-30）

使用者 2026-11-30：「真的找不到!? 都 AI 時代了你自己編一個基本驗證呢?」找不到的是「能取代實機的現成工具」；但 iPhone 上會出事的型態是已知的，可以自己模擬。

**做了什麼**（`tools/ui-e2e/ios-sim.mjs`＋`tools/ui-e2e/lib/ios-constraints-shim.js`）

同一個網址跑兩趟：

1. 限制趟：Chromium 用內顯、CPU 降速 2 倍、iPhone 14 Pro 的視窗大小，頁面程式執行前注入一段腳本：
   - 攔下每一次貼圖上傳：來源是 2D 畫布（或由畫布產生的 `ImageBitmap`）就記一筆與位元組數；`ALPHA`／`LUMINANCE` 格式、開著 `UNPACK_FLIP_Y` 的另外記（WebKit 會走 CPU 轉換）。
   - 記帳：貼圖、renderbuffer、畫布各佔多少位元組，記目前值與最高值。
   - 能力裁剪：有裝置設定檔時，`getExtension`／`getParameter` 只回報那台裝置有的。
   - 數幀，算平均 FPS。
2. 引擎趟：Playwright 的 WebKit 加同一段注入：有沒有錯誤、有沒有在畫。

判定門檻寫在工具裡的 `LIMITS`（每一項註明出處）：穩態畫布上傳每幀 ≥ 0.05 次判紅；貼圖記帳超過 192 MB、畫布記帳超過 384 MB 判紅；內顯平均 FPS 低於 30 判紅、低於 45 警告；任何頁面錯誤判紅。

**怎麼跑**（先 `npm run build`）

```
npm run perf:heavy -- --what=ios-sim -- node tools/ui-e2e/ios-sim.mjs --name <名> --url "<頁面與查詢>"
```

`--expect fail` 是自我檢查用（預期判紅，判紅才回傳成功）。結果與截圖在 `tools/ui-e2e/out/ios-sim/`。

**對答案**（兩個已知答案的頁面）

| 頁面 | 實機上 | 模擬判定 | 關鍵數字 |
| :-- | :-- | :-- | :-- |
| 試作頁 `proto3d.html?r=webgl&units=40` | 跑得順（全開 58.8 FPS） | 全綠 | 穩態畫布上傳 0 次；貼圖記帳 76 MB、畫布 6.5 MB；WebKit 0 錯誤 |
| 舊版遊戲 `index.html`（展示模式、打光開） | 0.6 FPS、分頁被殺 | **判紅** | 穩態每幀 2.02 次畫布上傳，12 秒共 2,636 MB；開著 flipY 的 3,031 次、慢格式 331 次；存活畫布 1,185 張 240 MB |

兩個都判對。舊版遊戲的內顯平均 FPS 是 100（那一項綠）：桌機的 Chromium 沒有 WebKit 的讀回成本，所以**幀率抓不到這種問題，上傳偵測才抓得到**。這也是上次 `perf:mobile` 完全沒示警的原因。

**它是什麼、不是什麼**

- 是：把「已知會讓 iPhone 出事的型態」變成自動的紅綠燈。紅幾乎一定有事。
- 不是：iPhone。綠不保證實機沒事；它不知道還沒被發現的 WebKit 問題、真實的顯示卡時間、發熱、系統實際什麼時候殺分頁。所以兩個實機量測點（§2）還是要量，量回來的數字用來校正這裡的門檻。
- 位元組是估計值（不含驅動的額外配置）；畫布上限 384 MB 是取歷來 iOS 版本的說法，沒有在使用者的手機上驗過。

**裝置設定檔**（2026-11-30 擷取）

`tools/ui-e2e/ios-profile.json` 是使用者的 iPhone 14 Pro（Safari 27.2）用試作頁的「複製裝置能力」鈕擷取的：30 個 WebGL2 擴充、數值上限、著色器精度。有了它，模擬時 `getExtension`／`getParameter` 只回報這支手機有的。換手機或 iOS 大改版時重擷取一次、整檔換掉（試作頁 2026-12-23 已刪；擷取程式 `proto3d/deviceCaps.ts` 在本機標籤 `archive/last-25d`）。

裁剪後重跑的結果不變（試作頁綠、舊版紅），另外看到 three.js 會去要兩個這支手機沒有的擴充（要不到也能跑，實機已證實）：

| 這支 iPhone 沒有的 | 對新渲染器的意思 |
| :-- | :-- |
| `OES_texture_float_linear` | 32 位元浮點貼圖不能線性取樣。HDR 緩衝與任何要取樣的浮點貼圖用半浮點（`RGBA16F`） |
| `EXT_float_blend` | 32 位元浮點的 render target 不能混合。加法特效要畫進半浮點緩衝 |
| `WEBGL_multisampled_render_to_texture` | 多重取樣要走 renderbuffer 再 resolve（three 會自己退回） |
| S3TC、BPTC 壓縮貼圖 | 壓縮貼圖只有 ASTC、ETC、PVRTC；之後要壓零件圖集就用 ASTC（KTX2 轉碼） |

這支手機有的、用得到的：`EXT_color_buffer_half_float`、`EXT_color_buffer_float`、`KHR_parallel_shader_compile`（編譯不卡主執行緒）、`WEBGL_multi_draw`、`EXT_clip_control`；多重取樣上限 4 倍；貼圖邊長上限 16384；有 WebGPU。

**之後要做的**：新渲染器接上後，把 `ios:sim` 接成每一步都跑的檢查（量測用固定種子的回放）；量測點 A 的實機數字回來後校正門檻。


## 9. 固定回放閘門（`npm run r3d:bench-gate`，2026-11-30）

`ios:sim` 用約 10 人的隨機展示局，量不到最壞的情況；固定回放重量後最重的一份（40 隻加奧義）貼圖與 renderbuffer 記帳 240～256 MB、一幀約 2,500 次繪製呼叫，過關表兩項都沒過。這支工具把固定回放放進每一步的閘門，結果會紅。

**怎麼跑**（先 `npm run build`；工具自己不 build，找不到 `dist/` 或它比原始碼舊就報錯退出）

```
npm run r3d:bench-gate            # bench-20、bench-40、bench-40-ult 各一頁
npm run r3d:bench-gate:worst      # 只跑最重的一份（bench-40-ult）
npm run perf:heavy -- --what=r3d-bench-gate -- node tools/ui-e2e/r3d-bench-gate.mjs
```

選項：`--gpu=high`（預設內顯替身）、`--only=u20|u40|u40ult`、`--warm=8`、`--sec=45`、`--expect fail`（自我檢查：預期判紅，判紅才回傳 0）、`--limit-gpu-mb`、`--limit-calls`、`--limit-fps`、`--limit-ratio`（只用來驗證「不是永遠紅」，覆寫門檻，輸出會標示）。開瀏覽器量東西，和 `ios:sim` 一致：包在 `perf:heavy` 裡跑。

**怎麼量**：網址 `?r3d=1&bench=auto&quality=0&mute`，手機條件同 `ios:sim`（393×695、DPR 3、觸控、CPU 降速 2 倍、`ios-constraints-shim` 的能力裁剪與記帳），每份回放一頁。同一趟裡每份回放**先量舊管線**（`lit=0`、同樣的 `bench=auto`、同顯示卡）再量新渲染器。每筆結果寫進 `UNMASKED_RENDERER_WEBGL`，讀不到就判失敗。結果 JSON 在 `tools/ui-e2e/out/bench-gate/`。

| 判定 | 門檻 | 出處 |
| :-- | :-- | :-- |
| 貼圖加 renderbuffer 記帳峰值 | ≤ 192 MB | 過關表「記憶體」列（換場峰值） |
| 繪製呼叫中位數 | 20 隻 ≤ 90、40 隻 ≤ 140 | 過關表第一、二列 |
| 穩態畫布上傳（引擎探針） | 0 | ADR 0037、過關表「上傳」列 |
| 頁面錯誤、context 遺失 | 0 | 過關表「穩定度」列 |
| 回放有跑完 | 有統計、不逾時 | — |
| FPS 絕對值（新渲染器） | < 30 判紅、< 45 只警告 | 本檔 §3.3 |
| FPS 比值 新÷舊（lit=0） | ≥ 1.0，只在內顯判；`--gpu=high` 只印 | 指揮裁定 11-30；參考指揮的 CPU 拆解量測報告（measure-cpu-breakdown） |

比值是同一趟量的，替身的絕對值每天漂（同一個 dist 兩天差過三成）時仍可用。

## 10. 手機條件同鏡位對照板（`npm run r3d:phone-board`，2026-12-02）

盲評必須看使用者在手機上實際看到的畫面（393×695、DPR 3、觸控、世界解析度上限 0.9、MSAA 關、含 HUD），不是桌機解析度的圖。`tools/ui-e2e/r3d-phone-board.mjs` 走正式建置（`dist/`，先 `npm run build`），在共用手機條件（`tools/ui-e2e/lib/phone-device.mjs`，含 `ios-constraints-shim` 與 `ios-profile.json`）與 `?quality=0` 下播放固定回放 `bench-40-ult.json`，於三個具名時刻（`opening` 開打不久、`melee` 近戰混戰、`ult_peak` 奧義高峰）凍結（戰鬥時間停、導播關），各拍一張新渲染器（`?r3d=1`，手機預設、不覆寫旋鈕）與舊管線開燈（不帶 `r3d`、`lit=1`）的同 tick、同鏡位合成截圖，並呼叫 `tools/ui-e2e/phone-board.py` 排成三欄等高對照板（舊管線開燈｜新渲染器｜裁成同比例的 Cinderwatch 參考；手機兩欄維持原尺寸，不放大不縮小）。

**怎麼跑**（先 `npm run build`）：

```
npm run r3d:phone-board
python tools/ui-e2e/phone-board.py   # 只重排既有截圖
```

**輸出**：`docs/plans/render-arch/look/phone/` 底下每時刻的 `<時刻>_r3d.png`、`<時刻>_old_lit.png`、`board_<時刻>.jpg` 與 `result.json`。

**前提檢查**（寫進 `result.json`，任一不成立退出碼 1）：新渲染器 active、舊管線打光 active、`msaa === 0`、`worldScale < 1`、初始與各時刻單位數一致且模型無 pending/failed、兩邊 tick 與鏡位相同、頁面零錯誤、新渲染器同一幀連拍兩張逐像素相同（確認畫面凍住）。

## 11. 3D 畫面基準（`npm run r3d:fidelity`，2026-12-23）

證明「這次重構沒有改到 3D 畫面」。五個地形的開戰前佈陣，加一張凍在第 210 tick 的 20 人混戰（即時奧義、狀態、四種危害區、血條、被擋住的剪影、主角輪廓），再加一張玩家正在下指令的戰場（orders：瞄準圈、射程格、範圍預覽、移動路徑、目標線）。每個場景分開比兩張 800×450 的圖：`gl`＝3D 畫布，`page`＝瀏覽器合成後的 3D 畫布加 2D 疊層（React 介面藏起來）。

```
npm run r3d:fidelity          # 比對，量到 32～72 秒（最慢那次處理器被別的工作吃滿）
npm run r3d:fidelity:record   # 錄製；每個場景拍兩次，對不上、缺東西（例如沒有剪影、狀態或主角輪廓）或頁面記了錯誤（圖抓不到）就不寫
```

- **過關**：每張圖不同的像素 ≤ 120 個，而且每個最多差 1（0～255）。
- **只和同一張顯示卡比**：`baseline/r3d-fidelity/meta.json` 記顯示卡與瀏覽器版本；換卡拒跑，換瀏覽器只警告。沒改程式卻全部變紅時，先在改動前的提交跑一次，分清是瀏覽器或驅動程式更新。
- 不過時新、舊、差異圖在 `tools/ui-e2e/out/r3d-fidelity/`。多印一行「the battle itself differs」＝tick、存活數、鏡頭或亂數用量也變了，不只是渲染；沒印不代表沒變（用量可能剛好一樣）。
- 基準 2026-12-23 錄在新單位進了、2.5D 還沒拔的那一版，約 3.9 MB。

**雜訊**（RTX 4070、Edge 159，同一份程式、各自重開瀏覽器，不同的像素數／最大差）

| 場景 | 圖 | 24 次啟動（最後 6 次在 uuid 分開之後） |
| :-- | :-- | :-- |
| VOID、FOREST、ICE、MAGMA、DESERT | gl、page | 全部 0 |
| battle | gl | 0～3／1 |
| battle | page | 0～7／1 |
| orders | gl | 439 次啟動：0～1／1，只有 1 次 2／2（超過「最多差 1」，判不過；重跑就過） |
| orders | page | 同一批：0～8／1，同一次 2／2 |

**哪裡來的差異、怎麼釘住**

| 來源 | 釘法 |
| :-- | :-- |
| 亂數、時鐘（雲、落瀑、落葉、草、佈景長出、即時奧義、FPS 字樣） | 頁面載入前換成有種子的亂數與假時鐘，畫面只走固定格數；每個場景開新頁 |
| 素材到達的先後與快慢 | 時鐘停著等網路與解碼；每個請求隨機延後 0～250 ms 重跑 9 次：FOREST、ICE 都是 0，battle 1～8 px、差 1 |
| three.js 每建一個物件、材質、幾何或貼圖，就從 `Math.random` 抽 4 個數當 uuid（混戰裡約 8,600 次，畫面用的約 1,900 次） | 這些抽取改走真亂數，不佔有種子的那一串。沒分開時，開打後多建一個沒人用的貼圖，battle 就差 11.6 萬 px；分開後多建貼圖、Object3D、材質、幾何各一個，差 0 |
| 開場時用掉幾個亂數（刪舊模組會變） | 載入後、走到場景前重設種子；開頁先多抽 37 個重跑，靜止場景 0，battle 1 px、差 1 |
| 自動降畫質 | 網址 `quality=0` |
| 詠唱環的內圈（零件 `magicCircle` 的 inner）每次烘焙有約 0.4% 的機會差 1～21 個貼圖像素：瀏覽器的 Canvas 2D 自己不固定 | 沒釘。上面 orders 那次 2／2 就是它：把各色階差掉的那一版放進零件快取重拍，686,101 與 681,104（右上角紅隊的詠唱環）變成同樣的值。2.5D 拔掉前後都有。碰到就單獨重跑一次 |
| 新開的頁面有兩種畫法：全畫面零散 26～78 個像素差 1 | 重畫同一刻幾次之後固定。推論是驅動程式換上最佳化過的著色器；機器忙時偶爾來不及（約 100 張靜止圖量到 1 次，77 px），所以門檻是 120 |
| `r3d:fxtone-check` 凍結幀每幀不同（交接記約 800 px） | 天空的雲與島緣落瀑跟真實時間走。照它的條件重測：相隔 150 ms 差約 5.2 萬 px，關掉這兩層剩 0～149 px（最多差 4，來源沒查到）。這支的時鐘是假的，不受影響 |

**抓不抓得到**（暫時改原始碼、跑一次、改回；不同的像素數／最大差）

| 改動 | 結果 |
| :-- | :-- |
| 單位最低受光的顏色，紅 −3% | 六個場景全紅，2,698～5,319／2～6 |
| 單位邊緣光的顏色，紅 −3% | 六個場景全紅，1,530～3,898／3～5 |
| FOREST 一棵樹移一格 | 只有 FOREST 紅，約 51,000／222 |
| 泛光強度 +5% | battle 紅，約 10,600～11,400／3～4；五個靜止場景最多 31 px，過關 |
| 剪影關掉 | battle 紅，約 1,710／209；靜止場景 70～448／142～202，也紅 |
| 血條高 1 px | 只有 page 紅，4,663～15,046；gl 不受影響 |
| 瞄準圈不畫（`TacticalRenderer.drawAimTargets`） | 只有 orders 的 page 紅，3,589／239 |

**沒蓋到的**：手機那條路（觸控、世界解析度上限、關多重取樣）、轉場與崩塌、非預設的畫面選項、會動的過程（只比凍住的一刻）。上表前六列量的時候還沒有 orders 場景。
