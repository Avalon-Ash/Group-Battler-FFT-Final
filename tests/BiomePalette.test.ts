import { describe, it, expect } from 'vitest';
import { BIOME_PALETTE, BIOME_PALETTE_SOURCE_HASH } from '../data/terrain/biomePalette';
import { BIOME_PALETTE_TUNING, biomePaletteSourceHash } from '../data/terrain/biomePaletteHash';
import { R3D_BIOMES } from '../constants/render3d';

describe('2.5D 對齊色表（data/terrain/biomePalette.generated.ts）', () => {
    // ADR 0051 第 4 條：旗標開著的分支不合併；在 main 的 CI 上旗標必須是 false
    it.runIf(process.env.GITHUB_REF === 'refs/heads/main')('main 上不在定調中（BIOME_PALETTE_TUNING＝false）', () => {
        expect(BIOME_PALETTE_TUNING).toBe(false);
    });

    // 定調期間（ADR 0051）暫停：群系表在 3D 直接調，色表定調完一次重取；旗標只在 biomePaletteHash.ts
    it.skipIf(BIOME_PALETTE_TUNING)('生成檔是用現在的 3D 群系表拍的（改了 R3D_BIOMES／R3D_BACKDROP_COLORS 要重跑 npm run r3d:shots 與 tools/render3d/gen-biome-palette.mjs）', () => {
        expect(BIOME_PALETTE_SOURCE_HASH).toBe(biomePaletteSourceHash());
    });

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
