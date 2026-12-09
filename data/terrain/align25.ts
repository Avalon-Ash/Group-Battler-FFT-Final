// ╔══════════════════════════════════════════════════════════╗
// ║ align25 — 2.5D 對齊 3D 的校正參數（階段 4，只有對齊執行  ║
// ║   模組 engine/renderers/grid/alignRuntime 讀，旗標開才載入，║
// ║   不進 2.5D 入口）。開案書 docs/plans/stage4-25d-align.md。 ║
// ║ [ARCH] 色是 3D 的（data/terrain/biomePalette 生成檔）；這  ║
// ║   裡只放「2.5D 打光怎麼改變顏色」的模型與量出來的係數。    ║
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
 * 量法：tools/ui-e2e/stage4-median.py ground（地面框中位數，FOREST tick 198），對上 3D light=0 同框。
 * GAIN、CHROMA、OFFSET＝兩點擬合（底色 (66,63,29)→(37,39,31)、(139,113,27)→(83,81,56)）；GAIN 再依中性貼圖的平均亮度校一次。
 * 依賴：constants/lighting.ts 的 2.5D 打光（含 FOREST envChroma）與 TERRAIN_SKIN 的貼圖疊加；改了要重量。
 */
export const ALIGN_LIT: Readonly<Record<string, LitModel>> = {
    FOREST: { GAIN: 0.7, CHROMA: 0.74, OFFSET: [-14.7, -11.8, -8.9], BOOST_MAX: 1.8 },
};

/** 天空：2.5D 整幀打光也壓到背景（不同於地面的模型，直接逐通道乘）。量法：stage4-median.py sky（左上、左中、左下三塊） */
export const ALIGN_SKY_GAIN: Readonly<Record<string, readonly [number, number, number]>> = {
    FOREST: [1, 2.3, 1.35],
};

/**
 * 預警格（GRID_OVERLAY.WARNING）對齊時蓋掉的欄位：玩法標示遮罩的路徑（不降彩、固定增益），
 * 填色以 55% 疊在地塊底色上。量法：stage4-median.py red（紅格格心小塊）對 3D 同格。
 */
export const ALIGN_WARNING = { FILL: '#a2002b', EDGE: '#ff9cc4' } as const;

/**
 * 地被（取代 2.5D 的青色動態草叢）：public/assets/terrain/cover25/（tools/assets/blender/render_obstacle.py COVER_FOREST
 * 烘、pack_obstacles.py 打包），烘進地塊頂面。FRAMES＝用到的中性灰影格（執行時去色、提亮後染成 TINTS 的色表欄位；蕨葉與花在 2.5D 尺寸下讀成白塊與紫點，不用）。
 * COUNT＝每格幾叢（依 variant 取）；SPOTS＝擺放點（× 六角半徑，原點是頂面中心）；SCALE＝影格縮放；
 * BIOME＝有地被的地形（其他地形核准後再加）；STRIDE＝相鄰 variant 取影格錯開幾個（同一格不連續重複同一種）。
 */
export const ALIGN_COVER = {
    BIOME: 'FOREST',
    STRIDE: 2,
    MANIFEST: 'assets/terrain/cover25/manifest.json',
    TYPE: 'COVER_FOREST',
    FRAMES: [0, 1, 2] as readonly number[],
    /** 中性影格染色前先乘的亮度（Blender 烘的灰 0.8 經卡通明暗後平均偏暗） */
    NEUTRAL_LIFT: 1.4,
    /**
     * 每叢依格子雜湊（決定性）取一種綠：field＝色表欄位、k＝亮度倍率；CHROMA＝染色前彩度放大（3D 的草比色表的面平均更綠）。
     */
    TINTS: [{ field: 'rim', k: 1 }, { field: 'rim', k: 0.7 }, { field: 'top', k: 1.5 }] as readonly { field: 'rim' | 'top'; k: number }[],
    CHROMA: 1.5,
    /** 零星花點：每格幾點（依 variant 取）、半徑（世界像素）、顏色（打光前的底色；3D 地被的小黃花與紅花） */
    FLOWERS: { COUNT: [2, 0, 3, 1] as readonly number[], RADIUS: 1.1, COLORS: [[235, 205, 80], [215, 95, 70]] as readonly (readonly [number, number, number])[] },
    COUNT: [9, 7, 10, 8] as readonly number[],
    SPOTS: [
        { x: -0.42, y: -0.12 }, { x: 0.38, y: -0.2 }, { x: -0.05, y: 0.22 }, { x: 0.12, y: -0.32 },
        { x: -0.3, y: 0.28 }, { x: 0.45, y: 0.15 }, { x: -0.55, y: 0.05 }, { x: 0.2, y: 0.05 },
        { x: -0.18, y: -0.3 }, { x: 0.6, y: -0.02 }, { x: 0.05, y: 0.36 }, { x: -0.22, y: 0.02 },
    ] as readonly { x: number; y: number }[],
    SCALE: 1.05,
} as const;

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
};

/**
 * 樹冠染色（障礙物精靈與島外小浮島的樹）：葉子像素（綠減紅 > 0）換成 CANOPY 反解後的底色，保留原本的明暗；
 * 樹幹（紅 ≥ 綠）不動。SOFT＝綠減紅多少才算全染（之間線性混，邊緣不起鋸齒）。
 * CANOPY 量法：python tools/ui-e2e/stage4-median.py canopy <3D light=0 截圖>（樹冠框的葉色中位數，FOREST tick 198）。
 */
export const ALIGN_TREE = {
    TYPE: 'TREE',
    BIOME: 'FOREST',
    CANOPY: [140, 142, 63] as readonly [number, number, number],
    SOFT: 24,
    /** 反解後的樹冠色再往亮度收多少（1＝不收）：直立的精靈受光和地面不同，照地面模型反解會偏萊姆 */
    CHROMA: 0.8,
} as const;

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
