// ╔══════════════════════════════════════════════════════════╗
// ║  terrace — TERRACE（階地）地圖配方實作                    ║
// ║  職責：純函式；依錨點→崖線→路網與坡道→連通修補→結構障礙物 ║
// ║        算出階地地圖的層數、路格、錨點與障礙物集合。       ║
// ║  上游：engine/systems/map/recipes/planMap.ts              ║
// ║  [ARCH] 亂數只取 input.rand；連通判定共用 ClimbRule 與    ║
// ║         UNIT_DB（不寫死 jump）。                          ║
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
    MAP_GENERATION,
    MAX_TERRAIN_TIER,
    TERRACE_RECIPE_PARAM as P,
} from '../../../../constants';

const CENTER: Hex = { q: 0, r: 0 };
const CENTER_KEY = HexUtils.key(CENTER);
const TWO_PI = Math.PI * 2;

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
    balY: number;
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
function buildIsland(input: MapPlanInput): {
    tiles: TileInfo[];
    byKey: Map<string, TileInfo>;
    neighbors: Map<string, string[]>;
} {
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

    const tiltComp = mapConfig.layout === 'POINTY' ? P.POINTY_CLIFF_TILT_COMP : 0;
    const tiles: TileInfo[] = [];
    const byKey = new Map<string, TileInfo>();
    for (const item of raw) {
        const nx = item.dx / maxAbsX;
        const ny = item.dy / maxAbsY;
        const info: TileInfo = {
            key: item.key,
            q: item.q,
            r: item.r,
            dist: item.dist,
            nx,
            ny,
            balY: ny + tiltComp * nx,
        };
        tiles.push(info);
        byKey.set(item.key, info);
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

    return { tiles, byKey, neighbors };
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

export function planTerrace(input: MapPlanInput): MapPlan {
    const { radius, rand } = input;
    const { tiles, byKey, neighbors } = buildIsland(input);
    const interior = tiles.filter((t) => t.dist < radius);

    // 1. 崖線參數與高地判定
    const cliffOffset = randRange(rand, P.CLIFF_OFFSET_MIN, P.CLIFF_OFFSET_MAX);
    const cliffSlope = randRange(rand, -P.CLIFF_SLOPE_MAX, P.CLIFF_SLOPE_MAX);
    const cliffWaveAmp = randRange(rand, P.CLIFF_WAVE_AMP_MIN, P.CLIFF_WAVE_AMP_MAX);
    const cliffWaveFreq = randRange(rand, P.CLIFF_WAVE_FREQ_MIN, P.CLIFF_WAVE_FREQ_MAX);
    const cliffWavePhase = rand() * TWO_PI;
    const cliffDrop = randInt(rand, P.CLIFF_DROP_MIN, P.CLIFF_DROP_MAX);
    const upperShelfOffset = randRange(rand, P.UPPER_SHELF_OFFSET_MIN, P.UPPER_SHELF_OFFSET_MAX);
    const highTier = Math.min(MAX_TERRAIN_TIER, P.LOWLAND_BASE_TIER + cliffDrop);
    const upperTier = Math.min(MAX_TERRAIN_TIER, highTier + P.UPPER_SHELF_STEP);

    const cliffYAt = (nx: number): number =>
        cliffOffset + cliffSlope * nx + Math.sin(nx * cliffWaveFreq + cliffWavePhase) * cliffWaveAmp;

    const isHighland = (t: TileInfo): boolean =>
        t.dist >= MAP_GENERATION.FLAT_CENTER_RADIUS && t.balY < cliffYAt(t.nx);

    // 2. 幾何錨點（左翼、右翼、後緣高處、中心；全部不在最外圈）
    const reachQ = Math.floor(radius / 2);

    const pickAnchor = (
        primary: TileInfo[],
        fallbackFilter: (t: TileInfo) => boolean,
        fallbackScore: (t: TileInfo) => number,
    ): TileInfo => {
        if (primary.length > 0) return pickRandom(rand, primary);
        const fb = interior.filter(fallbackFilter).sort((a, b) => fallbackScore(a) - fallbackScore(b));
        return fb[0];
    };

    const leftAnchor = pickAnchor(
        interior.filter(
            (t) =>
                t.q <= -reachQ &&
                !isHighland(t) &&
                t.balY >= cliffYAt(t.nx) + P.WING_CLIFF_MARGIN &&
                t.ny <= P.WING_MAX_NY,
        ),
        (t) => t.q <= -reachQ,
        (t) => Math.abs(t.ny) + (isHighland(t) ? 10 : 0),
    );

    const rightAnchor = pickAnchor(
        interior.filter(
            (t) =>
                t.q >= reachQ &&
                !isHighland(t) &&
                t.balY >= cliffYAt(t.nx) + P.WING_CLIFF_MARGIN &&
                t.ny <= P.WING_MAX_NY,
        ),
        (t) => t.q >= reachQ,
        (t) => Math.abs(t.ny) + (isHighland(t) ? 10 : 0),
    );

    const backAnchor = pickAnchor(
        interior.filter(
            (t) =>
                isHighland(t) &&
                t.balY < cliffYAt(t.nx) - P.BACK_ANCHOR_CLIFF_MARGIN &&
                t.ny < P.BACK_ANCHOR_MAX_NY &&
                Math.abs(t.nx) <= P.BACK_ANCHOR_MAX_ABS_NX,
        ),
        (t) => isHighland(t),
        (t) => t.ny + Math.abs(t.nx) * 0.5,
    );

    const anchors: { q: number; r: number }[] = [
        { q: CENTER.q, r: CENTER.r },
        { q: leftAnchor.q, r: leftAnchor.r },
        { q: rightAnchor.q, r: rightAnchor.r },
        { q: backAnchor.q, r: backAnchor.r },
    ];

    // 3. 初始地形層數（直壁，不做全圖平滑）
    const tiers = new Map<string, number>();
    for (const t of tiles) {
        if (t.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) {
            tiers.set(t.key, P.LOWLAND_BASE_TIER);
        } else if (isHighland(t)) {
            const tier = t.balY < cliffYAt(t.nx) - upperShelfOffset ? upperTier : highTier;
            tiers.set(t.key, tier);
        } else {
            tiers.set(t.key, P.LOWLAND_BASE_TIER);
        }
    }

    // 4. 路網：低地橫路（左翼—中心—右翼）＋左右兩處坡道上高地（至少一處連到後緣錨點）
    const tileJitter = new Map<string, number>();
    for (const t of tiles) tileJitter.set(t.key, rand() * P.ROAD_JITTER_COST);

    const lowlandCost = (key: string): number => {
        const t = byKey.get(key)!;
        return 1 + tileJitter.get(key)! + (isHighland(t) ? P.ROAD_OFF_ZONE_COST : 0) + (t.dist >= radius ? P.ROAD_OUTER_RING_COST : 0);
    };

    const rampCost = (key: string): number => {
        const t = byKey.get(key)!;
        return 1 + tileJitter.get(key)! + (t.dist >= radius ? P.ROAD_OUTER_RING_COST : 0);
    };

    const highlandCost = (key: string): number => {
        const t = byKey.get(key)!;
        return 1 + tileJitter.get(key)! + (!isHighland(t) ? P.ROAD_OFF_ZONE_COST : 0) + (t.dist >= radius ? P.ROAD_OUTER_RING_COST : 0);
    };

    const roads = new Set<string>();
    const addPath = (path: readonly string[]) => {
        for (const k of path) roads.add(k);
    };

    const leftCross = findPath(leftAnchor.key, CENTER_KEY, neighbors, lowlandCost);
    const rightCross = findPath(CENTER_KEY, rightAnchor.key, neighbors, lowlandCost);
    addPath(leftCross);
    addPath(rightCross);

    // 左右坡道頂端（高地上）
    const leftRampTop = pickAnchor(
        interior.filter(
            (t) =>
                isHighland(t) &&
                t.balY < cliffYAt(t.nx) - P.RAMP_TOP_CLIFF_MARGIN &&
                t.nx <= -P.RAMP_TOP_MIN_ABS_NX,
        ),
        (t) => isHighland(t) && t.nx < 0,
        (t) => Math.abs(t.nx + P.RAMP_TOP_FALLBACK_ABS_NX) + Math.abs(t.balY - (cliffYAt(t.nx) - P.RAMP_TOP_FALLBACK_CLIFF_MARGIN)),
    );

    const rightRampTop = pickAnchor(
        interior.filter(
            (t) =>
                isHighland(t) &&
                t.balY < cliffYAt(t.nx) - P.RAMP_TOP_CLIFF_MARGIN &&
                t.nx >= P.RAMP_TOP_MIN_ABS_NX,
        ),
        (t) => isHighland(t) && t.nx > 0,
        (t) => Math.abs(t.nx - P.RAMP_TOP_FALLBACK_ABS_NX) + Math.abs(t.balY - (cliffYAt(t.nx) - P.RAMP_TOP_FALLBACK_CLIFF_MARGIN)),
    );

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

    const leftRampBase = nearestOn(leftCross, leftRampTop);
    const rightRampBase = nearestOn(rightCross, rightRampTop);
    addPath(findPath(leftRampBase, leftRampTop.key, neighbors, rampCost));
    addPath(findPath(rightRampBase, rightRampTop.key, neighbors, rampCost));

    // 後緣錨點連到較近的坡道頂端
    const distLeft = HexUtils.dist({ q: backAnchor.q, r: backAnchor.r }, { q: leftRampTop.q, r: leftRampTop.r });
    const distRight = HexUtils.dist({ q: backAnchor.q, r: backAnchor.r }, { q: rightRampTop.q, r: rightRampTop.r });
    const backConnectTop = distLeft <= distRight ? leftRampTop : rightRampTop;
    addPath(findPath(backConnectTop.key, backAnchor.key, neighbors, highlandCost));

    // 低地橫路局部拓寬到 2 格（不靠近崖線，不吃掉直崖）
    const crossRoadKeys = [...new Set([...leftCross, ...rightCross])];
    shuffleInPlace(rand, crossRoadKeys);
    let widened = 0;
    for (const rk of crossRoadKeys) {
        if (widened >= P.ROAD_WIDEN_MAX_TILES) break;
        if (rand() >= P.ROAD_WIDEN_CHANCE) continue;
        const cand = (neighbors.get(rk) ?? []).filter((nk) => {
            if (roads.has(nk)) return false;
            const nt = byKey.get(nk)!;
            if (nt.dist >= radius || isHighland(nt)) return false;
            // 不貼著高地，保留直崖邊數
            return !(neighbors.get(nk) ?? []).some((nn) => isHighland(byKey.get(nn)!));
        });
        if (cand.length > 0) {
            roads.add(pickRandom(rand, cand));
            widened++;
        }
    }

    // 5. 坡道分階：只調整路格高度，保證相鄰路格落差 ≤ 1，中心平坦區不動
    let changed = true;
    while (changed) {
        changed = false;
        for (const rk of roads) {
            const t = byKey.get(rk)!;
            if (t.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) continue;
            let cur = tiers.get(rk)!;
            for (const nk of neighbors.get(rk) ?? []) {
                if (!roads.has(nk)) continue;
                const nt = tiers.get(nk)!;
                if (cur > nt + 1) {
                    cur = nt + 1;
                    tiers.set(rk, cur);
                    changed = true;
                }
            }
        }
    }

    // 確保路上至少有一格（如後緣錨點）維持高地高度（max - min >= 2）；若因路太短被壓低則把 backAnchor 所在高地段抬回
    const roadTierValues = [...roads].map((k) => tiers.get(k)!);
    if (Math.max(...roadTierValues) - Math.min(...roadTierValues) < P.CLIFF_DROP_MIN) {
        // 沿著距低地最遠的路格逐步抬升，同時維持相鄰差 ≤ 1
        const lowRoads = [...roads].filter((k) => tiers.get(k)! === P.LOWLAND_BASE_TIER);
        const stepFromLow = new Map<string, number>();
        const q = [...lowRoads];
        for (const k of lowRoads) stepFromLow.set(k, 0);
        for (let h = 0; h < q.length; h++) {
            const cur = q[h];
            const d = stepFromLow.get(cur)!;
            for (const nk of neighbors.get(cur) ?? []) {
                if (!roads.has(nk) || stepFromLow.has(nk)) continue;
                stepFromLow.set(nk, d + 1);
                q.push(nk);
            }
        }
        for (const [rk, d] of stepFromLow) {
            const t = byKey.get(rk)!;
            if (t.dist < MAP_GENERATION.FLAT_CENTER_RADIUS) continue;
            if (isHighland(t)) {
                tiers.set(rk, Math.min(highTier, d));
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

    // 7. 依結構擺放障礙物（每放一組驗連通）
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
        if (!isAllConnected(tiles, tiers, roads, obstacles, neighbors)) {
            for (const k of group) obstacles.delete(k);
            return false;
        }
        return true;
    };

    // 7a. 崖頂線段（2～4 格）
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
                        !used.has(nk) &&
                        canPlaceTile(nk) &&
                        (roadDist.get(nk) ?? 0) >= P.CORNER_CLUSTER_ROAD_MIN_DIST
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
            return rt > P.LOWLAND_BASE_TIER && rt < highTier;
        }),
    );
    let gatePairsPlaced = 0;
    for (const rk of rampRoadKeys) {
        if (gatePairsPlaced >= P.RAMP_GATEPOST_PAIRS_MAX || obstacles.size + 2 > targetObstacles) break;
        const sideCands = (neighbors.get(rk) ?? []).filter((nk) => canPlaceTile(nk));
        if (sideCands.length < 2) continue;
        // 挑一對彼此不相鄰的兩側格（夾在路兩旁）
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
                    canPlaceTile(t.key) &&
                    !(neighbors.get(t.key) ?? []).some((nk) => obstacles.has(nk)),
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

    // 7e. 若總數不足硬下限，從既有障礙物旁擴張或補 2 格小組（維持成組比例與連通）
    if (obstacles.size < minObstacles) {
        const adjacentGrow = shuffleInPlace(
            rand,
            tiles
                .filter(
                    (t) =>
                        canPlaceTile(t.key) &&
                        (neighbors.get(t.key) ?? []).some((nk) => obstacles.has(nk)),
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

    return {
        recipe: 'TERRACE',
        tiers,
        roads,
        anchors,
        obstacles,
    };
}
