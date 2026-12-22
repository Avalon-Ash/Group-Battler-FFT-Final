import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT } from '../constants';
import { rampHeightAt } from '../engine/render3d/scene/terrain/tileRamp';
import { hexEdges, tileCorners } from '../engine/render3d/scene/terrain/tileCorners';
import { WorldSpace } from '../engine/render3d/WorldSpace';

const edges = hexEdges(tileCorners('POINTY'));
const tier = WorldSpace.heightLength(BLOCK_HEIGHT);
/** 只有第 edge 條邊的鄰格高出 rise，其餘等高 */
const dropsWith = (edge: number, rise: number) => edges.map((_, i) => (i === edge ? -rise : 0));

describe('tileRamp（ADR 0063）', () => {
    it('平地與差兩層以上不長坡', () => {
        const { nx, nz, apothem } = edges[2];
        for (const rise of [0, tier * 2]) expect(rampHeightAt(nx * apothem, nz * apothem, edges, dropsWith(2, rise))).toBe(0);
    });

    it('差一層：牆腳幾乎到頂、格心是平的（單位站的地方不變）', () => {
        const { nx, nz, apothem } = edges[2];
        expect(rampHeightAt(nx * apothem, nz * apothem, edges, dropsWith(2, tier))).toBeGreaterThan(tier * 0.95);
        expect(rampHeightAt(0, 0, edges, dropsWith(2, tier))).toBe(0);
    });

    it('往低處的那條邊收回 0，不在崖邊懸空', () => {
        const drops = dropsWith(2, tier);
        drops[3] = tier;
        const { nx, nz, apothem } = edges[3];
        expect(rampHeightAt(nx * apothem, nz * apothem, edges, drops)).toBeCloseTo(0, 6);
    });

    it('兩格接同一面牆時，共同邊的角上一樣高', () => {
        const corner = edges[2].b;
        const here = rampHeightAt(corner.x, corner.z, edges, dropsWith(2, tier));
        // 鄰格看同一個角：牆在它的第 1 條邊，角是那條邊的起點
        const mirrored = edges[1].a;
        expect(rampHeightAt(mirrored.x, mirrored.z, edges, dropsWith(1, tier))).toBeCloseTo(here, 6);
    });
});
