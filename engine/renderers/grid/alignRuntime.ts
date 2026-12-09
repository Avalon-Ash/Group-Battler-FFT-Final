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
import { ALIGN_COVER, ALIGN_ENV_CHROMA, ALIGN_LIP, ALIGN_LIT, ALIGN_LUMA, ALIGN_SIDE, ALIGN_SKY_GAIN, ALIGN_TREE, ALIGN_WARNING } from '../../../data/terrain/align25';
import { imulVariant2 } from '../../math/hash';
import type { ObstacleSprite } from './ObstacleSpriteStore';
import { mixRgb, tintTree, unlight } from './alignTint';
import { createCanvas } from '../../graphics/CanvasUtils';
import { resolveAssetUrl } from './TerrainTextureStore';
import { alignedIslets } from './AlignedIslets';

type Rgb = readonly [number, number, number];

export { ALIGN_RIM as RIM_STYLE } from '../../../data/terrain/align25';

export function isCalibrated(type: string): boolean {
    return type in ALIGN_LIT && type in BIOME_PALETTE;
}

/** 環境光降彩的覆寫值（ALIGN_ENV_CHROMA）；null＝照 2.5D 打光的原值 */
export function envChromaOf(type: string): number | null {
    return ALIGN_ENV_CHROMA[type] ?? null;
}

const treeSprites = new WeakMap<ObstacleSprite, ObstacleSprite>();
/** 樹的精靈換成樹冠染色版（ALIGN_TREE）；其他障礙物照舊 */
export function obstacleOf(sprite: ObstacleSprite, obstacleType: string): ObstacleSprite {
    if (obstacleType !== ALIGN_TREE.TYPE || !isCalibrated(ALIGN_TREE.BIOME)) return sprite;
    let out = treeSprites.get(sprite);
    if (!out) {
        const src = sprite.image as CanvasImageSource & { width: number; height: number };
        out = { ...sprite, image: tintTree(src) };
        treeSprites.set(sprite, out);
    }
    return out;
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
        const side = (rgb: Rgb) => {
            const u = unlight(rgb, m);
            const l = u[0] * ALIGN_LUMA[0] + u[1] * ALIGN_LUMA[1] + u[2] * ALIGN_LUMA[2];
            return paletteHex(mixRgb([l, l, l], u, ALIGN_SIDE.CHROMA));
        };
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
/** 地形氛圍：動態草叢關掉（地被改烘進地塊，見 paintCover），垂草換成色表色 */
export function ambienceOf(type: string, base: TerrainAmbienceEntry): TerrainAmbienceEntry {
    let out = ambiences.get(type);
    if (!out) {
        const theme = themeOf(type);
        out = {
            ...base,
            detail: { kind: 'NONE', baked: false },
            decor: null,
            edge: base.edge && base.edge.kind === 'FRINGE' ? { ...base.edge, ...ALIGN_LIP, color: theme.top, tipColor: theme.rim } : base.edge,
        };
        ambiences.set(type, out);
    }
    return out;
}

// ── 地被圖集（cover25）──
interface CoverFrame { canvas: HTMLCanvasElement; ax: number; ay: number; w: number; h: number; k: number }
/** [色 i][影格 j]：每種綠一套染好的影格（ALIGN_COVER.TINTS × FRAMES） */
let coverFrames: CoverFrame[][] | null = null;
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
            const pal = BIOME_PALETTE[ALIGN_COVER.BIOME as BiomeKey];
            const lit = ALIGN_LIT[ALIGN_COVER.BIOME];
            coverFrames = ALIGN_COVER.TINTS.map((tint) => ALIGN_COVER.FRAMES.map((i) => {
                const v = def.variants[i];
                const { canvas, ctx } = createCanvas(v.w, v.h);
                // 中性影格去色（卡通描邊帶紫）、提亮（烘出來的灰偏暗），再乘上色表色，透明處不動
                ctx.filter = `grayscale(1) brightness(${ALIGN_COVER.NEUTRAL_LIFT})`;
                ctx.drawImage(img, v.x, v.y, v.w, v.h, 0, 0, v.w, v.h);
                ctx.filter = 'none';
                ctx.globalCompositeOperation = 'multiply';
                ctx.fillStyle = paletteHex(vivid(unlight(pal[tint.field], lit), tint.k));
                ctx.fillRect(0, 0, v.w, v.h);
                ctx.globalCompositeOperation = 'destination-in';
                ctx.drawImage(img, v.x, v.y, v.w, v.h, 0, 0, v.w, v.h);
                return { canvas, ax: v.ax, ay: v.ay, w: v.w, h: v.h, k: HEX_SIZE / m.pxPerHex };
            }));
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
        const set = coverFrames[imulVariant2(variant, i, coverFrames.length)];
        const f = set[(variant * ALIGN_COVER.STRIDE + i) % set.length];
        const s = ALIGN_COVER.SPOTS[(i + variant) % ALIGN_COVER.SPOTS.length];
        const k = f.k * ALIGN_COVER.SCALE;
        ctx.drawImage(f.canvas, s.x * radius - f.ax * k, s.y * radius - f.ay * k, f.w * k, f.h * k);
    }
    const fl = ALIGN_COVER.FLOWERS;
    const nf = fl.COUNT[variant % fl.COUNT.length];
    for (let i = 0; i < nf; i++) {
        // 花點落在叢與叢之間：取擺放點序列的另一段
        const s = ALIGN_COVER.SPOTS[(variant + i * ALIGN_COVER.STRIDE + count) % ALIGN_COVER.SPOTS.length];
        ctx.fillStyle = paletteHex(fl.COLORS[imulVariant2(i, variant, fl.COLORS.length)]);
        ctx.beginPath();
        ctx.arc(s.x * radius, s.y * radius, fl.RADIUS, 0, Math.PI * 2);
        ctx.fill();
    }
    return true;
}

/** 地被的一種綠：亮度乘 k、彩度放大 ALIGN_COVER.CHROMA */
function vivid(rgb: Rgb, k: number): Rgb {
    const l = rgb[0] * ALIGN_LUMA[0] + rgb[1] * ALIGN_LUMA[1] + rgb[2] * ALIGN_LUMA[2];
    const c = ALIGN_COVER.CHROMA;
    return [k * (l + c * (rgb[0] - l)), k * (l + c * (rgb[1] - l)), k * (l + c * (rgb[2] - l))];
}

export function drawIslets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    alignedIslets.draw(ctx, engine);
}
