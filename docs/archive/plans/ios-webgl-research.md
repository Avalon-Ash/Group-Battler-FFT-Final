# iOS Safari 上 WebGL 上傳與崩潰：網路查證（2026-11-29）

> 指揮與子代理（Sonnet）查的。出處多為 WebKit 原始碼（trunk，約 2026-11）與 bug 報告，不是官方文件；iPhone 14 Pro 的 iOS 版本不知道，2026-08～09 才合進 trunk 的修正不一定在手機上。數字多半是影片來源，不是 2D 畫布，標明了。ADR 0035 的依據。

## 結論

1. **從 2D 畫布 `texImage2D` 要把整張複製回 CPU**（可信度中高，源碼）：2D 畫布在 GPU 行程，`copyNativeImage` 送訊息到 GPU 行程複製整張、取回 WebContent，再 `CGDataProviderCopyData` 複製一次，WebGL 再送回 GPU。被上傳過的靜態畫布會多留一份全尺寸的 NativeImage，直到它重畫（推論，未實測）。ImageBitmap、OffscreenCanvas 走同一個 `texImageImpl`，源碼裡沒有快路徑。
   - 源碼：https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/canvas/WebGLRenderingContextBase.cpp 、https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/graphics/GraphicsContextGLImageExtractor.cpp 、https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/graphics/cg/GraphicsContextGLCG.cpp
   - bug：https://bugs.webkit.org/show_bug.cgi?id=294602 （WebGPU 路徑同樣讀回，2026-09 才修）、https://bugs.webkit.org/show_bug.cgi?id=267291 （畫布之間當來源很慢的傘狀 bug）、https://bugs.webkit.org/show_bug.cgi?id=234920 、https://bugs.webkit.org/show_bug.cgi?id=235002
2. **`ALPHA`／`LUMINANCE`、`UNPACK_FLIP_Y_WEBGL`、未預乘都會落進 CPU 逐像素轉換**（可信度高，源碼條件 `packImageData`）。打光的 `AlphaTextureCache` 三樣都中。`UNPACK_PREMULTIPLY_ALPHA_WEBGL = true` 可省一步。影片來源的旁證：https://bugs.webkit.org/show_bug.cgi?id=226830 、https://bugs.webkit.org/show_bug.cgi?id=235043 ；類似慢路徑：https://bugs.webkit.org/show_bug.cgi?id=231354 、https://bugs.webkit.org/show_bug.cgi?id=222822
3. **iPhone 的 WebContent 行程約 1.5 GB 軟上限**，壓力大時被 jetsam 殺（WebKit 工程師，2024）：https://bugs.webkit.org/show_bug.cgi?id=277848 ；iPhone 比 iPad 嚴：https://developer.apple.com/forums/thread/823061 。「重複發生問題」就是被殺後反覆重載，殺之前 JS 收不到 `webglcontextlost`：https://bugs.webkit.org/show_bug.cgi?id=300782 。WebGL 顯示緩衝與 2D `ImageBuffer` 的 IOSurface 算在 web 行程：https://bugs.webkit.org/show_bug.cgi?id=220770 。iPhone 14 Pro 的確切上限、一般貼圖怎麼計：查不到。
4. **`deleteTexture` 延遲釋放**：查不到確認的 bug。畫布用完設 `width = height = 0` 是 WebKit 方面的建議做法（https://bugs.webkit.org/show_bug.cgi?id=195325 ，可信度中低）。
5. **每幀整張上傳全螢幕世界畫布**是唯一每幀都付全價的一項（DPR 3 約 12 MB／幀）。同類慢案例：https://discourse.threejs.org/t/safari-performance-loss-when-rendering-a-2d-texture-generated-by-pixijs/50930 。單次成本查到的是 10 ms 量級，本身解釋不了 9.3 秒的單幀；9.3 秒更像幾十張大圖同幀上傳加上記憶體壓力（推論）。

## 業界做法與取捨（部分是推理）

| 做法 | 取捨 |
| :-- | :-- |
| 整個改用 WebGL 畫（Pixi、Phaser 式） | 沒有畫布→貼圖這一步，最能避開上面的問題；工程量最大 |
| 圖集只上傳一次、避開 CPU 轉換條件（RGBA、不開 flipY、預乘） | 執行時由 2D 畫布畫出的圖，每次重畫都要重付 |
| 壓縮貼圖 ASTC／KTX2（`compressedTexImage2D`） | 不經來源轉換、記憶體降到 1/4～1/16；只適用離線產出的靜態圖：https://caniuse.com/wf-webgl-compressed-texture-astc |
| `texSubImage2D` 只傳子矩形 | 源碼上同一條路，來源仍整張複製，沒有幫助 |
| 分幀上傳 | 避免單幀卡死，總讀回量與記憶體不變 |
| ImageBitmap | 沒有快路徑；flipY 失效；影片來源實測反而慢 |

## 查不到的

iPhone 14 Pro 的 jetsam 上限；一般 WebGL 貼圖與 render target 的記憶體歸屬；2D 畫布（1024²～2048²、全螢幕）在 iPhone 上 `texImage2D` 的毫秒數；ImageBitmap 對畫布來源是否較快；2026-08～09 的修正對應哪個 iOS 版本。
