// ╔══════════════════════════════════════════════════════════╗
// ║ biomePalette — 2.5D 對齊 3D 用的畫面色表（階段 4 包 0）   ║
// ║ 職責：把 3D（?r3d=1&light=0，只有地塊）拍出來的畫面色交  ║
// ║   給 2.5D 讀。正本是 3D 的群系表（R3D_BIOMES、           ║
// ║   R3D_BACKDROP_COLORS）；這裡不定義顏色，只轉出生成檔。   ║
// ║ 上游：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots   ║
// ║   報告寫 biomePalette.generated.ts。                     ║
// ║ [ARCH] 生成檔記著產生時群系表的雜湊；群系表改了沒重跑， ║
// ║   tests/BiomePalette 就紅（重跑 npm run r3d:shots 再跑   ║
// ║   產生器）。開案書 docs/plans/stage4-25d-align.md §4。    ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_BACKDROP_COLORS, R3D_BIOMES } from '../../constants/render3d';
import type { SceneTheme } from '../../types';
import { BIOME_PALETTE_GENERATED, BIOME_PALETTE_SOURCE_HASH } from './biomePalette.generated';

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
}

export type BiomeKey = SceneTheme['textureType'];

/** 群系表（3D 的正本）內容的雜湊：FNV-1a 32 位，輸入是兩張表的 JSON（鍵排序） */
export function biomePaletteSourceHash(): string {
    const text = JSON.stringify({ biomes: R3D_BIOMES, backdrop: R3D_BACKDROP_COLORS }, (_k, v: unknown) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
            : v);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}

export const BIOME_PALETTE: Readonly<Record<BiomeKey, BiomeScreenPalette>> = BIOME_PALETTE_GENERATED;
export { BIOME_PALETTE_SOURCE_HASH };

/** '#rrggbb' */
export function paletteHex([r, g, b]: readonly [number, number, number]): string {
    return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}
