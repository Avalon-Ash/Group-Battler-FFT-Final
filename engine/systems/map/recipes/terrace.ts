// ╔══════════════════════════════════════════════════════════╗
// ║  terrace — TERRACE（階地）地圖配方實作                    ║
// ║  職責：純函式；依破碎台地群→中間階與上下口→路網與坡道→    ║
// ║        連通修補→結構障礙物算出階地地圖的層數、路格、錨點  ║
// ║        與障礙物集合，不滿足不變量時於配方內重抽。         ║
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
    GAME_APP_PARAM,
    MAP_GENERATION,
    MAX_TERRAIN_TIER,
    TERRACE_RECIPE_PARAM as P,
} from '../../../../constants';

const CENTER: Hex = { q: 0, r: 0 };
const CENTER_KEY = HexUtils.key(CENTER);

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
    leftWingTotal: number;
    rightWingTotal: number;
}

function randRange(rand: RandomSource, min: number, max: number): number {
    return min + rand() * (max - min);
}

function randInt(rand: RandomSource, min: number, max: number): number {
    return min + Math.floor(rand() * (max - min + 1));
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
    const centerPos = HexUtils.toPx(CENTER.q, CENTER.r, mapConfig);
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
            raw.push({ key, q, r, dist: HexUtils.dist({ q, r }, CENTER), dx, dy });
        }
    }

    const tiles: TileInfo[] = [];
    const byKey = new Map<string, TileInfo>();
    const interior: TileInfo[] = [];
    const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;
    let leftWingTotal = 0;
    let rightWingTotal = 0;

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
        if (item.dist < radius) {
            interior.push(info);
            if (item.q < -gap) leftWingTotal++;
            else if (item.q > gap) rightWingTotal++;
        }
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

    return { tiles, byKey, neighbors, interior, leftWingTotal, rightWingTotal };
}

/** 在島上找一條起點到終點的低代價路徑（保證每步相鄰）。 */
function findPath(
    startKey: string,
    goalKey: string,
    neighbors: ReadonlyMap<string, string[]>,
    stepCost: (key: string) => number,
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
            const nd = bestD + stepCost(next);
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

/** 計算每格到路網的最短六角步數。 */
function computeRoadDistance(
    roads: ReadonlySet<string>,
    neighbors: ReadonlyMap<string, string[]>,
): Map<string, number> {
    const dist = new Map<string, number>();
    const queue: string[] = [];
    for (const key of roads) {
        dist.set(key, 0);
        queue.push(key);
    }
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const d = dist.get(cur)!;
        for (const next of neighbors.get(cur) ?? []) {
            if (dist.has(next)) continue;
            dist.set(next, d + 1);
            queue.push(next);
        }
    }
    return dist;
}

/** 將 block 周圍 gapDist - 1 步內的所有格標記為禁止長出新台地，確保塊間低地溝寬 ≥ gapDist - 1 格。 */
function markGapForbidden(
    block: readonly string[],
    neighbors: ReadonlyMap<string, string[]>,
    forbidden: Set<string>,
    gapDist: number,
): void {
    const dist = new Map<string, number>();
    const queue: string[] = [];
    for (const k of block) {
        dist.set(k, 0);
        forbidden.add(k);
        queue.push(k);
    }
    const maxSteps = gapDist - 1;
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const d = dist.get(cur)!;
        if (d >= maxSteps) continue;
        for (const nk of neighbors.get(cur) ?? []) {
            if (dist.has(nk)) continue;
            dist.set(nk, d + 1);
            forbidden.add(nk);
            queue.push(nk);
        }
    }
}

/** 找出所有高地格（層數 ≥ PLATEAU_BASE_TIER）的相連塊。 */
function findRaisedBlocks(
    tiles: readonly TileInfo[],
    tiers: ReadonlyMap<string, number>,
    neighbors: ReadonlyMap<string, string[]>,
): string[][] {
    const seen = new Set<string>();
    const blocks: string[][] = [];
    for (const t of tiles) {
        if ((tiers.get(t.key) ?? 0) < P.PLATEAU_BASE_TIER || seen.has(t.key)) continue;
        const block = [t.key];
        seen.add(t.key);
        for (let head = 0; head < block.length; head++) {
            for (const nk of neighbors.get(block[head]) ?? []) {
                if (seen.has(nk) || (tiers.get(nk) ?? 0) < P.PLATEAU_BASE_TIER) continue;
                seen.add(nk);
                block.push(nk);
            }
        }
        blocks.push(block);
    }
    return blocks;
}

/** 檢查某高地塊在給定障礙物下，是否仍有兩處相隔 ≥ DOOR_MIN_APART 的上下口。 */
function blockHasApartDoors(
    block: readonly string[],
    tiers: ReadonlyMap<string, number>,
    obstacles: ReadonlySet<string>,
    neighbors: ReadonlyMap<string, string[]>,
    byKey: ReadonlyMap<string, TileInfo>,
): boolean {
    const inBlock = new Set(block);
    const doors = new Set<string>();
    for (const key of block) {
        if (obstacles.has(key)) continue;
        const myTier = tiers.get(key)!;
        for (const nk of neighbors.get(key) ?? []) {
            if (inBlock.has(nk) || obstacles.has(nk)) continue;
            if (myTier - tiers.get(nk)! === 1) doors.add(nk);
        }
    }
    const list = [...doors];
    for (let i = 0; i < list.length; i++) {
        const a = byKey.get(list[i])!;
        for (let j = i + 1; j < list.length; j++) {
            const b = byKey.get(list[j])!;
            if (HexUtils.dist({ q: a.q, r: a.r }, { q: b.q, r: b.r }) >= P.DOOR_MIN_APART) {
                return true;
            }
        }
    }
    return false;
}

