# Neon 根因報告：iPhone 閃退（2026-12-02，gemini-4-neon-high，只讀）

> 派工單是 clone 裡的 BRIEF_crash_rootcause（已刪）。原文照存；檔案連結指向當時的 clone。主席整理後的設計在 `../loading.md`。

### 0. 先糾正一個時間線假設（已查證）
`soak` 紀錄稱「連第一次進度都沒存到＝死在載入階段」，但 [AutoBench.ts](file:///C:/Git/_wt_r3d_seams/engine/bench/AutoBench.ts#L414) 將 `lastSaveMs` 初值設為 `0`，[AutoBench.ts](file:///C:/Git/_wt_r3d_seams/engine/bench/AutoBench.ts#L496-L501) 以 `nowMs - lastSaveMs >= 5000` 判斷存檔（`nowMs` 是 `rAF` 啟動至今毫秒）。因此「未存到第一次進度」涵蓋**載入完成前**與**進頁後前 5 秒**（已包含展示戰開跑、`startReplay` 載 40 隻出生與開打頭幾幀）。

---

### 1. 根因候選（依可能性排序）

#### 候選 1（最可能）：2D 畫布與載入尖峰疊加觸發 iOS WebContent Jetsam OOM
- **狀態**：記憶體洩漏與併發爆發為**已查證**；觸發 iOS jetsam 殺分頁為**推測**（Safari「重複發生問題」且無 `webglcontextlost`，完全吻合 [ios-webgl-research.md](file:///C:/Git/_wt_r3d_seams/docs/plans/ios-webgl-research.md#L11) 的 jetsam 特徵）。
- **機制**：WebKit 上 2D 畫布 IOSurface、畫布轉 `texImage2D` 整張讀回暫存複本、WebGL 貼圖與 JS heap 同計入分頁上限。以下四處同時把開局 0–30 秒記憶體推破臨界：
  1. **`VFXPartStore` 擠出／清空不釋放畫布 + 畫家橋強參鎖死（已查證）**：受限裝置上限雖釘在 96 MiB / 320 張，但 [VFXPartStore.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/vfxparts/VFXPartStore.ts#L88-L91) 與 [VFXPartStore.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/vfxparts/VFXPartStore.ts#L141-L150) 擠出與 `clear()` **從未歸零 `canvas.width = canvas.height = 0`**（對照 [SpriteAtlasStore.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/units/SpriteAtlasStore.ts#L422-L429) 為 WebKit bug 195325 特別做了歸零）。同時 [BridgeTextures.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/bridge/BridgeTextures.ts#L73) 的 `Map<CanvasImageSource, Entry>` 強參考原畫布長達 `600` 幀（[BridgeTextures.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/bridge/BridgeTextures.ts#L135-L144)），被擠出的畫布全活著。這正是 [memory-desktop.md](file:///C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/memory-desktop.md#L25) 在 96 MiB 上限下卻量出 **177.6 MB / 583 張畫布**的直接原因；即使升上 M1（`b1d1ef92`），`setBakeScale` 呼 `clear()` 仍會暫時留著舊畫布。
  2. **10 支 GLB 無併發上限齊發 + 來源未釋放（已查證）**：[UnitModelStore.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitModelStore.ts#L92-L108) 對 10 種模型同時打 `loadAsync`（無併發數上限），每支內含 1024² RGBA 圖集，解碼時同時持有 `ArrayBuffer`、`ImageBitmap`、原始 `gltf.scene`、多餘的 `cloneSkinned` 與 [UnitMerge.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitMerge.ts#L57-L78) 中繼 `Float32Array`；且 40 隻同時實例化（[UnitLayer.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitLayer.ts#L170)）各自配置 `Float32` 骨骼貼圖（[WebGLRenderer.js](file:///C:/Git/_wt_r3d_seams/node_modules/three/src/renderers/WebGLRenderer.js#L2707)）。
  3. **`?r3d=1` 仍急載舊管線圖集 + 展示戰雙重載入（已查證）**：模組載入時 [RenderPipeline.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/RenderPipeline.ts#L64-L70) 立刻抓全套舊地形／障礙物／狀態／CC 貼圖；[useGameApp.ts](file:///C:/Git/_wt_r3d_seams/hooks/useGameApp.ts#L157) 又在 `AutoBench` 接手前先開展示戰，迫使系統先載一波模型與 VFX 畫布，幾百毫秒後再切 `bench-40-ult.json` 重載 40 隻。
- **時間線證據**：支持 `efe52460` 死在開打 13%（~15 秒，正好在 0–30 秒 410 MB 記帳峰值區）與 `c918b5c8` 死在開局 <5 秒；也解釋為何舊管線開燈一跑就死、而 `c4558e1c` 只是勉強擦邊沒死。

#### 候選 2（中高可能）：`6ce9ba08` 40 隻出生淡入同幀切 `transparent` + 載入期著色器編譯尖峰
- **狀態**：重編機制與觸發時機為**已查證**；是否單獨致命為**推測**。
- **機制**：[agentManager.ts](file:///C:/Git/_wt_r3d_seams/engine/systems/agentManager.ts#L136) 給 40 隻新單位全設 `spawnTimer = 0.5`。`6ce9ba08` 後 [UnitPose.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitPose.ts#L158-L160) 讓活單位前 0.5 秒輸出 `alpha < 1`，導致 [UnitLayer.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitLayer.ts#L198-L204) 在 40 隻出現**同一幀**全部翻 `material.transparent = true; needsUpdate = true`，0.5 秒後再全翻回 `false`。查 [WebGLPrograms.js](file:///C:/Git/_wt_r3d_seams/node_modules/three/src/renderers/webgl/WebGLPrograms.js#L272) 可知 `transparent` 改動 program cache key 的 `opaque` 位元，會迫使 GPUProcess 在最忙的首幀**額外編譯一套 Skinned+Shadow+Toon+AO/Rim 的 Metal pipeline**（雖然因 [UnitMaterial.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitMaterial.ts#L79) 共用 key 只多編 1 支而非 40 支，但仍會執行 40 次 uniform clone 與透明 pass 混合），疊加 `a5e32ef2`/`c918b5c8` 的 [UnitTrail.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitTrail.ts#L288-L311) 首幀著色器編譯，拉高 GPUProcess 編譯記憶體尖峰與主執行緒停頓。
- **時間線證據**：支持 `c918b5c8` 死在開局 <5 秒（`c4558e1c`／`efe52460` 無此改動）；反對它是唯一主因，因 `efe52460` 在沒有 `6ce9ba08` 時就已死過。

#### 候選 3（中度放大因子）：`EffectComposer` 雙 HalfFloat 緩衝＋MSAA 2 獨立多重取樣 FBO＋Bloom 15 張 RT
- **狀態**：緩衝配置為**已查證**；非 WebGL2 規格錯誤（已查證），而是記憶體與頻寬放大器（**推測**）。
- **機制**：[Backend.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts#L81-L86) 開 `HalfFloatType`＋`depthBuffer`＋`stencilBuffer`，[postprocessing](file:///C:/Git/_wt_r3d_seams/node_modules/postprocessing/build/index.js#L1167-L1184) 會克隆出 `inputBuffer`＋`outputBuffer` **兩份**，加上 [MipmapBlurPass](file:///C:/Git/_wt_r3d_seams/node_modules/postprocessing/build/index.js#L3979-L3998) 的 **15 張 HalfFloat RT** 與 `LuminancePass` RT。iPhone 無 `WEBGL_multisampled_render_to_texture`（[ios-profile.json](file:///C:/Git/_wt_r3d_seams/tools/ui-e2e/ios-profile.json)），MSAA 2 依 [WebGLTextures.js](file:///C:/Git/_wt_r3d_seams/node_modules/three/src/renderers/webgl/WebGLTextures.js#L2156-L2191) 會多配 2 組 multisampled `RGBA16F`＋`DEPTH24_STENCIL8` renderbuffer 並每幀 `blitFramebuffer`（比 MSAA 0 多 ~8 MB 顯存與每幀額外 resolve）；另查 WebGL2 核心原就允許 `RGBA16F` 線性取樣與混合（`OES_texture_float_linear`/`EXT_float_blend` 僅限 32-bit float），故半浮點本身不是 API 崩潰。
- **時間線證據**：支持 `efe52460` 死在 MSAA 2、`e29527d6` 死在 DPR 1.0（解析度拉高）；但 `c4558e1c`（MSAA 4）與 `e29527d6`（MSAA 2）皆曾跑完，證明它只是把接近上限的記憶體再推一把。

#### 已排除低風險項（已查證）
- `c918b5c8` 的 `UnitTrail` `setDrawRange(0, 0)`：查 [WebGLRenderer.js](file:///C:/Git/_wt_r3d_seams/node_modules/three/src/renderers/WebGLRenderer.js#L1252-L1254) 會執行合法的 0-count `drawElements`，僅佔 ~12 KB 緩衝，且已在 `142f0705` 改為只首幀可見。
- `2f621420` 尚未進入 `c918b5c8`，與已發生的當機無關（但加長了地塊片元著色器編譯，未來會增加首幀尖峰）。

---

### 2. 分水嶺判斷
**不是單一必當 commit，而是「`c4558e1c` 本已貼近 iPhone 14 Pro 的 jetsam 天花板＋後續載入尖峰跨過臨界」**：
- `efe52460` 第 3 段（MSAA 2）引擎碼幾乎等同 `c4558e1c`，卻在 13% 當掉；同引擎 `e29527d6` 又跑完第 3 段。這直接證明**早在 `c4558e1c` 基準線就已處於機率性 OOM 邊緣**（受 OS 當下可用記憶體與前段 reload 殘留影響）。
- 之後 `c918b5c8` 還沒納入 M1（仍扛著 178 MB `VFXPartStore` 畫布），又加上 **`6ce9ba08`（40 隻出生同幀 `transparent` 重編）與 `a5e32ef2`/`c918b5c8`（`UnitTrail` 首幀編譯）**，使開局 0–5 秒的記憶體＋編譯尖峰成為最容易觸發 jetsam 的分水嶺。

---

### 3. 具體修法（優先移除風險，依根因排序）

1. **補齊 `VFXPartStore` 畫布歸零，並解除 `BridgeTextures` 對舊畫布的強鎖定（對應根因 1）**
   - **改檔**：[VFXPartStore.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/vfxparts/VFXPartStore.ts#L88-L91)、[VFXPartStore.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/vfxparts/VFXPartStore.ts#L141-L150)、[BridgeTextures.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/bridge/BridgeTextures.ts#L73)。
   - **改法**：在 `VFXPartStore` 擠出與 `clear()` 時對每張 `canvas` 設 `canvas.width = 0; canvas.height = 0`（並通知 `BridgeTextures` 立即釋放對應 GPU 貼圖，或將受限裝置的 `TEXTURE_IDLE_FRAMES` 從 `600` 降到 `120` 並在收到歸零／擠出事件時立刻 `dispose`）。同時確保已含 `b1d1ef92`（M1）的實機版本才上機。
   - **無副作用證明**：`VFXPartStore.get` 每次繪製都重新取用，被擠出後已無繪製引用；跑 `npm test` 與 `perf:fidelity` 確認無黑塊／缺圖。
2. **`?r3d=1` 禁止預載舊管線貼圖，且壓平模型載入併發（對應根因 1）**
   - **改檔**：[RenderPipeline.ts](file:///C:/Git/_wt_r3d_seams/engine/renderers/RenderPipeline.ts#L64-L70)、[UnitModelStore.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitModelStore.ts#L92-L157)、[useGameApp.ts](file:///C:/Git/_wt_r3d_seams/hooks/useGameApp.ts#L157)。
   - **改法**：舊管線貼圖改為 `RenderPipeline.render()` 首次執行才惰性載入（`?r3d=1` 完全不抓舊地形／障礙物圖集）；`UnitModelStore` 加受限裝置併發上限（`2` 支同時下載解碼）、去掉對新載 `gltf.scene` 的多餘 `cloneSkinned`、合併後立即 `dispose` 原始未用材質與幾何，上傳 GPU 後若非需要重建則關閉 `ImageBitmap`；偵測 `?bench=` 時跳過 `setShowcase(true)` 避免展示戰＋回放雙重載入。
   - **無副作用證明**：舊管線路徑首幀仍自動觸發載入；跑 `npm test`、`e2e:ui` 與 3D 冒煙驗證 10 種模型皆正常渲染無 `failed`。
3. **移除 40 隻單位出生時切換 `transparent`／`needsUpdate`（對應根因 2）**
   - **改檔**：[UnitPose.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitPose.ts#L158-L160)（或 [UnitLayer.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitLayer.ts#L198-L204)）。
   - **改法**：出生演出只保留位移動畫（`bodyLiftPx`／縮放），不再改 `pose.alpha`（讓出生維持 `alpha = 1`，不觸發 40 隻同幀切 `transparent` 與著色器重編；僅死亡淡出才開透明）。
   - **無副作用證明**：單位出生仍有掉落彈跳感且不閃爍，死亡淡出不受影響；檢查 `UnitLayer` 單測與截圖。
4. **縮減受限裝置後處理與 RenderTarget 體積（對應根因 3）**
   - **改檔**：[Backend.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts#L81-L86)、[Backend.ts](file:///C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts#L112-L120)。
   - **改法**：將 `EffectComposer` 的 `stencilBuffer` 改為 `false`（現有 3D 管線未用 stencil，省下緩衝配置與 blit 負擔）；受限裝置降低 `BloomEffect` 的 `levels`（預設 8 層 15 張 RT → 5 層 9 張 RT），並維持 MSAA 0。
   - **無副作用證明**：確認場景無任何 `stencilWrite` 材質（`git grep` 層面已無 3D 使用），比對截圖確認泛光外觀一致。

---

### 4. 是否該先撤回（revert）任何 commit？
- **不要撤回**：`5cdd13f7`（MSAA 0 降壓有效）、`36809ae7`（早退有利）、`b1d1ef92`（M1 直接砍掉 >100 MB 2D 畫布，是解救 OOM 的關鍵，但必須補上「修法 1」的畫布歸零）。
- **建議局部撤回／修改**：
  - **`6ce9ba08` 中的出生淡入透明度**：不需整筆 revert（保留 `inst.body` 動態與面向記憶），**直接拿掉出生 `alpha < 1`** 即可消除開局 40 隻重編著色器風險。
  - **`c918b5c8`**：已被 `142f0705` 修正，但可進一步把首幀 `drawRange(0,0)` 預暖拿掉，等到真的有拖曳光點數時再顯示編譯，避開載入尖峰。
