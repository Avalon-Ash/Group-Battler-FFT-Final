// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/config — M0 試作頁的參數（這一頁的唯一來源）            ║
// ║  職責：場景尺寸、光、後製、量測視窗的數值都在這裡命名。          ║
// ║  上游：docs/plans/render-arch.md §5 M0。這一頁不進遊戲本體，     ║
// ║        不讀也不寫 engine/、constants/。                          ║
// ╚══════════════════════════════════════════════════════════════════╝

/** 等距投影：正交相機的仰角。sin(30°) = 0.5 = 遊戲的 ISO_SCALE_Y（docs/DECISIONS.md §1） */
export const CAMERA = {
    ELEVATION_DEG: 30,
    /** 相機離場景中心的距離（正交相機下只影響近遠平面，不影響大小） */
    DISTANCE: 60,
    NEAR: 0.1,
    FAR: 200,
    /** 線性霧：從戰場中心往後多遠開始、多遠到最濃（世界單位，沿視線） */
    FOG_START: 2,
    FOG_RANGE: 16,
    /** 畫面高度對應的世界單位（縮放 1 時） */
    VIEW_HEIGHT: 17,
    /** 畫面寬度至少要容納的世界單位（直向螢幕用它決定視野，戰場才不會被切掉） */
    VIEW_WIDTH: 27,
    /** 鏡頭看向戰場中心上方這麼高的地方 */
    FOCUS_Y: 0.6,
    ZOOM_MIN: 0.5,
    /** 上限放寬到能貼近看單一單位的造型 */
    ZOOM_MAX: 16,
    ZOOM_STEP: 1.15,
} as const;

/** 六角戰場 */
export const BOARD = {
    /** 半徑 7 → 3r²+3r+1 = 169 格，和現況凍結戰鬥的地塊數相同 */
    RADIUS: 7,
    /** 六角外接圓半徑（世界單位） */
    HEX_SIZE: 1,
    /** 一階高度 */
    STEP_HEIGHT: 0.45,
    MAX_STEPS: 3,
    /** 柱子往下延伸多深（戰場浮在虛空裡的厚度） */
    BASE_DEPTH: 3.5,
    /** 高度雜訊的空間頻率 */
    NOISE_SCALE: 0.32,
    /** 頂面往內縮一點，格與格之間露出一條暗縫當格線 */
    TOP_INSET: 0.96,
    /** 側面底部的頂點色（越往下越暗，假裝接觸遮蔽） */
    SIDE_BOTTOM_SHADE: 0.25,
    SIDE_TOP_SHADE: 0.72,
    /** 頂面每格亮度的隨機幅度 */
    TOP_JITTER: 0.07,
    OBSTACLES: 20,
} as const;

/** 單位 */
export const UNITS = {
    COUNT_DEFAULT: 20,
    COUNT_STRESS: 40,
    /** KayKit 模型高約 2.4 單位，縮到約 1.4 格高 */
    SCALE: 0.62,
    /** 棋座：比格子小一圈的六角環（貼在格面上一點點，避免和頂面搶深度） */
    BASE_RADIUS: 0.66,
    BASE_INNER_RADIUS: 0.5,
    BASE_HEIGHT: 0.03,
    /** 最低受光：自發光用底色貼圖乘這個強度，暗處不會變成黑剪影 */
    MIN_LIGHT: 0.18,
    /** 描邊（反轉外殼）沿法線外推的距離（模型空間） */
    OUTLINE_WIDTH: 0.028,
    /** 動作循環：每個動作播幾秒後換下一個 */
    CLIP_HOLD_S: 2.4,
    CROSSFADE_S: 0.25,
    HUD_BAR_LIFT: 1.75,
    /** 排排站：預設面向（繞 Y 軸，度；45＝現役精靈的東南向）與兩排各在第幾列 */
    LINEUP_YAW_DEG: 45,
    LINEUP_ROWS: [0, 2] as const,
    /** 轉一圈：站幾個、每個多轉幾度（弧度） */
    TURN_COUNT: 4,
    TURN_STEP: Math.PI / 2,
} as const;

/** 主光陰影 */
export const SHADOW = {
    MAP_SIZE: 1024,
    /** 陰影相機要包住整個戰場 */
    FRUSTUM: 13,
    NEAR: 1,
    FAR: 60,
    BIAS: -0.0006,
    NORMAL_BIAS: 0.03,
    SUN_DISTANCE: 28,
} as const;

/** 點光池（模擬技能特效與危害的光） */
export const LIGHT_POOL = {
    DEFAULT: 4,
    CHOICES: [0, 4, 6, 8] as const,
    DISTANCE: 5.5,
    DECAY: 2,
    HEIGHT: 1.1,
    /** 每盞光沿戰場繞圈的半徑與角速度 */
    ORBIT_RADIUS: 5.2,
    ORBIT_SPEED: 0.35,
    /** 兩個頻率疊加的閃爍 */
    FLICKER_BASE: 0.82,
    FLICKER_A: 0.12,
    FLICKER_B: 0.06,
    FLICKER_FREQ_A: 7,
    FLICKER_FREQ_B: 19,
    /** 光球本體（自發光，要亮過泛光門檻） */
    ORB_RADIUS: 0.14,
    ORB_EMISSIVE: 6,
} as const;

