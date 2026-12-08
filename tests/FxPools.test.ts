import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { LIGHTING } from '../constants/lighting';
import { R3D_EVENT_LIGHT, R3D_FX_POOLS as F } from '../constants/render3d';
import { FX_POOL_GLSL, FxPools } from '../engine/render3d/lighting/FxPools';
import { UNIT_POOL_GLSL } from '../engine/render3d/lighting/UnitPools';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { EventLightCandidates } from '../engine/renderers/bridge/EventLightCandidates';
import type { PartLight } from '../engine/renderers/vfxparts/PartSpec';

const P = LIGHTING.PART_LIGHT;
const RADIUS = 10;
const light = { radius: RADIUS, color: [0.5, 0.25, 1] } as unknown as PartLight;
const SPACING = F.MERGE_PX * 10;

const newCandidates = () => new EventLightCandidates(R3D_EVENT_LIGHT.CANDIDATES_MAX, 0);
const newPools = () => new FxPools(R3D_EVENT_LIGHT.CANDIDATES_MAX);
const groundDistance = (dx: number) => {
    const a = new Vector3();
    const b = new Vector3();
    WorldSpace.fromGroundPlane(0, 0, 0, a);
    WorldSpace.fromGroundPlane(dx, 0, 0, b);
    return a.distanceTo(b);
};
const colSum = (pools: FxPools) => {
    let sum = 0;
    for (let i = 0; i < pools.count * 4; i++) sum += pools.col[i];
    return sum;
};

