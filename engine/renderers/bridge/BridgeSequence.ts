// ╔══════════════════════════════════════════════════════════╗
// ║ BridgeSequence — 跨資料緩衝的畫序（RenderSpec §2、§9）     ║
// ║ 上游 BridgeCapture；下游 BridgeLayer。                   ║
// ║ [ARCH] 依 RenderList 接續各區間，鋪設區間另帶地塊平面。   ║
// ╚══════════════════════════════════════════════════════════╝

import type { RenderOp } from '../RenderList';
import type { BridgeFrame } from './BridgeFrame';

interface Span {
    frame: BridgeFrame;
    start: number;
    end: number;
    tile: Readonly<RenderOp> | null;
}

export class BridgeSequence {
    private readonly spans: Span[] = [];
    public count = 0;

    public reset(): void { this.count = 0; }

    public at(i: number): Readonly<Span> { return this.spans[i]; }

    public add(frame: BridgeFrame, start: number, end: number, tile: Readonly<RenderOp> | null = null): void {
        if (start === end) return;
        const prev = this.count > 0 ? this.spans[this.count - 1] : null;
        if (!tile && prev?.tile === null && prev.frame === frame && prev.end === start) {
            prev.end = end;
            return;
        }
        const span = this.spans[this.count++] ??= { frame, start, end, tile };
        span.frame = frame; span.start = start; span.end = end; span.tile = tile;
    }
}
