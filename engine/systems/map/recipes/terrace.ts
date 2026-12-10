// ╔══════════════════════════════════════════════════════════╗
// ║  terrace — TERRACE（階地）地圖配方實作                    ║
// ║  職責：純函式；高度場（幾座新月沙丘：緩面一格一層、陡面   ║
// ║        直落成崖，陡面朝畫面前後不朝左右）→路網→連通修補→ ║
// ║        全場均勻的障礙物；不滿足不變量時於配方內重抽。     ║
// ║  上游：engine/systems/map/recipes/planMap.ts              ║
// ║  [ARCH] 亂數只取 input.rand；連通判定共用 ClimbRule 與    ║
// ║         UNIT_DB（不寫死 jump）；分翼共用 GAME_APP_PARAM。 ║
// ╚══════════════════════════════════════════════════════════╝

import type { Hex } from '../../../../types';
import { MovementType } from '../../../../types';
import type { MapPlan, MapPlanInput } from '../../../../types/MapPlan';
import type { RandomSource } from '../../../math/rng';
import { canStepUp, jumpLayers, type Climber } from '../../../math/ClimbRule';
import { HexUtils } from '../../../utils';
import { UNIT_DB } from '../../../../data/units';
import {
    BLOCK_HEIGHT,
    FIELD_CENTER,
    GAME_APP_PARAM,
    MAP_GENERATION,
    MAX_TERRAIN_TIER,
    TERRACE_RECIPE_PARAM as P,
} from '../../../../constants';

const CENTER_KEY = HexUtils.key(FIELD_CENTER);

/** 地面單位中跳躍力最低者（SSOT：從 UNIT_DB 與 ClimbRule 導出）。 */
const WEAKEST_GROUND: Climber = Object.values(UNIT_DB)
    .filter((u) => u.movementType === MovementType.GROUND)
    .reduce((a, b) => (jumpLayers(a) <= jumpLayers(b) ? a : b));

interface TileInfo {
    key: string;
    q: number;
    r: number;
    dist: number;
    nx: number;
    ny: number;
}

interface IslandData {
    tiles: TileInfo[];
    byKey: Map<string, TileInfo>;
    neighbors: Map<string, string[]>;
    interior: TileInfo[];
}

function randRange(rand: RandomSource, min: number, max: number): number {
    return min + rand() * (max - min);
}

function pickRandom<T>(rand: RandomSource, list: readonly T[]): T {
    return list[Math.floor(rand() * list.length)];
}

function shuffleInPlace<T>(rand: RandomSource, list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
    }
    return list;
}

/** 建立島上所有格的幾何資訊與相鄰表。 */
function buildIsland(input: MapPlanInput): IslandData {
    const { radius, mapConfig } = input;
    const centerPos = HexUtils.toPx(FIELD_CENTER.q, FIELD_CENTER.r, mapConfig);
    const raw: { key: string; q: number; r: number; dist: number; dx: number; dy: number }[] = [];
    let maxAbsX = 1;
    let maxAbsY = 1;

    for (let q = -radius; q <= radius; q++) {
        for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
            const key = HexUtils.key({ q, r });
            const pos = HexUtils.toPx(q, r, mapConfig);
            const dx = pos.x - centerPos.x;
            const dy = pos.y - centerPos.y;
            if (Math.abs(dx) > maxAbsX) maxAbsX = Math.abs(dx);
            if (Math.abs(dy) > maxAbsY) maxAbsY = Math.abs(dy);
            raw.push({ key, q, r, dist: HexUtils.dist({ q, r }, FIELD_CENTER), dx, dy });
        }
    }

    const tiles: TileInfo[] = [];
    const byKey = new Map<string, TileInfo>();
    const interior: TileInfo[] = [];

    for (const item of raw) {
        const info: TileInfo = {
            key: item.key,
            q: item.q,
            r: item.r,
            dist: item.dist,
            nx: item.dx / maxAbsX,
            ny: item.dy / maxAbsY,
        };
        tiles.push(info);
        byKey.set(item.key, info);
        if (item.dist < radius) interior.push(info);
    }

    const neighbors = new Map<string, string[]>();
    for (const t of tiles) {
        const list: string[] = [];
        for (const n of HexUtils.neighbors({ q: t.q, r: t.r })) {
            const nk = HexUtils.key(n);
            if (byKey.has(nk)) list.push(nk);
        }
        neighbors.set(t.key, list);
    }

    return { tiles, byKey, neighbors, interior };
}

