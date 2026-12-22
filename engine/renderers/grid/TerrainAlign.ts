// ╔══════════════════════════════════════════════════════════╗
// ║ TerrainAlign — 地塊主題色、預警格等的查表                  ║
// ║ 職責：以前在這裡切換 2.5D 對齊版（alignRuntime）；網頁只剩 ║
// ║   3D，對齊版不再載入，一律回預設值。等著和 2.5D 的地塊、   ║
// ║   背景一起刪掉（terrainThemeOf 的查表先搬走）。            ║
// ╚══════════════════════════════════════════════════════════╝
import { TERRAIN_SKIN, TERRAIN_THEMES, type TerrainTheme } from '../../../constants';
import type { SceneTheme } from '../../../types';
import type { GameEngine } from '../../game';
import { getTerrainAmbience } from '../../../data/vfx/terrainAmbience';

/** 這個地形的地塊主題色 */
export function terrainThemeOf(type: string): TerrainTheme {
    return TERRAIN_THEMES[type] ?? TERRAIN_THEMES.VOID;
}

/** 頂面／側面貼圖要不要用去色版（顏色全由主題色決定） */
export function terrainDetailNeutralOf(_type: string): boolean {
    return false;
}

/** 這個地形地塊烘焙時的曝光倍率 */
export function terrainExposureOf(type: string): number {
    return TERRAIN_SKIN.exposure[type as keyof typeof TERRAIN_SKIN.exposure] ?? 1;
}

/** 地形氛圍（地表細節、裝飾、崖邊垂草、對齊版岩殼） */
export function terrainAmbienceOf(type: string): ReturnType<typeof import('./alignRuntime').ambienceOf> | undefined {
    return getTerrainAmbience(type);
}

/** 2.5D 打光的環境光降彩；null＝照打光表原值 */
export function terrainEnvChromaOf(_type: string): number | null {
    return null;
}

/** 頂面輪廓線（格線）的寬與不透明度；null＝照舊（TERRAIN_DRAW.TEXTURED_RIM_WIDTH 與 TERRAIN_SKIN.edge） */
export function terrainRimStyleOf(_type: string): { readonly width: number; readonly alpha: number } | null {
    return null;
}

/** 背景用的場景 */
export function backdropSceneOf(scene: SceneTheme): SceneTheme {
    return scene;
}

/** 背景要不要拿掉 2.5D 專有的遠景（透視格線、山／沙丘剪影、地平線接縫、暗角）：3D 的天空只有漸層與浮島 */
export function backdropPlainOf(_type: string): boolean {
    return false;
}

/** 預警格（縮圈紅格）的外觀 */
export function warningLookOf<T extends object>(base: T, _type: string): T {
    return base;
}

/** 島外小浮島（位置照 3D 的島緣佈景） */
export function drawAlignedIslets(_ctx: CanvasRenderingContext2D, _engine: GameEngine): void {}
