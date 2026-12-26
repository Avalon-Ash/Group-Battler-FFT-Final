// ╔══════════════════════════════════════════════════════════╗
// ║ RetainedLights — 跨幀重播原本順序的事件光候選             ║
// ║ 上游 BridgeCapture；下游 EventLightCandidates。          ║
// ║ [ARCH] 沿用之前的裁切結果，每筆候選只重播一次。           ║
// ╚══════════════════════════════════════════════════════════╝

import type { PartLight } from '../vfxparts/PartSpec';
import { EventLightCandidates } from './EventLightCandidates';

interface Light {
    x: number; y: number; planeY: number; ground: boolean;
    light: PartLight; scale: number; alpha: number;
}

export class RetainedLights extends EventLightCandidates {
    private readonly pool: Light[] = [];

    constructor() { super(0, 0); }

    public override add(x: number, y: number, planeY: number, ground: boolean, light: PartLight, scale: number, alpha: number): void {
        const point = this.pool[this.count++] ??= { x, y, planeY, ground, light, scale, alpha };
        point.x = x; point.y = y; point.planeY = planeY; point.ground = ground;
        point.light = light; point.scale = scale; point.alpha = alpha;
    }

    public replay(sink: EventLightCandidates, start: number, end: number): void {
        for (let i = start; i < end; i++) {
            const p = this.pool[i];
            sink.add(p.x, p.y, p.planeY, p.ground, p.light, p.scale, p.alpha);
        }
    }
}
