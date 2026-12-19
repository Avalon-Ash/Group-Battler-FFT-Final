/**
 * PartBakers — 特效零件的烘焙繪製（ART_SPEC §4、§5、§7）
 * -----------------------------------------------------------------------------
 *  - 只在烘焙階段執行：可以建立漸層、組路徑；執行期不會呼叫這裡。
 *  - 呼叫前 ctx 已平移到零件錨點並套用 BAKE_SCALE，座標一律是世界單位。
 *  - 獅心（LION_*）走乾淨對稱的幾何；灰燼（ASH_*）的粗糙度、鋸齒由參數控制。
 */

import { VFX_PARTS } from '../../../data/vfx/parts/partConfig';
import { VFX_RAMPS, VFX_NEUTRALS, type VFXRamp } from '../../../data/vfx/parts/vfxPalette';
import { type PartSpec, type ShardShape, type SigilEmblem, type BeamEdge, type MissileShape, type PrismStyle, type MagicCircleLayer, type MagicCircleStyle, createPartRng, boltPolyline, domeCells, partBlend } from './PartSpec';
import { bakeFlameField, bakePillarField, bakeSlashField, bakeSmokeField, bakeSpiralField, bakeWave } from './FieldBakers';
import { HexGeometry } from '../../graphics/utils/HexGeometry';
import { ISO_SCALE_Y } from '../../../constants';
import type { HexLayout } from '../../../types';

const TAU = Math.PI * 2;

/** 六角形邊數（邊） */
const HEX_SIDES = 6;
/** 顱骨圓弧起始角比例（PI 乘數） */
const SKULL_ARC_START = 0.85;
/** 顱骨圓弧結束角比例（PI 乘數） */
const SKULL_ARC_END = 0.15;
/** 鉤狀尾端圓弧結束角比例（PI 乘數） */
const HOOK_ARC_END = 0.6;

/** 具名參數：保持原值與運算次序。 */
const MASK_COLOR = {
    /** 遮罩裁切色 */
    CUT: '#000',
    /** 漸層完全透明色 */
    CLEAR: 'rgba(0,0,0,0)',
    /** 漸層完全不透明色 */
    SOLID: 'rgba(0,0,0,1)',
} as const;

/** 六角形第 k 個頂點（半徑 r，起始角見 VFX_PARTS.HEX）。 */
function hexVertex(r: number, k: number): [number, number] {
    const a = VFX_PARTS.HEX.ANGLE_OFFSET_RAD + (k / VFX_PARTS.HEX.SIDES) * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r];
}

