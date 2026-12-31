// ╔══════════════════════════════════════════════════════════╗
// ║  camera — 鏡頭的全部參數（ADR 0086）                       ║
// ║  上半：使用者能調的（CAMERA_USER）。範圍、預設、設定視窗   ║
// ║  的字只在這裡；值存在 DirectorSystem.user，只經指令        ║
// ║  SET_CAMERA_USER 改，夾範圍與存檔只在 settings/cameraUser。║
// ║  下半：內部設計值，使用者看不到。                          ║
// ╚══════════════════════════════════════════════════════════╝

// ── 使用者參數 ────────────────────────────────────────────────

/** 欄位 id＝SET_CAMERA_USER 的欄位名＝設定視窗的欄位 id */
export const CAMERA_USER = {
    auto: { label: '自動運鏡', hint: '平常看全場，奧義才推近', default: true },
    /** 觀戰全景的倍率：1＝剛好框住所有活著的人；大於 1 會切掉外圍，鏡頭改以單位為中心 */
    closeness: { label: '鏡頭遠近', hint: '觀戰時。100% 剛好框住所有人', default: 1, min: 0.8, max: 1.6, step: 0.05 },
    /** 鏡頭追上目標位置的速度（每秒；越小越慢越重） */
    follow: { label: '跟隨速度', hint: '越小越慢越穩', default: 3, min: 0.5, max: 8, step: 0.1 },
    /** 震動倍率，0＝不震 */
    shake: { label: '震動強度', hint: '0% 不震', default: 1, min: 0, max: 1.5, step: 0.05 },
} as const;

/** localStorage 的鍵 */
export const CAMERA_USER_STORAGE_KEY = 'tactical_camera';

export interface CameraUserValues {
    auto: boolean;
    closeness: number;
    follow: number;
    shake: number;
}

export const CAMERA_USER_DEFAULTS: Readonly<CameraUserValues> = {
    auto: CAMERA_USER.auto.default,
    closeness: CAMERA_USER.closeness.default,
    follow: CAMERA_USER.follow.default,
    shake: CAMERA_USER.shake.default,
};

// ── 內部設計值 ────────────────────────────────────────────────

/** 倍率的硬範圍，與滾輪、觸控的輸入步幅（100 px 或一格滾輪＝1.15 倍） */
export const CAMERA_ZOOM = {
    min: 0.4, max: 3, wheelFactor: 1.15, wheelPixels: 100, linePixels: 16, pagePixels: 800,
    /** 使用者自己縮放時追上的速度（每秒） */
    manualStiffness: 18,
    doubleTapMs: 300, tapMaxMs: 250, tapDistance: 24,
} as const;

/** 全島取景：開場置中與觀戰全景共用（cameraFraming.landFrame） */
export const GAME_CAMERA_FIT = {
    /** 平頂六角對齊地塊偏移（格高） */
    FLAT_OFFSET_BLOCKS: 1.5,
    /** 尖頂六角對齊地塊偏移（格高） */
    POINTY_OFFSET_BLOCKS: 0.5,
    /** 縮放下限（倍）：再小就看不清單位；放不下全島時改以單位為中心 */
    MIN_ZOOM: 0.7,
    /** 縮放上限（倍） */
    MAX_ZOOM: 1.3,
    /** 格子範圍外圍的填充（HEX_SIZE 的倍數，寬高各加這麼多；島緣佈景 setDressPlan 也照它判斷哪一軸有空） */
    PAD_HEXES: 3,
} as const;

/**
 * 觀戰：平常站定看全場，每次移動都有一個看得懂的理由（使用者 2026-12-26）。
 * 理由只有三種：重要奧義推近一次、人變少或縮圈所以拉近、有人跑出畫面所以拉遠。
 */
