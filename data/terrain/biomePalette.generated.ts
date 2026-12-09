// 產生檔，不要手改。來源：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots 報告（?r3d=1&light=0，只有地塊）。
// 產生時的提交 e58ce032；群系表雜湊見 BIOME_PALETTE_SOURCE_HASH（tests/BiomePalette 比對）。
import type { BiomeKey, BiomeScreenPalette } from './biomePalette';

export const BIOME_PALETTE_SOURCE_HASH = '43fc77ac';

export const BIOME_PALETTE_GENERATED: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
    VOID: { top: [58, 46, 74], sideLit: [39, 28, 48], sideDark: [15, 15, 32], rim: [101, 96, 155], skyTop: [2, 2, 4], skyMid: [5, 5, 18], obstacle: [82, 47, 81] },
    FOREST: { top: [65, 62, 29], sideLit: [68, 39, 24], sideDark: [12, 27, 22], rim: [128, 127, 83], skyTop: [1, 11, 34], skyMid: [1, 18, 44], obstacle: [119, 114, 49] },
    ICE: { top: [68, 79, 106], sideLit: [57, 65, 86], sideDark: [11, 22, 46], rim: [122, 139, 174], skyTop: [7, 9, 14], skyMid: [12, 16, 23], obstacle: [189, 196, 201] },
    MAGMA: { top: [38, 20, 19], sideLit: [55, 17, 19], sideDark: [28, 12, 18], rim: [172, 143, 134], skyTop: [2, 1, 12], skyMid: [5, 3, 18], obstacle: [67, 32, 31] },
    DESERT: { top: [113, 78, 59], sideLit: [78, 44, 21], sideDark: [40, 24, 18], rim: [154, 125, 105], skyTop: [0, 18, 54], skyMid: [0, 28, 71], obstacle: [146, 101, 74] },
};