/** 檢查所有夠大的高地塊是否都保有兩處分開的上下口。 */
function allBigBlocksHaveApartDoors(
    blocks: readonly (readonly string[])[],
    tiers: ReadonlyMap<string, number>,
    obstacles: ReadonlySet<string>,
    neighbors: ReadonlyMap<string, string[]>,
    byKey: ReadonlyMap<string, TileInfo>,
): boolean {
    for (const block of blocks) {
        if (block.length < P.BIG_BLOCK_CELLS) continue;
        if (!blockHasApartDoors(block, tiers, obstacles, neighbors, byKey)) return false;
    }
    return true;
}

interface WingTracker {
    leftUsed: number;
    rightUsed: number;
    leftCap: number;
    rightCap: number;
}

/** 從種子格向外有機生長一塊不規則台地。 */
function growPlateau(
    seedKey: string,
    targetSize: number,
    sideMode: 'left' | 'right' | 'any',
    allowCenter: boolean,
    island: IslandData,
    radius: number,
    forbidden: ReadonlySet<string>,
    wing: WingTracker,
    rand: RandomSource,
): string[] {
    const { byKey, neighbors } = island;
    const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;
    const block: string[] = [seedKey];
    const inBlock = new Set<string>([seedKey]);

    const seedTile = byKey.get(seedKey)!;
    if (seedTile.dist < radius) {
        if (seedTile.q < -gap) wing.leftUsed++;
        else if (seedTile.q > gap) wing.rightUsed++;
    }

    const canAdd = (t: TileInfo): boolean => {
        if (inBlock.has(t.key) || forbidden.has(t.key)) return false;
        if (t.dist < radius * P.ARENA_RADIUS_SHARE || t.ny > P.PLATEAU_MAX_NY) return false;
        if (!allowCenter && Math.abs(t.q) <= gap) return false;
        if (sideMode === 'left' && t.q > gap) return false;
        if (sideMode === 'right' && t.q < -gap) return false;
        if (t.dist < radius) {
            if (t.q < -gap && wing.leftUsed >= wing.leftCap) return false;
            if (t.q > gap && wing.rightUsed >= wing.rightCap) return false;
        }
        return true;
    };

    while (block.length < targetSize) {
        const frontier = new Map<string, number>();
        for (const k of block) {
            for (const nk of neighbors.get(k) ?? []) {
                const nt = byKey.get(nk)!;
                if (!canAdd(nt)) continue;
                frontier.set(nk, (frontier.get(nk) ?? 0) + 1);
            }
        }
        if (frontier.size === 0) break;

        let bestKey = '';
        let bestScore = -Infinity;
        for (const [fk, adjCount] of frontier) {
            const t = byKey.get(fk)!;
            const frontPenalty = t.ny >= 0 ? P.GROW_FRONT_PENALTY : 0;
            const score =
                adjCount * P.GROW_ADJ_BONUS
                + (t.dist / radius) * P.GROW_RIM_BIAS
                - frontPenalty
                + rand() * P.GROW_NOISE;
            if (score > bestScore) {
                bestScore = score;
                bestKey = fk;
            }
        }
        if (!bestKey) break;

        block.push(bestKey);
        inBlock.add(bestKey);
        const picked = byKey.get(bestKey)!;
        if (picked.dist < radius) {
            if (picked.q < -gap) wing.leftUsed++;
            else if (picked.q > gap) wing.rightUsed++;
        }
    }

    return block;
}

