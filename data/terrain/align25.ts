// ╔══════════════════════════════════════════════════════════╗
// ║ align25 — 2.5D 對齊 3D 的校正參數（階段 4，只有對齊執行  ║
// ║   模組 engine/renderers/grid/alignRuntime 讀，旗標開才載入，║
// ║   不進 2.5D 入口）。開案書 docs/archive/plans/stage4-25d-align.md。 ║
// ║ 上游：3D 畫面色表 data/terrain/biomePalette。             ║
// ║ [ARCH] 放 2.5D 的打光校正與頂面岩殼參數，顏色由色表推導。  ║
// ║   有列在 LIT 的地形才算校過，其他地形旗標開也照舊。        ║
// ╚══════════════════════════════════════════════════════════╝
import { R3D_LUMA_709 } from '../../constants/render3d';

export { R3D_LUMA_709 as ALIGN_LUMA };

/** 2.5D 打光對地面（環境光路徑）的近似：畫面色 ≈ GAIN ×（CHROMA × 底色 ＋（1 − CHROMA）× 底色亮度）＋ OFFSET */
export interface LitModel {
    GAIN: number;
    CHROMA: number;
    OFFSET: readonly [number, number, number];
    /**
     * 反解時彩度最多放大幾倍（完全補滿要 1 ÷ CHROMA）。玩法標示、特效遮罩底下的像素不走環境光的降彩，
     * 放大過頭的底色會在那裡原樣露出（紅格、施法圈下變成高彩度黃）；所以設上限，環境光下補不滿的彩度照實回報。
     */
    BOOST_MAX: number;
}

/**
 * 量法：stage4-median.py（已刪，在本機標籤 archive/last-25d）ground（地面框中位數，FOREST tick 198），對上 3D light=0 同框。
 * GAIN、CHROMA、OFFSET＝兩點擬合（底色 (66,63,29)→(37,39,31)、(139,113,27)→(83,81,56)）；GAIN 再依中性貼圖的平均亮度校一次。
 * 依賴：constants/lighting.ts 的 2.5D 打光（含 FOREST envChroma）與 TERRAIN_SKIN 的貼圖疊加；改了要重量。
 */
export const ALIGN_LIT: Readonly<Record<string, LitModel>> = {
    FOREST: { GAIN: 0.7, CHROMA: 0.74, OFFSET: [-7.2, -9.3, -6.4], BOOST_MAX: 1.8 },
    // 其餘四地形沿用森林的 GAIN、CHROMA；OFFSET 依 stage4-median.py ground 對 3D 同框調：每輪加上殘差（2.5D − 3D）的一半（整份加會過頭）
    DESERT: { GAIN: 0.7, CHROMA: 0.74, OFFSET: [27.8, 7.2, 2.1], BOOST_MAX: 1.8 },
    ICE: { GAIN: 0.7, CHROMA: 0.74, OFFSET: [21.3, 28.7, 53.6], BOOST_MAX: 1.8 },
    MAGMA: { GAIN: 0.7, CHROMA: 0.74, OFFSET: [14.8, -11.8, -10.4], BOOST_MAX: 1.8 },
    VOID: { GAIN: 0.7, CHROMA: 0.74, OFFSET: [-23.2, -20.8, -7.4], BOOST_MAX: 1.8 },
};

/** 天空：2.5D 整幀打光也壓到背景（不同於地面的模型，直接逐通道乘）。量法：stage4-median.py sky（左上、左中、左下三塊） */
export const ALIGN_SKY_GAIN: Readonly<Record<string, readonly [number, number, number]>> = {
    FOREST: [1, 2.3, 1.35],
    DESERT: [1, 2, 1.23],
    ICE: [3, 2.3, 1.72],
    MAGMA: [5, 2.3, 1.87],
    VOID: [2.5, 2.3, 1.64],
};

/**
 * 預警格（GRID_OVERLAY.WARNING）對齊時蓋掉的欄位：玩法標示遮罩的路徑（不降彩、固定增益），
 * 填色以 55% 疊在地塊底色上。量法：stage4-median.py red（紅格格心小塊）對 3D 同格。
 */
export const ALIGN_WARNING = { FILL: '#a2002b', EDGE: '#ff9cc4' } as const;

/**
 * 頂面輪廓線（格線）：3D 每格外圈約 8% 是 rim 色的倒角（R3D_TILE.TOP_INSET），2.5D 的細線讀起來太弱。
 * width＝線寬（世界像素，原本 TERRAIN_DRAW.TEXTURED_RIM_WIDTH 1.5）；alpha＝不分平接與落差邊的不透明度。
 */
export const ALIGN_RIM = { width: 3, alpha: 0.55 } as const;

/**
 * 環境光降彩（constants/lighting.ts 的 envChroma）對齊時的覆寫值；只在旗標開時生效，2.5D 打光的預設路徑不動。
 * 上層主席 12-09 裁定可覆寫：原值（森林 0.64）會把反解補回的彩度再拉掉。改了要重擬 ALIGN_LIT。
 */
export const ALIGN_ENV_CHROMA: Readonly<Record<string, number>> = {
    FOREST: 1,
    DESERT: 1,
    ICE: 1,
    MAGMA: 1,
    VOID: 1,
};

