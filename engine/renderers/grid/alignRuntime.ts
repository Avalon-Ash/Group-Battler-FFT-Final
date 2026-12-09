// ╔══════════════════════════════════════════════════════════╗
// ║ alignRuntime — 2.5D 對齊 3D 的實作（階段 4）              ║
// ║ 職責：TerrainAlign 在旗標開時動態載入本檔，之後各存取函式 ║
// ║   交給這裡：主題色（色表經 2.5D 打光模型反解）、夜空、預警 ║
// ║   格外觀、地被（cover25 圖集烘進地塊）、垂草色、島外小浮島。║
// ║ 上游：data/terrain/biomePalette（3D 的色）、align25（打光  ║
// ║   模型與係數）。只處理 ALIGN_LIT 有列的地形（校過的）。     ║
// ║ [ARCH] 地塊快取以主題物件當鍵：本檔換主題物件（地被圖集載  ║
// ║   好時）＝讓地塊重烘，不另開 revision。                    ║
// ║ [ARCH] 本檔與它 import 的都不進 2.5D 入口（可讀 3D 常數）。 ║
// ╚══════════════════════════════════════════════════════════╝
import { HEX_SIZE, TERRAIN_THEMES, type TerrainTheme } from '../../../constants';
import type { SceneTheme, TerrainAmbienceEntry } from '../../../types';
import type { GameEngine } from '../../game';
import { BIOME_PALETTE, paletteHex, type BiomeKey } from '../../../data/terrain/biomePalette';
import { ALIGN_COVER, ALIGN_LIT, ALIGN_LUMA, ALIGN_SKY_GAIN, ALIGN_WARNING, type LitModel } from '../../../data/terrain/align25';
import { createCanvas } from '../../graphics/CanvasUtils';
import { resolveAssetUrl } from './TerrainTextureStore';
import { alignedIslets } from './AlignedIslets';

type Rgb = readonly [number, number, number];

export { ALIGN_RIM as RIM_STYLE } from '../../../data/terrain/align25';

export function isCalibrated(type: string): boolean {
    return type in ALIGN_LIT && type in BIOME_PALETTE;
}

/** 色表色（3D 畫面上的色）→ 2.5D 要烘的底色：反解 ALIGN_LIT 的打光模型，彩度放大以 BOOST_MAX 為上限 */
function unlight(rgb: Rgb, m: LitModel): [number, number, number] {
    const v = [0, 1, 2].map((i) => (rgb[i] - m.OFFSET[i]) / m.GAIN);
    const l = v[0] * ALIGN_LUMA[0] + v[1] * ALIGN_LUMA[1] + v[2] * ALIGN_LUMA[2];
    const boost = Math.min(1 / m.CHROMA, m.BOOST_MAX);
    return [l + boost * (v[0] - l), l + boost * (v[1] - l), l + boost * (v[2] - l)];
}

const themes = new Map<string, TerrainTheme>();
/** 換主題物件就重烘（見檔頭）；地被圖集載好時清掉 */
function clearThemes(): void {
    themes.clear();
}

export function themeOf(type: string): TerrainTheme {
    let theme = themes.get(type);
    if (!theme) {
        const p = BIOME_PALETTE[type as BiomeKey];
        const m = ALIGN_LIT[type];
        const c = (rgb: Rgb) => paletteHex(unlight(rgb, m));
        theme = { top: c(p.top), sideLight: c(p.sideLit), sideDark: c(p.sideDark), rim: c(p.rim), detail: (TERRAIN_THEMES[type] ?? TERRAIN_THEMES.VOID).detail };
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
/** 地形氛圍：動態草叢關掉（地被改烘進地塊，見 paintCover），垂草換成色表色 */
export function ambienceOf(type: string, base: TerrainAmbienceEntry): TerrainAmbienceEntry {
    let out = ambiences.get(type);
    if (!out) {
        const theme = themeOf(type);
        out = {
            ...base,
            detail: { kind: 'NONE', baked: false },
            decor: null,
            edge: base.edge && base.edge.kind === 'FRINGE' ? { ...base.edge, color: theme.sideDark, tipColor: theme.rim } : base.edge,
        };
        ambiences.set(type, out);
    }
    return out;
}

// ── 地被圖集（cover25）──
interface CoverFrame { canvas: HTMLCanvasElement; ax: number; ay: number; w: number; h: number; k: number }
let coverFrames: CoverFrame[] | null = null;
let coverLoading = false;

interface CoverManifest { pxPerHex: number; types: Record<string, { file: string; variants: { x: number; y: number; w: number; h: number; ax: number; ay: number }[] }> }

function loadCover(): void {
    if (coverLoading || typeof Image === 'undefined') return;
    coverLoading = true;
    void fetch(resolveAssetUrl(ALIGN_COVER.MANIFEST)).then((r) => r.json() as Promise<CoverManifest>).then((m) => {
        const def = m.types[ALIGN_COVER.TYPE];
        if (!def) return;
        const img = new Image();
        img.onload = () => {
            coverFrames = ALIGN_COVER.FRAMES.map((i) => {
                const v = def.variants[i];
                const { canvas, ctx } = createCanvas(v.w, v.h);
                // 中性影格去色（卡通描邊帶紫）、提亮（烘出來的灰偏暗），再乘上色表色，透明處不動
                ctx.filter = `grayscale(1) brightness(${ALIGN_COVER.NEUTRAL_LIFT})`;
                ctx.drawImage(img, v.x, v.y, v.w, v.h, 0, 0, v.w, v.h);
                ctx.filter = 'none';
                ctx.globalCompositeOperation = 'multiply';
                ctx.fillStyle = themeOf(ALIGN_COVER.BIOME)[ALIGN_COVER.TINT];
                ctx.fillRect(0, 0, v.w, v.h);
                ctx.globalCompositeOperation = 'destination-in';
                ctx.drawImage(img, v.x, v.y, v.w, v.h, 0, 0, v.w, v.h);
                return { canvas, ax: v.ax, ay: v.ay, w: v.w, h: v.h, k: HEX_SIZE / m.pxPerHex };
            });
            clearThemes();
            ambiences.clear();
        };
        img.src = resolveAssetUrl(`${ALIGN_COVER.MANIFEST.slice(0, ALIGN_COVER.MANIFEST.lastIndexOf('/') + 1)}${def.file}`);
    });
}

/** 地被烘進地塊頂面（原點＝頂面中心；呼叫端已 clip 在頂面內）。回傳 false＝這個地形沒有地被 */
export function paintCover(ctx: CanvasRenderingContext2D, type: string, variant: number, radius: number): boolean {
    if (type !== ALIGN_COVER.BIOME) return false;
    if (!coverFrames) {
        loadCover();
        return true;
    }
    const count = ALIGN_COVER.COUNT[variant % ALIGN_COVER.COUNT.length];
    for (let i = 0; i < count; i++) {
        const f = coverFrames[(variant * ALIGN_COVER.STRIDE + i) % coverFrames.length];
        const s = ALIGN_COVER.SPOTS[(i + variant) % ALIGN_COVER.SPOTS.length];
        const k = f.k * ALIGN_COVER.SCALE;
        ctx.drawImage(f.canvas, s.x * radius - f.ax * k, s.y * radius - f.ay * k, f.w * k, f.h * k);
    }
    return true;
}

export function drawIslets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    alignedIslets.draw(ctx, engine);
}
