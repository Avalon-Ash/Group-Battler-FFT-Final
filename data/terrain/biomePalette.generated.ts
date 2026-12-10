// 產生檔，不要手改。來源：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots 報告（?r3d=1&light=0，只有地塊；頂面色 top 取自地被開著的那一趟）。
// 產生時的提交 e1002d44；群系表雜湊見 BIOME_PALETTE_SOURCE_HASH（tests/BiomePalette 比對）。
import type { BiomeKey, BiomeScreenPalette } from './biomePalette';

export const BIOME_PALETTE_SOURCE_HASH = 'a39a1dc4';

export const BIOME_PALETTE_GENERATED: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
    VOID: { top: [75, 57, 91], sideLit: [91, 60, 97], sideDark: [26, 22, 60], rim: [133, 128, 171], skyTop: [2, 2, 4], skyMid: [5, 5, 18], obstacle: [83, 48, 82] },
    FOREST: { top: [76, 71, 21], sideLit: [79, 65, 26], sideDark: [59, 39, 24], rim: [157, 155, 106], skyTop: [1, 11, 34], skyMid: [1, 18, 44], obstacle: [140, 141, 63] },
    ICE: { top: [78, 90, 122], sideLit: [66, 77, 107], sideDark: [29, 46, 82], rim: [112, 129, 164], skyTop: [7, 9, 14], skyMid: [12, 16, 23], obstacle: [171, 181, 191] },
    MAGMA: { top: [51, 25, 16], sideLit: [57, 22, 16], sideDark: [28, 12, 14], rim: [160, 133, 126], skyTop: [2, 1, 12], skyMid: [5, 3, 18], obstacle: [67, 32, 32] },
    DESERT: { top: [130, 93, 54], sideLit: [120, 70, 31], sideDark: [61, 42, 25], rim: [181, 158, 126], skyTop: [0, 18, 54], skyMid: [0, 28, 71], obstacle: [104, 64, 36] },
};
