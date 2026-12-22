# 0037 世界改為全 3D 即時渲染（three.js、WebGL2 基線）

狀態：採用
日期：2026-11-29

## 背景

0035 決定世界改由 WebGL 繪製，做法留給開案書。使用者 2026-11-29 加了視覺標準：不比 Cinderwatch 差（單一 HTML、three.js、零素材檔的 3D 塔防）。
三方研究（Fable、agy／Gemini 4 Neon high、Codex／GPT-6.2 Sol high）兩輪後的共識：定標的畫面靠會動的影子、遮蔽、吃光色的霧，三樣都要真的幾何與深度；本機已有 KayKit 原模型（每隻約 6.5 千個三角形、41 根骨頭、內含 76 組動作），不必預烘成精靈。現役單位另外套了陣營皮膚（`tools/assets/blender/lionheart_skin.py` 等，頭髮、披風、配件與 Blender 節點材質），要補一條匯出 glb 的離線管線。
iPhone 的崩潰來自「2D 畫布 → 貼圖」的讀回與上千張存活畫布（`docs/archive/plans/canvas-workset.md`）；精靈路線每加一種性質就多一套圖集。

## 決定

- 地塊、障礙物、單位都用網格即時繪製；新渲染器放 `engine/render3d/`，經現有 Facade 依旗標選用，到達同等功能後改預設並刪除 Canvas 2D 的世界繪製與打光通道。不長期保留 Canvas 2D 世界退路。
- 函式庫 three.js（鎖 0.187.x），基線 WebGL2，預設 `WebGLRenderer`。`WebGPURenderer` 要在使用者的 iPhone 上通過開案書 §4.3 的五個條件才採用。three.js 只准在 `engine/render3d/` 與建置工具 import；渲染器型別、後製、自寫著色器集中在 `engine/render3d/backend/`。
- 座標：`engine/render3d/` 裡的 WorldSpace 模組是唯一把格座標、高度、未投影位移換成 3D 位置的地方；正交相機與現有投影公式等價（誤差小於 0.5 像素），點選、HUD 錨點、導播不改。不透明物的前後由深度緩衝決定，`RenderSpec` 的排序鍵規則不搬進新渲染器。
- 光照：冷色半球光、一盞投影主光、一盞補光、不投影的點光池；每個地形的光與後製參數放一張表、一個函式套用；一個發光事件只有一個來源（`PartSpec.partLight`）。
- 每幀以畫布為來源的貼圖上傳是 0 次；貼圖一律從檔案上傳；特效零件圖集在建置時產生。
- 血條與文字先畫在疊在上面的透明 2D 畫布，由瀏覽器合成。
- 先做 iPhone 試作頁 M0 看可行性（已做：iPhone 14 Pro 全開、DPR 3、40 隻，中位 58.8 FPS、p95 18 ms）。之後照使用者 2026-11-29 的指示，地形、特效、格線標示、詠唱等全部搬進新渲染器，功能齊了再量測與最佳化，中途不設實機關卡；開案書 §5 的過關表是全部做完之後的驗收。中途仍然守住兩條：每幀畫布上傳 0 次、座標只經 WorldSpace。

## 放棄的做法

- 精靈圖集搬上 GPU 成批畫、加法線與深度圖重打光：拿不到真的影子與遮蔽，記憶體更重，只有四個方向。
- 混合（3D 地塊與障礙物、精靈單位）：單位的影子是平板的，仍要維護圖集；留作 M0 不過關時的退路。
- `WebGPURenderer` 當預設：多網格場景量到 CPU 約 2 倍、首幀 5～10 倍（r183.2）；iOS 26.0～26.3 的 WebGPU 有閃爍與當機；使用者 iPhone 的 iOS 版本未知。
- Babylon.js、PlayCanvas、PixiJS、自寫 WebGL2：見開案書 §3 與三份研究報告。

## 後果

- 使用者 2026-11-29 核准開案書，同日晚指示全部做完再量，本 ADR 改為採用，開始動 `engine/`（新渲染器在旗標後面，預設路徑不變）。功能齊了才發現某一類東西在 iPhone 太貴時，回頭改的範圍會比逐步量大。
- `engine/renderers/**`、`engine/presentation/**`、`engine/graphics/**`（約 2.2 萬行）大部分會被取代；畫風會從預烘卡通精靈變成即時材質，由定標對照板與盲評把關。
- 進入點預算分成「進入點」與「首戰可操作」兩組，數字等 M0 的建置產物。
- 新渲染器上線前，線上版在 iPhone 上仍會卡頓與崩潰（同 0035）。

## 證據

- `docs/plans/render-arch.md`
- `docs/archive/plans/render-arch/research-fable.md`
- `docs/archive/plans/render-arch/research-agy.md`
- `docs/archive/plans/render-arch/research-codex.md`
- `docs/archive/plans/render-arch/round2-agy.md`
- `docs/archive/plans/render-arch/round2-codex.md`
- `docs/plans/render-arch/benchmark/board_current_vs_cinderwatch.jpg`
- `docs/adr/0035-webgl-world-renderer-direction.md`
- `docs/archive/plans/render-arch/m0-status.md`
