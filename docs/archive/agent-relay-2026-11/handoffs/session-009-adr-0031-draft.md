# 0031 打光開啟時仿光效零件改成光

狀態：提議
日期：2026-11-28

## 背景

0029 接手自 0001 的一條：特效一律走預烘焙零件。打光通道常開（0030）之後，用得最多的仿光效零件（柔邊、加法的 `glow`）仍是一張蓋在畫面上的漸層貼圖：照不到地面與旁邊的單位，打光時還要再畫一次進特效遮罩。
`npm run perf:lit-cost` 量到桌機上多 64 盞點光 +0.16 ms、多 64 張光暈貼圖 +0.72 ms（`docs/plans/lighting-cost.md` §5.1，WORKLOG §2 DT）。使用者 11-28 要的方向是「仿光效特效全面改光效通道」「現代化」。

## 決定

- 只在打光開啟時改變做法：柔邊、加法的 `glow` 零件不再貼圖，改登記成一盞不帶投影的點光（照到地面與單位），另保留一個縮小的發光核心（`LIGHTING.PART_LIGHT.CORE_SCALE`，0＝只有光）。打光關閉、WebGL2 拿不到、context 遺失期間照舊貼圖，保真基準不動。
- 「哪些零件是仿光效」只定義在 `engine/renderers/vfxparts/PartSpec.ts` 的 `partLight`；「這個零件這一幀是貼圖還是光」只在 `drawPart`（`engine/renderers/vfxparts/VFXPartStore.ts`）決定，依它畫在哪張畫布：世界畫布登記成光、特效遮罩照世界那一趟的決定、其他畫布照舊。各 painter 不判斷打光狀態，特效資料（`data/vfx/**`）不改。
- 光的數量另有上限（`LIGHTING.PART_LIGHT.MAX`），和單位的光分開算，單位的光不會被擠掉；排不進去的零件照舊貼圖。光的顏色取零件色階的 main，不另定一張表；範圍與強度由零件半徑與透明度換算，數值在 `constants/lighting.ts`。
- 登記口在 `engine/renderers/lighting/PartLightSink.ts`，`LightingPass` 仍延後載入（ADR 0029 的進入點邊界不變）。

## 放棄的做法

- 每個光暈一盞帶投影的點光：P4 在桌機上分不出帶不帶投影，但投影是每像素 16 次取樣，推論手機上較貴；先用不帶投影。
- 只靠特效餘光（`LIGHTING.GLOW_LIGHT`）：延遲一幀、沒有位置與衰減，取代不了光暈。
- 逐招改特效資料：改成依零件種類全域生效，不需要動資料。

## 後果

- 空中一團亮的光暈會變成照到東西的光；可讀性靠泛光、受光與縮小核心，外觀定調由原工作階段看對照板決定（`tools/ui-e2e/out/c2-boards/`）。
- 鋪設平面（法陣）裡的 `glow` 零件畫在離屏平面上，仍是貼圖。
- 打光開啟時的畫面沒有保真基準（同 0029）。手機上每盞光的成本還沒量（C6）。
- 上限附近同一個零件可能這一幀是光、下一幀是貼圖；看到閃爍再處理。

## 證據

- `docs/plans/lighting-cost.md` §5.1、§9
- `docs/WORKLOG.md` §2 DT、DU
- `engine/renderers/vfxparts/PartSpec.ts`
- `engine/renderers/vfxparts/VFXPartStore.ts`
- `engine/renderers/lighting/PartLightSink.ts`
- `engine/renderers/lighting/LightingPass.ts`
- `constants/lighting.ts`