/** 在島上找一條起點到終點的低代價路徑（保證每步相鄰）。 */
function findPath(
    startKey: string,
    goalKey: string,
    neighbors: ReadonlyMap<string, string[]>,
    stepCost: (next: string, from: string) => number,
): string[] {
    if (startKey === goalKey) return [startKey];
    const dist = new Map<string, number>([[startKey, 0]]);
    const prev = new Map<string, string>();
    const open: string[] = [startKey];

    while (open.length > 0) {
        let bestIdx = 0;
        let bestD = dist.get(open[0])!;
        for (let i = 1; i < open.length; i++) {
            const d = dist.get(open[i])!;
            if (d < bestD) {
                bestD = d;
                bestIdx = i;
            }
        }
        const cur = open.splice(bestIdx, 1)[0];
        if (cur === goalKey) break;
        if (bestD > (dist.get(cur) ?? Infinity)) continue;

        for (const next of neighbors.get(cur) ?? []) {
            const nd = bestD + stepCost(next, cur);
            if (nd < (dist.get(next) ?? Infinity)) {
                dist.set(next, nd);
                prev.set(next, cur);
                open.push(next);
            }
        }
    }

    const path: string[] = [];
    let cur: string | undefined = goalKey;
    while (cur !== undefined) {
        path.push(cur);
        if (cur === startKey) break;
        cur = prev.get(cur);
    }
    path.reverse();
    return path;
}

/** 從 starts 出發依 ClimbRule 計算單向可達集合（forward＝往外走，false＝走回來）。 */
function reachFrom(
    starts: Iterable<string>,
    tiers: ReadonlyMap<string, number>,
    obstacles: ReadonlySet<string>,
    neighbors: ReadonlyMap<string, string[]>,
    forward: boolean,
): Set<string> {
    const seen = new Set<string>(starts);
    const queue = [...seen];
    for (let head = 0; head < queue.length; head++) {
        const here = queue[head];
        const hereH = tiers.get(here)! * BLOCK_HEIGHT;
        for (const next of neighbors.get(here) ?? []) {
            if (seen.has(next) || obstacles.has(next)) continue;
            const nextH = tiers.get(next)! * BLOCK_HEIGHT;
            const ok = forward
                ? canStepUp(WEAKEST_GROUND, hereH, nextH)
                : canStepUp(WEAKEST_GROUND, nextH, hereH);
            if (!ok) continue;
            seen.add(next);
            queue.push(next);
        }
    }
    return seen;
}

function isAllConnected(
    tiles: readonly TileInfo[],
    tiers: ReadonlyMap<string, number>,
    roads: ReadonlySet<string>,
    obstacles: ReadonlySet<string>,
    neighbors: ReadonlyMap<string, string[]>,
): boolean {
    const out = reachFrom(roads, tiers, obstacles, neighbors, true);
    const back = reachFrom(roads, tiers, obstacles, neighbors, false);
    for (const t of tiles) {
        if (obstacles.has(t.key)) continue;
        if (!out.has(t.key) || !back.has(t.key)) return false;
    }
    return true;
}

/** 一座新月沙丘（座標單位＝格）：脊線中心、半長、脊高、脊線方向、陡面朝畫面前（+1）或後（−1）、兩端往陡面彎多少 */
interface Dune {
    u: number;
    v: number;
    half: number;
    height: number;
    cos: number;
    sin: number;
    lee: number;
    bow: number;
    /** 陡面是不是直落成崖；不是的話兩面都是緩坡（圓丘） */
    steep: boolean;
}

