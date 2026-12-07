// ╔══════════════════════════════════════════════════════════╗
// ║  constants/mapRecipes.ts — 地圖配方權重與生成參數 SSOT    ║
// ║  職責：定義各地形的配方抽籤權重表與各配方的幾何／結構參數 ║
// ║  [ARCH] MAP_RECIPE_WEIGHTS 是切換地形配方的唯一開關。     ║
// ╚══════════════════════════════════════════════════════════╝

import type { SceneTheme } from '../types';
import type { MapRecipeId } from '../types/MapPlan';

/** 各地形的配方權重表（無單位權重；僅一項 > 0 時不消耗亂數）。 */
export const MAP_RECIPE_WEIGHTS: Record<SceneTheme['textureType'], Record<MapRecipeId, number>> = {
    DESERT: { BOWL: 0, TERRACE: 1 },
    FOREST: { BOWL: 1, TERRACE: 0 },
    ICE: { BOWL: 1, TERRACE: 0 },
    MAGMA: { BOWL: 1, TERRACE: 0 },
    VOID: { BOWL: 1, TERRACE: 0 },
} as const;

/** BOWL（舊碗）配方常數。 */
export const BOWL_RECIPE_PARAM = {
    /** 高度場雜訊隨機相位範圍（弧度前之格座標偏移）。 */
    NOISE_PHASE_RANGE: 1000,
    /** 外圈前景額外壓低的起始離心距離（格）。 */
    OUTER_FOREGROUND_MIN_DIST: 3,
} as const;

/**
 * TERRACE 配方（沙漠）：用高度做長相。幾座新月沙丘疊成高度場（緩面一格一層走得上去、陡面直落成崖當點綴），
 * 陡面朝畫面前後、不朝左右（兩隊左右分，不讓一隊永遠面對崖）；障礙物全場均勻。
 * 使用者 2026-12-07：「地形差異是真的用高度去變化長相才對」「障礙物應平均分布在全場」。
 * 長度類參數以島半徑的比例寫（乘上半徑＝格數），除非註明單位是格或層。
 */
export const TERRACE_RECIPE_PARAM = {
    /** 左右成對的沙丘組數；島半徑達到 DUNE_THIRD_PAIR_MIN_RADIUS 再多一組。另固定一座在後方中間。 */
    DUNE_PAIRS: 2,
    DUNE_THIRD_PAIR_MIN_RADIUS: 9,
    /** 成對沙丘脊線中心的橫向位置範圍（離中線）。 */
    DUNE_U_MIN: 0.28,
    DUNE_U_MAX: 0.8,
    /** 脊線中心的縱向位置範圍（負值在畫面後方）。 */
    DUNE_V_MIN: -0.8,
    DUNE_V_MAX: 0.3,
    /** 脊線半長範圍。 */
    DUNE_HALF_MIN: 0.4,
    DUNE_HALF_MAX: 0.7,
    /** 脊高範圍（層，取整前）。 */
    DUNE_HEIGHT_MIN: 2.2,
    DUNE_HEIGHT_MAX: 3.6,
    /** 脊線偏離水平的最大角度（弧度）：陡面因此朝前後不朝左右。 */
    DUNE_TILT_MAX_RAD: 0.4,
    /** 陡面朝畫面前方（看得到崖面）的機率，其餘朝後。 */
    DUNE_LEE_FRONT_CHANCE: 0.7,
    /** 新月的彎度：脊線兩端往陡面那側偏多少（格）。 */
    DUNE_BOW_MIN: 0.6,
    DUNE_BOW_MAX: 1.8,
    /** 脊頂半寬（格）：這個範圍內維持脊高，過了往陡面那側直接落到底。 */
    DUNE_CREST_HALF: 0.5,
    /** 緩面每格降多少層（< 1 才走得上去）。 */
    DUNE_SLOPE: 0.6,
    /** 前景淡出：歸一化縱向位置從 START 開始壓低，到 END 壓到 0（END 要在 FRONT_ZONE_FROM 附近，前景才不擋戰場）。 */
    FRONT_FADE_START: 0.1,
    FRONT_FADE_END: 0.44,
    /** 前景保留區起始比例（這之後不得有兩層以上的格）。 */
    FRONT_ZONE_FROM: 0.4,
    /** 後方平均層數需高於前方的最小差值（層）。 */
    BACK_OVER_FRONT_MIN: 0.3,
    /** 0 層的格最多占全島這個比例。 */
    FLAT_TIER_SHARE_MAX: 0.6,
    /** 周圍全同高的格最多占全島這個比例。 */
    LEVEL_CELL_SHARE_MAX: 0.4,
    /** 相鄰格對裡差一層的至少占這個比例。 */
    STEP_PAIR_SHARE_MIN: 0.2,
    /** 同高的相鄰格對會從兩邊各數到一次，各算半對。 */
    HALF: 0.5,
    /** 直崖（相鄰差這麼多層以上）。 */
    CLIFF_EDGE_MIN_DROP: 2,
    /** 直崖格對數上限＝島半徑的這個倍數（下限＝島半徑）。 */
    CLIFF_PAIRS_PER_RADIUS_MAX: 6,
    /** 兩翼錨點允許的最大歸一化縱向位置。 */
    WING_MAX_NY: 0.52,
    /** 路每爬一層的額外代價（路因此走低處、走緩面）。 */
    ROAD_CLIMB_COST: 2,
    /** 走已經是路的格的代價（三條路因此會共用一段）。 */
    ROAD_REUSE_COST: 0.2,
    /** 路走最外圈的額外代價。 */
    ROAD_OUTER_RING_COST: 8,
    /** 路每格的隨機代價幅度（路因此不是直線）。 */
    ROAD_JITTER_COST: 1.4,
    /** 路局部拓寬：每個路格的機率與總格數上限。 */
    ROAD_WIDEN_CHANCE: 0.35,
    ROAD_WIDEN_MAX_TILES: 4,
    /** 障礙物數量目標占全島的範圍，與硬下限。 */
    OBSTACLE_TARGET_MIN_SHARE: 0.075,
    OBSTACLE_TARGET_MAX_SHARE: 0.1,
    OBSTACLE_HARD_MIN_SHARE: 0.05,
    /** 障礙物之間的六角距離：先用 SPACING 鋪開，數量不夠再降到 SPACING_MIN（2＝不相鄰）。 */
    OBSTACLE_SPACING: 3,
    OBSTACLE_SPACING_MIN: 2,
    /** 每次重抽把亂數平移多少（黃金比例的小數部分：連續幾次的相位彼此錯開）。 */
    ATTEMPT_PHASE: 0.618034,
    /** 不變量未滿足時的配方內重抽次數上限（次）。 */
    MAX_ATTEMPTS: 40,
} as const;
