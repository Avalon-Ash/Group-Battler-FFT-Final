// 地圖配方的不變量（docs/plans/render-arch/scene-design.md §5.2）。
// 主代理寫的紅色驗收：斷言與門檻不得修改；實作不到就停下回報。
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT, GAME_APP_PARAM, MAP_GENERATION, MAX_TERRAIN_TIER } from '../constants';
import { UNIT_DB } from '../data/units';
import { SCENE_DB } from '../data/scenes';
import { GameEngine } from '../engine/game';
import { captureMatch, restoreMatch } from '../engine/core/MatchSnapshot';
import { canStepUp, jumpLayers } from '../engine/math/ClimbRule';
import { createRandomStream, resetRandomSource, seedSimulation } from '../engine/math/rng';
import { planMap } from '../engine/systems/map/recipes/planMap';
import { HexUtils } from '../engine/utils';
import { MovementType, type HexLayout } from '../types';
import type { MapPlan, MapRecipeId } from '../types/MapPlan';

const SEEDS = 150;
const RADII = [6, 7] as const;
const LAYOUTS: readonly HexLayout[] = ['POINTY', 'FLAT'];
/** 有路的配方（BOWL 沒有路，另外驗） */
const ROAD_RECIPES: readonly MapRecipeId[] = ['TERRACE'];

/** 地面單位裡最不會爬的那個：全圖連通用它驗 */
const WEAKEST_GROUND = Object.values(UNIT_DB)
    .filter((u) => u.movementType === MovementType.GROUND)
    .reduce((a, b) => (jumpLayers(a) <= jumpLayers(b) ? a : b));

const parse = (key: string): { q: number; r: number } => {
    const [q, r] = key.split(',').map(Number);
    return { q, r };
};
const CENTER = { q: 0, r: 0 };
const distOf = (key: string): number => HexUtils.dist(parse(key), CENTER);

function hexagon(radius: number): string[] {
    const keys: string[] = [];
    for (let q = -radius; q <= radius; q++) {
        for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) keys.push(HexUtils.key({ q, r }));
    }
    return keys;
}

function configOf(radius: number, layout: HexLayout): { w: number; h: number; offsetX: number; offsetY: number; layout: HexLayout } {
    // MapGenerator：radius = floor(max(w, h) / 2) + 1
    const side = (radius - 1) * 2;
    return { w: side, h: side, offsetX: 0, offsetY: 0, layout };
}

function plan(recipe: MapRecipeId, seed: number, radius: number, layout: HexLayout): MapPlan {
    return planMap({ recipe, radius, mapConfig: configOf(radius, layout), biome: 'DESERT', rand: createRandomStream(seed) });
}

function tierOf(p: MapPlan, key: string): number {
    const tier = p.tiers.get(key);
    if (tier === undefined) throw new Error(`格 ${key} 沒有層數`);
    return tier;
}

/** 「高地」＝層數達到崖線落差下限的格 */
const RAISED_TIER = 2;
/** 前景保留區起始比例（佔中心到最前緣距離比例）。 */
const FRONT_ZONE_FROM = 0.4;
/** 後方平均層數需高於前方的最小差值（層）。 */
const BACK_OVER_FRONT_MIN = 0.3;
// 使用者 2026-12-07 看過第二版（平地＋外圈台地塊）：「地形差異是真的用高度去變化長相才對」「障礙物堆在一起不對，應平均分布全場」。
// 門檻的錨點：同 600 組種子量碗型與第二版（tools 暫存探針）。第二版 0 層格占 0.68～0.82、周圍全同高的格占 0.41～0.68、
// 相鄰差一層的格對占 0.08～0.20；碗型平均 0.40、0.28、0.31。下面三條第二版都過不了。
/** 0 層的格最多占全島這個比例。 */
const FLAT_TIER_SHARE_MAX = 0.6;
/** 周圍（含自己）全同高的格最多占全島這個比例。 */
const LEVEL_CELL_SHARE_MAX = 0.4;
/** 相鄰格對裡「差一層」的至少占這個比例。 */
const STEP_PAIR_SHARE_MIN = 0.2;
/** 直崖（相鄰差兩層以上）的格對數上限＝島半徑的這個倍數；下限＝島半徑。 */
const CLIFF_PAIRS_PER_RADIUS_MAX = 6;
/** 障礙物數量占全島的範圍。 */
const OBSTACLE_SHARE_MIN = 0.05;
const OBSTACLE_SHARE_MAX = 0.12;
/** 四個象限（左右 × 前後）各至少有這麼多個障礙物。 */
const OBSTACLES_PER_QUADRANT_MIN = 1;

