// ╔══════════════════════════════════════════════════════════╗
// ║ EventLightCandidates — 畫家橋的事件光候選緩衝             ║
// ║ [ARCH] 只讀 PartSpec 的光、四邊形錨點、裁切與平面。      ║
// ║ 上游 BridgeCapture；下游 EventLights 唯一換算 3D 座標。  ║
// ╚══════════════════════════════════════════════════════════╝

import type { PartLight } from '../vfxparts/PartSpec';
import { BRIDGE_PLANE_FLOATS, BridgePlane, NO_BRIDGE_CLIP, type BridgeFrame, type BridgeQuad } from './BridgeFrame';

interface Candidate {
    x: number;
    y: number;
    planeY: number;
    ground: boolean;
    strength: number;
    color: PartLight['color'];
}

export class EventLightCandidates {
    public count = 0;
    public readonly points: readonly Candidate[];
    private weakest = 0;

    constructor(capacity: number, private readonly floor: number) {
        this.points = Array.from({ length: capacity }, () => ({
            x: 0, y: 0, planeY: 0, ground: false, strength: 0, color: [0, 0, 0] as const,
        }));
    }

    public reset(): void {
        this.count = 0;
    }

    public add(x: number, y: number, planeY: number, ground: boolean, light: PartLight, gain: number): void {
        const strength = light.radius * gain;
        if (!Number.isFinite(strength) || strength < this.floor) return;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(planeY)) return;
        const full = this.count === this.points.length;
        const point = this.points[full ? this.weakest : this.count++];
        if (full && strength <= point.strength) return;
        point.x = x;
        point.y = y;
        point.planeY = planeY;
        point.ground = ground;
        point.strength = strength;
        point.color = light.color;
        if (this.count === this.points.length) {
            this.weakest = 0;
            for (let i = 1; i < this.count; i++) {
                if (this.points[i].strength < this.points[this.weakest].strength) this.weakest = i;
            }
        }
    }

    /** 用零件的貼圖錨點；裁掉錨點的鋪設副本不當成新的光。 */
    public addQuad(out: BridgeFrame, q: BridgeQuad, light: PartLight, u: number, v: number, scale: number): boolean {
        const x = q.ox + q.ux * u + q.vx * v;
        const y = q.oy + q.uy * u + q.vy * v;
        if (q.clip !== NO_BRIDGE_CLIP) {
            const planes = out.clipPlaneBuffer();
            const start = out.clipStartOf(q.clip);
            const end = start + out.clipCountOf(q.clip) * BRIDGE_PLANE_FLOATS;
            for (let i = start; i < end; i += BRIDGE_PLANE_FLOATS) {
                if (planes[i] * x + planes[i + 1] * y + planes[i + 2] < 0) return false;
            }
        }
        this.add(x, y, q.planeY, q.plane === BridgePlane.GROUND, light, q.alpha * scale);
        return true;
    }
}
