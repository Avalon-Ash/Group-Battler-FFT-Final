// ╔══════════════════════════════════════════════════════════╗
// ║  constants/units.ts — 單位外觀、投影、動畫與視覺動態 SSOT    ║
// ║  職責：定義單位階梯過渡、遮擋、核心投影、幀快取、殘影與精靈 ║
// ╚══════════════════════════════════════════════════════════╝

import { HEX_SIZE, UNIT_BODY_OFFSET, UNIT_HOVER_OFFSET, UNIT_SCALE } from './geometry';

/**
 * 單位腳下地面高度的過渡（VisualMath.getUnitGroundHeight）。
 * 移動中的單位視覺位置在 moveProgress = 0.5 越過格界，邏輯格卻到 1.0（抵達）才切換；
 * 若高度跟著邏輯格，上坡時 t∈(0.5,1) 腳會陷進較高的柱子、下坡則懸空。
 * 上坡：在越界前（RISE_START～RISE_END）升到目標高度；下坡：越界後（FALL_START～FALL_END）才降下。
 * 不變式：RISE_END <= 0.5 <= FALL_START（腳永遠不低於所在格的頂面）。
 */
export const UNIT_STEP_BLEND = {
    RISE_START: 0.25,
    RISE_END: 0.5,
    FALL_START: 0.5,
    FALL_END: 0.75,
} as const;

/** 前方（螢幕下方）鄰格比單位腳下高出此值以上，就視為遮擋該單位（補畫輪廓） */
export const UNIT_OCCLUSION = {
    MIN_STEP: 20,
} as const;

/** 職業字形刻在棋座頂面（俯視字形，烘焙時套等距壓扁）：相對棋座半徑的大小與不透明度 */
export const CLASS_GLYPH = {
    scale: 0.55,
    alpha: 0.8,
} as const;

/**
 * 棋座核心（懸浮六角晶體，把角色投影出來的投影器）。
 * 投影成形後，核心藏到角色後面（先畫、被角色擋住，不蓋住臉），只有光暈從輪廓邊緣透出；發射點與受擊點都是投影中心
 * （VisualMath.projectionCenterAt，高度由 data/units/appearance/projection.ts 從精靈資料推導），
 * 繪製（UnitCorePainter）用同一個公式。投影不可見（拖曳預覽、放置幽靈、出生前）時才畫實體寶石，懸在棋座上。
 */
export const CORE_VISUAL = {
    /** 實體寶石（投影未成形）中心離棋座地面的高度（世界 z，等同螢幕像素） */
    hoverHeight: 26,
    /** 晶體半寬／半高（Token 畫布單位，烘焙後隨 UNIT_SCALE 縮放） */
    halfWidth: 11,
    halfHeight: 17,
    /** 上下浮動（世界像素）與週期（秒） */
    bobAmplitude: 2,
    bobPeriod: 2.6,
    /** 待機／施法中的光暈強度（0..1）與施法時的放大倍率 */
    idleGlow: 0.35,
    idleGlowPulse: 0.12,
    castGlow: 0.95,
    castGlowPulse: 0.2,
    castScale: 1.18,
    /** 投影成形後：寶石本體的不透明度（淡淡透出，不搶角色） */
    projectedAlpha: 0.25,
    /** 投影成形後：待機光暈強度與脈動（附加在 idleGlow 的語意上，但更淡） */
    projectedGlow: 0.12,
    projectedGlowPulse: 0.05,
    /**
     * 投影成形後：施法中的光暈強度與脈動。只比待機（projectedGlow）亮一點：誰在詠唱已經有施法光環（AURA 層）提示，
     * 頭後的光太亮反而成了雜訊（使用者 2026-10-29，原 0.85 ± castGlowPulse 0.2）。
     */
    projectedCastGlow: 0.28,
    projectedCastGlowPulse: 0.07,
    /** 受擊閃光期間額外加的光暈強度（乘上 hitFlashTimer／UNIT_SPRITE.hitFlashDuration） */
    hitGlow: 0.6,
    /** 投影成形後核心畫在角色後面（不蓋住臉），光暈放大這個倍率，才能從角色輪廓邊緣透出來 */
    behindGlowScale: 1.6,
    /** 半透明預覽（放置幽靈）的不透明度 */
    ghostAlpha: 0.65,
    /** 烘焙畫布邊長（Token 畫布單位） */
    canvasSize: 64,
} as const;

