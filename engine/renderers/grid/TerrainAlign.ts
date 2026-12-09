// ╔══════════════════════════════════════════════════════════╗
// ║ TerrainAlign — 2.5D 地塊對齊 3D 的唯一判斷點（階段 4）    ║
// ║ 職責：旗標（TERRAIN_ALIGN.QUERY_KEY）開時，地塊主題色讀  ║
// ║   data/terrain/biomePalette（3D 取樣）、曝光讀           ║
// ║   TERRAIN_ALIGN.exposure；關時照舊讀 TERRAIN_THEMES 與    ║
// ║   TERRAIN_SKIN.exposure。各繪製處不自己判斷旗標。         ║
// ║ [ARCH] 旗標在載入時讀一次（換旗標要重載），快取鍵不必含它。║
// ╚══════════════════════════════════════════════════════════╝
import { TERRAIN_ALIGN, TERRAIN_SKIN, TERRAIN_THEMES, type TerrainTheme } from '../../../constants';
import { BIOME_PALETTE, paletteHex, type BiomeKey } from '../../../data/terrain/biomePalette';

const aligned = typeof location !== 'undefined'
    && new URLSearchParams(location.search).get(TERRAIN_ALIGN.QUERY_KEY) === TERRAIN_ALIGN.QUERY_ON;

const alignedThemes = new Map<string, TerrainTheme>();

export function isTerrainAligned(): boolean {
    return aligned;
}

/** 這個地形的地塊主題色 */
export function terrainThemeOf(type: string): TerrainTheme {
    const legacy = TERRAIN_THEMES[type] ?? TERRAIN_THEMES.VOID;
    if (!aligned || !(type in BIOME_PALETTE)) return legacy;
    let theme = alignedThemes.get(type);
    if (!theme) {
        const p = BIOME_PALETTE[type as BiomeKey];
        theme = { top: paletteHex(p.top), sideLight: paletteHex(p.sideLit), sideDark: paletteHex(p.sideDark), rim: paletteHex(p.rim), detail: legacy.detail };
        alignedThemes.set(type, theme);
    }
    return theme;
}

/** 這個地形地塊烘焙時的曝光倍率 */
export function terrainExposureOf(type: string): number {
    return (aligned ? TERRAIN_ALIGN.exposure[type] : TERRAIN_SKIN.exposure[type as keyof typeof TERRAIN_SKIN.exposure]) ?? 1;
}
