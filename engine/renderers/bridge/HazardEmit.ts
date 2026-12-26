// ╔══════════════════════════════════════════════════════════╗
// ║  HazardEmit — 危害區直出（開案書 render-arch/seams.md 包 1）║
// ║  職責：HAZARD op 不經記錄畫筆（MaskRecorder），直接用 painter ║
// ║        共用的版面算法（HazardPainter.layout、drawPart 的      ║
// ║        placePart、液面的 liquidPlacement）寫成 BridgeFrame 的 ║
// ║        紀錄。檢查模式再和記錄畫筆那條路逐筆比對。            ║
// ║  上游：BridgeCapture（HAZARD op）。                          ║
// ║  下游：BridgeFrame（和記錄畫筆路徑寫同一種紀錄、寫進同一個   ║
// ║        frame 的同一段的位置，所以橋那一側完全不知道差別）。    ║
// ║  [ARCH] 層序：直出的紀錄寫在 HAZARD op 在 RenderList 的位置  ║
// ║  （橋→火→橋保持交錯）；不另開 frame、不整層先畫或後畫。     ║
// ║  [ARCH] 每個欄位和 記錄畫筆（MaskRecorder）寫出來的          ║
// ║  同一筆逐項相等：座標＝平移、垂直壓扁、旋轉的矩陣乘 (dx, dy)； ║
// ║  整張圖的來源矩形；平面＝drawPart 的 ground 標記（液面沒有    ║
// ║  標記，吃 HAZARD 段的預設）；planeY 的規則同 flush（貼地＝     ║
// ║  groundPlaneY，直立＝uprightPlaneY）。這裡不做第二套版面算法。║
// ║  [ARCH] 正式提交時把同一筆零件光交給橋的候選緩衝。        ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import { R3D_BRIDGE } from '../../../constants/render3d';
import { SurfacePainter, createLiquidPlacement } from '../../graphics/painters/SurfacePainter';
import {
    createPartPlacement, placePart, type DrawPartOptions, type PartPlacement, type PartSprite,
} from '../vfxparts/VFXPartStore';
import type { HazardSink } from '../grid/painters/HazardPainter';
import type { PartInstanceSink } from '../vfxparts/PartLayerPainter';
import {
    BRIDGE_SEGMENT_PLANE, BridgeBlend, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, bridgeBlendOf, imageHeight, imageWidth,
    type BridgeFrame, type BridgePlaneKind,
} from './BridgeFrame';
import type { EventLightCandidates } from './EventLightCandidates';

/** 危害直出的模式：ON＝直出（預設）、OFF＝走記錄畫筆（對照組）、CHECK＝兩條路都跑逐筆比對（留下記錄畫筆那一份） */
export const HazardDirectMode = { ON: 0, OFF: 1, CHECK: 2 } as const;
export type HazardDirectModeKind = typeof HazardDirectMode[keyof typeof HazardDirectMode];

/** 網址的 hazdirect 參數 → 模式（沒設或 1＝直出、0＝記錄畫筆、check＝比對） */
export function readHazardDirectMode(search: string): HazardDirectModeKind {
    const raw = new URLSearchParams(search).get(R3D_BRIDGE.HAZARD_DIRECT_QUERY_KEY);
    if (raw === '0') return HazardDirectMode.OFF;
    if (raw === 'check') return HazardDirectMode.CHECK;
    return HazardDirectMode.ON;
}

/** 檢查模式的結果（累計） */
export interface HazardCheckStats {
    /** 比對過的危害格數 */
    ops: number;
    /** 比對過的四邊形數 */
    quads: number;
    /** 兩條路的四邊形數不同的 op 數 */
    countMismatch: number;
    /** 有欄位對不上的四邊形數 */
    fieldMismatch: number;
    /** 幾何欄位（ox、oy、ux、uy、vx、vy、planeY）的最大絕對差，與不透明度的最大絕對差 */
    maxGeomDiff: number;
    maxAlphaDiff: number;
    /** 第一個對不上的描述（除錯用） */
    firstMismatch: string;
}