function makeDune(rand: RandomSource, radius: number, uMin: number, uMax: number, steep: boolean): Dune {
    const tilt = randRange(rand, -P.DUNE_TILT_MAX_RAD, P.DUNE_TILT_MAX_RAD);
    return {
        u: randRange(rand, uMin, uMax) * radius,
        v: randRange(rand, P.DUNE_V_MIN, P.DUNE_V_MAX) * radius,
        half: randRange(rand, P.DUNE_HALF_MIN, P.DUNE_HALF_MAX) * radius,
        height: randRange(rand, P.DUNE_HEIGHT_MIN, P.DUNE_HEIGHT_MAX),
        cos: Math.cos(tilt),
        sin: Math.sin(tilt),
        lee: rand() < P.DUNE_LEE_FRONT_CHANCE ? 1 : -1,
        bow: randRange(rand, P.DUNE_BOW_MIN, P.DUNE_BOW_MAX),
        steep,
    };
}

/** 沙丘在 (u, v) 的高度（層，未取整）：脊線往兩端收低；緩面每格降 DUNE_SLOPE，陡面直接落到底 */
function duneHeight(d: Dune, u: number, v: number): number {
    const du = u - d.u;
    const dv = v - d.v;
    const along = (du * d.cos + dv * d.sin) / d.half;
    const taper = 1 - along * along;
    if (taper <= 0) return 0;
    const across = (dv * d.cos - du * d.sin) * d.lee - d.bow * along * along;
    if (d.steep && across > P.DUNE_CREST_HALF) return 0;
    return Math.max(0, d.height * taper - Math.max(0, Math.abs(across) - P.DUNE_CREST_HALF) * P.DUNE_SLOPE);
}

/** 高度場：左右成對的沙丘（兩翼對等靠構造）＋後方中間一座帶崖的；前景淡出、中心留平 */
function planHeights(island: IslandData, radius: number, rand: RandomSource): Map<string, number> {
    const dunes: Dune[] = [];
    const pairs = radius >= P.DUNE_THIRD_PAIR_MIN_RADIUS ? P.DUNE_PAIRS + 1 : P.DUNE_PAIRS;
    for (let i = 0; i < pairs; i++) {
        // 第一組帶崖，其餘是圓丘：崖是點綴，不是每座都有
        dunes.push(makeDune(rand, radius, -P.DUNE_U_MAX, -P.DUNE_U_MIN, i === 0));
        dunes.push(makeDune(rand, radius, P.DUNE_U_MIN, P.DUNE_U_MAX, i === 0));
    }
    const rear = makeDune(rand, radius, -P.DUNE_U_MIN, P.DUNE_U_MIN, true);
    rear.v = P.DUNE_V_MIN * radius;
    dunes.push(rear);

    const tiers = new Map<string, number>();
    for (const t of island.tiles) {
        let h = 0;
        if (t.dist >= MAP_GENERATION.FLAT_CENTER_RADIUS) {
            for (const d of dunes) h = Math.max(h, duneHeight(d, t.nx * radius, t.ny * radius));
            h *= Math.min(1, Math.max(0, (P.FRONT_FADE_END - t.ny) / (P.FRONT_FADE_END - P.FRONT_FADE_START)));
        }
        tiers.set(t.key, Math.min(MAX_TERRAIN_TIER, Math.round(h)));
    }
    return tiers;
}

