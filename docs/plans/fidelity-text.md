# 保真比對的文字反鋸齒漂移（fidelity-text）

> 2026-11-29，B 線，分支 `fix/fidelity-text`（從 main `ecfd7960` 開）。只改 `tools/ui-e2e/render-fidelity.mjs`；沒重錄基準、沒改門檻、沒碰產品程式、沒動系統設定。
> 結論先講：**機制查到了（有原始碼出處加 A/B 證明），觸發原因是推論（沒法在今晚證明）。** 加一個啟動旗標後，保真比對不再受「主顯示器是哪一個」影響，兩組都回到通過；但和舊基準仍有極小殘差，要回到 0.000 只能在旗標下重錄基準（這份只寫提案，不做）。

## 1. 現象

01:30 起 main 上的 `perf:fidelity`、`perf:fidelity:lit` 失敗：兩組的 VOID 0.208（原 0.207）、battle_frozen 0.018（原 0.000，打光那組門檻 0.01 所以紅）。差異只在畫布上的文字（FPS 數字、`BLOCK`、名牌字）。

## 2. 機制（原始碼 + A/B）

Chromium 在 Windows 上算畫布文字的 gamma 與 contrast 時，**讀的是啟動當下「主顯示器」對應的登錄檔**：

1. `ui/gfx/font_util_win.cc` 的 `GetTextSettingsRegistryKey()` 用 `EnumDisplayDevices` 找 `DISPLAY_DEVICE_PRIMARY_DEVICE` 那一台，開 `HKCU\SOFTWARE\Microsoft\Avalon.Graphics\<DISPLAYn>`。
2. `GetTextParameters()`：預設是 Skia 編譯時常數（`SK_GAMMA_CONTRAST`、`SK_GAMMA_EXPONENT`）；**那把鑰匙存在（`Valid()`）就改問 DirectWrite 的 `IDWriteRenderingParams`，用它的 gamma 與 enhanced contrast 蓋掉常數**（只檢查鑰匙存在，不檢查有沒有值）。鑰匙不存在或找不到主顯示器就維持 Skia 常數。
3. `ui/gfx/font_render_params_win.cc`：`if (base::FeatureList::IsEnabled(features::kUseGammaContrastRegistrySettings))` 才走上面登錄檔那條，否則直接用 `SK_GAMMA_CONTRAST`／`SK_GAMMA_EXPONENT`。該功能預設啟用。
   - 定義：`ui/base/ui_base_features.cc`（在 `#if BUILDFLAG(IS_WIN)` 內）是兩個參數的寫法 `BASE_FEATURE(kUseGammaContrastRegistrySettings, base::FEATURE_ENABLED_BY_DEFAULT);`，沒有明寫字串。
   - 字串怎麼來：`base/feature.h` 說明兩個參數的 `BASE_FEATURE` 其名稱由 C++ 識別字推導，例子 `BASE_FEATURE(kMyFeature, base::FEATURE_DISABLED_BY_DEFAULT)` 等同 `BASE_FEATURE(kMyFeature, "MyFeature", ...)`。照這個規則，命令列名稱是 `UseGammaContrastRegistrySettings`（去掉開頭的 `k`；註解沒有逐字寫「去掉 k」，是由例子推得）。
   - 另外兩個獨立來源：Edge 團隊 2024 年在 blink-dev 的公告直接用這個名字（「behind the flag "UseGammaContrastRegistrySettings"」，計畫 Chromium 124 預設開）；而且今晚 A/B 實測 `--disable-features=UseGammaContrastRegistrySettings` 會改變畫布文字（探針 hash 不同），名字確實有效。

出處（2026-11-29 讀到的內容）：
- https://chromium.googlesource.com/chromium/src.git/+/HEAD/ui/gfx/font_util_win.cc （加 `?format=TEXT` 是 base64 原文）
- https://chromium.googlesource.com/chromium/src.git/+/HEAD/ui/gfx/font_render_params_win.cc
- https://chromium.googlesource.com/chromium/src.git/+/HEAD/ui/base/ui_base_features.cc
- https://chromium.googlesource.com/chromium/src.git/+/HEAD/base/feature.h （`BASE_FEATURE` 兩個參數時名稱由識別字推導）
- https://groups.google.com/a/chromium.org/g/blink-dev/c/MAordfWXb7E （功能名稱與預設開啟計畫）
- https://developer.chrome.com/blog/better-text-rendering-in-chromium-based-browsers-on-windows （ClearType 調整器的值進 Chromium）
- 切換旗標清單：`ui/gfx/switches.cc`（與字型有關的只有 `disable-font-subpixel-positioning`）、`content/public/common/content_switches.cc`（`enable-lcd-text`／`disable-lcd-text`、`disable-remote-fonts`、`skia-font-cache-limit-mb` 等）：**兩份都沒有直接指定文字 gamma 或 contrast 數值的開關**，所以能固定它的只有關掉上面那個功能。（這兩份是用網頁摘要工具讀的，沒逐行核對；A/B 結果才是主要證據。）

