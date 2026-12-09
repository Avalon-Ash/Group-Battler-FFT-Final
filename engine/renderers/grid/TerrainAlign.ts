// ╔══════════════════════════════════════════════════════════╗
// ║ TerrainAlign — 2.5D 對齊 3D 的唯一判斷點（階段 4）        ║
// ║ 職責：旗標（TERRAIN_ALIGN.QUERY_KEY）開時動態載入          ║
// ║   alignRuntime，之後校過的地形（data/terrain/align25 的    ║
// ║   ALIGN_LIT）由它決定主題色、貼圖去色、夜空與遠景、預警格、║
// ║   地被與垂草、島外小浮島；旗標關、還沒載入、或沒校過的地形 ║
// ║   一律回傳原物件（行為不變）。各繪製處不自己判斷旗標。     ║
// ║ [ARCH] 旗標在載入時讀一次（換旗標要重載）。對齊的程式碼與 ║
// ║   參數都在動態載入的那一份，不進 2.5D 入口。               ║
// ║ [ARCH] 載入完成後主題物件換掉＝地塊重烘；背景場景 id 換掉 ║
// ║   ＝背景快取重建（alignRuntime 檔頭）。                    ║
// ╚══════════════════════════════════════════════════════════╝
import { TERRAIN_ALIGN, TERRAIN_SKIN, TERRAIN_THEMES, type TerrainTheme } from '../../../constants';
import type { SceneTheme, TerrainAmbienceEntry } from '../../../types';
import type { GameEngine } from '../../game';
import type { ObstacleSprite } from './ObstacleSpriteStore';
import { getTerrainAmbience } from '../../../data/vfx/terrainAmbience';

type Runtime = typeof import('./alignRuntime');
let rt: Runtime | null = null;

const flagged = typeof location !== 'undefined'
    && new URLSearchParams(location.search).get(TERRAIN_ALIGN.QUERY_KEY) === TERRAIN_ALIGN.QUERY_ON;
if (flagged) void import('./alignRuntime').then((m) => { rt = m; });

/** 這個地形現在走對齊版：旗標開、執行模組載好、而且這個地形校過 */
function on(type: string): boolean {
    return rt !== null && rt.isCalibrated(type);
}

/** 這個地形的地塊主題色 */
export function terrainThemeOf(type: string): TerrainTheme {
    return on(type) ? rt!.themeOf(type) : TERRAIN_THEMES[type] ?? TERRAIN_THEMES.VOID;
}

/** 頂面／側面貼圖要不要用去色版（顏色全由主題色決定） */
export function terrainDetailNeutralOf(type: string): boolean {
    return on(type);
}

/** 這個地形地塊烘焙時的曝光倍率：對齊時亮度已由主題色的打光反解校好，不再乘舊的群系曝光 */
export function terrainExposureOf(type: string): number {
    return on(type) ? 1 : TERRAIN_SKIN.exposure[type as keyof typeof TERRAIN_SKIN.exposure] ?? 1;
}

/** 地形氛圍（地表細節、裝飾、崖邊垂草） */
export function terrainAmbienceOf(type: string): TerrainAmbienceEntry | undefined {
    const base = getTerrainAmbience(type);
    return base && on(type) ? rt!.ambienceOf(type, base) : base;
}

/** 對齊版的地被烘進地塊頂面；回傳 false＝沒畫（呼叫端照舊畫原本的地表裝飾） */
export function paintAlignedCover(ctx: CanvasRenderingContext2D, type: string, variant: number, radius: number): boolean {
    return on(type) && rt!.paintCover(ctx, type, variant, radius);
}

/** 2.5D 打光的環境光降彩；null＝照打光表原值 */
export function terrainEnvChromaOf(type: string): number | null {
    return on(type) ? rt!.envChromaOf(type) : null;
}

/** 障礙物精靈（對齊時樹冠染色；校過與否由執行模組依樹所屬的地形判斷） */
export function alignedObstacleOf(sprite: ObstacleSprite, obstacleType: string): ObstacleSprite {
    return rt ? rt.obstacleOf(sprite, obstacleType) : sprite;
}

/** 頂面輪廓線（格線）的寬與不透明度；null＝照舊（TERRAIN_DRAW.TEXTURED_RIM_WIDTH 與 TERRAIN_SKIN.edge） */
export function terrainRimStyleOf(type: string): { readonly width: number; readonly alpha: number } | null {
    return on(type) ? rt!.RIM_STYLE : null;
}

/** 背景用的場景：對齊時天空換成 3D 夜空 */
export function backdropSceneOf(scene: SceneTheme): SceneTheme {
    return on(scene.textureType) ? rt!.backdropSceneOf(scene) : scene;
}

/** 背景要不要拿掉 2.5D 專有的遠景（透視格線、山／沙丘剪影、地平線接縫、暗角）：3D 的天空只有漸層與浮島 */
export function backdropPlainOf(type: string): boolean {
    return on(type);
}

/** 預警格（縮圈紅格）的外觀 */
export function warningLookOf<T extends object>(base: T, type: string): T {
    return on(type) ? rt!.warningLookOf(base) : base;
}

/** 島外小浮島（位置照 3D 的島緣佈景） */
export function drawAlignedIslets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (on(engine.currentScene.textureType)) rt!.drawIslets(ctx, engine);
}
