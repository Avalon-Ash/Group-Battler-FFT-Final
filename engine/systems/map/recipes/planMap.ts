// ╔══════════════════════════════════════════════════════════╗
// ║  planMap — 依配方算出一張地圖的層數、路、障礙物位置       ║
// ║  職責：純函式；不碰 MapSystem、不讀出生格。              ║
// ║  上游：MapGenerator.rebuild 抽配方後呼叫，再寫進 MapSystem ║
// ║  [ARCH] 亂數只從 input.rand 取；同一顆種子結果相同。      ║
// ╚══════════════════════════════════════════════════════════╝
import type { MapPlan, MapPlanInput, MapRecipeId } from '../../../../types/MapPlan';
import type { RandomSource } from '../../../math/rng';
import type { SceneTheme } from '../../../../types';
import { HexUtils } from '../../../utils';
import {
    HEX_SIZE,
    MAX_TERRAIN_TIER,
    MAP_GENERATION,
    MAP_RECIPE_WEIGHTS,
    BOWL_RECIPE_PARAM,
    FIELD_CENTER,
} from '../../../../constants';
import { planTerrace } from './terrace';

/** 依權重表挑配方；僅一項權重 > 0 時不消耗亂數。 */
export function pickMapRecipe(biome: SceneTheme['textureType'], rand: RandomSource): MapRecipeId {
    const weights = MAP_RECIPE_WEIGHTS[biome];
    const entries = (Object.entries(weights) as [MapRecipeId, number][]).filter(([, w]) => w > 0);
    if (entries.length === 0) return 'BOWL';
    if (entries.length === 1) return entries[0][0];
    let total = 0;
    for (const [, w] of entries) total += w;
    let roll = rand() * total;
    for (const [id, w] of entries) {
        roll -= w;
        if (roll < 0) return id;
    }
    return entries[entries.length - 1][0];
}

function planBowl(input: MapPlanInput): MapPlan {
    const { radius, mapConfig, biome, rand } = input;
    const tiers = new Map<string, number>();
    const centerPos = HexUtils.toPx(FIELD_CENTER.q, FIELD_CENTER.r, mapConfig);

    const noisePhaseA = rand() * BOWL_RECIPE_PARAM.NOISE_PHASE_RANGE;
    const noisePhaseB = rand() * BOWL_RECIPE_PARAM.NOISE_PHASE_RANGE;

    for (let q = -radius; q <= radius; q++) {
        for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
            const k = HexUtils.key({ q, r });
            const dist = HexUtils.dist({ q, r }, FIELD_CENTER);

            let rawVal =
                (Math.sin((q + noisePhaseA) * MAP_GENERATION.HEIGHT_NOISE_FREQUENCY) +
                    Math.cos((r + noisePhaseB) * MAP_GENERATION.HEIGHT_NOISE_FREQUENCY)) *
                MAP_GENERATION.HEIGHT_NOISE_AMPLITUDE;

            rawVal += dist * MAP_GENERATION.RADIAL_HEIGHT_GAIN;

            const pos = HexUtils.toPx(q, r, mapConfig);
            const visualDepth = (pos.y - centerPos.y) / (HEX_SIZE * MAP_GENERATION.VISUAL_DEPTH_SCALE);

            if (visualDepth > 0) {
                rawVal -= visualDepth * MAP_GENERATION.FOREGROUND_HEIGHT_REDUCTION;
                if (dist > BOWL_RECIPE_PARAM.OUTER_FOREGROUND_MIN_DIST) {
                    rawVal -= dist * MAP_GENERATION.OUTER_FOREGROUND_REDUCTION;
                }
            }

            let tier = Math.round(rawVal);
            tier = Math.max(0, Math.min(MAX_TERRAIN_TIER, tier));

            if (dist < MAP_GENERATION.FLAT_CENTER_RADIUS) tier = 0;

            tiers.set(k, tier);
        }
    }

    const smoothedTiers = new Map<string, number>();
    tiers.forEach((tier, key) => {
        const [q, r] = key.split(',').map(Number);
        const neighbors = HexUtils.neighbors({ q, r });
        let minN = tier;
        neighbors.forEach((n) => {
            const nk = HexUtils.key(n);
            if (tiers.has(nk)) minN = Math.min(minN, tiers.get(nk)! + 1);
        });
        smoothedTiers.set(key, minN);
    });

    let density: number = MAP_GENERATION.DEFAULT_DECORATION_DENSITY;
    let noiseThreshold: number = MAP_GENERATION.DEFAULT_DECORATION_NOISE_THRESHOLD;
    if (biome === 'FOREST') {
        density = MAP_GENERATION.FOREST_DECORATION_DENSITY;
        noiseThreshold = MAP_GENERATION.FOREST_DECORATION_NOISE_THRESHOLD;
    } else if (biome === 'DESERT') {
        density = MAP_GENERATION.DESERT_DECORATION_DENSITY;
        noiseThreshold = MAP_GENERATION.DESERT_DECORATION_NOISE_THRESHOLD;
    }

    const obstacles = new Set<string>();
    smoothedTiers.forEach((_, key) => {
        const [q, r] = key.split(',').map(Number);
        const dist = HexUtils.dist({ q, r }, FIELD_CENTER);
        if (dist < MAP_GENERATION.CLEAR_CENTER_RADIUS) return;
        const noise =
            Math.sin(q * MAP_GENERATION.DECORATION_NOISE_FREQUENCY) *
            Math.cos(r * MAP_GENERATION.DECORATION_NOISE_FREQUENCY);
        if (noise > noiseThreshold && rand() < density) {
            obstacles.add(key);
        }
    });

    return {
        recipe: 'BOWL',
        tiers: smoothedTiers,
        roads: new Set(),
        anchors: [],
        obstacles,
    };
}

export function planMap(input: MapPlanInput): MapPlan {
    if (input.recipe === 'BOWL') return planBowl(input);
    if (input.recipe === 'TERRACE') return planTerrace(input);
    throw new Error(`planMap: 配方 ${input.recipe} 尚未實作`);
}
