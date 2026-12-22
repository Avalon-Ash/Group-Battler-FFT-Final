// 像素量分離劇本（?bench=split）：各組的條件。
import { describe, it, expect } from 'vitest';
import { BENCH_PLANS } from '../data/bench/benchPlans';
import { parseBenchQuery } from '../engine/bench/BenchPlan';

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
