// ╔══════════════════════════════════════════════════════════╗
// ║  constants/render3d — 渲染器（engine/render3d/）的參數     ║
// ║  職責：場景比例、相機、陰影、後製、地塊、群系表（每個地形  ║
// ║        的光、霧、曝光、地塊配色）的數值都在這裡命名        ║
// ║        （ADR 0037、開案書 render-arch §4.4）。             ║
// ║  [ARCH] 不經 constants.ts 轉發：只有延後載入的             ║
// ║  engine/render3d/** 直接 import 本檔。不是體積考量         ║
// ║  （LIGHTING 經轉發也沒進進入點）；原本的理由（常數快照     ║
// ║  逐項鎖值）已隨快照退役消失。要搬回轉發檔時，同時拿掉      ║
// ║  tests/ConstantsBarrel.test.ts 不轉發清單裡的這一項。      ║
// ║  [ARCH] 影子的柔度（R3D_SHADOW.RADIUS*）與影內保底（群系表    ║
// ║  shadowFloor）只管亮度；陰影圖大小與取樣數見 R3D_SHADOW。    ║
// ║  [ARCH] 場景比例與相機仰角是導出值：改 HEX_SIZE、          ║
// ║  ISO_SCALE_Y 會一起動，K2 投影等價（RenderSpec §15）才成立。║
// ║  [ARCH] 單位輪廓在剪影後畫，模板只用 OUTLINE 位元（§15）。 ║
// ║  [ARCH] G1 小物件外形與頂面細節的 3D 參數也在這裡。       ║
// ║  [ARCH] G2 背景的亮度上限與 G3 固定點光池的預算在此。    ║
// ╚══════════════════════════════════════════════════════════╝

import type { SceneTheme, TerrainAmbienceBiome } from '../types';
import { HEX_SIZE, ISO_SCALE_Y } from './geometry';

/** 座標（engine/render3d/WorldSpace 是唯一的讀者） */
export const R3D_SPACE = {
    /** 1 個場景單位＝幾個世界像素。取六角外接圓半徑：一格的半徑是 1，光與陰影偏移都照這個比例調的 */
    PX_PER_UNIT: HEX_SIZE,
    /** 正交相機的仰角（弧度）：sin(仰角)＝ISO_SCALE_Y，地面前後方向在螢幕上才會壓成現有的比例 */
    ELEVATION_RAD: Math.asin(ISO_SCALE_Y),
    /** 相機離畫面中心那個地面點的距離（場景單位）；正交相機下只影響近遠平面，不影響大小 */
    CAMERA_DISTANCE: 200,
    CAMERA_NEAR: 1,
    /** 遠平面：CAMERA_DISTANCE 的兩倍，畫面中心前後各留一樣深 */
    CAMERA_FAR: 400,
    /** K2 的驗收：3D 投影到螢幕的點與現有 2D 公式的點最多差這麼多（邏輯像素） */
    K2_TOLERANCE_PX: 0.5,
} as const;

/** 主光陰影（開案書 §3 D4） */
export const R3D_SHADOW = {
    /** 受限裝置（觸控）的陰影圖邊長；桌機用 MAP_SIZE_DESKTOP（影子邊緣的階梯減半，深度圖多 12 MB） */
    MAP_SIZE: 1024,
    MAP_SIZE_DESKTOP: 2048,
    /** 陰影相機包住戰場：半邊長＝戰場半徑加這麼多（場景單位） */
    FRUSTUM_MARGIN: 3,
    NEAR: 1,
    FAR: 120,
    BIAS: -0.0006,
    NORMAL_BIAS: 0.03,
    /** 主光離戰場中心的距離（場景單位） */
    SUN_DISTANCE: 60,
    /**
     * 影子邊緣的柔度：three 的 PCF 在陰影圖上取 5 個點（沿 Vogel 圓盤，每點再由硬體做 2×2 比較），這是圓盤的半徑，單位＝陰影圖的像素。
     * 半徑 1 時邊緣只有約 1.5 個畫面像素寬，六角柱的影子輪廓讀成鋸齒；半徑越大過渡越寬、取樣數不變（成本不變），但 5 點取樣的雜訊也越明顯。
     * 兩個值各自讓畫面上的 10%～90% 過渡寬度約 3 個畫面像素（受限裝置陰影圖 1024²＝RADIUS、桌機 2048²＝RADIUS_DESKTOP，
     * 每個陰影圖像素在畫面上約 0.6～0.7 像素）。建議範圍 2～4；tools/ui-e2e/r3d-shots 的邊緣檢查在 EDGE_WIDTH_MIN_PX 以上才過。
     */
    RADIUS: 3,
    RADIUS_DESKTOP: 4,
    /** 影內保底（群系表 shadowFloor）接上影子的軟膝寬度，相對保底亮度的比例；0＝硬切。TerrainShading 的 SHADOW_FLOOR 讀。 */
    FLOOR_KNEE: 0.5,
} as const;

/** 光的方向（指向光源；場景座標 X 右、Y 上、Z 朝鏡頭）。主光固定左上偏前（docs/ART_SPEC.md §1） */
export const R3D_LIGHT_DIR = {
    SUN: [-0.55, 0.72, 0.42],
    FILL: [0.6, 0.35, -0.5],
} as const;

export const R3D_BACKDROP = {
    QUERY_KEY: 'backdrop',
    /** 雜訊層數；觸控裝置少兩層 */
    OCTAVES: 4, OCTAVES_CONSTRAINED: 3,
    /** 不透明物件之後才畫（只算沒被島擋住的像素） */
    RENDER_ORDER: 1000,
} as const;

export const R3D_EVENT_LIGHT = {
    QUERY_KEY: 'evlights',
    MAX: 4,
    CANDIDATES_MAX: 512,
    MIN_SEPARATION_PX: HEX_SIZE * 2,
    /** 兩個相鄰格心間距；衰減讓有效受光範圍略短於截斷距離。 */
    DISTANCE_PX: HEX_SIZE * Math.sqrt(3) * 4.5,
    HEIGHT_PX: 70,
    DECAY: 2,
    /** 光變亮要快（命中閃光只有 0.1 秒），變暗慢慢退 */
    RISE_PER_S: 45,
    FADE_PER_S: 6,
    INTENSITY_PER_STRENGTH: 5,
    INTENSITY_MAX: 60,
    /** 光色往單位腳前暖光（LIGHTING.UNIT_LIGHT.FALLBACK）混的比例：冷色特效不把暖地形照成綠色 */
    WARM_MIX: 0.5,
    STRENGTH_FLOOR: 2,
    DARK_EPSILON: 0.005,
} as const;

/** 後製（開案書 §4.5） */
export const R3D_POST = {
    BLOOM_THRESHOLD: 1.2,
    BLOOM_SMOOTHING: 0.25,
    BLOOM_INTENSITY: 0.9,
    BLOOM_RADIUS: 0.7,
    /** 多重取樣的樣本數（桌機；使用者的 iPhone 上限是 4，tools/ui-e2e/ios-profile.json） */
    MSAA_SAMPLES: 4,
    /**
     * 受限裝置（isMemoryConstrainedDevice）的多重取樣樣本數。0＝關。
     * iPhone 14 Pro 最重回放（?bench=knobs）MSAA 4 → 0：31.5 → 39.6 FPS，JS 以外約 23 → 15 ms；
     * 使用者 2026-12-02 實機看過邊緣鋸齒說可以接受（診斷紀錄 knobs-iphone，在主資料夾的 render-arch/diag）。要調回來只動這裡。
     */
    MSAA_SAMPLES_CONSTRAINED: 0,
} as const;

/** Rec.709 的亮度權重（線性色）：降彩度時往同亮度的灰拉（障礙物模型、地表小物件共用） */
export const R3D_LUMA_709 = [0.2126, 0.7152, 0.0722] as const;

/**
 * 地表小物件（GroundDecor 的貼圖草叢與碎物）的彩度倍率，依地形；沒寫＝1（照貼圖）。
 * last-mile 包 3（A6）：森林的草叢是全圖最豔的綠，蓋過單位（fft-anchor §5.1）。
 */
export const R3D_DECOR_CHROMA: Partial<Record<SceneTheme['textureType'], number>> = {
    FOREST: 0.5,
};

/** 地塊：程序六角柱（配色在群系表 R3D_BIOMES） */
/** 地塊側面的三區（last-mile B2，2026-12-09）：一個地形一組參數（單位：世界長度），著色器不分地形 */
export interface R3dSideZones {
    /** 中段砌石：層高、塊長、上下層錯縫（塊長的比例）、縫寬 */
    COURSE: number;
    BLOCK: number;
    STAGGER: number;
    JOINT: number;
    /** 橫縫、直縫壓暗量（0＝沒有這種縫）；每塊明度抖動 ± JITTER；轉角隅石提亮 QUOIN_LIFT（0＝不分隅石） */
    JOINT_H: number;
    JOINT_V: number;
    JITTER: number;
    QUOIN_LIFT: number;
    /** 頂緣唇：頂面色往下延的深度、過渡半寬、沿水平起伏的幅度、強度（0＝沒有） */
    LIP: number;
    LIP_SOFT: number;
    LIP_WOBBLE: number;
    LIP_STRENGTH: number;
    /** 縫的自發光（線性 RGB × 強度；虛空的符文縫）；不寫＝不發光 */
    GLOW?: readonly [number, number, number];
}

export const R3D_SIDE_ZONES = {
    /** ?sides=0 關掉（側面回到改前） */
    QUERY_KEY: 'sides',
    /** 隅石在轉角占塊長的比例：單數層短、雙數層長（交錯咬合） */
    QUOIN_SHORT: 0.35,
    QUOIN_LONG: 0.65,
    /** 頂緣唇起伏雜訊的頻率（每世界長度） */
    LIP_NOISE_FREQ: 3,
    BIOMES: {
        // 森林：亂石砌、頂緣一條草唇
        FOREST: { COURSE: 0.21, BLOCK: 0.55, STAGGER: 0.4, JOINT: 0.008, JOINT_H: 0.22, JOINT_V: 0.2, JITTER: 0.13, QUOIN_LIFT: 0.12, LIP: 0.06, LIP_SOFT: 0.015, LIP_WOBBLE: 0.05, LIP_STRENGTH: 1 },
        // 沙漠：岩層（橫紋沿用 STRATA_LINE）＋疏的直裂、沙唇
        DESERT: { COURSE: 0.16, BLOCK: 0.9, STAGGER: 0.5, JOINT: 0.007, JOINT_H: 0, JOINT_V: 0.2, JITTER: 0.06, QUOIN_LIFT: 0.1, LIP: 0.035, LIP_SOFT: 0.012, LIP_WOBBLE: 0.03, LIP_STRENGTH: 0.8 },
        // 冰原：冰磚、雪唇
        ICE: { COURSE: 0.1, BLOCK: 0.22, STAGGER: 0.5, JOINT: 0.006, JOINT_H: 0.3, JOINT_V: 0.3, JITTER: 0.05, QUOIN_LIFT: 0.15, LIP: 0.05, LIP_SOFT: 0.012, LIP_WOBBLE: 0.04, LIP_STRENGTH: 1 },
        // 熔岩：玄武岩柱（只有直縫、不錯縫）
        MAGMA: { COURSE: 10, BLOCK: 0.16, STAGGER: 0, JOINT: 0.008, JOINT_H: 0, JOINT_V: 0.45, JITTER: 0.1, QUOIN_LIFT: 0, LIP: 0.03, LIP_SOFT: 0.01, LIP_WOBBLE: 0.02, LIP_STRENGTH: 0.7 },
        // 虛空：暗紫直柱（同熔岩的柱，不錯縫），縫只有極弱的紫光；側面對比不高過頂面格線
        VOID: { COURSE: 10, BLOCK: 0.26, STAGGER: 0, JOINT: 0.005, JOINT_H: 0, JOINT_V: 0.22, JITTER: 0.08, QUOIN_LIFT: 0, LIP: 0.04, LIP_SOFT: 0.012, LIP_WOBBLE: 0.03, LIP_STRENGTH: 0.8, GLOW: [0.04, 0.02, 0.09] },
    } as Readonly<Record<TerrainAmbienceBiome, R3dSideZones>>,
} as const;

/**
 * 手繪色塊與葉形筆觸的形狀（地板材質美術輪，docs/plans/floor-material.md §2.2；顏色與強度在群系表 paint*／leafAmp）。
 * 做法借自 glsl-studies print/07（閾值切形＋邊界深一點），只搬公式。
 */
export const R3D_PAINT = {
    /** 色塊的扭曲：扭曲雜訊的頻率（相對 paintScale 的倍數）與位移量（雜訊座標） */
    WARP_FREQ: 1.7,
    WARP: 0.9,
    /** 三階的兩個切點（r3dBlotch 的值，約 0～1、中位 0.5）：低於 CUT_SHADE 是暗階，高於 CUT_LIGHT 是亮階 */
    CUT_SHADE: 0.43,
    CUT_LIGHT: 0.6,
    /** 切邊的柔邊半寬（雜訊值；實際取它和一像素寬的大者，移動中不閃） */
    EDGE_SOFT: 0.012,
    /** 暗斑邊緣深一點：寬度（雜訊值）與壓暗量（0～1） */
    BEAD_WIDTH: 0.018,
    BEAD_DARK: 0.22,
    /**
     * 上面這組切點與扭曲下，暗階、亮階占頂面的比例與深邊的平均壓暗（tools/ui-e2e/out/floor/paint_area.py 量，著色器雜訊的 numpy 版）。
     * TerrainShading 用它們把三階的平均除回 1（頂面平均亮度不變）；改 CUT_*、WARP*、BEAD_* 要重量。
     */
    SHADE_AREA: 0.338,
    LIGHT_AREA: 0.269,
    BEAD_LOSS: 0.0167,
    /** 葉形筆觸（畫布像素座標，和 GRASS_DETAIL.tufts 同一套）：一叢三片葉，長、寬、左右張角（弧度） */
    LEAF_LENGTH: 13,
    LEAF_WIDTH: 3,
    LEAF_SPREAD: 0.55,
    /** 左右兩片葉相對中間那片的長度比 */
    LEAF_SIDE_RATIO: 0.8,
    /** 三個位置各自的雜湊種子間距（任意，只要彼此不同） */
    LEAF_SEED_STEP: 3.1,
    /** 每叢的隨機傾斜（± 弧度）與大小（1 ± 比例），同一個形不重複 */
    LEAF_TILT: 0.4,
    LEAF_SIZE_JITTER: 0.25,
    /** 每個位置畫不畫的機率（每格雜湊），同一個形不連著出現 */
    LEAF_KEEP: 0.6,
    /** 葉面往亮階、葉影往暗階的混合量（0～1） */
    LEAF_LIGHT: 1,
    /** 葉面再比亮階亮多少（倍數；葉是格內最亮的筆觸，仍低於格線） */
    LEAF_LIFT: 1.2,
    LEAF_SHADOW: 0.6,
    /** 葉影相對葉的位移（像素，往右下） */
    LEAF_SHADOW_OFFSET: [0.8, 1.1],
} as const;

/**
 * 地板材質（地板材質美術輪，docs/plans/floor-material.md）：一個地形一列，沒有列＝這個地形不畫（著色器早退，畫面和改前一樣）。
 * 不放進群系表 R3D_BIOMES：那張表是配色，這裡只是 3D 頂面的材質。
 * ?floor=0 整組關掉（重取色表用）。12-10 起沙漠、冰原、虛空有幾項改在群系表，?floor=0 不等於上線版，拍「現行」對照要用 main。形狀參數在 R3D_PAINT。
 */
export interface R3dFloorMaterial {
    /**
     * 手繪色塊：暗階、亮階的顏色（和群系表 tileTop 比，TerrainShading 換成比例並把三階平均除回底色）、
     * 強度（0～1）、色塊頻率（每場景單位）。
     */
    PAINT_SHADE: number;
    PAINT_LIGHT: number;
    PAINT_AMP: number;
    PAINT_SCALE: number;
    /** 葉形筆觸的強度（0＝不畫）：只畫在沒有地被的格（乘 1 − 草量），位置讀 GRASS_DETAIL.tufts */
    LEAF_AMP: number;
    /** 側面頂緣草皮往下垂的苔（雜訊決定垂多長）：最大垂長（世界長度）與沿面頻率（每世界長度）；側面三區開著才看得到 */
    TEETH: readonly [number, number];
    /** 斷面（土崖；不寫＝沿用群系表的側面與 R3D_SIDE_ZONES） */
    SIDE?: R3dSoilSide;
    /**
     * 頂面空地（踩實的泥地，跨好幾格成片；不寫＝沒有）：顏色（和 tileTop 比）、覆蓋比例（0～1）、斑塊頻率（每場景單位）。
     * 空地內不畫色塊與葉；空地比草地亮，頂面平均會跟著變（亮度預算照 r3d:shots 量）。
     */
    DIRT?: readonly [number, number, number];
    /**
     * 崖邊倒角往頂面色靠的比例（0～1；不寫＝0）：倒角在朝外是落差的那一邊讀成一圈白頂緣（五地形盲評共同意見，開案書 §14）。
     * 只動崖邊，格與格之間的格線不變（格線下限照 r3d:floor-readability 量）
     */
    RIM_DROP_FADE?: number;
    /** 熔池（液面，不透明；不寫＝沒有）：開案書 floor-material §13 */
    MELT?: R3dMelt;
}

/**
 * 熔池（頂面著色器的液面模式，不加繪製、不做半透明；開案書 floor-material §13）：
 * 跨格的低頻斑當池，池內換成熔體色並自發光，池邊一圈暗殼；池內兩層錯向漂移的 Voronoi 邊取 min 做亮網（假焦散），
 * 菲涅爾只加在池內的高光。時間是戰鬥秒數（暫停不動）。
 */
interface R3dMelt {
    /** 覆蓋比例（0～1）與斑塊頻率（每場景單位） */
    COVER: number;
    FREQ: number;
    /** 熔體自發光的顏色、池心強度、亮網強度（池心低：自發光在影子裡不變暗，會推高頂面彩度與影／光比，r3d:shots） */
    COLOR: number;
    GLOW: number;
    NET_GLOW: number;
    /** 亮網的 Voronoi 頻率（每場景單位）、線寬（Voronoi 邊距）、漂移速度（場景單位／秒） */
    NET_FREQ: number;
    NET_WIDTH: number;
    NET_SPEED: number;
    /** 池邊暗殼：寬度（斑塊值）與壓暗量（0～1） */
    CRUST_WIDTH: number;
    CRUST_DARK: number;
    /** 菲涅爾高光（pow(1 − n·v, 3)）的強度 */
    FRESNEL: number;
}

/**
 * 土崖斷面（地板材質第二版，docs/plans/floor-material.md §8）：取代砌磚紋。
 * 側面底色與保底光改用這裡的顏色，不用群系表的 tileSide。
 */
interface R3dSoilSide {
    /** 土的三層顏色：上、中、下（沿用 R3D_TILE.STRATA_ENDS 的層界） */
    SOIL: readonly [number, number, number];
    /** 側面保底光的顏色（取代群系表 sideFloor；乘光的氣氛檔位） */
    SIDE_FLOOR: number;
    /** 側面三區的參數（頂緣草皮唇要留，砌縫與隅石關掉） */
    ZONES: R3dSideZones;
    /** 土層：明度起伏（±比例）、層厚（世界長度）、層界暗線的壓暗量（0～1）、層界沿水平的起伏（世界長度） */
    BAND: readonly [number, number, number, number];
    /** 直向的溝：壓暗量（0～1）與頻率（每世界長度） */
    GROOVE: readonly [number, number];
    /** 柱角壓暗：壓暗量（0～1）與從柱角往面中央的寬度（世界長度）；相鄰柱子靠它分開，島的外牆才不是一整片 */
    CORNER: readonly [number, number];
    /** 每根柱子的土色明度抖動（±比例）：外牆讀成一根根柱子，不是一整片 */
    COLUMN_JITTER: number;
    /** 畫上去的面光強度：側面朝主光水平方向（R3D_LIGHT_DIR.SUN）的亮、背向的暗；土崖底色把明暗拉平後，靠它補回受光比，一根根柱子才分得開 */
    FACE?: number;
    /**
     * 面光的法線往島的徑向（戰場中心往外）拉多少（0～1；不寫＝0）：相鄰兩面不再一亮一暗。
     * 五地形盲評共同意見「斷面讀成一根根六角柱」（開案書 floor-material §14）
     */
    FACE_ROUND?: number;
    /**
     * 跨柱的大塊侵蝕與不等距土層：[暗斑壓暗量 0～1, 頻率（每世界長度）, 拿掉層界線的比例 0～1]。
     * 第四版盲評：崖面太規則、像直條或磚排（開案書 floor-material §8.6）
     */
    MASS?: readonly [number, number, number];
    /** 草皮帽下緣的陰影：[壓暗量 0～1, 往下的深度（世界長度）]；帽子讀成往外懸 */
    CAP_SHADOW?: readonly [number, number];
    /** 草皮帽的顏色：[苔綠, 從頂面色往它拉的比例 0～1]；不寫＝唇沿用頂面色 */
    CAP_COLOR?: readonly [number, number];
}

