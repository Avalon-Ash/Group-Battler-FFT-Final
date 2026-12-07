// 地圖配方的不變量（docs/plans/render-arch/scene-design.md §5.2）。
// 主代理寫的紅色驗收：斷言與門檻不得修改；實作不到就停下回報。
import { afterEach, describe, expect, it } from 'vitest';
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
const RAISED_SHARE_MIN = 0.14;
const RAISED_SHARE_MAX = 0.3;
const RAISED_BLOCK_SHARE_MAX = 0.2;
/** 這麼大的高地塊才要求兩處上下口；兩處至少相隔幾格 */
const BIG_BLOCK_CELLS = 6;
const DOOR_MIN_APART = 3;
const WING_RAISED_DIFF_MAX = 0.15;
const WING_RAISED_SHARE_MAX = 0.4;
/** 前景區：格心在中心與最前緣之間、超過這個比例的那一段 */
const FRONT_ZONE_FROM = 0.4;
const BACK_OVER_FRONT_MIN = 0.5;
// 使用者 2026-12-07 看過破碎版：「靠近之前碗型分布戰場比較公平一點，微調就好不是回到碗型」。
// 碗型的分布＝中間留一大片平地、高地在外圈、兩翼都有；崖與上下口照留。
/** 中央競技場半徑占島半徑的比例：這個距離內沒有高地。 */
const ARENA_RADIUS_SHARE = 0.5;
/** 內外環的分界（占島半徑比例）；量測碗型 600 組外環平均比內環高 1.07 層。 */
const RING_SPLIT_SHARE = 0.6;
/** 外環平均層數至少比內環高這麼多（層）。 */
const OUTER_OVER_INNER_MIN = 0.3;
/** 兩翼高地格數（含最外圈）較少的一翼至少是較多一翼的這個比例。 */
const WING_RAISED_BALANCE_MIN = 0.6;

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
function raisedBlocks(p: MapPlan): string[][] {
    const seen = new Set<string>();
    const blocks: string[][] = [];
    for (const [start, tier] of p.tiers) {
        if (tier < RAISED_TIER || seen.has(start)) continue;
        const block = [start];
        seen.add(start);
        for (let head = 0; head < block.length; head++) {
            for (const next of neighborKeys(block[head])) {
                if (seen.has(next) || (p.tiers.get(next) ?? 0) < RAISED_TIER) continue;
                seen.add(next);
                block.push(next);
            }
        }
        blocks.push(block);
    }
    return blocks;
}

function eachCase(recipe: MapRecipeId, check: (p: MapPlan, label: string, radius: number, layout: HexLayout) => void): void {
    for (const radius of RADII) {
        for (const layout of LAYOUTS) {
            for (let seed = 1; seed <= SEEDS; seed++) check(plan(recipe, seed, radius, layout), `${recipe} r${radius} ${layout} seed ${seed}`, radius, layout);
        }
    }
}

