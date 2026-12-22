/**
 * TERRAIN AMBIENCE SSOT (R2)
 * -----------------------------------------------------------------------------
 * 地表氛圍效果的單一設定表：
 *  - TERRAIN_AMBIENCE：以地形類型為鍵，記錄該地形的地表紋路與小物件擺法（TerrainShading、GroundDecor 讀）。
 *  - TERRAIN_LIQUID：液態危害區循環影格的參數（TerrainLoopAtlas）。
 *  - WEATHER_AMBIENCE / WEATHER_BOUNDS：以 ambientType 為鍵的天氣粒子參數與生成範圍。
 *
 * 規則：
 *  - 液面循環週期內所有動作都必須是週期函數（頭尾影格無縫銜接）。
 *  - 紋路的數值寫進地塊的著色器、液面預烘成影格：頁面已在跑時改本檔，要重新整理才看得到。
 */
import type {
    AmbienceWeatherType,
    GrassDetailConfig,
    IceSheenDetailConfig,
    LiquidLoopConfig,
    RunesDetailConfig,
    SandRipplesDetailConfig,
    TerrainAmbienceBiome,
    TerrainAmbienceEntry,
    TerrainDecorConfig,
    WeatherAmbienceConfig,
    WeatherBoundsConfig,
} from '../../types';
import type { PartAnim } from '../../types/VFXSchema';

export const GRASS_DETAIL: GrassDetailConfig = {
    kind: 'GRASS',
    // 3 叢草相對格心的位置與使用的草叢精靈編號（精靈編號會隨地形 variant 輪替）
    tufts: [
        { x: -14, y: -2, sprite: 1 },
        { x: 12, y: 4, sprite: 2 },
        { x: -2, y: 14, sprite: 3 },
    ],
    // 2026-10-19：KayKit 草叢／灌木預渲染（tools/assets/blender/render_obstacle.py DECOR_GRASS）
    decor: { type: 'DECOR_GRASS', scale: 1, frameStep: 2, countByVariant: [2, 1, 3, 1] },
};

export const ICE_SHEEN: IceSheenDetailConfig = {
    kind: 'ICE_SHEEN',
    // 反光帶收邊的六角形半徑 = HEX_SIZE * radiusRatio
    radiusRatio: 0.9,
    // 漸層軸長 = HEX_SIZE * gradientSpan（從 (-w,-w) 到 (w,w)）
    gradientSpan: 2,
    bandHalfWidth: 0.3,
    // 固定的兩道刮痕（線段 x1,y1,x2,y2）
    scratchWidth: 1,
    scratches: [
        [-5, 5, 5, -5],
        [2, 8, 8, 4],
    ],
};

export const SAND_RIPPLES: SandRipplesDetailConfig = {
    kind: 'SAND_RIPPLES',
    lineWidth: 1.5,
    alpha: 0.15,
    // 三條沙紋：列索引 -1..1，列距（等距壓縮後的像素）
    rowFrom: -1,
    rowTo: 1,
    rowSpacing: 8,
    // 每條沙紋的橫向範圍
    xFrom: -15,
    xTo: 15,
    waveFrequency: 0.3,
    waveAmplitude: 2,
    // 沙紋整體垂直偏移 = offsetAmplitude * variantPhases[variant % length]
    offsetAmplitude: 5,
    variantPhases: [-0.9, -0.3, 0.4, 0.95],
};

export const VOID_RUNES: RunesDetailConfig = {
    kind: 'RUNES',
    // 哪些 variant 的格子帶有紋路（索引 = variant % length）
    variantMask: [true, false, true, false],
    arms: 4,
    armLength: 8,
    lineWidth: 1,
    alpha: 0.3,
};

/** 靜態裝飾擺放點（前半格；見 TerrainDecorConfig） */
const DECOR_SPOTS = [
    { x: 13, y: 6 },
    { x: -15, y: 9 },
    { x: 2, y: 15 },
] as const;

/** 靜態裝飾：同一格第 i 個往後跳幾張影格（選圖規則在 DecorPlacement.staticDecorPlacements） */
export const STATIC_DECOR_FRAME_STEP = 3;

const SAND_PEBBLES: TerrainDecorConfig = { type: 'DECOR_PEBBLE', scale: 1, spots: DECOR_SPOTS, countByVariant: [2, 0, 1, 1] };
const ICE_SHARDS: TerrainDecorConfig = { type: 'DECOR_ICE', scale: 1, spots: DECOR_SPOTS, countByVariant: [1, 0, 2, 0] };
const VOID_RUBBLE: TerrainDecorConfig = { type: 'DECOR_RUBBLE', scale: 1, spots: DECOR_SPOTS, countByVariant: [0, 1, 0, 1] };

