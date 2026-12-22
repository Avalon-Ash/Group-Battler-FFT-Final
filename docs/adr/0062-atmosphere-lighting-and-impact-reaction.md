# 0062 3D 的天空、大氣、打光與命中時的場景反應

狀態：採用
日期：2026-12-22

## 背景

使用者 2026-12-22：「放手去優化所有特效 驚艷我」「如果合約的枷鎖有阻礙畫面優化你不要被阻擋」「整個視覺管線你都能優化 場景 單位 打光都能改 未來還要重新捏單位 地形」。
查到的現況：3D 即時奧義不發光、亮度截在 1（泛光亮不起來）、命中沒有場景反應；背景是一片單色，五個地形都是中間亮四周黑。

## 決定

1. 只改「換模型也留得住」的層：天空、大氣、主光、調色、特效。單位與地形的模型這次不動。
2. 天空（`scene/Backdrop3D`、`R3D_SKY`）：每個地形自己的雲海與天色，畫在不透明物件之後。取消「背景一律冷色」與背景亮度上限。
3. 大氣（`backend/AtmosphereEffect`）：從深度算環境遮蔽與高度霧，不管東西是誰畫的。和其他後製併在同一步、排在移軸景深之後（景深會換掉整個顏色；另開一步在內顯上多 11 ms）。
4. 主光比環境光強得多（`R3D_LIGHT_MOOD.LOW`）；角色的受光收到同一個水準（`setUnitExposure`），不跟著地形過曝。
5. 最後一步調色（`backend/GradeEffect`、`R3D_GRADE`）：冷影、暖亮、飽和、暗角。
6. 命中時場景有反應：`presentation/vfx/ImpactStore` 記每一下（位置、力道、方向、顏色），`render3d/fx/ImpactFx` 噴火花、碎石、塵與餘燼（一次繪製，有深度、會落地），把閃光交給事件光；`backend/ShockwaveEffect` 做折射衝擊波。奧義詠唱時能量往施法者收。
7. 即時特效發光（顏色取配方主色），核心在命中那一刻超過 1。加法材質的混合改成「越亮越蓋住後面」，多層疊起來不會爆白。
8. 3D 不再畫 2D 的命中破片；2.5D 照舊。

## 放棄的做法

- 逐色頻的濾色混合：來源超過 1 會把底扣成負的，核心就不能發亮。
- 命中閃光照亮整片場景：第一版像突然變白天，特效反而不突出。
- 特效名單各自掛光與粒子：改成從傷害事件統一觸發，新招不用另外接。

## 後果

- 內顯 1600×900、16 人混戰每幀約 41 → 45 ms；獨顯不是瓶頸；觸控裝置降低遮蔽取樣、雲的層數與粒子數。手機實機沒量。
- 2.5D 不變。3D 群系表改了，2.5D 的對齊色表照 ADR 0051 的 `BIOME_PALETTE_TUNING` 暫不重取；單位與地形重捏完再一起收。

## 證據

- `engine/render3d/scene/Backdrop3D.ts`、`engine/render3d/scene/backdropShader.ts`
- `engine/render3d/backend/AtmosphereEffect.ts`、`engine/render3d/backend/GradeEffect.ts`、`engine/render3d/backend/ShockwaveEffect.ts`
- `engine/render3d/fx/ImpactFx.ts`、`engine/render3d/fx/LiveUlts.ts`、`data/vfx/impact_fx.ts`
- `engine/presentation/vfx/ImpactStore.ts`
- `tests/ImpactStore.test.ts`、`tests/Backdrop3D.test.ts`
