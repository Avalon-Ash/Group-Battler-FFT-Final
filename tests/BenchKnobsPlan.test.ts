// 旋鈕劇本（?bench=knobs）：每段只動一個設定；建立時旋鈕的序列化；預設不作用。
import { describe, it, expect } from 'vitest';
import { BENCH_PLANS, type BenchGroup } from '../data/bench/benchPlans';
import { groupBackendKnobs, parseBenchQuery, serializeBackendKnobs } from '../engine/bench/BenchPlan';
import { readBackendKnobs } from '../engine/render3d/backend/BackendKnobs';
import { R3D_RESOLUTION } from '../constants/render3d';

const KNOB_KEYS = ['msaa', 'sceneHdr', 'worldDpr', 'bufferScale'] as const;

describe('?bench=knobs', () => {
    const knobs = BENCH_PLANS.knobs;

    it('五段：基準、MSAA 關、RGBA8、解析度、基準；同回放、橋開、畫質釘同一階', () => {
        expect(knobs.map((g) => g.id)).toEqual(['knobs-base-1', 'knobs-msaa-off', 'knobs-rgba8', 'knobs-res-0.8', 'knobs-base-2']);
        expect(new Set(knobs.map((g) => g.replay))).toEqual(new Set(['bench-40-ult.json']));
        expect(knobs.every((g) => g.bridge === true)).toBe(true);
        expect(new Set(knobs.map((g) => g.pinTier)).size).toBe(1);
        expect(parseBenchQuery('?r3d=1&bench=knobs')?.plan).toBe('knobs');
    });

    it('每段最多動一個設定；兩個基準都不動', () => {
        for (const g of knobs) {
            const touched = KNOB_KEYS.filter((k) => (g as BenchGroup)[k] !== undefined);
            expect(touched.length, g.id).toBeLessThanOrEqual(1);
        }
        expect(KNOB_KEYS.filter((k) => knobs[0][k] !== undefined)).toEqual([]);
        expect(KNOB_KEYS.filter((k) => knobs[4][k] !== undefined)).toEqual([]);
        expect(knobs[1].msaa).toBe(0);
        expect(knobs[2].sceneHdr).toBe(false);
    });

    it('解析度那段：相對舊的 1.5 的 0.8 倍（1.2），比現行預設清楚', () => {
        expect(knobs[3].worldDpr).toBeCloseTo(1.5 * 0.8, 10);
        expect(knobs[3].worldDpr as number).toBeGreaterThan(R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED);
    });
});

describe('建立時旋鈕', () => {
    it('只有 msaa、sceneHdr 是建立時旋鈕；沒要求就是空字串（＝不存）', () => {
        const knobs = BENCH_PLANS.knobs;
        expect(knobs.map((g) => serializeBackendKnobs(groupBackendKnobs(g)))).toEqual(['', '{"msaa":0}', '{"hdr":false}', '', '']);
    });

    it('預設不作用：沒有 window（或沒有 bench 參數）時是空物件', () => {
        expect(readBackendKnobs()).toEqual({});
    });
});