這台機器的登錄檔（唯讀）：`HKCU\Software\Microsoft\Avalon.Graphics\DISPLAY1` 有值（GammaLevel 2200、EnhancedContrastLevel 400、ClearTypeLevel 0、PixelStructure 1），`...\DISPLAY5` 是**空鑰匙**；兩把的最後寫入時間都是 2025-02-14，沒有被改過。

## 3. 觸發原因（推論，沒證明）

`EnumDisplayDevices` 現在的結果（`[DD]::Dump()`，PowerShell 呼叫 user32）：
- `\\.\DISPLAY1`（RTX 4070）旗標 `0x08000000`（只有 MODESPRUNED），**不在桌面上、不是主顯示器**。
- `\\.\DISPLAY5`（AMD Radeon 內顯）旗標 `0x80005` = ATTACHED_TO_DESKTOP + PRIMARY_DEVICE，**目前唯一在桌面上的，1920x1080**（`[System.Windows.Forms.Screen]::AllScreens`）。

也就是現在主顯示器是 DISPLAY5（空鑰匙，走 DirectWrite 預設值）。主要顯示器（DISPLAY1，有調過的值）不在桌面上。**假說**：螢幕休眠／工作階段鎖定期間桌面拓樸改變，主顯示器從 DISPLAY1 換成 DISPLAY5，Chromium 取的 gamma／contrast 因此換了一組。支持的事實：這個機制能讓「同一份程式、同一張顯示卡渲染」的文字覆蓋度跟著主顯示器變（我沒找到別的環境來源）；A/B 顯示關掉那個功能就和舊基準幾乎一致（第 4 節）。**不支持或沒解釋的**：
- 時間差：事件記錄 `System` 裡 Kernel-Power 566（原因 SessionUnlock）在 01:46:34，但失敗約從 01:30 起（`out/commander/` 裡 `lint.log` 01:28、第一份失敗的 `guard.log` 01:35 才寫完）。所以是「工作階段鎖定期間發生，解鎖後沒有恢復」，不是解鎖造成的；鎖定開始時間沒查到。
- 沒有任何記錄顯示「DISPLAY1 何時離開桌面」；也不知道基準錄製當時主顯示器是哪一個，所以**不能說基準是在哪一組參數下錄的**。
- 今晚驗不了「螢幕開著時是不是一樣」（第 7 節給白天步驟）。

## 4. 證據表（全在工作樹 `C:\Git\_wt_soak_hang`（11-29 工作樹拆掉，它的 `tools/ui-e2e/out/` 整個搬到 `C:\Git\_asset_staging\evidence\wt_soak_hang_out\`），Edge 158.0.4370.45、RTX 4070；每筆附指令）

「未加旗標」＝原本的 `render-fidelity.mjs`；「加旗標」＝本分支的版本。差異像素數用 `tools/ui-e2e/out/fidelity-text-night/cmpruns.py` 算（任一通道有差就算）。

| 結論 | 指令 | 結果 |
| :-- | :-- | :-- |
| 未加旗標時失敗，且和 main 在 02:19 的參考圖逐像素相同（工作樹等價於 main） | `node tools/ui-e2e/render-fidelity.mjs --lit`，再 `python tools/ui-e2e/out/fidelity-text-night/cmpruns.py` 的 noflag 段 | lit：battle_frozen 0.018 紅；與 `out/commander/night-ref-2899` 的差 0 像素（六張全 0；c2d 的 ICE 7～9 像素例外，見第 6 節） |
| 旗標只影響文字覆蓋度 | `node tools/ui-e2e/out/text-probe.mjs '{"default":[],"dis":["--disable-features=UseGammaContrastRegistrySettings"]}' 2`（探針是暫存檔，內容：畫布 10px monospace 白字，印像素列與 hash） | 預設 hash `feb58b2e9b`（各兩次相同）；加旗標 `8502fb3fef`（各兩次相同）；加旗標的字更亮（部分覆蓋值較高） |
| 另兩個旗標沒有作用 | 同探針，`--disable-features=IncreaseTextContrast`、`--enable-features=IncreaseTextContrast`、`--disable-lcd-text` | 與預設 hash 相同（注意：探針畫布畫出的是灰階字，`--disable-lcd-text` 的結果不能套到有彩邊的遊戲畫面） |
| 加旗標後兩組都通過 | `npm run perf:fidelity`、`npm run perf:fidelity:lit`（本分支） | c2d：VOID 0.207、FOREST 0.695、ICE 0.359、MAGMA 0.668、DESERT 0.529、battle_frozen 0.002，全 PASS；lit：五張 0.000、battle_frozen 0.002，全 PASS |
| 加旗標前後各兩次，各自穩定 | `verify2.sh` 的流程（跑 2 次、存圖、`cmpruns.py` 比像素） | 加旗標：兩次之間 0 像素差（c2d 與 lit 各六張）；未加旗標：兩次之間 0 像素差，除了 c2d 的 ICE 差 7 像素 |
| 旗標的殘差：和舊基準不是逐像素相同 | `cmpruns.py` 的 flag 段 | lit 五張：33～48 像素有差，**最大差 2 且全是綠色通道 +2**（未加旗標是 104 像素、最大 13、三通道都變暗）；lit battle_frozen 2250 像素（最大 9，有號平均接近 0；未加旗標 5277 像素、最大 25）。c2d 的 VOID 是 142072 像素（原本就是 0.207，未加旗標 142141） |
| 殘差不是字型檔 403 | 複製一份工具加 `server.fs.allow:['C:/Git']` 後跑（暫存檔，已刪）；另在主資料夾用本分支工具跑 c2d | 字型 403 訊息消失，battle_frozen 仍 0.002；在主資料夾（`feat/lit-shadow` 工作樹）跑也是 0.002 |