/** 長相類的不變量（起伏、崖的數量、兩翼對等、障礙物分布）：構造保證不了，不過就重抽。走得通與路的規則在 tryPlanTerrace 裡把關。 */
function validatePlan(plan: MapPlan, island: IslandData, radius: number): boolean {
    const { tiles, neighbors } = island;
    const { tiers, roads, obstacles, anchors } = plan;
    const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;
    const wingSum = [0, 0];
    const wingCount = [0, 0];
    const quadrants = [0, 0, 0, 0];
    let zero = 0;
    let level = 0;
    let pairs = 0;
    let steps = 0;
    let cliffs = 0;
    let backSum = 0;
    let backCount = 0;
    let frontSum = 0;
    for (const t of tiles) {
        const tier = tiers.get(t.key)!;
        if (t.ny > P.FRONT_ZONE_FROM && tier >= P.CLIFF_EDGE_MIN_DROP) return false;
        if (tier === 0) zero++;
        if (t.ny < 0) {
            backSum += tier;
            backCount++;
        } else frontSum += tier;
        if (obstacles.has(t.key)) quadrants[(t.nx < 0 ? 0 : 1) + (t.ny < 0 ? 0 : 2)]++;
        else if (t.dist < radius && Math.abs(t.q) > gap) {
            const side = t.q < 0 ? 0 : 1;
            wingSum[side] += tier;
            wingCount[side]++;
        }
        let same = true;
        for (const nk of neighbors.get(t.key)!) {
            const diff = tiers.get(nk)! - tier;
            if (diff !== 0) same = false;
            if (diff < 0) continue;
            pairs += diff === 0 ? P.HALF : 1;
            if (diff === 1) steps++;
            else if (diff >= P.CLIFF_EDGE_MIN_DROP) cliffs++;
        }
        if (same) level++;
    }
    if (zero > tiles.length * P.FLAT_TIER_SHARE_MAX || level > tiles.length * P.LEVEL_CELL_SHARE_MAX) return false;
    if (steps < pairs * P.STEP_PAIR_SHARE_MIN) return false;
    if (cliffs < radius || cliffs > radius * P.CLIFF_PAIRS_PER_RADIUS_MAX) return false;
    if (backSum / backCount < frontSum / (tiles.length - backCount) + P.BACK_OVER_FRONT_MIN) return false;
    if (Math.abs(wingSum[0] / wingCount[0] - wingSum[1] / wingCount[1]) > 1) return false;
    if (obstacles.size < tiles.length * P.OBSTACLE_HARD_MIN_SHARE || Math.min(...quadrants) < 1) return false;
    // 路要爬到後方高處（最後一個錨點）
    return tiers.get(HexUtils.key(anchors[anchors.length - 1]))! >= P.CLIFF_EDGE_MIN_DROP;
}