export const R3D_FLOOR_MATERIAL = {
    QUERY_KEY: 'floor',
    /**
     * 網址參數：1＝畫熔池（MELT）。預設關（12-10）：盲評主從低於現行半分、熔岩格線量到 13.3～14.4（下限 14.1，關著 15.0），
     * 見開案書 floor-material §13.2
     */
    MELT_QUERY_KEY: 'melt',
    BIOMES: {
        FOREST: {
            PAINT_SHADE: 0x33443a, PAINT_LIGHT: 0x586c3e, PAINT_AMP: 1, PAINT_SCALE: 0.4, LEAF_AMP: 1, TEETH: [0.7, 3],
            DIRT: [0x7c7050, 0.28, 0.12],
            RIM_DROP_FADE: 0.8,
            SIDE: {
                SOIL: [0x886650, 0x865e46, 0x7e5640],
                SIDE_FLOOR: 0x3e2f22,
                ZONES: { COURSE: 10, BLOCK: 10, STAGGER: 0, JOINT: 0, JOINT_H: 0, JOINT_V: 0, JITTER: 0, QUOIN_LIFT: 0, LIP: 0.18, LIP_SOFT: 0.012, LIP_WOBBLE: 0.08, LIP_STRENGTH: 1 },
                BAND: [0.26, 0.3, 0.45, 0.22],
                GROOVE: [0.2, 4],
                CORNER: [0.2, 0.2],
                COLUMN_JITTER: 0.05,
                FACE: 0.4,
                FACE_ROUND: 0.6,
                MASS: [0.35, 0.45, 0.4],
                CAP_SHADOW: [0.5, 0.12],
                CAP_COLOR: [0x5e7a34, 0.7],
            },
        },
        // 沙漠（開案書 floor-material §10）：頂面是大片硬地（暗）與積沙（亮），不畫葉；斷面是黃赭砂岩層，比森林的土薄而分明。
        // 崖色往黃赭拉（色相離預警格的紅遠一點）；頂緣的沙殼沿用群系表的 frostSide，不另設帽色
        DESERT: {
            PAINT_SHADE: 0x56503e, PAINT_LIGHT: 0x88805c, PAINT_AMP: 1, PAINT_SCALE: 0.25, LEAF_AMP: 0, TEETH: [0.25, 4],
            RIM_DROP_FADE: 0.8,
            SIDE: {
                SOIL: [0x826e4c, 0x7c6244, 0x705844],
                SIDE_FLOOR: 0x3e3022,
                ZONES: { COURSE: 10, BLOCK: 10, STAGGER: 0, JOINT: 0, JOINT_H: 0, JOINT_V: 0, JITTER: 0, QUOIN_LIFT: 0, LIP: 0.15, LIP_SOFT: 0.012, LIP_WOBBLE: 0.05, LIP_STRENGTH: 1 },
                BAND: [0.2, 0.32, 0.35, 0.16],
                GROOVE: [0.12, 3],
                CORNER: [0.2, 0.2],
                COLUMN_JITTER: 0.05,
                FACE: 0.3,
                FACE_ROUND: 0.6,
                MASS: [0.3, 0.4, 0.3],
                CAP_SHADOW: [0.35, 0.08],
            },
        },
        // 冰原（floor-material §11）：頂面是大片霜面（亮）與藍冰（暗），裂紋降成輔助；斷面是灰藍的冰岩層，頂緣白霜沿用群系表 frostSide
        ICE: {
            PAINT_SHADE: 0x3a4a70, PAINT_LIGHT: 0x8090b8, PAINT_AMP: 1, PAINT_SCALE: 0.25, LEAF_AMP: 0, TEETH: [0.6, 5],
            RIM_DROP_FADE: 0.8,
            SIDE: {
                SOIL: [0x5e74a0, 0x4e6692, 0x40547c],
                SIDE_FLOOR: 0x2a3650,
                ZONES: { COURSE: 10, BLOCK: 10, STAGGER: 0, JOINT: 0, JOINT_H: 0, JOINT_V: 0, JITTER: 0, QUOIN_LIFT: 0, LIP: 0.12, LIP_SOFT: 0.012, LIP_WOBBLE: 0.05, LIP_STRENGTH: 1 },
                BAND: [0.15, 0.36, 0.25, 0.2],
                GROOVE: [0.15, 3],
                // 柱角壓暗與每柱抖動壓低（冰原盲評 v1 兩位都說斷面讀成一根根柱子），跨柱的 MASS 加強
                CORNER: [0.15, 0.2],
                COLUMN_JITTER: 0.03,
                FACE: 0.35,
                FACE_ROUND: 0.6,
                MASS: [0.4, 0.3, 0.4],
                CAP_SHADOW: [0.3, 0.08],
            },
        },
        // 虛空（floor-material §11）：頂面是刻紋石板，大形交給色塊、石板圖樣降一階（v6 否決：反差蓋過字）；斷面是紫黑的岩層，柱感壓低（冰原盲評的教訓）
        VOID: {
            PAINT_SHADE: 0x2e2c5a, PAINT_LIGHT: 0x6e6898, PAINT_AMP: 1, PAINT_SCALE: 0.18, LEAF_AMP: 0, TEETH: [0.15, 4],
            DIRT: [0x6e6c90, 0.12, 0.1],
            RIM_DROP_FADE: 0.8,
            SIDE: {
                SOIL: [0x7c6cac, 0x6a5a92, 0x524476],
                SIDE_FLOOR: 0x262240,
                ZONES: { COURSE: 10, BLOCK: 10, STAGGER: 0, JOINT: 0, JOINT_H: 0, JOINT_V: 0, JITTER: 0, QUOIN_LIFT: 0, LIP: 0.1, LIP_SOFT: 0.012, LIP_WOBBLE: 0.04, LIP_STRENGTH: 1 },
                BAND: [0.22, 0.4, 0.3, 0.2],
                GROOVE: [0.2, 3],
                CORNER: [0.1, 0.2],
                COLUMN_JITTER: 0.02,
                FACE: 0.45,
                FACE_ROUND: 0.6,
                MASS: [0.45, 0.25, 0.5],
                CAP_SHADOW: [0.3, 0.08],
            },
        },
        // 熔岩（floor-material §12）：頂面是冷卻的岩殼，板子放大到跨格（群系表 patScale），色塊分出黑殼與暖殼兩種大形；
        // 斷面是玄武岩層，越往下越暖（受熔岩烤），柱感照冰原的低值
        MAGMA: {
            PAINT_SHADE: 0x302a30, PAINT_LIGHT: 0x5e4c48, PAINT_AMP: 1, PAINT_SCALE: 0.22, LEAF_AMP: 0, TEETH: [0.15, 4],
            MELT: { COVER: 0.1, FREQ: 0.16, COLOR: 0xe04a18, GLOW: 0.04, NET_GLOW: 0.28, NET_FREQ: 0.7, NET_WIDTH: 0.09, NET_SPEED: 0.12, CRUST_WIDTH: 0.06, CRUST_DARK: 0.55, FRESNEL: 0.35 },
            RIM_DROP_FADE: 0.8,
            SIDE: {
                SOIL: [0x5c4844, 0x4e3a36, 0x5c3426],
                SIDE_FLOOR: 0x2a1a1c,
                ZONES: { COURSE: 10, BLOCK: 10, STAGGER: 0, JOINT: 0, JOINT_H: 0, JOINT_V: 0, JITTER: 0, QUOIN_LIFT: 0, LIP: 0.08, LIP_SOFT: 0.012, LIP_WOBBLE: 0.04, LIP_STRENGTH: 1 },
                BAND: [0.2, 0.32, 0.35, 0.15],
                GROOVE: [0.2, 3],
                CORNER: [0.15, 0.2],
                COLUMN_JITTER: 0.03,
                FACE: 0.35,
                FACE_ROUND: 0.6,
                MASS: [0.4, 0.3, 0.4],
                CAP_SHADOW: [0.3, 0.08],
            },
        },
    } as Readonly<Partial<Record<TerrainAmbienceBiome, R3dFloorMaterial>>>,
} as const;

/**
 * 崖壁與地面的起伏（TerrainShading 的 RELIEF）：不加面，用程序高度場改法線，主光照得出岩塊、裂縫與層理。
 * WIDTH、HEIGHT：一塊岩石的寬與一層的厚（場景單位）；DEPTH：凹凸多深；ROUGH：石面細碎的起伏；JOINT：縫的寬；
 * TONE：塊與塊的明暗差；GROUND：頂面緩坡的起伏。
 */
export interface R3dRelief { readonly WIDTH: number; readonly HEIGHT: number; readonly DEPTH: number; readonly ROUGH: number; readonly JOINT: number; readonly TONE: number; readonly GROUND: number }
export const R3D_RELIEF: Record<SceneTheme['textureType'], R3dRelief> = {
    // 泥岩：寬扁、層理明顯
    FOREST: { WIDTH: 0.72, HEIGHT: 0.34, DEPTH: 0.085, ROUGH: 0.05, JOINT: 0.05, TONE: 0.2, GROUND: 0.05 },
    // 砂岩：很薄的層、少直縫
    DESERT: { WIDTH: 1.5, HEIGHT: 0.2, DEPTH: 0.07, ROUGH: 0.03, JOINT: 0.035, TONE: 0.16, GROUND: 0.045 },
    // 冰崖：大塊、面平
    ICE: { WIDTH: 0.62, HEIGHT: 0.85, DEPTH: 0.1, ROUGH: 0.02, JOINT: 0.05, TONE: 0.16, GROUND: 0.035 },
    // 玄武岩：直立的柱節理
    MAGMA: { WIDTH: 0.34, HEIGHT: 1.1, DEPTH: 0.11, ROUGH: 0.05, JOINT: 0.045, TONE: 0.22, GROUND: 0.06 },
    // 虛空：切割過的大石塊
    VOID: { WIDTH: 0.8, HEIGHT: 0.6, DEPTH: 0.07, ROUGH: 0.02, JOINT: 0.04, TONE: 0.18, GROUND: 0.03 },
};

/**
 * 差一層的地方長出的斜坡（tileRamp）。RISE_*：鄰格高出多少才長（場景單位，一層＝0.577；平地漂浮差 ≤ 0.14、兩層 1.155 都不長）；
 * REACH：往格心伸多遠；TOP：坡頂到牆頂的比例；CURVE：坡面的凹度；LOWER：鄰格低多少算崖邊，坡在離它 LIP 以內收掉；SINK：沒有坡的地方埋進地面多深。
 */
export const R3D_RAMP = {
    RISE_MIN: 0.36, RISE_MAX: 0.8, LOWER: 0.25,
    REACH: 0.36, TOP: 0.99, CURVE: 1.05,
    /** 坡面上的格線：從離邊多近（內切半徑的比例）開始、往格線色拉多少 */
    LINE_FROM: 0.935, LINE_SOFT: 0.015, LINE: 1, LIP: 0.42, SINK: 0.02,
    SUBDIVISIONS: 6,
} as const;

export const R3D_TILE = {
    /** 頂面往內縮到這個比例，外圈是一圈往下斜的倒角，當格線（顏色在群系表的 tileRim） */
    TOP_INSET: 0.94,
    /** 倒角外緣比頂面低多少（場景單位） */
    RIM_DROP: 0.05,
    /**
     * 頂面邊緣的頂點色（中心是 1）。原 0.84（每格中間亮、邊上暗）；2026-12-10 使用者核可地板開案書 §9 第 7 條歸零：
     * 逐格的枕頭式明暗和跨格大明暗相反，頂面的變化改由地板材質的大形負責（R3D_FLOOR_MATERIAL）
     */
    TOP_EDGE_SHADE: 1,
    /**
     * 側面的頂點色：越往下越暗（烘進頂點的接觸遮蔽；柱底融進暗色的背景）。底部原 0.3，
     * 2026-12-10 地板開案書 §9 第 7 條大幅降壓暗：每根柱子各自的漸層讓斷面碎成一格一格
     */
    SIDE_TOP_SHADE: 0.95,
    SIDE_BOTTOM_SHADE: 0.7,
    /** 柱子在高度 0 以下再往下延伸多深（場景單位） */
    BASE_DEPTH: 2.4,
    /** 每格亮度雜訊的種子（engine/math/hash 的 floatXorHash2） */
    TOP_JITTER_SEED: 4177,
    /**
     * 島底收成鐘形（last-mile 包 6、fft-anchor 包 5）：柱深在 BASE_DEPTH 之外再加
     * BELL_DEPTH × (1 − (格心離戰場中心 ÷ 戰場半徑)^BELL_POWER) × (1 − BELL_JITTER × 每格雜湊)，
     * 中央最深、外圈趨近 0，島底成一層層往下收的岩錐。戰場中心與半徑＝TerrainMesh.measure。?bell=0 關。
     */
    BELL_QUERY_KEY: 'bell',
    BELL_DEPTH: 6,
    BELL_POWER: 1,
    BELL_JITTER: 0.35,
    BELL_SEED: 9157,
    /** instance 緩衝一次配幾根的倍數（格數變多時整批重建，不逐根長） */
    CAPACITY_STEP: 64,
    /**
     * 側面的地層色帶（engine/render3d/scene/terrain/TerrainShading）：從格線外緣往下算，第一層到哪、第二層到哪（場景單位）。
     * 三層的顏色在群系表（tileSide、tileSideMid、tileSideLow）；交界每根柱子各抖動 ±STRATA_JITTER。
     */
    STRATA_ENDS: [0.7, 1.7],
    STRATA_JITTER: 0.25,
    /** 層與層交界的柔邊半寬（場景單位） */
    STRATA_SOFT: 0.06,
    /** 兩個交界的抖動各用 STRATA_SEED、STRATA_SEED + 1（floatXorHash2 的種子） */
    STRATA_SEED: 6131,
    /** 格與格之間的暗縫：側面最上緣的壓暗強度（0～1）與它往下延伸多深（場景單位） */
    SEAM_SIDE: 0.5,
    SEAM_SIDE_DEPTH: 0.12,
    /** 暗縫在格線（倒角）外側：從倒角寬度的這個比例往外開始壓暗，到外緣壓到 SEAM_RIM（0～1）；不超過格線亮邊本身 */
    SEAM_RIM_FROM: 0.55,
    SEAM_RIM: 0.7,
    /** 第二材質斑塊邊緣的柔邊半寬（雜訊值，0～0.5）、石縫的頻率（每場景單位）、線寬（Voronoi 距離差）與壓暗量（0～1） */
    TOP2_SOFT: 0.05,
    TOP2_JOINT_SCALE: 2.2,
    TOP2_JOINT_WIDTH: 0.07,
    TOP2_JOINT_DARK: 0.35,
    /** 側面岩層橫紋：間距、半線寬、沿水平方向的起伏幅度（場景單位） */
    STRATA_LINE_STEP: 0.32,
    STRATA_LINE_WIDTH: 0.012,
    STRATA_LINE_WOBBLE: 0.08,
    /** 頂面細粒（群系表 patGrain）的頻率＝圖樣尺度（patScale）乘這個倍數 */
    PATTERN_GRAIN_RATIO: 5,
    /** 頂面圖樣的裂紋線寬（Voronoi 最近兩個格點距離差，格點間距為 1）與它的平均覆蓋（用來把圖樣置中，整體亮度不跟著幅度跑） */
    PATTERN_CRACK_WIDTH: 0.12,
    PATTERN_CRACK_MEAN: 0.2,
    /** 側面保底亮度（群系表 sideFloor）往柱底淡出的距離（場景單位，從柱底往上算）：最深的黑留給柱底，融進背景 */
    SIDE_FLOOR_FADE: 0.7,
    /** 階緣霜（群系表 frostSide）：側面最上緣往下的霜帶深度（場景單位）；帶內由頂緣的滿值線性退到 0 */
    FROST_SIDE_DEPTH: 0.22,
    /** 頂面霜斑（群系表 frostPatch）：斑塊頻率（每場景單位幾個週期，要比圖樣尺度低很多＝大塊）與取樣的起止門檻（低於起點 0、高於止點 1，所以是稀疏的斑） */
    FROST_PATCH_SCALE: 0.3,
    FROST_PATCH_FROM: 0.62,
    FROST_PATCH_TO: 0.78,
    /**
     * 鄰格落差效果（TerrainMesh aDropA/aDropB、TerrainShading）：
     * - CLIFF_DROP_MIN／FULL：開始出現效果與達到滿強度的落差高度（場景單位；平地漂浮差 ≤ 0.14 不觸發，1 階＝0.577、2 階＝1.155）。
     * - CLIFF_VOID_DROP：邊界無鄰格方向填入的虛空落差值（場景單位；遠大於柱深，頂面吃滿落差、側面不出現懸空崖腳暗部）。
     * - FROST_LIP_*：冰原頂面崖唇霜（群系表 frostLip）往格心淡出的起點（邊接近度 0～1，0＝格心、1＝頂面邊緣）與世界座標雜訊擾動（讓霜線有自然起伏）。
     * - CLIFF_LIP_FROM：全地形頂面崖邊亮邊（群系表 cliffLip）的起始邊接近度（0～1）。
     * - CLIFF_FOOT_DEPTH：側面崖腳接觸暗部（群系表 cliffAo）從較低鄰格頂面往上延伸的帶高（場景單位）。
     * - CLIFF_TOP_AO_FROM：頂面緊貼較高鄰格牆腳處的接觸暗部（群系表 cliffAo）起始邊接近度（0～1）。
     */
    CLIFF_DROP_MIN: 0.18,
    CLIFF_DROP_FULL: 0.95,
    CLIFF_VOID_DROP: 100,
    FROST_LIP_FROM: 0.45,
    FROST_LIP_NOISE_SCALE: 2.2,
    FROST_LIP_NOISE_AMP: 0.24,
    CLIFF_LIP_FROM: 0.78,
    CLIFF_FOOT_DEPTH: 0.36,
    CLIFF_TOP_AO_FROM: 0.76,
    /** 裂紋發光（群系表 crackGlow）：發光區（裂紋的中線）的寬度是裂紋線寬 PATTERN_CRACK_WIDTH 的這個比例 */
    CRACK_CORE_RATIO: 0.45,
} as const;

/** 一個障礙物造形：模型檔（R3D_OBSTACLE.DIR 之下）、立起來在 2D 畫面上的高度（世界像素，和舊精靈同一把尺）、底色 */
/** paint＝保留模型檔自己的顏色（頂點色 × 材質色；樹幹與樹葉不同色），color 再乘上去當整體色調；不寫＝整個造形只用 color 一色 */
/** spread＝水平半寬可以到格寬限制（R3D_OBSTACLE.FIT）的幾倍：樹冠在單位頭上、可以伸出格外，岩石不寫（＝1，不出格） */
/** chroma：paint 造形載入時把頂點色的彩度乘上它（0＝灰、1＝照原色；last-mile 包 3，森林的樹是全圖最豔的綠） */
/** baked：明暗已烘在頂點色裡（TreeGen 的樹，tools/assets/scenery/bake_trees.mjs）：不算 N·L，直射光改成底色 × 主光色 × R3D_OBSTACLE.BAKED_LIGHT */
export interface R3dObstacleShape { file: string; heightPx: number; color: number; paint?: true; spread?: number; chroma?: number; baked?: true }
/** 一種障礙物（SceneTheme.obstacleStyle）在四種結構角色下各用哪些造形 */
export interface R3dObstacleSpec {
    roles: Record<'GATE' | 'RIDGE' | 'CLUMP' | 'LONE', readonly R3dObstacleShape[]>;
    /** 半埋與傾斜的程度（乘在 R3D_OBSTACLE.SINK 與傾斜角上）：不寫＝1（岩石、殘柱）；樹要看得到樹幹、近乎直立，給小值 */
    settle?: number;
    /** 相鄰兩格都是障礙物時，中間補的連接件（殘牆、樹叢、冰脊…），讀成一整片；模型沿 x 軸，長度＝兩格中心的距離 */
    link?: R3dObstacleShape;
}
/** 樹冠可以伸到格寬上限的幾倍：再大，前緣會蓋到站在樹前那一格的單位（r3d:xray-check 的 BEHIND） */
const TREE_SPREAD = 1.6;
/** tools/assets/scenery/make_scenery.py 產的模型：顏色畫在頂點上。LEAFY＝樹（明暗已畫好，不算每片葉子的受光） */
const SCENERY = (name: string, heightPx: number, spread = 1): R3dObstacleShape => ({ file: `sc_${name}.glb`, heightPx, color: 0xffffff, paint: true, spread });
const LEAFY = (name: string, heightPx: number): R3dObstacleShape => ({ ...SCENERY(name, heightPx, TREE_SPREAD), baked: true });
/** 楓樹壓暗一階：全圖最豔的一棵，不搶單位，也讓樹後的藍色剪影比它亮 */
const MAPLE = (heightPx: number): R3dObstacleShape => ({ ...LEAFY('maple', heightPx), color: 0xd8d0c8 });

