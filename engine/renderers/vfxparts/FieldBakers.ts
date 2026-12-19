/**
 * FieldBakers — 用雜訊場逐像素算的特效零件（衝擊波、火、煙、刀光、光柱、漩渦）
 * -----------------------------------------------------------------------------
 *  - 只在烘焙階段執行。每個零件是一個「位置 → 亮階與不透明度」的函式，柔邊、亮緣、絲狀破口都從雜訊來，沒有描邊。
 *  - 造形、明暗與節奏參考 Eteru-ThreeJS-VFX 的積木重畫（docs/ASSET_LEDGER.md §6c），沒有搬它的著色器。
 *  - 雜訊格可無縫重複：火焰影格首尾相接，環繞一圈沒有接縫。
 */

import { VFX_PARTS } from '../../../data/vfx/parts/partConfig';
import type { VFXRamp } from '../../../data/vfx/parts/vfxPalette';
import { hexToRgbChannels } from '../../../data/ui/tokens';
import { createPartRng, partBounds, type PartSpec } from './PartSpec';

const F = VFX_PARTS.FIELD;
const TAU = Math.PI * 2;
const BYTE = 255;
/** 指數小於一個色階（1/255）就當 0，省下大部分像素的 exp */
const BELL_CUT = 6;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
};
/** 距離 d 在寬度 w 處衰減到約三分之一的鐘形 */
const bell = (d: number, w: number): number => {
    const k = (d / w) * (d / w);
    return k > BELL_CUT ? 0 : Math.exp(-k);
};

let noiseTile: Float32Array | null = null;

/** 可無縫重複的多層雜訊格（0～1，平均約 0.5） */
function buildNoise(): Float32Array {
    const size = F.NOISE_SIZE;
    const out = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let cells: number = F.NOISE_CELLS, octave = 0; octave < F.NOISE_OCTAVES; octave++, cells *= 2, amp *= F.NOISE_GAIN) {
        const rng = createPartRng(octave + 1);
        const grid = Float32Array.from({ length: cells * cells }, rng);
        total += amp;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) out[y * size + x] += amp * bilinear(grid, cells, (x / size) * cells, (y / size) * cells);
        }
    }
    for (let i = 0; i < out.length; i++) out[i] = clamp01((out[i] / total - 0.5) * F.NOISE_CONTRAST + 0.5);
    return out;
}

function bilinear(grid: Float32Array, n: number, x: number, y: number): number {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(0, 1, x - x0), fy = smooth(0, 1, y - y0);
    const xa = x0 % n, ya = y0 % n, xb = (xa + 1) % n, yb = (ya + 1) % n;
    const top = grid[ya * n + xa] * (1 - fx) + grid[ya * n + xb] * fx;
    const bottom = grid[yb * n + xa] * (1 - fx) + grid[yb * n + xb] * fx;
    return top * (1 - fy) + bottom * fy;
}

/** 取樣雜訊；u、v 的週期都是 1 */
export function fieldNoise(u: number, v: number): number {
    const g = noiseTile ??= buildNoise();
    // 每個像素取樣好幾次：邊長是 2 的次方（NOISE_SIZE），週期用位元遮罩
    const n = F.NOISE_SIZE, m = n - 1;
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const xa = x0 & m, xb = (x0 + 1) & m, ya = (y0 & m) * n, yb = ((y0 + 1) & m) * n;
    const top = g[ya + xa] + (g[ya + xb] - g[ya + xa]) * fx;
    return top + (g[yb + xa] + (g[yb + xb] - g[yb + xa]) * fx - top) * fy;
}

/** 一個位置的結果：tone＝亮階（0 暗部、0.5 主色、1 亮芯），alpha＝不透明度 */
export interface FieldSample { tone: number; alpha: number }
type Shade = (x: number, y: number, out: FieldSample) => void;

const rgb = (hex: string): number[] => hexToRgbChannels(hex).split(' ').map(Number);

function paint(ctx: CanvasRenderingContext2D, n: PartSpec, scale: number, stops: readonly [number[], number[], number[]], shade: Shade): void {
    const b = partBounds(n);
    const w = Math.max(1, Math.ceil(b.width * scale)), h = Math.max(1, Math.ceil(b.height * scale));
    const img = ctx.createImageData(w, h);
    const out: FieldSample = { tone: 0, alpha: 0 };
    for (let py = 0, o = 0; py < h; py++) {
        for (let px = 0; px < w; px++, o += 4) {
            out.alpha = 0;
            shade((px + 0.5) / scale - b.anchorX, (py + 0.5) / scale - b.anchorY, out);
            if (out.alpha <= 0) continue;
            const t = clamp01(out.tone) * 2;
            const [lo, hi] = t < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
            const k = t < 1 ? t : t - 1;
            for (let c = 0; c < 3; c++) img.data[o + c] = lo[c] + (hi[c] - lo[c]) * k;
            img.data[o + 3] = clamp01(out.alpha) * BYTE;
        }
    }
    // putImageData 不吃變換，座標就是畫布像素；烘焙畫布是剛清空的
    ctx.putImageData(img, 0, 0);
}

