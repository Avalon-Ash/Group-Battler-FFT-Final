# 0033 打光的特效亮部保色相

狀態：採用
日期：2026-11-29

## 背景

0029 的打光通道在合成時對整張畫面做同一條逐通道 filmic 色調映射。打光常開（0030）之後，C 線重看技能特效（`docs/archive/plans/vfx-relook.md` §2）：盲評兩位都偏好打光關的有 6 招，打光讓特效亮區變大 13～86%、命中時亮區的彩度掉（`rb_u1` 50.9 → 28.9），評審說「奶白平塗」；泛光、特效增益、分色、覆蓋率這些常數都調不回色相。
A 線量到原因在合成：特效像素的線性值（畫出來的顏色 × `EMISSIVE_GAIN` × 曝光，約 1.5 倍）逐通道過 filmic，飽和亮色的低通道被抬、高通道被壓，就變成奶白；著色那一步的降彩（`envChroma`）與部分覆蓋率只占小部分（WORKLOG §2 EB）。
使用者 2026-11-28 授權「新製程需求和舊 ADR 衝突時主代理直接決定」。

## 決定

- 部分修訂 0029「色調映射」那一條：整張畫面不再只有一條曲線。著色器把特效權重（特效遮罩覆蓋率 × `GLOW_COVERAGE`，和受光混合用的同一個值）寫進 HDR 貼圖的 alpha；合成時權重 0 的像素照舊（逐通道 filmic＋分色，位元相同），權重大於 0 的像素依權重混入特效的曲線。
- 特效的曲線：先乘 `FX_TONE.EXPOSURE ÷（EMISSIVE_GAIN × 群系曝光）`；映射後的最大通道低於 `FX_TONE.HUE_FROM` 時和環境同一條曲線（暗部與中間調的彩度照舊），在 `HUE_FROM`～`HUE_TO` 之間逐步換成「最大通道走 filmic、三通道同比例縮放」的保色相版本。數值只在 `constants/lighting.ts` 的 `LIGHTING.FX_TONE`。
- 泛光、特效餘光、受光與覆蓋率的算法不變；只改合成。打光關閉時的 Canvas 2D 路徑不受影響。

## 放棄的做法

- 特效整段走保色相、亮度回到畫出來的顏色（`FX_TONE.EXPOSURE 1`，肩部從 0.8 起）：亮區面積與彩度數字最好，但一位評審判 `sb_u1`、`mb_u1` 比改版前差（白核變大、紫色地塊少了暗部的彩度），原因是保色相的線性縮放沒有 filmic 暗部對彩度的加強。
- 只降 `EMISSIVE_GAIN`（規格的暫解）：亮區縮 4～15%，色相不回來（vfx-relook §2.4）。
- 只拿掉著色時對半覆蓋特效的降彩、或放大覆蓋率給色調映射用：效果在雜訊附近（WORKLOG §2 EB 的對照）。
- 整張畫面改成保色相映射：環境與單位的外觀會整體改變，沒有需要。
- 不把 0029 整份標成已取代：0029 的其他各條（Canvas 2D 畫世界、全螢幕通道、預烘焙零件）都仍有效。

## 後果

- 特效亮部保有冰青、金、紫的色相；中間調亮度與改版前相同，所以亮區面積只比改版前小，不保證回到打光關的水準（規格 S5 的亮區門檻沒有全過，WORKLOG §2 EB 有逐招數字）。
- 改 `EMISSIVE_GAIN` 或群系曝光時，特效的亮度不跟著變（已除掉）；要調特效亮度改 `FX_TONE.EXPOSURE`。
- HDR 貼圖的 alpha 從此有意義（特效權重），之後的通道不能把它當成常數 1。
- 單位頭部發白（規格 S6）不是特效造成的，本決定不處理（WORKLOG §2 EB）。

## 證據

- `docs/archive/plans/vfx-relook.md` §2.2、§2.4、§5 S5
- `docs/archive/WORKLOG.md` §2 EB
- `engine/renderers/lighting/shaders.ts`
- `engine/renderers/lighting/LightingPass.ts`
- `constants/lighting.ts`
- `docs/adr/0029-webgl-lighting-pass-over-canvas2d.md`
