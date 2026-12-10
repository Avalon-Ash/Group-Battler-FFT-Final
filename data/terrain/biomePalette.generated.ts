// 產生檔，不要手改。來源：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots 報告（?r3d=1&light=0，只有地塊）。
// 產生時的提交 25b2b9ff；群系表雜湊見 BIOME_PALETTE_SOURCE_HASH（tests/BiomePalette 比對）。
import type { BiomeKey, BiomeScreenPalette } from './biomePalette';

export const BIOME_PALETTE_SOURCE_HASH = 'a39a1dc4';

export const BIOME_PALETTE_GENERATED: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
    VOID: { top: [86, 66, 99], sideLit: [74, 45, 81], sideDark: [26, 22, 61], rim: [136, 130, 173], skyTop: [2, 2, 4], skyMid: [5, 5, 18], obstacle: [81, 47, 81] },
    FOREST: { top: [108, 80, 38], sideLit: [80, 67, 26], sideDark: [58, 39, 24], rim: [157, 156, 107], skyTop: [1, 11, 34], skyMid: [1, 18, 44], obstacle: [148, 149, 69] },
    ICE: { top: [66, 76, 106], sideLit: [70, 80, 111], sideDark: [29, 46, 82], rim: [108, 125, 161], skyTop: [7, 9, 14], skyMid: [12, 16, 23], obstacle: [170, 181, 191] },
    MAGMA: { top: [52, 29, 25], sideLit: [57, 22, 16], sideDark: [28, 12, 14], rim: [159, 134, 127], skyTop: [2, 1, 12], skyMid: [5, 3, 18], obstacle: [68, 33, 32] },
    DESERT: { top: [120, 84, 59], sideLit: [120, 70, 31], sideDark: [61, 42, 25], rim: [183, 159, 134], skyTop: [0, 18, 54], skyMid: [0, 28, 71], obstacle: [109, 67, 40] },
};