const rampStops = (r: VFXRamp): [number[], number[], number[]] => [rgb(r.dark), rgb(r.main), rgb(r.core)];

/** 六角距離（平頂，頂點半徑 1）和圓距離混合：round 0＝正六角、1＝圓 */
export function hexRoundDistance(x: number, y: number, round: number): number {
    const ax = Math.abs(x), ay = Math.abs(y), cos30 = Math.sqrt(3) / 2;
    const hex = Math.max(ay, ax * cos30 + ay / 2) / cos30;
    return hex + (Math.hypot(x, y) - hex) * round;
}

/** 衝擊波：前緣一道亮邊，內側是往中心淡掉的尾流；rough 讓前緣長出火舌般的缺口（灰燼） */
export function bakeWave(ctx: CanvasRenderingContext2D, n: Extract<PartSpec, { kind: 'wave' }>, ramp: VFXRamp, scale: number): void {
    const C = F.WAVE, rough = n.roughness ?? 0, shift = (n.seed ?? 0) / VFX_PARTS.SEED_VARIANTS;
    const rimWidth = C.RIM * (1 + rough * C.ROUGH_RIM);
    paint(ctx, n, scale, rampStops(ramp), (x, y, out) => {
        const d = hexRoundDistance(x / n.radius, y / n.radius, C.ROUND);
        if (d > 1 + C.OUTER * 3 || d < C.HOLE) return;
        const turn = Math.atan2(y, x) / TAU;
        const tongue = fieldNoise(turn * C.TONGUES, shift + d * C.TONGUE_DRIFT);
        const front = 1 - rough * C.ROUGH_DEPTH * tongue;
        const s = d / front;
        const rim = s > 1 ? bell(s - 1, C.OUTER) : bell(1 - s, rimWidth);
        const wisp = fieldNoise(turn * C.WISPS + s * C.SWIRL, s * C.WISP_RADIAL + shift);
        const wake = s > 1 ? 0 : Math.pow((s - C.HOLE) / (1 - C.HOLE), C.WAKE_POWER) * (C.WAKE_MIN + (1 - C.WAKE_MIN) * wisp);
        const broken = 1 - rough * C.BREAK * smooth(C.BREAK_FROM, C.BREAK_TO, fieldNoise(turn * 2 + shift, shift));
        out.alpha = Math.max(rim, wake * C.WAKE_ALPHA) * broken;
        out.tone = C.TONE_BASE + (s > 1 ? rim : bell(1 - s, C.RIM)) * C.TONE_RIM + wake * C.TONE_WAKE;
    });
}

/** 火：底部熱、往上被雜訊吃掉的火舌；phase 0～1 剛好捲過一個雜訊週期，影格首尾無縫 */
export function bakeFlameField(ctx: CanvasRenderingContext2D, n: Extract<PartSpec, { kind: 'flame' }>, ramp: VFXRamp, phase: number, scale: number): void {
    const C = F.FLAME, half = n.height * VFX_PARTS.FLAME.WIDTH_RATIO * C.WIDTH, lick = n.jagged ? C.LICK_JAGGED : C.LICK;
    paint(ctx, n, scale, rampStops(ramp), (x, y, out) => {
        const v = -y / n.height;
        if (v < 0 || v > 1) return;
        const u = x / n.height;
        const slow = fieldNoise(u * C.SLOW_X, v * C.SLOW_Y + phase);
        const fast = fieldNoise(u * C.FAST_X + 0.5, v * C.FAST_Y + phase * 2);
        const width = half * Math.pow(1 - v, C.TAPER) * smooth(-C.FOOT, C.FOOT, v);
        if (width <= 0) return;
        const body = 1 - Math.abs(x - (slow - 0.5) * n.height * C.SWAY * v) / width;
        const heat = body + (fast - 0.5) * lick * (C.LICK_FOOT + v) + (slow - 0.5) * lick * v - v * C.COOL;
        out.alpha = smooth(0, C.EDGE, heat) * smooth(0, C.FOOT, v);
        out.tone = heat * C.TONE - v * C.TONE_COOL;
    });
}

/** 煙塵：團塊外形由雜訊侵蝕，左上受光、右下轉暗 */
export function bakeSmokeField(ctx: CanvasRenderingContext2D, n: Extract<PartSpec, { kind: 'smoke' }>, color: string, scale: number): void {
    const C = F.SMOKE, base = rgb(color), seed = (n.seed ?? 0) / VFX_PARTS.SEED_VARIANTS, erode = C.ERODE + C.ERODE_ROUGH * (n.roughness ?? 0);
    const shadeOf = (k: number): number[] => base.map((c) => Math.min(BYTE, c * k));
    const r = n.radius * VFX_PARTS.SMOKE.EXTENT;
    paint(ctx, n, scale, [shadeOf(C.SHADE), base, shadeOf(C.LIGHT)], (x, y, out) => {
        const u = x / r, v = y / r, d = Math.hypot(u, v);
        if (d >= 1) return;
        const puff = fieldNoise(u * C.FREQ + seed, v * C.FREQ + seed);
        const lit = puff - fieldNoise((u - C.LIGHT_STEP) * C.FREQ + seed, (v - C.LIGHT_STEP) * C.FREQ + seed);
        out.alpha = smooth(0, C.EDGE, (1 - d) * C.CORE + (puff - 0.5) * erode) * smooth(0, C.RIM, 1 - d) * C.ALPHA;
        out.tone = 0.5 + lit * C.RELIEF - (u + v) * C.FORM;
    });
}