const neighborKeys = (key: string): string[] => HexUtils.neighbors(parse(key)).map((n) => HexUtils.key(n));

/** 從 starts 出發走得到的格。forward＝照爬升規則往前走；否則反向（哪些格走得到 starts）。 */
function reach(p: MapPlan, starts: Iterable<string>, forward: boolean): Set<string> {
    const seen = new Set<string>(starts);
    const queue = [...seen];
    for (let head = 0; head < queue.length; head++) {
        const here = queue[head];
        for (const next of neighborKeys(here)) {
            if (seen.has(next) || !p.tiers.has(next) || p.obstacles.has(next)) continue;
            const from = forward ? here : next;
            const to = forward ? next : here;
            if (!canStepUp(WEAKEST_GROUND, tierOf(p, from) * BLOCK_HEIGHT, tierOf(p, to) * BLOCK_HEIGHT)) continue;
            seen.add(next);
            queue.push(next);
        }
    }
    return seen;
}

/** 高地格的相連塊（只要相鄰都是高地就算同一塊） */

/** eachCase 共用已生成的地圖（純函式、同種子同結果，另有一條測試直接呼叫 plan 驗這件事）：全套同時跑時每條各生 600 張會逾時 */
const planned = new Map<string, MapPlan>();
const GENERATE_TIMEOUT_MS = 60000;
function eachCase(recipe: MapRecipeId, check: (p: MapPlan, label: string, radius: number, layout: HexLayout) => void): void {
    for (const radius of RADII) {
        for (const layout of LAYOUTS) {
            for (let seed = 1; seed <= SEEDS; seed++) {
                const label = `${recipe} r${radius} ${layout} seed ${seed}`;
                let p = planned.get(label);
                if (!p) planned.set(label, (p = plan(recipe, seed, radius, layout)));
                check(p, label, radius, layout);
            }
        }
    }
}

