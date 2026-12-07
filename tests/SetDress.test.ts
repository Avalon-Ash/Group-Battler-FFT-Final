// S4 島緣佈景（scene-design §6）：用真的沙漠階地配方驗擺位的結構性質。
import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT, HEX_SIZE, ISO_SCALE_Y } from '../constants';
import { R3D_SETDRESS } from '../constants/render3d';
import { createRandomStream } from '../engine/math/rng';
import { SetDress } from '../engine/render3d/scene/setdress/SetDress';
import { captureSetDressSite, planSetDress, type SetDressMap } from '../engine/render3d/scene/setdress/setDressPlan';
import { planMap } from '../engine/systems/map/recipes/planMap';
import { HexUtils, type MapConfig } from '../engine/utils';
import { TERRAIN_AMBIENCE } from '../data/vfx/terrainAmbience';
import type { TerrainAmbienceBiome } from '../types';

const SEEDS = 60;
const RADIUS = 7;
const BIOME: TerrainAmbienceBiome = 'DESERT';
const SIDE = (RADIUS - 1) * 2;
const CONFIG: MapConfig = { w: SIDE, h: SIDE, offsetX: 0, offsetY: 0, layout: 'POINTY' };
/** 縮圈測試拿掉幾環 */
const SHRINK_RINGS = 3;
const MAX_SIDE_LANDMARKS = 2;

interface TestMap extends SetDressMap { generation: number; mapKeys: Set<string> }

function desertMap(seed: number): TestMap {
    const plan = planMap({ recipe: 'TERRACE', radius: RADIUS, mapConfig: CONFIG, biome: BIOME, rand: createRandomStream(seed) });
    return {
        generation: seed,
        mapKeys: new Set(plan.tiers.keys()),
        roads: new Set(plan.roads),
        obstacles: new Map([...plan.obstacles].map((key) => [key, 'SANDSTONE'])),
        getHeightByKey: (key) => (plan.tiers.get(key) ?? 0) * BLOCK_HEIGHT,
    };
}

const maps = Array.from({ length: SEEDS }, (_, seed) => desertMap(seed + 1));

describe('S4 島緣佈景', () => {
    it('每張圖主地標恰好 1 個、副地標不超過 2 個；兩側都會出現', () => {
        const sides = new Set<boolean>();
        for (const map of maps) {
            const site = captureSetDressSite(map, CONFIG)!;
            const { anchors } = planSetDress(BIOME, site);
            expect(anchors.filter((a) => a.role === 'LANDMARK')).toHaveLength(1);
            expect(anchors.filter((a) => a.role === 'SIDE').length).toBeLessThanOrEqual(MAX_SIDE_LANDMARKS);
            sides.add(site.side < R3D_SETDRESS.SIDE_SPLIT);
        }
        expect(sides.size).toBe(2);
    });

    it('所有佈景物都在格外：最近的格不在島上，離每個格心都超過一格的外接圓半徑', () => {
        for (const map of maps) {
            const { placed } = planSetDress(BIOME, captureSetDressSite(map, CONFIG)!);
            expect(placed.length).toBeGreaterThan(0);
            const centres = [...map.mapKeys].map((key) => {
                const hex = HexUtils.parseKey(key);
                const p = HexUtils.toPx(hex.q, hex.r, CONFIG);
                return { x: p.x, y: p.y / ISO_SCALE_Y };
            });
            for (const item of placed) {
                expect(map.mapKeys.has(HexUtils.key(HexUtils.fromPx(item.x, item.y * ISO_SCALE_Y, CONFIG)))).toBe(false);
                for (const c of centres) expect(Math.hypot(item.x - c.x, item.y - c.y)).toBeGreaterThan(HEX_SIZE);
            }
        }
    });

    it('地標的地面不高過最高的地塊', () => {
        for (const map of maps) {
            const site = captureSetDressSite(map, CONFIG)!;
            const [anchor] = planSetDress(BIOME, site).anchors;
            expect(anchor.heightPx).toBeLessThanOrEqual(site.topHeightPx);
        }
    });

    it('縮圈不動：同一張圖拿掉外圈幾環，佈景和開局時是同一份', () => {
        for (const map of maps.slice(0, 10)) {
            const setDress = new SetDress('');
            const before = setDress.sync(BIOME, map, CONFIG);
            expect(before.length).toBeGreaterThan(0);
            for (const key of [...map.mapKeys]) {
                if (HexUtils.dist(HexUtils.parseKey(key), { q: 0, r: 0 }) > RADIUS - SHRINK_RINGS) map.mapKeys.delete(key);
            }
            expect(setDress.sync(BIOME, map, CONFIG)).toBe(before);
        }
    });

    it('沒登記的地形沒有佈景；?setdress=0 關掉', () => {
        const site = captureSetDressSite(maps[0], CONFIG)!;
        for (const biome of Object.keys(TERRAIN_AMBIENCE) as TerrainAmbienceBiome[]) {
            if (R3D_SETDRESS.LANDMARKS[biome]) continue;
            expect(planSetDress(biome, site).placed).toHaveLength(0);
        }
        expect(new SetDress('?setdress=0').sync(BIOME, desertMap(1), CONFIG)).toHaveLength(0);
    });
});
