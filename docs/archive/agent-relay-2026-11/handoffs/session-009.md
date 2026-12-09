# 交接 session-009（打光成本第三批：仿光效零件改成光，開案書 §9）

## 目標
照 `docs/plans/lighting-cost.md` §9 做 Q1～Q4，在分支 `perf/lighting-cost-2`（主資料夾 `C:\Git\Group-Battler-FFT-Final`，主席 Opus 5.5 high）。打光開啟時，柔邊、加法的 `glow` 零件不再貼圖，改登記成一盞光；打光關閉時畫面與保真數字和 main 相同。WORKLOG 節號 **DU**。不合併、不 push、不動 `docs/HANDOFF.md`。子代理一律 `model: sonnet`，幫手不 commit。做完回報給原工作階段（`local_df6400dc-f8fa-4318-ba58-e9138aedfae7`，Fable）：改前改後數字表（附指令）、對照板路徑清單、驗了／沒驗、阻礙。

## 已完成項目與 Commit Hash
- 第二批（P1～P6）已全部提交並回報：`4b083fdb`、`082c69aa`、`da11c7d2`、`3ee9d59c`（WORKLOG §2 DT；共用筆記 `C:\Users\xino_\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_df6400dc-f8fa-4318-ba58-e9138aedfae7\lighting-cost-2-report.md`）。
- 第三批派工單 commit `2a7d065d`（原工作階段寫的）。
- **Q1 完成**：`210b501f`。首屏 5 個元件改成直接 import 單一 primitives 檔（不經 `components/ui/primitives/index.ts`）。進入點 257,365 → 253,581 位元組（`npm run build`：253.6／257.5 kB；initial 376.6／383.2 kB）。Sonnet 子代理實跑 lint、test 1704、knip、`e2e:ui` ALL PASSED、runtime-smoke PASS；主席審 diff（只有 import 行）、重跑 build 與 lint。
- **Q4 草稿寫好、未落地**：`.agent/handoffs/session-009-adr-0031-draft.md`（ADR 0031「打光開啟時仿光效零件改成光」，狀態：提議）。要等 Q2 的 `engine/renderers/lighting/PartLightSink.ts` 存在後再放進 `docs/adr/0031-part-glow-as-light.md`，並在 `docs/DECISIONS.md` 渲染那一節（0029、0030 那幾行之後）加一行索引；驗收 `npx vitest run tests/AdrIndex.test.ts tests/DocDrift.test.ts`。草稿裡的數值與描述要照實作結果修正。

## 精確中斷點
- 未提交：`tools/ui-e2e/vfx-strip.mjs`（Q3 用，已寫完、`node --check` 過、還沒實跑）：加了 `--lit`（網址帶 `lit=1` 並確認 `__LIGHTING__` 是 active，否則失敗）、`--lighting '<json>'`（在頁面裡深層合併覆寫 `LIGHTING`，例：`'{"PART_LIGHT":{"MAX":0}}'`）、`--out <dir>`（輸出到 `tools/ui-e2e/out/<dir>/`，預設 `vfx-strip`）；`strips.json` 多記 `lit`、`lighting`。和 Q2/Q3 一起提交。
- 未追蹤：`.agent/`（交接檔，不進版控）。
- **Q2 還沒動手**（原始碼一行都還沒改）。已定的設計：
  1. `engine/renderers/vfxparts/PartSpec.ts` 加 `partLight(n)`：唯一定義「仿光效」＝ `kind === 'glow' && !hard && partBlend(n) === 'lighter'`，回 `{ radius: n.radius, color }`；color ＝ 色階 `VFX_RAMPS[n.ramp].main` 用既有的 `hexToRgbChannels`（`data/ui/tokens.ts`）拆成 0～1 三值，不線性化（和 `UNIT_LIGHT.COLOR` 同一種寫法），不新增第三份 hex 解析（`TerrainLoopAtlas.parseHex` 與 tokens 已重複一份，是既有耦合，回報裡列出、不處理）。
  2. `VFXPartStore.ts`：`PartSprite` 加 `light: PartLight | null`（bake 時用 `partLight(n)` 算）。`drawPart` 是唯一決定點：`sprite.light && (opts.blend ?? sprite.blend) === 'lighter'` 時問 `getPartLightSink()?.roleOf(ctx.canvas)`：`'world'` → `ctx.getTransform()` 算裝置座標與裝置半徑（`light.radius * scale * hypot(m.a, m.b)`），`sink.addPartLight(...)` 成功就只畫縮小核心（`LIGHTING.PART_LIGHT.CORE_SCALE`，0＝不畫）後 return，失敗（滿了）照舊貼圖；`'mask'` → `sink.takeMaskLight()` 為真時同樣只畫核心、不登記，為假照舊貼圖；`null` → 照舊。貼地零件＝`opts.scaleY` 有給且不是 1。強度乘 `additiveGain`。
  3. 新檔 `engine/renderers/lighting/PartLightSink.ts`（進入點裡，很小）：介面 `PartLightSink { roleOf(canvas); addPartLight(devX, devY, devRadius, ground, color, strength): boolean; takeMaskLight(): boolean }`＋`setPartLightSink`／`getPartLightSink`。`LightingPass` 仍延後載入。
  4. `LightingPass.ts`：建構時 `setPartLightSink(this)`；`beginWorld` 清零 `partCount`／`partSinceTag`／`maskQuota`；`roleOf`：`this.world` → world、`this.glowCtx.canvas` → mask；`addPartLight` 存裝置座標到暫存陣列（上限 `PART_LIGHT.MAX`），`partSinceTag++`；`tag()` 一開頭 `maskQuota = partSinceTag; partSinceTag = 0`（遮罩重畫同一個 op 時一一對應，不重複登記）；`present` 用 `cam`（`worldCtx.getTransform()`）換成世界座標：`wx=(devX−cam.e)/cam.a`、`wy=(devY−cam.f)/cam.d`、`z = ground ? HEIGHT_GROUND : HEIGHT_AIR`、地面 y ＝`(wy+z)*GROUND_PER_SCREEN_Y`、範圍＝`devR/cam.a*RANGE_PER_RADIUS`、顏色×strength×INTENSITY；用另一個 program `lightFrag(PART_LIGHT.SHADOW_STEPS)`（0＝不帶投影）在單位光之後加法畫進 `tLight`（uniforms 同單位光，`uKnee`／`uObstacleLight` 用 PART_LIGHT 的）。instance 緩衝在 `createResources` 已是 max(light, caster) 位元組（caster 256 盞），PART_LIGHT.MAX ≤ 256 就夠。單位光維持 `MAX_LIGHTS`，零件另算，單位不會被擠掉（派工單寫「MAX_LIGHTS、單位優先」，這樣分開算是滿足它的做法，回報裡說明）。
  5. `constants/lighting.ts` 加 `PART_LIGHT { MAX: 64, RANGE_PER_RADIUS, INTENSITY, HEIGHT_AIR, HEIGHT_GROUND, KNEE, ON_OBSTACLE, SHADOW_STEPS: 0, CORE_SCALE }`（初值草擬 2.5／3／30／6／0.15／0.45／0.35，要看畫面調一次就停）；`tests/constants-snapshot.json` 的 `LIGHTING` 同步加這一段（`tests/ConstantsBarrel.test.ts` 比對）。
  6. 同一個 commit 更新 `engine/renderers/RenderSpec.ts` §1 尾段（打光通道那段加一句：打光開啟時柔邊加法 glow 由 drawPart 改登記成光）與 `LightingPass.ts`、`VFXPartStore.ts` 的檔頭。不改任何座標、高度、排序鍵。
  7. 加一個單元測試（例：`tests/PartLight.test.ts`）：`partLight` 只對柔邊加法 glow 回值；`drawPart` 在假 sink 的 world／mask／null 三種角色下的行為。
  8. `tools/ui-e2e/lit-cost.mjs` 加一個做法量「光暈改成光」開關差：`part_light_off`（在頁面裡把 `LIGHTING.PART_LIGHT.MAX` 設 0＝全部照舊貼圖＝main 行為）對 `full`。