**和今晚參考的差**：加旗標後的畫面對 02:19 的未加旗標參考，差異只在文字（FPS 數字 104 像素；battle_frozen 的浮動字 5153 像素，最大 25 級，字變亮）。其餘像素 0 差。

結論：加旗標後得到的是**一個固定的文字狀態**（Skia 常數），與主顯示器是誰無關（這一點的理論根據是第 2 節的原始碼；實證要白天驗，見第 7 節）。它**接近**舊基準但不相等（綠色通道 2 級、battle_frozen 最大 9 級）。殘差的成因沒查明：可能是基準當時主顯示器對應的 DirectWrite 參數和 Skia 常數不完全一樣（若如此，基準是在第三組參數下錄的）。

## 5. 做法

`tools/ui-e2e/render-fidelity.mjs` 的啟動參數加 `--disable-features=UseGammaContrastRegistrySettings`（兩組都加，打光那組同樣）。就這一行加註解；門檻、基準、遮罩都沒動。
這個工具的文字渲染現在由 Skia 編譯常數決定；Chromium 或 Edge 升級若改了這個常數，會讓所有保真數字一起漂一次（和之前升級時一樣，屬於版本變動）。

## 6. 旗標沒有固定的東西（還沒驗的部分）

- **ClearType 開關、次像素排列、hinting 仍讀系統**：`SPI_GETFONTSMOOTHING`、`SPI_GETFONTSMOOTHINGTYPE` 和 `PixelStructure`（`GetSubpixelRenderingGeometry()` 讀的也是同一個主顯示器鑰匙，缺值才退回 `SPI_GETFONTSMOOTHINGORIENTATION`）。今晚兩把鑰匙的 PixelStructure 一致（DISPLAY1 是 1，DISPLAY5 沒值而系統的 FontSmoothingOrientation 也是 1），所以沒表現出來；顯示器換成不同排列時會再漂。要完全不看系統：`--disable-lcd-text` 會改成灰階字，字形會變，**必須重錄基準**，這份只列為提案。
- DirectWrite 對單一字型挑的呈現模式（Skia 另外依顯示器取的 `IDWriteRenderingParams`）不確定是否也依主顯示器變；殘差可能出在這裡，沒驗。
- **ICE 的 c2d 有偶發幾像素的差**：未加旗標 7～9 像素、加旗標時第一輪驗證也出現過 md5 不同（第二輪 0 差）。成因沒查（ICE 場景有細小的非確定元素？）。所以白天比對請用**像素差計數**，不要比 md5，ICE 容許 ≤ 10 像素。
- 只在這台機器、這個 Edge 版本、今晚的顯示器狀態驗過。

## 7. 給指揮：白天螢幕開著時照做的驗證

目的：證明加旗標後的畫面**不隨主顯示器變**，並確認觸發假說。工具檔放在工作樹 `C:\Git\_wt_soak_hang`（或合併後的 main）；先照輪班規則占 `HEAVY`（每批 ≤10 分鐘）。今晚加旗標的畫面存在 `tools/ui-e2e/out/fidelity-text-night/flag_fidelity_1`、`flag_fidelity-lit_1`（`_2` 是第二次；未加旗標的是 `noflag_*`，gitignored，工作樹內）。

1. 記下現在的主顯示器（今晚是 `\\.\DISPLAY5 primary=True`、1920x1080，只有它一台）：
   `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | % { $_.DeviceName + ' primary=' + $_.Primary + ' ' + $_.Bounds }"`
   白天預期是 `\\.\DISPLAY1` primary、2560x1440（若仍是 DISPLAY5，下面第 3 步的 noflag 結果就不會變，記下來即可）。
