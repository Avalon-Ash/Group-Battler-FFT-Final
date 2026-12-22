# 第二輪：Codex／GPT-6.2 Sol high

**讀取障礙**：Cinderwatch 的 GitHub 與線上版未能取回，採用本機擷取紀錄與五地形對照板。three.js 舊手冊網址回 404，改讀官方 API。`about.playcanvas.com` 未能取回，改查發布紀錄與團隊公告。`PartSpec.ts` 初查路徑有誤，已從 `engine/renderers/vfxparts/` 讀到。四份指定文件均已讀完。

## 0. 我撤回或更正的第一輪說法

- **D1、D7、D8**：改採全 3D 作為試作起點。F1 的 76 組現成動作降低了重製成本。接受獨立 2D HUD 先行，並撤回永久維護低階 Canvas 2D 世界的建議，條件是新路徑通過復原驗收。
- **WebKit**：#321667 是 iOS 27 beta 的 WebGL 回報，已併入 #319298。後者於 2026-07-14 進入主線及 Safari 分支，正式版交付狀態查不到。#331130 是 2026-11-11 的 iOS 記憶體回報，併入 #329399。記憶體和 adapter 復原分別於 11-04、11-17 修入主線，目標 iPhone 是否已有修補仍未確認。 [#321667](https://bugs.webkit.org/show_bug.cgi?id=321667) · [#319298](https://bugs.webkit.org/show_bug.cgi?id=319298) · [#331130](https://bugs.webkit.org/show_bug.cgi?id=331130) · [#329399](https://bugs.webkit.org/show_bug.cgi?id=329399) · [#331190](https://bugs.webkit.org/show_bug.cgi?id=331190)

## 1. 逐條表態 C1～C6