/** 刀光：外緣一線白刃，內側拖出被雜訊撕開的尾流，尾端（逆時針側）淡掉 */
export function bakeSlashField(ctx: CanvasRenderingContext2D, n: Extract<PartSpec, { kind: 'slashArc' }>, ramp: VFXRamp, scale: number): void {
    const C = F.SLASH, arc = (n.arcDeg * Math.PI) / 180;
    paint(ctx, n, scale, rampStops(ramp), (x, y, out) => {
        const r = Math.hypot(x, y);
        if (r < n.radius - n.thickness * C.WAKE) return;
        const u = Math.atan2(y, x) / arc + 0.5;
        if (u <= 0 || u >= 1) return;
        const width = n.thickness * C.WAKE * Math.pow(u, C.TAPER) * smooth(0, C.TIP, 1 - u);
        if (width <= 0) return;
        const v = 1 - (n.radius - r) / width;
        if (v <= 0) return;
        const edge = v > 1 ? bell((v - 1) * width, C.EDGE_PX) : Math.pow(v, C.RAZOR);
        const tear = fieldNoise(u * C.TEAR_U, v * C.TEAR_V);
        const wisp = v > 1 ? 0 : smooth(C.TEAR_FROM, C.TEAR_TO, tear + v * C.TEAR_EDGE - (1 - u) * C.TEAR_TAIL);
        const along = smooth(0, C.HEAD, u);
        out.alpha = Math.max(edge, wisp * C.WISP_ALPHA) * along;
        out.tone = C.TONE_BASE + v * C.TONE_V + edge * C.TONE_EDGE;
    });
}

/** 光柱：白熱芯、往兩側散開的光紗與直絲，往上淡掉，腳下一圈亮 */
export function bakePillarField(ctx: CanvasRenderingContext2D, n: Extract<PartSpec, { kind: 'pillar' }>, ramp: VFXRamp, scale: number): void {
    const C = F.PILLAR, half = n.width / 2, foot = VFX_PARTS.PILLAR.BASE_ELLIPSE;
    paint(ctx, n, scale, rampStops(ramp), (x, y, out) => {
        const u = Math.abs(x) / half, v = -y / n.height;
        const pool = 1 - Math.hypot(u, y / (half * foot));
        let beam = 0, core = 0;
        if (v >= 0 && u < 1) {
            const strand = fieldNoise((x / half) * C.STRAND_X, v * C.STRAND_Y);
            const fade = 1 - smooth(C.FADE_FROM, 1, v + (strand - 0.5) * C.FADE_TEAR);
            core = bell(u, C.CORE) * fade;
            beam = Math.max(core, Math.pow(1 - u, C.VEIL_POWER) * (C.STRAND_MIN + (1 - C.STRAND_MIN) * strand) * fade * C.VEIL_ALPHA);
        }
        const glow = pool > 0 ? pool * C.POOL : 0;
        out.alpha = Math.max(beam, glow);
        out.tone = C.TONE_BASE + core * C.TONE_CORE + glow * C.TONE_POOL;
    });
}

/** 漩渦：旋臂往內收細，臂間有順著流向的光絲，中心一圈亮眼（貼地零件由地面投影壓扁） */
export function bakeSpiralField(ctx: CanvasRenderingContext2D, n: Extract<PartSpec, { kind: 'spiral' }>, ramp: VFXRamp, scale: number): void {
    const C = F.SPIRAL, P = VFX_PARTS.SPIRAL;
    paint(ctx, n, scale, rampStops(ramp), (x, y, out) => {
        const d = Math.hypot(x, y) / n.radius;
        if (d >= 1) return;
        const inward = clamp01((1 - d) / (1 - P.INNER));
        const turn = Math.atan2(y, x) / TAU - n.turns * inward;
        const k = turn * n.arms, off = k - Math.round(k);
        const across = (off / n.arms) * TAU * d * n.radius / ((n.thickness / 2) * (1 - (1 - P.TAPER) * inward));
        const streak = fieldNoise(turn * C.STREAKS, d * C.STREAK_D);
        const arm = bell(across, across > 0 ? C.LEAD : C.TRAIL) * (C.STREAK_MIN + (1 - C.STREAK_MIN) * streak);
        const veil = smooth(C.VEIL_FROM, C.VEIL_TO, streak) * C.VEIL;
        const flow = Math.max(arm, veil) * (1 - smooth(C.RIM_FADE, 1, d)) * smooth(C.EYE - C.EYE_W, C.EYE, d);
        const eye = bell(d - C.EYE, C.EYE_W) * C.EYE_ALPHA;
        out.alpha = Math.max(flow, eye);
        out.tone = C.TONE_BASE + arm * C.TONE_ARM + inward * C.TONE_INNER + eye * C.TONE_ARM;
    });
}
