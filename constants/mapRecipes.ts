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
    /** 崖線落差下限（層）。 */
    CLIFF_DROP_MIN: 2,
    /** 崖線落差上限（層）。 */
    CLIFF_DROP_MAX: 3,
    /** 高地內部第二階的額外抬升（層）。 */
    UPPER_SHELF_STEP: 1,
    /** 高地第二階距崖線的歸一化縱向偏移下限（無單位，佔半高比例）。 */
    UPPER_SHELF_OFFSET_MIN: 0.34,
    /** 高地第二階距崖線的歸一化縱向偏移上限（無單位，佔半高比例）。 */
    UPPER_SHELF_OFFSET_MAX: 0.48,
    /** 崖線中心歸一化縱向位置下限（無單位，負值在畫面後方）。 */
    CLIFF_OFFSET_MIN: -0.26,
    /** 崖線中心歸一化縱向位置上限（無單位，負值在畫面後方）。 */
    CLIFF_OFFSET_MAX: -0.14,
    /** 崖線隨機斜率幅度上限（無單位，dy/dx）。 */
    CLIFF_SLOPE_MAX: 0.06,
    /** 尖頂六角佈局的左右對稱傾斜補償（無單位，2/3 精確抵銷 q 軸與 r 軸 30° 夾角）。 */
    POINTY_CLIFF_TILT_COMP: 2 / 3,
    /** 崖線正弦起伏振幅下限（無單位，佔半高比例）。 */
    CLIFF_WAVE_AMP_MIN: 0.02,
    /** 崖線正弦起伏振幅上限（無單位，佔半高比例）。 */
    CLIFF_WAVE_AMP_MAX: 0.05,
    /** 崖線正弦起伏頻率下限（弧度／歸一化寬度）。 */
    CLIFF_WAVE_FREQ_MIN: 2.4,
    /** 崖線正弦起伏頻率上限（弧度／歸一化寬度）。 */
    CLIFF_WAVE_FREQ_MAX: 4.2,
    /** 兩翼錨點距崖線的最小低地餘裕（無單位，佔半高比例）。 */
    WING_CLIFF_MARGIN: 0.12,
    /** 兩翼錨點最靠前景的歸一化縱向界線（無單位，佔半高比例）。 */
    WING_MAX_NY: 0.52,
    /** 後緣高地錨點距崖線的最小高地餘裕（無單位，佔半高比例）。 */
    BACK_ANCHOR_CLIFF_MARGIN: 0.24,
    /** 後緣高地錨點最大歸一化縱向位置（無單位，負值靠後方）。 */
    BACK_ANCHOR_MAX_NY: -0.35,
    /** 後緣高地錨點最大橫向偏移（無單位，佔半寬比例）。 */
    BACK_ANCHOR_MAX_ABS_NX: 0.52,
    /** 坡道頂端距崖線的最小高地餘裕（無單位，佔半高比例）。 */
    RAMP_TOP_CLIFF_MARGIN: 0.18,
    /** 坡道頂端最小橫向偏移（無單位，佔半寬比例，確保左右分開）。 */
    RAMP_TOP_MIN_ABS_NX: 0.16,
    /** 坡道頂端備援搜尋目標橫向偏移（無單位，佔半寬比例）。 */
    RAMP_TOP_FALLBACK_ABS_NX: 0.35,
    /** 坡道頂端備援搜尋目標距崖線高地餘裕（無單位，佔半高比例）。 */
    RAMP_TOP_FALLBACK_CLIFF_MARGIN: 0.25,
    /** 尋路時非目標區的額外代價（無單位）。 */
    ROAD_OFF_ZONE_COST: 6,
    /** 尋路時最外圈的額外代價（無單位，避免路貼島緣）。 */
    ROAD_OUTER_RING_COST: 8,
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
} as const;
