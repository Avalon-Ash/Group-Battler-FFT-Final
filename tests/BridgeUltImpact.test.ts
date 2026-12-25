// 奧義命中光爆經畫家橋（BridgeCapture 的 ULT_IMPACT 段）：一顆一筆、加法、直立，站在命中點前面一個半徑。
import { describe, it, expect, afterEach, vi } from 'vitest';
import { BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment } from '../engine/renderers/bridge/BridgeFrame';
import { BridgeCapture } from '../engine/renderers/bridge/BridgeCapture';
import { UltWorldRenderer } from '../engine/renderers/ult/UltWorldRenderer';
import { GroundDrapeLayer } from '../engine/renderers/GroundDrape';
import { ultFeelStore } from '../engine/presentation/vfx/UltFeelStore';
import { ULT_FEEL } from '../constants';
import { Team, type HexLayout } from '../types';

// node 沒有 canvas：烘焙用的畫布與畫筆的純色來源圖給假的
vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...await original<typeof import('../engine/graphics/CanvasUtils')>(),
    createRawCanvas: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() { /* 純色來源圖 */ } }) }),
    createCanvas: (width: number, height: number) => ({ canvas: { width, height }, ctx: {} }),
}));

afterEach(() => ultFeelStore.reset());

function captureAt(t: number): BridgeFrame {
    const inputs = {
        ops: { ops: [], count: 0 }, frames: { list: [] }, drape: new GroundDrapeLayer(),
        status: {}, units: {}, ultWorld: new UltWorldRenderer(), isTileValid: null,
    } as unknown as Parameters<BridgeCapture['capture']>[0];
    return new BridgeCapture().capture(inputs, 'FLAT' as unknown as HexLayout, t, new BridgeFrame());
}

describe('奧義命中光爆經畫家橋', () => {
    it('兩顆記成兩筆加法直立面，位置照 2D、planeY＝地面 Y＋半徑', () => {
        ultFeelStore.recordImpact(100, 200, 40, Team.BLUE, 5);
        ultFeelStore.recordImpact(-60, 90, 0, Team.RED, 5);
        const t = 5 + ULT_FEEL.IMPACT_BURST_DURATION / 2;
        const frame = captureAt(t);
        expect(frame.count).toBe(2);
        const want = [{ x: 100, y: 200, z: 40 }, { x: -60, y: 90, z: 0 }];
        want.forEach((w, i) => {
            const q = frame.at(i);
            expect(q.segment).toBe(BridgeSegment.ULT_IMPACT);
            expect(q.blend).toBe(BridgeBlend.ADD);
            expect(q.plane).toBe(BridgePlane.UPRIGHT);
            expect(q.ox + q.ux / 2).toBeCloseTo(w.x);
            expect(q.oy + q.vy / 2).toBeCloseTo(w.y - w.z);
            expect(q.planeY).toBeCloseTo(w.y + q.ux / 2);
        });
    });

    it('演完就沒有', () => {
        ultFeelStore.recordImpact(0, 0, 0, Team.BLUE, 5);
        expect(captureAt(5 + ULT_FEEL.IMPACT_BURST_DURATION).count).toBe(0);
    });
});
