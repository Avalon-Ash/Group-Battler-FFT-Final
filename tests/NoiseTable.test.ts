// 地形雜訊的查表（engine/render3d/scene/terrain/NoiseTable，ADR 0081）：表裡的值就是格點的雜湊，負的格點與鄰點放得對。
import { describe, expect, it } from 'vitest';
import { createNoiseTables, terrainHash } from '../engine/render3d/scene/terrain/NoiseTable';

const { corners, cells } = createNoiseTables();
const SIZE = corners.image.width;
/** 著色器的 texelFetch(表, 格點 & (SIZE − 1)) */
const fetch = (t: typeof corners, x: number, y: number): number[] => {
    const at = ((y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))) * 4;
    return Array.from((t.image.data as Float32Array).subarray(at, at + 4));
};

describe('NoiseTable', () => {
    it('雜湊在 0～1、鋪得夠散', () => {
        const all = Array.from({ length: 4000 }, (_, i) => terrainHash((i % 80) - 40, Math.floor(i / 80) - 25));
        expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...all)).toBeLessThan(1);
        expect(all.reduce((a, b) => a + b, 0) / all.length).toBeCloseTo(0.5, 1);
    });

    it('一次查詢拿到自己與右、上、右上的雜湊；負的格點也對', () => {
        for (const [x, y] of [[0, 0], [5, 9], [-1, -1], [-128, 127], [127, -128], [-37, 64]]) {
            expect(fetch(corners, x, y)).toEqual([terrainHash(x, y), terrainHash(x + 1, y), terrainHash(x, y + 1), terrainHash(x + 1, y + 1)]);
        }
    });

    it('裂紋的表：這一格與右邊那一格的特徵點', () => {
        for (const [x, y] of [[3, -7], [-20, 11]]) {
            const [ax, ay, bx, by] = fetch(cells, x, y);
            expect([bx, by]).toEqual(fetch(cells, x + 1, y).slice(0, 2));
            expect(ax).toBe(terrainHash(x, y));
            expect(ay).not.toBe(ax);
        }
    });
});
