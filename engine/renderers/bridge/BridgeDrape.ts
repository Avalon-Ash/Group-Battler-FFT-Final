// ╔══════════════════════════════════════════════════════════╗
// ║ BridgeDrape — 貼地鋪設成員各記一次（RenderSpec §9、§15）   ║
// ║ 上游 GroundDrapeLayer；下游 BridgeLayer 送頂面實例。    ║
// ║ [ARCH] 貼頂面在 GPU 裁六角，懸空平面仍走一般四邊形。     ║
// ║ [ARCH] 事件光依原四邊形錨點找第一個保留該點的頂面。     ║
// ╚══════════════════════════════════════════════════════════╝

import { DrapeAccess } from '../grid/GroundPriority';
import type { HexLayout } from '../../../types';
import { GROUND_DRAPE, HEX_SIZE, ISO_SCALE_Y } from '../../../constants';
import { HexGeometry } from '../../graphics/utils/HexGeometry';
import type { DrapeMemberInfo, GroundDrapeLayer } from '../GroundDrape';
import { RenderOpType, type RenderOp, type RenderOpsView } from '../RenderList';
import type { PartLight } from '../vfxparts/PartSpec';
import { convexPlanes, MAX_CLIP_PLANES, NO_FLOOR, type MaskRecorder, type PartLightSink } from './MaskRecorder';
import { BRIDGE_PLANE_FLOATS, BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, bridgeBlendOf, type BridgeQuad } from './BridgeFrame';
import type { EventLightCandidates } from './EventLightCandidates';

/** 一格的六角裁切有幾個半平面 */
export const DRAPE_HEX_PLANES = 6;
/** 一格六角裁切佔幾個浮點數 */
const DRAPE_HEX_FLOATS = DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS;
/** 鋪設逐格裁切的六角半徑（世界 px，未投影）：比格子外擴一點，相鄰格的裁切重疊，接縫不露底 */
export const DRAPE_HEX_RADIUS = HEX_SIZE + GROUND_DRAPE.CLIP_EXPAND_PX;
export const DRAPE_HEX_HALF_H = DRAPE_HEX_RADIUS * ISO_SCALE_Y;
const STATS = ['nonBlit', 'badClip', 'badBlend', 'badState'] as const;
function buildUnitHexPlanes(layout: HexLayout): Float32Array {
    const verts = HexGeometry.getVertices(1, true, layout);
    const pts = new Float64Array(DRAPE_HEX_PLANES * 2);
    for (let i = 0; i < DRAPE_HEX_PLANES; i++) {
        pts[i * 2] = verts[i].x;
        pts[i * 2 + 1] = verts[i].y;
    }
    const planes = new Float32Array(DRAPE_HEX_FLOATS);
    convexPlanes(pts, DRAPE_HEX_PLANES, planes, 0);
    return planes;
}

/** 單位半徑（hexR＝1、中心原點）的六角半平面，平頂與尖頂各預先算一次；每格只縮放與平移，零配置 */
const UNIT_FLAT_PLANES = buildUnitHexPlanes('FLAT');
const UNIT_POINTY_PLANES = buildUnitHexPlanes('POINTY');

/**
 * 把「中心 (cx, cy)、未投影半徑 hexR 的那一格頂面六角」寫成 DRAPE_HEX_PLANES 個半平面（每個 BRIDGE_PLANE_FLOATS 個數：
 * a、b、c，a·x ＋ b·y ＋ c ≥ 0 是裡面；(a, b) 是單位長），從 out[offset] 起寫。座標是 2D 世界 px（畫出來的位置），
 * 六角在 Y 方向照 ISO_SCALE_Y 壓扁；頂點的位置和 HexGeometry 畫這一格頂面用的是同一組（layout 決定平頂或尖頂）。
 * hexR 由呼叫端給（鋪設用 DRAPE_HEX_RADIUS）。
 */
export function writeDrapeHexClip(out: Float32Array, offset: number, cx: number, cy: number, hexR: number, layout: HexLayout): void {
    const unit = layout === 'FLAT' ? UNIT_FLAT_PLANES : UNIT_POINTY_PLANES;
    for (let i = 0; i < DRAPE_HEX_PLANES; i++) {
        const src = i * BRIDGE_PLANE_FLOATS;
        const dst = offset + src;
        const nx = unit[src];
        const ny = unit[src + 1];
        out[dst] = nx;
        out[dst + 1] = ny;
        out[dst + 2] = unit[src + 2] * hexR - (nx * cx + ny * cy);
    }
}

interface Raised {
    q: number; r: number; start: number; end: number; emitted: boolean;
}

interface LightAnchor {
    light: PartLight | null; u: number; v: number; scale: number;
}

const BUCKET_PX = DRAPE_HEX_RADIUS;
const BUCKET_STRIDE = 0x10000;

function tileBucket(x: number, y: number): number {
    return Math.floor(x / BUCKET_PX) * BUCKET_STRIDE + Math.floor(y / BUCKET_PX);
}

export function drapePlaneY(op: Readonly<RenderOp>): number {
    return op.y - (op.ty - op.th);
}