2. 拍加旗標的兩組（各存一份）：
   ```
   mkdir -p tools/ui-e2e/out/fidelity-text-day/flag_fidelity tools/ui-e2e/out/fidelity-text-day/flag_fidelity-lit
   node tools/ui-e2e/render-fidelity.mjs && cp tools/ui-e2e/out/fidelity/*_curr.png tools/ui-e2e/out/fidelity-text-day/flag_fidelity/
   node tools/ui-e2e/render-fidelity.mjs --lit && cp tools/ui-e2e/out/fidelity-lit/*_curr.png tools/ui-e2e/out/fidelity-text-day/flag_fidelity-lit/
   ```
3. 拍未加旗標的兩組（複製檔必須放在 `tools/ui-e2e/`，工具用自己的位置找基準）：
   ```
   grep -v UseGammaContrastRegistrySettings tools/ui-e2e/render-fidelity.mjs > tools/ui-e2e/rf-noflag-tmp.mjs
   mkdir -p tools/ui-e2e/out/fidelity-text-day/noflag_fidelity tools/ui-e2e/out/fidelity-text-day/noflag_fidelity-lit
   node tools/ui-e2e/rf-noflag-tmp.mjs && cp tools/ui-e2e/out/fidelity/*_curr.png tools/ui-e2e/out/fidelity-text-day/noflag_fidelity/
   node tools/ui-e2e/rf-noflag-tmp.mjs --lit && cp tools/ui-e2e/out/fidelity-lit/*_curr.png tools/ui-e2e/out/fidelity-text-day/noflag_fidelity-lit/
   rm tools/ui-e2e/rf-noflag-tmp.mjs
   ```
4. 比像素（把下面存成 `tools/ui-e2e/out/fidelity-text-day/cmp.py` 再跑；PNG 與基準都是 1280x720）：
   ```
   import numpy as np, sys
   from PIL import Image
   ld = lambda p: np.array(Image.open(p).convert('RGB')).astype(int)
   S = ['DESERT','FOREST','ICE','MAGMA','VOID','battle_frozen']
   for d in ['fidelity','fidelity-lit']:
       for s in S:
           night = ld(f'tools/ui-e2e/out/fidelity-text-night/flag_{d}_1/{s}_curr.png')
           day = ld(f'tools/ui-e2e/out/fidelity-text-day/flag_{d}/{s}_curr.png')
           nf = ld(f'tools/ui-e2e/out/fidelity-text-day/noflag_{d}/{s}_curr.png')
           base = ld(f'tools/ui-e2e/baseline/{d}/{s}.png')
           n = lambda a, b: int(np.count_nonzero(np.abs(a - b).max(axis=2)))
           print(d, s, 'flag-day vs flag-night', n(day, night), '| noflag-day vs baseline', n(nf, base), '| flag-day vs baseline', n(day, base))
   ```
   `python tools/ui-e2e/out/fidelity-text-day/cmp.py`
5. 預期（和結論的對應）：
   - **`flag-day vs flag-night` 全是 0（ICE 的 c2d 容許 ≤ 10）**：旗標讓畫面與顯示器狀態無關，成立。不是 0 就代表還有別的變因（第 6 節的清單），先停，不要合併。
   - `noflag-day vs baseline` 若接近 0（lit 五張 0、battle_frozen 0；c2d 的 VOID 約 142k 是本來就有的）：觸發假說成立（主顯示器換回 DISPLAY1 就好了）。若仍是 104／5277 那組數字：假說不成立，主顯示器不是原因，要重想。
   - `flag-day vs baseline` 應維持今晚的小殘差（lit 33～48、frozen 2250 左右）。若白天變成 0：基準就是在旗標等價的狀態下錄的，殘差是今晚的別種狀態造成的。
6. 順手跑 `npm run lint`、`npm test`（工具改動不影響，只是確認分支乾淨）。

## 8. 提案（沒做）

- 想讓 battle_frozen 回到 0.000、lit 五張回到逐像素 0：在旗標下重錄兩組基準（`perf:fidelity:record`、`perf:fidelity:record:lit`），**只在第 7 節驗證完且有差異圖證據時**，照 `rebaseline-fidelity` 做；這份分支不做。
- 想完全不受系統 ClearType 影響：加 `--disable-lcd-text` 並重錄，連字形都變成灰階，代價是和玩家實際看到的（LCD 字）不同，不建議。
- 保真工具啟動時印出主顯示器名稱與旗標狀態，之後再漂時第一眼就看得出：一行 `[fidelity] primary display: ...`；要的話下一包做。