/** 沙漠障礙物的兩種底色：岩石（取地塊側面 tileSide 那一族的低彩度色再亮一階：模型會再吃暖色主光，照舊精靈的砂岩色會變成橘紅）、遺跡的石材（偏灰、較亮，和岩石分得開） */
const SANDSTONE_ROCK = 0x7a6f5c;
const SANDSTONE_RUIN = 0x8c8676;
/** 流沙的顏色：比地塊頂面的沙亮一階（會流動的細沙），芯再暗一點當它的影子面 */
const SAND_FLOW = 0xd8c08f;
const SAND_FLOW_CORE = 0xa88a5c;
/** 沙漠佈景岩台的頂面：比岩色暗、偏地面的土色 */
const SANDSTONE_FOOT = 0x5e5c44;
/** paint 造形的整體色調：白＝照模型檔原色 */
const SOURCE_TONE = 0xffffff;
/** 模型腳印半徑上限（格外接圓半徑的比例；和舊精靈岩石的 fit 同值） */
const OBSTACLE_FIT = 0.86;
/** 樹的半埋與傾斜只有岩石的這個比例（要看得到樹幹、近乎直立） */
const TREE_SETTLE = 0.25;
/** 冰晶只沉一半、歪一半（碎晶本來就是斜的） */
const ICE_SETTLE = 0.5;
/** 黑曜柱與虛空石碑不沉不歪：發光的熔岩底帶、符文基座都在最底下，埋進去就看不到；石碑的晶體是懸浮的 */
const GLOW_BASE_SETTLE = 0;
/**
 * 障礙物真模型（scene-design S3；使用者 2026-12-07 同意預設開，?obst3d=0 關＝照舊走畫家橋的精靈）。
 * MODELS 沒列的障礙物種類照舊走精靈；列了的在模型載好之後由 ObstacleLayer 畫、畫家橋略過。
 * 造形依結構角色挑（engine/render3d/scene/obstacles/obstacleRole.ts）：GATE 貼路的門柱、RIDGE 崖頂的殘牆、CLUMP 成團的岩堆、LONE 孤立的碑。
 * 模型來源：石、冰、玄武岩、石碑與連接件由 tools/assets/scenery/make_scenery.py 產；樹由 bake_trees.mjs 用 TreeGen（MIT）烘（ADR 0063）。
 */
export const R3D_OBSTACLE = {
    QUERY_KEY: 'obst3d',
    DIR: 'assets/obstacles3d/',
    /** 往相鄰格的落差達到幾層才算站在崖頂 */
    RIDGE_DROP_TIERS: 2,
    /** 模型腳印半徑上限（格外接圓半徑的比例；和舊精靈的 fit 同值） */
    FIT: OBSTACLE_FIT,
    /** 朝向的一步（弧度）：六角格的 60 度 */
    TURN_STEP_RAD: Math.PI / 3,
    /** 樹的葉片圖集（bake_trees.mjs）：挖空門檻、隨風晃動的幅度（樹高的比例）與快慢（rad/s） */
    LEAVES: { FILE: 'leaves.webp', CUT: 0.38, SWAY: 0.012, SWAY_RATE: 1.6, ANISOTROPY: 4 },
    /** 連接件：高低差幾層以內才接；長度比兩格中心的距離長多少（兩端埋進障礙物裡） */
    LINK: { MAX_TIERS: 1.2, OVERLAP: 1.25 },
    /** 每格固定的翻面雜湊種子（engine/math/hash 的 floatXorHash2） */
    FLIP_SEED: 9173,
    /** 模型貼地的暗部：最底的頂點亮度乘這個值，往上到 FOOT_FADE（模型高度的比例）回到 1 */
    /** 半埋：模型往下沉多少（模型高度的比例），底部埋進地裡 */
    SINK: 0.16,
    /** 傾斜：每格固定、繞格心往某個方向歪，角度在這兩個弧度之間（約 5～12 度）；方向與角度取自每格雜湊（FLIP_SEED 往後兩個種子） */
    TILT_MIN_RAD: 0.09,
    TILT_MAX_RAD: 0.21,
    FOOT_SHADE: 0.5,
    FOOT_FADE: 0.3,
    /** 發光部位（模型檔的 _GLOW）的自發光＝該處底色 × _GLOW × 這個倍率；不吃光照，暗場景裡也亮 */
    GLOW_STRENGTH: 0.6,
    /**
     * baked 造形（明暗烘在頂點色，造形標 baked）的直射光：當作 N·L＝這個值，不看面法線。TreeGen 的葉片卡法線各朝各的，
     * 算 N·L 會碎成雜訊；完全不吃光又在夜景裡比單位亮（2026-12-17 對照板）。環境光照舊。
     */
    BAKED_LIGHT: 0.8,
    /**
     * baked 造形吃主光色相的比例（0＝只吃亮度、1＝照主光原色）：烘好的頂點色已經是畫好的顏色，
     * 森林的暖橘主光（R3D_BIOMES.FOREST.sunColor）全吃會把 TreeGen 的嫩綠推成芥末黃（2026-12-17 不吃光對照）
     */
    BAKED_HUE: 0.3,
    /**
     * baked 造形在影子裡還留多少直射光（0～1）：葉片卡補了反面，背光那半個樹冠整片落進自己的影子，全吃會接近全黑
     * （2026-12-17 冰原近景對照 ab_shadow_ICE）；單位、岩石落在樹上的影子照樣看得出來。
     */
    BAKED_SHADOW: 0.55,
    MODELS: {
        SANDSTONE: {
            settle: 0.35,
            link: SCENERY('link_wall', 46),
            roles: {
                GATE: [SCENERY('hoodoo2', 88, 1.15), SCENERY('mesa', 46, 1.1), SCENERY('hoodoo', 108, 1.15)],
                RIDGE: [SCENERY('hoodoo', 116, 1.2), SCENERY('mesa', 58, 1.25), SCENERY('hoodoo2', 92, 1.2)],
                CLUMP: [SCENERY('mesa', 62, 1.3), SCENERY('hoodoo', 104, 1.2), SCENERY('hoodoo2', 84, 1.2)],
                LONE: [LEAFY('acacia', 104), SCENERY('hoodoo', 112, 1.2), SCENERY('mesa', 54, 1.25)],
            },
        },
        TREE: {
            settle: TREE_SETTLE,
            link: LEAFY('link_hedge', 46),
            roles: {
                GATE: [LEAFY('birch', 158), SCENERY('boulder', 44, 1.15), MAPLE(112)],
                RIDGE: [LEAFY('pine', 158), LEAFY('spruce', 160), LEAFY('birch', 160)],
                CLUMP: [LEAFY('oak', 142), LEAFY('spruce', 166), LEAFY('birch', 152)],
                LONE: [MAPLE(122), LEAFY('oak', 146), LEAFY('pine', 156)],
            },
        },
        ICE_CRYSTAL: {
            settle: ICE_SETTLE,
            link: SCENERY('link_shards', 42),
            roles: {
                GATE: [SCENERY('crystal', 104, 1.2), SCENERY('iceberg', 58, 1.15), SCENERY('crystal2', 82, 1.2)],
                RIDGE: [SCENERY('crystal', 118, 1.25), SCENERY('crystal2', 92, 1.25), SCENERY('iceberg', 66, 1.2)],
                CLUMP: [SCENERY('crystal2', 88, 1.25), SCENERY('crystal', 108, 1.25), SCENERY('iceberg', 62, 1.25)],
                LONE: [LEAFY('snowspruce', 150), SCENERY('iceberg', 64, 1.25), SCENERY('crystal', 112, 1.25)],
            },
        },
        OBSIDIAN_PILLAR: {
            settle: GLOW_BASE_SETTLE,
            link: SCENERY('link_basalt', 40),
            roles: {
                GATE: [SCENERY('basalt', 92, 1.15), SCENERY('basalt2', 66, 1.15), SCENERY('basalt3', 116, 1.1)],
                RIDGE: [SCENERY('basalt3', 128, 1.2), SCENERY('basalt', 106, 1.2), SCENERY('basalt2', 74, 1.2)],
                CLUMP: [SCENERY('basalt2', 72, 1.25), SCENERY('basalt', 102, 1.2), SCENERY('basalt3', 120, 1.2)],
                LONE: [SCENERY('basalt', 104, 1.2), SCENERY('basalt3', 124, 1.2), SCENERY('basalt2', 72, 1.25)],
            },
        },
        WALL: {
            settle: GLOW_BASE_SETTLE,
            link: SCENERY('link_rune', 46),
            roles: {
                GATE: [SCENERY('monolith', 124, 1.1), SCENERY('voidrock', 50, 1.15), SCENERY('monolith2', 104, 1.1)],
                RIDGE: [SCENERY('monolith2', 116, 1.15), SCENERY('monolith', 132, 1.15), SCENERY('voidrock', 58, 1.2)],
                CLUMP: [SCENERY('voidrock', 56, 1.25), SCENERY('monolith', 126, 1.15), SCENERY('monolith2', 106, 1.15)],
                LONE: [LEAFY('voidtree', 118), SCENERY('monolith', 130, 1.15), SCENERY('voidrock', 56, 1.25)],
            },
        },
    } as Readonly<Record<string, R3dObstacleSpec>>,
} as const;

/** G1 地表小物件：小圖、尺寸與錨點讀圖集 manifest；擺放點、數量和變體從 TERRAIN_AMBIENCE 讀。 */
export const R3D_GROUND_DECOR = {
    QUERY_KEY: 'decor',
    /** 透明佇列最前，在淡出的單位與畫家橋之前。 */
    RENDER_ORDER: -1,
    LIFT_PX: 0.35,
    /** 片段不透明度低於這個值就丟掉（只丟看不見的；柔邊靠混色） */
    ALPHA_CUT: 0.02,
    /**
     * 小物件的亮度倍率（sRGB 上乘），沒列的地形是 1。只加亮不壓暗：
     * 地面與光本來就偏暗，再壓暗小物件會糊進地面（12-04 對照圖）。
     */
    GAIN: { VOID: 1.65 } as Readonly<Partial<Record<TerrainAmbienceBiome, number>>>,
    SURFACE: {
        SAND_CONTRAST: 1.5,
        ICE_SCRATCH_ALPHA: 0.18,
        ICE_SHEEN_ALPHA: 0.04,
        ICE_SHEEN_CENTER: 0.51,
        ICE_SHEEN_WIDTH_SCALE: 0.25,
        RUNE_CONTRAST: 1.4,
        MIN_AA_PX: 0.08,
    },
} as const;

/**
 * S1 群落與留白（scene-design §6）：這裡有登記的地形，每格放幾個由下面的分數決定，不看 TERRAIN_AMBIENCE 的 countByVariant。
 * 每格一個「佈景分數」＝雜湊雜訊 ＋ 崖腳 ＋ 鄰接障礙物 ＋ 路邊，取整數就是這格放幾個小物件（上限 MAX_COUNT）；
 * 中心留白（MAP_GENERATION.CLEAR_CENTER_RADIUS）、路格、障礙物格一律 0。
 * 崖腳＝有鄰格比這格高 R3D_OBSTACLE.RIDGE_DROP_TIERS 層以上（和障礙物的崖頂同一把尺）。
 * 沒登記的地形每個變體一套（groundDecorPlacements）。
 */
export interface R3dDecorScatter {
    /** 一格最多幾個；SLOT_SCALES 的長度要 ≥ 它 */
    MAX_COUNT: number;
    /** 第 i 個的縮放：第一個是主、後面越來越小（主從） */
    SLOT_SCALES: readonly number[];
    /** 雜訊的幅度（< 1：只靠雜訊的格永遠是 0，平地因此安靜） */
    NOISE: number;
    NOISE_SEED: number;
    /** 有鄰格是崖的加分 */
    CLIFF_FOOT: number;
    /** 每個相鄰障礙物的加分，最多數到 OBSTACLE_CAP 個 */
    OBSTACLE: number;
    OBSTACLE_CAP: number;
    /** 貼著路的加分（路格本身是 0） */
    ROAD_EDGE: number;
}

export const R3D_DECOR_SCATTER: Readonly<Partial<Record<TerrainAmbienceBiome, R3dDecorScatter>>> = {
    DESERT: {
        MAX_COUNT: 3,
        SLOT_SCALES: [1.5, 1, 0.75],
        NOISE: 0.8,
        NOISE_SEED: 0x5c1,
        CLIFF_FOOT: 1.4,
        OBSTACLE: 0.8,
        OBSTACLE_CAP: 2,
        ROAD_EDGE: 0.5,
    },
};

/** 地被層的一種東西（last-mile 4a 第三版） */
export interface R3dCoverSpecies {
    /** 正對鏡頭的植物卡（tools/assets/scenery/bake_cover.mjs）：不轉向，只左右翻 */
    face?: true;
    /** 模型：public/assets/cover3d/cover.glb 的節點名（tools/assets/bake_ground_cover.py 的 MODELS） */
    model: string;
    /** 立起來的高度（世界像素，螢幕上往上）；模型載入時正規化成高 1 */
    height: number;
    /** 抽到這一種的相對權重（同地形加總後成比例） */
    weight: number;
    /** 頂點色（原檔 AO × 烘進去的色）先往同亮度的灰拉到這個比例，再乘 tint（sRGB）；貼圖顏色也會被 tint 乘到 */
    chroma: number;
    tint: number;
    /** 亮度倍率（tint 只能壓暗；草要比地面亮一階） */
    gain?: number;
    /** 風搖：頂端水平擺動＝這個值 × 高度（0＝不搖） */
    sway: number;
    /** 整株的自發光（× 底色）；不寫＝0 */
    glow?: number;
    /** 只長在外圈（離中心 ≥ OUTER_RING 格）或崖腳；其他格改抽 fallback 那一種 */
    outer?: true;
    /** 中央戰鬥區（離中心 < CLEAR_CENTER_RADIUS）也長，縮成 CENTER_SCALE 倍；不寫＝中央不長 */
    center?: true;
    /** 內圈（離中心 < R3D_GROUND_COVER.OUTER_RING 格）權重再乘這個值；不寫＝1。亮色小物在戰場內圈稀、外圈密（包 8 盲評：地被是背景） */
    inner?: number;
    /** 成簇：另一層雜訊（種子＝這個值）高的地方權重放大到 CLUSTER_GAIN 倍、低的地方縮到 CLUSTER_FLOOR 倍 */
    cluster?: number;
    /** 成簇雜訊的波長（× 六角半徑）；不寫＝R3D_GROUND_COVER.CLUSTER_PATCH。越小、簇越小越分散 */
    clusterPatch?: number;
    /** 水平方向再放大幾倍（貼地的雪被：寬遠大於高） */
    widen?: number;
    /** 只長在崖腳與障礙物鄰格，而且每格最多一個 */
    edgeOnly?: true;
}

/** 一個地形的地被層 */
export interface R3dCoverBiome {
    species: readonly R3dCoverSpecies[];
    /** outer 的種類在內圈換成哪一種（species 的索引） */
    fallback: number;
    /** 草甸雜訊的波長（× 六角半徑）：越大、一片越大 */
    PATCH: number;
    /** 雜訊高過這個值算草甸（SOFT＝過渡帶半寬） */
    MEADOW: number;
    SOFT: number;
    /** 露土的地方每個候選點留下的機率 */
    BARE_KEEP: number;
    SEED: number;
    /** 中央戰鬥區（MAP_GENERATION.CLEAR_CENTER_RADIUS 內）候選點留下的比例；不寫＝1 */
    CENTER_KEEP?: number;
    /** 障礙物鄰格的草甸加分；不寫＝R3D_GROUND_COVER.OBSTACLE_MEADOW。沙漠給負值：岩柱腳邊留白，柱子才從地面分得出來 */
    OBSTACLE_MEADOW?: number;
    /** 草滿的格頂面乘這個色（線性 RGB；按草量從白內插）：地面往草色靠，草與地連成一片 */
    GROUND_TINT: readonly [number, number, number];
}

/**
 * 地被層（last-mile 4a 第三版，engine/render3d/scene/terrain/GroundCover.ts）：Quaternius Stylized Nature（CC0）的草、三葉草、蕨、花、菇、卵石，
 * 每種一個 InstancedMesh、共用一支帶圖集的材質（葉卡 alphaTest）。
 * 每格在整個六角裡撒 CANDIDATES 個候選點，世界座標的低頻雜訊決定哪裡是草甸（成片、可以跨格線），崖邊往內縮。
 * 受影不投影；寫深度、不畫在單位上（同精靈小物件的模板）；單位腳下壓扁。草甸格的頂面往草色靠、格線淡化。
 */