/** UnitFrame 的視覺狀態參數（腳下格排序滯後，RenderSpec §2） */
export const UNIT_FRAME = {
    /** 腳下格只有在「新格格心比舊格格心近這麼多像素（未壓扁平面距離，dy 除以 ISO_SCALE_Y，與 HexUtils.fromPx 尺度一致）」時才切換，避免腳跨格界時排序鍵鋸齒翻轉 */
    HEX_HYSTERESIS_PX: 3,
    /**
     * 滯後放開：腳點連續這麼多幀都待在同一個錨點 STILL_PX（px，|dx|+|dy|，相對錨點的累積位移）內、且原始格不變，就直接採用實際所在格。
     * 靜止的東西不會壓著格界來回，滯後只會讓它卡在舊格、排在自己腳下那格的地塊之前（屍體擊飛滑停在格界附近時整段殘留）。
     */
    HEX_RELEASE_FRAMES: 12,
    STILL_PX: 0.5,
    /**
     * 單位排序用腳點 Y 的死區（像素）：腳點離上次採用的值不超過這麼多就不動。
     * 受擊後退（PhysicsEngine 的彈簧，HIT_IMPULSE 衝量）讓 physics.y 擺盪約 1～2 px，真實位移但肉眼不可分辨；
     * 連續的鍵會讓它在鄰近的鍵（法陣粒子、屍體 0.5 px 平局值）兩側來回穿越。死區內鍵恆定，超過才跟隨（落後 ≤ 此值）。
     */
    SORT_DEADBAND_PX: 2,
    /**
     * 畫面插值的瞬移門檻（像素，每個 tick）：上一個 tick 到這個 tick 的腳點平均每 tick 移動超過一格就視為瞬移，直接畫最新位置（契約 R1）。
     * 走路、擊退每 tick 只動幾個像素；交換位置、拖曳放下、重新佈陣都是跨格的跳動。
     */
    INTERP_SNAP_PX_PER_TICK: HEX_SIZE,
} as const;

/**
 * 衝刺／高速移動殘影（角色投影的半透明複製，FFT 式）。
 * 位置來自 Agent.trailHistory（PhysicsSystem 唯一寫入者），換算在 engine/renderers/frame/Afterimage.ts，
 * 繪製在 UnitAfterimagePainter（RenderSpec §10）。
 */
export const AFTERIMAGE = {
    /** trailHistory 保留的最大點數（每個物理 tick 一點） */
    HISTORY_LENGTH: 20,
    /** 物理端開始記錄軌跡的速度平方（px/s）² */
    RECORD_SPEED_SQ: 10000,
    /** 殘影最多幾個（再依品質階層取較少者） */
    MAX_GHOSTS: 6,
    /** 各品質階層 [Tier 0, 1, 2, 3] 的殘影數上限 */
    GHOSTS_BY_TIER: [6, 4, 3, 1] as const,
    /** 相鄰殘影在 trailHistory 中相隔幾個點 */
    STRIDE: 3,
    /** 殘影與本體腳點的最小水平距離（px）；更近的殘影整個疊在本體後面，省略 */
    MIN_SEPARATION_PX: 6,
    /** 最近一個殘影的不透明度；其後依序線性遞減 */
    ALPHA_NEAREST: 0.8,
    /** 陣營軌跡色疊在殘影上的強度（0～1，source-atop） */
    TINT_STRENGTH: 0.85,
    /** 染色影格快取上限（超過時淘汰最舊） */
    MAX_TINTED_FRAMES: 96,
    /** 高速結束後，最後一組世界座標殘影的線性淡出秒數（戰鬥時間） */
    LINGER_SEC: 0.55,
    /** 只有軌跡峰值達此速度才停留；高於近戰前衝的 540 px/s */
    LINGER_MIN_PEAK_SPEED: 600,
} as const;

/** 單位死亡擊飛（渲染層以經過時間推導位移，見 data/units/appearance/deathMotion.ts） */
export const DEATH_KNOCKBACK = {
    /** 放大 Ragdoll 軀幹初速（世界座標單位/秒）後作為滑行初速 */
    SPEED_SCALE: 2.2,
    /** 水平滑行的指數衰減係數（1/秒） */
    SLIDE_DECAY: 4,
    /** 水平總位移上限 */
    MAX_SLIDE: 110,
    /** 垂直初速放大倍率、重力與彈跳衰減 */
    VZ_SCALE: 1.6,
    GRAVITY: 1050,
    RESTITUTION: 0.35,
    BOUNCES: 2,
    /** 滑行軌跡檢查「是否滑出地塊」的時間範圍與取樣間隔（秒）；滑行約 1.5 秒後已停止 */
    GROUND_SCAN_END: 1.6,
    GROUND_SCAN_STEP: 0.05,
} as const;

