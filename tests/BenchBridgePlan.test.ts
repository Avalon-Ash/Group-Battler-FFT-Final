// 關橋對照劇本（?bench=bridge）：三組的條件、回報多出來的幾行、主迴圈粗計時。
import { describe, it, expect } from 'vitest';
import { BENCH_PARAM, BENCH_PLANS } from '../data/bench/benchPlans';
import { formatBenchReport, parseBenchQuery, type BenchEnv, type BenchGroupResult, type BenchState } from '../engine/bench/BenchPlan';
import { loopTiming } from '../engine/core/LoopTiming';

const groups = BENCH_PLANS.bridge;

const env: BenchEnv = {
    userAgent: 'UA', query: '?r3d=1&bench=bridge', renderer: 'active WebGLRenderer', devicePixelRatio: 3,
    canvas: { width: 786, height: 1704 }, buffer: { width: 590, height: 1278 }, build: 'b', rules: 'r',
    quality: { tier: 0, renderDpr: 2, pinnedBy: 'plan (tier 0)' },
};

const result = (id: string, bridge: boolean): BenchGroupResult => ({
    id, replay: 'bench-40-ult.json', units: 40, restarts: 0,
    stats: { frames: 3000, seconds: 120, medianFps: 60, p95FrameMs: 20, low1Fps: 30, maxFrameMs: 50, curve: [] },
    drawCalls: { median: 120, max: 130 }, triangles: { median: 1, max: 2 }, quads: { median: bridge ? 400 : 0, max: bridge ? 900 : 0 },
    uploads: { steady: 0, steadyCanvas: 0 }, context: { lost: 0, restored: 0 },
    detail: {
        bridge, r3dTiming: { captureMs: 3.456, bridgeSyncMs: 1.2, renderMs: 4.5 }, loop: { simMs: 0.9, drawMs: 12.34 },
        buffer: { min: { width: 590, height: 1278 }, max: { width: 590, height: 1278 } }, qualityTier: 0,
    },
});

describe('關橋對照劇本', () => {
    it('三組：橋開、關、開，同一份最重的回放，畫質階層都釘在同一階', () => {
        expect(groups.map((g) => g.bridge)).toEqual([true, false, true]);
        expect(new Set(groups.map((g) => g.replay))).toEqual(new Set(['bench-40-ult.json']));
        expect(groups.every((g) => g.units === 40)).toBe(true);
        expect(new Set(groups.map((g) => g.pinTier)).size).toBe(1);
        expect(groups[0].pinTier).toBeDefined();
        expect(parseBenchQuery('?r3d=1&bench=bridge')).toEqual({ plan: 'bridge', warmS: BENCH_PARAM.WARM_S, measureS: BENCH_PARAM.MEASURE_S });
    });

    it('既有劇本 auto 不帶橋與畫質的條件（沒寫＝照舊）', () => {
        for (const g of BENCH_PLANS.auto) {
            expect(g.bridge).toBeUndefined();
            expect(g.pinTier).toBeUndefined();
        }
    });

    it('回報：平均 FPS（幀數÷秒數）、關橋對照的每幀毫秒、緩衝尺寸、畫質階層都在', () => {
        const state: BenchState = { plan: 'bridge', index: 3, results: [result('bridge-on-1', true), result('bridge-off', false), result('bridge-on-2', true)] };
        const text = formatBenchReport(state, groups, env);
        for (const piece of ['mean fps: 25.0', 'bridge: ON', 'bridge: OFF', 'capture 3.46', 'bridgeSync 1.20', 'render 4.50', 'sim 0.90', 'draw callback 12.34',
            'min 590x1278 / max 590x1278', 'Quality: tier 0 | render DPR 2 | pinned by plan (tier 0)']) expect(text, piece).toContain(piece);
    });
});

describe('主迴圈粗計時 loopTiming', () => {
    it('每幀平均；reset 之後從頭算；沒有幀時是 0', () => {
        loopTiming.reset();
        expect(loopTiming.read()).toEqual({ frames: 0, simMs: 0, drawMs: 0 });
        loopTiming.addFrame(1, 10);
        loopTiming.addFrame(3, 20);
        expect(loopTiming.read()).toEqual({ frames: 2, simMs: 2, drawMs: 15 });
        loopTiming.reset();
        expect(loopTiming.read().frames).toBe(0);
    });
});

describe('像素量對照劇本 ?bench=pixels', () => {
    const pixels = BENCH_PLANS.pixels;

    it('三組：原解析度、降解析度、原解析度；橋都開、同回放、同畫質階層，只有中間一組有緩衝倍率且像素數不到一半', () => {
        expect(pixels).toBeDefined();
        expect(pixels.map((g) => g.bufferScale !== undefined)).toEqual([false, true, false]);
        expect(pixels.every((g) => g.bridge === true && g.replay === 'bench-40-ult.json' && g.units === 40)).toBe(true);
        expect(new Set(pixels.map((g) => g.pinTier)).size).toBe(1);
        const scale = pixels[1].bufferScale ?? 1;
        expect(scale).toBeGreaterThan(0);
        expect(scale * scale).toBeLessThan(0.5);
    });

    it('既有劇本不帶緩衝倍率', () => {
        for (const g of [...BENCH_PLANS.auto, ...BENCH_PLANS.bridge]) expect(g.bufferScale).toBeUndefined();
    });
});