export const R3D_GROUND_COVER = {
    /** ?cover=0 關掉地被層（回到小物件精靈） */
    QUERY_KEY: 'cover',
    DIR: 'assets/cover3d/',
    MODEL_FILE: 'cover.glb',
    /** 葉卡透明度低於這個值丟掉（bake_ground_cover.py 的 ALPHA_EDGE ÷ 255 同一把尺） */
    ALPHA_TEST: 0.5,
    /** 根部亮度（尖端 1，依高度線性） */
    ROOT_SHADE: 0.5,
    /** 載入時法線加上這麼多的 +Y 再正規化（葉卡和地面同受光，不會一片亮一片黑） */
    NORMAL_UP: 1.2,
    /** 每格的候選點數（草甸中心幾乎全留，所以就是每格上限） */
    CANDIDATES: 28,
    /** 往下落差（世界像素）超過這個值的邊算崖邊：那一側的點往格心縮到 EDGE_INSET 倍 */
    EDGE_DROP_PX: 4,
    EDGE_INSET: 0.62,
    /** 每個實例的縮放範圍與顏色抖動（明度 ±、冷暖 ±：紅藍反向） */
    SCALE_MIN: 0.6,
    SCALE_MAX: 1.4,
    LIGHT_JITTER: 0.08,
    HUE_JITTER: 0.025,
    /** 中央戰鬥區（MAP_GENERATION.CLEAR_CENTER_RADIUS 內）的東西縮成這個倍數（不高過腳踝） */
    CENTER_SCALE: 0.55,
    /** 露土集中在崖腳、路邊、戰鬥中心：這些格的草甸雜訊先減掉這些量（0～1 的雜訊尺度） */
    BARE_CLIFF: 0.3,
    BARE_ROAD: 0.2,
    BARE_CENTER: 0.08,
    /** 障礙物（樹、岩）鄰格：草甸雜訊加這個量（每個鄰接障礙物，上限 OBSTACLE_CAP 個），outer 種類權重 × OBSTACLE_TALL_GAIN 且不受外圈限制 */
    OBSTACLE_MEADOW: 0.15,
    OBSTACLE_CAP: 2,
    OBSTACLE_TALL_GAIN: 3,
    /** 記憶體受限裝置（RenderQuality.isMemoryConstrainedDevice）每隔幾個候選點取一個（2＝數量減半） */
    CONSTRAINED_STRIDE: 2,
    /** 外圈從離中心幾格起算（outer 的種類） */
    OUTER_RING: 3,
    CLUSTER_GAIN: 2.6,
    CLUSTER_FLOOR: 0.25,
    /** 成簇雜訊從這個值開始放大、到這個值放滿 */
    CLUSTER_EDGE: [0.5, 0.7] as const,
    /** 成簇雜訊的波長（× 六角半徑） */
    CLUSTER_PATCH: 1.6,
    /** 草滿的格，格線（倒角壓暗）只剩 1 − RIM_FADE（按草量內插）：草地上格線退到背景，露土處照舊。
     *  戰場內圈（R3D_MOOD_GLOW_FALL 的 FROM 以內）改用 RIM_FADE_CENTER，到 TO 漸回 RIM_FADE：外圈草地安靜、內圈格線留給玩法 */
    RIM_FADE: 0.35,
    RIM_FADE_CENTER: 0.1,
    /** 風：擺動頻率（弧度／秒）、沿世界位置的相位變化（弧度／場景單位）、方向（場景 xz，單位向量） */
    WIND_FREQ: 1.6,
    WIND_PHASE: 0.9,
    WIND_DIR: [0.8, 0.6] as const,
    /** 風的幅度倍率：乘在每一種的 sway 上（使用者 12-15：原本草尖只擺 2～3 px 看不出來，加大到一眼看得出） */
    WIND_GAIN: 2,
    /** 單位腳點（UnitPools 收的那一份，最多 R3D_UNIT_POOLS.MAX 個）在這個半徑內（× HEX_SIZE）的小物件壓扁到 SQUASH 倍高；SQUASH_SOFT＝過渡帶寬（× HEX_SIZE） */
    SQUASH_RADIUS: 0.85,
    SQUASH_SOFT: 0.3,
    SQUASH: 0.25,
    /** 單位腳下（同一個壓扁權重）的地被亮度與自發光壓到這個倍數：圈與格線浮上來 */
    UNDER_UNIT_DIM: 0.5,
    BIOMES: {
        FOREST: {
            species: [
                { model: 'meadow', height: 12, weight: 0.5, chroma: 1, tint: 0xb4dc6a, gain: 0.95, sway: 0.18, face: true, center: true },
                { model: 'fescue', height: 16, weight: 0.035, chroma: 1, tint: 0xe4f0b0, gain: 0.62, sway: 0.16, face: true, outer: true },
                { model: 'clover', height: 7, weight: 0.12, chroma: 1, tint: 0xffffff, gain: 0.85, sway: 0.06, face: true, center: true },
                { model: 'daisy', height: 13, weight: 0.05, chroma: 1, tint: 0xffffff, gain: 0.72, sway: 0.12, face: true, center: true, cluster: 0x6f1 },
                { model: 'bluebell', height: 12, weight: 0.045, chroma: 1, tint: 0xffffff, gain: 0.95, sway: 0.1, face: true, cluster: 0x6f3 },
                { model: 'poppy', height: 14, weight: 0.022, chroma: 1, tint: 0xffffff, gain: 0.8, sway: 0.12, face: true, outer: true, cluster: 0x6f5 },
                { model: 'swordfern', height: 14, weight: 0.1, chroma: 1, tint: 0xdcf0a8, gain: 1.15, sway: 0.08, face: true, outer: true },
                { model: 'ladyfern', height: 15, weight: 0.07, chroma: 1, tint: 0xdcf0a8, gain: 1.15, sway: 0.08, face: true, outer: true },
                { model: 'bilberry', height: 13, weight: 0.03, chroma: 1, tint: 0xffffff, gain: 1.1, sway: 0.03, face: true, outer: true },
                { model: 'agaric', height: 9, weight: 0.025, chroma: 1, tint: 0xffffff, gain: 1.15, sway: 0, face: true, cluster: 0x6f2 },
                { model: 'pebble_a', height: 4, weight: 0.02, chroma: 0.2, tint: 0xd4dcec, gain: 1.5, sway: 0, center: true },
            ],
            fallback: 0,
            PATCH: 3.2,
            MEADOW: 0.45,
            SOFT: 0.12,
            BARE_KEEP: 0.08,
            SEED: 0x4c0,
            CENTER_KEEP: 0.6,
            GROUND_TINT: [0.78, 0.98, 0.5],
        },
        // 沙漠：乾草叢、矮灌木、仙人掌、沙色碎石（頂面往乾草色靠）
        DESERT: {
            species: [
                { model: 'ricegrass', height: 12, weight: 0.3, chroma: 1, tint: 0xf0d890, gain: 0.62, sway: 0.14, face: true, center: true },
                { model: 'feathergrass', height: 14, weight: 0.05, chroma: 1, tint: 0xf4d8a0, gain: 0.6, sway: 0.16, face: true, outer: true },
                { model: 'sagebrush', height: 13, weight: 0.07, chroma: 1, tint: 0xffffff, gain: 0.8, sway: 0.04, face: true },
                { model: 'brittlebush', height: 14, weight: 0.035, chroma: 1, tint: 0xffffff, gain: 0.75, sway: 0.04, face: true, outer: true },
                { model: 'barrel', height: 11, weight: 0.045, chroma: 1, tint: 0xffffff, gain: 0.85, sway: 0, face: true, outer: true, cluster: 0x7d1 },
                { model: 'pricklypear', height: 17, weight: 0.04, chroma: 1, tint: 0xffffff, gain: 0.9, sway: 0, face: true, outer: true, cluster: 0x7d2 },
                { model: 'agave', height: 17, weight: 0.045, chroma: 1, tint: 0xffffff, gain: 0.8, sway: 0.02, face: true, outer: true },
                { model: 'stone_round', height: 5, weight: 0.13, chroma: 0.3, tint: 0xf0d8b0, sway: 0, center: true },
                { model: 'pebble_a', height: 4, weight: 0.08, chroma: 0.3, tint: 0xf0dcc0, gain: 1.4, sway: 0, center: true },
            ],
            fallback: 0,
            PATCH: 3.2,
            MEADOW: 0.5,
            SOFT: 0.12,
            BARE_KEEP: 0.06,
            SEED: 0x4d1,
            OBSTACLE_MEADOW: -0.3,
            CENTER_KEEP: 0.6,
            GROUND_TINT: [1.0, 0.95, 0.82],
        },
        // 冰原：霜草、冰晶芽、冰晶簇、雪堆（頂面往霜白靠）
        ICE: {
            species: [
                { model: 'bluefescue', height: 11, weight: 0.26, chroma: 0.6, tint: 0xbcd4f4, gain: 0.85, sway: 0.12, face: true, center: true },
                { model: 'cottongrass', height: 13, weight: 0.05, chroma: 1, tint: 0xbcd4f4, gain: 0.72, sway: 0.14, face: true, cluster: 0x7e3 },
                { model: 'avens', height: 9, weight: 0.04, chroma: 1, tint: 0xbcd4f4, gain: 0.75, sway: 0.06, face: true, cluster: 0x7e2 },
                { model: 'lichen', height: 8, weight: 0.07, chroma: 1, tint: 0xbcd4f4, gain: 0.65, sway: 0, face: true, center: true },
                { model: 'heather', height: 11, weight: 0.05, chroma: 0.35, tint: 0xbcd4f4, gain: 0.8, sway: 0.03, face: true, outer: true },
                { model: 'stone_flat', height: 1.5, weight: 0.14, chroma: 0, tint: 0xc4d0e4, gain: 0.9, sway: 0, widen: 3.5, edgeOnly: true },
                { model: 'crystal_bud', height: 8, weight: 0.05, chroma: 0.7, tint: 0xa8dcff, gain: 0.75, sway: 0, glow: 0.1, inner: 0.5, cluster: 0x7e1 },
                { model: 'crystal', height: 15, weight: 0.03, chroma: 0.7, tint: 0x98d0ff, gain: 0.75, sway: 0, glow: 0.1, outer: true, cluster: 0x7e1 },
            ],
            fallback: 0,
            PATCH: 3.2,
            MEADOW: 0.68,
            SOFT: 0.12,
            BARE_KEEP: 0.04,
            SEED: 0x4e1,
            GROUND_TINT: [0.96, 1.0, 1.06],
        },
        // 熔岩：焦枝、餘燼石（發光）、黑曜碎片、焦草（頂面往焦黑靠）
        MAGMA: {
            species: [
                { model: 'bloodgrass', height: 12, weight: 0.13, chroma: 1, tint: 0xffffff, gain: 0.6, sway: 0.12, face: true, glow: 0.05 },
                { model: 'charbrush', height: 13, weight: 0.03, chroma: 0.25, tint: 0x9a7060, gain: 0.6, sway: 0.03, face: true, outer: true },
                { model: 'fireweed', height: 15, weight: 0.02, chroma: 1, tint: 0xffa070, gain: 0.6, sway: 0.1, face: true, outer: true, cluster: 0x7f4 },
                { model: 'twig', height: 9, weight: 0.1, chroma: 0.2, tint: 0x4a3830, gain: 0.8, sway: 0 },
                { model: 'pebble_a', height: 3, weight: 0.07, chroma: 1, tint: 0xff8a40, gain: 1.1, sway: 0, glow: 0.6, center: true },
                { model: 'crystal_bud', height: 8, weight: 0.12, chroma: 0.5, tint: 0x40304c, gain: 0.9, sway: 0, cluster: 0x7f2 },
                { model: 'stone_round', height: 5, weight: 0.14, chroma: 0.2, tint: 0x5c5250, sway: 0, center: true },
            ],
            fallback: 0,
            PATCH: 3.2,
            MEADOW: 0.5,
            SOFT: 0.12,
            BARE_KEEP: 0.06,
            SEED: 0x4f1,
            GROUND_TINT: [0.78, 0.7, 0.66],
        },
        // 虛空：發光菌、符文碎片、晶芽、暗紫細草（頂面往紫靠）
        VOID: {
            species: [
                { model: 'muhly', height: 14, weight: 0.14, chroma: 1, tint: 0x9a90ff, gain: 0.55, sway: 0.14, face: true, center: true, glow: 0.03 },
                { model: 'coralfungus', height: 11, weight: 0.05, chroma: 1, tint: 0xd8b0ff, gain: 0.7, sway: 0, face: true, glow: 0.22, cluster: 0x801 },
                { model: 'deceiver', height: 10, weight: 0.04, chroma: 1, tint: 0xffffff, gain: 0.75, sway: 0, face: true, glow: 0.2, inner: 0.5, cluster: 0x803 },
                { model: 'paintedfern', height: 13, weight: 0.1, chroma: 1, tint: 0xa0b0ff, gain: 0.75, sway: 0.06, face: true, outer: true },
                { model: 'stone_flat', height: 3, weight: 0.06, chroma: 0.1, tint: 0x4c5078, sway: 0, glow: 0.04, center: true },
                { model: 'crystal_bud', height: 8, weight: 0.03, chroma: 0.4, tint: 0xa088d8, gain: 0.7, sway: 0, glow: 0.12, inner: 0.3, cluster: 0x802 },
                { model: 'crystal', height: 14, weight: 0.03, chroma: 0.6, tint: 0xb080ff, gain: 0.8, sway: 0, glow: 0.15, outer: true, cluster: 0x802 },
            ],
            fallback: 0,
            PATCH: 3.2,
            MEADOW: 0.7,
            SOFT: 0.12,
            BARE_KEEP: 0.04,
            SEED: 0x501,
            CENTER_KEEP: 0.25,
            GROUND_TINT: [0.86, 0.88, 0.98],
        },
    } as Readonly<Partial<Record<TerrainAmbienceBiome, R3dCoverBiome>>>,
} as const;

/**
 * S4 島緣佈景的一塊（engine/render3d/scene/setdress）：用障礙物同一批模型檔拼，座標是地標自己的三個軸（世界像素）。
 * a＝畫面的左右（往右為正）、o＝前後（往畫面深處為正）、u＝離地標地面的高度（往上為正）：柱廊因此永遠正面對鏡頭。
 * h＝這一塊立起來的高度；half＝水平半寬［左右, 前後］，不寫＝照模型原比例；
 * flip＝上下顛倒（岩塊倒過來當往下收尖的岩台，u 是它的頂）；turn＝繞直立軸再轉幾弧度；lean＝往前後歪幾弧度。
 */
export interface R3dSetDressPiece {
    file: string;
    color: number;
    a: number;
    o: number;
    u: number;
    h: number;
    half?: readonly [number, number];
    flip?: true;
    turn?: number;
    lean?: number;
    /** true＝照模型檔原色畫（和障礙物的 paint 造形共用同一個網格）；不寫＝整塊染成 color */
    paint?: true;
    /** true＝明暗已烘在頂點色（R3dObstacleShape.baked）；這種模型開門前就預載（ObstacleLayer.preload） */
    baked?: true;
}

/**
 * 落瀑（scene-design §4 規則 4：流體只在格外，源頭在地標本身）：從地標岩台邊往下流的一束沙。
 * 用障礙物同一批模型拉成細長條，由 setDressPlan.fallStreak 每幀算位置（不加著色器、不加繪製次數）。
 * a、o、u＝源頭相對地標錨點的左右（正＝背對島心的那一側，流進虛空而不是流到島上）、前後、上下（世界像素）；一束沙＝一條不動的芯＋ STREAKS 條往下流的沙條。
 */
export interface R3dSetDressFall {
    a: number;
    o: number;
    u: number;
    /** 從源頭往下流多長就消失 */
    LENGTH_PX: number;
    /** 整束的左右半寬（源頭處；到底端收成 END_WIDTH 倍） */
    HALF_WIDTH_PX: number;
    END_WIDTH: number;
    STREAKS: number;
    /** 一條沙條的長度範圍、半寬、前後半厚 */
    STREAK_PX: readonly [number, number];
    STREAK_HALF_PX: readonly [number, number];
    /** 往下流的速度範圍（世界像素／秒） */
    SPEED_PX: readonly [number, number];
    streak: { file: string; color: number };
    /** 芯：倒過來的尖岩，往下收尖；half＝源頭處的半寬 */
    core: { file: string; color: number; half: readonly [number, number] };
    /** 源頭的沙堆 */
    mound: { file: string; color: number; h: number; half: readonly [number, number] };
    /** 每條沙條的相位、位置、長度、速度各用一個雜湊種子（從這個數起連號） */
    SEED: number;
}

/** 一個地形的主地標 */
export interface R3dSetDressLandmark {
    /** 地標地面的高度＝這張圖最高的地面 × 這個比例（後緣高處，但不高過最高的地塊） */
    LEVEL: number;
    pieces: readonly R3dSetDressPiece[];
    fall?: R3dSetDressFall;
    /** 圍著主島一圈的小浮島的拼法（R3D_SETDRESS.RING 照順序輪流取用，中的小的交錯）；沒有就沒有那一圈 */
    islets?: readonly (readonly R3dSetDressPiece[])[];
}

/** 沙漠柱廊的柱高、埋進沙裡的深度、柱距、橫楣厚度（世界像素）；橫楣的高度與位置由它們導出 */
const COLONNADE_COLUMN_PX = 96;
const COLONNADE_BURIED_PX = 12;
const COLONNADE_SPACING_PX = 32;
const COLONNADE_LINTEL_PX = 12;
const COLONNADE_LINTEL_UP = COLONNADE_COLUMN_PX - COLONNADE_BURIED_PX - 2;
const COLONNADE_LINTEL_HALF: readonly [number, number] = [COLONNADE_SPACING_PX / 2 + 7, 9];
/** 第 i 根柱子的左右位置（四根，置中偏左，右邊留給斷柱與倒下的石塊） */
const colonnadeAt = (i: number): number => -56 + i * COLONNADE_SPACING_PX;
const colonnadeColumn = (i: number, file: string, h: number): R3dSetDressPiece =>
    ({ file, color: SANDSTONE_RUIN, a: colonnadeAt(i), o: 0, u: -COLONNADE_BURIED_PX, h });
const colonnadeLintel = (i: number): R3dSetDressPiece =>
    ({ file: 'statue_block.glb', color: SANDSTONE_RUIN, a: (colonnadeAt(i) + colonnadeAt(i + 1)) / 2, o: 0, u: COLONNADE_LINTEL_UP, h: COLONNADE_LINTEL_PX, half: COLONNADE_LINTEL_HALF });

/** 浮島的底與頂面：倒過來的尖岩當底（往下收尖）、扁岩當頂面；顏色照地形 */
const hangRock = (color: number, h: number, half: readonly [number, number], a = 0, u = 0, turn = 0): R3dSetDressPiece =>
    ({ file: 'rock_tallA.glb', color, a, o: 0, u: u - 4, h, half, flip: true, turn });
const capRock = (color: number, h: number, half: readonly [number, number], a = 0, u = 0): R3dSetDressPiece =>
    ({ file: 'rock_largeA.glb', color, a, o: 0, u: u - 6, h, half });
/** 圍著主島那一圈小浮島的五種拼法（中、小、小、中、一對）：兩個中的上面各放這個地形自己的東西 */
const ringIslets = (rock: number, top: number, propA: readonly R3dSetDressPiece[], propB: readonly R3dSetDressPiece[]): readonly (readonly R3dSetDressPiece[])[] => [
    [hangRock(rock, 84, [42, 29]), capRock(top, 12, [52, 32]), ...propA],
    [hangRock(rock, 46, [22, 16]), capRock(top, 7, [27, 18])],
    [hangRock(rock, 34, [16, 12], 0, 0, 1.1), capRock(top, 6, [20, 13])],
    [hangRock(rock, 72, [36, 26], 0, 0, 0.7), capRock(top, 10, [45, 28]), ...propB],
    [hangRock(rock, 40, [18, 14], -8), capRock(top, 6, [22, 15], -8), hangRock(rock, 24, [10, 8], 24, -16, 0.4), capRock(top, 4, [12, 8], 24, -16)],
];
/** 主地標的岩台（沙漠以外）：兩塊倒掛的尖岩加一片頂面 */
const landmarkPlatform = (rock: number, top: number): R3dSetDressPiece[] => [
    hangRock(rock, 130, [68, 44], -18, -2),
    hangRock(rock, 90, [46, 36], 44, -4, 1.3),
    capRock(top, 18, [92, 50], 0, -2),
];
/** 照模型原色畫的一塊（樹、冰晶、黑曜柱、虛空石碑：和障礙物同一個模型檔與頂點色） */
const sourcePiece = (file: string, h: number, a: number, o = 0, u = -6, more: Partial<R3dSetDressPiece> = {}): R3dSetDressPiece =>
    ({ file, color: SOURCE_TONE, paint: true, a, o, u, h, ...more });
/** 小浮島上的樹：和戰場上同一批 TreeGen 樹、同一個檔（bake_trees.mjs），共用一個 InstancedMesh，多種幾棵不加繪製次數 */
const isletTree = (file: string, h: number, a: number, o = -6): R3dSetDressPiece => sourcePiece(file, h, a, o, -6, { baked: true });
const stoneBlock = (color: number, a: number, u: number, h: number, half: readonly [number, number], more: Partial<R3dSetDressPiece> = {}): R3dSetDressPiece =>
    ({ file: 'statue_block.glb', color, a, o: 0, u, h, half, ...more });
/** 轉四分之一圈：轉了之後 lean 變成往左右歪（兩根柱子往中間靠成拱） */
const QUARTER_TURN = Math.PI / 2;
/** 落瀑的共用規格（位置、長度、沙條數同沙漠的流沙瀑），只換顏色；more 改個別欄位 */
const fallOf = (flow: number, core: number, more: Partial<R3dSetDressFall> = {}): R3dSetDressFall => ({
    a: 58, o: -34, u: 2,
    LENGTH_PX: 150,
    HALF_WIDTH_PX: 12,
    END_WIDTH: 0.45,
    STREAKS: 9,
    STREAK_PX: [22, 52],
    STREAK_HALF_PX: [3.4, 1.8],
    SPEED_PX: [70, 110],
    streak: { file: 'statue_block.glb', color: flow },
    core: { file: 'rock_tallA.glb', color: core, half: [7, 4] },
    mound: { file: 'rock_largeA.glb', color: flow, h: 7, half: [16, 11] },
    SEED: 0x5a7,
    ...more,
});
const DESERT_ISLETS = ringIslets(SANDSTONE_ROCK, SANDSTONE_FOOT, [
    { file: 'statue_columnDamaged.glb', color: SANDSTONE_RUIN, a: -10, o: 0, u: -6, h: 46 },
    { file: 'statue_block.glb', color: SANDSTONE_RUIN, a: 20, o: -10, u: 0, h: 12, turn: 0.6, lean: 0.3 },
    isletTree('sc_acacia.glb', 58, 30),
], [
    { file: 'statue_column.glb', color: SANDSTONE_RUIN, a: 6, o: 0, u: -8, h: 62, lean: 0.2 },
    { file: 'rock_largeA.glb', color: SANDSTONE_ROCK, a: -22, o: -8, u: 0, h: 10, turn: 2.1 },
    isletTree('sc_acacia.glb', 44, 28),
]);
/** 森林：島的土、草皮、長青苔的石牆、溪水 */
const FOREST_EARTH = 0x4d3f2e;
const FOREST_TURF = 0x566b3a;
const FOREST_STONE = 0x7d8472;
const STREAM_WATER = 0x9fd3e6;
const STREAM_DEEP = 0x6aa9c4;
/** 冰原：凍岩、雪面、冰石、冰瀑 */
const ICE_ROCK = 0x6f8fa8;
const ICE_SNOW = 0xcfe3ee;
const ICE_STONE = 0xa9cfe6;
const ICEFALL = 0xd7efff;
const ICEFALL_CORE = 0xa5d4ee;
/** 熔岩：玄武岩、冷卻的岩殼、祭壇的石材、熔岩 */
const BASALT = 0x6e5c5e;
const BASALT_CRUST = 0x4c4246;
const ALTAR_STONE = 0x8e7874;
const LAVA_FLOW = 0xff8a34;
const LAVA_CORE = 0xc8401a;
/** 虛空：暗紫石、符文石板、星塵 */
const VOID_ROCK = 0x54487a;
const VOID_SLAB = 0x8a80b0;
const STARDUST = 0xcabdff;
const STARDUST_CORE = 0x8676d8;

/**
 * S4 島緣佈景（scene-design §4 規則 1、§6 S4；ADR 0046）：每張圖一個主地標，放在島後緣一側的島外，不占任何一格。
 * 位置由 engine/render3d/scene/setdress/setDressPlan 從開局當下的格集合算一次（縮圈不動）；
 * 模型交給 ObstacleLayer 當額外的 instance 畫（同一批模型檔、同一支著色器，不加繪製次數），所以 ?obst3d=0 時也沒有佈景。
 * 沒登記的地形沒有佈景。?setdress=0 關。
 */