/**
 * 護盾稜柱（ShieldPainter，全部是零件）：height 為圖集未就緒時的預設高度；實際高度＝角色頭頂高度＋headMargin。
 * 稜柱用 PRISM_RAMP（兩隊同色＝同一個狀態），掃描環與上下緣用陣營色階（factionSkin.shield.accentRamp）。
 */
export const SHIELD_VISUAL = {
    /** 須高於所有存活動作格（2026-10-27 新 skin 法師帽＋法杖最高 82.0 px，使用者核准 80→82） */
    height: 82,
    radius: 38,
    headMargin: 8,
    PRISM_RAMP: 'STATUS_SKY',
    BLEND: 'screen' as GlobalCompositeOperation,
    /** 不透明度＝BASE_ALPHA＋護盾比例×STRENGTH_ALPHA＋sin(t×PULSE_FREQ)×PULSE_ALPHA；maxShield 未設定時以 DEFAULT_MAX 為分母 */
    BASE_ALPHA: 0.3,
    STRENGTH_ALPHA: 0.4,
    PULSE_FREQ: 5,
    PULSE_ALPHA: 0.1,
    DEFAULT_MAX: 100,
    /** 掃描環：上升速度（px/s）、各道環的半徑比例與不透明度倍率（份數＝陣列長度，相位均分）、粗細（px） */
    SCAN_SPEED: 120,
    SCAN_RATIOS: [0.9, 0.7] as const,
    SCAN_ALPHA_MULS: [1.2, 0.6] as const,
    SCAN_THICKNESS: 2,
    /** 上下緣陣營環 */
    RIM_THICKNESS: 1,
    RIM_ALPHA: 0.4,
} as const;

/** 單位腳下接地陰影（UnitShadowPainter；貼圖 VFXFactory SHADOW_BLOB，multiply）。WIDTH＝陰影寬（UNIT_SCALE 前），BASE_HALF＝底座貼圖半邊長 */
export const UNIT_SHADOW = {
    WIDTH: 110,
    BASE_HALF: 64,
    CORE_COLOR: 'rgba(0,0,0,1)',
    MID_STOP: 0.6,
    MID_COLOR: 'rgba(0,0,0,0.3)',
} as const;

export const UNIT_SPRITE = {
    /** Bound temporary image decode memory when the roster changes. */
    maxConcurrentLoads: 2,
    targetHeightCanvasUnits: 59,
    referenceHeightPx: 158.3,
    footOffsetLocal: (UNIT_BODY_OFFSET + UNIT_HOVER_OFFSET) / UNIT_SCALE,
    /** 精靈腳底離棋座地面的高度（目前精靈直接站在地面上；投影中心＝此值＋頭頂高度 × centerFraction） */
    footHover: 0,
    /** 投影中心在腳底到頭頂之間的位置（0.5＝正中央） */
    centerFraction: 0.5,
    /** 出生動畫長度（秒）；Agent.spawnTimer 從這裡倒數（UnitBodyPainter／UnitCorePainter 讀它） */
    spawnDuration: 0.5,
    facingHysteresisMs: 120,
    hitFlashDuration: 0.15,
    deathFadeDuration: 1.2,
    deathSinkDistance: 12,
    /** 精靈尚未載入時的退路圓盤半徑（UNIT_SCALE 前）與剪影色（UnitBodyPainter／UnitDeathPainter） */
    fallbackRadius: 20,
    fallbackSilhouetteColor: '#ffffff',
    /**
     * 預烘焙的圖集層級（SpriteAtlasStore）。選層級的縮放（screenScale＝targetHeightCanvasUnits ÷ referenceHeightPx ≈ 0.37）
     * 不含鏡頭與 DPR，所以永遠選到 0.5；1.0 與 0.25 從未被畫到，2026-10-26 拿掉以省記憶體（展示模式實測單位在螢幕上
     * 44～75 裝置像素高，0.5 層級約 79 px 已足夠）
     */
    mipLevels: [0.5] as const,
    silhouetteAlpha: 0.25,
    /** 剪影的底色（預烘焙的白閃剪影圖集與新渲染器的被擋住剪影共用） */
    silhouetteFill: '#ffffff',
    shadowScale: 1.0,
    idleFps: 6,
    walkFps: 10,
    attackFps: 12,
    castFps: 10,
    hitFps: 12,
    deathFps: 8,
    manifestPath: 'assets/units/manifest.json',
} as const;