/** 驗證最終產出的 MapPlan 是否滿足全部硬不變量。 */
function validatePlan(
    plan: MapPlan,
    island: IslandData,
    radius: number,
): boolean {
    const { tiles, byKey, neighbors } = island;
    const { tiers, roads, anchors, obstacles } = plan;
    const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;

    // 1. 高地塊數、總占比、最大塊占比
    const blocks = findRaisedBlocks(tiles, tiers, neighbors);
    if (blocks.length < P.MIN_PLATEAU_COUNT) return false;
    let totalRaised = 0;
    let maxBlockLen = 0;
    for (const b of blocks) {
        totalRaised += b.length;
        if (b.length > maxBlockLen) maxBlockLen = b.length;
    }
    const raisedShare = totalRaised / tiles.length;
    if (raisedShare < P.RAISED_HARD_MIN_SHARE || raisedShare > P.RAISED_HARD_MAX_SHARE) return false;
    if (maxBlockLen / tiles.length > P.BLOCK_HARD_MAX_SHARE) return false;

    // 2. 夠大高地塊的雙上下口
    if (!allBigBlocksHaveApartDoors(blocks, tiers, obstacles, neighbors, byKey)) return false;

    // 3. 兩翼對等（可出生格高地占比差 ≤ 0.15、單翼 ≤ 0.40、平均層數差 ≤ 1）
    let leftSpawn = 0;
    let leftRaised = 0;
    let leftTierSum = 0;
    let rightSpawn = 0;
    let rightRaised = 0;
    let rightTierSum = 0;
    for (const t of island.interior) {
        if (obstacles.has(t.key)) continue;
        const tier = tiers.get(t.key)!;
        if (t.q < -gap) {
            leftSpawn++;
            leftTierSum += tier;
            if (tier >= P.PLATEAU_BASE_TIER) leftRaised++;
        } else if (t.q > gap) {
            rightSpawn++;
            rightTierSum += tier;
            if (tier >= P.PLATEAU_BASE_TIER) rightRaised++;
        }
    }
    if (leftSpawn === 0 || rightSpawn === 0) return false;
    const leftShare = leftRaised / leftSpawn;
    const rightShare = rightRaised / rightSpawn;
    if (Math.abs(leftShare - rightShare) > P.WING_RAISED_DIFF_MAX) return false;
    if (Math.max(leftShare, rightShare) > P.WING_RAISED_SHARE_MAX) return false;
    if (Math.abs(leftTierSum / leftSpawn - rightTierSum / rightSpawn) > 1) return false;

    // 4. 前景不擋戰場＋後方比前方高＋直崖邊數＋像碗（外環高於內環、兩翼高地格數相當）
    let backSum = 0;
    let backCount = 0;
    let frontSum = 0;
    let frontCount = 0;
    let cliffEdges = 0;
    let outerSum = 0;
    let outerCount = 0;
    let innerSum = 0;
    const wingRaised = [0, 0];
    for (const t of tiles) {
        const tier = tiers.get(t.key)!;
        if (t.ny > P.FRONT_ZONE_FROM && tier >= P.PLATEAU_BASE_TIER) return false;
        if (t.dist >= radius * P.RING_SPLIT_SHARE) {
            outerSum += tier;
            outerCount++;
        } else innerSum += tier;
        if (tier >= P.PLATEAU_BASE_TIER && Math.abs(t.q) > gap) wingRaised[t.q < 0 ? 0 : 1]++;
        if (t.ny < 0) {
            backSum += tier;
            backCount++;
        } else {
            frontSum += tier;
            frontCount++;
        }
        for (const nk of neighbors.get(t.key) ?? []) {
            if (tiers.get(nk)! - tier >= P.CLIFF_EDGE_MIN_DROP) cliffEdges++;
        }
    }
    if (cliffEdges < radius) return false;
    if (outerSum / outerCount - innerSum / (tiles.length - outerCount) < P.OUTER_OVER_INNER_MIN) return false;
    if (Math.min(...wingRaised) < Math.max(...wingRaised) * P.WING_RAISED_BALANCE_MIN) return false;
    if (backCount === 0 || frontCount === 0) return false;
    if (backSum / backCount <= frontSum / frontCount + P.BACK_OVER_FRONT_MIN) return false;

    // 5. 路網連通、相鄰落差 ≤ 1、橫貫兩翼並爬升高地
    if (anchors.length < 3 || !roads.has(CENTER_KEY)) return false;
    for (const a of anchors) {
        const ak = HexUtils.key(a);
        if (!roads.has(ak) || byKey.get(ak)!.dist >= radius) return false;
    }
    const firstRoad = [...roads][0];
    const roadSeen = new Set<string>([firstRoad]);
    const roadQueue = [firstRoad];
    let minRoadQ = Infinity;
    let maxRoadQ = -Infinity;
    let minRoadTier = Infinity;
    let maxRoadTier = -Infinity;
    for (let head = 0; head < roadQueue.length; head++) {
        const cur = roadQueue[head];
        const ct = byKey.get(cur)!;
        const cTier = tiers.get(cur)!;
        if (ct.q < minRoadQ) minRoadQ = ct.q;
        if (ct.q > maxRoadQ) maxRoadQ = ct.q;
        if (cTier < minRoadTier) minRoadTier = cTier;
        if (cTier > maxRoadTier) maxRoadTier = cTier;
        for (const nk of neighbors.get(cur) ?? []) {
            if (!roads.has(nk)) continue;
            if (Math.abs(tiers.get(nk)! - cTier) > 1) return false;
            if (roadSeen.has(nk)) continue;
            roadSeen.add(nk);
            roadQueue.push(nk);
        }
    }
    if (roadSeen.size !== roads.size) return false;
    const reachQ = Math.floor(radius / 2);
    if (minRoadQ > -reachQ || maxRoadQ < reachQ) return false;
    if (maxRoadTier - minRoadTier < P.CLIFF_EDGE_MIN_DROP) return false;

    // 6. 中心平坦、全圖連通、障礙物占比與成組比例
    const centerTier = tiers.get(CENTER_KEY)!;
    for (const t of tiles) {
        if (t.dist < MAP_GENERATION.FLAT_CENTER_RADIUS && tiers.get(t.key)! !== centerTier) return false;
    }
    if (!isAllConnected(tiles, tiers, roads, obstacles, neighbors)) return false;

    const obsShare = obstacles.size / tiles.length;
    if (obsShare < P.OBSTACLE_HARD_MIN_SHARE || obsShare > P.OBSTACLE_HARD_MAX_SHARE || obstacles.size === 0) return false;
    let groupedObs = 0;
    for (const ok of obstacles) {
        if ((neighbors.get(ok) ?? []).some((nk) => obstacles.has(nk))) groupedObs++;
    }
    if (groupedObs / obstacles.size < 0.5) return false;

    return true;
}