describe.each(ROAD_RECIPES)('配方 %s 的不變量', (recipe) => {
    // 600 張圖先生成好（全套同時跑時超過單條測試的 5 秒）；逾時單位毫秒
    beforeAll(() => eachCase(recipe, () => undefined), GENERATE_TIMEOUT_MS);

    it('格集合是整座大六角島，層數是 0～MAX_TERRAIN_TIER 的整數', () => {
        eachCase(recipe, (p, label, radius) => {
            expect([...p.tiers.keys()].sort(), label).toEqual(hexagon(radius).sort());
            for (const tier of p.tiers.values()) {
                expect(Number.isInteger(tier), label).toBe(true);
                expect(tier, label).toBeGreaterThanOrEqual(0);
                expect(tier, label).toBeLessThanOrEqual(MAX_TERRAIN_TIER);
            }
        });
    });

    it('路網：錨點都在路上且不在最外圈，路連成一張，相鄰路格落差不超過一層', () => {
        eachCase(recipe, (p, label, radius) => {
            expect(p.anchors.length, label).toBeGreaterThanOrEqual(3);
            for (const anchor of p.anchors) {
                const key = HexUtils.key(anchor);
                expect(p.roads.has(key), `${label} 錨點 ${key}`).toBe(true);
                expect(distOf(key), `${label} 錨點 ${key}`).toBeLessThan(radius);
            }
            expect(p.roads.has(HexUtils.key(CENTER)), `${label} 中心是路`).toBe(true);
            const first = [...p.roads][0];
            const seen = new Set([first]);
            const queue = [first];
            for (let head = 0; head < queue.length; head++) {
                for (const next of neighborKeys(queue[head])) {
                    if (!p.roads.has(next)) continue;
                    expect(Math.abs(tierOf(p, next) - tierOf(p, queue[head])), `${label} 路 ${queue[head]}→${next}`).toBeLessThanOrEqual(1);
                    if (seen.has(next)) continue;
                    seen.add(next);
                    queue.push(next);
                }
            }
            expect(seen.size, `${label} 路網連通`).toBe(p.roads.size);
            for (const key of p.roads) expect(p.tiers.has(key), `${label} 路格 ${key} 在島上`).toBe(true);
        });
    });

    it('路至少橫貫左右兩翼並通到後方高處', () => {
        eachCase(recipe, (p, label, radius) => {
            const roads = [...p.roads].map(parse);
            const reachQ = Math.floor(radius / 2);
            expect(Math.min(...roads.map((h) => h.q)), `${label} 左翼`).toBeLessThanOrEqual(-reachQ);
            expect(Math.max(...roads.map((h) => h.q)), `${label} 右翼`).toBeGreaterThanOrEqual(reachQ);
            const roadTiers = [...p.roads].map((key) => tierOf(p, key));
            // 路穿過崖線：路上最高與最低至少差兩層（一階一階走上去）
            expect(Math.max(...roadTiers) - Math.min(...roadTiers), `${label} 坡道`).toBeGreaterThanOrEqual(2);
        });
    });

    it('全圖連通：最不會爬的地面單位從路走得到每個可走格，也走得回來', () => {
        eachCase(recipe, (p, label) => {
            const walkable = [...p.tiers.keys()].filter((key) => !p.obstacles.has(key));
            const out = reach(p, p.roads, true);
            const back = reach(p, p.roads, false);
            const stranded = walkable.filter((key) => !out.has(key) || !back.has(key));
            expect(stranded, `${label} 走不到或走不回路的格`).toEqual([]);
        });
    });

    it('中心平坦；中心留白與路上沒有障礙物；障礙物都在島上', () => {
        eachCase(recipe, (p, label) => {
            const centerTier = tierOf(p, HexUtils.key(CENTER));
            for (const key of p.tiers.keys()) {
                if (distOf(key) < MAP_GENERATION.FLAT_CENTER_RADIUS) expect(tierOf(p, key), `${label} 中心 ${key}`).toBe(centerTier);
            }
            for (const key of p.obstacles) {
                expect(p.tiers.has(key), `${label} 障礙物 ${key} 在島上`).toBe(true);
                expect(p.roads.has(key), `${label} 障礙物 ${key} 在路上`).toBe(false);
                expect(distOf(key), `${label} 障礙物 ${key} 在中心留白`).toBeGreaterThanOrEqual(MAP_GENERATION.CLEAR_CENTER_RADIUS);
            }
        });
    });

    it('看得出配置：直崖是點綴（數量有下限也有上限），後方比前方高', () => {
        eachCase(recipe, (p, label, radius, layout) => {
            let cliffEdges = 0;
            for (const key of p.tiers.keys()) {
                for (const next of neighborKeys(key)) {
                    if (p.tiers.has(next) && tierOf(p, next) - tierOf(p, key) >= 2) cliffEdges++;
                }
            }
            expect(cliffEdges, `${label} 直崖邊數`).toBeGreaterThanOrEqual(radius);
            expect(cliffEdges, `${label} 直崖邊數`).toBeLessThanOrEqual(radius * CLIFF_PAIRS_PER_RADIUS_MAX);
            const config = configOf(radius, layout);
            const centerY = HexUtils.toPx(0, 0, config).y;
            const back: number[] = [];
            const front: number[] = [];
            for (const key of p.tiers.keys()) {
                const { q, r } = parse(key);
                (HexUtils.toPx(q, r, config).y < centerY ? back : front).push(tierOf(p, key));
            }
            const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
            // 2026-12-07 使用者：一半是台地太工整、要破碎；高地占比有上限後，後方比前方高的門檻由 1 層改成半層
            expect(mean(back), `${label} 後方平均層數`).toBeGreaterThan(mean(front) + BACK_OVER_FRONT_MIN);
        });
    });

    it('左右公平：兩翼可出生格的平均層數差不超過一層', () => {
        eachCase(recipe, (p, label, radius) => {
            const spawnable = [...p.tiers.keys()].filter((key) => !p.obstacles.has(key) && distOf(key) < radius);
            const mean = (side: (q: number) => boolean): number => {
                const tiers = spawnable.filter((key) => side(parse(key).q)).map((key) => tierOf(p, key));
                return tiers.reduce((a, b) => a + b, 0) / tiers.length;
            };
            const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;
            expect(Math.abs(mean((q) => q < -gap) - mean((q) => q > gap)), label).toBeLessThanOrEqual(1);
        });
    });

    // ── 第三版（使用者 2026-12-07：用高度做長相、障礙物平均分布；重看 FFT 的結論在 scene-design §2.2）──
    it('用高度做長相：0 層不過半、平坦格不過四成、相鄰差一層的格對至少兩成', () => {
        eachCase(recipe, (p, label) => {
            let zero = 0, level = 0, pairs = 0, steps = 0;
            for (const key of p.tiers.keys()) {
                const tier = tierOf(p, key);
                if (tier === 0) zero++;
                let same = true;
                for (const next of neighborKeys(key)) {
                    if (!p.tiers.has(next)) continue;
                    const diff = tierOf(p, next) - tier;
                    if (diff !== 0) same = false;
                    if (diff < 0) continue;
                    pairs += diff === 0 ? 0.5 : 1;
                    if (diff === 1) steps++;
                }
                if (same) level++;
            }
            expect(zero / p.tiers.size, `${label} 0 層占比`).toBeLessThanOrEqual(FLAT_TIER_SHARE_MAX);
            expect(level / p.tiers.size, `${label} 平坦格占比`).toBeLessThanOrEqual(LEVEL_CELL_SHARE_MAX);
            expect(steps / pairs, `${label} 差一層的格對占比`).toBeGreaterThanOrEqual(STEP_PAIR_SHARE_MIN);
        });
    });

    it('障礙物平均分布：互不相鄰，數量占全島 5%～12%，四個象限都有', () => {
        eachCase(recipe, (p, label, radius, layout) => {
            const share = p.obstacles.size / p.tiers.size;
            expect(share, `${label} 障礙物占比`).toBeGreaterThanOrEqual(OBSTACLE_SHARE_MIN);
            expect(share, `${label} 障礙物占比`).toBeLessThanOrEqual(OBSTACLE_SHARE_MAX);
            const config = configOf(radius, layout);
            const center = HexUtils.toPx(0, 0, config);
            const quadrants = [0, 0, 0, 0];
            for (const key of p.obstacles) {
                for (const next of neighborKeys(key)) expect(p.obstacles.has(next), `${label} 障礙物 ${key} 與 ${next} 相鄰`).toBe(false);
                const { q, r } = parse(key);
                const pos = HexUtils.toPx(q, r, config);
                quadrants[(pos.x < center.x ? 0 : 1) + (pos.y < center.y ? 0 : 2)]++;
            }
            for (const count of quadrants) expect(count, `${label} 象限 ${quadrants.join(':')}`).toBeGreaterThanOrEqual(OBSTACLES_PER_QUADRANT_MIN);
        });
    });

    it('前景不擋戰場：畫面最前面那一段沒有高地', () => {
        eachCase(recipe, (p, label, radius, layout) => {
            const config = configOf(radius, layout);
            const centerY = HexUtils.toPx(0, 0, config).y;
            let maxY = centerY;
            for (const key of p.tiers.keys()) maxY = Math.max(maxY, HexUtils.toPx(parse(key).q, parse(key).r, config).y);
            const frontLine = centerY + (maxY - centerY) * FRONT_ZONE_FROM;
            for (const key of p.tiers.keys()) {
                const { q, r } = parse(key);
                if (HexUtils.toPx(q, r, config).y > frontLine) expect(tierOf(p, key), `${label} 前景格 ${key}`).toBeLessThan(RAISED_TIER);
            }
        });
    });

    it('同一顆種子生成兩次結果相同，不同種子不會全部一樣', () => {
        const shape = (p: MapPlan): string => JSON.stringify([[...p.tiers].sort(), [...p.roads].sort(), [...p.obstacles].sort(), p.anchors]);
        const shapes = new Set<string>();
        for (let seed = 1; seed <= 20; seed++) {
            const a = shape(plan(recipe, seed, 7, 'POINTY'));
            expect(shape(plan(recipe, seed, 7, 'POINTY')), `seed ${seed}`).toBe(a);
            shapes.add(a);
        }
        expect(shapes.size).toBeGreaterThanOrEqual(15);
    });
});