export const R3D_SETDRESS = {
    QUERY_KEY: 'setdress',
    /** 換場（地圖重建、換地形）時佈景從 0 長到原大小的秒數（畫面時間，緩出三次方；last-mile C2） */
    GROW_S: 0.9,
    /** 長出前最多等模型幾秒（畫面時間）：載入卡住（請求沒回也沒失敗）時照樣長，已載好的塊不會一直藏著 */
    GROW_WAIT_MAX_S: 4,
    /**
     * 地標錨點離島緣格心多遠（未投影的世界像素）。展示模式的各種地圖大小（tests/SetDress 守著）在 120 會占格、130 時最近離格心 49.2（下限 HEX_SIZE 48），
     * 所以取 140 留餘裕；比「往島內伸的半寬＋外接圓半徑」小，因為各塊往島內伸的方向多半不朝最近的格。
     */
    GAP_PX: 140,
    /** 佈景的整體色調（乘在每一塊的底色上）：在島外、退後一步，不比戰場的地面亮 */
    TONE: 0.78,
    /** 放左後還是右後的雜湊種子（engine/math/hash 的 floatXorHash2；輸入是開局當下障礙物與路格的格座標摘要，setDressPlan.captureSetDressSite） */
    SIDE_SEED: 0x54d,
    SIDE_SPLIT: 0.5,
    /**
     * 橫向畫面的地標擺位（使用者 12-17：預設鏡頭常拍不到主地標）。預設取景（useGameCamera.centerCamera）把島塞滿畫面，
     * 只剩取景沒卡住的那一軸有空：島的取景長寬比（SetDressSite.fitAspect）小於 SIDE_ASPECT（橫向畫面約 16:9～16:10）＝左右有空，
     * 地標放在最側那一格外、前後在後排到島心的 DEPTH；否則＝上方有空，放在後緣一側的島邊上、從側角算 ALONG 的那一點往外。
     */
    SIDE_ASPECT: 1.6,
    /** 橫向畫面的地標地面高度再乘這個（LEVEL × 它）：放低一點，預設取景的上緣比較不會切到 */
    SIDE_LEVEL: 0.4,
    DEPTH: 0.35,
    ALONG: 0.3,
    /**
     * 直立畫面（寬 < 高，ADR 0047）的擺位：預設取景被 GAME_CAMERA_FIT.MIN_ZOOM 卡住，島比畫面寬，兩側在畫面外，
     * 地標改放後排的正後方（畫面上方；下方是觀看與遊玩模式的標題和按鈕）。ASIDE_PX＝離島心左右多遠；
     * GAP_PX＝後排格心往後多遠（未投影，要大過地標往島內伸的半寬＋一格外接圓半徑）。高度照 LEVEL。
     */
    BEHIND: { ASIDE_PX: 200, GAP_PX: 100 },
    /**
     * 圍著主島的一圈小浮島（ADR 0047；使用者 2026-12-08：「圍繞主島有一圈大大小小地標浮島」，上下都有）。
     * 從島心往外，離島在那個方向的邊緣（最遠的格心）GAP_PX 的範圍內，照角度均分 COUNT 個位置、各自偏一點（ANGLE_JITTER＝格距的比例）；
     * 離主地標不到 CLEAR_PX 的位置空著。大小 SCALE、高度：後方在 0～最高地面之間，前方照靠前的程度再低 FRONT_DROP_PX
     * （落在崖面以下，不擋前排的格與單位）。SEED 起連號的雜湊種子，輸入同 SIDE_SEED。
     */
    RING: { COUNT: 15, GAP_PX: [120, 230], ANGLE_JITTER: 0.3, CLEAR_PX: 240, SCALE: [0.9, 1.5], FRONT_DROP_PX: 85, SEED: 0x71c },
    LANDMARKS: {
        // 風蝕遺跡：半埋的砂岩柱廊，前三根撐著兩段橫楣、第四根是斷柱（缺一角的拱），腳邊倒著石塊；底下是往下收尖的岩台
        DESERT: {
            LEVEL: 0.5,
            pieces: [
                { file: 'rock_tallA.glb', color: SANDSTONE_ROCK, a: -18, o: 2, u: -6, h: 130, half: [68, 44], flip: true },
                { file: 'rock_tallC.glb', color: SANDSTONE_ROCK, a: 44, o: -4, u: -8, h: 90, half: [46, 36], flip: true, turn: 1.3 },
                { file: 'rock_largeA.glb', color: SANDSTONE_FOOT, a: 0, o: 0, u: -8, h: 18, half: [92, 50] },
                colonnadeColumn(0, 'statue_column.glb', COLONNADE_COLUMN_PX),
                colonnadeColumn(1, 'statue_column.glb', COLONNADE_COLUMN_PX),
                colonnadeColumn(2, 'statue_column.glb', COLONNADE_COLUMN_PX),
                colonnadeColumn(3, 'statue_columnDamaged.glb', 66),
                colonnadeLintel(0),
                colonnadeLintel(1),
                { file: 'statue_block.glb', color: SANDSTONE_RUIN, a: 66, o: -20, u: -4, h: 16, turn: 0.5, lean: 0.35 },
                { file: 'statue_columnDamaged.glb', color: SANDSTONE_RUIN, a: -80, o: -16, u: -10, h: 38, lean: -0.3 },
                sourcePiece('sc_acacia.glb', 96, -56, -14, -6, { baked: true }),
                { file: 'rock_largeA.glb', color: SANDSTONE_ROCK, a: 20, o: -24, u: -4, h: 14, turn: 2.1 },
            ],
            // 流沙瀑：從岩台前緣外側（背對島的那一邊）往下流進島外的虛空
            fall: {
                a: 58, o: -34, u: 2,
                LENGTH_PX: 150,
                HALF_WIDTH_PX: 12,
                END_WIDTH: 0.45,
                STREAKS: 9,
                STREAK_PX: [22, 52],
                STREAK_HALF_PX: [3.4, 1.8],
                SPEED_PX: [70, 110],
                streak: { file: 'statue_block.glb', color: SAND_FLOW },
                core: { file: 'rock_tallA.glb', color: SAND_FLOW_CORE, half: [7, 4] },
                mound: { file: 'rock_largeA.glb', color: SAND_FLOW, h: 7, half: [16, 11] },
                SEED: 0x5a7,
            },
            islets: DESERT_ISLETS,
        },
        // 秘境古樹：長青苔的石砌矮牆與斷階，一棵大樹壓在牆上；溪水從岩台邊落到島外
        FOREST: {
            LEVEL: 0.5,
            pieces: [
                ...landmarkPlatform(FOREST_EARTH, FOREST_TURF),
                stoneBlock(FOREST_STONE, -58, -8, 24, [15, 10]),
                stoneBlock(FOREST_STONE, -28, -8, 24, [15, 10]),
                stoneBlock(FOREST_STONE, 2, -8, 22, [15, 10]),
                stoneBlock(FOREST_STONE, -44, 14, 20, [15, 10]),
                stoneBlock(FOREST_STONE, -14, 13, 16, [14, 10], { lean: 0.12 }),
                stoneBlock(FOREST_STONE, 62, -4, 12, [15, 9], { o: -22, turn: 0.5, lean: 0.35 }),
                stoneBlock(FOREST_STONE, 34, -6, 10, [13, 9], { o: -14 }),
                sourcePiece('sc_oak.glb', 120, 22, 6, -6, { baked: true }),
                isletTree('sc_spruce.glb', 104, -72, -10),
            ],
            fall: fallOf(STREAM_WATER, STREAM_DEEP),
            islets: ringIslets(FOREST_EARTH, FOREST_TURF,
                [isletTree('sc_oak.glb', 80, -6), stoneBlock(FOREST_STONE, 24, -4, 12, [12, 8], { o: -8, turn: 0.4 })],
                [isletTree('sc_oak.glb', 64, 8), isletTree('sc_spruce.glb', 72, -22)]),
        },
        // 極光凍土：兩根冰柱往中間靠成的拱門殘骸（沒有橫楣），旁邊斜插的冰柱簇；凍住的冰瀑（不流動）掛到岩台下
        ICE: {
            LEVEL: 0.5,
            pieces: [
                ...landmarkPlatform(ICE_ROCK, ICE_SNOW),
                sourcePiece('sc_crystal.glb', 118, -30, 0, -8, { turn: QUARTER_TURN, lean: -0.24 }),
                sourcePiece('sc_crystal2.glb', 112, 26, 0, -8, { turn: QUARTER_TURN, lean: 0.24 }),
                sourcePiece('sc_crystal.glb', 64, 66, -10, -8, { lean: 0.5 }),
                sourcePiece('sc_crystal2.glb', 52, 84, -18, -8, { lean: 0.75, turn: 0.6 }),
                sourcePiece('sc_crystal2.glb', 58, -72, -12, -8, { lean: 0.4, turn: 2.4 }),
                sourcePiece('sc_snowspruce.glb', 150, -2, -18, -8, { baked: true }),
                stoneBlock(ICE_STONE, 40, -4, 10, [14, 9], { o: -24, turn: 0.5, lean: 0.3 }),
            ],
            fall: fallOf(ICEFALL, ICEFALL_CORE, { STREAKS: 0, LENGTH_PX: 120, core: { file: 'rock_tallA.glb', color: ICEFALL, half: [11, 6] } }),
            islets: ringIslets(ICE_ROCK, ICE_SNOW,
                [sourcePiece('sc_crystal.glb', 70, -4, 0, -6, { lean: 0.2 }), sourcePiece('sc_crystal2.glb', 40, 24, -6, -6, { lean: 0.5 }), isletTree('sc_snowspruce.glb', 84, -28)],
                [sourcePiece('sc_crystal2.glb', 60, 6, 0, -6, { lean: -0.25 }), isletTree('sc_snowspruce.glb', 66, -24)]),
        },
        // 地核熔爐：黑曜石祭壇與殘柱，冷卻的暗灰岩台；熔岩從岩台邊瀉下
        MAGMA: {
            LEVEL: 0.5,
            pieces: [
                ...landmarkPlatform(BASALT, BASALT_CRUST),
                stoneBlock(ALTAR_STONE, 0, -6, 20, [34, 20]),
                stoneBlock(ALTAR_STONE, 0, 14, 9, [24, 14]),
                sourcePiece('sc_basalt3.glb', 124, -58, 4, -6),
                sourcePiece('sc_basalt3.glb', 104, 56, 4, -6),
                sourcePiece('sc_basalt.glb', 54, 82, -14, -6, { lean: 0.3 }),
                sourcePiece('sc_embertree.glb', 100, 0, -18, -6, { baked: true }),
                stoneBlock(ALTAR_STONE, -34, -4, 10, [13, 9], { o: -24, turn: 0.6, lean: 0.3 }),
            ],
            fall: fallOf(LAVA_FLOW, LAVA_CORE),
            islets: ringIslets(BASALT, BASALT_CRUST,
                [sourcePiece('sc_basalt.glb', 72, -4), isletTree('sc_embertree.glb', 60, 26)],
                [sourcePiece('sc_basalt.glb', 56, 8, 0, -6, { lean: 0.22 }), stoneBlock(ALTAR_STONE, -20, -4, 10, [11, 8], { o: -8 }), isletTree('sc_embertree.glb', 48, 30)]),
        },
        // 虛空星河：兩塊石碑往中間靠成的斷裂石門，一根傾斜的方尖碑；星塵流往下淡出
        VOID: {
            LEVEL: 0.5,
            pieces: [
                ...landmarkPlatform(VOID_ROCK, VOID_SLAB),
                sourcePiece('sc_monolith.glb', 122, -32, 0, -6, { turn: QUARTER_TURN, lean: -0.3 }),
                sourcePiece('sc_monolith2.glb', 110, 30, 0, -6, { turn: QUARTER_TURN, lean: 0.3 }),
                sourcePiece('sc_monolith2.glb', 84, 76, -8, -6, { lean: 0.45, turn: 0.8 }),
                sourcePiece('sc_voidtree.glb', 112, -2, -18, -6, { baked: true }),
                stoneBlock(VOID_SLAB, -66, -4, 9, [14, 9], { o: -20, turn: 0.5 }),
            ],
            fall: fallOf(STARDUST, STARDUST_CORE, { STREAK_HALF_PX: [2.4, 1.4], END_WIDTH: 0.2 }),
            islets: ringIslets(VOID_ROCK, VOID_SLAB,
                [sourcePiece('sc_monolith.glb', 74, -4, 0, -6, { lean: 0.15 }), isletTree('sc_voidtree.glb', 66, 26)],
                [sourcePiece('sc_monolith2.glb', 58, 6), stoneBlock(VOID_SLAB, -20, -4, 8, [11, 8], { o: -8, turn: 0.7 }), isletTree('sc_voidtree.glb', 52, 30)]),
        },
    } as Readonly<Partial<Record<TerrainAmbienceBiome, R3dSetDressLandmark>>>,
} as const;

/**
 * 單位腳前的暖色光池（engine/render3d/lighting/UnitPools）：位置、光色、衰減照 LIGHTING.UNIT_LIGHT，
 * 寫在地形著色器裡（不多一次繪製），只照地面。
 */
export const R3D_UNIT_POOLS = {
    /** 網址參數：0＝不收光池（地形著色器照樣編，迴圈數為 0） */
    QUERY_KEY: 'pools',
    /** 一幀最多幾盞（地形著色器的 uniform 陣列長度；40 人回放＋屍體） */
    MAX: 48,
    /** 光池強度的倍率（對照板上調） */
    GAIN: 1,
    /**
     * 多盞相加的上限：單盞光源正下方的亮度（UnitPools 依 LIGHTING.UNIT_LIGHT 導出）的這個倍數。
     * 超過單盞亮心後依最大分量等比壓縮（不偏色），人擠在一起時地面不再一路加亮到發白（12-08 使用者回報）。
     */
    SUM_HEADROOM: 1.3,
} as const;

/**
 * 3D 整體光量（使用者 12-08：整體光源先壓低 10～20%）：乘在場景三盞主光（SceneLighting）、
 * 單位光池（UnitPools）與事件點光（EventLights）上。泛光與特效光池不乘（使用者：映照散光先不動）。
 */
export const R3D_LIGHT_LEVEL = 0.85;

/**
 * 光的氣氛（last-mile A4；3D 預設開，ADR 0049，畫面選項 lowLight）：低環境光 把平時的環境光與補光壓一階，單位光池、技能光池、
 * 事件點光的強度不動，相對就成了主光（參考 Kindle：低環境光、暖色光池染到地面）；主光（投影的太陽）留 1，
 * 單位的卡通明暗階靠它。保底光色跟著壓一點（不壓的話影子裡看不出降了），但不到零（側面不能一片黑）。
 * 地被（GroundCover）平常不吃光池；低環境光下草會比被照亮的地面黑，所以這一檔讓它也吃（COVER_POOLS）。
 * 焦痕（R3D_SCORCH）只在這一檔開。讀法在 engine/render3d/lighting/LightMood.ts（唯一的解析點）。
 */
export interface R3dLightMood {
    /** 環境光（半球光）、補光、主光的倍率 */
    readonly HEMI: number;
    readonly FILL: number;
    readonly SUN: number;
    /** 側面、頂面影內保底光色的倍率 */
    readonly SIDE_FLOOR: number;
    readonly SHADOW_FLOOR: number;
    /** 地被吃單位光池與技能光池的倍率（0＝不吃） */
    readonly COVER_POOLS: number;
    /** 留不留技能焦痕 */
    readonly SCORCH: boolean;
    /** 外圈地塊自發光（格線、裂紋、側面縫）降到的倍率；1＝不降。範圍見 R3D_MOOD_GLOW_FALL */
    readonly OUTER_GLOW: number;
}
// LOW.SIDE_FLOOR 0.7→0.84（12-10，地板線 §14）：五地形盲評「背光崖太黑」。提亮放在出貨的低光檔，不改各地形的 SIDE_FLOOR：
// r3d:shots 釘一般光量側面受光比，門檻在一般光下定（開案書 floor-material §14）
export const R3D_LIGHT_MOOD: { NORMAL: R3dLightMood; LOW: R3dLightMood } = {
    NORMAL: { HEMI: 1, FILL: 1, SUN: 1, SIDE_FLOOR: 1, SHADOW_FLOOR: 1, COVER_POOLS: 0, SCORCH: false, OUTER_GLOW: 1 },
    LOW: { HEMI: 0.7, FILL: 0.95, SUN: 1.3, SIDE_FLOOR: 0.84, SHADOW_FLOOR: 0.7, COVER_POOLS: 1, SCORCH: true, OUTER_GLOW: 0.4 },
};

/**
 * 低環境光下的外圈降光（上層主席 12-09：冰原、熔岩、虛空的亮度來自自發光與格線，?light=low 幾乎沒差）：
 * 地塊自發光從戰場中心往外，距離（戰場半徑的比例）在 FROM～TO 之間由 1 平滑降到 R3dLightMood.OUTER_GLOW。
 * 戰場中心與半徑＝TerrainMesh.measure 的包圍盒（格心最遠距離加一格）。
 */
export const R3D_MOOD_GLOW_FALL = {
    FROM: 0.3,
    TO: 0.75,
} as const;

/**
 * 焦痕（地板材質包 2，docs/plans/floor-material.md §12）：火場（模擬的危害場）在哪就留一塊手繪的痕（TerrainTextures 載入的貼圖，
 * ADR 0053），火場結束後照遊戲時間淡掉。只寫在頂面材質的 uniform 陣列裡，不多繪製。
 * 12-10 前是特效光池累積熱度：冰與聖光也留痕（藍白馬賽克的來源之一），改成只認火場。
 */
export const R3D_SCORCH = {
    /** 網址參數：0＝不留焦痕（對照與退回用） */
    QUERY_KEY: 'scorch',
    /** 同時最多幾塊（頂面著色器的 uniform 陣列長度；每個頂面片段多跑的迴圈上限） */
    MAX: 10,
    /** 留痕的危害種類（模擬的 SpatialHazard.type；火系技能的 onImpact 留這種場，渲染層不另列技能） */
    HAZARD_TYPE: 'FIRE',
    /**
     * 火場結束後，痕從滿淡到 0 的秒數（遊戲時間，暫停不淡）。火還在燒時危害場的液面與火焰蓋住地面，
     * 痕只在熄火後看得到，所以要留夠久才讀得出「這裡燒過」（12-10：6 秒幾乎看不到）。
     */
    FADE_S: 24,
    /**
     * 痕的半徑＝火場最遠格心距離＋RADIUS_PAD_HEX（六角外接半徑，讓最外圈整格蓋到），
     * 最大 MAX_RINGS 圈（相鄰格心距）＋RADIUS_PAD_HEX：半徑 3 的火場整塊蓋得到。
     */
    RADIUS_PAD_HEX: 1,
    MAX_RINGS: 3,
    /** 痕貼圖（tools/assets/scorch/make_scorch.py 產生；路徑相對 BASE_URL，由 TerrainTextures 載入，ADR 0053） */
    TEXTURE: 'assets/terrain/scorch.png',
    /** 熱度 1、貼圖不透明時，地面顏色往貼圖顏色拉多少（貼圖顏色乘在地面上：焦黑芯最暗、外緣碎點較淺） */
    DARK: 1,
} as const;

/**
 * 特效光池（fft-anchor 包 4「技能光照到地面」）：畫家橋記錄到的零件光（EventLightCandidates）照
 * LIGHTING.PART_LIGHT 的範圍、名目離地高度、強度與衰減膝點打在地形上，算在地形著色器裡（不多繪製）。
 * 同一格（MERGE_PX）的零件光併成一盞，取最強的 MAX 盞；第 MAX＋1 盞的強度當軟門檻扣掉，進出名單時不跳。
 */
export const R3D_FX_POOLS = {
    /** 網址參數：0＝不收（地形著色器照樣編，迴圈數為 0）。候選由事件光收，?evlights=0 也會一起關掉光池 */
    QUERY_KEY: 'fxpools',
    /**
     * 一幀最多幾盞（地形著色器的 uniform 陣列長度＝每個地塊片段多跑的迴圈上限）。
     * 併格後 bench-20 每幀 18～30 格、bench-40-ult 89～138 格（12-08 量），靠 ABSORB_PX 吸收收到這個數以內。
     */
    MAX: 24,
    /** 併格的格寬（世界像素，地面長度） */
    MERGE_PX: HEX_SIZE,
    /** 挑光池時把這個距離內的格吸進來（世界像素；同 R3D_EVENT_LIGHT.MIN_SEPARATION_PX） */
    ABSORB_PX: HEX_SIZE * 2,
    /**
     * 3D 才有的倍率（同 R3D_UNIT_POOLS.GAIN）。1 在 bench-20 tick 600 的沙漠上把池心打到 255、泛光成近白而失去色相；
     * 對照板上降一次到這裡（fft-anchor 包 4，2026-12-08）
     */
    GAIN: 0.35,
} as const;

/**
 * 地面（地塊頂面、格線、側面）受光的保色相壓縮（last-mile 包 2，A3）：出射光最亮的色頻超過 KNEE 之後，
 * 超出的部分只留 SLOPE 倍，三個色頻等比縮（色相不變）。技能光池（R3D_FX_POOLS）與事件點光疊在亮色地面上時，
 * 原本會超過色調映射的肩部被推成近白（對照板：沙漠、森林的技能中心）。KNEE 要高於受光頂面的出射（頂面中心亮度預算
 * 45～90，constants/terrain.ts），只壓被技能光打亮的地方；單位與特效不經過這裡，所以仍是全場最亮。
 */
export const R3D_GROUND_LIGHT_CAP = {
    KNEE: 0.35,
    SLOPE: 0.3,
} as const;

