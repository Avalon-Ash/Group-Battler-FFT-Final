// ╔══════════════════════════════════════════════════════════╗
// ║ biomePalette — 2.5D 對齊外觀（align25）的畫面色表         ║
// ║ 職責：2.5D 五個地形的底色、側面、格線、背景、障礙物色。   ║
// ║ [ARCH] 正本就是這張表，不再跟 3D 群系表同步（ADR 0064）：║
// ║   數值是 2026-12-15 前從 3D 取樣來的，之後 3D 的天空改成 ║
// ║   雲海、有大氣，取成單一底色會變成大片亮色。              ║
// ║   改這張表＝改 2.5D 畫面，要照 rebaseline-fidelity 重錄。║
// ╚══════════════════════════════════════════════════════════╝

import type { SceneTheme } from '../../types';

/** 一個地形在 3D 畫面上的顏色（sRGB 0～255 取整） */
export interface BiomeScreenPalette {
    /** 沒被擋、不在影子裡的頂面中心平均色 */
    top: readonly [number, number, number];
    /** 朝光的外側面 */
    sideLit: readonly [number, number, number];
    /** 背光的外側面 */
    sideDark: readonly [number, number, number];
    /** 格線（頂面外緣一圈） */
    rim: readonly [number, number, number];
    /** 背景：畫面上緣兩角 */
    skyTop: readonly [number, number, number];
    /** 背景：左右兩側中段 */
    skyMid: readonly [number, number, number];
    /** 障礙物模型本體（同鏡位開模型再拍一次，變了又沒變暗的像素中位數；2.5D 對齊染障礙物精靈用） */
    obstacle: readonly [number, number, number];
}

export type BiomeKey = SceneTheme['textureType'];

export const BIOME_PALETTE: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
    VOID: { top: [75, 57, 91], sideLit: [91, 60, 97], sideDark: [26, 22, 60], rim: [133, 128, 171], skyTop: [2, 2, 4], skyMid: [5, 5, 18], obstacle: [83, 48, 82] },
    FOREST: { top: [76, 71, 21], sideLit: [79, 65, 26], sideDark: [59, 39, 24], rim: [157, 155, 106], skyTop: [1, 11, 34], skyMid: [1, 18, 44], obstacle: [140, 141, 63] },
    ICE: { top: [78, 90, 122], sideLit: [66, 77, 107], sideDark: [29, 46, 82], rim: [112, 129, 164], skyTop: [7, 9, 14], skyMid: [12, 16, 23], obstacle: [171, 181, 191] },
    MAGMA: { top: [51, 25, 16], sideLit: [57, 22, 16], sideDark: [28, 12, 14], rim: [160, 133, 126], skyTop: [2, 1, 12], skyMid: [5, 3, 18], obstacle: [67, 32, 32] },
    DESERT: { top: [130, 93, 54], sideLit: [120, 70, 31], sideDark: [61, 42, 25], rim: [181, 158, 126], skyTop: [0, 18, 54], skyMid: [0, 28, 71], obstacle: [104, 64, 36] },
};

/** '#rrggbb' */
export function paletteHex([r, g, b]: readonly [number, number, number]): string {
    return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}