export const TERRAIN_AMBIENCE: Readonly<Record<TerrainAmbienceBiome, TerrainAmbienceEntry>> = {
    VOID: { detail: VOID_RUNES, decor: VOID_RUBBLE },
    FOREST: { detail: GRASS_DETAIL, decor: null },
    ICE: { detail: ICE_SHEEN, decor: ICE_SHARDS },
    MAGMA: { detail: { kind: 'NONE' }, decor: null },
    DESERT: { detail: SAND_RIPPLES, decor: SAND_PEBBLES },
};

/** 液面循環影格的參數：HazardPainter 的液態危害區 */
export const TERRAIN_LIQUID: LiquidLoopConfig = {
    // 週期內所有動作的諧波數 k 必須是整數（角速度 = 2π * k / period）
    loop: { period: 10, frames: 48 },
    radiusRatio: 0.9,
    pad: 2,
    baseAlpha: 0.95,
    // 強度量化步距：同色同 layout 只在此步距的整數倍各存一組循環影格
    intensityStep: 0.1,
    bakeScale: 2,
    variants: 4,
    // 熔體：中心偏金黃、往外是基準色、岸邊壓暗（2026-10-19 重繪：取代單色橢圓）
    melt: { coreColor: '#ffe08a', coreMix: 0.8, hotColor: '#ff9a1f', hotMix: 0.55, edgeDarken: 0.45, coreStop: 0.15, hotStop: 0.55 },
    pulse: { harmonic: 2, amp: 0.12 },
    crust: { tile: 112, cells: 11, seed: 7, crack: 2.8, heat: 7, alpha: 0.92, color: '#2a0e08', heatColor: '#a8260c', grain: 0.18 },
    drift: { radius: 9, harmonic: 1, variantShift: 0.29 },
    bubbles: { count: 3, radius: 3.2, orbit: 0.45, harmonic: 2, alpha: 0.85, color: '#ffd27a' },
    rim: { color: 'rgba(20,4,2,0.55)', width: 2.5 },
};

/** 天氣粒子生成範圍（依地圖格數推算；無引擎時用 fallback） */
export const WEATHER_BOUNDS: WeatherBoundsConfig = {
    fallbackW: 2000,
    fallbackH: 1400,
    offsetX: -400,
    offsetY: -400,
    pxPerTile: 80,
    padding: 800,
    zMin: 50,
    zSpread: 400,
};

/**
 * 天氣粒子（T4，2026-10-19）：六角零件管線（PART 粒子，VFXAmbience 生成），取代程序化光點看板（ATMOSPHERE 型別已刪）。
 * 縮放＝粒子 size / partRadius；淡入淡出沿用舊看板的節奏（先維持再淡出、略為放大）。
 */
export const WEATHER_PART_ANIM: PartAnim = { scaleFrom: 0.9, scaleTo: 1.5, fadeIn: 0.1, fadeOut: 0.4, alpha: 0.55 };

export const WEATHER_AMBIENCE: Readonly<Record<AmbienceWeatherType, WeatherAmbienceConfig>> = {
    SNOW: {
        interval: 0.03,
        maxActive: 160,
        parts: [{ kind: 'glow', radius: 4, ramp: 'WEATHER_SNOW', hard: true }],
        partRadius: 4,
        alignToVelocity: false,
        primaryChance: 1,
        size: { min: 1.5, spread: 2.5 },
        vx: { min: 40, spread: 30 },
        vy: { min: 80, spread: 40 },
        life: 4.0,
        spawn: 'ANYWHERE',
        blendMode: 'source-over',
    },
    ASH: {
        interval: 0.03,
        maxActive: 200,
        parts: [{ kind: 'smoke', radius: 4, color: 'ASH' }, { kind: 'smoke', radius: 4, color: 'CHAR' }],
        partRadius: 4,
        alignToVelocity: false,
        primaryChance: 0.5,
        size: { min: 1, spread: 3 },
        vx: { min: 20, spread: 20 },
        vy: { min: 30, spread: 20 },
        life: 5.0,
        spawn: 'ANYWHERE',
        blendMode: 'source-over',
    },
    EMBER: {
        interval: 0.15,
        maxActive: 40,
        parts: [{ kind: 'glow', radius: 4, ramp: 'WEATHER_EMBER', hard: true }, { kind: 'spark', length: 8, ramp: 'WEATHER_EMBER' }],
        partRadius: 4,
        alignToVelocity: true,
        primaryChance: 0.5,
        size: { min: 1, spread: 2 },
        vx: { min: -20, spread: 40 },
        vy: { min: -70, spread: 30 },
        life: 2.5,
        spawn: 'ANYWHERE',
        blendMode: 'screen',
    },
    SPORES: {
        interval: 0.15,
        maxActive: 64,
        parts: [{ kind: 'glow', radius: 4, ramp: 'WEATHER_SPORE' }, { kind: 'glow', radius: 4, ramp: 'WEATHER_SPORE_VIOLET' }],
        partRadius: 3,
        alignToVelocity: false,
        primaryChance: 0.5,
        size: { min: 0.5, spread: 2.5 },
        vx: { min: -7.5, spread: 15 },
        vy: { min: -7.5, spread: 15 },
        life: 6.0,
        spawn: 'ANYWHERE',
        blendMode: 'screen',
    },
    SAND: {
        interval: 0.005,
        maxActive: 240,
        parts: [{ kind: 'spark', length: 12, ramp: 'WEATHER_SAND' }, { kind: 'spark', length: 8, ramp: 'WEATHER_SAND' }],
        partRadius: 2,
        alignToVelocity: true,
        primaryChance: 0.4,
        size: { min: 1, spread: 2 },
        vx: { min: 1200, spread: 600 },
        vy: { min: 50, spread: 30 },
        // life 為 null 時，壽命 = 生成範圍寬度 / vx：剛好飛越整個範圍
        life: null,
        spawn: 'LEFT_EDGE',
        blendMode: 'source-over',
    },
    VOID: {
        interval: 0.15,
        maxActive: 40,
        parts: [{ kind: 'glow', radius: 6, ramp: 'WEATHER_VOID' }, { kind: 'smoke', radius: 6, color: 'CHAR' }],
        partRadius: 4,
        alignToVelocity: false,
        primaryChance: 0.5,
        size: { min: 2, spread: 4 },
        vx: { min: -10, spread: 20 },
        vy: { min: -10, spread: 20 },
        life: 3.0,
        spawn: 'ANYWHERE',
        blendMode: 'screen',
    },
};

