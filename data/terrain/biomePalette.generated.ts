// 產生檔，不要手改。來源：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots 報告（?r3d=1&light=0，只有地塊）。
// 產生時的提交 2536dea9；群系表雜湊見 BIOME_PALETTE_SOURCE_HASH（tests/BiomePalette 比對）。
import type { BiomeKey, BiomeScreenPalette } from './biomePalette';

export const BIOME_PALETTE_SOURCE_HASH = 'a39a1dc4';

export const BIOME_PALETTE_GENERATED: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
    VOID: { top: [88, 68, 101], sideLit: [75, 46, 82], sideDark: [26, 22, 61], rim: [135, 129, 172], skyTop: [2, 2, 4], skyMid: [5, 5, 18], obstacle: [81, 47, 80] },
    FOREST: { top: [95, 79, 35], sideLit: [81, 72, 27], sideDark: [58, 39, 24], rim: [154, 154, 106], skyTop: [1, 11, 34], skyMid: [1, 18, 44], obstacle: [79, 64, 26] },
    ICE: { top: [71, 82, 111], sideLit: [71, 81, 109], sideDark: [29, 46, 83], rim: [108, 124, 159], skyTop: [7, 9, 14], skyMid: [12, 16, 23], obstacle: [180, 190, 197] },
    MAGMA: { top: [55, 29, 25], sideLit: [57, 21, 16], sideDark: [28, 12, 14], rim: [160, 134, 126], skyTop: [2, 1, 12], skyMid: [5, 3, 18], obstacle: [63, 30, 29] },
    DESERT: { top: [118, 83, 52], sideLit: [119, 70, 31], sideDark: [61, 42, 25], rim: [183, 159, 126], skyTop: [0, 18, 54], skyMid: [0, 28, 71], obstacle: [134, 91, 57] },
};
