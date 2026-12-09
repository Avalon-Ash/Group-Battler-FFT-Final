// 產生檔，不要手改。來源：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots 報告（?r3d=1&light=0，只有地塊）。
// 產生時的提交 a791ab8d；群系表雜湊見 BIOME_PALETTE_SOURCE_HASH（tests/BiomePalette 比對）。
import type { BiomeKey, BiomeScreenPalette } from './biomePalette';

export const BIOME_PALETTE_SOURCE_HASH = '43fc77ac';

export const BIOME_PALETTE_GENERATED: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
    VOID: { top: [61, 49, 79], sideLit: [39, 28, 49], sideDark: [15, 15, 32], rim: [99, 93, 147], skyTop: [2, 2, 4], skyMid: [5, 5, 18] },
    FOREST: { top: [65, 62, 29], sideLit: [67, 38, 24], sideDark: [12, 28, 22], rim: [124, 125, 82], skyTop: [1, 11, 34], skyMid: [1, 18, 44] },
    ICE: { top: [62, 73, 103], sideLit: [53, 60, 81], sideDark: [11, 22, 46], rim: [126, 142, 176], skyTop: [7, 9, 14], skyMid: [12, 16, 23] },
    MAGMA: { top: [41, 22, 21], sideLit: [58, 17, 19], sideDark: [28, 12, 18], rim: [168, 138, 128], skyTop: [2, 1, 12], skyMid: [5, 3, 18] },
    DESERT: { top: [111, 77, 56], sideLit: [77, 44, 21], sideDark: [39, 24, 18], rim: [155, 125, 104], skyTop: [0, 18, 54], skyMid: [0, 28, 71] },
};