/**
 * 障礙物與地被圖集（ObstacleSpriteStore 的類型）對齊時的換色：圖的明暗保留，色相換成色表欄位（反解後）。
 * biome＝這個類型屬於哪個地形（那個地形校過才換）；field＝色表欄位（obstacle＝障礙物本體色）；
 * mode：foliage＝只換綠多於紅的像素（樹幹不動），all＝全部；k＝亮度倍率；chroma＝反解後再往亮度收多少（1＝不收）。
 * 直立的精靈受光和地面不同，照地面模型反解的彩度會偏高，所以 chroma 小於 1。
 */
export interface SpriteTint {
    readonly biome: string;
    readonly field: 'obstacle' | 'top' | 'rim' | 'sideLit';
    readonly mode: 'foliage' | 'all';
    readonly k: number;
    readonly chroma: number;
}
export const ALIGN_SPRITE_TINT: Readonly<Record<string, SpriteTint>> = {
    TREE: { biome: 'FOREST', field: 'obstacle', mode: 'foliage', k: 1.4, chroma: 0.8 },
    // 森林地被（GRASS_DETAIL 的動態草叢）：去色後乘綠，讓它在褐色地面上讀得出來
    DECOR_GRASS: { biome: 'FOREST', field: 'obstacle', mode: 'all', k: 0.6, chroma: 1 },
    SANDSTONE: { biome: 'DESERT', field: 'obstacle', mode: 'all', k: 1, chroma: 0.8 },
    DECOR_PEBBLE: { biome: 'DESERT', field: 'sideLit', mode: 'all', k: 1.2, chroma: 0.8 },
    ICE_CRYSTAL: { biome: 'ICE', field: 'obstacle', mode: 'all', k: 1, chroma: 0.8 },
    DECOR_ICE: { biome: 'ICE', field: 'rim', mode: 'all', k: 1, chroma: 0.8 },
    OBSIDIAN_PILLAR: { biome: 'MAGMA', field: 'obstacle', mode: 'all', k: 1, chroma: 0.8 },
    WALL: { biome: 'VOID', field: 'obstacle', mode: 'all', k: 1, chroma: 0.8 },
    DECOR_RUBBLE: { biome: 'VOID', field: 'sideLit', mode: 'all', k: 1.2, chroma: 0.8 },
};
/** foliage 模式：綠減紅多少才算全換（之間線性混，邊緣不起鋸齒） */
export const ALIGN_FOLIAGE_SOFT = 24;

/**
 * 側面背光面：色表的 sideDark 取自 3D 陰影裡的面，偏青；2.5D 背光面占的面積比 3D 大，照搬就整片冷。
 * WARM＝背光面往 sideLit 混多少（0＝照色表）。CHROMA＝側面反解後再往亮度收多少（1＝不收）：側面受光比頂面暗，
 * 照頂面擬合的模型反解會放大成橘紅，3D 是褐色砌石。
 */
export const ALIGN_SIDE = { WARM: 0.5, CHROMA: 0.6 } as const;

/**
 * 側面頂緣草唇：3D 側面頂端有一圈草（R3D 的 grass lip），2.5D 用既有的 FRINGE 垂草改短、改密、改成頂面色當一條色帶。
 * spacing／minLen／maxLen／width 與 data/vfx/terrainAmbience 的 FRINGE 同單位（世界像素）。
 */
export const ALIGN_LIP = { spacing: 1.2, minLen: 2, maxLen: 5, width: 1.8 } as const;

export interface CrustProfile {
    readonly rockRimMix: number;
    readonly rockGain: number;
    readonly crackGain: number;
    readonly coreWidth: number;
    readonly coreAlpha: number;
    readonly haloWidthRatio: number;
    readonly haloAlpha: number;
    readonly countByVariant: readonly number[];
    readonly length: readonly [number, number];
    readonly centerRadius: number;
    readonly jag: number;
    readonly segments: number;
    readonly branchLength: number;
    readonly branchChance: number;
    readonly seed: number;
}

/**
 * 靜態岩殼取代 data/vfx/terrainAmbience 的地塊液面。rockRimMix 是色表 top 往 rim 混的比例，
 * rockGain 補償 2.5D 頂面紋理與受光的亮度；crackGain 放大色表 sideLit，暖暈與裂縫共用該色。
 * coreWidth 是投影前的世界像素，haloWidthRatio 相對於 coreWidth，alpha 是烘焙筆畫的不透明度。
 * countByVariant 依 MATERIAL_CONFIG.terrain.grain 的地塊變體循環；長度、中心偏移、折角幅度與支線長度以地塊半徑為 1。
 */
export const ALIGN_CRUST: Readonly<Partial<Record<string, CrustProfile>>> = {
    MAGMA: {
        rockRimMix: 0.12,
        rockGain: 1.62,
        crackGain: 4.1,
        coreWidth: 2.45,
        coreAlpha: 0.90,
        haloWidthRatio: 2.45,
        haloAlpha: 0.20,
        countByVariant: [2, 2, 1, 1],
        length: [0.72, 1.18],
        centerRadius: 0.27,
        jag: 0.14,
        segments: 4,
        branchLength: 0.32,
        branchChance: 0.60,
        seed: 171,
    },
};