/** 六角外框路徑（封閉）。 */
function hexPath(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.beginPath();
    for (let k = 0; k < VFX_PARTS.HEX.SIDES; k++) {
        const [x, y] = hexVertex(r, k);
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
}

/** 六角周長上 u∈[0,1) 的點（從第 0 頂點起算）。 */
function hexPerimeterPoint(r: number, u: number): [number, number] {
    const t = (((u % 1) + 1) % 1) * VFX_PARTS.HEX.SIDES;
    const k = Math.floor(t);
    const f = t - k;
    const [x0, y0] = hexVertex(r, k);
    const [x1, y1] = hexVertex(r, k + 1);
    return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
}

/** 沿六角周長描 u0→u1 的一段折線（跨頂點時會轉角）。 */
function hexArcPath(ctx: CanvasRenderingContext2D, r: number, u0: number, u1: number): void {
    ctx.beginPath();
    const [sx, sy] = hexPerimeterPoint(r, u0);
    ctx.moveTo(sx, sy);
    for (let k = Math.floor(u0 * VFX_PARTS.HEX.SIDES) + 1; k / VFX_PARTS.HEX.SIDES < u1; k++) {
        const [x, y] = hexVertex(r, k);
        ctx.lineTo(x, y);
    }
    const [ex, ey] = hexPerimeterPoint(r, u1);
    ctx.lineTo(ex, ey);
}

/** '#rrggbb' + alpha → rgba()；只在烘焙時呼叫。 */
function withAlpha(hex: string, alpha: number): string {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

/** 這次烘焙的像素倍率（filter blur 是裝置像素，跟 setTransform 同倍率）；僅在 bakePart 同步呼叫期間有效 */
let activeBakeScale: number = VFX_PARTS.BAKE_SCALE;

/** emblemRotation：只用於法陣，圖騰（外框以外的圖案）在烘焙時的旋轉；見 PartSpec.emblemCounterRotation。 */
export function bakePart(ctx: CanvasRenderingContext2D, n: PartSpec, frame: number, frames: number, emblemRotation: number = 0, bakeScale: number = VFX_PARTS.BAKE_SCALE): void {
    activeBakeScale = bakeScale;
    switch (n.kind) {
        case 'glow': return bakeGlow(ctx, n.radius, VFX_RAMPS[n.ramp], !!n.hard);
        case 'ring': return bakeRing(ctx, n.radius, n.thickness, VFX_RAMPS[n.ramp], n.roughness ?? 0, n.seed ?? 0, !!n.soft);
        case 'slashArc': return bakeSlashField(ctx, n, VFX_RAMPS[n.ramp], bakeScale);
        case 'wave': return bakeWave(ctx, n, VFX_RAMPS[n.ramp], bakeScale);
        case 'rays': return bakeRays(ctx, n.radius, n.count, VFX_RAMPS[n.ramp], n.lengthJitter ?? 0, n.seed ?? 0);
        case 'burst': return bakeBurst(ctx, n.radius, VFX_RAMPS[n.ramp], n.seed ?? 0);
        case 'crack': return bakeCrack(ctx, n.radius, VFX_RAMPS[n.ramp], n.seed ?? 0);
        case 'bolt': return bakeBolt(ctx, n.length, n.branches, VFX_RAMPS[n.ramp], (n.seed ?? 0) * frames + frame);
        case 'flame': return bakeFlameField(ctx, n, VFX_RAMPS[n.ramp], frame / frames, bakeScale);
        case 'smoke': return bakeSmokeField(ctx, n, VFX_NEUTRALS[n.color], bakeScale);
        case 'shard': return bakeShard(ctx, n.size, n.shape, VFX_RAMPS[n.ramp], n.seed ?? 0);
        case 'sigil': return bakeSigil(ctx, n.radius, n.emblem, VFX_RAMPS[n.ramp], emblemRotation);
        case 'magicCircle': return bakeMagicCircle(ctx, n.radius, VFX_RAMPS[n.ramp], n.layer, n.style, n.seed ?? 0);
        case 'pillar': return bakePillarField(ctx, n, VFX_RAMPS[n.ramp], bakeScale);
        case 'spark': return bakeSpark(ctx, n.length, VFX_RAMPS[n.ramp]);
        case 'droplet': return bakeDroplet(ctx, n.size, VFX_RAMPS[n.ramp]);
        case 'beam':
            if (n.edge === 'lance') return bakeLance(ctx, n.width, VFX_RAMPS[n.ramp], frame, partBlend(n) === 'source-over');
            if (n.edge === 'helix') return bakeHelix(ctx, n.width, VFX_RAMPS[n.ramp]);
            return bakeBeam(ctx, n.width, VFX_RAMPS[n.ramp], n.edge, n.seed ?? 0, frame);
        case 'missile': return bakeMissile(ctx, n.shape, n.length, VFX_RAMPS[n.ramp]);
        case 'prism': return bakePrism(ctx, n.radius, n.height, VFX_RAMPS[n.ramp], n.layout ?? 'FLAT', n.style);
        case 'dome': return bakeDome(ctx, n.radius, VFX_RAMPS[n.ramp]);
        case 'film': return; // 由 VFXPartStore 從連續圖切格，不在這裡畫
        case 'spiral': return bakeSpiralField(ctx, n, VFX_RAMPS[n.ramp], bakeScale);
    }
}

function bakeGlow(ctx: CanvasRenderingContext2D, r: number, ramp: VFXRamp, hard: boolean): void {
    const C = VFX_PARTS.GLOW;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, ramp.core);
    if (hard) {
        g.addColorStop(C.HARD_CORE_STOP, ramp.core);
        g.addColorStop(C.HARD_MAIN_STOP, withAlpha(ramp.main, C.MAIN_ALPHA));
    } else {
        g.addColorStop(C.SOFT_MAIN_STOP, withAlpha(ramp.main, C.MAIN_ALPHA));
    }
    g.addColorStop(1, withAlpha(ramp.dark, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
}

function bakeRing(ctx: CanvasRenderingContext2D, r: number, t: number, ramp: VFXRamp, roughness: number, seed: number, soft: boolean): void {
    const C = VFX_PARTS.RING;
    const outer = r + t;
    // 六角環（ART_SPEC §0）：光暈 → 主色 → 核心三層描邊。光暈烘焙時模糊（2026-10-19：硬邊光暈像第二條實線，畫面毛刺）
    ctx.lineJoin = 'miter';
    ctx.filter = `blur(${C.HALO_BLUR * activeBakeScale}px)`;
    ctx.strokeStyle = withAlpha(ramp.dark, C.HALO_ALPHA);
    ctx.lineWidth = t * C.HALO_WIDTH;
    hexPath(ctx, r);
    ctx.stroke();
    ctx.filter = 'none';
    if (soft) {
        // 柔光版：光暈改主色，不畫實心主線，只留細芯
        ctx.filter = `blur(${C.HALO_BLUR * activeBakeScale}px)`;
        ctx.strokeStyle = withAlpha(ramp.main, C.SOFT_GLOW_ALPHA);
        ctx.lineWidth = t * C.MAIN_WIDTH;
        hexPath(ctx, r);
        ctx.stroke();
        ctx.filter = 'none';
        ctx.strokeStyle = withAlpha(ramp.core, C.SOFT_CORE_ALPHA);
        ctx.lineWidth = Math.max(1, t * C.CORE_WIDTH);
        hexPath(ctx, r);
        ctx.stroke();
        return;
    }
    ctx.strokeStyle = withAlpha(ramp.main, C.MAIN_ALPHA);
    ctx.lineWidth = t * C.MAIN_WIDTH;
    hexPath(ctx, r);
    ctx.stroke();
    ctx.strokeStyle = ramp.core;
    ctx.lineWidth = Math.max(1, t * C.CORE_WIDTH);
    hexPath(ctx, r);
    ctx.stroke();
    if (roughness <= 0) return;

    // 灰燼風：外緣鋸齒缺口＋斷裂（destination-out 挖掉）
    const rng = createPartRng(seed);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = MASK_COLOR.CUT;
    const notches = Math.round(C.NOTCHES_AT_FULL * roughness);
    for (let i = 0; i < notches; i++) {
        const a = rng() * TAU;
        const half = (0.5 + rng()) * (TAU / C.NOTCHES_AT_FULL) * C.NOTCH_WIDTH;
        const depth = t * C.NOTCH_DEPTH * (0.5 + rng() * 0.5) * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - half) * (outer + 1), Math.sin(a - half) * (outer + 1));
        ctx.lineTo(Math.cos(a) * (outer - depth), Math.sin(a) * (outer - depth));
        ctx.lineTo(Math.cos(a + half) * (outer + 1), Math.sin(a + half) * (outer + 1));
        ctx.closePath();
        ctx.fill();
    }
    const gaps = Math.round(C.GAPS_AT_FULL * roughness);
    for (let i = 0; i < gaps; i++) {
        const a = (i / Math.max(1, gaps)) * TAU + rng() * VFX_PARTS.RING.GAP_ANGLE_JITTER;
        const span = C.GAP_ARC_RAD * (0.5 + rng() * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, outer + 1, a, a + span);
        ctx.closePath();
        ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
}

/** 一根針：沿角度 a 從 from 到 to，兩端收尖、最寬處偏內側 */
function needle(ctx: CanvasRenderingContext2D, ramp: VFXRamp, a: number, from: number, to: number, w: number): void {
    const C = VFX_PARTS.RAYS;
    const ca = Math.cos(a), sa = Math.sin(a), mid = from + (to - from) * C.BELLY;
    const g = ctx.createLinearGradient(ca * from, sa * from, ca * to, sa * to);
    g.addColorStop(0, ramp.core);
    g.addColorStop(C.MAIN_STOP, withAlpha(ramp.main, C.MAIN_ALPHA));
    g.addColorStop(1, withAlpha(ramp.main, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ca * from, sa * from);
    ctx.quadraticCurveTo(ca * mid - sa * w, sa * mid + ca * w, ca * to, sa * to);
    ctx.quadraticCurveTo(ca * mid + sa * w, sa * mid - ca * w, ca * from, sa * from);
    ctx.fill();
}

/** 命中爆閃：熱芯＋亮殼＋飛針 */
function bakeBurst(ctx: CanvasRenderingContext2D, r: number, ramp: VFXRamp, seed: number): void {
    const C = VFX_PARTS.BURST;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, ramp.core);
    for (const [at, alpha] of C.STOPS) g.addColorStop(at, withAlpha(ramp.main, alpha));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = withAlpha(ramp.core, C.SHELL_ALPHA);
    ctx.lineWidth = r * C.SHELL_W;
    ctx.beginPath();
    ctx.arc(0, 0, r * C.SHELL, 0, TAU);
    ctx.stroke();
    const rng = createPartRng(seed + 1);
    for (let i = 0; i < C.NEEDLES; i++) {
        const from = C.FROM + C.SPREAD * rng();
        needle(ctx, ramp, ((i + rng()) / C.NEEDLES) * TAU, r * from, r * Math.min(1, from + C.LEN + C.LEN_RANGE * rng()), r * C.WIDTH);
    }
}

/** 分岔地裂：每條主幹是一條抖動折線，途中長出岔路；三層由粗到細（焦溝、主色、亮芯），越往外越細 */
function bakeCrack(ctx: CanvasRenderingContext2D, r: number, ramp: VFXRamp, seed: number): void {
    const C = VFX_PARTS.CRACK;
    const rng = createPartRng(seed + 1);
    const paths: Array<{ pts: Array<[number, number]>; from: number }> = [];
    const grow = (x: number, y: number, a: number, len: number, from: number, forks: number): void => {
        const ca = Math.cos(a), sa = Math.sin(a);
        const pts = boltPolyline(len, Math.floor(rng() * VFX_PARTS.MAGIC.RUNE_SEED_RANGE), C.DEPTH, C.WANDER).map(([side, along]) => [x + ca * along - sa * side, y + sa * along + ca * side] as [number, number]);
        paths.push({ pts, from });
        for (let i = 1; i <= forks; i++) {
            const at = Math.floor((pts.length - 1) * i / (forks + 1));
            grow(pts[at][0], pts[at][1], a + (rng() < 0.5 ? -1 : 1) * C.FORK_ANGLE, len * C.FORK_LEN, i / (forks + 1), 0);
        }
    };
    for (let i = 0; i < C.TRUNKS; i++) grow(0, 0, ((i + C.ANGLE_JITTER * rng()) / C.TRUNKS) * TAU, r * (C.REACH[0] + (C.REACH[1] - C.REACH[0]) * rng()), 0, C.FORKS);
    ctx.lineCap = 'round';
    for (const [color, width] of [[withAlpha(MASK_COLOR.SOLID, C.GROOVE_ALPHA), C.GROOVE], [ramp.main, C.MAIN], [ramp.core, C.CORE]] as const) {
        ctx.strokeStyle = color;
        for (const { pts, from } of paths) {
            for (let i = 1; i < pts.length; i++) {
                const along = from + (1 - from) * (i / (pts.length - 1));
                ctx.lineWidth = r * width * (1 - (1 - C.TIP) * along);
                strokePolyline(ctx, [pts[i - 1], pts[i]]);
            }
        }
    }
}

function bakeRays(ctx: CanvasRenderingContext2D, r: number, count: number, ramp: VFXRamp, jitter: number, seed: number): void {
    const C = VFX_PARTS.RAYS;
    const rng = createPartRng(seed);
    const halfW = r * C.BASE_HALF_WIDTH * Math.min(1, C.REF_COUNT / count);
    for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU - Math.PI / 2;
        // 長短交錯；jitter 只作小幅隨機（灰燼語彙用較大值）
        const alt = i % 2 === 1 ? 1 - C.ALT_SHORTEN * jitter : 1;
        needle(ctx, ramp, a, 0, r * alt * (1 - C.JITTER * jitter * rng()), halfW);
    }
    // 飛散的針：離開中心、長短角度不一；整張放大時看起來是往外射
    for (let i = 0; i < count * C.SPLINTERS; i++) {
        const from = r * (C.SPLINTER_FROM + C.SPLINTER_SPREAD * rng());
        needle(ctx, ramp, rng() * TAU, from, Math.min(r, from + r * (C.SPLINTER_LEN + C.SPLINTER_LEN * rng())), halfW * C.SPLINTER_W);
    }
    bakeGlow(ctx, r * C.CENTER_GLOW_RATIO, ramp, true);
}

function strokePolyline(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
}

/** 分叉雷：錨點在底部（命中點），往上延伸 length。 */
function bakeBolt(ctx: CanvasRenderingContext2D, length: number, branches: number, ramp: VFXRamp, seed: number): void {
    const C = VFX_PARTS.BOLT;
    const main = boltPolyline(length, seed).map(([x, y]) => [x, y - length] as [number, number]);
    const rng = createPartRng(seed + VFX_PARTS.BOLT.BRANCH_SEED_OFFSET);
    const paths: Array<Array<[number, number]>> = [main];
    for (let b = 0; b < branches; b++) {
        const idx = 2 + Math.floor(rng() * (main.length * C.BRANCH_REACH));
        const [sx, sy] = main[Math.min(main.length - 2, idx)];
        const side = rng() < 0.5 ? -1 : 1;
        const bl = length * C.BRANCH_LEN * (0.5 + rng() * 0.5);
        const sub = boltPolyline(bl, seed * VFX_PARTS.BOLT.SUB_SEED_MULT + b + 1, C.DEPTH - C.SUB_DEPTH_DROP);
        const ang = side * C.BRANCH_ANGLE_RAD * (VFX_PARTS.BOLT.ANGLE_MIN_RATIO + rng() * VFX_PARTS.BOLT.ANGLE_JITTER);
        const cos = Math.cos(ang), sin = Math.sin(ang);
        paths.push(sub.map(([x, y]) => [sx + x * cos - y * sin, sy + x * sin + y * cos] as [number, number]));
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pass = (color: string, w: number, alpha: number) => {
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        for (let i = 0; i < paths.length; i++) {
            ctx.lineWidth = i === 0 ? w : w * VFX_PARTS.BOLT.SUB_WIDTH_RATIO;
            strokePolyline(ctx, paths[i]);
        }
    };
    ctx.filter = `blur(${C.HALO_BLUR * activeBakeScale}px)`;
    pass(ramp.main, C.HALO_W, C.HALO_ALPHA);
    ctx.filter = 'none';
    pass(ramp.main, C.MAIN_W, 1);
    pass(ramp.core, C.CORE_W, 1);
    ctx.globalAlpha = 1;
}

function bakeShard(ctx: CanvasRenderingContext2D, s: number, shape: ShardShape, ramp: VFXRamp, seed: number): void {
    const C = VFX_PARTS.SHARD;
    const rng = createPartRng(seed);
    ctx.lineWidth = C.OUTLINE_W;
    ctx.strokeStyle = ramp.dark;
    ctx.lineJoin = 'round';
    if (shape === 'hex') {
        // 六角晶格碎片（詠唱崩解、法術結構碎裂，ART_SPEC §13）：略壓扁的六角板＋左上斜角高光
        ctx.save();
        ctx.scale(1, C.HEX_SQUASH);
        ctx.fillStyle = ramp.main;
        hexPath(ctx, s);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = ramp.core;
        ctx.beginPath();
        const [ax, ay] = hexVertex(s, 3);
        const [bx, by] = hexVertex(s, 4);
        const [cx, cy] = hexVertex(s, 5);
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy);
        ctx.lineTo(cx * C.HEX_BEVEL, cy * C.HEX_BEVEL); ctx.lineTo(bx * C.HEX_BEVEL, by * C.HEX_BEVEL); ctx.lineTo(ax * C.HEX_BEVEL, ay * C.HEX_BEVEL);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        return;
    }
    if (shape === 'crystal') {
        const w = s * C.CRYSTAL_ASPECT;
        ctx.fillStyle = ramp.main;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(w, -s * VFX_PARTS.SHARD.CRYSTAL_SHOULDER_Y); ctx.lineTo(w * VFX_PARTS.SHARD.CRYSTAL_LOWER_WIDTH, s * VFX_PARTS.SHARD.CRYSTAL_LOWER_Y); ctx.lineTo(0, s);
        ctx.lineTo(-w * VFX_PARTS.SHARD.CRYSTAL_LOWER_WIDTH, s * VFX_PARTS.SHARD.CRYSTAL_LOWER_Y); ctx.lineTo(-w, -s * VFX_PARTS.SHARD.CRYSTAL_SHOULDER_Y); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = ramp.core;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(-w, -s * VFX_PARTS.SHARD.CRYSTAL_SHOULDER_Y); ctx.lineTo(0, s * VFX_PARTS.SHARD.CRYSTAL_LIGHT_Y); ctx.closePath();
        ctx.fill();
        return;
    }
    if (shape === 'rock') {
        const pts: Array<[number, number]> = [];
        for (let i = 0; i < C.ROCK_POINTS; i++) {
            const a = (i / C.ROCK_POINTS) * TAU;
            const rr = s * (1 - C.ROCK_JITTER * rng());
            pts.push([Math.cos(a) * rr, Math.sin(a) * rr * VFX_PARTS.SHARD.ROCK_SQUASH]);
        }
        // 焦石本體，受光面才露主色；整塊塗主色在 3D 色調下會變成紅糖果
        ctx.fillStyle = ramp.dark;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // 左上受光面
        ctx.fillStyle = ramp.main;
        ctx.globalAlpha = C.ROCK_LIGHT_ALPHA;
        ctx.beginPath();
        ctx.moveTo(pts[3][0] * VFX_PARTS.SHARD.ROCK_LIGHT_START, pts[3][1] * VFX_PARTS.SHARD.ROCK_LIGHT_START); ctx.lineTo(pts[4][0] * VFX_PARTS.SHARD.ROCK_LIGHT_END, pts[4][1] * VFX_PARTS.SHARD.ROCK_LIGHT_END); ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        return;
    }
    if (shape === 'chevron') {
        // 下壓雙箭頭：兩枚向下的 V（上方一枚較淡），主色填、暗色描邊
        const K = VFX_PARTS.SHARD.CHEVRON;
        ctx.fillStyle = ramp.main;
        for (let i = 0; i < K.COUNT; i++) {
            const y0 = s * (K.TOP + i * K.STEP);
            ctx.globalAlpha = i === 0 ? K.UPPER_ALPHA : 1;
            ctx.beginPath();
            ctx.moveTo(-s, y0); ctx.lineTo(0, y0 + s * K.DEPTH); ctx.lineTo(s, y0);
            ctx.lineTo(s, y0 + s * K.THICK); ctx.lineTo(0, y0 + s * (K.DEPTH + K.THICK)); ctx.lineTo(-s, y0 + s * K.THICK);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        return;
    }
    // bone：細長骨片，兩端圓節
    const w = s * C.BONE_ASPECT;
    ctx.fillStyle = ramp.core;
    ctx.beginPath();
    ctx.moveTo(-s * VFX_PARTS.SHARD.BONE_SHAFT_HALF, -w * 0.5); ctx.lineTo(s * VFX_PARTS.SHARD.BONE_SHAFT_HALF, -w * 0.5); ctx.lineTo(s * VFX_PARTS.SHARD.BONE_SHAFT_HALF, w * 0.5); ctx.lineTo(-s * VFX_PARTS.SHARD.BONE_SHAFT_HALF, w * 0.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    for (const ex of [-s * VFX_PARTS.SHARD.BONE_JOINT_X, s * VFX_PARTS.SHARD.BONE_JOINT_X]) {
        for (const ey of [-w * VFX_PARTS.SHARD.BONE_JOINT_Y, w * VFX_PARTS.SHARD.BONE_JOINT_Y]) {
            ctx.beginPath();
            ctx.arc(ex, ey, w * VFX_PARTS.SHARD.BONE_JOINT_RADIUS, 0, TAU);
            ctx.fill(); ctx.stroke();
        }
    }
}

function sigilStrokes(ctx: CanvasRenderingContext2D, r: number, emblem: SigilEmblem, emblemRotation: number): void {
    const C = VFX_PARTS.SIGIL;
    const ring = (rr: number, gaps: number) => {
        // 法陣外框一律六角（ART_SPEC §0）；gaps > 0 為斷裂六角（灰燼）
        if (gaps <= 0) { hexPath(ctx, rr); ctx.stroke(); return; }
        const seg = 1 / gaps;
        for (let i = 0; i < gaps; i++) {
            hexArcPath(ctx, rr, i * seg + seg * VFX_PARTS.SIGIL.GAP_MARGIN, (i + 1) * seg - seg * VFX_PARTS.SIGIL.GAP_MARGIN);
            ctx.stroke();
        }
    };
    const ticks = (r0: number, r1: number, n: number) => {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
            ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        }
        ctx.stroke();
    };
    if (emblem === 'sun') {
        // 六角外框＋內圓＋八芒星（長弦交織，沒有放射短線）＋中心圓
        const S = C.SUN;
        ring(r * C.OUTER_RING, 0);
        ctx.beginPath(); ctx.arc(0, 0, r * S.CIRCLE, 0, TAU); ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i <= S.STAR_POINTS; i++) {
            const a = ((i * S.STAR_STEP) % S.STAR_POINTS) / S.STAR_POINTS * TAU - Math.PI / 2;
            const x = Math.cos(a) * r * S.STAR_R, y = Math.sin(a) * r * S.STAR_R;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * S.CORE, 0, TAU); ctx.stroke();
        return;
    }
    // 外框（六角環、刻度）之後的圖騰才套用 emblemRotation
    const turnEmblem = () => { if (emblemRotation !== 0) ctx.rotate(emblemRotation); };
    if (emblem === 'lionShield') {
        ring(r * C.OUTER_RING, 0);
        ticks(r * VFX_PARTS.SIGIL.LION_TICK_INNER, r * C.OUTER_RING, VFX_PARTS.SIGIL.LION_TICKS);
        ctx.save();
        turnEmblem();
        // 騎士盾（heater）＋十字＋三尖冠
        const w = r * 0.5, top = -r * VFX_PARTS.SIGIL.LION_TOP, mid = r * VFX_PARTS.SIGIL.LION_MID, bot = r * VFX_PARTS.SIGIL.LION_BOTTOM;
        ctx.beginPath();
        ctx.moveTo(-w, top); ctx.lineTo(w, top); ctx.lineTo(w, mid);
        ctx.quadraticCurveTo(w, bot * VFX_PARTS.SIGIL.LION_CURVE_Y, 0, bot);
        ctx.quadraticCurveTo(-w, bot * VFX_PARTS.SIGIL.LION_CURVE_Y, -w, mid);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, top + r * VFX_PARTS.SIGIL.LION_CROSS_TOP_PAD); ctx.lineTo(0, bot - r * VFX_PARTS.SIGIL.LION_CROSS_BOTTOM_PAD);
        ctx.moveTo(-w * VFX_PARTS.SIGIL.LION_CROSS_HALF, -r * VFX_PARTS.SIGIL.LION_CROSS_Y); ctx.lineTo(w * VFX_PARTS.SIGIL.LION_CROSS_HALF, -r * VFX_PARTS.SIGIL.LION_CROSS_Y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-w * VFX_PARTS.SIGIL.LION_CROWN_HALF, top - r * VFX_PARTS.SIGIL.LION_CROWN_BASE_Y); ctx.lineTo(-w * VFX_PARTS.SIGIL.LION_CROWN_HALF, top - r * VFX_PARTS.SIGIL.LION_CROWN_SIDE_Y); ctx.lineTo(-w * VFX_PARTS.SIGIL.LION_CROWN_INNER_X, top - r * VFX_PARTS.SIGIL.LION_CROWN_INNER_Y);
        ctx.lineTo(0, top - r * VFX_PARTS.SIGIL.LION_CROWN_CENTER_Y); ctx.lineTo(w * VFX_PARTS.SIGIL.LION_CROWN_INNER_X, top - r * VFX_PARTS.SIGIL.LION_CROWN_INNER_Y); ctx.lineTo(w * VFX_PARTS.SIGIL.LION_CROWN_HALF, top - r * VFX_PARTS.SIGIL.LION_CROWN_SIDE_Y); ctx.lineTo(w * VFX_PARTS.SIGIL.LION_CROWN_HALF, top - r * VFX_PARTS.SIGIL.LION_CROWN_BASE_Y);
        ctx.stroke();
        ctx.restore();
        return;
    }
    if (emblem === 'hornSkull') {
        ring(r * C.OUTER_RING, C.RING_GAPS);
        ctx.save();
        turnEmblem();
        // 顱骨
        ctx.beginPath();
        ctx.arc(0, -r * VFX_PARTS.SIGIL.SKULL_CENTER_Y, r * VFX_PARTS.SIGIL.SKULL_RADIUS, Math.PI * SKULL_ARC_START, Math.PI * SKULL_ARC_END + TAU);
        ctx.lineTo(r * VFX_PARTS.SIGIL.SKULL_JAW_HALF, r * VFX_PARTS.SIGIL.SKULL_JAW_Y); ctx.lineTo(-r * VFX_PARTS.SIGIL.SKULL_JAW_HALF, r * VFX_PARTS.SIGIL.SKULL_JAW_Y); ctx.closePath();
        ctx.stroke();
        // 眼窩（倒三角）
        for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(s * r * VFX_PARTS.SIGIL.SKULL_EYE_INNER_X, -r * VFX_PARTS.SIGIL.SKULL_EYE_TOP_Y); ctx.lineTo(s * r * VFX_PARTS.SIGIL.SKULL_EYE_OUTER_X, -r * VFX_PARTS.SIGIL.SKULL_EYE_OUTER_Y); ctx.lineTo(s * r * VFX_PARTS.SIGIL.SKULL_EYE_LOWER_X, r * VFX_PARTS.SIGIL.SKULL_EYE_LOWER_Y); ctx.closePath();
            ctx.stroke();
        }
        // 彎角
        for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(s * r * VFX_PARTS.SIGIL.SKULL_HORN_ROOT_X, -r * VFX_PARTS.SIGIL.SKULL_HORN_ROOT_Y);
            ctx.quadraticCurveTo(s * r * VFX_PARTS.SIGIL.SKULL_HORN_CONTROL_X, -r * VFX_PARTS.SIGIL.SKULL_HORN_CONTROL_Y, s * r * VFX_PARTS.SIGIL.SKULL_HORN_TIP_X, -r * VFX_PARTS.SIGIL.SKULL_HORN_TIP_Y);
            ctx.stroke();
        }
        ctx.restore();
        return;
    }
    // invTriangle：斷裂環＋倒三角＋頂點符刻
    ring(r * C.OUTER_RING, C.RING_GAPS + 2);
    ctx.save();
    turnEmblem();
    const tri = (rr: number) => {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
            const a = Math.PI / 2 + (i / 3) * TAU;
            const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
    };
    tri(r * VFX_PARTS.SIGIL.TRIANGLE_OUTER);
    tri(r * VFX_PARTS.SIGIL.TRIANGLE_INNER);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i / 3) * TAU;
        const x = Math.cos(a) * r * VFX_PARTS.SIGIL.TRIANGLE_RUNE_RADIUS, y = Math.sin(a) * r * VFX_PARTS.SIGIL.TRIANGLE_RUNE_RADIUS;
        ctx.moveTo(x - r * VFX_PARTS.SIGIL.TRI_RUNE_START_X, y - r * VFX_PARTS.SIGIL.TRI_RUNE_START_Y); ctx.lineTo(x + r * VFX_PARTS.SIGIL.TRI_RUNE_BEND_X, y + r * VFX_PARTS.SIGIL.TRI_RUNE_BEND_Y); ctx.lineTo(x - r * VFX_PARTS.SIGIL.TRI_RUNE_RETURN_X, y + r * VFX_PARTS.SIGIL.TRI_RUNE_RETURN_Y); ctx.lineTo(x + r * VFX_PARTS.SIGIL.TRI_RUNE_END_X, y + r * VFX_PARTS.SIGIL.TRI_RUNE_END_Y);
    }
    ctx.stroke();
    ctx.restore();
}

