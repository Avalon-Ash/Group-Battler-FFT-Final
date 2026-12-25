import { describe, expect, it } from 'vitest';
import { R3D_CONTACT_SHADOW, R3D_FX_POOLS } from '../constants/render3d';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { listFeet, listPools, TILE_FEET, TILE_POOLS } from '../engine/render3d/lighting/TileLights';

type Format = typeof TILE_POOLS;
/** 照著色器的讀法解一格的名單 */
const unpack = (f: Format, out: Float32Array, row: number): number[] => {
    const ids: number[] = [];
    for (let k = 0; k < f.words.length * f.per; k++) {
        const id = (Math.floor(out[row * f.stride + f.offset + Math.floor(k / f.per)] + 0.5) >> ((k % f.per) * f.bits)) & ((1 << f.bits) - 1);
        if (id === (1 << f.bits) - 1) break;
        ids.push(id);
    }
    return ids;
};
const matrices = (centers: [number, number][]): Float32Array => {
    const m = new Float32Array(centers.length * 16);
    centers.forEach(([x, z], i) => { m[i * 16 + 12] = x; m[i * 16 + 14] = z; });
    return m;
};

describe('TileLights：每格只列照得到的光', () => {
    it('編號放得下、打包後 Float32 存得準、空編號不會撞到真的編號', () => {
        for (const [f, max] of [[TILE_POOLS, R3D_FX_POOLS.MAX], [TILE_FEET, R3D_CONTACT_SHADOW.MAX]] as const) {
            expect(f.per * f.bits).toBeLessThanOrEqual(24);
            expect((1 << f.bits) - 1).toBeGreaterThanOrEqual(max);
        }
    });

    it('名單＝範圍碰得到這一格的全部，照原順序；碰不到的不列', () => {
        const centers: [number, number][] = [[0, 0], [5, 0], [0, 9], [-7, -3]];
        const n = R3D_FX_POOLS.MAX, pos = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) pos.set([Math.sin(i * 7.3) * 12, 1, Math.cos(i * 3.1) * 12, 1 + (i % 5) * 1.3], i * 4);
        const out = new Float32Array(centers.length * TILE_POOLS.stride);
        listPools(out, matrices(centers), centers.length, 1, pos, n);
        let some = 0;
        centers.forEach(([x, z], t) => {
            const want = Array.from({ length: n }, (_, i) => i).filter((i) => Math.hypot(pos[i * 4] - x, pos[i * 4 + 2] - z) < pos[i * 4 + 3] + 1);
            some += want.length;
            expect(want.length).toBeLessThanOrEqual(TILE_POOLS.words.length * TILE_POOLS.per);
            expect(unpack(TILE_POOLS, out, t)).toEqual(want);
        });
        expect(some).toBeGreaterThan(0);
        listPools(out, matrices(centers), centers.length, 1, pos, 0);
        expect(unpack(TILE_POOLS, out, 0)).toEqual([]);
    });

    it('放不下時留編號小的（較強的光）；腳點用暗影半徑', () => {
        const n = R3D_FX_POOLS.MAX, pos = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) pos.set([0, 1, 0, 9], i * 4);
        const out = new Float32Array(TILE_POOLS.stride);
        listPools(out, matrices([[0, 0]]), 1, 1, pos, n);
        expect(unpack(TILE_POOLS, out, 0)).toEqual(Array.from({ length: TILE_POOLS.words.length * TILE_POOLS.per }, (_, i) => i));

        const reach = WorldSpace.groundLength(R3D_CONTACT_SHADOW.RADIUS_PX) + 1;
        const feet = new Float32Array([reach - 0.01, 0, 0, 1, reach + 0.01, 0, 0, 1, 0, 0, 0, 1]);
        const near = new Float32Array(TILE_FEET.stride);
        listFeet(near, matrices([[0, 0]]), 1, 1, feet, 3);
        expect(unpack(TILE_FEET, near, 0)).toEqual([0, 2]);
    });
});
