// 奧義命中光爆經畫家橋（BridgeCapture 的 ULT_IMPACT 段）：一顆一筆、加法、直立，站在命中點前面一個半徑。
import { describe, it, expect, afterEach, vi } from 'vitest';
import { BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment } from '../engine/renderers/bridge/BridgeFrame';
import { BridgeCapture } from '../engine/renderers/bridge/BridgeCapture';
import { UltWorldRenderer } from '../engine/renderers/ult/UltWorldRenderer';
import { GroundDrapeLayer } from '../engine/renderers/GroundDrape';
import { ultFeelStore } from '../engine/presentation/vfx/UltFeelStore';
import { ULT_FEEL } from '../constants';
import { Team, type HexLayout } from '../types';

// node 沒有 canvas：烘焙用的畫布給假的；記錄畫布只追蹤變換與狀態（同 MaskRecorder.test.ts 的假 context），其餘方法由 MaskRecorder 換掉
const { fakeCtx } = vi.hoisted(() => ({
    fakeCtx() {
        let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
        const stack: { m: typeof m; alpha: number; op: string }[] = [];
        const ctx = {
            globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)',
            shadowOffsetX: 0, shadowOffsetY: 0,
            fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', miterLimit: 10,
            getLineDash: (): number[] => [],
            setLineDash: (): void => { /* 假 context 不記虛線 */ },
            fillRect() { /* 純色來源圖 */ },
            setTransform(a: number, b: number, c: number, d: number, e: number, f: number) { m = { a, b, c, d, e, f }; },
            getTransform: () => ({ ...m }),
            translate(x: number, y: number) { m = { ...m, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f }; },
            save() { stack.push({ m, alpha: ctx.globalAlpha, op: ctx.globalCompositeOperation }); },
            restore() { const s = stack.pop(); if (s) { m = s.m; ctx.globalAlpha = s.alpha; ctx.globalCompositeOperation = s.op; } },
        };
        return ctx;
    },
}));

vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...await original<typeof import('../engine/graphics/CanvasUtils')>(),
    createRawCanvas: () => { const ctx = fakeCtx(); return { width: 0, height: 0, getContext: () => ctx }; },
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