/** 單次嘗試生成破碎階地；若任一構造或驗證條件未滿足則回傳 null 供上層重抽。 */
function tryPlanTerrace(input: MapPlanInput, island: IslandData): MapPlan | null {
    const { radius, rand } = input;
    const { tiles, byKey, neighbors, interior } = island;
    const gap = GAME_APP_PARAM.TEAMS_SPLIT_GAP_Q;

    // 1. 規劃 2～4 塊大小有主從的台地群（塊間留 ≥ 2 格低地溝）
    const totalTarget = Math.round(tiles.length * randRange(rand, P.RAISED_TARGET_MIN_SHARE, P.RAISED_TARGET_MAX_SHARE));
    const maxBlockTiles = Math.floor(tiles.length * P.BLOCK_MAX_SHARE);
    const wingTargetShare = randRange(rand, P.WING_TARGET_MIN_SHARE, P.WING_TARGET_MAX_SHARE);
    const wingCap = Math.max(3, Math.round(Math.min(island.leftWingTotal, island.rightWingTotal) * wingTargetShare));
    const wing: WingTracker = {
        leftUsed: 0,
        rightUsed: 0,
        leftCap: wingCap,
        rightCap: wingCap,
    };

    const mainSide: 'left' | 'right' = rand() < 0.5 ? 'left' : 'right';
    const secSide: 'left' | 'right' = mainSide === 'left' ? 'right' : 'left';
    const mainTarget = Math.min(
        maxBlockTiles,
        Math.max(P.BIG_BLOCK_CELLS, Math.round(totalTarget * randRange(rand, P.MAIN_PLATEAU_SHARE_MIN, P.MAIN_PLATEAU_SHARE_MAX))),
    );
    const remaining = Math.max(P.SECONDARY_PLATEAU_MIN_TILES, totalTarget - mainTarget);
    const wantExtra = rand() < P.EXTRA_PLATEAU_CHANCE && remaining >= P.SECONDARY_PLATEAU_MIN_TILES + P.EXTRA_PLATEAU_MIN_TILES;
    const extraTarget = wantExtra
        ? Math.min(P.EXTRA_PLATEAU_MAX_TILES, Math.max(P.EXTRA_PLATEAU_MIN_TILES, Math.round(remaining * P.EXTRA_PLATEAU_REMAINING_SHARE)))
        : 0;
    const secTarget = Math.min(maxBlockTiles, Math.max(P.SECONDARY_PLATEAU_MIN_TILES, remaining - extraTarget));

    const forbidden = new Set<string>();
    const blocks: string[][] = [];

    const pickSeed = (side: 'left' | 'right' | 'any'): TileInfo | null => {
        const eligible = tiles.filter((t) => {
            if (forbidden.has(t.key)) return false;
            if (t.dist < radius * P.ARENA_RADIUS_SHARE || t.ny > P.PLATEAU_MAX_NY) return false;
            if (side === 'left' && t.q >= -gap) return false;
            if (side === 'right' && t.q <= gap) return false;
            if (t.dist < radius) {
                if (t.q < -gap && wing.leftUsed >= wing.leftCap) return false;
                if (t.q > gap && wing.rightUsed >= wing.rightCap) return false;
            }
            return true;
        });
        if (eligible.length === 0) return null;
        const backInterior = eligible.filter((t) => t.ny < 0 && t.dist < radius);
        return pickRandom(rand, backInterior.length > 0 ? backInterior : eligible);
    };

    // 主台地（允許往後中區延伸，拉開主從大小同時維持兩翼對等）
    const mainSeed = pickSeed(mainSide);
    if (!mainSeed) return null;
    const mainBlock = growPlateau(mainSeed.key, mainTarget, mainSide, true, island, radius, forbidden, wing, rand);
    if (mainBlock.length < P.BIG_BLOCK_CELLS) return null;
    blocks.push(mainBlock);
    markGapForbidden(mainBlock, neighbors, forbidden, P.PLATEAU_MIN_GAP_DIST);

    // 次台地（在對側翼）
    const secSeed = pickSeed(secSide);
    if (!secSeed) return null;
    const secBlock = growPlateau(secSeed.key, secTarget, secSide, false, island, radius, forbidden, wing, rand);
    if (secBlock.length < P.EXTRA_PLATEAU_MIN_TILES) return null;
    blocks.push(secBlock);
    markGapForbidden(secBlock, neighbors, forbidden, P.PLATEAU_MIN_GAP_DIST);

    // 額外第 3（與大島第 4）塊小台地
    const extraSlots = radius >= P.FOURTH_PLATEAU_MIN_RADIUS ? 2 : 1;
    for (let slot = 0; slot < extraSlots; slot++) {
        const curRaised = blocks.reduce((sum, b) => sum + b.length, 0);
        const deficit = totalTarget - curRaised;
        if (slot === 0 && extraTarget === 0 && deficit < P.EXTRA_PLATEAU_MIN_TILES) break;
        if (slot > 0 && (deficit < P.EXTRA_PLATEAU_MIN_TILES || rand() >= P.EXTRA_PLATEAU_CHANCE)) break;
        const desired = Math.min(
            P.EXTRA_PLATEAU_MAX_TILES,
            Math.max(P.EXTRA_PLATEAU_MIN_TILES, slot === 0 && extraTarget > 0 ? extraTarget : deficit),
        );
        // 補在高地格數較少的那一翼（含最外圈），兩翼才相當
        let lean = 0;
        for (const b of blocks) for (const k of b) lean += Math.sign(byKey.get(k)!.q);
        const preferSide: 'left' | 'right' | 'any' = Math.abs(lean) < 2 ? 'any' : lean > 0 ? 'left' : 'right';
        const extraSeed = pickSeed(preferSide) ?? pickSeed('any');
        if (!extraSeed) break;
        const extraBlock = growPlateau(extraSeed.key, desired, preferSide, true, island, radius, forbidden, wing, rand);
        if (extraBlock.length >= P.EXTRA_PLATEAU_MIN_TILES) {
            blocks.push(extraBlock);
            markGapForbidden(extraBlock, neighbors, forbidden, P.PLATEAU_MIN_GAP_DIST);
        }
    }

    // 2. 指定台地層數（基礎層 2，後緣內核局部抬升為第二階 3，確保內部可爬升）
    const tiers = new Map<string, number>();
    for (const t of tiles) tiers.set(t.key, P.LOWLAND_BASE_TIER);
    const upperTier = Math.min(MAX_TERRAIN_TIER, P.PLATEAU_BASE_TIER + P.PLATEAU_UPPER_STEP);
    for (const block of blocks) {
        const inBlock = new Set(block);
        for (const k of block) tiers.set(k, P.PLATEAU_BASE_TIER);

        const maxUpper = Math.floor(block.length * P.PLATEAU_UPPER_MAX_SHARE);
        if (maxUpper <= 0) continue;
        const upperCands = block
            .map((k) => byKey.get(k)!)
            .filter((t) => t.ny <= P.PLATEAU_UPPER_MAX_NY)
            .sort((a, b) => a.ny - b.ny + (rand() - 0.5) * P.PLATEAU_UPPER_SORT_JITTER);

        let promoted = 0;
        for (const t of upperCands) {
            if (promoted >= maxUpper) break;
            // 確保抬升後本身仍有至少一格同塊的基礎層鄰格，且周圍已抬升格也不會失去基礎層鄰格
            tiers.set(t.key, upperTier);
            let ok = (neighbors.get(t.key) ?? []).some((nk) => inBlock.has(nk) && tiers.get(nk) === P.PLATEAU_BASE_TIER);
            if (ok) {
                for (const nk of neighbors.get(t.key) ?? []) {
                    if (inBlock.has(nk) && tiers.get(nk) === upperTier) {
                        const hasBase = (neighbors.get(nk) ?? []).some(
                            (nn) => inBlock.has(nn) && tiers.get(nn) === P.PLATEAU_BASE_TIER,
                        );
                        if (!hasBase) {
                            ok = false;
                            break;
                        }
                    }
                }
            }
            if (ok) {
                promoted++;
            } else {
                tiers.set(t.key, P.PLATEAU_BASE_TIER);
            }
        }
    }

    // 3. 中間階（層數 1）與上下口：每塊 ≥ BIG_BLOCK_CELLS 格至少兩處相隔 ≥ DOOR_MIN_APART 的上下口
    const blockDoors = new Map<string[], string[]>();
    for (const block of blocks) {
        const inBlock = new Set(block);
        const candSet = new Set<string>();
        for (const k of block) {
            if (tiers.get(k) !== P.PLATEAU_BASE_TIER) continue;
            for (const nk of neighbors.get(k) ?? []) {
                if (inBlock.has(nk)) continue;
                const nt = byKey.get(nk)!;
                if (nt.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) continue;
                if (tiers.get(nk)! >= P.PLATEAU_BASE_TIER) continue;
                candSet.add(nk);
            }
        }
        const cands = [...candSet];
        if (cands.length === 0) return null;

        if (block.length >= P.BIG_BLOCK_CELLS) {
            const pairs: [string, string, number][] = [];
            for (let i = 0; i < cands.length; i++) {
                const a = byKey.get(cands[i])!;
                for (let j = i + 1; j < cands.length; j++) {
                    const b = byKey.get(cands[j])!;
                    const d = HexUtils.dist({ q: a.q, r: a.r }, { q: b.q, r: b.r });
                    if (d < P.DOOR_MIN_APART) continue;
                    const interiorBonus = (a.dist < radius ? 1 : 0) + (b.dist < radius ? 1 : 0);
                    const score = interiorBonus * 2 + Math.min(d, P.DOOR_SCORE_MAX_DIST) * P.DOOR_SCORE_DIST_WEIGHT + rand() * P.DOOR_SCORE_JITTER;
                    pairs.push([cands[i], cands[j], score]);
                }
            }
            if (pairs.length === 0) return null;
            pairs.sort((x, y) => y[2] - x[2]);
            const [d1, d2] = pairs[0];
            tiers.set(d1, 1);
            tiers.set(d2, 1);
            const chosen = [d1, d2];

            // 局部補一格矮階，讓邊緣更有侵蝕階梯感，同時保留足夠直崖邊
            if (rand() < P.EXTRA_STEP_CHANCE) {
                const extras = cands.filter((k) => k !== d1 && k !== d2 && tiers.get(k) === P.LOWLAND_BASE_TIER);
                if (extras.length > 0) {
                    const d3 = pickRandom(rand, extras);
                    tiers.set(d3, 1);
                    chosen.push(d3);
                }
            }
            blockDoors.set(block, chosen);
        } else {
            const interiorCands = cands.filter((k) => byKey.get(k)!.dist < radius);
            const d1 = pickRandom(rand, interiorCands.length > 0 ? interiorCands : cands);
            tiers.set(d1, 1);
            blockDoors.set(block, [d1]);
        }
    }

    // 4. 幾何錨點（中心、左翼低地、右翼低地、後方台地；全在內圈）
    const reachQ = Math.floor(radius / 2);
    const pickAnchor = (
        primary: TileInfo[],
        fallbackFilter: (t: TileInfo) => boolean,
        fallbackScore: (t: TileInfo) => number,
    ): TileInfo | null => {
        if (primary.length > 0) return pickRandom(rand, primary);
        const fb = interior.filter(fallbackFilter).sort((a, b) => fallbackScore(a) - fallbackScore(b));
        return fb[0] ?? null;
    };

    const leftAnchor = pickAnchor(
        interior.filter((t) => t.q <= -reachQ && tiers.get(t.key) === P.LOWLAND_BASE_TIER && t.ny <= P.WING_MAX_NY),
        (t) => t.q <= -reachQ,
        (t) => tiers.get(t.key)! * 10 + Math.abs(t.ny),
    );
    const rightAnchor = pickAnchor(
        interior.filter((t) => t.q >= reachQ && tiers.get(t.key) === P.LOWLAND_BASE_TIER && t.ny <= P.WING_MAX_NY),
        (t) => t.q >= reachQ,
        (t) => tiers.get(t.key)! * 10 + Math.abs(t.ny),
    );
    if (!leftAnchor || !rightAnchor) return null;

    // 挑一塊有內圈格的後方台地放置 backAnchor（優先主台地）
    let backBlock: string[] | null = null;
    let backAnchor: TileInfo | null = null;
    for (const block of blocks) {
        const innerTiles = block.map((k) => byKey.get(k)!).filter((t) => t.dist < radius);
        if (innerTiles.length === 0) continue;
        const rearTiles = innerTiles.filter((t) => t.ny < 0);
        backBlock = block;
        backAnchor = pickRandom(rand, rearTiles.length > 0 ? rearTiles : innerTiles);
        break;
    }
    if (!backBlock || !backAnchor) return null;

    const anchors: { q: number; r: number }[] = [
        { q: CENTER.q, r: CENTER.r },
        { q: leftAnchor.q, r: leftAnchor.r },
        { q: rightAnchor.q, r: rightAnchor.r },
        { q: backAnchor.q, r: backAnchor.r },
    ];

    // 5. 路網：低地橫路（左翼—中心—右翼）＋經由台地上下口爬升至 backAnchor
    const tileJitter = new Map<string, number>();
    for (const t of tiles) tileJitter.set(t.key, rand() * P.ROAD_JITTER_COST);

    const isAdjacentToRaised = (key: string): boolean =>
        (neighbors.get(key) ?? []).some((nk) => tiers.get(nk)! >= P.PLATEAU_BASE_TIER);

    const lowlandCost = (key: string): number => {
        const t = byKey.get(key)!;
        const tier = tiers.get(key)!;
        return (
            1
            + tileJitter.get(key)!
            + (tier >= P.PLATEAU_BASE_TIER ? P.ROAD_OFF_ZONE_COST * 4 : 0)
            + (tier === P.LOWLAND_BASE_TIER && isAdjacentToRaised(key) ? P.ROAD_CLIFF_ADJ_COST : 0)
            + (t.dist >= radius ? P.ROAD_OUTER_RING_COST : 0)
        );
    };

    const roads = new Set<string>();
    const addPath = (path: readonly string[]) => {
        for (const k of path) roads.add(k);
    };

    const leftCross = findPath(leftAnchor.key, CENTER_KEY, neighbors, lowlandCost);
    const rightCross = findPath(CENTER_KEY, rightAnchor.key, neighbors, lowlandCost);
    addPath(leftCross);
    addPath(rightCross);

    const nearestOn = (candidates: readonly string[], target: TileInfo): string => {
        let best = candidates[0];
        let bestDist = Infinity;
        for (const k of candidates) {
            const t = byKey.get(k)!;
            const d = HexUtils.dist({ q: t.q, r: t.r }, { q: target.q, r: target.r });
            if (d < bestDist) {
                bestDist = d;
                best = k;
            }
        }
        return best;
    };

    const crossList = [...roads];
    const backDoors = blockDoors.get(backBlock) ?? [];
    if (backDoors.length === 0) return null;
    // 挑一個離橫路最近的上下口作為主坡道
    let rampDoor = backDoors[0];
    let bestDoorDist = Infinity;
    for (const dk of backDoors) {
        const dt = byKey.get(dk)!;
        const baseKey = nearestOn(crossList, dt);
        const bt = byKey.get(baseKey)!;
        const d = HexUtils.dist({ q: bt.q, r: bt.r }, { q: dt.q, r: dt.r });
        if (d < bestDoorDist) {
            bestDoorDist = d;
            rampDoor = dk;
        }
    }

    const backBlockSet = new Set(backBlock);
    const entryCands = (neighbors.get(rampDoor) ?? []).filter(
        (nk) => backBlockSet.has(nk) && tiers.get(nk) === P.PLATEAU_BASE_TIER,
    );
    if (entryCands.length === 0) return null;
    const rampEntry = pickRandom(rand, entryCands);

    const rampBase = nearestOn(crossList, byKey.get(rampDoor)!);
    const rampApproach = findPath(rampBase, rampDoor, neighbors, (key) => {
        if (key === rampDoor) return 1;
        return lowlandCost(key);
    });
    addPath(rampApproach);

    const lowlandRoads = new Set(roads);
    const plateauPath = findPath(rampEntry, backAnchor.key, neighbors, (key) => {
        const t = byKey.get(key)!;
        const nearLowRoad = (neighbors.get(key) ?? []).some(
            (nk) => nk !== rampDoor && lowlandRoads.has(nk) && tiers.get(nk)! === P.LOWLAND_BASE_TIER,
        );
        return (
            1
            + tileJitter.get(key)!
            + (!backBlockSet.has(key) ? P.ROAD_OFF_ZONE_COST * 4 : 0)
            + (nearLowRoad ? P.ROAD_OFF_ZONE_COST * 2 : 0)
            + (t.dist >= radius ? P.ROAD_OUTER_RING_COST : 0)
        );
    });
    addPath([rampDoor, rampEntry]);
    addPath(plateauPath);

    // 低地橫路局部拓寬（不貼高地，不吃直崖）
    const crossRoadKeys = [...new Set([...leftCross, ...rightCross])];
    shuffleInPlace(rand, crossRoadKeys);
    let widened = 0;
    for (const rk of crossRoadKeys) {
        if (widened >= P.ROAD_WIDEN_MAX_TILES) break;
        if (rand() >= P.ROAD_WIDEN_CHANCE) continue;
        const cand = (neighbors.get(rk) ?? []).filter((nk) => {
            if (roads.has(nk)) return false;
            const nt = byKey.get(nk)!;
            if (nt.dist >= radius || tiers.get(nk)! !== P.LOWLAND_BASE_TIER) return false;
            return !isAdjacentToRaised(nk);
        });
        if (cand.length > 0) {
            roads.add(pickRandom(rand, cand));
            widened++;
        }
    }

    // 路格鄰接落差修補：若出現 0↔2 鄰接路格，將低地那格抬成 1（不動台地、不動中心平坦區）
    let roadFixed = true;
    for (let iter = 0; iter < roads.size && roadFixed; iter++) {
        roadFixed = false;
        for (const rk of roads) {
            const rTier = tiers.get(rk)!;
            if (rTier !== P.LOWLAND_BASE_TIER) continue;
            if (byKey.get(rk)!.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) continue;
            const hasHighRoadNeighbor = (neighbors.get(rk) ?? []).some(
                (nk) => roads.has(nk) && tiers.get(nk)! - rTier > 1,
            );
            if (hasHighRoadNeighbor) {
                tiers.set(rk, 1);
                roadFixed = true;
            }
        }
    }

    // 6. 全圖連通修補（只補孤立格，不做全圖平滑）
    const emptyObstacles = new Set<string>();
    const maxJump = jumpLayers(WEAKEST_GROUND);
    for (let iter = 0; iter < tiles.length; iter++) {
        const out = reachFrom(roads, tiers, emptyObstacles, neighbors, true);
        const back = reachFrom(roads, tiers, emptyObstacles, neighbors, false);
        let repaired = false;

        for (const t of tiles) {
            if (roads.has(t.key) || t.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) continue;
            if (!out.has(t.key)) {
                let bestNeighborTier = -1;
                for (const nk of neighbors.get(t.key) ?? []) {
                    if (out.has(nk)) {
                        const nt = tiers.get(nk)!;
                        if (nt > bestNeighborTier) bestNeighborTier = nt;
                    }
                }
                if (bestNeighborTier >= 0) {
                    tiers.set(t.key, Math.min(MAX_TERRAIN_TIER, bestNeighborTier + maxJump));
                    repaired = true;
                    break;
                }
            }
            if (!back.has(t.key)) {
                let bestNeighborTier = MAX_TERRAIN_TIER + 1;
                for (const nk of neighbors.get(t.key) ?? []) {
                    if (back.has(nk)) {
                        const nt = tiers.get(nk)!;
                        if (nt < bestNeighborTier) bestNeighborTier = nt;
                    }
                }
                if (bestNeighborTier <= MAX_TERRAIN_TIER) {
                    tiers.set(t.key, Math.max(0, bestNeighborTier - maxJump));
                    repaired = true;
                    break;
                }
            }
        }
        if (!repaired) break;
    }

    // 重新彙整高地塊，供障礙物階段保護各塊的雙上下口
    const finalBlocks = findRaisedBlocks(tiles, tiers, neighbors);
    if (!allBigBlocksHaveApartDoors(finalBlocks, tiers, emptyObstacles, neighbors, byKey)) {
        return null;
    }

    // 7. 依結構擺放障礙物（每放一組驗連通與雙上下口）
    const obstacles = new Set<string>();
    const roadDist = computeRoadDistance(roads, neighbors);
    const targetObstacles = Math.round(tiles.length * randRange(rand, P.OBSTACLE_TARGET_MIN_SHARE, P.OBSTACLE_TARGET_MAX_SHARE));
    const minObstacles = Math.ceil(tiles.length * P.OBSTACLE_HARD_MIN_SHARE);
    const maxObstacles = Math.floor(tiles.length * P.OBSTACLE_HARD_MAX_SHARE);

    const canPlaceTile = (key: string): boolean => {
        if (roads.has(key) || obstacles.has(key)) return false;
        const t = byKey.get(key);
        if (!t || t.dist < MAP_GENERATION.CLEAR_CENTER_RADIUS) return false;
        return true;
    };

    const groupedShareIfAdded = (group: readonly string[]): number => {
        const total = obstacles.size + group.length;
        if (total === 0) return 1;
        const combined = new Set(obstacles);
        for (const k of group) combined.add(k);
        let grouped = 0;
        for (const k of combined) {
            if ((neighbors.get(k) ?? []).some((n) => combined.has(n))) grouped++;
        }
        return grouped / total;
    };

    const tryPlaceGroup = (group: readonly string[], requireGroupedShare = false): boolean => {
        if (group.length === 0) return false;
        if (obstacles.size + group.length > maxObstacles) return false;
        for (const k of group) {
            if (!canPlaceTile(k)) return false;
        }
        if (requireGroupedShare && groupedShareIfAdded(group) < P.MIN_GROUPED_SHARE_FOR_SINGLES) {
            return false;
        }
        for (const k of group) obstacles.add(k);
        if (
            !isAllConnected(tiles, tiers, roads, obstacles, neighbors)
            || !allBigBlocksHaveApartDoors(finalBlocks, tiers, obstacles, neighbors, byKey)
        ) {
            for (const k of group) obstacles.delete(k);
            return false;
        }
        return true;
    };

    // 7a. 各台地崖頂線段（2～4 格）
    const cliffTopTiles = tiles.filter((t) => {
        if (!canPlaceTile(t.key)) return false;
        const myTier = tiers.get(t.key)!;
        return (neighbors.get(t.key) ?? []).some((nk) => myTier - tiers.get(nk)! >= P.CLIFF_EDGE_MIN_DROP);
    });
    const cliffTopSet = new Set(cliffTopTiles.map((t) => t.key));
    const cliffStarts = shuffleInPlace(rand, cliffTopTiles.map((t) => t.key));
    let cliffSegmentsPlaced = 0;
    for (const start of cliffStarts) {
        if (cliffSegmentsPlaced >= P.CLIFF_SEGMENT_COUNT_MAX || obstacles.size >= targetObstacles) break;
        if (!canPlaceTile(start)) continue;
        const desiredLen = randInt(rand, P.CLIFF_SEGMENT_LEN_MIN, P.CLIFF_SEGMENT_LEN_MAX);
        const chain: string[] = [start];
        const used = new Set<string>([start]);
        while (chain.length < desiredLen) {
            const tail = chain[chain.length - 1];
            const nexts = (neighbors.get(tail) ?? []).filter(
                (nk) => cliffTopSet.has(nk) && !used.has(nk) && canPlaceTile(nk),
            );
            if (nexts.length === 0) break;
            const pick = pickRandom(rand, nexts);
            chain.push(pick);
            used.add(pick);
        }
        if (chain.length >= P.CLIFF_SEGMENT_LEN_MIN && tryPlaceGroup(chain)) {
            cliffSegmentsPlaced++;
        }
    }

    // 7b. 離路 ≥ 2 格的角落團（3～5 格）
    const cornerCandidates = shuffleInPlace(
        rand,
        tiles
            .filter((t) => canPlaceTile(t.key) && (roadDist.get(t.key) ?? 0) >= P.CORNER_CLUSTER_ROAD_MIN_DIST)
            .map((t) => t.key),
    );
    let clustersPlaced = 0;
    for (const seedKey of cornerCandidates) {
        if (clustersPlaced >= P.CORNER_CLUSTER_COUNT_MAX || obstacles.size >= targetObstacles) break;
        if (!canPlaceTile(seedKey)) continue;
        const desiredSize = randInt(rand, P.CORNER_CLUSTER_SIZE_MIN, P.CORNER_CLUSTER_SIZE_MAX);
        const cluster: string[] = [seedKey];
        const used = new Set<string>([seedKey]);
        while (cluster.length < desiredSize) {
            const frontier: string[] = [];
            for (const ck of cluster) {
                for (const nk of neighbors.get(ck) ?? []) {
                    if (
                        !used.has(nk)
                        && canPlaceTile(nk)
                        && (roadDist.get(nk) ?? 0) >= P.CORNER_CLUSTER_ROAD_MIN_DIST
                    ) {
                        frontier.push(nk);
                    }
                }
            }
            if (frontier.length === 0) break;
            const pick = pickRandom(rand, frontier);
            cluster.push(pick);
            used.add(pick);
        }
        if (cluster.length >= P.CORNER_CLUSTER_SIZE_MIN && tryPlaceGroup(cluster)) {
            clustersPlaced++;
        }
    }

    // 7c. 坡道口路兩側成對門柱
    const rampRoadKeys = shuffleInPlace(
        rand,
        [...roads].filter((rk) => {
            const rt = tiers.get(rk)!;
            return rt > P.LOWLAND_BASE_TIER && rt < P.PLATEAU_BASE_TIER;
        }),
    );
    let gatePairsPlaced = 0;
    for (const rk of rampRoadKeys) {
        if (gatePairsPlaced >= P.RAMP_GATEPOST_PAIRS_MAX || obstacles.size + 2 > targetObstacles) break;
        const sideCands = (neighbors.get(rk) ?? []).filter((nk) => canPlaceTile(nk));
        if (sideCands.length < 2) continue;
        let pair: [string, string] | null = null;
        for (let i = 0; i < sideCands.length && !pair; i++) {
            for (let j = i + 1; j < sideCands.length; j++) {
                const a = sideCands[i];
                const b = sideCands[j];
                if (!(neighbors.get(a) ?? []).includes(b)) {
                    pair = [a, b];
                    break;
                }
            }
        }
        if (pair && tryPlaceGroup(pair, true)) {
            gatePairsPlaced++;
        }
    }

    // 7d. 少量孤立障礙物
    const singleCandidates = shuffleInPlace(
        rand,
        tiles
            .filter(
                (t) =>
                    canPlaceTile(t.key)
                    && !(neighbors.get(t.key) ?? []).some((nk) => obstacles.has(nk)),
            )
            .map((t) => t.key),
    );
    let singlesPlaced = 0;
    for (const sk of singleCandidates) {
        if (singlesPlaced >= P.ISOLATED_OBSTACLE_MAX || obstacles.size >= targetObstacles) break;
        if (tryPlaceGroup([sk], true)) {
            singlesPlaced++;
        }
    }

    // 7e. 若總數不足硬下限，從既有障礙物旁擴張或補 2 格小組
    if (obstacles.size < minObstacles) {
        const adjacentGrow = shuffleInPlace(
            rand,
            tiles
                .filter(
                    (t) =>
                        canPlaceTile(t.key)
                        && (neighbors.get(t.key) ?? []).some((nk) => obstacles.has(nk)),
                )
                .map((t) => t.key),
        );
        for (const k of adjacentGrow) {
            if (obstacles.size >= minObstacles) break;
            tryPlaceGroup([k]);
        }
    }
    if (obstacles.size < minObstacles) {
        const pairSeeds = shuffleInPlace(
            rand,
            tiles.filter((t) => canPlaceTile(t.key)).map((t) => t.key),
        );
        for (const a of pairSeeds) {
            if (obstacles.size >= minObstacles) break;
            if (!canPlaceTile(a)) continue;
            const b = (neighbors.get(a) ?? []).find((nk) => canPlaceTile(nk));
            if (b) tryPlaceGroup([a, b]);
        }
    }

    const plan: MapPlan = {
        recipe: 'TERRACE',
        tiers,
        roads,
        anchors,
        obstacles,
    };

    return validatePlan(plan, island, radius) ? plan : null;
}

export function planTerrace(input: MapPlanInput): MapPlan {
    const island = buildIsland(input);
    for (let attempt = 0; attempt < P.MAX_ATTEMPTS; attempt++) {
        const plan = tryPlanTerrace(input, island);
        if (plan) return plan;
    }
    throw new Error(`planTerrace: 重抽超過 ${P.MAX_ATTEMPTS} 次`);
}