/**
 * 單位本體的純繪製動態（UnitBodyPainter）：只在單位局部座標內套用，不寫 Agent、不進 UnitFrame 與排序鍵，
 * 發射點／受擊點（投影中心）不跟著浮動（RenderSpec §4）。
 */
export const UNIT_BODY_MOTION = {
    /** 待機上下浮動：振幅（canvas 單位，UNIT_SCALE 之前）與角頻率（rad/s） */
    groundBob: { amplitude: 3, freq: 2 },
    flyingBob: { amplitude: 2, freq: 4 },
    /** 高速移動的前傾上限（弧度）；反向移動（煞車）時的倍率 */
    maxTilt: 0.5,
    brakeTiltMult: 1.5,
    /** 奧義詠唱的脈動縮放（振幅、整段詠唱的脈動次數） */
    ultPulseAmp: 0.15,
    ultPulseCycles: 3,
    /** 出生動畫的下落距離（px，負值＝從上方落下；長度見 UNIT_SPRITE.spawnDuration）與緩出次方 */
    spawnDrop: -40,
    spawnEasePow: 3,
    /**
     * 墜落（縮圈塌陷，physics.z < 0）：進度＝min(1, −z / fallFadeDepth)。本體繞身體中心翻滾 fallTumble 弧度（朝面向）、
     * 縮小 fallShrink 比例；影子、本體、核心整組淡出（不透明度 1 − 進度^fallFadePow）。
     * 模擬端在 z < −1000 才判出局，淡出深度遠小於它，所以單位在消失前已經看不見。
     */
    fallFadeDepth: 320,
    fallFadePow: 1.5,
    fallTumble: 1.4,
    fallShrink: 0.45,
} as const;

/** 程序繪製參數：保留原始數值與運算次序。 */
export const CORE_BAKE = {
    /** 稜晶肩部高度（半高倍數） */
    PRISM_SHOULDER_Y: 0.4,
    /** 稜晶腰線高度（半高倍數） */
    PRISM_WAIST_Y: 0.15,
    /** 稜晶頂面高光不透明度（比例） */
    PRISM_HIGHLIGHT_ALPHA: 0.85,
    /** 稜晶內芯不透明度（比例） */
    PRISM_INNER_ALPHA: 0.55,
    /** 稜晶內芯垂直位置（半高倍數） */
    PRISM_INNER_Y: 0.05,
    /** 稜晶內芯半寬（半寬倍數） */
    PRISM_INNER_WIDTH: 0.35,
    /** 稜晶內芯半高（半高倍數） */
    PRISM_INNER_HEIGHT: 0.3,
    /** 稜晶腰線不透明度（比例） */
    PRISM_WAIST_ALPHA: 0.7,
    /** 稜晶輪廓線寬（px） */
    PRISM_OUTLINE_WIDTH: 1.4,
    /** 碎晶尖端水平位置（半寬倍數） */
    SHARD_TOP_X: 0.25,
    /** 碎晶尖端高度（半高倍數） */
    SHARD_TOP_Y: 1.05,
    /** 碎晶缺角水平位置（半寬倍數） */
    SHARD_CHIP_X: 0.55,
    /** 碎晶缺角高度（半高倍數） */
    SHARD_CHIP_Y: 0.72,
    /** 碎晶右上肩水平位置（半寬倍數） */
    SHARD_UPPER_RIGHT_X: 0.9,
    /** 碎晶右上肩高度（半高倍數） */
    SHARD_UPPER_RIGHT_Y: 0.35,
    /** 碎晶崩口水平位置（半寬倍數） */
    SHARD_NOTCH_X: 0.62,
    /** 碎晶崩口高度（半高倍數） */
    SHARD_NOTCH_Y: 0.05,
    /** 碎晶右下肩水平位置（半寬倍數） */
    SHARD_LOWER_RIGHT_X: 0.95,
    /** 碎晶右下肩垂直位置（半高倍數） */
    SHARD_LOWER_RIGHT_Y: 0.42,
    /** 碎晶底尖向左位移（半寬倍數） */
    SHARD_BOTTOM_LEFT: 0.1,
    /** 碎晶左下肩向左位移（半寬倍數） */
    SHARD_LOWER_LEFT_X: 0.95,
    /** 碎晶左下肩垂直位置（半高倍數） */
    SHARD_LOWER_LEFT_Y: 0.38,
    /** 碎晶左上肩高度（半高倍數） */
    SHARD_UPPER_LEFT_Y: 0.45,
    /** 碎晶亮面下點向左位移（半寬倍數） */
    SHARD_LIGHT_LOWER_LEFT: 0.05,
    /** 碎晶亮面下點垂直位置（半高倍數） */
    SHARD_LIGHT_LOWER_Y: 0.1,
    /** 碎晶亮面上點水平位置（半寬倍數） */
    SHARD_LIGHT_UPPER_X: 0.05,
    /** 碎晶高光點向左位移（半寬倍數） */
    SHARD_HIGHLIGHT_LEFT: 0.1,
    /** 碎晶高光點高度（半高倍數） */
    SHARD_HIGHLIGHT_Y: 0.35,
    /** 碎晶高光不透明度（比例） */
    SHARD_HIGHLIGHT_ALPHA: 0.6,
    /** 裂縫起點水平位置（半寬倍數） */
    CRACK_START_X: 0.1,
    /** 裂縫起點高度（半高倍數） */
    CRACK_START_Y: 0.75,
    /** 裂縫上折點向左位移（半寬倍數） */
    CRACK_UPPER_LEFT: 0.2,
    /** 裂縫上折點高度（半高倍數） */
    CRACK_UPPER_Y: 0.35,
    /** 裂縫中點水平位置（半寬倍數） */
    CRACK_MID_X: 0.15,
    /** 裂縫中點高度（半高倍數） */
    CRACK_MID_Y: 0.05,
    /** 裂縫下折點向左位移（半寬倍數） */
    CRACK_LOWER_LEFT: 0.15,
    /** 裂縫下折點垂直位置（半高倍數） */
    CRACK_LOWER_Y: 0.35,
    /** 裂縫終點水平位置（半寬倍數） */
    CRACK_END_X: 0.05,
    /** 裂縫終點垂直位置（半高倍數） */
    CRACK_END_Y: 0.8,
    /** 裂縫暗底線寬（px） */
    CRACK_SHADOW_WIDTH: 2.6,
    /** 裂縫餘燼線寬（px） */
    CRACK_EMBER_WIDTH: 1.2,
    /** 碎晶輪廓線寬（px） */
    SHARD_OUTLINE_WIDTH: 1.8,
    /** 核心光暈半徑（半高倍數） */
    GLOW_RADIUS: 2.1,
    /** 核心光暈主色漸層位置（比例） */
    GLOW_MAIN_STOP: 0.35,
} as const;

