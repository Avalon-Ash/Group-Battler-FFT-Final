// S1 群落與留白（scene-design §6）：用真的沙漠階地配方驗佈景場的結構性質。
import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT, MAP_GENERATION } from '../constants';
import { R3D_DECOR_SCATTER } from '../constants/render3d';
import { createRandomStream } from '../engine/math/rng';
import { groundDecorField, groundDecorSets, type DecorFieldMap } from '../engine/render3d/scene/terrain/GroundDecor';
import { planMap } from '../engine/systems/map/recipes/planMap';
import { HexUtils } from '../engine/utils';
import type { TerrainAmbienceBiome } from '../types';

const SEEDS = 60;
const RADIUS = 7;
const BIOME: TerrainAmbienceBiome = 'DESERT';
const CENTER = { q: 0, r: 0 };
/** scene-design §4 規則 2：大約七成安靜，三成細節（上限給一點餘裕） */
const BUSY_SHARE_MAX = 0.45;

function desertMap(seed: number): DecorFieldMap {
    const side = (RADIUS - 1) * 2;
    const plan = planMap({ recipe: 'TERRACE', radius: RADIUS, mapConfig: { w: side, h: side, offsetX: 0, offsetY: 0, layout: 'POINTY' }, biome: BIOME, rand: createRandomStream(seed) });
    return {
        mapKeys: new Set(plan.tiers.keys()),
        roads: new Set(plan.roads),
        hasObstacle: (q, r) => plan.obstacles.has(HexUtils.key({ q, r })),
        getHeightByKey: (key) => (plan.tiers.get(key) ?? 0) * BLOCK_HEIGHT,
    };
}

const maps = Array.from({ length: SEEDS }, (_, seed) => desertMap(seed + 1));

describe('S1 群落與留白', () => {
    it('沙漠有群落擺法；沒登記的地形照每格的變體（null）', () => {
        expect(R3D_DECOR_SCATTER.DESERT).toBeDefined();
        expect(groundDecorField('FOREST', maps[0])).toBeNull();
    });

    it('中心留白、路格、障礙物格沒有小物件', () => {
        for (const map of maps) {
            const field = groundDecorField(BIOME, map)!;
            for (const key of field.keys()) {
                const hex = HexUtils.parseKey(key);
                expect(HexUtils.dist(hex, CENTER)).toBeGreaterThanOrEqual(MAP_GENERATION.CLEAR_CENTER_RADIUS);
                expect(map.roads.has(key)).toBe(false);
                expect(map.hasObstacle(hex.q, hex.r)).toBe(false);
            }
        }
    });

    it('相鄰兩格不出現同一組（同款不相鄰）；每一組都畫得出來', () => {
        const groups = new Set(groundDecorSets(BIOME).map((s) => s.group));
        for (const map of maps) {
            const field = groundDecorField(BIOME, map)!;
            for (const [key, group] of field) {
                expect(groups.has(group)).toBe(true);
                for (const n of HexUtils.neighbors(HexUtils.parseKey(key))) {
                    expect(field.get(HexUtils.key(n))).not.toBe(group);
                }
            }
        }
    });

    it('有群落（有格放滿）也有留白（安靜的格占多數）', () => {
        let busy = 0;
        let total = 0;
        let full = 0;
        const fullGroups = new Set(groundDecorSets(BIOME).filter((s) => s.placements.length === R3D_DECOR_SCATTER.DESERT!.MAX_COUNT).map((s) => s.group));
        for (const map of maps) {
            const field = groundDecorField(BIOME, map)!;
            busy += field.size;
            total += map.mapKeys.size;
            for (const g of field.values()) if (fullGroups.has(g)) full++;
        }
        expect(busy / total).toBeLessThan(BUSY_SHARE_MAX);
        expect(full).toBeGreaterThan(0);
    });

    it('主從：一組裡第一個最大', () => {
        for (const { placements } of groundDecorSets(BIOME)) {
            for (const p of placements.slice(1)) expect(p.scale).toBeLessThan(placements[0].scale);
        }
    });
});