function tryPlanTerrace(input: MapPlanInput, island: IslandData, rand: RandomSource): MapPlan | null {
    const { radius } = input;
    const { tiles, byKey, neighbors, interior } = island;

    // 1. 高度場
    const tiers = planHeights(island, radius, rand);

    // 2. 錨點：中心、兩翼最低處、後方最高處（全在內圈）
    const reachQ = Math.floor(radius / 2);
    const pickBy = (cands: TileInfo[], score: (t: TileInfo) => number): TileInfo | undefined =>
        shuffleInPlace(rand, cands).sort((a, b) => score(a) - score(b))[0];
    const lowScore = (t: TileInfo): number => tiers.get(t.key)!;
    const leftAnchor = pickBy(interior.filter((t) => t.q <= -reachQ && t.ny <= P.WING_MAX_NY), lowScore);
    const rightAnchor = pickBy(interior.filter((t) => t.q >= reachQ && t.ny <= P.WING_MAX_NY), lowScore);
    const backAnchor = pickBy(interior.filter((t) => t.ny < 0), (t) => -tiers.get(t.key)!);
    if (!leftAnchor || !rightAnchor || !backAnchor) return null;
    const anchors = [FIELD_CENTER, leftAnchor, rightAnchor, backAnchor].map((t) => ({ q: t.q, r: t.r }));

    // 3. 路網：橫路（左翼—中心—右翼）＋爬到後方高處；每一步最多差一層
    const jitter = new Map<string, number>();
    for (const t of tiles) jitter.set(t.key, rand() * P.ROAD_JITTER_COST);
    const roads = new Set<string>();
    /** 這格當路會不會和旁邊已有的路格差兩層以上（路格之間只准一階一階走） */
    const clashes = (key: string): boolean =>
        neighbors.get(key)!.some((nk) => roads.has(nk) && Math.abs(tiers.get(nk)! - tiers.get(key)!) > 1);
    const roadCost = (next: string, from: string): number => {
        const tier = tiers.get(next)!;
        if (Math.abs(tier - tiers.get(from)!) > 1 || clashes(next)) return Infinity;
        if (roads.has(next)) return P.ROAD_REUSE_COST;
        return 1 + jitter.get(next)! + tier * P.ROAD_CLIMB_COST + (byKey.get(next)!.dist >= radius ? P.ROAD_OUTER_RING_COST : 0);
    };
    for (const goal of [leftAnchor, rightAnchor, backAnchor]) {
        const path = findPath(CENTER_KEY, goal.key, neighbors, roadCost);
        if (path[0] !== CENTER_KEY) return null;
        for (const k of path) roads.add(k);
    }
    // 局部拓寬：只加同高的內圈鄰格
    let widened = 0;
    for (const rk of shuffleInPlace(rand, [...roads])) {
        if (widened >= P.ROAD_WIDEN_MAX_TILES) break;
        if (rand() >= P.ROAD_WIDEN_CHANCE) continue;
        const cand = neighbors.get(rk)!.filter((nk) => !roads.has(nk) && byKey.get(nk)!.dist < radius && tiers.get(nk) === tiers.get(rk) && !clashes(nk));
        if (cand.length > 0) {
            roads.add(pickRandom(rand, cand));
            widened++;
        }
    }

    // 4. 全圖連通修補（只補孤立格，不做全圖平滑）
    const none = new Set<string>();
    const maxJump = jumpLayers(WEAKEST_GROUND);
    for (let iter = 0; iter < tiles.length; iter++) {
        const out = reachFrom(roads, tiers, none, neighbors, true);
        const back = reachFrom(roads, tiers, none, neighbors, false);
        let repaired = false;
        for (const t of tiles) {
            if (roads.has(t.key) || t.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) continue;
            const near = neighbors.get(t.key)!;
            if (!out.has(t.key)) {
                const from = near.filter((nk) => out.has(nk)).map((nk) => tiers.get(nk)!);
                if (from.length > 0) {
                    tiers.set(t.key, Math.min(MAX_TERRAIN_TIER, Math.max(...from) + maxJump));
                    repaired = true;
                    break;
                }
            }
            if (!back.has(t.key)) {
                const to = near.filter((nk) => back.has(nk)).map((nk) => tiers.get(nk)!);
                if (to.length > 0) {
                    tiers.set(t.key, Math.max(0, Math.min(...to) - maxJump));
                    repaired = true;
                    break;
                }
            }
        }
        if (!repaired) break;
    }

    // 5. 障礙物：全場均勻。先用寬間距鋪開，不夠再用「不相鄰」補；路上與中心留白不擺，擺了會斷路就不擺
    const obstacles = new Set<string>();
    const target = Math.round(tiles.length * randRange(rand, P.OBSTACLE_TARGET_MIN_SHARE, P.OBSTACLE_TARGET_MAX_SHARE));
    const cands = shuffleInPlace(rand, tiles.filter((t) => !roads.has(t.key) && t.dist >= MAP_GENERATION.CLEAR_CENTER_RADIUS));
    for (let spacing = P.OBSTACLE_SPACING; spacing >= P.OBSTACLE_SPACING_MIN; spacing--) {
        for (const t of cands) {
            if (obstacles.size >= target) break;
            let crowded = obstacles.has(t.key);
            for (const k of obstacles) if (HexUtils.dist(t, byKey.get(k)!) < spacing) crowded = true;
            if (crowded) continue;
            obstacles.add(t.key);
            if (!isAllConnected(tiles, tiers, roads, obstacles, neighbors)) obstacles.delete(t.key);
        }
    }

    // 硬條件：走得通、相鄰路格最多差一層（連通修補可能動到路旁的格，所以在最後查）
    if (!isAllConnected(tiles, tiers, roads, obstacles, neighbors)) return null;
    for (const rk of roads) if (clashes(rk)) return null;
    return { recipe: 'TERRACE', tiers, roads, anchors, obstacles };
}

export function planTerrace(input: MapPlanInput): MapPlan {
    const island = buildIsland(input);
    let spare: MapPlan | null = null;
    for (let attempt = 0; attempt < P.MAX_ATTEMPTS; attempt++) {
        // 每次重抽把亂數平移一個相位：亂數退化（測試會把亂數釘成常數）時，重抽也不會每次都一樣；第一次不平移
        const shift = attempt * P.ATTEMPT_PHASE;
        const plan = tryPlanTerrace(input, island, () => (input.rand() + shift) % 1);
        if (!plan) continue;
        if (validatePlan(plan, island, input.radius)) return plan;
        spare = plan;
    }
    // 長相類不變量是盡力而為：重抽完還是不合，回最後一張走得通的圖；連走得通的都沒有才丟錯
    if (spare) return spare;
    throw new Error(`planTerrace: 重抽超過 ${P.MAX_ATTEMPTS} 次`);
}