/** 群系表的一列：一個地形的光、霧、曝光與地塊配色（顏色是 sRGB 十六進位） */
export interface R3dBiome {
    /** 戰場外的虛空：3D 背景（Backdrop3D）畫面上方的顏色，也是背景關掉（?backdrop=0）時的底色 */
    background: number;
    /** 半球光：天空色（照頂面）、地面色（照朝下的面，側面各半）與強度 */
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    /** 主光（唯一投影，方向 R3D_LIGHT_DIR.SUN） */
    sunColor: number;
    sunIntensity: number;
    /** 補光（不投影，方向 R3D_LIGHT_DIR.FILL） */
    fillColor: number;
    fillIntensity: number;
    /** 線性霧：顏色與戰場最遠處的濃度（0～1；距離範圍在 R3D_FOG） */
    fogColor: number;
    fogFar: number;
    /** 色調映射前的曝光 */
    exposure: number;
    /** 地塊頂面與側面的底色；側面由上往下分三層：tileSide（最上）、tileSideMid、tileSideLow（地層色帶，R3D_TILE.STRATA_*） */
    tileTop: number;
    /** 路格（MapSystem.roads）的頂面底色：整根柱子的 instance 顏色乘上 roadTop ÷ tileTop；和 tileTop 同值＝這個地形的路還沒定色（目前只有沙漠的配方會出路） */
    roadTop: number;
    tileSide: number;
    tileSideMid: number;
    tileSideLow: number;
    /**
     * 頂面圖樣（世界座標取樣的程序雜訊，跨格連續）：圖樣色 tilePattern（相對 tileTop 的色偏）、
     * 尺度 patScale（每場景單位幾個圖樣週期）、幅度 patAmp（0～1，色偏乘上它）、
     * 裂紋比例 patCells（0＝柔和斑塊、1＝裂紋線）、細粒 patGrain（高頻亮度起伏的幅度，±比例）。
     */
    tilePattern: number;
    patScale: number;
    patAmp: number;
    patCells: number;
    patGrain: number;
    /** 格線（頂面外圈的倒角）的顏色，與它自己發多少光（0＝只受光；格線是玩法資訊，不該被環境壓到看不見） */
    tileRim: number;
    rimGlow: number;
    /** 每格亮度的隨機幅度（±比例；整根柱子一起，頂面最看得出來）。2026-12-10 地板開案書 §9 第 7 條：五地形原 0.08～0.12 降到 0.02 */
    topJitter: number;
    /**
     * 側面的保底亮度（顏色＝受光後的最低輸出，偏冷的暗色；不受影子影響，只讓位給更亮的受光結果）：
     * 背光又在影子裡的側面不會掉到黑。往柱底（R3D_TILE.SIDE_FLOOR_FADE）與格縫處淡出，黑色只留在那兩處。黑色＝不保底。
     */
    sideFloor: number;
    /**
     * 影內保底（頂面與格線）：顏色＝影子裡「照到底色上的光」的最低值（偏冷；輸出 ＝ max(受光結果, 這個顏色 × 底色)）。
     * 只在受光結果比它暗時（背光、影子裡）才有作用，受光的頂面不受影響；乘的是含圖樣與格內明暗的底色，所以影子裡仍看得出圖樣與格線。
     * 不靠拉高環境光：環境光決定受光面的亮度（頂面中心亮度有預算 45～90）。黑色＝不保底。
     * tools/ui-e2e/r3d-shots 量「影子裡的頂面 ÷ 受光頂面」要落在 0.35～0.6。
     */
    shadowFloor: number;
    /**
     * 階緣霜（冰原）：霜的顏色 frostColor；frostSide（0～1）＝側面最上緣那一條霜帶的濃度（R3D_TILE.FROST_SIDE_DEPTH）；
     * frostPatch（0～1）＝頂面整片稀疏斑塊的濃度；frostLip（0～1）＝頂面有落差崖唇的霜濃度（往格心淡出，R3D_TILE.FROST_LIP_*）。
     * 全是 0＝不畫霜。
     */
    frostColor: number;
    frostSide: number;
    frostPatch: number;
    frostLip: number;
    /** 全地形崖邊亮邊（0～1）：頂面有落差的邊緣往 tileRim 提亮的強度（0＝不畫，R3D_TILE.CLIFF_LIP_FROM） */
    cliffLip: number;
    /** 崖腳接觸暗部（0～1）：側面緊貼較低鄰格的崖腳段、以及頂面緊貼較高鄰格牆腳的壓暗強度（R3D_TILE.CLIFF_FOOT_DEPTH／CLIFF_TOP_AO_FROM） */
    cliffAo: number;
    /** 熔岩的裂紋發光：裂紋中線自己發的光（顏色含強度，黑色＝不發光）；要壓在格線亮邊以下，免得格內裂紋被讀成格界 */
    crackGlow: number;
    /** 障礙物的受光色（畫家橋的障礙物段乘上它；白色＝照原圖） */
    obstacleTint: number;
    /**
     * 頂面第二材質（last-mile 包 4，B1；scene-design S2）：世界座標的低頻斑塊跨好幾格成片，斑塊內換成 top2 色（相對 tileTop 的比例）
     * 並畫石縫（R3D_TILE.TOP2_JOINT_*），蓋掉格內圖樣。top2Cover＝覆蓋比例（0＝不畫），top2Scale＝斑塊頻率（每場景單位）。
     */
    top2: number;
    top2Cover: number;
    top2Scale: number;
    /** 側面岩層橫紋的深度（0＝不畫；間距與線寬在 R3D_TILE.STRATA_LINE_*） */
    strataLines: number;
}

/**
 * 群系表（開案書 §4.4）：每個地形（data/scenes.ts 的 textureType）一列，唯一的套用點是
 * engine/render3d/lighting/BiomeLook。美術方向「黃昏的桌上模型」（開案書 §2.1）：環境光偏冷、壓低，
 * 主光偏暖，戰場浮在暗色的虛空裡；地塊是明度最低的一層（頂面受光後離泛光門檻很遠，tests/Render3DBiome）。
 * 2026-11-30 第 2 步定的是只有地塊時的樣子；單位、特效接上後在第 6 步重看。
 * 2026-12-06 起改以 FFT 截圖取樣定色（docs/plans/render-arch/fft-anchor.md）：地面低彩度、背景一律冷色並和地面分色相、
 * 彩度留給單位與特效；門檻由 tools/ui-e2e/r3d-shots 檢查。五個地形都已照這個方向改（上面「黃昏」「環境光偏冷」的光仍沿用，只動底色與背景）。
 */
export const R3D_BIOMES: Record<SceneTheme['textureType'], R3dBiome> = {
    VOID: {
        background: 0x08080c,
        hemiSky: 0x6e78a0, hemiGround: 0x32365c, hemiIntensity: 0.943,
        sunColor: 0xffcdb4, sunIntensity: 2.6,
        fillColor: 0x4a54a0, fillIntensity: 0.8,
        fogColor: 0x0e0e16, fogFar: 0.5,
        exposure: 1.35,
        tileTop: 0x505474, roadTop: 0x505474, tileSide: 0x484a6c, tileSideMid: 0x5a5a88, tileSideLow: 0x34344c,
        // patAmp 0.45→0.2（12-10 虛空包）：v6 否決「地面反差太高蓋過字與格線」，大形交給地板材質的色塊（floor-material §11）
        tilePattern: 0x2a2648, patScale: 0.9, patAmp: 0.5, patCells: 0.8, patGrain: 0.07,
        tileRim: 0x9aa4e0, rimGlow: 0.25,
        topJitter: 0.02,
        sideFloor: 0x1c1c2c, shadowFloor: 0x777b9c, frostColor: 0x000000, frostSide: 0, frostPatch: 0, frostLip: 0, cliffLip: 0.45, cliffAo: 0.55, crackGlow: 0x000000, obstacleTint: 0xffffff, top2: 0xffffff, top2Cover: 0, top2Scale: 0.5, strataLines: 0,
    },
    FOREST: {
        background: 0x0a1830,
        hemiSky: 0x848e98, hemiGround: 0x516d49, hemiIntensity: 0.984,
        sunColor: 0xffe2b8, sunIntensity: 3.1,
        fillColor: 0x3f6f78, fillIntensity: 0.88,
        fogColor: 0x121a26, fogFar: 0.45,
        exposure: 1.35,
        tileTop: 0x4a5e46, roadTop: 0x4a5e46, tileSide: 0x64564a, tileSideMid: 0x524840, tileSideLow: 0x423e42,
        tilePattern: 0x6c7856, patScale: 1.8, patAmp: 0.9, patCells: 0, patGrain: 0.12,
        tileRim: 0xf0f6cc, rimGlow: 0.45, // 格線：12-10 地板材質把頂面墊亮後提亮（原 0x8c9c7c、0.08），開案書 floor-material §3 格線下限
        topJitter: 0.02,
        sideFloor: 0x192722, shadowFloor: 0x6e8794, frostColor: 0x000000, frostSide: 0, frostPatch: 0, frostLip: 0, cliffLip: 0.35, cliffAo: 0.55, crackGlow: 0x000000, obstacleTint: 0xffffff, top2: 0xffffff, top2Cover: 0, top2Scale: 0.5, strataLines: 0,
    },
    ICE: {
        background: 0x14161c,
        hemiSky: 0x86a6d6, hemiGround: 0x4972b6, hemiIntensity: 0.984,
        sunColor: 0xffdcb8, sunIntensity: 2.4,
        fillColor: 0x5a86c8, fillIntensity: 0.88,
        fogColor: 0x161a22, fogFar: 0.5,
        exposure: 1.5,
        tileTop: 0x485876, roadTop: 0x485876, tileSide: 0x4a5a78, tileSideMid: 0x3a4862, tileSideLow: 0x2e3644,
        // patAmp 0.4→0.15（12-10 冰原包）：v6 否決「黑白碎紋蓋過字與格線」，裂紋降成輔助，大形交給地板材質的色塊（floor-material §11）
        tilePattern: 0x5e7090, patScale: 1.2, patAmp: 0.15, patCells: 0.7, patGrain: 0.03,
        tileRim: 0x94acd4, rimGlow: 0.1,
        topJitter: 0.02,
        sideFloor: 0x1a2230, shadowFloor: 0x7a8aa2, frostColor: 0xa8c8ee, frostSide: 0.75, frostPatch: 0, frostLip: 0.85, cliffLip: 0.4, cliffAo: 0.45, crackGlow: 0x000000, obstacleTint: 0xffffff, top2: 0xffffff, top2Cover: 0, top2Scale: 0.5, strataLines: 0,
    },
    MAGMA: {
        background: 0x0c0a1c,
        hemiSky: 0x74667a, hemiGround: 0xff9c1f, hemiIntensity: 1.7,
        sunColor: 0xffb488, sunIntensity: 4.4,
        fillColor: 0xff5a2a, fillIntensity: 1.8,
        fogColor: 0x140e1c, fogFar: 0.5,
        exposure: 1.75,
        tileTop: 0x4a4044, roadTop: 0x4a4044, tileSide: 0x5f4340, tileSideMid: 0x5e2e24, tileSideLow: 0x703220,
        // patScale 1.3→0.7（12-10 熔岩包）：岩殼板放大到跨格，不再每格一套小板（floor-material §12）
        tilePattern: 0xa8603e, patScale: 0.7, patAmp: 0.9, patCells: 0.8, patGrain: 0.06,
        tileRim: 0xc4b8b4, rimGlow: 0.6,
        topJitter: 0.02,
        sideFloor: 0x4a2220, shadowFloor: 0x8078a0, frostColor: 0x000000, frostSide: 0, frostPatch: 0, frostLip: 0, cliffLip: 0.45, cliffAo: 0.5, crackGlow: 0x6e260a, obstacleTint: 0xffffff, top2: 0xffffff, top2Cover: 0, top2Scale: 0.5, strataLines: 0,
    },
    DESERT: {
        background: 0x0a1a3c,
        hemiSky: 0x8c96c0, hemiGround: 0x976d49, hemiIntensity: 1.05,
        sunColor: 0xffb878, sunIntensity: 2.9,
        fillColor: 0x6a5a8c, fillIntensity: 0.88,
        fogColor: 0x141c2e, fogFar: 0.45,
        exposure: 1.4,
        tileTop: 0x6b6e54, roadTop: 0x857f72, tileSide: 0x5e584a, tileSideMid: 0x4c4840, tileSideLow: 0x3e3c42,
        tilePattern: 0x85856a, patScale: 1.2, patAmp: 0.6, patCells: 0, patGrain: 0.08,
        tileRim: 0xf0ecc8, rimGlow: 0.42, // 格線：12-10 地板材質沙漠包提亮（原 0xa2a084、0.05；改前量 19.7 沒過下限 30），開案書 floor-material §3
        // top2Cover 0.4→0（12-10 沙漠包）：石板斑和地板材質的色塊是同一件事（跨格第二材質），頂面大形只留色塊一層（floor-material §10）
        topJitter: 0.02,
        sideFloor: 0x30231d, shadowFloor: 0x6e7798, frostColor: 0x948a6c, frostSide: 0.5, frostPatch: 0, frostLip: 0.25, cliffLip: 0.4, cliffAo: 0.55, crackGlow: 0x000000, obstacleTint: 0xa89a90, top2: 0x847f70, top2Cover: 0, top2Scale: 0.35, strataLines: 0.35,
    },
};

/** 島外的天空與雲海（Backdrop3D）。顏色是 sRGB；sky＝雲量、星、極光、雲底地火（0～1） */
export interface R3dSky {
    /** 腳下的深處、遠方地平線 */
    readonly deep: number; readonly haze: number;
    /** 雲的受光面、背光面 */
    readonly cloudLit: number; readonly cloudShade: number;
    /** 太陽那一角的霞光 */
    readonly glow: number;
    readonly sky: readonly [number, number, number, number];
}
export const R3D_SKY: Record<SceneTheme['textureType'], R3dSky> = {
    // 黃金時刻：青藍的深谷上浮著被夕陽染橘的雲
    FOREST: { deep: 0x0d2c40, haze: 0x6d8f97, cloudLit: 0xf2c9a0, cloudShade: 0x35586a, glow: 0x9a5a2c, sky: [0.5, 0, 0, 0] },
    // 沙漠傍晚：紫色的低空、金色的雲邊
    DESERT: { deep: 0x2a2450, haze: 0xb8776a, cloudLit: 0xffc48a, cloudShade: 0x5a4470, glow: 0xb4602c, sky: [0.42, 0.25, 0, 0] },
    // 極夜：星、極光、藍灰的雲海
    ICE: { deep: 0x081426, haze: 0x2a4a68, cloudLit: 0x9cc4dc, cloudShade: 0x1c3450, glow: 0x24506c, sky: [0.46, 0.9, 0.55, 0] },
    // 火山：黑煙被底下的岩漿映紅
    MAGMA: { deep: 0x1c0a10, haze: 0x3a2028, cloudLit: 0x8a5344, cloudShade: 0x160c14, glow: 0x5c2410, sky: [0.62, 0.15, 0, 0.32] },
    // 虛空：星雲
    VOID: { deep: 0x0b0820, haze: 0x3b2a6c, cloudLit: 0x9a72d8, cloudShade: 0x1a2458, glow: 0x3c2c90, sky: [0.44, 1.2, 0.16, 0] },
};

/** 單位腳下的接地暗影（R3dLightDesign.CONTACT；engine/render3d/lighting/UnitPools 的 contactShadowGlsl）。長度是世界像素 */
export interface R3dContactShadow {
    /** 暗影半徑（地面長度）：腳底最暗，到這個距離是 0 */
    readonly RADIUS_PX: number;
    /** 腳底壓暗的比例（0～1，乘在地面出射光上）；多隻取最暗的一塊、不相加 */
    readonly STRENGTH: number;
    /** 地面比腳底高或低這麼多（高度）就吃不到暗影：站在高一階的單位不會把矮一階的鄰格染暗 */
    readonly REACH_PX: number;
    /** 單位離地（physics.z）這麼高時暗影剩一半 */
    readonly LIFT_HALF_PX: number;
}

/** 打光設計的一步（R3D_LIGHT_DESIGN.STEPS 的一列）：只列和「現在」不同的做法，讀的人拿整列 */
export interface R3dLightDesign {
    /** 單位腳下：null＝暖色光池（LIGHTING.UNIT_LIGHT）；有值＝換成接地暗影，單位不再把地面打亮 */
    readonly CONTACT: R3dContactShadow | null;
    /** 主光、補光的方向（指向光源；同 R3D_LIGHT_DIR 的座標） */
    readonly SUN_DIR: readonly [number, number, number];
    readonly FILL_DIR: readonly [number, number, number];
    /** 事件點光照得到的距離乘多少（R3D_EVENT_LIGHT.DISTANCE_PX） */
    readonly EVENT_DISTANCE: number;
    /** 事件點光的光色往暖色混的比例：這一步用的值（取代 R3D_EVENT_LIGHT.WARM_MIX，不是相乘） */
    readonly EVENT_WARM_MIX: number;
    /**
     * 事件點光的強度跟著零件畫出來的大小 × 不透明度（世界像素，和特效光池的 power 同一個量）：到這個值才算滿，以下等比例減。
     * 0＝照舊（不看大小與不透明度，每個零件至少有 R3D_EVENT_LIGHT.STRENGTH_FLOOR）。
     */
    readonly EVENT_POWER_FULL: number;
    /** 特效光池的範圍乘多少（LIGHTING.PART_LIGHT.RANGE_PER_RADIUS）；光源的名目離地高度跟著乘同一個數，池心亮度不變 */
    readonly FX_POOL_RANGE: number;
    /**
     * 很淡的零件不發光（事件點光與特效光池共用，LightDesign.faintGate）：零件畫出來的不透明度在第一個值以下完全不算光、
     * 到第二個值才算滿，中間平滑接上。null＝照舊（不看）。擋的是天氣的霧（不透明度 0.04～0.16、半徑 40～90）：
     * 它一次好幾片疊在一起，只照大小 × 不透明度減還是會聚成一盞強度 45 的光。
     */
    readonly FAINT_ALPHA: readonly [number, number] | null;
    /** 主光被擋住的地方，格線的自發光留多少（1＝不看影子、照舊；0＝影子裡完全不發光，格線只是被照暗的面） */
    readonly RIM_GLOW_SHADOW: number;
    /**
     * 這一步換掉的群系表欄位與天空；沒列的地形、沒列的欄位照 R3D_BIOMES／R3D_SKY。
     * 補光換了方向或顏色、而這裡沒有直接給 fillIntensity 時，LightDesign.biomesOf 照「補光照在頂面的亮度不變」重算它。
     */
    readonly BIOMES: Readonly<Partial<Record<SceneTheme['textureType'], Readonly<Partial<R3dBiome>>>>>;
    readonly SKY: Readonly<Partial<Record<SceneTheme['textureType'], R3dSky>>>;
    /** 這一步換掉的崖面保底光色（取代地板材質表 R3D_FLOOR_MATERIAL.BIOMES 那個地形的 SIDE.SIDE_FLOOR） */
    readonly SIDE_FLOOR: Readonly<Partial<Record<TerrainAmbienceBiome, number>>>;
}

/** 光的方向繞鉛直軸轉方位（度；從上往下看，正＝逆時針）：仰角不變，所以朝上的面受到的照度不變 */
function turnAzimuth([x, y, z]: readonly [number, number, number], deg: number): readonly [number, number, number] {
    const a = (deg * Math.PI) / 180;
    return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}

/** 這張表說的「格」：相鄰兩格格心的間距（世界像素；和 R3D_EVENT_LIGHT.DISTANCE_PX 用的是同一種格） */
const LIGHT_DESIGN_CELL_PX = HEX_SIZE * Math.sqrt(3);

/** 第 0 步＝現在的畫面：每一欄都指回原本的常數（倍率是 1、覆寫是空的），所以 ?lightv 沒寫時著色器與數值逐位元不變 */
const LIGHT_DESIGN_NOW: R3dLightDesign = {
    CONTACT: null,
    SUN_DIR: R3D_LIGHT_DIR.SUN,
    FILL_DIR: R3D_LIGHT_DIR.FILL,
    EVENT_DISTANCE: 1,
    EVENT_WARM_MIX: R3D_EVENT_LIGHT.WARM_MIX,
    EVENT_POWER_FULL: 0,
    FX_POOL_RANGE: 1,
    FAINT_ALPHA: null,
    RIM_GLOW_SHADOW: 1,
    BIOMES: {},
    SKY: {},
    SIDE_FLOOR: {},
};

/**
 * 第 1 步「接地」：腳下的暖光換成一小塊暗影（半徑 0.32 格，留在底座邊緣，相鄰兩隻的暗影不相連；中心壓暗 75%）。
 * 只有這一項，五個地形都套用。
 */
const LIGHT_DESIGN_GROUNDED: R3dLightDesign = {
    ...LIGHT_DESIGN_NOW,
    CONTACT: { RADIUS_PX: LIGHT_DESIGN_CELL_PX * 0.32, STRENGTH: 0.75, REACH_PX: 14, LIFT_HALF_PX: 30 },
};

/**
 * 第 2 步「主從」（不移太陽）：技能光只染技能旁邊——事件點光的距離 4.5 格 → 約 2.5 格、光色往暖色混 0.5 → 0.15、
 * 強度跟著零件的大小 × 不透明度、特效光池範圍 ×0.6、很淡的零件不發光。天氣的霧（半徑 40～90、不透明度 0.04～0.16）與孢子
 * （半徑 4～6）是有 partLight 的零件，原本靠強度下限各點一盞事件點光、再加一塊綠色光池，沒有人的地方也亮一片（混戰那一格
 * 七片霧聚成強度 45 的一盞）；霧由 FAINT_ALPHA 擋掉，孢子由 EVENT_POWER_FULL 壓到一成以下。
 * 森林的天空壓到比受光的島暗。
 */
