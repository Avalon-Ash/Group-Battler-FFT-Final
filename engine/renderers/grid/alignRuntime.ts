// ╔══════════════════════════════════════════════════════════╗
// ║ alignRuntime — 2.5D 對齊 3D 的實作（階段 4）              ║
// ║ 職責：TerrainAlign 在旗標開時動態載入本檔，之後各存取函式 ║
// ║   交給這裡：主題色（色表經 2.5D 打光模型反解）、夜空、預警 ║
// ║   格外觀、障礙物與地被換色、邊緣裝飾色、島外小浮島。      ║
// ║ 上游：data/terrain/biomePalette（3D 的色）、align25（打光  ║
// ║   模型與係數）。只處理 ALIGN_LIT 有列的地形（校過的）。     ║
// ║ [ARCH] 載入時把換色濾鏡裝進 ObstacleSpriteStore（它清快取、║
// ║   遞增 revision，地塊與草叢循環照既有機制重烘）。          ║
// ║ [ARCH] 本檔與它 import 的都不進 2.5D 入口（可讀 3D 常數）。 ║
// ╚══════════════════════════════════════════════════════════╝
import { TERRAIN_THEMES, type TerrainTheme } from '../../../constants';
import type { SceneTheme, TerrainAmbienceEntry } from '../../../types';
import type { GameEngine } from '../../game';
import { BIOME_PALETTE, paletteHex, type BiomeKey } from '../../../data/terrain/biomePalette';
import { ALIGN_ENV_CHROMA, ALIGN_FOLIAGE_SOFT, ALIGN_LIP, ALIGN_LIQUID, ALIGN_LIT, ALIGN_SIDE, ALIGN_SKY_GAIN, ALIGN_SPRITE_TINT, ALIGN_WARNING } from '../../../data/terrain/align25';
import { obstacleSpriteStore } from './ObstacleSpriteStore';
import { mixRgb, tintImage, unlight, withChroma, type Rgb } from './alignTint';
import { alignedIslets } from './AlignedIslets';

export { ALIGN_RIM as RIM_STYLE } from '../../../data/terrain/align25';

export function isCalibrated(type: string): boolean {
    return type in ALIGN_LIT && type in BIOME_PALETTE;
}

/** 環境光降彩的覆寫值（ALIGN_ENV_CHROMA）；null＝照 2.5D 打光的原值 */
export function envChromaOf(type: string): number | null {
    return ALIGN_ENV_CHROMA[type] ?? null;
}

/** 圖集換色（ALIGN_SPRITE_TINT）：沒列、或所屬地形沒校過的類型回原圖 */
function spriteImageOf(type: string, img: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
    const t = ALIGN_SPRITE_TINT[type];
    if (!t || !isCalibrated(t.biome)) return img;
    const base = unlight(BIOME_PALETTE[t.biome as BiomeKey][t.field], ALIGN_LIT[t.biome]);
    const c = withChroma(base, t.chroma);
    return tintImage(img, [c[0] * t.k, c[1] * t.k, c[2] * t.k], t.mode === 'foliage', ALIGN_FOLIAGE_SOFT);
}
obstacleSpriteStore.setImageFilter(spriteImageOf);

const themes = new Map<string, TerrainTheme>();

export function themeOf(type: string): TerrainTheme {
    let theme = themes.get(type);
    if (!theme) {
        const p = BIOME_PALETTE[type as BiomeKey];
        const m = ALIGN_LIT[type];
        const c = (rgb: Rgb) => paletteHex(unlight(rgb, m));
        const side = (rgb: Rgb) => paletteHex(withChroma(unlight(rgb, m), ALIGN_SIDE.CHROMA));
        theme = { top: c(p.top), sideLight: side(p.sideLit), sideDark: side(mixRgb(p.sideDark, p.sideLit, ALIGN_SIDE.WARM)), rim: c(p.rim), detail: (TERRAIN_THEMES[type] ?? TERRAIN_THEMES.VOID).detail };
        themes.set(type, theme);
    }
    return theme;
}

const scenes = new Map<SceneTheme, SceneTheme>();
/** 天空三段色換成色表的 3D 夜空（乘 ALIGN_SKY_GAIN）；id 加後綴，背景快取才會重建 */
export function backdropSceneOf(scene: SceneTheme): SceneTheme {
    let out = scenes.get(scene);
    if (!out) {
        const p = BIOME_PALETTE[scene.textureType as BiomeKey];
        const g = ALIGN_SKY_GAIN[scene.textureType] ?? [1, 1, 1];
        const c = (rgb: Rgb) => paletteHex([rgb[0] * g[0], rgb[1] * g[1], rgb[2] * g[2]]);
        out = { ...scene, id: `${scene.id}${SCENE_ID_SUFFIX}`, background: c(p.skyTop), fogColor: c(p.skyMid), horizon: c(p.skyMid) };
        scenes.set(scene, out);
    }
    return out;
}
const SCENE_ID_SUFFIX = '|align25';

const looks = new WeakMap<object, object>();
export function warningLookOf<T extends object>(base: T): T {
    let out = looks.get(base) as T | undefined;
    if (!out) {
        out = { ...base, ...ALIGN_WARNING };
        looks.set(base, out);
    }
    return out;
}

const ambiences = new Map<string, TerrainAmbienceEntry>();
/** 地形氛圍：草叢與裝飾照舊（換色在圖集濾鏡）；液面強度照 ALIGN_LIQUID；邊緣裝飾換色表色：垂草改成頂緣草唇（ALIGN_LIP），垂冰換格線色 */
export function ambienceOf(type: string, base: TerrainAmbienceEntry): TerrainAmbienceEntry {
    let out = ambiences.get(type);
    if (!out) {
        const theme = themeOf(type);
        const e = base.edge;
        const liquid = ALIGN_LIQUID[type];
        out = {
            ...base,
            liquid: base.liquid && liquid ? { ...base.liquid, ...liquid } : base.liquid,
            edge: e?.kind === 'FRINGE' ? { ...e, ...ALIGN_LIP, color: theme.top, tipColor: theme.rim }
                : e?.kind === 'EAVE' ? { ...e, color: theme.rim }
                : e,
        };
        ambiences.set(type, out);
    }
    return out;
}

export function drawIslets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    alignedIslets.draw(ctx, engine);
}