/** 程序繪製參數：保留原始數值與運算次序。 */
export const PEDESTAL_BAKE = {
    /** 棋座陰影放大（倍） */
    SHADOW_SCALE: 1.08,
    /** 棋座底緣線寬（px） */
    BOTTOM_LINE_WIDTH: 1.5,
    /** 頂面光源向左偏移（半徑倍數） */
    TOP_LIGHT_LEFT: 0.28,
    /** 頂面光源向上偏移（半徑倍數） */
    TOP_LIGHT_UP: 0.35,
    /** 頂面光源內圈半徑（半徑倍數） */
    TOP_LIGHT_RADIUS: 0.05,
    /** 頂面底色漸層位置（比例） */
    TOP_BASE_STOP: 0.45,
    /** 頂面深色漸層位置（比例） */
    TOP_DEEP_STOP: 0.85,
} as const;

/** 程序繪製參數：保留原始數值與運算次序。 */
export const IMPERIAL_TOKEN_BAKE = {
    /** 金邊暗底線寬（px） */
    RIM_SHADOW_WIDTH: 5,
    /** 金邊高光線寬（px） */
    RIM_WIDTH: 2.5,
    /** 內緣向內縮距（px） */
    INNER_RIM_INSET: 5,
    /** 內緣亮線線寬（px） */
    INNER_RIM_WIDTH: 1.5,
    /** 儀表環半徑（棋座半徑倍數） */
    RING_RADIUS: 0.7,
    /** 六角徽章線寬（px） */
    EMBLEM_WIDTH: 1.5,
    /** 徽章內芯半徑（徽章半徑倍數） */
    EMBLEM_CORE_RADIUS: 0.45,
} as const;

/** 程序繪製參數：保留原始數值與運算次序。 */
export const COVENANT_TOKEN_BAKE = {
    /** 棋座裂縫暗底線寬（px） */
    CRACK_SHADOW_WIDTH: 2.5,
    /** 缺角內緣向內縮距（px） */
    INNER_RIM_INSET: 5,
    /** 魔紋環半徑（棋座半徑倍數） */
    RING_RADIUS: 0.6,
    /** 魔紋環線寬（px） */
    RING_WIDTH: 1.5,
    /** 魔紋環虛線間隔（px） */
    RING_DASH_GAP: 5,
} as const;
