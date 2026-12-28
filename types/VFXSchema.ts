import type { PartSpec } from '../engine/renderers/vfxparts/PartSpec';

/**
 * 粒子型別（後端與特性見 constants/vfx.ts PARTICLE_TRAITS）：
 *  - PART／PART_GROUND／PART_DEBRIS：特效零件（PartSprite）的看板／貼地／受重力碎片——所有登記特效都是這三種
 *  - BEAM：光束（一律掛光束零件，PartPainter.drawBeam）
 *  - ATMOSPHERE：天氣粒子（看板，VFXAmbience 生成；地形 T4 會改零件）
 *  - GENERIC_DEBUG：除錯點
 */
export type ParticleType = 'PART' | 'PART_GROUND' | 'PART_DEBRIS' | 'BEAM' | 'GENERIC_DEBUG';

type VFXActionType = 
    | 'PARTICLE'    // Spawn an emitter
    | 'BEAM'        // Draw a line/laser
    | 'SHAKE'       // Camera trauma
    | 'GRID_PULSE'  // Floor ripple
    | 'HEAVEN_FALL' // High-altitude impact object
    | 'WAIT'        // Delay next action
    | 'ULT_IMPACT'; // Impact burst for ultimates (UF)

export interface VFXAction {
    type: VFXActionType;
    delay?: number;        // Start time relative to sequence start
    id?: string;           // Asset/VFX Registry ID
    style?: string;        // Procedural Style Key
    color?: string;        // Optional override
    scale?: number;        
    duration?: number;
    height?: number;       // For HeavenFall or Pillars
    shakeIntensity?: number;
    skillId?: string;      // SHAKE：奧義落地的是哪一招（跟著 CAMERA_IMPACT 送出，落地聲照它配）
    scatterRings?: number; // C: 落點散布外圈半徑（AOE STORM 散布用，0 或未設＝無散布）
    scatterIndex?: number; // C: 散布序號（0 <= k < scatterCount）
    scatterCount?: number; // C: 散布總擊數
}

/**
 * The core ECS Component for Skill Visuals
 */
export interface VFXSequence {
    id: string;
    actions: VFXAction[];
    /**
     * 序列開始後幾秒「打中」（命中特效的爆發、震動、格子脈衝）。有詠唱的技能在 CAST_START 排程，
     * 延後 max(0, 詠唱時間 − hitAt) 才開始，讓命中落在傷害結算（詠唱結束）那一刻；未設＝0。
     */
    hitAt?: number;
    /**
     * 投射物多段命中（rb_u5）：傷害從投射物抵達才開始，所以命中動作不能排在施放序列裡。
     * 這裡的時間軸從 PROJECTILE_HIT（抵達）那一刻起算、delay 就是 skill.hits 的各段時間偏移；
     * VisualSystem 在 PROJECTILE_HIT 事件播它，落點綁在被打中的目標身上。施放序列（actions）只留起手。
     */
    impact?: VFXSequence;
}

/**
 * 零件粒子的生命週期包絡（progress 0→1）。外形與色階由 part 規格在烘焙時決定。
 */
export interface PartAnim {
    scaleFrom?: number;
    scaleTo?: number;
    /** 縮放曲線：out＝快起慢收（預設），in＝慢起快收 */
    ease?: 'out' | 'in' | 'linear';
    /** 淡入佔生命的比例 */
    fadeIn?: number;
    /** 淡出佔生命的比例（結尾） */
    fadeOut?: number;
    alpha?: number;
    /** 初始旋轉（弧度）；持續旋轉用 EmitterConfig.vRotation */
    rotation?: number;
    /**
     * 高度路徑（ULT-V01）：生命週期內高度＝出生高度（貼地零件為當前地面）＋關鍵影格內插（world px），取代 vz 積分。
     * 用於「在空中成形、抬起、砸落」這類具象主體運動，一個發射器就能跑完整段動作。
     * 只動 z，足跡不變；空中特效的排序鍵本來就不含 z（RenderSpec §2）。
     */
    rise?: readonly RiseKey[];
}

/** 高度關鍵影格：at＝生命進度 0～1（遞增），z＝高度偏移；ease＝從前一格到這一格的曲線（預設 out）。 */
export interface RiseKey {
    at: number;
    z: number;
    ease?: 'out' | 'in' | 'linear';
}

// Add Range type
export type Range = [number, number];

// Add EmitterConfig type
export interface EmitterConfig {
    particleType: ParticleType;
    count: Range | number;
    speed: Range | number;
    lifetime: Range | number;
    delay: Range | number;
    size: Range | number;
    colors: string[];
    /** RING：count 個粒子均勻分布在 shapeRadius 圓周上（例：六根光柱＝六角頂點） */
    shape: 'POINT' | 'BURST_DIR' | 'CIRCLE' | 'RING';
    shapeRadius?: number;
    /** 每 1/60 秒損失的速度比例，必須在 [0,1)（≥1 會讓 VFXPhysics 的 pow(1 - drag, dt * 60) 變 NaN） */
    drag?: number;
    locked?: boolean;
    lockReason?: 'BEAM' | 'HAZARD_FIELD';
    gravity?: number;
    vRotation?: Range | number;
    // Added vz property to support explicit vertical velocity in registry definitions
    vz?: Range | number;
    blendMode?: GlobalCompositeOperation;
    /** particleType 為 PART／PART_GROUND／PART_DEBRIS 時的零件規格 */
    part?: PartSpec;
    partAnim?: PartAnim;
    /** 看板粒子貼著地面高度（光柱、火柱這類底部錨點的零件），不在命中點的身體高度 */
    groundAnchored?: boolean;
}

// Add VFXAsset type
export interface VFXAsset {
    id: string;
    description?: string;
    emitters: EmitterConfig[];
}
