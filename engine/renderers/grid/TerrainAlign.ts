// ╔══════════════════════════════════════════════════════════╗
// ║ TerrainAlign — 2.5D 地塊對齊 3D 的唯一判斷點（階段 4）    ║
// ║ 職責：旗標（TERRAIN_ALIGN.QUERY_KEY）開時，地塊主題色讀  ║
// ║   data/terrain/biomePalette（3D 取樣）、曝光讀           ║
// ║   TERRAIN_ALIGN.exposure；關時照舊讀 TERRAIN_THEMES 與    ║
// ║   TERRAIN_SKIN.exposure。各繪製處不自己判斷旗標。         ║
// ║   開時另外：貼圖只留中性明暗細節、主題色與天空乘 2.5D 打光 ║
// ║   補償（TERRAIN_ALIGN.lightGain／skyGain）、背景拿掉 2.5D  ║
// ║   遠景與暗角、預警格換色、畫島外小浮島（AlignedIslets）。  ║
// ║ [ARCH] 旗標在載入時讀一次（換旗標要重載），快取鍵不必含它。║
// ╚══════════════════════════════════════════════════════════╝
import { TERRAIN_ALIGN, TERRAIN_SKIN, TERRAIN_THEMES, type TerrainTheme } from '../../../constants';
import type { SceneTheme } from '../../../types';
import type { GameEngine } from '../../game';
import { BIOME_PALETTE, paletteHex, type BiomeKey } from '../../../data/terrain/biomePalette';

const aligned = typeof location !== 'undefined'
    && new URLSearchParams(location.search).get(TERRAIN_ALIGN.QUERY_KEY) === TERRAIN_ALIGN.QUERY_ON;

const alignedThemes = new Map<string, TerrainTheme>();
const alignedScenes = new Map<SceneTheme, SceneTheme>();
const NO_GAIN: readonly [number, number, number] = [1, 1, 1];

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
        const gain = TERRAIN_ALIGN.lightGain[type] ?? NO_GAIN;
        const c = (rgb: readonly [number, number, number]) => paletteHex([rgb[0] * gain[0], rgb[1] * gain[1], rgb[2] * gain[2]]);
        theme = { top: c(p.top), sideLight: c(p.sideLit), sideDark: c(p.sideDark), rim: c(p.rim), detail: legacy.detail };
        alignedThemes.set(type, theme);
    }
    return theme;
}

/** 頂面／側面貼圖要不要用中性細節版（去色、平均中灰；顏色全由主題色決定） */
export function terrainDetailNeutralOf(type: string): boolean {
    return aligned && type in BIOME_PALETTE;
}

/**
 * 背景用的場景：對齊時天空三段色（上緣、霧、地平線）換成色表的 3D 夜空（skyTop、skyMid、skyMid），其餘欄位照舊。
 * 回傳同一個物件（換場景才換），背景快取照 scene.id 判斷不受影響。
 */
export function backdropSceneOf(scene: SceneTheme): SceneTheme {
    if (!aligned || !(scene.textureType in BIOME_PALETTE)) return scene;
    let out = alignedScenes.get(scene);
    if (!out) {
        const p = BIOME_PALETTE[scene.textureType as BiomeKey];
        const g = TERRAIN_ALIGN.skyGain[scene.textureType] ?? NO_GAIN;
        const c = (rgb: readonly [number, number, number]) => paletteHex([rgb[0] * g[0], rgb[1] * g[1], rgb[2] * g[2]]);
        out = { ...scene, background: c(p.skyTop), fogColor: c(p.skyMid), horizon: c(p.skyMid) };
        alignedScenes.set(scene, out);
    }
    return out;
}

/** 背景要不要拿掉 2.5D 專有的遠景（透視格線、山／沙丘剪影、地平線接縫、暗角）：3D 的天空只有漸層與浮島 */
export function backdropPlainOf(type: string): boolean {
    return aligned && type in BIOME_PALETTE;
}

/** 2.5D 預警格（縮圈紅格）的外觀：對齊時蓋上 TERRAIN_ALIGN.warning（2.5D 打光後對上 3D 的暗紅） */
export function warningLookOf<T extends object>(base: T): T {
    return aligned ? { ...base, ...TERRAIN_ALIGN.warning } : base;
}

/** 島外小浮島（AlignedIslets，位置照 3D 的島緣佈景）畫不畫 */
export function setDressAlignedOf(type: string): boolean {
    return aligned && type in BIOME_PALETTE;
}

type IsletsModule = typeof import('./AlignedIslets');
let isletsModule: IsletsModule | null = null;
let isletsLoading = false;

/** 島外小浮島：旗標開才動態載入 AlignedIslets（不進 2.5D 入口），載入前那幾幀不畫 */
export function drawAlignedIslets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (!setDressAlignedOf(engine.currentScene.textureType)) return;
    if (isletsModule) { isletsModule.alignedIslets.draw(ctx, engine); return; }
    if (isletsLoading) return;
    isletsLoading = true;
    void import('./AlignedIslets').then((m) => { isletsModule = m; });
}

/** 這個地形地塊烘焙時的曝光倍率 */
export function terrainExposureOf(type: string): number {
    // 對齊時亮度已由主題色的 lightGain 校好，不再乘舊的群系曝光
    if (aligned && type in BIOME_PALETTE) return 1;
    return TERRAIN_SKIN.exposure[type as keyof typeof TERRAIN_SKIN.exposure] ?? 1;
}