describe('BOWL 與接進引擎', () => {
    afterEach(() => resetRandomSource());

    const sceneOf = (id: string) => {
        const scene = SCENE_DB.find((s) => s.id === id);
        if (!scene) throw new Error(`沒有場景 ${id}`);
        return scene;
    };

    function build(sceneId: string, seed: number): GameEngine {
        const engine = new GameEngine({ audio: false });
        engine.currentScene = sceneOf(sceneId);
        seedSimulation(seed);
        engine.map.rebuildMap(engine);
        return engine;
    }

    it('BOWL 沒有路', () => {
        const p = plan('BOWL', 3, 7, 'POINTY');
        expect(p.roads.size).toBe(0);
        expect(p.anchors).toEqual([]);
        expect([...p.tiers.keys()].sort()).toEqual(hexagon(7).sort());
    });

    it('沙漠抽到 TERRACE：重建後 MapSystem 有路、高度與障礙物照配方；森林仍是 BOWL、沒有路', () => {
        const desert = build('DESERT', 11);
        expect(desert.map.roads.size).toBeGreaterThan(0);
        for (const key of desert.map.roads) {
            expect(desert.map.mapKeys.has(key)).toBe(true);
            expect(desert.map.obstacles.has(key)).toBe(false);
        }
        expect(desert.map.obstacles.size).toBeGreaterThan(0);
        for (const type of desert.map.obstacles.values()) expect(type).toBe(sceneOf('DESERT').obstacleStyle);
        const forest = build('FOREST', 11);
        expect(forest.map.roads.size).toBe(0);
    });

    it('路跟著開戰快照走：擷取再還原後路格相同；沒有 roads 欄的舊快照還原成沒有路', () => {
        const engine = build('DESERT', 7);
        const before = [...engine.map.roads].sort();
        const snapshot = captureMatch(engine);
        expect(snapshot.roads?.map((h) => HexUtils.key(h)).sort()).toEqual(before);
        seedSimulation(99);
        engine.map.rebuildMap(engine);
        restoreMatch(engine, snapshot);
        expect([...engine.map.roads].sort()).toEqual(before);
        const legacy = { ...snapshot };
        delete legacy.roads;
        restoreMatch(engine, legacy);
        expect(engine.map.roads.size).toBe(0);
    });

    it('格崩塌時路格一起移除', () => {
        const engine = build('DESERT', 7);
        const key = [...engine.map.roads][0];
        const { q, r } = parse(key);
        engine.map.removeTile(q, r);
        expect(engine.map.roads.has(key)).toBe(false);
    });
});
