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

/** TERRACE（階地）配方常數。 */
export const TERRACE_RECIPE_PARAM = {
    /** 低地基準層數（層）。 */
    LOWLAND_BASE_TIER: 0,
    /** 台地基礎層數（層）。 */
    PLATEAU_BASE_TIER: 2,
    /** 台地內核第二階的額外抬升（層）。 */
    PLATEAU_UPPER_STEP: 1,
    /** 單塊台地抬升為第二階的格數占比上限（比例）。 */
    PLATEAU_UPPER_MAX_SHARE: 0.45,
    /** 台地第二階允許的最大歸一化縱向位置（無單位，負值在畫面後方）。 */
    PLATEAU_UPPER_MAX_NY: -0.18,
    /** 中央競技場半徑占島半徑的比例：這個距離內不長台地（使用者 12-07：分布往碗型靠，中間留一大片平地）。 */
    ARENA_RADIUS_SHARE: 0.5,
    /** 內外環的分界（占島半徑比例）。 */
    RING_SPLIT_SHARE: 0.6,
    /** 外環平均層數至少比內環高這麼多（層；碗型 600 組實測平均 1.07）。 */
    OUTER_OVER_INNER_MIN: 0.3,
    /** 兩翼高地格數（含最外圈）較少一翼占較多一翼的比例下限（比例）。 */
    WING_RAISED_BALANCE_MIN: 0.6,
    /** 台地允許的最大歸一化縱向位置（無單位，嚴格小於前景線 0.40）。 */
    PLATEAU_MAX_NY: 0.36,
    /** 不同台地塊之間的最小六角距離（格，3 表示中間至少隔 2 格低地溝）。 */
    PLATEAU_MIN_GAP_DIST: 3,
    /** 高地總格數的目標占比下限（佔全島格數比例）。 */
    RAISED_TARGET_MIN_SHARE: 0.20,
    /** 高地總格數的目標占比上限（佔全島格數比例）。 */
    RAISED_TARGET_MAX_SHARE: 0.26,
    /** 高地總格數的硬下限占比（佔全島格數比例）。 */
    RAISED_HARD_MIN_SHARE: 0.14,
    /** 高地總格數的硬上限占比（佔全島格數比例）。 */
    RAISED_HARD_MAX_SHARE: 0.30,
    /** 單塊台地生成時的格數占比上限（佔全島格數比例，留餘裕於 20% 硬上限）。 */
    BLOCK_MAX_SHARE: 0.175,
    /** 單塊台地格數占比硬上限（佔全島格數比例）。 */
    BLOCK_HARD_MAX_SHARE: 0.20,
    /** 台地最少塊數（塊）。 */
    MIN_PLATEAU_COUNT: 2,
    /** 主台地佔高地總預算的比例下限（比例）。 */
    MAIN_PLATEAU_SHARE_MIN: 0.4,
    /** 主台地佔高地總預算的比例上限（比例）。 */
    MAIN_PLATEAU_SHARE_MAX: 0.48,
    /** 次台地的最小格數（格）。 */
    SECONDARY_PLATEAU_MIN_TILES: 6,
    /** 額外小台地的最小格數（格）。 */
    EXTRA_PLATEAU_MIN_TILES: 3,
    /** 額外小台地的最大格數（格）。 */
    EXTRA_PLATEAU_MAX_TILES: 7,
    /** 額外小台地分得剩餘高地預算的比例（比例）。 */
    EXTRA_PLATEAU_REMAINING_SHARE: 0.38,
    /** 允許長出第 4 塊小台地的最小島半徑（格）。 */
    FOURTH_PLATEAU_MIN_RADIUS: 7,
    /** 嘗試長出第 3／第 4 塊小台地的機率（比例）。 */
    EXTRA_PLATEAU_CHANCE: 0.65,
    /** 台地第二階候選排序的隨機擾動幅度（無單位）。 */
    PLATEAU_UPPER_SORT_JITTER: 0.25,
    /** 單翼可出生格高地占比的目標下限（比例）。 */
    WING_TARGET_MIN_SHARE: 0.18,
    /** 單翼可出生格高地占比的目標上限（比例）。 */
    WING_TARGET_MAX_SHARE: 0.28,
    /** 兩翼可出生格高地占比的最大允許差值（比例）。 */
    WING_RAISED_DIFF_MAX: 0.15,
    /** 單翼可出生格高地占比的硬上限（比例）。 */
    WING_RAISED_SHARE_MAX: 0.40,
    /** 台地生長時每個已屬本塊鄰格的聚合加分（無單位）。 */
    GROW_ADJ_BONUS: 0.55,
    /** 台地生長時偏向外圈（離島心遠）的權重（無單位，乘上距離÷島半徑）。 */
    GROW_RIM_BIAS: 2.4,
    /** 台地生長時踏入前半島（ny >= 0）的扣分（無單位）。 */
    GROW_FRONT_PENALTY: 1.8,
    /** 台地生長時每格隨機擾動幅度（無單位，打破直線輪廓）。 */
    GROW_NOISE: 1.4,
    /** 要求至少兩處分開上下口的高地塊最小格數（格）。 */
    BIG_BLOCK_CELLS: 6,
    /** 同一高地塊兩處上下口的最小六角距離（格）。 */
    DOOR_MIN_APART: 3,
    /** 上下口配對評分時計算間距加分的上限距離（格）。 */
    DOOR_SCORE_MAX_DIST: 5,
    /** 上下口配對評分的間距權重（無單位）。 */
    DOOR_SCORE_DIST_WEIGHT: 0.4,
    /** 上下口配對評分的隨機擾動幅度（無單位）。 */
    DOOR_SCORE_JITTER: 1.5,
    /** 台地邊緣額外鋪設一層矮階的機率（比例）。 */
    EXTRA_STEP_CHANCE: 0.45,
    /** 前景保留區起始比例（佔中心到最前緣距離比例）。 */
    FRONT_ZONE_FROM: 0.4,
    /** 後方平均層數需高於前方的最小差值（層）。 */
    BACK_OVER_FRONT_MIN: 0.5,
    /** 兩翼錨點最靠前景的歸一化縱向界線（無單位，佔半高比例）。 */
    WING_MAX_NY: 0.52,
    /** 尋路時非目標區的額外代價（無單位）。 */
    ROAD_OFF_ZONE_COST: 6,
    /** 尋路時最外圈的額外代價（無單位，避免路貼島緣）。 */
    ROAD_OUTER_RING_COST: 8,
    /** 低地尋路時緊鄰高地崖壁的額外代價（無單位，保留直崖邊）。 */
    ROAD_CLIFF_ADJ_COST: 4,
    /** 尋路時每格隨機擾動代價上限（無單位，增加路線變化）。 */
    ROAD_JITTER_COST: 1.4,
    /** 低地橫路拓寬為 2 格的機率（比例）。 */
    ROAD_WIDEN_CHANCE: 0.35,
    /** 單張圖拓寬路格數量上限（格）。 */
    ROAD_WIDEN_MAX_TILES: 4,
    /** 障礙物目標占比下限（佔全島格數比例）。 */
    OBSTACLE_TARGET_MIN_SHARE: 0.085,
    /** 障礙物目標占比上限（佔全島格數比例）。 */
    OBSTACLE_TARGET_MAX_SHARE: 0.115,
    /** 障礙物硬下限占比（佔全島格數比例，對應規格 5% 下限留餘裕）。 */
    OBSTACLE_HARD_MIN_SHARE: 0.06,
    /** 障礙物硬上限占比（佔全島格數比例，對應規格 14% 上限留餘裕）。 */
    OBSTACLE_HARD_MAX_SHARE: 0.13,
    /** 崖頂障礙物線段數量上限（組）。 */
    CLIFF_SEGMENT_COUNT_MAX: 2,
    /** 崖頂障礙物線段長度下限（格）。 */
    CLIFF_SEGMENT_LEN_MIN: 2,
    /** 崖頂障礙物線段長度上限（格）。 */
    CLIFF_SEGMENT_LEN_MAX: 4,
    /** 角落障礙物團數量上限（組）。 */
    CORNER_CLUSTER_COUNT_MAX: 2,
    /** 角落障礙物團大小下限（格）。 */
    CORNER_CLUSTER_SIZE_MIN: 3,
    /** 角落障礙物團大小上限（格）。 */
    CORNER_CLUSTER_SIZE_MAX: 5,
    /** 角落障礙物團與路格的最小距離（格）。 */
    CORNER_CLUSTER_ROAD_MIN_DIST: 2,
    /** 坡道口成對門柱組數上限（對）。 */
    RAMP_GATEPOST_PAIRS_MAX: 1,
    /** 孤立障礙物數量上限（格）。 */
    ISOLATED_OBSTACLE_MAX: 2,
    /** 放入孤立或門柱障礙物時必須維持的最低成組比例（比例）。 */
    MIN_GROUPED_SHARE_FOR_SINGLES: 0.62,
    /** 崖邊判定所需的最小高度落差（層）。 */
    CLIFF_EDGE_MIN_DROP: 2,
    /** 不變量未滿足時的配方內重抽次數上限（次）。 */
    MAX_ATTEMPTS: 40,
} as const;