export class BridgeDrape {
    public readonly surface = new BridgeFrame();
    public readonly tiles: Readonly<RenderOp>[] = [];
    /** 每筆表面的成員足跡與 reach，由 BridgeGeometry 送給 GPU。 */
    public readonly members: DrapeMemberInfo[] = [];
    private readonly raised = new BridgeFrame();
    private readonly raisedMembers: Raised[] = [];
    private raisedCount = 0;
    private target = this.surface;
    private anchors: LightAnchor[] = [];
    private readonly surfaceAnchors: LightAnchor[] = [];
    private readonly raisedAnchors: LightAnchor[] = [];
    private readonly holdLight: PartLightSink = {
        addQuad: (_frame, _q, light, u, v, scale) => {
            const i = this.target.count - 1;
            const a = this.anchors[i] ??= { light, u, v, scale };
            a.light = light; a.u = u; a.v = v; a.scale = scale;
            return true;
        },
    };
    private readonly info: DrapeMemberInfo = { x: 0, footY: 0, planeZ: NaN, ownQ: 0, ownR: 0, blend: 'source-over', reach: 0, cast: false };
    private readonly clipScratch = new Float32Array(MAX_CLIP_PLANES * BRIDGE_PLANE_FLOATS);
    private readonly hex = new Float32Array(DRAPE_HEX_FLOATS);
    private readonly buckets = new Map<number, number>();
    private readonly nextTile: number[] = [];
    /** 反向建立鏈結，onTile 以原成員、原四邊形順序收取。 */
    private readonly lightHead: number[] = [];
    private readonly nextLight: number[] = [];
    private minX = Infinity;
    private minY = Infinity;
    private maxX = -Infinity;
    private maxY = -Infinity;

    public prepare(drape: GroundDrapeLayer, rec: MaskRecorder, layout: HexLayout, t: number, out: BridgeFrame,
        ops: RenderOpsView, lights: EventLightCandidates | null): void {
        for (const a of this.surfaceAnchors) if (a) a.light = null;
        for (const a of this.raisedAnchors) if (a) a.light = null;
        this.surface.reset();
        this.tiles.length = 0;
        this.raised.reset();
        this.raisedCount = 0;
        this.minX = this.minY = Infinity;
        this.maxX = this.maxY = -Infinity;

        const info = this.info;
        for (let i = 0; i < drape.size; i++) {
            if (!drape.readMember(i, info)) continue;
            const raised = !Number.isNaN(info.planeZ);
            const blend = bridgeBlendOf(info.blend);
            if (blend === null) {
                out.stats.badBlend++;
                continue;
            }
            const frame = this.target = raised ? this.raised : this.surface;
            this.anchors = raised ? this.raisedAnchors : this.surfaceAnchors;
            const start = frame.count;
            const ctx = rec.begin(frame, BridgeSegment.DRAPE, NO_FLOOR, 0, 0, lights ? this.holdLight : null,
                raised ? 'source-over' : info.blend, blend === BridgeBlend.OVER ? null : blend);
            drape.paintEntry(i, ctx, layout, t);
            if (start === frame.count) continue;
            if (raised) {
                const m = this.raisedMembers[this.raisedCount++] ??= { q: 0, r: 0, start: 0, end: 0, emitted: false };
                m.q = info.ownQ; m.r = info.ownR; m.start = start; m.end = frame.count; m.emitted = false;
            } else {
                this.minX = Math.min(this.minX, info.x - info.reach);
                this.minY = Math.min(this.minY, info.footY - info.reach * ISO_SCALE_Y);
                this.maxX = Math.max(this.maxX, info.x + info.reach);
                this.maxY = Math.max(this.maxY, info.footY + info.reach * ISO_SCALE_Y);
            }
            const shiftY = raised ? info.footY - info.planeZ : info.footY;
            for (let k = start; k < frame.count; k++) {
                const q = frame.at(k);
                q.ox += info.x; q.oy += shiftY;
                q.plane = BridgePlane.GROUND;
                q.planeY = raised ? info.planeZ : 0;
                q.clip = this.shiftClip(frame, q.clip, info.x, shiftY, frame);
                if (!raised) {
                    const m = this.members[k] ??= { ...info };
                    m.x = info.x; m.footY = info.footY; m.reach = info.reach; m.cast = info.cast;
                }
            }
        }
        for (const key of STATS) {
            out.stats[key] += this.raised.stats[key];
        }
        this.lightHead.length = 0;
        if (lights && this.surfaceAnchors.some(hasLight)) {
            this.lightHead.length = ops.count;
            this.lightHead.fill(-1);
            this.indexLights(ops, layout);
        }
    }