const LIGHT_DESIGN_RANKED: R3dLightDesign = {
    ...LIGHT_DESIGN_GROUNDED,
    EVENT_DISTANCE: 0.55,
    EVENT_WARM_MIX: 0.15,
    EVENT_POWER_FULL: 30,
    FX_POOL_RANGE: 0.6,
    FAINT_ALPHA: [0.18, 0.45],
    SKY: { FOREST: { deep: 0x07141f, haze: 0x2b4455, cloudLit: 0x566a7a, cloudShade: 0x172a3a, glow: 0x3a3044, sky: [0.45, 0.6, 0, 0] } },
};

/**
 * 第 3 步「方向」：主光只轉方位、仰角與強度不動——水平方向從「左前 37 度」轉到「左後 3 度」（轉 40.7 度），落影往右落在畫面裡；
 * 仰角沒變，所以頂面的主光照度、單位的曝光、烘焙樹的受光（主光色 × 常數）都和現在一樣。
 * 補光從右後換到鏡頭右前、放低（只墊背光的崖面與單位正面）；各地形的補光強度由 LightDesign.biomesOf 照頂面亮度不變重算
 * （森林再換成偏冷的灰藍）。森林背光崖面的保底換成冷色。格線的自發光在主光被擋住的地方只留 RIM_GLOW_SHADOW。
 */
const LIGHT_DESIGN_DIRECTED: R3dLightDesign = {
    ...LIGHT_DESIGN_RANKED,
    SUN_DIR: turnAzimuth(R3D_LIGHT_DIR.SUN, -40.7),
    FILL_DIR: [0.55, 0.15, 0.8],
    RIM_GLOW_SHADOW: 0.15,
    BIOMES: { FOREST: { fillColor: 0x7f8ea0 } },
    SIDE_FLOOR: { FOREST: 0x33363d },
};

/**
 * 打光設計的步驟（docs/plans/light-design.md）：網址 ?lightv=1..3，後一步包含前一步；沒寫＝第 0 步＝現在的畫面。
 * 唯一的解析點是 engine/render3d/lighting/LightDesign.ts。使用者選定之後，那一步變成預設、舊路與這個旗標拿掉。
 * 便宜的排前面：第 1、2 步不移太陽，其餘四個地形跟上的代價最小；這一輪只定森林的調子。
 */
export const R3D_LIGHT_DESIGN = {
    QUERY_KEY: 'lightv',
    STEPS: [LIGHT_DESIGN_NOW, LIGHT_DESIGN_GROUNDED, LIGHT_DESIGN_RANKED, LIGHT_DESIGN_DIRECTED] as readonly R3dLightDesign[],
} as const;

/** 環境遮蔽與高度霧（AtmosphereEffect）。長度與高度是場景單位（1＝HEX_SIZE 世界像素） */
export const R3D_ATMOSPHERE = {
    AO_SAMPLES: 10, AO_SAMPLES_CONSTRAINED: 6,
    AO_RADIUS: 0.62, AO_BIAS: 0.03, AO_REACH: 1.1, AO_STRENGTH: 0.95,
    /** 從這個高度開始有霧、到這裡最濃 */
    MIST_FROM: -0.2, MIST_TO: -5.5, MIST_MAX: 0.97,
    /** 霧色＝深處色往霞色混多少 */
    MIST_HAZE: 0.35,
    /** 最深處＝天空深處色 × 這個（天空往畫面下緣也是暗下去的） */
    ABYSS: 0.55,
} as const;

/** 最後的調色（GradeEffect）：對比、飽和、暗角、冷影暖亮（cool／warm 是 0.5 為中性的偏移） */
export interface R3dGrade {
    readonly contrast: number; readonly saturation: number; readonly vignette: number; readonly split: number;
    readonly cool: readonly [number, number, number]; readonly warm: readonly [number, number, number];
}
export const R3D_GRADE: Record<SceneTheme['textureType'], R3dGrade> = {
    FOREST: { contrast: 0.24, saturation: 1.06, vignette: 0.3, split: 0.14, cool: [0.34, 0.52, 0.72], warm: [0.68, 0.52, 0.3] },
    DESERT: { contrast: 0.24, saturation: 1.14, vignette: 0.3, split: 0.16, cool: [0.44, 0.36, 0.76], warm: [0.7, 0.54, 0.3] },
    ICE: { contrast: 0.24, saturation: 1.12, vignette: 0.32, split: 0.12, cool: [0.32, 0.48, 0.8], warm: [0.56, 0.54, 0.44] },
    MAGMA: { contrast: 0.24, saturation: 1.14, vignette: 0.34, split: 0.14, cool: [0.46, 0.34, 0.6], warm: [0.76, 0.48, 0.26] },
    VOID: { contrast: 0.24, saturation: 1.16, vignette: 0.34, split: 0.14, cool: [0.38, 0.36, 0.82], warm: [0.62, 0.5, 0.52] },
};

/** 線性霧的範圍（場景單位，沿視線；0＝畫面中心對到的地面點）。正交相機下指數霧會整片蓋掉，所以用線性 */
export const R3D_FOG = {
    /** 從畫面中心往後這麼遠開始有霧 */
    START: 2,
    /** 再往後這麼遠，濃度到群系表的 fogFar */
    RANGE: 16,
} as const;

/** 群系表的套用與守門 */
export const R3D_BIOME_PARAM = {
    /** 換地形時整組外觀內插多久（秒）；第一次套用不內插 */
    BLEND_S: 0.5,
    /** 地塊頂面受光後的亮度不得超過泛光門檻的這個比例（地塊是最暗的一層，不該自己發亮） */
    TOP_MAX_OF_BLOOM: 0.6,
    /** 格線受光加上自己發的光，亮度不得超過泛光門檻的這個比例（看得清楚，但不進泛光） */
    RIM_MAX_OF_BLOOM: 0.9,
} as const;

/** 剪影的繪製順序；主角輪廓的三步接在它後面 */
const XRAY_RENDER_ORDER = 2;

/** 對位標記（window.__R3D__.setMarkers；tools/ui-e2e/runtime-smoke 用它驗兩張畫布重合） */
/**
 * 單位模型（engine/render3d/scene/units；開案書 §5.1 第 3 步）。哪個單位用哪個檔、哪個動作播哪個 clip
 * 在 data/units/appearance/unitModels.ts；這裡只有擺放與材質的數值。
 */