function bakeSigil(ctx: CanvasRenderingContext2D, r: number, emblem: SigilEmblem, ramp: VFXRamp, emblemRotation: number): void {
    const C = VFX_PARTS.SIGIL;
    const lw = Math.max(1, r * C.LINE_RATIO);
    const outer = r * C.OUTER_RING;
    // 透光圓盤：中心幾乎透明、往外漸亮，外緣淡出到 0
    const discR = outer * C.DISC.RADIUS;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, discR);
    g.addColorStop(0, withAlpha(ramp.main, C.DISC.CENTER_ALPHA));
    g.addColorStop(C.DISC.MID_STOP, withAlpha(ramp.main, C.DISC.MID_ALPHA));
    g.addColorStop(1, withAlpha(ramp.main, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, discR, 0, TAU); ctx.fill();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 光暈只在烘焙時模糊
    ctx.filter = `blur(${C.BLUR * activeBakeScale}px)`;
    ctx.globalAlpha = C.GLOW_ALPHA;
    ctx.strokeStyle = ramp.main;
    ctx.lineWidth = lw * C.GLOW_WIDTH_MUL;
    sigilStrokes(ctx, r, emblem, emblemRotation);
    ctx.filter = 'none';
    ctx.globalAlpha = C.MAIN_ALPHA;
    ctx.lineWidth = lw * C.MAIN_WIDTH_MUL;
    sigilStrokes(ctx, r, emblem, emblemRotation);
    ctx.globalAlpha = C.CORE_ALPHA;
    ctx.strokeStyle = ramp.core;
    ctx.lineWidth = lw * C.CORE_WIDTH_MUL;
    sigilStrokes(ctx, r, emblem, emblemRotation);
    ctx.globalAlpha = 1;
}