export function createHazardCheckStats(): HazardCheckStats {
    return { ops: 0, quads: 0, countMismatch: 0, fieldMismatch: 0, maxGeomDiff: 0, maxAlphaDiff: 0, firstMismatch: '' };
}

/** 幾何欄位容許的絕對誤差（世界 px）：兩條路的矩陣乘法順序不同，差在浮點尾數 */
const GEOM_TOLERANCE = 1e-6;
/** 不透明度容許的絕對誤差 */
const ALPHA_TOLERANCE = 1e-9;
/** 零件與液面貼圖的染色都是白 */
const WHITE = 1;
const HAZARD_SEGMENT = BridgeSegment.HAZARD;

export class HazardEmitter implements HazardSink {
    private out: BridgeFrame | null = null;
    private groundPlaneY = 0;
    private uprightPlaneY = 0;
    private lights: Pick<EventLightCandidates, 'add'> | null = null;
    private readonly placement: PartPlacement = createPartPlacement();
    private readonly liquidP = createLiquidPlacement();

    /** 之後的紀錄寫進 out（HAZARD 段）；planeY 的兩個值同 BridgeCapture.flush（貼地、直立） */
    public begin(out: BridgeFrame, groundPlaneY: number, uprightPlaneY: number, lights: Pick<EventLightCandidates, 'add'> | null = null): void {
        this.out = out;
        this.groundPlaneY = groundPlaneY;
        this.uprightPlaneY = uprightPlaneY;
        this.lights = lights;
    }

    /** 只送光（HazardSink.lightOnly）：和 part 送的是同一筆 */
    public readonly lightOnly: PartInstanceSink = {
        part: (sprite, x, y, opts) => {
            if (!sprite.light || !placePart(sprite, x, y, opts, opts.scale ?? 1, 1, this.placement)) return;
            const ground = opts.ground === true;
            this.lights?.add(x, y, ground ? this.groundPlaneY : this.uprightPlaneY, ground, sprite.light, opts.scale ?? 1, this.placement.alpha);
        },
    };

    /** 一個零件實例（HazardSink／PartInstanceSink） */
    public part(sprite: PartSprite, x: number, y: number, opts: DrawPartOptions): void {
        const out = this.out;
        if (!out) return;
        const pl = this.placement;
        if (!placePart(sprite, x, y, opts, opts.scale ?? 1, 1, pl)) return;
        const blend = bridgeBlendOf(pl.blend);
        if (blend === null) {
            out.stats.badBlend++;
            return;
        }
        const iw = imageWidth(pl.img), ih = imageHeight(pl.img);
        if (!(iw > 0 && ih > 0)) return;

        const ground = opts.ground === true;
        const plane: BridgePlaneKind = ground ? BridgePlane.GROUND : BridgePlane.UPRIGHT;
        let a = 1;
        let b = 0;
        let c = 0;
        let d = pl.sy;
        if (pl.transformed) {
            const cos = Math.cos(pl.rot);
            const sin = Math.sin(pl.rot);
            a = cos;
            b = pl.sy * sin;
            c = -sin;
            d = pl.sy * cos;
        }
        const q = out.next(pl.img, iw, ih);
        if (pl.srcW > 0) { q.sx = pl.srcX; q.sy = pl.srcY; q.sw = pl.srcW; q.sh = pl.srcH; }
        else { q.sx = 0; q.sy = 0; q.sw = iw; q.sh = ih; }
        q.ox = a * pl.dx + c * pl.dy + pl.tx;
        q.oy = b * pl.dx + d * pl.dy + pl.ty;
        q.ux = a * pl.w;
        q.uy = b * pl.w;
        q.vx = c * pl.h;
        q.vy = d * pl.h;
        q.alpha = pl.alpha;
        q.r = WHITE; q.g = WHITE; q.b = WHITE;
        q.blend = blend;
        q.plane = plane;
        q.planeY = ground ? this.groundPlaneY : this.uprightPlaneY;
        q.segment = HAZARD_SEGMENT;
        q.clip = NO_BRIDGE_CLIP;
        if (sprite.light) this.lights?.add(x, y, q.planeY, ground, sprite.light, opts.scale ?? 1, pl.alpha);
    }