- 之後：Q2 驗收（`perf:guard` 保真六張要等於 main：VOID 0.296、FOREST 0.659、ICE 0.302、MAGMA 0.614、DESERT 0.500、battle_frozen 0.177；`perf:lit-cost --repeat 2 --only direct,part_light_off,full_again` 的 full−direct 不變大）→ Q3 對照板（`perf:vfx-strip --lit --skill sb_a1 --skill rb_u1 --skill wb_a1 --skill <三招光暈最重的奧義> --skill <一個投射物技>`，三個版本：`--lighting '{"PART_LIGHT":{"MAX":0}}' --out c2-before`、`'{"PART_LIGHT":{"CORE_SCALE":0}}' --out c2-light`、預設 `--out c2-core`；用 PIL 並排成 `tools/ui-e2e/out/c2-boards/`，每格標招式與版本，附清單；另拍 `npm run perf:lit -- --walk 60`）→ Q4 落地 → WORKLOG §2 DU → 閘門（lint、test、build、knip、runtime-smoke、perf:guard、e2e:ui）→ 回報。光暈最重的奧義：先 grep `data/vfx` 的 `kind: 'glow'` 次數找。

## 已驗證的死路清單
- 第二批的等價小優化都在雜訊內（texSubImage2D、遮罩延後重畫、地塊遮罩先畫、鋪設不切混合模式、合併遮罩、不翻轉、鋪設改 WebGL 畫），C3、C4 不做（開案書 §4.2）。
- `perf:lit-cost` 的第一個頁面固定慢 0.3～1 ms：一律用工具預設的暖身頁、`--repeat 2`、`full_again` 對照；只比同一次執行裡的差。這台機器今天 `direct` 5.6～5.9 ms（使用者的 Chrome 佔顯示卡約 14%，不是我們的行程，不要結束它）。
- 量測或 e2e 在跑時不要改原始碼（vite HMR）；子代理跑 build／e2e 時主席只讀碼。
- GPU 計時查詢量到的 `present` 時間混了 2D 點陣化的等待，不能當著色器成本。
- Q1 用 `React.lazy` 不是必要的：真正吃進入點的是 primitives 統一匯出檔被整包帶入。

## 給下一棒的唯一啟動指令
讀 `.agent/handoffs/session-009.md` 與 `docs/plans/lighting-cost.md` §9，在 `C:\Git\Group-Battler-FFT-Final` 分支 `perf/lighting-cost-2` 從「精確中斷點」的 Q2 第 1 步開始做（先讀 `AGENTS.md`、`engine/renderers/RenderSpec.ts` 與要改的檔頭），做完 Q2～Q4 照 §9 回報給原工作階段。
