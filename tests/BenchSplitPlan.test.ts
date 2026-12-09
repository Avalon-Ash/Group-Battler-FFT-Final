// 像素量分離劇本（?bench=split）與舊管線對照劇本（?bench=split-old）：各組的條件。
import { describe, it, expect } from 'vitest';
import { BENCH_PLANS } from '../data/bench/benchPlans';
import { formatBenchReport, parseBenchQuery, type BenchEnv, type BenchGroupResult, type BenchState } from '../engine/bench/BenchPlan';

describe('?bench=split', () => {
    const split = BENCH_PLANS.split;

    it('三組：橋開、橋關（前兩組同緩衝倍率且小於一半像素）、橋開原解析度；同回放、同畫質階層', () => {
        expect(split.map((g) => g.bridge)).toEqual([true, false, true]);
        expect(split.map((g) => g.bufferScale !== undefined)).toEqual([true, true, false]);
        expect(split[0].bufferScale).toBe(split[1].bufferScale);
        const scale = split[0].bufferScale ?? 1;
        expect(scale * scale).toBeLessThan(0.5);
        expect(new Set(split.map((g) => g.replay))).toEqual(new Set(['bench-40-ult.json']));
        expect(new Set(split.map((g) => g.pinTier)).size).toBe(1);
        expect(parseBenchQuery('?r3d=1&bench=split')?.plan).toBe('split');
    });
});

describe('?bench=split-old', () => {
    const old = BENCH_PLANS['split-old'];

    it('一組：同一份回放、同一個畫質階層，不碰橋與緩衝倍率（舊管線沒有）', () => {
        expect(old).toHaveLength(1);
        expect(old[0].replay).toBe('bench-40-ult.json');
        expect(old[0].pinTier).toBe(BENCH_PLANS.split[0].pinTier);
        expect(old[0].bridge).toBeUndefined();
        expect(old[0].bufferScale).toBeUndefined();
        expect(parseBenchQuery('?lit=0&bench=split-old')?.plan).toBe('split-old');
    });

    it('回報：舊管線的橋與緩衝寫 n/a，存活單位數有印', () => {
        const env: BenchEnv = {
            userAgent: 'UA', query: '?lit=0&bench=split-old', renderer: 'canvas2d', devicePixelRatio: 3,
            canvas: { width: 786, height: 1704 }, buffer: null, build: 'b', rules: 'r',
            quality: { tier: 0, renderDpr: 2, pinnedBy: 'plan (tier 0)' },
        };
        const res: BenchGroupResult = {
            id: 'split-old', replay: 'bench-40-ult.json', units: 40, restarts: 0,
            stats: { frames: 600, seconds: 20, medianFps: 30, p95FrameMs: 40, low1Fps: 20, maxFrameMs: 80, curve: [] },
            drawCalls: null, triangles: null, quads: null, uploads: null, context: null,
            detail: { bridge: null, r3dTiming: null, loop: { simMs: 1, drawMs: 20 }, buffer: null, qualityTier: 0, alive: { start: 39, end: 31 } },
        };
        const state: BenchState = { plan: 'split-old', index: 1, results: [res] };
        const text = formatBenchReport(state, old, env);
        expect(text).toContain('bridge: n/a');
        expect(text).toContain('alive units: start 39 / end 31');
        expect(text).toContain('40 units');
    });
});