/**
 * 發光描邊：先畫一層模糊的主色寬光暈（filter blur，只在烘焙時），再畫細的核心亮線。
 * path 每次都重建（filter 與 stroke 綁在同一條路徑上）。
 */
function glowStroke(ctx: CanvasRenderingContext2D, path: () => void, width: number, ramp: VFXRamp, alpha: number = 1): void {
    const M = VFX_PARTS.MAGIC;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.filter = `blur(${M.BLUR * activeBakeScale}px)`;
    ctx.globalAlpha = M.HALO_ALPHA * alpha;
    ctx.strokeStyle = ramp.main;
    ctx.lineWidth = width * M.HALO_WIDTH_MUL;
    path();
    ctx.stroke();
    ctx.filter = 'none';
    ctx.globalAlpha = M.CORE_ALPHA * alpha;
    ctx.strokeStyle = ramp.core;
    ctx.lineWidth = width;
    path();
    ctx.stroke();
    ctx.restore();
}

function circlePath(ctx: CanvasRenderingContext2D, r: number): () => void {
    return () => { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); };
}

/** 符文：在 (0,0) 附近、大小 s 的方框裡畫 2～3 筆；LION 圓潤（短線＋小圓弧），ASH 折線 */
function runeGlyph(ctx: CanvasRenderingContext2D, s: number, style: MagicCircleStyle, rng: () => number): void {
    ctx.beginPath();
    const strokes = 2 + Math.floor(rng() * 2);
    for (let k = 0; k < strokes; k++) {
        const x0 = (rng() - 0.5) * s, y0 = (rng() - 0.5) * s;
        if (style === 'LION' && rng() < VFX_PARTS.MAGIC.RUNE_ARC_CHANCE) {
            ctx.moveTo(x0 + s * VFX_PARTS.MAGIC.RUNE_ARC_RADIUS, y0);
            ctx.arc(x0, y0, s * VFX_PARTS.MAGIC.RUNE_ARC_RADIUS, 0, TAU * (0.5 + rng() * 0.5));
        } else {
            const x1 = (rng() - 0.5) * s, y1 = (rng() - 0.5) * s;
            ctx.moveTo(x0, y0);
            if (style === 'ASH') ctx.lineTo((x0 + x1) / 2 + (rng() - 0.5) * s * VFX_PARTS.MAGIC.RUNE_JAG_RANGE, (y0 + y1) / 2 + (rng() - 0.5) * s * VFX_PARTS.MAGIC.RUNE_JAG_RANGE);
            ctx.lineTo(x1, y1);
        }
    }
}