export const CAMERA_SPECTATE = {
    /** 每隻單位四周要留的邊（px，身體加血條） */
    UNIT_MARGIN_PX: 70,
    /** 人變少時最近拉到這裡（倍） */
    MAX_ZOOM: 1.38,
    /** 全景至少站這麼久才會因為人變少或重心偏了而重新取景（秒） */
    HOLD_S: 6,
    /** 能比現在近這麼多倍才值得動 */
    TIGHTEN_RATIO: 1.2,
    /** 有人在畫面外持續這麼久就重新取景（秒），不等 HOLD_S */
    WIDEN_HOLD_S: 0.5,
    /** 看不到全場時，單位的重心偏離畫面中心超過這個比例（畫面寬、高）才移過去 */
    DRIFT: 0.2,
    /** 重新取景一次的緩進緩出時間（秒） */
    MOVE_S: 2,
    /** 奧義推近：至少打到幾隻才算重要；場上剩 ULT_FEW_ALIVE 隻以下時每招都算 */
    ULT_MIN_HITS: 2,
    ULT_FEW_ALIVE: 4,
    /** 兩次推近之間至少隔這麼久（秒） */
    ULT_GAP_S: 8,
    /** 推近的倍率範圍（相對於全景）：框不到下限代表範圍太大，不推 */
    ULT_PUSH_MIN: 1.15,
    ULT_PUSH_MAX: 1.6,
    /** 推近、退回的時間（秒），與命中後再多看多久（秒） */
    ULT_IN_S: 0.5,
    ULT_AFTER_S: 1.4,
    ULT_OUT_S: 1.2,
} as const;

/** 玩家操控單位時：鏡頭跟著它（契約 G3；PLAY 與手動模式） */
export const CAMERA_PLAYER = {
    /** 四周至少要看得到這麼遠（px，約 3.5 格）：要看得到周圍才能點地面下指令 */
    VIEW_RADIUS_PX: 290,
    /** 看得到的範圍不必超過這麼遠（px） */
    MAX_RADIUS_PX: 435,
    /** 縮放下限（倍）；直向畫面玩 PLAY 時放寬（使用者 2026-12-19 看三種縮放對照圖選） */
    MIN_ZOOM: 1.38,
    PORTRAIT_MIN_ZOOM: 0.7,
    MAX_ZOOM: 2.2,
    /** 取景留白（倍） */
    FRAME_PADDING: 1.15,
    /** PLAY 的鏡頭跟隨速度＝使用者的「跟隨速度」× 這個值：觀戰要穩，自己操控時落後太多會覺得拖著走 */
    FOLLOW_BOOST: 2,
    /** 視窗死區的半寬、半高（畫面短邊的比例）：主角在框內鏡頭不動；半高較大，跳躍、擊飛時不點頭 */
    WINDOW_X: 0.036,
    WINDOW_Y: 0.06,
    /**
     * 主角站在島邊時，鏡頭往島心讓一點，畫面不會有一半是空的（使用者 2026-12-25）。
     * PULL＝主角到島心距離的比例；X、Y＝主角最多離畫面中心多遠（有效區域半寬、半高的比例），要比 SAFE_FRAME 小。
     */
    CENTER: { PULL: 0.35, X: 0.3, Y: 0.25 },
    /**
     * 安全框半寬、半高（有效區域半寬、半高的比例；使用者 2026-12-15 定 0.7／0.6）。手動拖鏡頭、手動縮放或平滑落後
     * 讓單位碰到框邊時，鏡頭被硬推回來（CameraSystem）。要比視窗死區大，否則死區自己就會頂到框。
     */
    SAFE_FRAME: { X: 0.7, Y: 0.6 },
} as const;

/** 不能上鏡的墜落深度（px） */
export const CAMERA_FALL_DEPTH = 50;

/** 手動拖鏡頭之後，自動運鏡暫停這麼久（秒） */
export const CAMERA_MANUAL_HOLD_S = 2;

/**
 * 震動（ShakeDirector、CameraSystem）：同一個 tick 的衝擊取最大值、不累加；MINOR 種類打在「不是鏡頭正在看的那一隻」
 * 的單位上乘 OFF_FOCUS_SCALE（觀戰全景沒有正在看的，全部打折）；輸出不超過 MAX_TRAUMA。
 */
export const CAMERA_SHAKE = {
    MAX_TRAUMA: 0.7,
    OFF_FOCUS_SCALE: 0.4,
    /** 會被打折的種類；其餘（MASSIVE、ULT、CAST_BREAK_ULT、KILL_STREAK、FALL）不打折 */
    MINOR_KINDS: ['HIT', 'CRIT', 'PROJECTILE', 'AOE', 'SACRIFICE', 'DEATH', 'KNOCKBACK', 'CAST_BREAK', 'DASH'] as readonly string[],
    /** 低於此值的輸出不發 CAMERA_SHAKE */
    MIN_OUTPUT: 0.01,
    /** 衰減速率（每秒） */
    DECAY_RATE: 8,
    /** 最大震動幅度（px，乘上目前縮放） */
    MAX_PX: 30,
    /** 兩軸各一條正弦（rad/s），Y 軸相位偏移（rad）讓兩軸不同步 */
    FREQ_X: 41,
    FREQ_Y: 53,
    PHASE_Y: 1.3,
} as const;