    public onTile(op: Readonly<RenderOp>, index: number, out: BridgeFrame,
        lights: EventLightCandidates | null): void {
        if (op.z < 0) return;
        const padY = op.tsize * ISO_SCALE_Y;
        if (op.oDrape !== DrapeAccess.NONE && op.tx + op.tsize >= this.minX && op.tx - op.tsize <= this.maxX &&
            op.y + padY >= this.minY && op.y - padY <= this.maxY) {
            this.tiles.push(op);
            if (lights) {
                const planeY = drapePlaneY(op);
                for (let i = this.lightHead[index] ?? -1; i >= 0; i = this.nextLight[i]) {
                    if (op.oDrape === DrapeAccess.CAST_ONLY && !this.members[i].cast) continue;
                    const a = this.surfaceAnchors[i], q = this.surface.at(i);
                    lights.add(anchorX(q, a), anchorY(q, a) - planeY, planeY, true, a.light!, a.scale, q.alpha);
                }
            }
        }

        for (let i = 0; i < this.raisedCount; i++) {
            const m = this.raisedMembers[i];
            if (!m.emitted && m.q === op.tq && m.r === op.tr) this.emitRaised(m, out, lights);
        }
    }

    public flushRemaining(out: BridgeFrame, lights: EventLightCandidates | null): void {
        for (let i = 0; i < this.raisedCount; i++) {
            const m = this.raisedMembers[i];
            if (!m.emitted) this.emitRaised(m, out, lights);
        }
    }

    private emitRaised(m: Raised, out: BridgeFrame, lights: EventLightCandidates | null): void {
        m.emitted = true;
        for (let i = m.start; i < m.end; i++) {
            const q = this.raised.at(i);
            const copy = out.next(q.image, q.imageW, q.imageH);
            Object.assign(copy, q);
            copy.clip = this.shiftClip(this.raised, q.clip, 0, 0, out);
            const a = this.raisedAnchors[i];
            if (a?.light) lights?.addQuad(out, copy, a.light, a.u, a.v, a.scale);
        }
    }

    private shiftClip(frame: BridgeFrame, clip: number, x: number, y: number, out: BridgeFrame): number {
        if (clip === NO_BRIDGE_CLIP) return clip;
        const src = frame.clipPlaneBuffer(), start = frame.clipStartOf(clip), count = frame.clipCountOf(clip);
        for (let i = 0; i < count * BRIDGE_PLANE_FLOATS; i += BRIDGE_PLANE_FLOATS) {
            const nx = src[start + i], ny = src[start + i + 1];
            this.clipScratch[i] = nx;
            this.clipScratch[i + 1] = ny;
            this.clipScratch[i + 2] = src[start + i + 2] - nx * x - ny * y;
        }
        return out.addClip(this.clipScratch, 0, count);
    }

    private indexLights(ops: RenderOpsView, layout: HexLayout): void {
        this.buckets.clear();
        for (let i = 0; i < ops.count; i++) {
            const op = ops.ops[i];
            if (op.type !== RenderOpType.TERRAIN || op.z < 0) continue;
            const bucket = tileBucket(op.tx, op.y);
            this.nextTile[i] = this.buckets.get(bucket) ?? -1;
            this.buckets.set(bucket, i);
        }
        writeDrapeHexClip(this.hex, 0, 0, 0, DRAPE_HEX_RADIUS, layout);
        for (let i = this.surface.count - 1; i >= 0; i--) {
            const a = this.surfaceAnchors[i];
            if (!a?.light) continue;
            const q = this.surface.at(i);
            const x = anchorX(q, a), y = anchorY(q, a), m = this.members[i];
            const clip = q.clip;
            if (clip !== NO_BRIDGE_CLIP && !inside(this.surface.clipPlaneBuffer(), this.surface.clipStartOf(clip),
                this.surface.clipCountOf(clip), x, y)) continue;
            let first = ops.count;
            for (let col = -1; col <= 1; col++) {
                for (let row = -1; row <= 1; row++) {
                    const bucket = tileBucket(x + col * BUCKET_PX, y + row * BUCKET_PX);
                    for (let j = this.buckets.get(bucket) ?? -1; j >= 0; j = this.nextTile[j]) {
                        if (j >= first) continue;
                        const tile = ops.ops[j], dx = tile.tx - m.x, dy = (tile.y - m.footY) / ISO_SCALE_Y;
                        const reach = tile.tsize + m.reach;
                        if (dx * dx + dy * dy <= reach * reach &&
                            inside(this.hex, 0, DRAPE_HEX_PLANES, x - tile.tx, y - tile.y)) first = j;
                    }
                }
            }
            if (first < ops.count) {
                this.nextLight[i] = this.lightHead[first];
                this.lightHead[first] = i;
            }
        }
    }
}

function hasLight(a: LightAnchor): boolean { return a.light !== null; }
function anchorX(q: BridgeQuad, a: LightAnchor): number { return q.ox + q.ux * a.u + q.vx * a.v; }
function anchorY(q: BridgeQuad, a: LightAnchor): number { return q.oy + q.uy * a.u + q.vy * a.v; }
function inside(planes: Float32Array, start: number, count: number, x: number, y: number): boolean {
    const end = start + count * BRIDGE_PLANE_FLOATS;
    for (let i = start; i < end; i += BRIDGE_PLANE_FLOATS) {
        if (planes[i] * x + planes[i + 1] * y + planes[i + 2] < 0) return false;
    }
    return true;
}
