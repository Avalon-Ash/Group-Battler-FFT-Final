[codex-cost-ok] 在新渲染器（`?r3d=1`）畫 PLAY 主角的金色輪廓。工作資料夾 `C:/Git/_wt_r3d_seams`（獨立 clone，分支 `feat/r3d-seams`）。全部用繁體中文，句子短、白話。

## 目標
玩家控制的單位（主角）在 3D 畫面有一圈輪廓：內圈實線加外圈淡光暈，樣子接近舊渲染器。人擠在一起、站在障礙物或高地塊後面也看得到整圈輪廓，移動、攻擊、倒下時跟著身體。非主角完全不變。

## 先讀（只讀這些就夠）
- `AGENTS.md`、`engine/renderers/RenderSpec.ts` §15 的「單位」、所改每個檔案的方框檔頭。**改到位置、高度、排序、模板的規則時，在同一份改動裡同步更新 RenderSpec §15 與檔頭。**
- `engine/render3d/scene/units/UnitXray.ts`、`UnitLayer.ts`、`UnitBatches.ts`、`engine/render3d/loading/ShaderWarmup.ts`、`engine/render3d/Render3D.ts` 的 `matchMainCanvas` 與組場景處。
- 舊版長相：`engine/renderers/units/UnitOutlinePass.ts`；顏色與粗細：`constants/hud.ts` 的 `UNIT_OUTLINE`。

## 已定的做法
- 新檔 `engine/render3d/scene/units/UnitOutline.ts`。誰要描邊只問 `outlineKindOf`（`UnitOutlinePass.ts`），不另寫判斷。顏色、粗細、不透明度只讀 `UNIT_OUTLINE`。
- 模板加一個位元：`R3D_STENCIL.OUTLINE = 0x80`。UNIT（1）與剪影的加一用低位元。輪廓的材質要**同時**設 `stencilFuncMask` 與 `stencilWriteMask` 為這個位元（單位本體會把整個值寫成 1，剪影會加一）。
- 三步，都不測也不寫深度，都在透明那一輪，`renderOrder` 在剪影（`R3D_UNIT.XRAY_RENDER_ORDER`）之後：
  1. 遮罩：照原樣畫主角本體，不寫顏色，把位元設上。
  2. 實線：本體往外擴 `WIDTH_PX`，單色，位元還沒設的像素才畫、畫了就設。不透明度 `ALPHA`。
  3. 光暈：同法擴 `GLOW_WIDTH_PX`，不透明度 `ALPHA × GLOW_ALPHA`。
- 往外擴是在裁切座標（畫面上）偏移，粗細是 CSS px。CSS px ÷ 畫布的 CSS 寬高就是畫面比例，緩衝縮放（worldScale、bufferScale）會自己抵消；畫布 CSS 尺寸每幀從 `Render3D` 傳進來。相機是正交的，w＝1。
- 沿法線外擴在硬邊的轉角會裂開。模型是低面數硬邊，**預設不用法線**：往 `UNIT_OUTLINE_SAMPLES` 個方向各偏移畫一次（模板保證同一像素只畫一層）。要少畫幾次可以用實例化，或用合併過的平滑法線，但要能證明轉角不裂。
- 網格用 `clone()` 共用骨架，掛在 `UnitLayer.outlineGroup`（公開、唯讀；由 `Render3D` 加進場景）。clone 會抄到 `layers`，合批會把原網格的 layer 關掉，所以要 `layers.set(0)`。共用的幾何與骨架不在這裡釋放；自己建的材質、幾何由 `UnitLayer.dispose` 釋放。
- 加進 `ShaderWarmup`，開戰後第一次出現主角不能再編著色器。
- 匯出純函式 `outlineOffsetNdc(widthCssPx, canvasCssSize)`。
- 沒有主角時不多畫、不每幀配置記憶體。

## 檔案範圍
可改：新檔 `UnitOutline.ts`、`UnitLayer.ts`、`Render3D.ts`、`ShaderWarmup.ts`、`constants/render3d.ts`、`RenderSpec.ts`；`UnitOutlinePass.ts` 只准改檔頭或匯出既有的東西，舊渲染器畫面不可變。
不可改：`tests/**`、`tools/**`、`docs/**`、基準檔、門檻、其他程式。需要動到這些才能過就停下來寫進報告。

## 驗收（主席寫好的，受保護）
1. `npx vitest run tests/Render3DUnitOutline.test.ts` 目前紅，要全綠。
2. `npm run lint` 退出碼 0。
3. `npx vitest run --exclude "**/AgentRunner.test.ts"` 全綠。
4. `npm run build` 退出碼 0（沙盒裡跑不了就寫進阻礙）。
看畫面、xray-check、load-check、perf:guard 由主席在沙盒外跑，你不用跑，也不要宣稱跑過。

## 規矩
- 不改驗收、不放寬門檻、不為了過檢查加特例。不新增耦合：同一個判斷不在兩處重複；不留魔術數字；不用 `as any`；每幀的迴圈不配置、不 `console.log`。
- 不 commit、不 push、不切分支、不裝套件、不刪資料夾。git 一律 `git -c safe.directory=C:/Git/_wt_r3d_seams …`。只結束自己啟動的行程（記 PID）。
- 既有檔保持原行尾（很多是 CRLF），新檔 LF、UTF-8 無 BOM。未追蹤的 `.agent/`、`tools/assets/blender/export_sheep_glb.py` 不是你的，不要動。
- 不要提問，沒有人會答。

## 什麼時候停下來（寫報告後結束）
- 要改不可改的檔案、要改既有的模板規則（UNIT、剪影、障礙物清回 NONE）、或做法和 RenderSpec 衝突。
- 同一個失敗試了 3 種不同假設仍不過。

## 報告
寫到 `C:/Git/_wt_r3d_seams/.agent/hero-outline-report.md`，60 行內：改了哪些檔、每項驗收的指令與退出碼、選了哪種外擴與理由、沒驗證的事、怎麼回退、「阻礙」一節（缺檔、指令不能跑、驗收跑不了都要寫，不要略過）。