/**
 * 地圖氛圍層（VISUAL_ROADMAP T3，2026-10-19）：依地圖（scene id）疊在天氣之上，同樣是零件粒子。
 * 森林＝低處霧氣＋斜射光柱、虛空＝紫霧、熔岩＝往上飄的熱浪光暈。只在地圖格子範圍內生成。
 */
export const BIOME_ATMOSPHERE: Readonly<Partial<Record<TerrainAmbienceBiome, readonly WeatherAmbienceConfig[]>>> = {
    FOREST: [
        {
            interval: 0.7, maxActive: 12, parts: [{ kind: 'glow', radius: 64, ramp: 'WEATHER_MIST' }], partRadius: 64, primaryChance: 1, alignToVelocity: false,
            size: { min: 40, spread: 50 }, vx: { min: 4, spread: 8 }, vy: { min: -3, spread: 6 }, life: 12, spawn: 'ISLAND', blendMode: 'screen',
            z: { min: 4, spread: 30 }, anim: { scaleFrom: 0.8, scaleTo: 1.2, fadeIn: 0.3, fadeOut: 0.4, alpha: 0.16 },
        },
        {
            interval: 2.2, maxActive: 4, parts: [{ kind: 'pillar', width: 24, height: 256, ramp: 'WEATHER_SUN' }], partRadius: 24, primaryChance: 1, alignToVelocity: false,
            size: { min: 18, spread: 16 }, vx: { min: 2, spread: 3 }, vy: { min: 0, spread: 0 }, life: 9, spawn: 'ISLAND', blendMode: 'lighter',
            z: { min: 0, spread: 0 }, rotation: 0.32, anim: { scaleFrom: 1, scaleTo: 1, fadeIn: 0.35, fadeOut: 0.4, alpha: 0.13 },
        },
    ],
    VOID: [
        {
            interval: 0.8, maxActive: 10, parts: [{ kind: 'glow', radius: 64, ramp: 'WEATHER_VOID' }], partRadius: 64, primaryChance: 1, alignToVelocity: false,
            size: { min: 40, spread: 60 }, vx: { min: -5, spread: 10 }, vy: { min: -3, spread: 6 }, life: 12, spawn: 'ISLAND', blendMode: 'screen',
            z: { min: 0, spread: 24 }, anim: { scaleFrom: 0.8, scaleTo: 1.3, fadeIn: 0.3, fadeOut: 0.4, alpha: 0.14 },
        },
    ],
    MAGMA: [
        {
            interval: 0.35, maxActive: 16, parts: [{ kind: 'glow', radius: 32, ramp: 'WEATHER_EMBER' }], partRadius: 32, primaryChance: 1, alignToVelocity: false,
            size: { min: 16, spread: 20 }, vx: { min: -4, spread: 8 }, vy: { min: -2, spread: 4 }, life: 5, spawn: 'ISLAND', blendMode: 'screen',
            z: { min: 0, spread: 10 }, vz: { min: 18, spread: 14 }, anim: { scaleFrom: 0.6, scaleTo: 1.6, fadeIn: 0.25, fadeOut: 0.6, alpha: 0.12 },
        },
    ],
};

const WEATHER_AMBIENCE_BY_NAME: Readonly<Record<string, WeatherAmbienceConfig | undefined>> = WEATHER_AMBIENCE;

/** 以 ambientType 字串取天氣設定；'NONE'、'RAIN' 等未登記的類型回傳 undefined（不生成粒子） */
export function getWeatherAmbience(type: string): WeatherAmbienceConfig | undefined {
    return WEATHER_AMBIENCE_BY_NAME[type];
}