/**
 * 詠唱法陣（2026-10-19 重新設計，取代高速旋轉的實線六角環）：
 *  outer：光暈圓盤（中心淡、近外緣亮的透光感）＋雙同心圓＋一圈符文＋內側刻度
 *  inner：獅心六芒星（兩個交疊三角）／灰燼倒三角＋斷弧、內圓、頂點光點、中心柔光
 */
function bakeMagicCircle(ctx: CanvasRenderingContext2D, r: number, ramp: VFXRamp, layer: MagicCircleLayer, style: MagicCircleStyle, seed: number): void {
    const M = VFX_PARTS.MAGIC;
    if (layer === 'outer') {
        const D = M.DISC;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, withAlpha(ramp.main, D.CENTER_ALPHA));
        g.addColorStop(D.MID_STOP, withAlpha(ramp.main, D.MID_ALPHA));
        g.addColorStop(D.RIM_STOP, withAlpha(ramp.core, D.RIM_ALPHA));
        g.addColorStop(1, withAlpha(ramp.main, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        glowStroke(ctx, circlePath(ctx, r * M.RING_A.R), M.RING_A.W, ramp);
        glowStroke(ctx, circlePath(ctx, r * M.RING_B.R), M.RING_B.W, ramp);
        // 符文帶：沿切線方向排一圈
        const R = M.RUNES;
        const count = style === 'LION' ? R.COUNT_LION : R.COUNT_ASH;
        const rng = createPartRng(seed + VFX_PARTS.MAGIC.RUNE_SEED_OFFSET);
        // 光暈與芯各畫一次：每個符文用自己的種子重建，兩次筆畫相同
        const seeds = Array.from({ length: count }, () => Math.floor(rng() * VFX_PARTS.MAGIC.RUNE_SEED_RANGE));
        const drawRunes = () => {
            ctx.beginPath();
            for (let i = 0; i < count; i++) {
                const a = (i / count) * TAU;
                const local = createPartRng(seeds[i]);
                ctx.save();
                ctx.rotate(a);
                ctx.translate(r * R.R, 0);
                ctx.rotate(Math.PI / 2);
                runeGlyph(ctx, r * R.SIZE * 2, style, local);
                ctx.restore();
                ctx.stroke();
            }
        };
        ctx.save();
        ctx.lineCap = 'round';
        ctx.filter = `blur(${M.BLUR * activeBakeScale}px)`;
        ctx.globalAlpha = M.HALO_ALPHA * R.ALPHA;
        ctx.strokeStyle = ramp.main;
        ctx.lineWidth = R.W * M.HALO_WIDTH_MUL;
        drawRunes();
        ctx.filter = 'none';
        ctx.globalAlpha = M.CORE_ALPHA * R.ALPHA;
        ctx.strokeStyle = ramp.core;
        ctx.lineWidth = R.W;
        drawRunes();
        ctx.restore();
        // 刻度
        const T = M.TICKS;
        glowStroke(ctx, () => {
            ctx.beginPath();
            for (let i = 0; i < T.COUNT; i++) {
                const a = (i / T.COUNT) * TAU;
                const len = i % 2 === 0 ? T.LEN : T.LEN * 0.5;
                ctx.moveTo(Math.cos(a) * r * T.R, Math.sin(a) * r * T.R);
                ctx.lineTo(Math.cos(a) * r * (T.R - len), Math.sin(a) * r * (T.R - len));
            }
        }, T.W, ramp, T.ALPHA);
        return;
    }

    // inner
    const S = M.STAR;
    const sr = r * S.R;
    const verts: Array<[number, number]> = [];
    const triangle = (offset: number) => {
        for (let k = 0; k < 3; k++) {
            const a = VFX_PARTS.HEX.ANGLE_OFFSET_RAD + offset + (k / 3) * TAU;
            const x = Math.cos(a) * sr, y = Math.sin(a) * sr;
            verts.push([x, y]);
            if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
    };
    if (style === 'LION') {
        glowStroke(ctx, () => { ctx.beginPath(); triangle(-Math.PI / 2); triangle(Math.PI / 2); }, S.W, ramp);
    } else {
        // 倒三角（尖端朝向鏡頭前方）＋三段斷弧
        glowStroke(ctx, () => { ctx.beginPath(); triangle(Math.PI / 2); }, S.W, ramp);
        const A = M.ASH_ARCS;
        glowStroke(ctx, () => {
            ctx.beginPath();
            for (let i = 0; i < A.COUNT; i++) {
                const a0 = (i / A.COUNT) * TAU + VFX_PARTS.MAGIC.ASH_ARC_OFFSET;
                ctx.moveTo(Math.cos(a0) * r * A.R, Math.sin(a0) * r * A.R);
                ctx.arc(0, 0, r * A.R, a0, a0 + A.SPAN_RAD);
            }
        }, A.W, ramp);
    }
    glowStroke(ctx, circlePath(ctx, r * M.INNER_RING.R), M.INNER_RING.W, ramp);
    // 頂點光點與中心柔光（柔邊漸層，不描邊）
    const node = (x: number, y: number, rr: number, alpha: number) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
        g.addColorStop(0, withAlpha(ramp.core, alpha));
        g.addColorStop(VFX_PARTS.MAGIC.NODE_MAIN_STOP, withAlpha(ramp.main, alpha * VFX_PARTS.MAGIC.NODE_MAIN_ALPHA));
        g.addColorStop(1, withAlpha(ramp.main, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    };
    const nr = Math.max(VFX_PARTS.MAGIC.NODE_MIN_RADIUS, r * M.NODES.R) * VFX_PARTS.MAGIC.NODE_RADIUS_SCALE;
    const seen = new Set<string>();
    for (const [x, y] of verts) {
        const k = `${x.toFixed(2)},${y.toFixed(2)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        node(x, y, nr, M.NODES.ALPHA);
    }
    node(0, 0, r * M.CORE.R, M.CORE.ALPHA);
}

/** 光柱（六角稜柱）：錨點在底部中央，往上延伸 height，頂端淡出。正面最亮，左側面受光、右側面背光。 */
/**
 * 六角稜柱（錨點＝底面中心，往上長 h）：側面漸層填色 → 垂直稜線 → 頂蓋 → 底面輪廓。
 * 面朝向以邊中點的螢幕 Y 判斷（> 0＝朝向鏡頭）；glass 先畫背面再畫正面。
 */
function bakePrism(ctx: CanvasRenderingContext2D, r: number, h: number, ramp: VFXRamp, layout: HexLayout, style: PrismStyle): void {
    const S = style === 'glass' ? VFX_PARTS.PRISM.GLASS : VFX_PARTS.PRISM.SOLID;
    const v = HexGeometry.getVertices(r, true, layout);
    const side = ctx.createLinearGradient(0, -h, 0, 0);
    side.addColorStop(0, withAlpha(ramp.main, S.SIDE_TOP));
    side.addColorStop(1, withAlpha(ramp.main, S.SIDE_BASE));
    const edgeAt = [false, false, false, false, false, false];
    ctx.fillStyle = side;
    for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < VFX_PARTS.HEX.SIDES; i++) {
            const j = (i + 1) % VFX_PARTS.HEX.SIDES;
            const front = v[i].y + v[j].y > 0;
            if (front !== (pass === 1)) continue;
            if (!front && !S.BACK_FACES) continue;
            ctx.beginPath();
            ctx.moveTo(v[i].x, v[i].y);
            ctx.lineTo(v[j].x, v[j].y);
            ctx.lineTo(v[j].x, v[j].y - h);
            ctx.lineTo(v[i].x, v[i].y - h);
            ctx.closePath();
            ctx.fill();
            edgeAt[i] = true;
            edgeAt[j] = true;
        }
    }
    ctx.strokeStyle = withAlpha(ramp.core, S.EDGE_ALPHA);
    ctx.lineWidth = S.EDGE_W;
    ctx.beginPath();
    for (let i = 0; i < VFX_PARTS.HEX.SIDES; i++) {
        if (!edgeAt[i]) continue;
        ctx.moveTo(v[i].x, v[i].y);
        ctx.lineTo(v[i].x, v[i].y - h);
    }
    ctx.stroke();
    const hexAt = (dy: number) => {
        ctx.beginPath();
        ctx.moveTo(v[0].x, v[0].y + dy);
        for (let i = 1; i < VFX_PARTS.HEX.SIDES; i++) ctx.lineTo(v[i].x, v[i].y + dy);
        ctx.closePath();
    };
    hexAt(-h);
    ctx.fillStyle = withAlpha(ramp.main, S.CAP_FILL);
    ctx.fill();
    ctx.strokeStyle = withAlpha(ramp.core, S.CAP_EDGE_ALPHA);
    ctx.lineWidth = S.CAP_EDGE_W;
    ctx.stroke();
    if (S.BASE_EDGE_ALPHA > 0) {
        hexAt(0);
        ctx.strokeStyle = withAlpha(ramp.main, S.BASE_EDGE_ALPHA);
        ctx.lineWidth = S.EDGE_W;
        ctx.stroke();
    }
}

/**
 * 六角結界罩（錨點＝底面中心）：外緣越斜越亮的殼 → 各格玻璃面 → 格線光暈與細線（朝向鏡頭的亮、背面的暗）→ 貼地底環。
 * 中央保持透明，裡面的單位看得清楚。
 */
function bakeDome(ctx: CanvasRenderingContext2D, r: number, ramp: VFXRamp): void {
    const D = VFX_PARTS.DOME;
    const shell = () => {
        ctx.beginPath();
        ctx.arc(0, 0, r, Math.PI, TAU);
        ctx.ellipse(0, 0, r, r * ISO_SCALE_Y, 0, 0, Math.PI);
        ctx.closePath();
    };
    const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    rim.addColorStop(0, withAlpha(ramp.main, D.SHELL_ALPHA));
    rim.addColorStop(D.RIM_START, withAlpha(ramp.main, D.SHELL_ALPHA));
    rim.addColorStop(1, withAlpha(ramp.main, D.RIM_ALPHA));
    ctx.fillStyle = rim;
    shell();
    ctx.fill();

    const rng = createPartRng(D.CELL_SEED);
    const edges = new Map<string, [number, number, number, number, number]>();
    for (const cell of domeCells(D.RINGS)) {
        ctx.beginPath();
        for (const p of cell) ctx.lineTo(p.x * r, p.y * r);
        ctx.closePath();
        ctx.fillStyle = withAlpha(ramp.main, rng() * D.CELL_ALPHA);
        ctx.fill();
        cell.forEach((a, i) => {
            const b = cell[(i + 1) % cell.length];
            // 相鄰兩格共用一條邊，只畫一次（疊加會變亮）
            const key = `${Math.round((a.x + b.x) * 1e3)},${Math.round((a.y + b.y) * 1e3)},${Math.round((a.facing + b.facing) * 1e3)}`;
            edges.set(key, [a.x * r, a.y * r, b.x * r, b.y * r, (a.facing + b.facing) / 2]);
        });
    }
    const strokeEdges = (width: number, color: string, alpha: number) => {
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        for (const [x0, y0, x1, y1, facing] of edges.values()) {
            ctx.strokeStyle = withAlpha(color, alpha * (D.BACK + (D.FRONT - D.BACK) * Math.max(0, facing)));
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
        }
    };
    strokeEdges(r * D.GLOW_W, ramp.main, D.GLOW_ALPHA);
    strokeEdges(Math.max(1, r * D.LINE_W), ramp.core, 1);

    const base = (from: number, alpha: number) => {
        const arc = () => { ctx.beginPath(); ctx.ellipse(0, 0, r, r * ISO_SCALE_Y, 0, from, from + Math.PI); };
        ctx.filter = `blur(${D.BLUR * activeBakeScale}px)`;
        ctx.strokeStyle = withAlpha(ramp.main, alpha);
        ctx.lineWidth = r * D.GLOW_W;
        arc();
        ctx.stroke();
        ctx.filter = 'none';
        ctx.strokeStyle = withAlpha(ramp.core, alpha);
        ctx.lineWidth = r * D.BASE_W;
        arc();
        ctx.stroke();
    };
    base(Math.PI, D.BASE_BACK);
    base(0, 1);
}

/** 火花拖尾：頭端在錨點（朝 +x），尾巴往 -x 漸細淡出。 */
function bakeSpark(ctx: CanvasRenderingContext2D, len: number, ramp: VFXRamp): void {
    const C = VFX_PARTS.SPARK;
    const t = Math.max(1, len * C.THICK_RATIO);
    const g = ctx.createLinearGradient(-len, 0, 0, 0);
    g.addColorStop(0, withAlpha(ramp.dark, 0));
    g.addColorStop(C.MAIN_STOP, withAlpha(ramp.main, C.MAIN_ALPHA));
    g.addColorStop(1, ramp.core);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.lineTo(0, -t / 2); ctx.lineTo(0, t / 2);
    ctx.closePath();
    ctx.fill();
    bakeGlow(ctx, Math.max(2, len * C.HEAD_GLOW_RATIO), ramp, true);
}

function bakeDroplet(ctx: CanvasRenderingContext2D, s: number, ramp: VFXRamp): void {
    const C = VFX_PARTS.DROPLET;
    const r = s * C.BODY_RATIO;
    ctx.fillStyle = ramp.main;
    ctx.beginPath();
    ctx.moveTo(0, -r * C.TIP_RATIO);
    ctx.quadraticCurveTo(r, -r * VFX_PARTS.DROPLET.SHOULDER_Y, r, r * VFX_PARTS.DROPLET.BODY_CENTER_Y);
    ctx.arc(0, r * VFX_PARTS.DROPLET.BODY_CENTER_Y, r, 0, Math.PI);
    ctx.quadraticCurveTo(-r, -r * VFX_PARTS.DROPLET.SHOULDER_Y, 0, -r * C.TIP_RATIO);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ramp.dark;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = ramp.core;
    ctx.beginPath();
    ctx.arc(-r * VFX_PARTS.DROPLET.HIGHLIGHT_X, 0, r * C.HIGHLIGHT_RATIO, 0, TAU);
    ctx.fill();
}

/**
 * 光束磚（x 0→TILE_LEN，y 以中線為 0）。左右兩端必須能首尾相接：漸層只沿 y、虛線與珠鏈週期整除磚長、
 * 鋸齒折線兩端回到中線。執行期由 PartPainter.drawBeam 沿光束平鋪。
 */
function bakeBeam(ctx: CanvasRenderingContext2D, w: number, ramp: VFXRamp, edge: BeamEdge, seed: number, frame: number): void {
    const B = VFX_PARTS.BEAM;
    const L = B.TILE_LEN;
    const hh = (w * B.HALO_RATIO) / 2;
    if (edge === 'zigzag') {
        // 閃電：每個影格一條不同的折線（三層描邊），兩端固定在中線
        const rng = createPartRng(seed * VFX_PARTS.BEAM.FRAME_SEED_MULT + frame);
        const pts: Array<[number, number]> = [];
        for (let i = 0; i <= B.ZIGZAG_POINTS; i++) {
            const edgePt = i === 0 || i === B.ZIGZAG_POINTS;
            pts.push([(i / B.ZIGZAG_POINTS) * L, edgePt ? 0 : (rng() * 2 - 1) * w * B.ZIGZAG_AMP]);
        }
        ctx.lineJoin = 'round';
        const stroke = (width: number, style: string) => {
            ctx.strokeStyle = style;
            ctx.lineWidth = width;
            ctx.beginPath();
            pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.stroke();
        };
        stroke(hh, withAlpha(ramp.main, B.HALO_ALPHA));
        stroke(Math.max(1, w * B.ZIGZAG_MAIN_W), ramp.main);
        stroke(Math.max(1, w * B.ZIGZAG_CORE_W), ramp.core);
        return;
    }
    // 光暈
    const halo = ctx.createLinearGradient(0, -hh, 0, hh);
    halo.addColorStop(0, withAlpha(ramp.dark, 0));
    halo.addColorStop(0.5, withAlpha(ramp.main, B.HALO_ALPHA));
    halo.addColorStop(1, withAlpha(ramp.dark, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, -hh, L, hh * 2);
    // 管身（與舊 drawLayeredBeam 同樣的 0.35／0.5／0.65 色標）
    const m = (w * B.MAIN_RATIO) / 2;
    const tube = ctx.createLinearGradient(0, -m, 0, m);
    tube.addColorStop(0, withAlpha(ramp.main, 0));
    tube.addColorStop(VFX_PARTS.BEAM.TUBE_MAIN_STOP_LOW, ramp.main);
    tube.addColorStop(0.5, ramp.core);
    tube.addColorStop(VFX_PARTS.BEAM.TUBE_MAIN_STOP_HIGH, ramp.main);
    tube.addColorStop(1, withAlpha(ramp.main, 0));
    ctx.fillStyle = tube;
    ctx.fillRect(0, -m, L, m * 2);
    // 最內芯
    const c = Math.max(0.5, (w * B.CORE_RATIO) / 2);
    ctx.fillStyle = ramp.core;
    ctx.fillRect(0, -c, L, c * 2);
    if (edge === 'dashed') {
        ctx.fillStyle = withAlpha(ramp.main, B.DASH_ALPHA);
        const off = w * B.DASH_OFFSET;
        for (let x = 0; x < L; x += B.DASH_PERIOD) {
            ctx.fillRect(x, -off - B.DASH_W / 2, B.DASH_ON, B.DASH_W);
            ctx.fillRect(x, off - B.DASH_W / 2, B.DASH_ON, B.DASH_W);
        }
    } else if (edge === 'beads') {
        const r = Math.max(1, w * B.BEAD_R);
        for (let x = B.BEAD_PERIOD / 2; x < L; x += B.BEAD_PERIOD) {
            ctx.fillStyle = ramp.main;
            ctx.beginPath(); ctx.arc(x, 0, r * VFX_PARTS.BEAM.BEAD_OUTER_SCALE, 0, TAU); ctx.fill();
            ctx.fillStyle = ramp.core;
            ctx.beginPath(); ctx.arc(x, 0, r, 0, TAU); ctx.fill();
        }
    }
}

/** 光砲本體磚：光暈 → 起伏的外鞘 → 竄動的流線 → 白熱芯。所有波形以磚長為週期，首尾無縫。 */
function bakeLance(ctx: CanvasRenderingContext2D, w: number, ramp: VFXRamp, frame: number, solid: boolean): void {
    const C = VFX_PARTS.LANCE;
    const L = C.TILE_LEN;
    const hh = (w * C.HALO_RATIO) / 2;
    const halo = ctx.createLinearGradient(0, -hh, 0, hh);
    halo.addColorStop(0, withAlpha(ramp.dark, 0));
    halo.addColorStop(0.5, withAlpha(ramp.main, C.HALO_ALPHA));
    halo.addColorStop(1, withAlpha(ramp.dark, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, -hh, L, hh * 2);

    const rng = createPartRng(C.SHEATH_SEED);
    /** 上下緣各自起伏的帶子（half＝半寬，wave＝起伏幅度） */
    const band = (half: number, wave: number, style: string) => {
        const phase = [rng() * TAU, rng() * TAU, rng() * TAU, rng() * TAU];
        const edge = (x: number, side: number) => half + wave * (Math.sin((x / L) * TAU * 2 + phase[side]) + Math.sin((x / L) * TAU * 3 + phase[side + 2]));
        ctx.fillStyle = style;
        ctx.beginPath();
        for (let x = 0; x <= L; x += C.STEP) ctx.lineTo(x, -edge(x, 0));
        for (let x = L; x >= 0; x -= C.STEP) ctx.lineTo(x, edge(x, 1));
        ctx.closePath();
        ctx.fill();
    };
    // 實色色階（血）用一般混合：外鞘最外層壓暗、亮芯收窄，才不會整條變粉
    for (let i = 0; i < C.SHEATH_LAYERS; i++) band(w * (C.SHEATH_HALF - i * C.SHEATH_STEP), w * C.SHEATH_WAVE, solid && i === 0 ? withAlpha(ramp.dark, C.SOLID_SHEATH_ALPHA) : withAlpha(ramp.main, C.SHEATH_ALPHA));

    const streakRng = createPartRng(C.SHEATH_SEED + 1 + frame);
    ctx.lineCap = 'round';
    for (let i = 0; i < C.STREAKS; i++) {
        const len = C.STREAK_LEN[0] + streakRng() * (C.STREAK_LEN[1] - C.STREAK_LEN[0]);
        const x = streakRng() * L;
        const y = (streakRng() * 2 - 1) * w * C.STREAK_SPREAD;
        ctx.lineWidth = w * (C.STREAK_W[0] + streakRng() * (C.STREAK_W[1] - C.STREAK_W[0]));
        ctx.strokeStyle = withAlpha(ramp.core, C.STREAK_ALPHA);
        // 跨過磚尾的流線在磚頭再畫一次，接縫才連得起來
        for (const ox of [x - L, x]) {
            ctx.beginPath();
            ctx.moveTo(ox, y);
            ctx.lineTo(ox + len, y);
            ctx.stroke();
        }
    }
    band(w * C.CORE_HALF, w * C.CORE_WAVE, ramp.main);
    const inner = solid ? C.SOLID_CORE_INNER : C.CORE_INNER;
    band(w * C.CORE_HALF * inner, w * C.CORE_WAVE * inner, ramp.core);
}

/** 繞著光砲的一股螺旋：一個磚長一圈，線上帶亮點。背面那股由 PartPainter 錯開半圈、調淡重畫。 */
function bakeHelix(ctx: CanvasRenderingContext2D, w: number, ramp: VFXRamp): void {
    const C = VFX_PARTS.LANCE;
    const L = C.TILE_LEN;
    const y = (x: number) => Math.sin((x / L) * TAU) * w * C.HELIX_AMP;
    const stroke = (width: number, style: string) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let x = -C.STEP; x <= L + C.STEP; x += C.STEP) ctx.lineTo(x, y(x));
        ctx.stroke();
    };
    ctx.lineJoin = 'round';
    stroke(w * C.HELIX_GLOW_W, withAlpha(ramp.main, C.HELIX_GLOW_ALPHA));
    stroke(w * C.HELIX_W, ramp.core);
    ctx.fillStyle = ramp.core;
    for (let i = 0; i < C.HELIX_BEADS; i++) {
        const x = ((i + 0.5) / C.HELIX_BEADS) * L;
        ctx.beginPath();
        ctx.arc(x, y(x), w * C.HELIX_BEAD_R, 0, TAU);
        ctx.fill();
    }
}

/**
 * 投射物本體（指向 +x，中心在原點，長度 L）。實體外形（箭、斧、炸彈、鉤）用一般混合：主色填色＋暗色描邊＋左上受光的核心色高光；
 * 能量外形（能量彈、法球）用加法：由核心往外變暗。拖尾與頭部光暈是另外的零件（ProjectilePartPainter）。
 */
function bakeMissile(ctx: CanvasRenderingContext2D, shape: MissileShape, L: number, ramp: VFXRamp): void {
    const C = VFX_PARTS.MISSILE;
    const h = L / 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = C.OUTLINE_W;
    ctx.strokeStyle = ramp.dark;
    if (shape === 'arrow') {
        const A = C.ARROW;
        // 桿身
        ctx.fillStyle = ramp.main;
        ctx.fillRect(-h, -L * A.SHAFT_W / 2, L * (0.5 + A.HEAD_START), L * A.SHAFT_W);
        // 尾羽（上下兩片）
        for (const sgn of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(-h, 0);
            ctx.lineTo(-h + L * A.FLETCH_LEN * VFX_PARTS.MISSILE.ARROW.FLETCH_PEAK, sgn * L * A.FLETCH_HALF);
            ctx.lineTo(-h + L * A.FLETCH_LEN, sgn * L * A.FLETCH_HALF);
            ctx.lineTo(-h + L * A.FLETCH_LEN * VFX_PARTS.MISSILE.ARROW.FLETCH_ROOT, 0);
            ctx.closePath();
            ctx.fillStyle = sgn < 0 ? ramp.core : ramp.main;
            ctx.fill(); ctx.stroke();
        }
        // 箭頭：六角菱形（ART_SPEC §0 六角骨架）
        ctx.beginPath();
        ctx.moveTo(h, 0);
        ctx.lineTo(L * A.HEAD_START + L * VFX_PARTS.MISSILE.ARROW.HEAD_SHOULDER, -L * A.HEAD_HALF);
        ctx.lineTo(L * A.HEAD_START, -L * A.HEAD_HALF * 0.5);
        ctx.lineTo(L * A.HEAD_START, L * A.HEAD_HALF * 0.5);
        ctx.lineTo(L * A.HEAD_START + L * VFX_PARTS.MISSILE.ARROW.HEAD_SHOULDER, L * A.HEAD_HALF);
        ctx.closePath();
        ctx.fillStyle = ramp.core;
        ctx.fill(); ctx.stroke();
        return;
    }
    if (shape === 'bolt') {
        const B = C.BOLT;
        const crystal = (scale: number) => {
            ctx.beginPath();
            ctx.moveTo(h * scale, 0);
            ctx.lineTo(L * B.FRONT * scale, -L * B.WAIST_HALF * scale);
            ctx.lineTo(-L * B.BACK * scale, -L * B.WAIST_HALF * scale);
            ctx.lineTo(-h * scale, 0);
            ctx.lineTo(-L * B.BACK * scale, L * B.WAIST_HALF * scale);
            ctx.lineTo(L * B.FRONT * scale, L * B.WAIST_HALF * scale);
            ctx.closePath();
        };
        crystal(1);
        ctx.fillStyle = withAlpha(ramp.main, VFX_PARTS.MISSILE.BOLT.MAIN_ALPHA);
        ctx.fill();
        crystal(B.CORE_SCALE);
        ctx.fillStyle = ramp.core;
        ctx.fill();
        return;
    }
    if (shape === 'orb') {
        const O = C.ORB;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, h);
        g.addColorStop(0, ramp.core);
        g.addColorStop(O.CORE, withAlpha(ramp.main, O.HALO_ALPHA));
        g.addColorStop(1, withAlpha(ramp.dark, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, h, 0, TAU); ctx.fill();
        ctx.fillStyle = ramp.core;
        hexPath(ctx, L * O.CORE * 0.5);
        ctx.fill();
        return;
    }
    if (shape === 'axe') {
        const X = C.AXE;
        ctx.fillStyle = ramp.dark;
        ctx.fillRect(-h, -L * X.HANDLE_W / 2, L, L * X.HANDLE_W);
        // 月牙刃：外緣弧＋內緣直線，刃口用核心色
        ctx.beginPath();
        ctx.moveTo(L * X.BLADE_START, -L * X.BLADE_HALF);
        ctx.quadraticCurveTo(h + L * X.BLADE_BULGE, 0, L * X.BLADE_START, L * X.BLADE_HALF);
        ctx.lineTo(L * X.BLADE_START + L * VFX_PARTS.MISSILE.AXE.INNER_NOTCH, 0);
        ctx.closePath();
        ctx.fillStyle = ramp.main;
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = ramp.core;
        ctx.lineWidth = C.OUTLINE_W * VFX_PARTS.MISSILE.AXE.EDGE_WIDTH_MULT;
        ctx.beginPath();
        ctx.moveTo(L * X.BLADE_START + L * VFX_PARTS.MISSILE.AXE.EDGE_INSET, -L * X.BLADE_HALF * VFX_PARTS.MISSILE.AXE.EDGE_HALF);
        ctx.quadraticCurveTo(h + L * X.BLADE_BULGE * VFX_PARTS.MISSILE.AXE.EDGE_BULGE, 0, L * X.BLADE_START + L * VFX_PARTS.MISSILE.AXE.EDGE_INSET, L * X.BLADE_HALF * VFX_PARTS.MISSILE.AXE.EDGE_HALF);
        ctx.stroke();
        return;
    }
    if (shape === 'bomb') {
        const M = C.BOMB;
        const r = L * M.BODY;
        ctx.fillStyle = ramp.dark;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = ramp.main;
        ctx.stroke();
        ctx.fillStyle = withAlpha(ramp.core, VFX_PARTS.MISSILE.BOMB.HIGHLIGHT_ALPHA);
        ctx.beginPath(); ctx.arc(-r * VFX_PARTS.MISSILE.BOMB.HIGHLIGHT_OFFSET, -r * VFX_PARTS.MISSILE.BOMB.HIGHLIGHT_OFFSET, r * VFX_PARTS.MISSILE.BOMB.HIGHLIGHT_RADIUS, 0, TAU); ctx.fill();
        // 引信＋火花（朝飛行方向的後上方）
        ctx.strokeStyle = ramp.main;
        ctx.lineWidth = C.OUTLINE_W * VFX_PARTS.MISSILE.BOMB.FUSE_WIDTH_MULT;
        ctx.beginPath(); ctx.moveTo(-r * VFX_PARTS.MISSILE.BOMB.FUSE_X, -r * VFX_PARTS.MISSILE.BOMB.FUSE_Y); ctx.lineTo(-r * VFX_PARTS.MISSILE.BOMB.FUSE_X - L * M.FUSE_LEN, -r * VFX_PARTS.MISSILE.BOMB.FUSE_Y - L * M.FUSE_LEN); ctx.stroke();
        bakeGlowAt(ctx, -r * VFX_PARTS.MISSILE.BOMB.FUSE_X - L * M.FUSE_LEN, -r * VFX_PARTS.MISSILE.BOMB.FUSE_Y - L * M.FUSE_LEN, Math.max(2, L * M.SPARK), ramp);
        return;
    }
    // hook：短索＋鉤頭（J 形）＋倒刺
    const K = C.HOOK;
    const r = L * K.R;
    ctx.strokeStyle = ramp.main;
    ctx.lineWidth = L * K.LINE_W;
    ctx.beginPath();
    ctx.moveTo(L * K.SHAFT_FROM, 0);
    ctx.lineTo(h - r, 0);
    ctx.arc(h - r, r, r, -Math.PI / 2, Math.PI * HOOK_ARC_END);
    ctx.stroke();
    ctx.fillStyle = ramp.core;
    ctx.beginPath();
    const bx = h - r + Math.cos(Math.PI * HOOK_ARC_END) * r;
    const by = r + Math.sin(Math.PI * HOOK_ARC_END) * r;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - L * K.BARB, by - L * K.BARB * VFX_PARTS.MISSILE.HOOK.BARB_UP);
    ctx.lineTo(bx + L * K.BARB * VFX_PARTS.MISSILE.HOOK.BARB_RIGHT, by - L * K.BARB * VFX_PARTS.MISSILE.HOOK.BARB_LOWER);
    ctx.closePath();
    ctx.fill();
}

/** 在 (x, y) 畫一顆硬光點（bakeGlow 的平移版，炸彈引信火花用）。 */
function bakeGlowAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ramp: VFXRamp): void {
    ctx.save();
    ctx.translate(x, y);
    bakeGlow(ctx, r, ramp, true);
    ctx.restore();
}