describe('FxPools', () => {
    it('returns no lights for null or empty candidates', () => {
        const pools = newPools();
        expect(pools.collect(null)).toBe(0);
        expect(pools.count).toBe(0);
        expect(pools.collect(newCandidates())).toBe(0);
        expect(pools.count).toBe(0);
    });

    it('turns one candidate into a pool with range, lift and color from the 2D part-light rules', () => {
        const candidates = newCandidates();
        const pools = newPools();
        candidates.add(0, 0, 0, true, light, 2, 0.5);
        expect(pools.collect(candidates)).toBe(1);
        expect(pools.pos[3]).toBeCloseTo(WorldSpace.groundLength(RADIUS * 2 * P.RANGE_PER_RADIUS), 5);
        expect(pools.pos[1]).toBeCloseTo(WorldSpace.groundLength(P.HEIGHT_GROUND), 5);
        const gain = 0.5 * P.INTENSITY * F.GAIN;
        expect(pools.col[0]).toBeCloseTo(0.5 * gain, 5);
        expect(pools.col[1]).toBeCloseTo(0.25 * gain, 5);
        expect(pools.col[2]).toBeCloseTo(1 * gain, 5);

        candidates.reset();
        candidates.add(0, 0, 0, false, light, 1, 1);
        pools.collect(candidates);
        expect(pools.pos[1]).toBeCloseTo(WorldSpace.groundLength(P.HEIGHT_AIR), 5);
    });

    it('merges candidates closer than MERGE_PX (colors add) and keeps farther ones apart', () => {
        const near = groundDistance(F.MERGE_PX * 0.4);
        const far = groundDistance(F.MERGE_PX * 3);
        expect(near).toBeLessThan(WorldSpace.groundLength(F.MERGE_PX));
        expect(far).toBeGreaterThan(WorldSpace.groundLength(F.MERGE_PX));

        const pools = newPools();
        const candidates = newCandidates();
        candidates.add(0, 0, 0, true, light, 1, 1);
        candidates.add(F.MERGE_PX * 0.4, 0, 0, true, light, 1, 1);
        expect(pools.collect(candidates)).toBe(1);
        const gain = P.INTENSITY * F.GAIN;
        expect(pools.col[0]).toBeCloseTo(2 * 0.5 * gain, 5);
        expect(pools.col[2]).toBeCloseTo(2 * 1 * gain, 5);

        candidates.reset();
        candidates.add(0, 0, 0, true, light, 1, 1);
        candidates.add(F.MERGE_PX * 3, 0, 0, true, light, 1, 1);
        expect(pools.collect(candidates)).toBe(2);
        expect(pools.col[0]).toBeCloseTo(0.5 * gain, 5);
    });

    it('keeps only MAX pools ordered by radius x alpha and subtracts the (MAX+1)th as a soft floor', () => {
        const pools = newPools();
        const candidates = newCandidates();
        // MAX+1 盞各自分開；強度（alpha）依序遞減，最弱的第 MAX+1 名不進池
        const total = F.MAX + 1;
        for (let i = 0; i < total; i++) candidates.add(i * SPACING, 0, 0, true, light, 1, 1 - i * 0.04);
        expect(pools.collect(candidates)).toBe(F.MAX);
        const floorPower = RADIUS * (1 - F.MAX * 0.04);
        const gain = P.INTENSITY * F.GAIN;
        for (let i = 0; i < F.MAX; i++) {
            const alpha = 1 - i * 0.04;
            const keep = (1 - floorPower / (RADIUS * alpha)) * gain;
            expect(pools.col[i * 4 + 2]).toBeCloseTo(alpha * keep, 4);
        }
        // 由大到小：光色（藍通道）遞減
        for (let i = 1; i < F.MAX; i++) expect(pools.col[i * 4 + 2]).toBeLessThanOrEqual(pools.col[(i - 1) * 4 + 2]);

        // 和第 MAX+1 名一樣強的那盞光色為 0
        candidates.reset();
        for (let i = 0; i < F.MAX - 1; i++) candidates.add(i * SPACING, 0, 0, true, light, 1, 1);
        candidates.add((F.MAX - 1) * SPACING, 0, 0, true, light, 1, 0.5);
        candidates.add(F.MAX * SPACING, 0, 0, true, light, 1, 0.5);
        expect(pools.collect(candidates)).toBe(F.MAX);
        const o = (F.MAX - 1) * 4;
        expect(pools.col[o]).toBeCloseTo(0, 6);
        expect(pools.col[o + 1]).toBeCloseTo(0, 6);
        expect(pools.col[o + 2]).toBeCloseTo(0, 6);
    });

    it('absorbs an extra equal cell nearby instead of dimming the other pools', () => {
        const pools = newPools();
        const candidates = newCandidates();
        for (let i = 0; i < F.MAX; i++) candidates.add(i * SPACING, 0, 0, true, light, 1, 1);
        pools.collect(candidates);
        const before = Array.from(pools.col);
        // 第 MAX＋1 格落在第 0 盞的吸收距離內（超過併格寬，是另一格）
        candidates.add((F.MERGE_PX + F.ABSORB_PX) / 2, 0, 0, true, light, 1, 1);
        expect(pools.collect(candidates)).toBe(F.MAX);
        for (let i = 1; i < F.MAX; i++) {
            for (let k = 0; k < 3; k++) expect(pools.col[i * 4 + k]).toBeCloseTo(before[i * 4 + k], 6);
        }
        expect(pools.col[2]).toBeCloseTo(2 * before[2], 6);
    });

    it('stays continuous when a light crosses the MAX+1 threshold', () => {
        const pools = newPools();
        const candidates = newCandidates();
        const run = (alpha: number) => {
            candidates.reset();
            for (let i = 0; i < F.MAX; i++) candidates.add(i * SPACING, 0, 0, true, light, 1, 1);
            candidates.add(F.MAX * SPACING, 0, 0, true, light, 1, alpha);
            pools.collect(candidates);
            return colSum(pools);
        };
        const below = run(1 - 1e-4);
        const above = run(1 + 1e-4);
        // 每盞的光色對強度是線性的：上限＝盞數 × 單盞最大光色和 × alpha 差（有跳變會遠超過）
        const perLight = (0.5 + 0.25 + 1) * P.INTENSITY * F.GAIN;
        expect(Math.abs(above - below)).toBeLessThan((F.MAX + 1) * perLight * 2e-4);
        // 離門檻較遠時，輸出隨強度單調變化而不跳
        const samples = [0.9, 0.95, 0.99, 1.01, 1.05, 1.1].map(run);
        for (let i = 1; i < samples.length; i++) expect(Math.abs(samples[i] - samples[i - 1])).toBeLessThan((F.MAX + 1) * perLight * 0.2);
    });

    it('exposes the GLSL functions and no HeightScale uniform on the fixed-lift variant', () => {
        expect(UNIT_POOL_GLSL).toContain('r3dUnitPools');
        expect(FX_POOL_GLSL).toContain('r3dFxPools');
        expect(UNIT_POOL_GLSL).toContain('HeightScale');
        expect(FX_POOL_GLSL).not.toContain('HeightScale');
    });
});