/** sRGB 色碼最亮通道的比例（0～1；比線性值大，拿來估上限偏保守） */
function srgbPeak(hex: number): number {
    return Math.max((hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff) / 0xff;
}

/**
 * 平常光（R3D_LIGHT_MOOD.NORMAL，低環境光只會往下乘）下，任一地形的日光加補光打在單位上的最亮通道照度
 * （兩盞同時正對的最壞情況；SceneLighting 的強度＝群系表強度 × R3D_LIGHT_LEVEL × 氣氛倍率）。
 */
const UNIT_NORMAL_DIRECT_MAX = Math.max(...Object.values(R3D_BIOMES).map((b) =>
    b.sunIntensity * srgbPeak(b.sunColor) * R3D_LIGHT_MOOD.NORMAL.SUN
    + b.fillIntensity * srgbPeak(b.fillColor) * R3D_LIGHT_MOOD.NORMAL.FILL)) * R3D_LIGHT_LEVEL;

/** 單位受光上限比平常最亮的光多留的比例（事件光貼近時是幾十倍，留餘量不影響擋白） */
const UNIT_LIGHT_CAP_MARGIN = 1.25;

export const R3D_UNIT = {
    /** 合批的實例容量一次長多少隻（UnitBatches） */
    BATCH_CAPACITY_STEP: 16,
    /**
     * 模型空間裡腳底到頭頂的高度（不含帽子與頭髮，它們可以更高）：和 tools/assets/units/marks.py 的 HEIGHT 是同一個數，模型照它組（ADR 0065）。
     * 模型縮放＝單位的頭頂高度（projectionHeadHeight，世界像素，經 WorldSpace.heightLength）÷ 這個值，
     * 所以血條錨點與點選身體框（都由同一個頭頂高度導出）對得上模型。
     */
    MODEL_HEAD_TOP: 2.2,
    /** 面向：四個方向（selectUnitDirection）各對到繞 Y 軸幾度。模型原本面向 +Z（朝鏡頭），45＝東南 */
    YAW_DEG: { SE: 45, SW: -45, NE: 135, NW: -135 },
    /**
     * 換面向時從舊面向轉到新面向花幾秒（戰鬥時間；由換向的時刻導出，不累加）。模型瞬間轉 90～180 度很突兀。
     * 0.12 秒和換向滯後（UNIT_BODY.facingHysteresisMs，120 ms）同量級：轉完之前不會再換一次向。
     */
    TURN_S: 0.12,
    /**
     * 3D 模型的前傾倍率（乘在 UnitPose.leanRad 上）：前傾上限 UNIT_BODY_MOTION.maxTilt（0.5 弧度）是照畫面平面上的旋轉調的，
     * 模型繞腳底朝前轉同樣的角度看起來像撲倒（12-02 特寫看過）；0.6 倍約 17 度。
     */
    LEAN_GAIN: 0.6,
    /** 循環動作（idle、walk、沒有計時器的 attack）的播放速率：每個戰鬥秒走幾秒 clip */
    LOOP_RATE: 1,
    /** 一次性動作最多播到 clip 長度的這個比例（到 1 會繞回第一格） */
    CLIP_END: 0.999,
    /**
     * 換到這個動作時，舊姿勢在幾秒內讓完（戰鬥時間，ADR 0068）。受擊要一下就縮起來（HURT.SECONDS 是 0.32 秒，
     * 前三分之一最快），攻擊最短 0.2 秒，所以它們要短；回到待機可以慢。前搖接放出去之後不過渡（ADR 0070）。
     */
    BLEND_S: { idle: 0.16, walk: 0.12, attack: 0.08, cast: 0.12, hit: 0.04, death: 0.08, stun: 0.1, pushed: 0.04, pulled: 0.04, root: 0.14, flee: 0.1 },
    /** 受光色帶：法線與光的夾角從背光到正對光，等距取樣、線性內插（ADR 0065：手繪感的柔明暗交界，不是三階平塗） */
    TOON_STEPS: [122, 132, 150, 194, 236, 250, 255],
    /** 最低受光：自發光用底色貼圖乘這個強度，暗處不會變成黑剪影 */
    MIN_LIGHT: 0.24,
    /** 自發光的顏色（白＝不染色，出來的就是底色貼圖本身） */
    MIN_LIGHT_COLOR: 0xffffff,
    /** 受擊閃白：hitFlashTimer 滿的時候自發光再加這麼多，隨計時器線性退掉 */
    HIT_FLASH_GAIN: 0.9,
    /**
     * 單位直接光的照度上限（UnitMaterial 的 OUTGOING_CHUNK；最亮通道，three 的照度單位）。
     * 超過就整組等比例縮（保色相、不動底色明暗）。擋的是貼近單位的事件光（R3D_EVENT_LIGHT.INTENSITY_MAX
     * 在 HEIGHT_PX 以內是平方反比）把單位洗白。由群系表導出（UNIT_NORMAL_DIRECT_MAX × 餘量），
     * 平常的日光加補光碰不到它；tests/Render3DBiome 守門。
     */
    DIRECT_LIGHT_CAP: UNIT_NORMAL_DIRECT_MAX * UNIT_LIGHT_CAP_MARGIN,
    /** 角色受光面的目標（主光強度 × 曝光）；地形的光比這個亮就照比例收 */
    LIT_TARGET: 2.9,
    /**
     * 頂點遮蔽的強度（0～1）：受光結果乘 mix(1, 烘進頂點色的遮蔽, 這個值)。0＝不吃遮蔽、1＝完全照烘的值。
     * 遮蔽由匯出管線寫進頂點色的紅（ADR 0065 起的單位是 1，明暗已畫在貼圖裡）；建議範圍 0.4～0.9，
     * 烘的值整體偏暗（平均約 0.5），所以不要設到 1。
     */
    AO_STRENGTH: 0.8,
    /** 邊緣光的強度（加在受光結果上的比例；0＝關）。建議範圍 0～0.3，預設要保守 */
    RIM_STRENGTH: 0.32,
    /** 邊緣光的冪次：越大越集中在輪廓邊緣（掠射角的 pow 指數）。建議範圍 2～5 */
    RIM_POWER: 3,
    /** 掠射角不朝天的一側壓暗多少（0＝關、1＝全黑）：深色輪廓讓單位從地形跳出來 */
    INK_STRENGTH: 0.6,
    /** 金屬的反射（ADR 0065）：反射方向朝天看到的亮度、朝地看到的亮度（乘在底色上），中間在 METAL_HORIZON 這段世界高度過渡 */
    METAL_SKY: 0xe8f1ff,
    METAL_GROUND: 0x5c564e,
    METAL_HORIZON: [0.05, 0.6],
    /** 金屬保留多少一般受光（其餘換成反射） */
    METAL_DIFFUSE: 0.6,
    /** 主光在金屬上的高光：強度與集中程度 */
    METAL_GLINT: 0.35,
    METAL_GLINT_POWER: 28,
    /** 皮革、頭髮的寬高光（UnitMaterial，頂點色的綠）：強度，以及反射方向與主光夾角餘弦的起訖 */
    SOFT_GLINT: 0.11,
    SOFT_GLINT_EDGE: [0.72, 0.96],
    /** 布與毛在掠射角被光擦亮多少（底色的倍數，頂點色的藍） */
    FUZZ: 0.9,
    /** 發光材質加上底色的幾倍 */
    GLOW_GAIN: 1.6,
    /** 邊緣光的顏色：偏冷的天光色，對應「暖主光＋冷環境光」的方向（開案書第 6 步 §2） */
    RIM_COLOR: 0xbcd4ff,
    /**
     * 被擋住的剪影（UnitXray，RenderSpec §15）的繪製參數；顏色與不透明度在下面的 XRAY_TINT_WHITE_MIX、XRAY_ALPHA。
     * 排在橋那一層之後（橋的 renderOrder 是 0、對位標記是 R3D_MARKER 的 1）：障礙物先寫深度與模板，剪影才看得到它。
     */
    XRAY_RENDER_ORDER,
    /** 主角輪廓（RenderSpec §15）：剪影之後，先標本體，再畫實線與光暈 */
    OUTLINE_MASK_RENDER_ORDER: XRAY_RENDER_ORDER + 1,
    OUTLINE_LINE_RENDER_ORDER: XRAY_RENDER_ORDER + 2,
    OUTLINE_GLOW_RENDER_ORDER: XRAY_RENDER_ORDER + 3,
    /**
     * 剪影的深度偏移（polygonOffset，往鏡頭）：剪影網格和單位本體是同一份幾何，偏移讓它在「比已有深度遠」的測試裡
     * 不被自己（腳底和地面共面、浮點誤差）誤判成被擋住。偏移遠小於任何擋住單位的東西和單位之間的距離。
     */
    XRAY_DEPTH_OFFSET_FACTOR: -1,
    XRAY_DEPTH_OFFSET_UNITS: -4,
    /**
     * 剪影的陣營色：顏色＝單位的陣營色（getAgentSkin(agent).pedestal.topBase，三個以上陣營時是換色後的，同一個入口）往白色混這個比例（0＝純陣營色、1＝純白），
     * 不透明度＝XRAY_ALPHA。起始值要讓剪影在深色的樹冠與暗色的柱壁上都看得出來，同時分得出紅藍。
     * 12-08 從 0.65 降到 0.45：使用者回報被擋住的單位整個泛白（白色混合比例影響很小，不透明度才是主因）。
     */
    XRAY_TINT_WHITE_MIX: 0.15,
    XRAY_ALPHA: 0.45,
    /** 障礙物局部淡出（RevealZones）：同時最多處理幾隻單位（超過的取離畫面中心近的） */
    REVEAL_MAX_ZONES: 8,
    /**
     * 淡出範圍（以單位頭肩為中心的橢圓，2D 世界像素，隨單位的頭頂高度 projectionHeadHeight 縮放）：
     * 半寬、半高各是頭頂高度的這個倍數；中心在頭頂往下 CENTER_DROP 倍頭頂高度（頭加肩的中間）；
     * 橢圓內半徑的 CORE_RATIO 以內淡到最低，往外柔邊淡回不變。
     */
    REVEAL_RX_RATIO: 0.6,
    REVEAL_RY_RATIO: 0.5,
    REVEAL_CENTER_DROP: 0.2,
    REVEAL_CORE_RATIO: 0.45,
    /**
     * 淡到最低時障礙物的不透明度＝OBSTACLE_ALPHA_CUT（R3D_BRIDGE）的這個比例。小於 1 才會低於門檻：
     * 低於門檻的片段整個丟掉（深度與模板也讓出來，後面的單位不被它擋），所以中心是透空的，邊緣柔邊半透明。
     */
    REVEAL_MIN_OF_CUT: 0.5,
} as const;

/**
 * 單位衝刺拖曳光（engine/render3d/scene/units/UnitTrail）。
 * 路徑來源是 UnitFrame.ghosts（依賴 constants/units.ts 的 AFTERIMAGE.MAX_GHOSTS、ALPHA_NEAREST、LINGER_SEC），
 * 陣營色只讀 constants/palette.ts 的 TEAM_COLORS。
 */
export const R3D_TRAIL = {
    /** 光帶頭端（靠近單位腳底）的寬度（世界像素；經 WorldSpace.groundLength 依 R3D_SPACE.PX_PER_UNIT＝HEX_SIZE 換算成場景寬度，約半格寬） */
    HEAD_WIDTH_PX: 24,
    /** 光帶尾端（最舊軌跡點）的寬度（世界像素；小於 HEAD_WIDTH_PX，呈頭寬尾窄） */
    TAIL_WIDTH_PX: 4,
    /** 光帶頭端不透明度（0～1；高速期間滿值，停留期間乘 UnitFrame.ghosts[0].alpha ÷ AFTERIMAGE.ALPHA_NEAREST） */
    HEAD_ALPHA: 0.85,
    /** 光帶尾端不透明度（0～1；小於 HEAD_ALPHA，呈頭亮尾淡） */
    TAIL_ALPHA: 0.05,
    /** 光帶頭到尾不透明度的衰減次方（≥ 1；1＝線性，越大頭端越集中） */
    ALPHA_POWER: 1.4,
    /** 光帶中心離腳底地面抬升多少（世界像素；高於 R3D_BRIDGE.GROUND_LIFT_PX 避免與地塊頂面共面互搶深度） */
    RIBBON_LIFT_PX: 4,
    /** 起訖地面光環的基礎半徑（世界像素；依賴 HEX_SIZE，約半格略小） */
    RING_RADIUS_PX: 22,
    /** 光環淡出時外擴到的半徑倍率（≥ 1；1＝不外擴） */
    RING_EXPAND_SCALE: 1.25,
    /** 光環的內圈比例（0～1，相對外半徑；決定環帶粗細） */
    RING_INNER_RATIO: 0.62,
    /** 光環淡出的持續秒數（戰鬥時間；依賴 AFTERIMAGE.LINGER_SEC，小於 LINGER_SEC 讓起訖光環比光帶更短暫） */
    RING_DURATION_SEC: 0.35,
    /** 起點（最舊軌跡點）地面光環的不透明度（0～1） */
    START_RING_ALPHA: 0.65,
    /** 終點（單位腳底）地面光環的不透明度（0～1） */
    END_RING_ALPHA: 0.8,
    /** 地面光環離地塊頂面抬升多少（世界像素；高於 R3D_BRIDGE.GROUND_LIFT_PX 避免與地塊、棋座共面互搶深度） */
    RING_LIFT_PX: 2,
    /** 加法混合輸出到 HDR 緩衝的亮度倍率（依賴 R3D_POST.BLOOM_THRESHOLD＝1.2，頭端核心微進泛光、尾端自然落回門檻下） */
    HDR_GAIN: 1.4,
    /** 光帶與光環中線往白色混的比例（0～1；核心更亮而外緣維持陣營色） */
    CORE_WHITE_MIX: 0.35,
    /** 排在畫家橋（renderOrder 0，障礙物寫深度）之後、被擋住剪影（R3D_UNIT.XRAY_RENDER_ORDER＝2）之前 */
    RENDER_ORDER: 1,
    /** 動態頂點緩衝的初始與每次擴充容量（四邊形數；每隻衝刺單位最多 AFTERIMAGE.MAX_GHOSTS＋2 個，揮刀的再加 BLADE.QUADS） */
    CAPACITY_STEP: 64,
    /**
     * 刀光（ADR 0070）：刀掃過的面，跟著刀走。TAIL_S：留住前幾秒（戰鬥時間）的弧；QUADS：分幾段；
     * STEPS：每個模型的每個出手動作取樣幾格。從刀的幾成開始亮看 unitModels 的 BLADE_FROM。刀尖每秒走不到 SPEED[0] 個模型單位（單位高 2.2）看不見、到 SPEED[1] 全亮，
     * 所以抬手、定住、收刀自然沒有刀光。ALPHA、POWER：頭端多亮、往尾巴多快暗。WHITE：刀尖那一側往白色混幾成；
     * GAIN：在 HDR_GAIN 之外再乘多少（草地與沙地很亮，照拖曳光的亮度看不出來）
     */
    BLADE: { TAIL_S: 0.1, QUADS: 16, STEPS: 90, SPEED: [6, 17], ALPHA: 1, POWER: 1, WHITE: 0.8, GAIN: 2.4 },
} as const;

/**
 * 模板緩衝的值（只定義在這裡）：單位本體畫到的像素寫 UNIT；障礙物（寫深度的那一段）畫到的像素寫回 NONE
 * （單位被它蓋住了）；剪影只畫在 NONE 的像素，畫了就加一，同一個像素只畫一層（不重疊加深）。
 * 單位互相擋住的像素是 UNIT，所以單位擋單位不出剪影。
 */
export const R3D_STENCIL = {
    NONE: 0,
    UNIT: 1,
    /** 主角輪廓的獨立位元。輪廓的讀寫遮罩都只用這一位。 */
    OUTLINE: 0x80,
} as const;

export const R3D_MARKER = {
    /** 標記球的半徑（世界像素） */
    RADIUS_PX: 6,
    /** 不受光、不進色調映射以外的處理：洋紅，場景裡沒有別的東西是這個顏色 */
    COLOR: 0xff00ff,
} as const;

/**
 * 畫家橋的 3D 那一側（engine/render3d/bridge；ADR 0039）。這些值只影響深度（誰擋住誰）與貼圖的生命週期，
 * 不影響四邊形在螢幕上的位置（位置只由紀錄的平行四邊形決定）。
 */
export const R3D_BRIDGE = {
    /**
     * 網址參數：危害區直出（HAZARD op 不經記錄畫布，直接用共用的版面算法寫紀錄；seams.md 包 1）。
     * 沒設或 1＝直出；0＝走記錄畫布（對照組）；check＝兩條路都跑、逐筆比對（留下記錄畫布那一份）。
     */
    HAZARD_DIRECT_QUERY_KEY: 'hazdirect',
    /** 貼地的四邊形比所屬的地面高多少（世界像素）：和地塊頂面共面會互搶深度 */
    GROUND_LIFT_PX: 1,
    /**
     * 直立的四邊形沿地面往鏡頭推多少（未投影的世界像素）才不會被自己那隻單位的模型擋住：
     * 單位身體的半寬約＝單位的頭頂高度（59）× 點選框的半寬比（0.35）≈ 21，再留一成多。
     * 掛在單位身上的前層與空中的特效往前推這麼多，後層往後推這麼多。
     */
    UNIT_DEPTH_PX: 24,
    /** 加法（lighter）的線性 RGB 增益。 */
    ADD_GAIN: 1,
    /** 橋的段色是 0，兩遍都在 renderOrder 1 的標示與光帶之前。 */
    FX_WEIGHT_ORDER: 1 / 3,
    ADD_OVERLAP_ORDER: 2 / 3,
    /** 中性光冪次和開根後決定柔肩；下限和容差避開半浮點的捨入誤差。 */
    ADD_OVERLAP_POWER: 8,
    ADD_OVERLAP_POWER_SCALE: 64,
    ADD_OVERLAP_FLOOR: 0.25,
    ADD_OVERLAP_PRECISION: 0.012,
    /** 柔肩最多再容許的線性光量。 */
    ADD_OVERLAP_HEADROOM: 0.003,
    /** 顯示端只收受泛光推白的疊光中性色；亮部曲線以線性顯示 RGB 計。 */
    ADD_OVERLAP_DISPLAY_KNEE: 0.76,
    ADD_OVERLAP_DISPLAY_HEADROOM: 0.053,
    ADD_OVERLAP_DISPLAY_FULL: 0.055,
    /** 保色相開啟時，疊光在同亮度下補回的彩度幅度。 */
    ADD_OVERLAP_CHROMA: 0.5,
    /** 一張來源圖連續這麼多幀沒被畫到就釋放它的貼圖（約 10 秒；再用到時重新上傳，算一次 miss） */
    TEXTURE_IDLE_FRAMES: 600,
    /**
     * 世界解析度比主畫布低時（受限裝置：R3D_RESOLUTION），來源圖的像素數到這個數就先縮到世界解析度再上傳：
     * 零件圖是照主畫布的 DPR 烘的，世界用不到那麼細；小圖不縮（省不了多少，還多一次繪製）。
     */
    DOWNSCALE_MIN_PIXELS: 65536,
    /** 來源圖已烘焙倍率與目標 sourceScale 比值的容差（依賴 VFX_PARTS.NORMALIZE.QUANTIZE_EPS）：差距在容差內視為已達目標倍率，不再縮圖 */
    DOWNSCALE_EPS: 1e-4,
    /** 一個裁切狀態最多幾個半平面（和記錄畫布的上限一致：bridge/MaskRecorder 的 MAX_CLIP_PLANES） */
    MAX_CLIP_PLANES: 12,
    /** 一次繪製最多綁幾張來源圖（WebGL2 保證片段著色器至少 16 個貼圖單元；橋的材質沒有別的貼圖） */
    BATCH_TEXTURES: 16,
    /**
     * 帶裁切的四邊形（鋪設、危害區的逐格六角）在 BridgeGeometry 收縮到「裁切區域的外框」時，外框往外多留多少個
     * 場景緩衝像素（換成 2D 世界 px 再乘：1 ÷（鏡頭縮放 × 世界解析度）個世界 px 是一個緩衝像素）。
     * 依賴 bridgeShader 的裁切反鋸齒：邊外延最多 √2 ÷ 2 個緩衝像素（fwidth），再留一個像素給 MSAA 取樣與捨入。
     * 只能調大不能調小：小於約 1.7 會把反鋸齒帶切掉，逐像素比對（r3d:drape-clip）會紅。
     */
    CROP_MARGIN_BUFFER_PX: 2.5,
    /** 頂點緩衝一次長多少個四邊形 */
    CAPACITY_STEP: 256,
    /**
     * 障礙物那一段（OBSTACLE、不透明度混合）寫深度，片段不透明度低於這個值的丟掉（不寫深度也不畫）：
     * 單位被它擋住的部分才有深度可比（剪影）。soft 邊緣的半透明像素只混色、不寫深度。
     */
    OBSTACLE_ALPHA_CUT: 0.5,
} as const;

/**
 * 載入流程（ADR 0041）。
 * 不變式：非同步資產的「解碼到釋放來源」同時只有一件；抓檔（網路）可以並行，但抓好還沒處理的也算在抓檔名額裡，
 * 免得抓好的原始資料在記憶體裡排隊。
 */
export const R3D_LOAD = {
    /** 同時在抓或抓好等處理的資產上限（網路並行 2～3 個就夠吃滿頻寬，再多只是把原始資料堆在記憶體） */
    MAX_FETCH: 2,
    /** 桌機的上限：記憶體不是問題，解碼排隊時頻寬不要閒著 */
    MAX_FETCH_DESKTOP: 6,
    /** 開機時最多等主畫布拿到尺寸多久（毫秒）：平常一兩幀，背景分頁沒有畫面更新才會等滿 */
    SIZED_MAX_MS: 500,
    /**
     * 受限裝置（isMemoryConstrainedDevice）的帳本峰值上限（位元組）：沿用過關表「記憶體」列的換場峰值 192 MiB（MEASUREMENT.md §9 的 LIMITS），不新訂。
     * 記的是渲染器自己持有的 CPU 來源（零件畫布、解碼圖）與 GPU 副本（貼圖、renderbuffer）。
     */
    PEAK_BYTES: 192 * 1024 * 1024,
    /**
     * 桌機的上限：要放得下零件快取的滿載量兩份（CPU 畫布＋GPU 貼圖，依賴 VFX_PARTS.MAX_BYTES_BY_TIER 的 224 MiB）
     * 加上單位、障礙物、奧義、狀態圖約 110 MiB，不然 20 人混戰會一直丟掉再重傳。2026-12-23 在 4070 上 10v10 連打五個地形，平台值 536 MiB。
     */
    PEAK_BYTES_DESKTOP: 640 * 1024 * 1024,
    /**
     * 單一單位模型（glb）在 process 期間的暫存估計（位元組）：
     * 依賴匯出管線（tools/assets/units/pack.mjs，單檔約 0.5 MB）與單位圖集解碼
     * （512×512 RGBA＝1 MiB）。原本照 1024 圖集、2.1 MB 的檔估的值，現在偏寬，沒有調小。
     */
    UNIT_MODEL_TRANSIENT_BYTES: 12 * 1024 * 1024,
    /**
     * 閘門等場景素材、奧義各最多多久（毫秒）：到時還沒好就帶著已有的開打，其餘照舊在用到時載入（ADR 0041 第 7 條）。
     * 留到這麼久是給慢網路，不是給正常情況。
     */
    GATE_TIMEOUT_MS: 15000,
    /**
     * 單位模型自己的上限（毫秒）：缺了就只看得到血條和棋座，比多等一下難看，所以等得比別的久。
     * 依賴：二十一個模型實際下載約 5.9 MB，1 Mbps 要 47 秒，再留解碼。
     */
    UNIT_GATE_TIMEOUT_MS: 60000,
    /** 暖機送出去之後，最多再等顯示卡多久才開門（毫秒）；4070 上約 1 秒 */
    GPU_IDLE_TIMEOUT_MS: 5000,
    /** context 還原後每個單位圖集最多重抓幾次（網路斷了就停，下一次還原再從頭算） */
    ATLAS_RESTORE_TRIES: 3,
} as const;

/**
 * 世界（GL 畫布）的繪製解析度。主畫布（疊層與 HUD）的 DPR 仍由 getRenderDpr 決定（上限 RENDER_QUALITY.MAX_DPR）；
 * GL 畫布的 CSS 尺寸跟主畫布一樣，緩衝較小時由瀏覽器放大。
 */
export const R3D_RESOLUTION = {
    /**
     * 受限裝置（觸控）上世界的 DPR 上限（開案書 render-arch §4.5 的起步值；ADR 0039 的貼圖預算）。
     * 場景緩衝（HDR、多重取樣、泛光各級）的像素數跟著這個值的平方變。
     * 0.9＝原本的 1.5 × 0.6：iPhone 14 Pro 實測（?bench=split，最重回放）緩衝長寬乘 0.6（590×1043 → 354×626）時
     * 21.2 → 31.5 FPS，使用者 2026-12-01 實機看過 0.6 倍的畫面說可以接受（診斷紀錄 pixels-iphone，在主資料夾的 render-arch/diag）。
     * worldScale ＝ min(1, 這個值 ÷ 主畫布 DPR)；來源圖縮放 sourceScale 跟著 worldScale 走。要調回來只動這裡。
     */
    WORLD_MAX_DPR_CONSTRAINED: 0.9,
} as const;

/** 量測與復原（window.__R3D__） */
export const R3D_STATS = {
    /** context 還原後這段時間內的貼圖上傳算「還原時重傳」，不算穩態（毫秒） */
    RESTORE_GRACE_MS: 3000,
    /** 模擬 context 遺失後多久還原（毫秒） */
    LOSS_RESTORE_DELAY_MS: 1000,
} as const;

/**
 * 後製的加料（last-mile 提案 P5、P7；畫面選項 tiltShift、halftone，預設開，ADR 0050）：移軸景深（微縮模型感）、全螢幕細網點。
 * 移軸用 postprocessing 內建的 TiltShiftEffect，網點是自寫的 HalftoneEffect，都併在泛光與色調映射同一個 EffectPass。
 */
export const R3D_POST_PROPOSALS = {
    TILT: {
        /**
         * 清楚帶跟著島（使用者 12-09 手機直向：固定畫面高比例時島只占中段，螢幕 3/4 都糊）：每幀把島的包圍盒
         * （戰場中心 ± 半徑、最高頂面到柱底 BASE_DEPTH，不含島底鐘形）投到畫面，清楚帶蓋住島上下緣之間的 ISLAND_COVER；
         * 羽化寬 FEATHER（畫面高的一半＝1，postprocessing TiltShiftEffect 的單位）；帶外只糊漂浮小島與島的最上、最下緣。
         * 模糊核照 CSS 像素：模糊量乘「緩衝像素 ÷ CSS 像素」，手機高 DPR 和桌機糊得一樣多。ROTATION＝帶的旋轉（弧度）。
         */
        ROTATION: 0,
        ISLAND_COVER: 0.9,
        FEATHER: 0.2,
    },
    DOTS: {
        /** 網點格寬（緩衝像素）、網格角度（弧度）、網點處壓暗多少、全黑處網點半徑與柔邊（格寬的比例） */
        CELL_PX: 3,
        ANGLE: 0.6,
        STRENGTH: 0.072,
        MAX_RADIUS: 0.45,
        SOFT: 0.08,
    },
} as const;

/**
 * 戰場上空飄落的小東西（AmbientFall；last-mile 提案 P6，畫面選項 ambientFall，預設開）。一個 InstancedMesh、一次繪製。
 * 場景單位；speed 為負＝往上飄（熔岩的灰燼）。顏色是 sRGB 十六進位。
 */
/** 小骷髏的零件（頭顱半徑約 1，臉朝 +Z）：hole 是眼窩、鼻孔、牙縫；mirror 左右各一個（x、tilt 反過來） */
interface SkullPart {
    shape: 'ball' | 'tube' | 'cone' | 'box';
    dims: readonly number[];
    at: readonly [number, number, number];
    size: readonly [number, number, number];
    tilt: number;
    hole: boolean;
    mirror: boolean;
}
const SKULL_PARTS: readonly SkullPart[] = [
    { shape: 'ball', dims: [1, 20, 14], at: [0, 0.3, 0], size: [0.98, 0.88, 1], tilt: 0, hole: false, mirror: false },            // 頭顱
    { shape: 'tube', dims: [0.62, 0.5, 0.75, 14], at: [0, -0.62, 0.18], size: [1, 1, 0.85], tilt: 0, hole: false, mirror: false }, // 上下顎
    { shape: 'ball', dims: [0.3, 10, 8], at: [0.66, -0.2, 0.5], size: [0.9, 0.7, 0.8], tilt: 0, hole: false, mirror: true },       // 顴骨
    { shape: 'ball', dims: [0.33, 12, 10], at: [0.4, 0.08, 0.78], size: [1, 1.05, 0.5], tilt: 0.25, hole: true, mirror: true },    // 眼窩
    { shape: 'cone', dims: [0.13, 0.24, 3], at: [0, -0.28, 0.93], size: [1, 1, 0.5], tilt: 0, hole: true, mirror: false },         // 鼻孔
    { shape: 'box', dims: [0.035, 0.34, 0.1], at: [0.09, -0.82, 0.68], size: [1, 1, 1], tilt: 0, hole: true, mirror: true },       // 牙縫
    { shape: 'box', dims: [0.035, 0.34, 0.1], at: [0.27, -0.82, 0.68], size: [1, 1, 1], tilt: 0, hole: true, mirror: true },
];

/** 頭頂的立體標記（HeadMarks）：暈眩的星星、恐懼的骷髏 */
export const R3D_HEAD_MARK = {
    /** 同時最多幾隻有標記（緩衝長度） */
    MAX_UNITS: 64,
    /** 在單位的剪影與輪廓之後：標記寫深度，排在前面會被當成擋住單位的東西 */
    RENDER_ORDER: R3D_UNIT.OUTLINE_GLOW_RENDER_ORDER + 1,
    /** 頂點多半跟著頭骨（權重總和）才算頭；頭頂取這些頂點高度的第幾分位 */
    HEAD_OWNED: 0.6,
    TOP_QUANTILE: 0.98,
    /** 剩下的時間少於持續時間的這個比例時縮小。開頭不長大：每一刻都被重新套上的控場會一直停在 0 */
    SHRINK: 0.08,
    /** 血條容器的下緣在血條錨點（HUD_ANCHOR.barHeadMargin）下面多少（px） */
    BAR_BELOW_ANCHOR_PX: 12,
    /** 烘進頂點色的光從哪裡來（標記自己的座標：右、上、朝鏡頭） */
    LIGHT: [-0.45, 0.75, 0.5],
    /** 暈眩 */
    STARS: {
        COUNT: 3,
        POINTS: 5,
        /** 外接圓半徑、繞行半徑、離頭頂多高、上下起伏（px） */
        SIZE_PX: 6.2,
        ORBIT_PX: 12,
        LIFT_PX: 6,
        WAVE_PX: 0.8,
        /** 繞行、自轉、左右擺（弧度／秒）；擺多大、往後仰多少（弧度） */
        SPEED: 4.2,
        SPIN: 1.6,
        YAW_SPEED: 3,
        YAW_RAD: 0.6,
        PITCH_RAD: 0.15,
        /** 凹角的半徑、尖頂的高度（外接圓半徑的倍數） */
        INNER: 0.46,
        RIDGE: 0.5,
        INK_SCALE: 1.24,
        LIT: '#fff07a',
        DARK: '#f0a800',
        INK: '#3d1f04',
        /** 拖在後面的光：多長（弧度）、多厚（px，中線到邊）、尾端收尖與淡出的次方 */
        TRAIL: { ARC_RAD: 1.8, HALF_PX: 3.2, STEPS: 28, TAPER: 0.7, FADE: 1.3, COLOR: '#ffe98a' },
    },
    /** 恐懼 */
    SKULL: {
        PARTS: SKULL_PARTS,
        SIZE_PX: 6,
        LIFT_PX: 11,
        TOWARD_CAMERA_PX: 20,
        /** 浮動、發抖（px，弧度／秒） */
        BOB_PX: 1.4,
        BOB_SPEED: 3.2,
        SHIVER_PX: 0.35,
        SHIVER_SPEED: 23,
        /** 左右看、歪頭（弧度，弧度／秒） */
        YAW_RAD: 0.45,
        YAW_SPEED: 1.7,
        ROLL_RAD: 0.12,
        ROLL_SPEED: 2.3,
        PITCH_RAD: 0.12,
        INK_SCALE: 1.09,
        LIT: '#e2d6fa',
        DARK: '#8a70c4',
        HOLE: '#2b1160',
        INK: '#24103f',
    },
} as const;

export const R3D_AMBIENT_FALL = {
    /** 實例上限（緩衝長度） */
    MAX: 160,
    SEED: 0x5eed_fa11,
    /** 飄的範圍：戰場半徑 × 這個比例的圓柱，離戰場中心高 BASE_Y～BASE_Y＋HEIGHT */
    SPREAD_OF_RADIUS: 1.1,
    BASE_Y: -0.5,
    HEIGHT: 7,
    /** 左右擺動頻率（每秒弧度）與 z 方向的擺動比例 */
    SWAY_FREQ: 1.3,
    SWAY_Z: 0.4,
    /** 旋轉軸往上偏一點（片子比較常是平的） */
    AXIS_LIFT: 0.6,
    /** 大小的下限比例（0～1，1＝每片一樣大）與亮度抖動 */
    SIZE_MIN: 0.55,
    COLOR_JITTER: 0.25,
    OPACITY: 0.9,
    /** 畫在特效之前、單位之後（同障礙物的透明批次） */
    RENDER_ORDER: 0,
    BIOMES: {
        FOREST: { count: 120, color: 0xf3e6ea, glow: 0.35, speed: 0.45, sway: 0.35, spin: 2.2, size: 0.22, aspect: 0.7 },
        DESERT: { count: 80, color: 0xd9c49a, glow: 0.1, speed: 0.6, sway: 0.6, spin: 1.2, size: 0.12, aspect: 1 },
        ICE: { count: 160, color: 0xf4f8ff, glow: 0.5, speed: 0.55, sway: 0.25, spin: 1.0, size: 0.15, aspect: 1 },
        MAGMA: { count: 110, color: 0xff8a3a, glow: 1.4, speed: -0.5, sway: 0.2, spin: 0.8, size: 0.1, aspect: 1 },
        VOID: { count: 100, color: 0xc7a6ff, glow: 1.2, speed: -0.25, sway: 0.3, spin: 0.6, size: 0.11, aspect: 1 },
    } as Partial<Record<SceneTheme['textureType'], { count: number; color: number; glow: number; speed: number; sway: number; spin: number; size: number; aspect: number }>>,
} as const;

/** 3D 即時運算的奧義（engine/render3d/fx/LiveUlts.ts，ADR 0059） */
export const R3D_LIVE_ULT = {
    /** 除錯旗標：?ults=0 不下載也不編譯，3D 的奧義全部播連續圖（實機 A/B 與退回用） */
    QUERY_KEY: 'ults',
    /** 在橋的疊光扣除（R3D_BRIDGE.ADD_OVERLAP_ORDER）與單位標記之後、單位剪影（XRAY_RENDER_ORDER）之前 */
    RENDER_ORDER: 1.5,
    /** 特效內部的先後壓進上面那一格 */
    INNER_ORDER_STEP: 0.001,
    /** 參考包的細節級別（0 最細～3）；觸控裝置降一級 */
    LOD: 0,
    LOD_CONSTRAINED: 1,
    /** 亮部超過 1 多少（泛光門檻 R3D_POST.BLOOM_THRESHOLD 1.2）：起手、命中那一刻、之後；命中的那一份照 FALL_S 退 */
    HOT: { WINDUP: 0, PEAK: 1.3, REST: 0.12, FALL_S: 0.11 },
    /** 特效自己發的光：半徑＝畫面寬 × 比例（世界像素），亮度分起手、命中、之後 */
    LIGHT: { RADIUS_OF_WIDTH: 0.1, HEIGHT_PX: 30, WINDUP: [0.12, 0.3], PEAK: 0.8, REST: 0.4 },
} as const;
