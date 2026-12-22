// ╔══════════════════════════════════════════════════════════╗
// ║  ImpactStore — 命中紀錄（表現層）                          ║
// ║  職責：把「哪裡被打了一下、多重、什麼顏色、往哪個方向」     ║
// ║        記成一筆，給場景反應讀（火花、塵浪、衝擊波、閃光）。 ║
// ║  上游：VisualSystem（每次扣血、小招範圍命中）、UltContact   ║
// ║        （奧義的首段與尾段重音）。下游：render3d/fx/ImpactFx。║
// ║  [ARCH] 位置是事件座標（投影後的 x、y＋世界高度 z，         ║
// ║        RenderSpec §3），由 WorldSpace 換成場景位置。        ║
// ║  [ARCH] 只寫不刪：讀的人記自己讀到第幾筆（seq）。           ║
// ║        不碰模擬、不用模擬亂數。                             ║
// ╚══════════════════════════════════════════════════════════╝

import { IMPACT_FX } from '../../../data/vfx/impact_fx';

export interface Impact {
    seq: number;
    x: number; y: number; z: number;
    /** 戰鬥時間（秒） */
    at: number;
    /** 0～1：多重 */
    force: number;
    /** 影響範圍（世界像素，未投影）；0＝只打在一個單位身上 */
    reach: number;
    color: string;
    /** 地面上的打擊方向（未投影的單位向量；範圍命中是 0,0） */
    dirX: number; dirY: number;
    /** 大於 0＝這不是命中，是詠唱聚氣：能量在這麼多秒內往這裡收 */
    charge: number;
}

export class ImpactStore {
    private readonly ring: Impact[] = Array.from({ length: IMPACT_FX.STORE_MAX }, () => ({
        seq: 0, x: 0, y: 0, z: 0, at: 0, force: 0, reach: 0, color: IMPACT_FX.FALLBACK_COLOR as string, dirX: 0, dirY: 0, charge: 0,
    }));
    private last = 0;

    record(pos: { x: number; y: number; z?: number }, at: number, force: number, reach: number, color: string, dirX = 0, dirY = 0, charge = 0): void {
        const slot = this.ring[++this.last % this.ring.length];
        slot.seq = this.last;
        slot.x = pos.x; slot.y = pos.y; slot.z = pos.z ?? 0;
        slot.at = at; slot.force = Math.min(1, force); slot.reach = reach; slot.color = color;
        slot.dirX = dirX; slot.dirY = dirY; slot.charge = charge;
    }

    /** 照先後走過 seq 之後的每一筆；回傳最後一筆的 seq */
    since(seq: number, visit: (impact: Impact) => void): number {
        for (let i = Math.max(seq + 1, this.last - this.ring.length + 1); i <= this.last; i++) visit(this.ring[i % this.ring.length]);
        return this.last;
    }
}