    /** 液面底（HazardSink）：吃 HAZARD 段的預設平面，混合是 source-over */
    public liquid(x: number, y: number, color: string, time: number, intensity: number, layout: HexLayout, variant: number, phase: number, fade: number): void {
        const out = this.out;
        if (!out) return;
        // 畫筆那條路（MaskRecorder.blendFor）alpha <= 0 不記錄
        if (fade <= 0) return;
        const p = this.liquidP;
        SurfacePainter.liquidPlacement(x, y, color, time, intensity, layout, variant, phase, p);
        const iw = imageWidth(p.sheet), ih = imageHeight(p.sheet);
        if (!(iw > 0 && ih > 0)) return;
        const q = out.next(p.sheet, iw, ih);
        q.sx = p.sx; q.sy = p.sy; q.sw = p.sw; q.sh = p.sh;
        q.ox = p.dx;
        q.oy = p.dy;
        q.ux = p.dw;
        q.uy = 0;
        q.vx = 0;
        q.vy = p.dh;
        q.alpha = fade;
        q.r = WHITE; q.g = WHITE; q.b = WHITE;
        q.blend = BridgeBlend.OVER;
        q.plane = BRIDGE_SEGMENT_PLANE[HAZARD_SEGMENT];
        q.planeY = q.plane === BridgePlane.GROUND ? this.groundPlaneY : this.uprightPlaneY;
        q.segment = HAZARD_SEGMENT;
        q.clip = NO_BRIDGE_CLIP;
    }
}

/** 逐筆比對：legacy 的 [l0, l1) 與 direct 的 [d0, d1)。數量不同記一次 countMismatch；逐筆比欄位 */
export function compareQuadRanges(stats: HazardCheckStats, legacy: BridgeFrame, l0: number, l1: number, direct: BridgeFrame, d0: number, d1: number, label: string): void {
    stats.ops++;
    const nl = l1 - l0;
    const nd = d1 - d0;
    if (nl !== nd) {
        stats.countMismatch++;
        if (!stats.firstMismatch) stats.firstMismatch = `${label}: legacy ${nl} quads, direct ${nd}`;
    }
    const n = Math.min(nl, nd);
    for (let i = 0; i < n; i++) {
        const l = legacy.at(l0 + i);
        const d = direct.at(d0 + i);
        stats.quads++;
        const geom = Math.max(
            Math.abs(l.ox - d.ox), Math.abs(l.oy - d.oy), Math.abs(l.ux - d.ux),
            Math.abs(l.uy - d.uy), Math.abs(l.vx - d.vx), Math.abs(l.vy - d.vy),
            Math.abs(l.planeY - d.planeY),
        );
        const alpha = Math.abs(l.alpha - d.alpha);
        if (geom > stats.maxGeomDiff) stats.maxGeomDiff = geom;
        if (alpha > stats.maxAlphaDiff) stats.maxAlphaDiff = alpha;
        const bad = l.image !== d.image || l.sx !== d.sx || l.sy !== d.sy || l.sw !== d.sw || l.sh !== d.sh
            || l.blend !== d.blend || l.plane !== d.plane || l.segment !== d.segment || l.clip !== d.clip
            || l.r !== d.r || l.g !== d.g || l.b !== d.b || geom > GEOM_TOLERANCE || alpha > ALPHA_TOLERANCE;
        if (bad) {
            stats.fieldMismatch++;
            if (!stats.firstMismatch) {
                stats.firstMismatch = `${label} #${i}: image ${l.image === d.image} src (${l.sx},${l.sy},${l.sw},${l.sh}) vs (${d.sx},${d.sy},${d.sw},${d.sh}) blend ${l.blend}/${d.blend} plane ${l.plane}/${d.plane} planeY ${l.planeY}/${d.planeY} seg ${l.segment}/${d.segment} clip ${l.clip}/${d.clip} geom ${geom} alpha ${l.alpha}/${d.alpha}`;
            }
        }
    }
}