describe.each(ROAD_RECIPES)('配方 %s 的不變量', (recipe) => {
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

    it('看得出配置：有兩層以上的直崖，後方比前方高', () => {
        eachCase(recipe, (p, label, radius, layout) => {
            let cliffEdges = 0;
            for (const key of p.tiers.keys()) {
                for (const next of neighborKeys(key)) {
                    if (p.tiers.has(next) && tierOf(p, next) - tierOf(p, key) >= 2) cliffEdges++;
                }
            }
            expect(cliffEdges, `${label} 直崖邊數`).toBeGreaterThanOrEqual(radius);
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

    // ── 破碎（使用者 2026-12-07：「一半是台地有點太工整，隨機到台地上的隊伍基本上穩贏，破碎一點」）──
    it('不工整：高地占全島 14%～30%，至少分成兩塊，最大一塊不超過全島 20%', () => {
        eachCase(recipe, (p, label) => {
            const blocks = raisedBlocks(p);
            const total = blocks.reduce((sum, b) => sum + b.length, 0);
            expect(total / p.tiers.size, `${label} 高地占比`).toBeGreaterThanOrEqual(RAISED_SHARE_MIN);
            expect(total / p.tiers.size, `${label} 高地占比`).toBeLessThanOrEqual(RAISED_SHARE_MAX);
            expect(blocks.length, `${label} 高地塊數`).toBeGreaterThanOrEqual(2);
            expect(Math.max(...blocks.map((b) => b.length)) / p.tiers.size, `${label} 最大一塊`).toBeLessThanOrEqual(RAISED_BLOCK_SHARE_MAX);
        });
    });

    it('不卡坡道：夠大的高地塊至少有兩處分開的上下口（差一層、兩邊都不是障礙物）', () => {
        eachCase(recipe, (p, label) => {
            for (const block of raisedBlocks(p)) {
                if (block.length < BIG_BLOCK_CELLS) continue;
                const inBlock = new Set(block);
                const doors = new Set<string>();
                for (const key of block) {
                    if (p.obstacles.has(key)) continue;
                    for (const next of neighborKeys(key)) {
                        if (!p.tiers.has(next) || inBlock.has(next) || p.obstacles.has(next)) continue;
                        if (tierOf(p, key) - tierOf(p, next) === 1) doors.add(next);
                    }
                }
                const list = [...doors];
                const apart = list.some((a) => list.some((b) => HexUtils.dist(parse(a), parse(b)) >= DOOR_MIN_APART));
                expect(apart, `${label} 高地塊 ${block[0]}（${block.length} 格）的上下口 ${list.join(' ')}`).toBe(true);
            }
        });
    });

    it('兩翼對等：可出生格裡高地的占比，兩翼相差不超過 15 個百分點，單翼不超過 40%', () => {
        eachCase(recipe, (p, label, radius) => {
            const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;
            const share = (side: (q: number) => boolean): number => {
                const cells = [...p.tiers.keys()].filter((key) => !p.obstacles.has(key) && distOf(key) < radius && side(parse(key).q));
                return cells.filter((key) => tierOf(p, key) >= RAISED_TIER).length / cells.length;
            };
            const left = share((q) => q < -gap);
            const right = share((q) => q > gap);
            expect(Math.abs(left - right), `${label} 兩翼高地占比 ${left.toFixed(2)} / ${right.toFixed(2)}`).toBeLessThanOrEqual(WING_RAISED_DIFF_MAX);
            expect(Math.max(left, right), `${label} 單翼高地占比`).toBeLessThanOrEqual(WING_RAISED_SHARE_MAX);
        });
    });

    it('像碗：中央競技場內沒有高地，外環平均比內環高，兩翼的高地格數相當', () => {
        eachCase(recipe, (p, label, radius) => {
            const arena = Math.ceil(radius * ARENA_RADIUS_SHARE);
            const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;
            let outerSum = 0, outerCount = 0, innerSum = 0, innerCount = 0, left = 0, right = 0;
            for (const key of p.tiers.keys()) {
                const tier = tierOf(p, key);
                const dist = distOf(key);
                if (dist < arena) expect(tier, `${label} 競技場內 ${key}`).toBeLessThan(RAISED_TIER);
                if (dist >= radius * RING_SPLIT_SHARE) { outerSum += tier; outerCount++; } else { innerSum += tier; innerCount++; }
                if (tier < RAISED_TIER) continue;
                const { q } = parse(key);
                if (q < -gap) left++;
                else if (q > gap) right++;
            }
            expect(outerSum / outerCount - innerSum / innerCount, `${label} 外環減內環`).toBeGreaterThanOrEqual(OUTER_OVER_INNER_MIN);
            expect(Math.min(left, right) / Math.max(left, right), `${label} 兩翼高地 ${left}:${right}`).toBeGreaterThanOrEqual(WING_RAISED_BALANCE_MIN);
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

    it('障礙物成組：數量落在島的 5%～14%，至少一半緊鄰另一個障礙物', () => {
        eachCase(recipe, (p, label) => {
            const share = p.obstacles.size / p.tiers.size;
            expect(share, `${label} 障礙物占比`).toBeGreaterThanOrEqual(0.05);
            expect(share, `${label} 障礙物占比`).toBeLessThanOrEqual(0.14);
            const grouped = [...p.obstacles].filter((key) => neighborKeys(key).some((n) => p.obstacles.has(n))).length;
            expect(grouped / p.obstacles.size, `${label} 成組比例`).toBeGreaterThanOrEqual(0.5);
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
