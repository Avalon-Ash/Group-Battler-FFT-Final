// ╔══════════════════════════════════════════════════════════╗
// ║  constants/render3d — 新渲染器（engine/render3d/）的參數   ║
// ║  職責：場景比例、相機、陰影、後製、參考地塊、暫定外觀的    ║
// ║        數值都在這裡命名（ADR 0037、開案書 render-arch）。  ║
// ║  [ARCH] 不經 constants.ts 轉發：只有延後載入的             ║
// ║  engine/render3d/** 直接 import 本檔。理由是轉發檔的匯出   ║
// ║  清單與值被 tests/constants-snapshot.json 逐項鎖住，新     ║
// ║  渲染器的參數還會大改；不是體積（LIGHTING 經轉發也沒進     ║
// ║  進入點）。快照退役後可以搬回轉發檔。                      ║
// ║  開關的網址鍵在 RENDER_QUALITY.R3D_QUERY_KEY。             ║
// ║  [ARCH] 場景比例與相機仰角是導出值：改 HEX_SIZE、          ║
// ║  ISO_SCALE_Y 會一起動，K2 投影等價（RenderSpec §15）才成立。║
// ╚══════════════════════════════════════════════════════════╝

import { HEX_SIZE, ISO_SCALE_Y } from './geometry';

/** 座標（engine/render3d/WorldSpace 是唯一的讀者） */
export const R3D_SPACE = {
    /** 1 個場景單位＝幾個世界像素。取六角外接圓半徑：一格的半徑是 1，試作頁調好的光與陰影偏移可以直接沿用 */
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
    MAP_SIZE: 1024,
    /** 陰影相機包住戰場：半邊長＝戰場半徑加這麼多（場景單位） */
    FRUSTUM_MARGIN: 3,
    NEAR: 1,
    FAR: 120,
    BIAS: -0.0006,
    NORMAL_BIAS: 0.03,
    /** 主光離戰場中心的距離（場景單位） */
    SUN_DISTANCE: 60,
} as const;

/** 光的方向（指向光源；場景座標 X 右、Y 上、Z 朝鏡頭）。主光固定左上偏前（docs/ART_SPEC.md §1） */
export const R3D_LIGHT_DIR = {
    SUN: [-0.55, 0.72, 0.42],
    FILL: [0.6, 0.35, -0.5],
} as const;

/** 後製（開案書 §4.5） */
export const R3D_POST = {
    BLOOM_THRESHOLD: 1.2,
    BLOOM_SMOOTHING: 0.25,
    BLOOM_INTENSITY: 0.9,
    BLOOM_RADIUS: 0.7,
    /** 多重取樣的樣本數（使用者的 iPhone 上限是 4，tools/ui-e2e/ios-profile.json） */
    MSAA_SAMPLES: 4,
} as const;

/** 參考地塊（第 1 步的受光幾何；第 2 步換成各地形的正式地塊） */
export const R3D_TILE = {
    /** 頂面往內縮一點，格與格之間露出一條暗縫當格線 */
    TOP_INSET: 0.96,
    /** 側面的頂點色：越往下越暗（烘進頂點的接觸遮蔽） */
    SIDE_TOP_SHADE: 0.72,
    SIDE_BOTTOM_SHADE: 0.25,
    /** 柱子在高度 0 以下再往下延伸多深（場景單位） */
    BASE_DEPTH: 3.5,
    /** instance 緩衝一次配幾根的倍數（格數變多時整批重建，不逐根長） */
    CAPACITY_STEP: 64,
} as const;

/**
 * 暫定外觀「黃昏」（試作頁 proto3d/config.ts 的 dusk，使用者 2026-11-29 實機看過的那一檔）。
 * 第 6 步換成每個地形一列的群系表（開案書 §4.4），這個常數到時刪掉。
 */
export const R3D_LOOK = {
    background: 0x10131f,
    hemiSky: 0x7d93cd,
    hemiGround: 0x24283a,
    hemiIntensity: 1.5,
    sunColor: 0xffc58a,
    sunIntensity: 3.2,
    fillColor: 0x4a5f96,
    fillIntensity: 0.35,
    exposure: 1.1,
    tileTop: 0x5c8a5a,
    tileSide: 0x3c3a44,
} as const;

/** 對位標記（window.__R3D__.setMarkers；tools/ui-e2e/runtime-smoke 用它驗兩張畫布重合） */
export const R3D_MARKER = {
    /** 標記球的半徑（世界像素） */
    RADIUS_PX: 6,
    /** 不受光、不進色調映射以外的處理：洋紅，場景裡沒有別的東西是這個顏色 */
    COLOR: 0xff00ff,
} as const;

/** 量測與復原（window.__R3D__） */
export const R3D_STATS = {
    /** context 還原後這段時間內的貼圖上傳算「還原時重傳」，不算穩態（毫秒） */
    RESTORE_GRACE_MS: 3000,
    /** 模擬 context 遺失後多久還原（毫秒） */
    LOSS_RESTORE_DELAY_MS: 1000,
} as const;
