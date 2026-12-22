import { describe, it, expect } from 'vitest';
import { BIOME_PALETTE } from '../data/terrain/biomePalette';
import { R3D_BIOMES } from '../constants/render3d';

describe('2.5D 對齊色表（data/terrain/biomePalette.ts，ADR 0064）', () => {
    it('每個地形都有一列，顏色都是 0～255 的整數', () => {
        expect(Object.keys(BIOME_PALETTE).sort()).toEqual(Object.keys(R3D_BIOMES).sort());
        for (const row of Object.values(BIOME_PALETTE)) {
            for (const rgb of Object.values(row)) {
                expect(rgb).toHaveLength(3);
                for (const v of rgb) expect(Number.isInteger(v) && v >= 0 && v <= 255).toBe(true);
            }
        }
    });
});
