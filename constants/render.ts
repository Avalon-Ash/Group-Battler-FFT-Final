// ╔══════════════════════════════════════════════════════════╗
// ║  constants/render.ts — 渲染效能、快取、品質與光暈常數 SSOT ║
// ║  職責：定義渲染效能診斷、液面快取、自適應品質與光暈快取     ║
// ╚══════════════════════════════════════════════════════════╝

/**
 * 渲染效能診斷與量測參數 SSOT。
 */
export const RENDER_PERF = {
    QUERY_KEY: 'perf',
    EMA_ALPHA: 0.1,
    HISTORY_FRAMES: 60,
    HISTORY_WINDOW_MS: 2000,
    SPIKE_THRESHOLD_MS: 16.7,
    SPIKE_RING_SIZE: 64,
    /** 每幀依序計時的段（RenderStats）：world＝這一幀的資料到 GL 提交，overlay+hud＝主畫布的疊層。第一段開始＝一幀開始 */
    PHASES: ['world', 'overlay+hud'] as const,
} as const;

/** 漂浮位移的量化與液面循環影格的快取 */
export const RENDER_CACHE = {
    /** 漂浮地形位移的量化步距（px；VisualMath.floatBobAt） */
    FLOAT_STEP: 0.5,
    /** 液面循環影格（TerrainLoopAtlas）同時快取的組數上限（顏色 x layout x 量化強度）；每組約 2 MB，LRU 淘汰 */
    LOOP_LIQUID_SLOTS: 16,
    /** 液面循環影格排成一張圖的最大寬度（px）；超過就換行 */
    LOOP_SHEET_MAX_W: 2048,
} as const;

/**
 * 渲染解析度與自適應品質調度參數 SSOT。
 */
export const RENDER_QUALITY = {
    MAX_DPR: 2,
    DEFAULT_DPR: 1,
    IGNORE_FRAME_MS: 250,
    /** 降階門檻：幀間隔平均 > 14ms（約 < 70 FPS）持續 DOWN_HOLD_S 才降階；一般 100+ FPS 遊玩不得降畫質（僅應付真正的瞬間掉幀） */
    DOWN_MS: 14,
    /**
     * 降到解析度階層（2／3，畫面變糊）的門檻：幀間隔平均 > 22ms（約 < 45 FPS）。0→1 不動解析度，用 DOWN_MS。
     * 2026-10-19「放著不動越跑越糊」：以前所有階層共用 14ms，偶發重場面就把解析度降下去。
     */
    DOWN_RES_MS: 22,
    /**
     * 降階門檻至少是「螢幕刷新週期 × DOWN_REFRESH_RATIO」：幀間隔被 vsync 鎖在刷新週期，60 Hz 螢幕永遠 ≥ 16.7ms，
     * 以前一律被判成掉幀而降到最低階。刷新週期＝最短幀間隔（衰減最小值，每幀往上回彈 REFRESH_DECAY），
     * ×REFRESH_TOL 後對齊到 DISPLAY_PERIODS_MS 中不超過它的最大值（找不到更大的就用 60 Hz）。
     */
    DOWN_REFRESH_RATIO: 1.4,
    REFRESH_DECAY: 0.002,
    REFRESH_TOL: 1.1,
    DISPLAY_PERIODS_MS: [4.17, 6.06, 6.94, 8.33, 11.11, 13.33, 16.67] as readonly number[],
    /** 升階冷卻加倍（upBackoff）每 BACKOFF_DECAY_S 秒沒有再降階就減一級；以前只增不減，降過幾次就永久卡在低畫質 */
    BACKOFF_DECAY_S: 60,
    DOWN_HOLD_S: 2,
    /** 升階門檻：主執行緒耗時 < 9ms（與 vsync 無關的工作時間） */
    UP_MS: 9,
    UP_HOLD_S: 12,
    COOLDOWN_S: 15,
    /** Frames during the first seconds are ignored (JIT warm-up, sprite baking). */
    STARTUP_GRACE_S: 5,
    /** Max exponent of the upgrade-cooldown doubling after an upgrade is immediately undone. */
    MAX_UP_BACKOFF: 4,
    WINDOW_FRAMES: 60,
    TIER_SCALES: [1.0, 1.0, 0.75, 0.5] as const,
    QUERY_KEY: 'quality',
    /** 網址 ?interp=0 關掉兩個模擬 tick 之間的畫面插值（UnitFrameStore.build，契約 R1），給實機 A/B 與診斷 */
    INTERP_QUERY_KEY: 'interp',
} as const;

