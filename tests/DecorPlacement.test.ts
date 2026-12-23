// 地表小物件的選圖規則只有一份（DecorPlacement）：groundDecorPlacements 的輸出必須和它相同。
import { describe, expect, it } from 'vitest';
import { MATERIAL_CONFIG } from '../data/vfx/materialConfig';
import { STATIC_DECOR_FRAME_STEP, TERRAIN_AMBIENCE } from '../data/vfx/terrainAmbience';
import { grassDecorPlacements, staticDecorPlacements } from '../engine/graphics/utils/DecorPlacement';
import { groundDecorPlacements } from '../engine/render3d/scene/terrain/GroundDecor';
import type { TerrainAmbienceBiome } from '../types';

const biomes = Object.keys(TERRAIN_AMBIENCE) as TerrainAmbienceBiome[];
/** 多跑幾輪 variant，蓋過每張 countByVariant 表的長度 */
const VARIANT_SPAN = MATERIAL_CONFIG.terrain.variants * 3;
const variants = Array.from({ length: VARIANT_SPAN }, (_, v) => v);

describe('DecorPlacement：唯一一份選圖規則', () => {
    it('groundDecorPlacements：草地形走 grassDecorPlacements，其餘走 staticDecorPlacements', () => {
        for (const biome of biomes) {
            const { detail, decor } = TERRAIN_AMBIENCE[biome];
            for (const v of variants) {
                const rule = detail.kind === 'GRASS' ? grassDecorPlacements(detail, v) : decor ? staticDecorPlacements(decor, v) : [];
                expect(groundDecorPlacements(biome, v)).toEqual(rule);
            }
        }
    });

    it('靜態裝飾的影格間隔讀 STATIC_DECOR_FRAME_STEP', () => {
        for (const biome of biomes) {
            const decor = TERRAIN_AMBIENCE[biome].decor;
            if (!decor) continue;
            for (const v of variants) {
                staticDecorPlacements(decor, v).forEach((p, i) => expect(p.frame).toBe(v + i * STATIC_DECOR_FRAME_STEP));
            }
        }
    });
});