/** 後製 */
export const POST = {
    BLOOM_THRESHOLD: 1.2,
    BLOOM_SMOOTHING: 0.25,
    BLOOM_INTENSITY: 0.9,
    BLOOM_RADIUS: 0.7,
    /** 多重取樣的樣本數（反鋸齒開啟時） */
    MSAA_SAMPLES: 4,
} as const;

/** 明暗三檔：使用者在實機上挑（開案書 §2.1 的工作假設是「黃昏」） */
export type LookName = 'bright' | 'dusk' | 'dark';

export interface Look {
    label: string;
    background: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    sunColor: number;
    sunIntensity: number;
    fillColor: number;
    fillIntensity: number;
    poolColor: number;
    poolIntensity: number;
    fogColor: number;
    /** 線性霧在戰場最遠處的濃度（0～1）；正交相機下每個像素離相機差不多遠，指數霧會整片蓋掉 */
    fogFar: number;
    exposure: number;
    /** 地塊頂面與側面的底色 */
    tileTop: number;
    tileSide: number;
    obstacle: number;
}

export const LOOKS: Record<LookName, Look> = {
    bright: {
        label: '明亮',
        background: 0x8fb6d8,
        hemiSky: 0xcfe4ff, hemiGround: 0x5a6a50, hemiIntensity: 1.5,
        sunColor: 0xfff1d6, sunIntensity: 2.6,
        fillColor: 0x9db8e0, fillIntensity: 0.5,
        poolColor: 0xffb060, poolIntensity: 8,
        fogColor: 0x8fb6d8, fogFar: 0.25,
        exposure: 1.0,
        tileTop: 0x6f9a55, tileSide: 0x6b5a48, obstacle: 0x4f7a48,
    },
    dusk: {
        label: '黃昏',
        background: 0x10131f,
        hemiSky: 0x7d93cd, hemiGround: 0x24283a, hemiIntensity: 1.5,
        sunColor: 0xffc58a, sunIntensity: 3.2,
        fillColor: 0x4a5f96, fillIntensity: 0.35,
        poolColor: 0xff9646, poolIntensity: 14,
        fogColor: 0x1a2136, fogFar: 0.45,
        exposure: 1.1,
        tileTop: 0x5c8a5a, tileSide: 0x3c3a44, obstacle: 0x3f6a4c,
    },
    dark: {
        label: '偏暗',
        background: 0x04060c,
        hemiSky: 0x4b5f96, hemiGround: 0x0c0e14, hemiIntensity: 0.9,
        sunColor: 0xa9c0f6, sunIntensity: 1.7,
        fillColor: 0x34446e, fillIntensity: 0.25,
        poolColor: 0xff8a3a, poolIntensity: 20,
        fogColor: 0x080b14, fogFar: 0.6,
        exposure: 1.15,
        tileTop: 0x3c5a45, tileSide: 0x2a2a34, obstacle: 0x2c4638,
    },
};

/** 陣營色（棋座自發光） */
export const FACTION = {
    BLUE: 0x2f6bff,
    RED: 0xd8342a,
    /** 棋座自發光強度（黃昏與偏暗時要亮過環境） */
    BASE_EMISSIVE: 1.6,
} as const;

/** 量測 */
export const STATS = {
    /** 統計視窗：最近幾秒的幀 */
    WINDOW_S: 10,
    /** 面板多久重算一次 */
    REFRESH_MS: 500,
    /** 長跑紀錄：每隔幾秒結算一筆（中位 FPS、p95、1% low、最長單幀），看發熱後掉多少 */
    LOG_INTERVAL_S: 30,
    /** 長跑紀錄最多留幾筆（30 秒一筆，80 筆＝40 分鐘） */
    LOG_MAX: 80,
    /** 低於這個幀數的統計不顯示（剛換設定時） */
    MIN_FRAMES: 30,
    /** 幀間隔超過這麼久，當成頁面被暫停（切到別的 App、切分頁），不算進幀率統計，另外計數 */
    GAP_MS: 1000,
    /** context 還原後這段時間內的貼圖上傳算「還原時重傳」，不算穩態 */
    RESTORE_GRACE_MS: 3000,
    P95: 0.95,
    P99: 0.99,
    MS_PER_S: 1000,
} as const;

/** 解析度 */
export const DPR = {
    DEFAULT_CAP: 1.5,
    CHOICES: [1, 1.5, 2, 3] as const,
    /** 疊層 HUD 畫布的上限（開案書 §4.8） */
    HUD_CAP: 2,
} as const;

/** 壓力測試 */
export const STRESS = {
    REBUILDS: 10,
    /** 模擬 context 遺失後多久還原 */
    RESTORE_DELAY_MS: 1000,
} as const;