/**
 * 效能五：每幀熱點去除用的快取參數 SSOT
 * （單位漸層快取、預烘焙光暈文字）
 */
export const RENDER_HOTSPOT_CACHE = {
    MAX_UNIT_GRADIENTS: 128,
    MAX_GLOW_TEXT_SPRITES: 192,
    /** 光暈文字烘焙縮放的量化級距（裝置像素 / 使用者單位） */
    GLOW_SCALE_STEP: 0.125,
    GLOW_SCALE_MIN: 0.25,
    GLOW_SCALE_MAX: 4,
    /** shadowBlur 擴散範圍約為 blur 值；四周保留 blur × 此倍率的裝置像素 */
    GLOW_PAD_PER_BLUR: 1.5,
    /** 文字盒四周額外留白（以字級 em 計，涵蓋斜體外伸與上下緣） */
    GLOW_TEXT_MARGIN_EM: 0.5,
} as const;

/** 技能呼喊（SHOUT）光暈參數：原 TextPainter 內 shadowBlur 字面值 */
export const SHOUT_GLOW = {
    CAST_BLUR: 10,
    ULT_BLUR: 20,
    SCAN_BLUR: 15,
    SCAN_WIDTH: 3,
    SUCCESS_BLUR: 15,
    /** SUCCESS 昇華光暈隨壽命遞減，模糊量以此級距量化以重用 sprite */
    SUCCESS_BLUR_STEP: 3,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const RENDER_LIST_PARAM = {
    /** 預配置繪製操作數（個） */
    INITIAL_CAPACITY: 8000,
    /** 操作池每次擴充數（個） */
    GROWTH_CAPACITY: 1000,
    /** 排序座標正值偏移（px） */
    SORT_Y_OFFSET: 10000,
    /** 排序座標整數化倍率（鍵／px） */
    SORT_Y_SCALE: 100,
    /** 單位排序雜湊截取長度（字元） */
    ID_SUFFIX_LENGTH: 4,
    /** 單位排序雜湊解析基數（進位） */
    ID_RADIX: 36,
    /** 單位排序雜湊桶數（個） */
    ID_BUCKETS: 100,
    /** 單位同鍵排序微調（鍵／桶） */
    ID_TIEBREAK: 0.00001,
    /** 永遠置頂的高度門檻（px） */
    TOP_Z_THRESHOLD: 600,
    /** 永遠置頂的排序偏移（鍵） */
    TOP_SORT_BIAS: 100000000,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const ANIMATION_PARAM = {
    /** 受擊動畫切入計時門檻（秒） */
    HIT_THRESHOLD_S: 0.05,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const RENDER_STATS_PARAM = {
    /** 計算幀率的幀時間下限（毫秒） */
    MIN_FRAME_MS: 0.1,
    /** 保留的統計影格數（幀） */
    HISTORY_FRAMES: 240,
    /** 最慢影格平均的取樣比例（比例） */
    LOW_FPS_FRACTION: 0.01,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const GRID_TRANSITION_PARAM = {
    /** 退場轉場進度超過此值就不再畫地塊（比例） */
    OUT_SKIP_T: 0.95,
    /** 轉場位移超過此值的地塊不畫（px） */
    CULL_OFFSET_PX: 800,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const RENDER_DISPATCH_PARAM = {
    /** 掉落深度變暗的距離：z 為負時亮度＝1 − |z| ÷ 此值（px；RenderList.terrainFallFade） */
    Z_FADE_DIST_PX: 800,
} as const;

/** 轉場黑幕（RenderPipeline.drawBlackout，最上層）：OUT 時漸入、IN 時漸出的秒數，與顏色 */
export const TRANSITION_BLACKOUT = {
    FADE_S: 0.35,
    COLOR: '#000000',
} as const;