- **C1｜修改後同意。** 一個共用材質仍可能分成多次繪製，陰影與描邊會追加成本。**修改文字**：「M0 先做全 3D，保留 20 人標準場與 40 人壓力場。先按相容骨架、材質與繪製狀態合併子網格，分量骨架更新、主畫面、陰影與描邊。若瓶頸在骨架或提交，再試骨骼貼圖 instancing。全 3D 仍未過關，或近景辨識在盲評退步，再測混合路線。由單一表現轉接模組產生 3D 座標、投影錨點及拾取映射，沿用既有高度與插值規則。」 [RenderSpec](C:/Git/Group-Battler-FFT-Final/engine/renderers/RenderSpec.ts:97)
- **C2｜修改後同意。** 三路共用場景可篩選候選。TSL、後製及復原仍須用交付功能驗證。**修改文字**：「鎖 r187，三路先跑同場景，再以等畫質、等像素數的代表性後製複驗。預設 `WebGLRenderer`。若 `WebGPURenderer` 的 WebGL2 退路在最低支援 iOS 通過功能與復原，且 p95 幀間隔落後不超過 10%、冷啟動與峰值記憶體均過關，可採 TSL 共用路徑。WebGPU 預設開啟前，須在目標機長測達同一關卡，並證明有可量測的效能或畫質收益。」 [three.js r187，2026-10-30](https://github.com/mrdoob/three.js/releases/tag/r187)
- **C3｜修改後同意。** 局部光的成本隨畫面覆蓋與後端改變。**修改文字**：「手機預設 4 盞、桌機先 12 盞。用同一奧義片段量 4／6／8 盞，通過幀時間且有可見收益才升檔。主光單獨投影，對照每幀與隔幀更新的滯後。單位先做卡通色帶與描邊，風格化 PBR 用同鏡位盲評。」
- **C4｜修改後同意。** DPR 2 比 1.5 多約 78% 像素。**修改文字**：「手機世界從 DPR 1.5 起步，DPR 2 作同畫質試驗上限。動態解析度採分檔和遲滯。先用頂點接觸遮蔽，另量半解析度 SSAO 開關。實測半浮點附件及混合後啟用 HDR，失敗走 RGBA8。AgX 與自訂曲線在同亮度下比較，戰場景深預設關閉。」
- **C5｜修改後同意。** 小型角色色圖可以先直接載入，HUD 疊層仍有合成成本。**修改文字**：「KTX2 依零件圖集的常駐量、轉碼峰值與透明邊緣畫質決定。HUD 以同場開關量 p95 增量，超過 2 ms 或超出記憶體預算時，血條與飄字移入 GL。兩種 API 都驗證每幀 Canvas 2D 貼圖上傳為 0 次、0 B，包含以畫布衍生的 `ImageBitmap`。」
- **C6｜修改後同意。** 平行遷移可用旗標對照同一回放，復原可在 GPU 路徑驗收。**修改文字**：「新渲染器平行開發，依功能補齊。五群系、玩法同等與實機復原過關後改預設，再移除舊世界。遺失裝置或 context 時依資產清單重建並接回戰局。WebGPU 復原失敗，用新 canvas 走 WebGL2。WebGL2 初始化或有限次重建失敗時，顯示說明及重試。」 [ADR 0035](C:/Git/Group-Battler-FFT-Final/docs/adr/0035-webgl-world-renderer-direction.md:13)

## 2. 候選共識沒涵蓋、你認為開案書一定要寫的

1. **實機門檻。** 提案值為 20 人熱態 5 分鐘中位 ≥45 FPS、p95 ≤33.3 ms。40 人跑 20 分鐘，換場 20 次、前背景切換 3 次，中位 ≥30 FPS、p95 ≤40 ms，零非預期遺失或重載。暫列全幀 p95 draw call 90／140、自有 GPU 資源 128 MiB 常駐／192 MiB 換場峰值。另記 iOS build、冷載、熱降頻與可取得的 Safari 行程記憶體。
2. **玩法同等。** 固定種子與回放驗同 tick 模擬結果、高低差拾取、移動腳點、被遮剪影、跨高度貼花，以及暫停與跳播的 VFX 時序。按畫布工作集逐項列出替代路徑。 [畫布工作集](C:/Git/Group-Battler-FFT-Final/docs/archive/plans/canvas-workset.md:118)
3. **D6 的發光來源。** 沿用序列、離線圖集與貼花。既有零件光由 `partLight` 判定，同一發光事件供核心、光池與霧使用。拿 `overlay`、`soft-light` 和奧義遮擋做代表驗收。 [ADR 0031](C:/Git/Group-Battler-FFT-Final/docs/adr/0031-part-glow-as-light.md) · [PartSpec.ts](C:/Git/Group-Battler-FFT-Final/engine/renderers/vfxparts/PartSpec.ts:231)
4. **D9 的可讀性驗收。** 冷色暮光保留亮度底線，借 Cinderwatch 的局部暖光與接地層次。用手機原尺寸、同戰局盲評現況與新畫面，先辨識指定格、陣營、職業及預警，再評光影。 [五地形對照板](C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/benchmark/board_current_vs_cinderwatch.jpg)

## 3. 殘留異議

若 C2 維持原文，我反對僅憑共用材質場景的 10% 幀時差與 10 分鐘零遺失，就定案 WebGPU 為預設。最低支援 iOS 的 WebGL2 退路、交付畫質下的長測及實際復原都應先過關。

## 4. 對另外兩方報告裡你認為錯的或沒根據的說法

- **Fable**：F2 的桌機全場面數只能供規模參考。40 隻 KayKit 的面數尚未計地形、蒙皮與重複通道。238 Hz 的 rAF 也無法提供實際 GPU 時間。r183.2 的 4,000 網格結果可用來設計對照，效能比例須在 r187 實機重測。 [擷取紀錄](C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/benchmark/cinderwatch-capture.json) · [原始測試，2026-05-29](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904)
- **agy**：Safari 27 的 MCP 有官方確認，文件示範桌面 `safaridriver`，iPhone GPU 記憶體量測能力未證實。PlayCanvas 的 3.8× 有團隊公告，限 v2.23 對 v2.22 的重提交測試，最高 4 萬 draw call。`hex-map-wfc` 的手機 60 FPS 是作者自報，缺機型與熱態紀錄。143／237 KB gzip 查不到可重現的匯入清單及建置條件，首場預算應用實際 Vite 產物計。 [WebKit，2026-09-17](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/#safari-mcp) · [PlayCanvas v2.23，2026-10-01](https://github.com/playcanvas/engine/releases/tag/v2.23.0) · [團隊效能公告](https://www.reddit.com/r/PlayCanvas/comments/1wv1kx2/playcanvas_engine_2230_released_up_to_38_faster/) · [Hex Map WFC，2026-03-10 更新](https://github.com/felixturner/hex-map-wfc)
- **agy**：40 隻單網格各進主畫面和陰影一次，已用完全幀 80 draw call 預算。地形、描邊與後製還需額外繪製。真深度可以接管不透明物的遮擋，玩法剪影、透明混合與貼花覆蓋仍需明確規則。 [RenderSpec](C:/Git/Group-Battler-FFT-Final/engine/renderers/RenderSpec.ts:22)
