import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT, DEFAULT_HEX_LAYOUT } from '../constants';
import { R3D_OBSTACLE } from '../constants/render3d';
import { createRandomStream } from '../engine/math/rng';
import { hexColor, obstacleRole, pickObstacle, type ObstacleRole, type ObstacleSurroundings } from '../engine/render3d/scene/obstacles/obstacleRole';
import { planMap } from '../engine/systems/map/recipes/planMap';
import { HexUtils } from '../engine/utils';

const RADIUS = 7;
const SEEDS = 40;
const RIDGE_DROP_PX = R3D_OBSTACLE.RIDGE_DROP_TIERS * BLOCK_HEIGHT;

function terrace(seed: number) {
    const plan = planMap({
        recipe: 'TERRACE',
        radius: RADIUS,
        mapConfig: { w: 12, h: 8, offsetX: 0, offsetY: 0, layout: DEFAULT_HEX_LAYOUT },
        biome: 'DESERT',
        rand: createRandomStream(seed),
    });
    const around: ObstacleSurroundings = {
        isRoad: (q, r) => plan.roads.has(HexUtils.key({ q, r })),
        isObstacle: (q, r) => plan.obstacles.has(HexUtils.key({ q, r })),
        heightOf: (q, r) => {
            const tier = plan.tiers.get(HexUtils.key({ q, r }));
            return tier === undefined ? undefined : tier * BLOCK_HEIGHT;
        },
    };
    return { plan, around };
}

describe('obstacleRole', () => {
    it('貼路的是門柱，其餘照落差與相鄰障礙物分', () => {
        for (let seed = 1; seed <= SEEDS; seed++) {
            const { plan, around } = terrace(seed);
            for (const key of plan.obstacles) {
                const { q, r } = HexUtils.parseKey(key);
                const role = obstacleRole(q, r, around, RIDGE_DROP_PX);
                const ns = HexUtils.neighbors({ q, r });
                const byRoad = ns.some((n) => around.isRoad(n.q, n.r));
                expect(role === 'GATE').toBe(byRoad);
                if (role === 'LONE') expect(ns.some((n) => around.isObstacle(n.q, n.r))).toBe(false);
            }
        }
    });

    it('階地配方的地圖合起來至少出現三種角色', () => {
        const seen = new Set<ObstacleRole>();
        for (let seed = 1; seed <= SEEDS; seed++) {
            const { plan, around } = terrace(seed);
            for (const key of plan.obstacles) {
                const { q, r } = HexUtils.parseKey(key);
                seen.add(obstacleRole(q, r, around, RIDGE_DROP_PX));
            }
        }
        expect(seen.size).toBeGreaterThanOrEqual(3);
    });

    it('相鄰兩格的著色一定不同，所以相鄰障礙物不會同造形同朝向', () => {
        const a = { shape: 0, turn: 0 };
        const b = { shape: 0, turn: 0 };
        for (let q = -RADIUS; q <= RADIUS; q++) {
            for (let r = -RADIUS; r <= RADIUS; r++) {
                for (const n of HexUtils.neighbors({ q, r })) {
                    expect(hexColor(q, r)).not.toBe(hexColor(n.q, n.r));
                    for (const count of [1, 2, 3, 4]) {
                        for (const flips of [[0, 0], [0, 0.9], [0.9, 0], [0.9, 0.9]]) {
                            pickObstacle(q, r, count, flips[0], a);
                            pickObstacle(n.q, n.r, count, flips[1], b);
                            expect(a.shape === b.shape && a.turn === b.turn).toBe(false);
                        }
                    }
                }
            }
        }
    });

    it('有模型的障礙物種類，每個角色都有造形，合起來至少三種檔', () => {
        for (const [type, spec] of Object.entries(R3D_OBSTACLE.MODELS)) {
            const files = new Set<string>();
            for (const role of ['GATE', 'RIDGE', 'CLUMP', 'LONE'] as const) {
                expect(spec.roles[role].length, `${type} ${role}`).toBeGreaterThan(0);
                for (const shape of spec.roles[role]) files.add(shape.file);
            }
            expect(files.size, type).toBeGreaterThanOrEqual(3);
        }
    });
});
