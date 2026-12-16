
// ╔══════════════════════════════════════════════════════════╗
// ║  [CONTRACT] 全域型別主契約 — 所有系統的型別定義從這裡找 ║
// ║                                                          ║
// ║  補充型別位置：                                          ║
// ║  → VFX 粒子 Schema（Particle、Decal 詳細欄位）          ║
// ║    → types/VFXSchema.ts                                 ║
// ║                                                          ║
// ║  新增型別規則：                                          ║
// ║  → Agent 型別 → engine/core/Agent.ts（此處為 type-only re-export）║
// ║  → Enum（Role、Team、AnimState 等）→ engine/types/Enums.ts         ║
// ╚══════════════════════════════════════════════════════════╝

import { Team, Role, MovementType, ActionState, AnimState, AIState } from './engine/types/Enums';
import type { SkillEditableField } from './data/ui/skillEditor';
export { Team, Role, MovementType, ActionState, AnimState, AIState };

export type HexLayout = 'FLAT' | 'POINTY';

export interface Hex {
    q: number;
    r: number;
}

export interface Point {
    x: number;
    y: number;
    z?: number;
}

/**
 * 鏡頭安全框（使用者 2026-12-15，仿他的鏡頭模擬器的構圖安全區）：世界點 (x, y) 在畫面上不得離開
 * 以「有效區域中心」（畫面中心位移 shiftX、shiftY，螢幕 px；扣掉被 UI 蓋住的邊，ViewInsets）為中心、
 * 半寬 halfW、半高 halfH（螢幕 px）的框。
 */
export interface CameraSafeFrame {
    x: number;
    y: number;
    halfW: number;
    halfH: number;
    shiftX: number;
    shiftY: number;
}

export interface Camera {
    x: number;
    y: number;
    zoom: number;
}

export interface HexSpatialLookup {
    tileMap: Map<string, { px: number; py: number; h: number }>;
    ensure?(engine?: unknown): void;
}

export type SpecialVisualStatus = 'NONE' | 'FROZEN' | 'POLYMORPH' | 'STASIS' | 'DANGER' | 'INVINCIBLE';

export interface AgentView {
    visualStatus: SpecialVisualStatus;
    hitFlashTimer: number;
    visualOffset: Point;
    /** Fixed receipts; runtime writer: StatusPresentationSystem; lifecycle: ViewCommands. */
    statusPresentation: StatusPresentation;
}

export interface Skill {
    id: string;
    tag: 'BASIC' | 'ACTIVE' | 'ULT' | 'MOBILITY';
    role: Role;
    team?: Team; 
    name: string;
    desc?: string; 
    range: number;
    cast: number;
    cd: number;
    cost: number;
    gain: number;
    type: 'SINGLE' | 'AOE';
    aoeRadius?: number; 
    power: number;
    color: string;
    element?: 'PHYSICAL' | 'FIRE' | 'ICE' | 'LIGHTNING' | 'HOLY' | 'VOID' | 'POISON' | 'ARCANE' | 'BLOOD';
    specialVisualStatus?: 'POLYMORPH' | 'STASIS' | 'FROZEN' | 'INVINCIBLE'; 
    /** 出手時（engine/systems/combat/SkillActions.ts） */
    onCast?: readonly CastAction[];
    /** 落點，一次施放一次 */
    onImpact?: readonly ImpactAction[];
    /** 打中每個目標時，依序執行 */
    onHit?: readonly HitAction[];
    /** 結算完，一次施放一次，對施法者自己 */
    onEnd?: readonly EndAction[];
    /** AI 用來挑招的意圖 */
    intents?: readonly SkillIntent[];
    /** 對誰有效；沒寫就看 power（engine/core/SkillQueries.ts skillTeams） */
    teams?: SkillTeams;
    /** 什麼情況才值得放（AI 判斷） */
    activation?: SkillActivation;
    /** 單體技能要打誰。HIGHEST_HP：血最多的敵人，避免高傷大招打在殘血上浪費 */
    targetPreference?: 'HIGHEST_HP';
    projectileSpeed?: number; 
    visual?: 'ARROW' | 'FIREBALL' | 'BOLT' | 'SLASH' | 'SMASH' | 'BEAM' | 'BOMB';
    visualHitEffect?: string;
    visualProjectileEffect?: string;
    /**
     * 多段命中（docs/MULTI_HIT_DESIGN.md）：施放結算時排 count 段，第 i 段在施放時刻＋i×interval（秒）觸發，
     * 每段各走一次完整的單發流程、威力為 power÷count。沒有這個欄位＝單發。
     * 各段的時間偏移只由 engine/math/HitCadence.ts 的 hitOffset 算出（排程器與畫面落點共用）。
     */
    hits?: SkillHits;
}

export type SkillStatus = 'STUN' | 'BANISH' | 'KNOCKBACK' | 'PULL' | 'DOT' | 'HOT' | 'SILENCE' | 'ROOT' | 'FEAR' | 'TAUNT' | 'BLIND' | 'SHIELD' | 'POLYMORPH' | 'INVINCIBLE' | 'VULNERABLE' | 'HASTE' | 'REFLECT' | 'LIFESTEAL' | 'SLOW';

/** GAP_CLOSE 衝向敵人、HOOK 把敵人拉過來、PEEL 把貼身的敵人推開、ESCAPE 自己脫離 */
export type SkillIntent = 'GAP_CLOSE' | 'HOOK' | 'PEEL' | 'ESCAPE';

export type SkillTeams = 'ENEMY' | 'ALLY' | 'ANY';

export interface SkillActivation {
    /** 有敵人在這個距離內才放；單體技能會打最近的那個（逃生、推開） */
    enemyWithin?: number;
    /** 目標在射程內而且比這個距離遠才放（貼身時突進、拉人都沒有效果） */
    targetBeyond?: number;
    /** 以自己為中心的範圍技，範圍內至少要有這麼多敵人 */
    minTargets?: number;
}

export interface StatusAction {
    action: 'STATUS';
    status: SkillStatus;
    duration?: number;
    force?: number;
}

export type CastAction =
    | { action: 'DASH' }
    /** 瞬移到目標身邊離施法者最遠的空格 */
    | { action: 'BLINK' }
    /** 往遠離目標的方向後撤 tiles 格 */
    | { action: 'RETREAT'; tiles: number };
export type ImpactAction = {
    action: 'HAZARD';
    kind: SpatialHazard['type'];
    duration: number;
    /** 陷阱：敵人走進來時對他套這些狀態，每人只觸發一次 */
    onEnter?: readonly StatusAction[];
};
type ValueAction<K extends string> = { action: K; value?: number };
export type HitAction =
    | StatusAction
    | ValueAction<'VAMP'> | ValueAction<'MANA_BURN'> | ValueAction<'MANA_RESTORE'> | ValueAction<'EXECUTE'> | ValueAction<'SELF_DAMAGE'>
    /** value：無視護盾的比例（0～1） */
    | ValueAction<'PIERCE'>
    /** value：血全失時多出的傷害倍率 */
    | ValueAction<'RAGE'>
    | { action: 'TRUE_STRIKE' }
    | { action: 'RANDOM_POWER'; min: number; max: number }
    | { action: 'BREAK_SHIELD' }
    | { action: 'DISPEL'; polarity: 'BUFF' | 'DEBUFF' }
    | { action: 'CHANCE'; chance: number; then: readonly HitAction[] }
    | { action: 'RANDOM_OF'; options: readonly HitAction[] }
    /** 打中後跳到半徑內最近的下一個目標，每跳威力乘 falloff */
    | { action: 'CHAIN'; jumps: number; radius: number; falloff: number }
    /** 沿施法者到目標的直線，穿過目標再打 tiles 格內的單位，每穿一個威力乘 falloff */
    | { action: 'LINE_THROUGH'; tiles: number; falloff: number }
    /** 和目標交換位置 */
    | { action: 'SWAP' };
export type EndAction = StatusAction;

/** 多段命中的節奏：EVEN 等間隔；ACCEL 越打越密（總長不變）；CLUSTER 三連發一組（組間隔大、組內間隔小）。 */
type HitCadence = 'EVEN' | 'ACCEL' | 'CLUSTER';

/** 多段命中設定：count 段、interval 為基準間隔（秒）、cadence 缺省＝EVEN。 */
export interface SkillHits {
    count: number;
    interval: number;
    cadence?: HitCadence;
}

/** 傷害通道：直接傷害（技能命中，走 resolveHit）或週期傷害（DOT／危害區）。目前只記錄，公式尚未分流。 */
export type DamageChannel = 'DIRECT' | 'PERIODIC';

export type EffectKind =
    | 'STUN' | 'SILENCE' | 'ROOT' | 'FEAR' | 'TAUNT' | 'BLIND'
    | 'BANISH' | 'STASIS' | 'POLYMORPH' | 'INVINCIBLE' | 'VULNERABLE'
    | 'HASTE' | 'REFLECT' | 'LIFESTEAL' | 'SLOW'
    | 'DOT' | 'HOT';

/** Presentation observations only: never used to resolve combat. */
export const STATUS_CHANGE = { DURATION: 1, VALUE: 2, VARIANT: 4 } as const;
type DotVariant = 'DOT' | 'POISON' | 'BLEED' | 'BURN';
export interface StatusOrigin {
    recorded: boolean;
    sourceId: string | null;
    sourceSide: number | null;
    skillId: string | null;
    skillName: string | null;
    element: Skill['element'] | null;
}
export interface StatusReceipt {
    duration: StatusOrigin;
    value: StatusOrigin;
    variant: StatusOrigin;
}
interface StatusPresentation {
    effects: Record<EffectKind, StatusReceipt>;
    shieldGrant: { origin: StatusOrigin; grantedAmount: number };
    feedback: { kind: GameEvent['feedbackKind'] | null; removedMask: number };
}

export interface EffectSlot {
    remaining: number;     // 原 xxxTimer
    max: number;           // 原 xxxMax（沒有 Max 欄位的效果也記，給 UI 用）
    value: number;         // DOT＝每秒傷害、HOT＝每秒回復、SLOW＝減速比例（0.65＝慢 65%），其餘 0
    tag: string | null;    // DOT＝'BURN'／'POISON'，其餘 null
    sourceId: string | null; // TAUNT＝嘲諷者 id、DOT＝施放者 id，其餘 null
}
export type EffectSlots = Record<EffectKind, EffectSlot>;


import type { Agent } from './engine/core/Agent';
import type { ControllerKind, Stance } from './types/Orders';
import type { MatchPhase } from './types/Match';
import type { AimState } from './types/Play';
import type { DisplayOptionKey } from './constants/displayOptions';

/** 單位的陣營外觀：用哪一隊的皮膚（圖集、棋座樣式），以及藍色系要換成什麼色相（null＝不換）。分配與換色規則在 data/units/factionTint.ts */
export interface FactionLook {
    skinTeam: Team;
    hue: number | null;
}
import type { PartSpec } from './engine/renderers/vfxparts/PartSpec';
import type { PartAnim } from './types/VFXSchema';
import { MapConfig } from './engine/utils';
export type { Agent };
export type { MapConfig };

export interface ZoneConfig {
    enabled: boolean;
    initialRadius: number;
    shrinkInterval: number;
    minRadius: number;
}

export interface LogProvider {
    log(agent: Agent | null, type: LogActionType, actionName: string, targetInfo: string | null, detail: string): void;
}

export interface SpatialProvider {
    isValid(q: number, r: number): boolean;
    isBlocked(q: number, r: number, ignoreId?: string, movementType?: MovementType): boolean;
    getTerrainHeight(q: number, r: number): number;
    getSpatialHazardsAt(q: number, r: number): SpatialHazard[];
    isValidHash(h: number): boolean;
    hasObstacleHash(h: number): boolean;
    getObstacleTypeHash(h: number): string | undefined;
    getAgentHash(h: number): Agent | undefined;
    getMapConfig(): MapConfig;
    updateAgentPosition(agent: Agent, q: number, r: number): void;
    getAgents(): Agent[];
    isWarningTile(key: string): boolean;
    /** 警告格而且快塌了（剩 BT_RULES.WARNING_ENTER_MIN_S 以內）：不要走進去或停在上面。 */
    isCollapsingSoon(key: string): boolean;
    getTileDepth(q: number, r: number): number;
    getCurrentShrinkLevel(): number;
    readonly isLastStand: boolean;
    /** 背水一戰而且地圖只剩最後一格（最後一圈倒數期間是 false）。 */
    readonly isFinalTileOnly: boolean;
    readonly battleTime: number;
}

export interface Projectile {
    id: string;
    active: boolean; 
    createdAt: number; 
    lifespan: number; 

    // SSOT: 3D Logic Position
    x: number;
    y: number;
    z: number;
    
    // SSOT: Path Progress
    t: number; 
    totalDuration: number;

    // SSOT: Path Constants (Locked at spawn)
    startX: number; 
    startY: number; 
    startZ: number; 
    endX: number;
    endY: number;
    endZ: number;
    
    targetId: string;
    targetHexQ: number;
    targetHexR: number;
    targetPos: Point; 
    speed: number;
    skill: Skill;
    sourceId: string;
    team: Team;
    /** 施法者的陣營（Allegiance）；team 只管外觀 */
    side: number;

    /** 生成時鎖定的軌跡參數（TrajectoryMath）與外觀鍵（PROJECTILE_VISUALS 的鍵，繪製端查 look） */
    trajectoryInfo: {
        type: 'LINEAR' | 'ARC' | 'WOBBLE' | 'INSTANT' | 'HOVER_DIP';
        arcHeight?: number;
        wobbleFreq?: number;
        wobbleAmp?: number;
        spinSpeed?: number;
        dipAmount?: number;
        lookKey: string;
    };
}

export interface SpatialHazard {
    id: string;
    type: 'POISON' | 'FIRE' | 'ICE' | 'GRAVITY' | 'GENERIC';
    cells: {q: number, r: number}[];
    duration: number;
    sourceId: string;
    team: Team;
    /** 施法者的陣營（Allegiance）；team 只管外觀 */
    side: number;
    color: string;
    power: number;
    tickInterval: number;
    lastTickTime: number;
    centerQ?: number;
    centerR?: number;
    pullRadius?: number;
    /** 陷阱：見 ImpactAction.onEnter */
    onEnter?: readonly StatusAction[];
    /** 陷阱已經觸發過的單位 */
    triggeredIds?: Set<string>;
    /** 放出這個危害區的技能（陷阱套狀態時要用） */
    skill?: Skill;
}

export type GameEventType = 'STATUS_OBSERVATION' | 'DAMAGE' | 'HEAL' | 'CC_APPLIED' | 'CAST_START' | 'CAST_FINISH' | 'PROJECTILE_SPAWN' | 'PROJECTILE_HIT' | 'DEATH' | 'SPAWN' | 'VISUAL_BEAM' | 'CAST_BREAK' | 'CAST_CANCEL' | 'KILL' | 'IMPACT_AOE' | 'KILL_STREAK' | 'KILL_SPREE' | 'HAZARD_SPAWN' | 'GROUND_IMPACT' | 'LAST_STAND_TRIGGERED' | 'HIT_FX';

export interface GameEvent {
    type: GameEventType;
    pos: Point;
    value?: number; 
    text?: string; 
    color?: string;
    skill?: Skill | (Partial<Skill> & { dotType?: string });
    sourceId?: string;
    targetId?: string;
    team?: Team;
    /** KILL_STREAK／KILL_SPREE：擊殺者的陣營（Allegiance）；播報與連殺字只給觀看陣營 */
    side?: number;
    absorbed?: number;
    /** DAMAGE：本次是暴擊（DamageCalculator 的結果；浮字字級與重擊音效讀它） */
    crit?: boolean;
    /** CAST_BREAK：被中斷的 AOE 技能預警範圍（中斷當下的 telegraph），供崩解特效逐格播放 */
    hexes?: readonly Hex[];
    /** Status receipt scalars: copied before pooled events are released. */
    effectKind?: EffectKind;
    skillId?: string;
    skillName?: string;
    sourceSide?: number;
    element?: Skill['element'];
    statusResult?: 'APPLIED' | 'REFRESHED' | 'UNCHANGED' | 'IMMUNE';
    statusChanges?: number;
    statusNew?: boolean;
    grantedAmount?: number;
    removedKindMask?: number;
    periodicKind?: 'DOT' | 'HOT' | 'HAZARD';
    rate?: number;
    dotVariant?: DotVariant;
    hazardKind?: SpatialHazard['type'];
    feedbackKind?: 'IMMUNE' | 'INTERRUPTED' | 'CLEANSED' | 'REFLECT' | 'LIFESTEAL';
    statusReason?: 'DR';
}

/** 導播景別：特寫、中景、全景（DIRECTOR_PARAM.SHOT_RADIUS_PX） */
export type ShotSize = 'CLOSE' | 'MID' | 'WIDE';

/** 導播取景的一個成員：世界座標與權重 */
export interface ShotMember { x: number; y: number; weight: number; }

/** 取景範圍：加權重心，以及從重心到最遠成員邊緣的半寬、半高（含 UNIT_MARGIN_PX） */
export interface ShotExtent { cx: number; cy: number; halfW: number; halfH: number; }

/** 鏡頭衝擊種類。MINOR（一般命中等）在非導演焦點單位上會打折；其餘不打折（SHAKE_DIRECTOR_PARAM） */
export type ImpactKind =
    | 'HIT' | 'CRIT' | 'MASSIVE' | 'PROJECTILE' | 'AOE' | 'SACRIFICE' | 'DEATH'
    | 'CAST_BREAK' | 'CAST_BREAK_ULT' | 'KILL_STREAK' | 'ULT' | 'FALL' | 'KNOCKBACK' | 'DASH';

/** intensity：原本直接加到 trauma 的量（值不變）；targetId：受衝擊的單位（有的話） */
export interface CameraImpact {
    kind: ImpactKind;
    intensity: number;
    targetId?: string;
}

/** AI 模式：狀態拓樸的節點（data/ai_profiles.ts 的 AI_MODE_GRAPH）。只由 ModeMachine 寫入 */
export type AIMode = 'DEAD' | 'CONTROLLED' | 'ACQUIRE' | 'ENGAGE' | 'FIGHT' | 'RETREAT' | 'TRAPPED' | 'UNSTICK' | 'FINALE'
    /** 玩家模式圖（契約 G3，data/ai_profiles.ts 的 PLAYER_MODE_GRAPH）：沒指令時堅守、有指令時執行 */
    | 'HOLD' | 'ORDER';

/**
 * 開局陣營設定：factions 個陣營、每陣營 unitsPerFaction 人（每陣營 1 人＝大逃殺）。
 * 唯一寫入者 UICommandSystem（SET_BATTLE_SETUP）；下一次開局才生效，APPLY_BATTLE_SETUP 立即重開。
 */
export interface BattleSetup {
    factions: number;
    unitsPerFaction: number;
}

export interface EventMap {
    GAME_RESET: Record<string, never> | void;
    GAME_CLEAR: Record<string, never> | void;
    ENV_UPDATE: Record<string, never> | void;
    /** 只由 engine/core/Replay.ts 的 seekTo 發出：快轉結束，表現層丟掉暫態（特效、浮字、序列）並依目前狀態重新同步；鏡頭不重設 */
    REPLAY_SEEKED: Record<string, never> | void;
    /** sceneId：開戰時的地圖（SCENE_DB id），AudioSystem 依它選戰鬥曲 */
    GAME_START: { sceneId?: string } | void;
    /** 鏡頭衝擊回報：所有震動來源只送這個，由 DirectorSystem 的 ShakeDirector 決定最後震多少（再發 CAMERA_SHAKE） */
    CAMERA_IMPACT: CameraImpact;
    /** 只由 ShakeDirector 發出；renderer 收到後呼叫 CameraSystem.addTrauma */
    CAMERA_SHAKE: { intensity: number };
    /** safe：玩家操控單位的安全框（PLAY；沒有玩家單位時不帶）。鏡頭保證 (x, y) 這個世界點不離開框（CameraSystem.setSafeFrame） */
    CAMERA_MOVE: { x: number; y: number; zoom: number; safe?: CameraSafeFrame };
    /** 只由 DirectorSystem 發出，觀看陣營改變時才發；null＝沒有觀看對象（擊殺播報全部不播） */
    WATCH_SIDE: { side: number | null };
    /** winnerId：最後倖存的單位（有人存活時才有）；大逃殺的結算畫面用它 */
    GAME_OVER: { winner: Team | null; winnerId?: string };
    /** 只由 UICommandSystem 發出（APPLY_BATTLE_SETUP）；useGameApp 收到後依設定重新開局 */
    BATTLE_SETUP_APPLY: BattleSetup;
    /** 對局流程的階段變了（engine/systems/match/MatchFlowSystem.ts，契約 R2）：UI 立刻刷新、進場時畫面置中、換圖時清選取 */
    MATCH_PHASE: { phase: MatchPhase };
    /** 下一批要上場的陣容（空陣列＝已經上場）：表現層趁轉場預載圖集；流程本身不碰圖集 */
    MATCH_ROSTER: { roster: readonly { team: Team; role: Role; bodyType: BodyTypeId; look?: FactionLook }[] };
    TILE_COLLAPSED: { q: number; r: number; worldX?: number; worldY?: number };
    ZONE_SHRUNK: { radius: number };
    LAST_STAND_TRIGGERED: { q: number; r: number; worldX?: number };
    AGENT_RESET: { agentId: string };
    /** 單位死亡瞬間（同步發送，順序同原直接呼叫）。Renderer 訂閱後播放碎裂特效。 */
    AGENT_DIED: { agent: Agent; groundZ: number; impactX: number; impactY: number };
    KILL: { killerId: string; victimId: string };
    CAST_START: { sourceId: string; skill: Skill };
    /** 遊戲核心視覺/音訊事件通道 */
    GAME_EVENT: GameEvent;
    /** UI 唯一寫入事件閘門，由 UICommandSystem 處理 */
    UI_COMMAND: UICommand;
}

export type UICommand =
    | { type: 'SET_DIRECTOR_ENABLED'; enabled: boolean }
    | { type: 'SET_CAMERA_TUNING'; followStiffness?: number; zoomStiffness?: number }
    /** 鏡頭震動調整（DirectorSystem 的 ShakeDirector）。strength 0＝不震 */
    | { type: 'SET_SHAKE_TUNING'; strength?: number; offFocusScale?: number; maxTrauma?: number }
    | { type: 'SET_ZONE_CONFIG'; config: Partial<ZoneConfig> }
    | { type: 'SET_BATTLE_SETUP'; setup: Partial<BattleSetup> }
    | { type: 'APPLY_BATTLE_SETUP' }
    | { type: 'EDIT_AGENT'; agentId: string; role?: Role; maxHp?: number; hp?: number; maxMp?: number; bodyType?: BodyTypeId }
    | { type: 'REBUILD_AGENT_AI'; agentId: string }
    /** 檢視器換技能槽（UnitStatusTab）；skillId null＝清空。開戰時 game.ts 依 skillIds 重建 skills */
    | { type: 'SET_AGENT_SKILL'; agentId: string; slot: number; skillId: string | null }
    /** 技能資料庫編輯（SkillDbTab）：field 限 data/ui/skillEditor.ts SKILL_EDITABLE_FIELDS；value undefined＝清除選填欄位 */
    | { type: 'UPDATE_SKILL'; skillId: string; field: keyof Skill | SkillEditableField; value: string | number | boolean | Team | undefined }
    | { type: 'RESET_GAME' }
    | { type: 'SET_TIME_SCALE'; timeScale: number }
    /** [契約 P2] 開始／取消選目標（ADR 0025）：畫面指令、不進紀錄；engine.state.aim 的唯一寫入者。觸控開始的瞄準（slowmo）時間放慢（effectiveTimeScale，ADR 0056） */
    | { type: 'SET_AIM'; aim: AimState | null }
    | { type: 'PLACE_AGENT'; team: Team; q: number; r: number; hp?: number; role?: Role; bodyType?: BodyTypeId; /** 陣營（Allegiance）；省略時等於 team。大逃殺每人一個 */ side?: number; /** 陣營外觀（三個以上陣營的換色）；省略時等於 team 原色 */ look?: FactionLook }
    | { type: 'REMOVE_AGENT_AT'; q: number; r: number }
    /** 玩家點選觀看的單位（單位檢查器）；導播關閉時擊殺播報只給它的陣營。null＝沒點 */
    | { type: 'SET_WATCH_AGENT'; agentId: string | null }
    | { type: 'SET_OBSTACLE'; q: number; r: number; obstacleType?: string }
    | { type: 'REMOVE_OBSTACLE'; q: number; r: number }
    | { type: 'MOVE_AGENT'; agentId: string; q: number; r: number }
    | { type: 'START_GAME'; /** 模擬流種子（uint32）；省略時由 UICommandSystem 產生並寫回紀錄（契約 S2） */ seed?: number }
    | { type: 'STOP_GAME' }
    /** 契約 G3：切換控制者與玩家指令（types/Orders.ts）。都是 GameCommand：戰鬥中排到 tick 開頭、進紀錄 */
    | { type: 'SET_CONTROLLER'; agentId: string; controller: ControllerKind }
    /** 玩家單位沒有指令時的姿態（PLAY P7）；只收玩家控制的單位 */
    | { type: 'SET_STANCE'; agentId: string; stance: Stance }
    | { type: 'ORDER_MOVE'; agentId: string; q: number; r: number }
    | { type: 'ORDER_ATTACK'; agentId: string; targetId: string }
    | { type: 'ORDER_CAST'; agentId: string; slot: number; targetId?: string; q?: number; r?: number }
    /** 清掉指令並停下 */
    | { type: 'ORDER_STOP'; agentId: string }
    | { type: 'SET_SHOWCASE_MODE'; enabled: boolean }
    | { type: 'CLEAR_BOARD'; keepScene?: boolean; skipRebuild?: boolean }
    | { type: 'RANDOMIZE_MAP'; w?: number; h?: number; layout?: HexLayout; sceneId?: string; randomizeScene?: boolean }
    | { type: 'CAMERA_ZOOM'; zoom: number }
    | { type: 'CAMERA_RESET_ZOOM' }
    | { type: 'CAMERA_PAN'; dx: number; dy: number }
    | { type: 'CAMERA_SNAP'; x: number; y: number; zoom?: number }
    | { type: 'SET_VIEWPORT'; width: number; height: number }
    /** 契約 R3：畫面四邊被 UI 蓋住的寬度（CSS px）；導播與置中用扣掉它之後的有效區域 */
    | { type: 'SET_VIEW_INSETS'; top: number; right: number; bottom: number; left: number }
    | { type: 'SET_AUDIO_VOLUME'; bus: 'master' | 'music' | 'sfx' | 'ui'; volume: number }
    | { type: 'SET_AUDIO_MUTED'; muted: boolean }
    | { type: 'SET_AUDIO_ANNOUNCER'; enabled: boolean }
    /** 畫面選項（ADR 0049）：唯一寫入 engine/settings/DisplayOptions.ts */
    | { type: 'SET_DISPLAY_OPTION'; key: DisplayOptionKey; value: boolean };

/**
 * 只影響畫面與聲音的指令：不改模擬，不進回放，立即套用。
 * 其餘 UICommand 都是 GameCommand：戰鬥中排到 tick 開頭套用並記錄（engine/core/CommandQueue.ts，執行期清單 VIEW_COMMAND_TYPES 要和這裡一致）。
 */
export type ViewCommand = Extract<UICommand, { type:
    | 'SET_DIRECTOR_ENABLED'
    | 'SET_CAMERA_TUNING'
    | 'SET_SHAKE_TUNING'
    | 'SET_WATCH_AGENT'
    | 'CAMERA_ZOOM'
    | 'CAMERA_RESET_ZOOM'
    | 'CAMERA_PAN'
    | 'CAMERA_SNAP'
    | 'SET_VIEWPORT'
    | 'SET_VIEW_INSETS'
    | 'SET_AUDIO_VOLUME'
    | 'SET_AUDIO_MUTED'
    | 'SET_AUDIO_ANNOUNCER'
    | 'SET_DISPLAY_OPTION'
    | 'SET_AIM';
}>;
export type GameCommand = Exclude<UICommand, ViewCommand>;

export * from './types/UIViewModel';
export * from './types/Match';
export * from './types/Orders';
export * from './types/Play';


export interface SceneTheme {
    id: string;
    name: string;
    background: string; 
    horizon: string;    
    fogColor: string;   
    textureType: 'VOID' | 'FOREST' | 'ICE' | 'MAGMA' | 'DESERT';
    obstacleStyle: string; 
    hexStroke: string; 
    ambientType: 'NONE' | 'SNOW' | 'ASH' | 'SPORES' | 'RAIN' | 'EMBER' | 'SAND';
    ambientColor: string;
    bgFeature: 'NONE' | 'SKY_RIVER' | 'AURORA' | 'CANOPY' | 'HEAT_WAVE' | 'DUNES';
}


export interface UnitStats {
    role: Role;
    maxHp: number;
    maxMp: number;
    moveSpeed: number; 
    movementType: MovementType; 
}

export interface ObstacleDef {
    id: string;
    name: string;
    blocksVision: boolean;
    blocksMovement: boolean;
    blocksFlying?: boolean; 
}

export enum NodeState {
    SUCCESS = 'S',
    FAILURE = 'F',
    RUNNING = 'R',
    PENDING = 'P'
}

export interface LogEntry {
    id: string;
    time: string;
    turn: number; 
    agentId: string; 
    team: Team | undefined;
    location: string; 
    actionType: LogActionType;
    actionName: string; 
    targetInfo?: string; 
    detail: string; 
    visualColor?: string; 
    action?: string;
    target?: string;
    loc?: string;
}

export type LogActionType = 'MOVE' | 'CAST' | 'HIT' | 'DECISION' | 'DEATH' | 'SYSTEM' | 'HEAL' | 'CC' | 'HAZARD';

interface KillStreakInfo {
    count: number;
    lastTime: number;
}

export interface GlobalSessionState {
    killStreaks: Map<string, KillStreakInfo>;
    /** 各陣營（Allegiance side）本場累計擊殺數（不受 KILL_STREAK_WINDOW 重置；KILL_SPREE 播報用） */
    sideKills: Map<number, number>;
    firstBloodTriggered: boolean;
}

export enum ToolType {
    SELECT = 'SELECT',
    ADD_BLUE = 'ADD_BLUE',
    ADD_RED = 'ADD_RED',
    OBSTACLE = 'OBSTACLE',
    DELETE = 'DELETE'
}

// ══════════════════════════════════════════════════════════════
// UI Window System Types (SSOT)
// ══════════════════════════════════════════════════════════════

export type WindowId =
    | 'logs'
    | 'db'
    | 'vfxmap'
    | 'inspector'
    | 'behaviorTree'
    | 'monitor'
    | 'directorSettings'
    | 'zoneSettings'
    | 'showcaseSettings'
    | 'audioSettings'
    | 'displaySettings';

export interface WindowRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** 契約 U1：應用模式。視窗在哪些模式可用由 WindowDef.modes 列出 */
export type AppMode = 'SHOWCASE' | 'MANUAL' | 'GAME_OVER' | 'PLAY' | 'REPLAY' | 'EDIT';

export interface WindowDef {
    id: WindowId;
    title: string;
    icon?: string;
    defaultRect: WindowRect;
    minSize: { width: number; height: number };
    kind?: 'window' | 'toolbar';
    /** 契約 U1：這個視窗在哪些模式可以開（例：結算畫面 GAME_OVER 只留戰鬥記錄）。目前模式由 appModeOf 給 */
    modes: readonly AppMode[];
}

export interface WindowState {
    id: WindowId;
    isOpen: boolean;
    isCollapsed: boolean;
    isMaximized: boolean;
    rect: WindowRect;
    prevRect?: WindowRect;
    zIndex: number;
}

interface SerializedWindowState {
    x: number;
    y: number;
    w: number;
    h: number;
    max?: boolean;
    open?: boolean;
    collapsed?: boolean;
}

export type SerializedWindowMap = Record<string, SerializedWindowState>;

// ══════════════════════════════════════════════════════════════
// Unit Appearance, Body Types & 2.5D Sprite Types (SSOT)
// ══════════════════════════════════════════════════════════════

export type BodyTypeId = 'MALE' | 'FEMALE';

export interface BodyTypeProfile {
    label: string;
    enabled: boolean;
    heightScale: number;
    shadowScale: number;
    anchorYOffset: number;
    fallback: BodyTypeId | null;
}

export interface SpriteAppearanceConfig {
    manifestKey: string;
    targetHeight: number;
    shadowRadius: number;
    flashStrength: number;
}



// ══════════════════════════════════════════════════════════════
// Terrain Ambience (R2): 地表細節 / 液面循環 / 天氣粒子設定型別（資料在 data/vfx/terrainAmbience.ts）
// ══════════════════════════════════════════════════════════════

export type TerrainAmbienceBiome = 'VOID' | 'FOREST' | 'ICE' | 'MAGMA' | 'DESERT';
export type AmbienceWeatherType = 'SNOW' | 'ASH' | 'EMBER' | 'SPORES' | 'SAND' | 'VOID';

/** 隨機範圍：value = min + Math.random() * spread */
interface AmbienceRange {
    min: number;
    spread: number;
}

/** 無縫循環動畫：一個完整週期（秒）預渲染成 frames 張影格 */
interface LoopTiming {
    period: number;
    frames: number;
}

interface GrassTuftConfig {
    x: number;
    y: number;
    /** 草叢精靈編號（1 起算，會隨地形 variant 輪替） */
    sprite: number;
}

interface GrassSpriteConfig {
    size: number;
    anchorX: number;
    anchorY: number;
    scaleBase: number;
    scaleStep: number;
    scaleCycle: number;
    bladeHeight: number;
    bladeWidth: number;
    shadowRadiusMul: number;
    shadowColor: string;
    rootColor: string;
    tipColor: string;
    midStop: number;
    curveCtrl: number;
}

export interface GrassDetailConfig {
    kind: 'GRASS';
    baked: false;
    loop: LoopTiming;
    fallbackColor: string;
    tufts: readonly GrassTuftConfig[];
    windAmplitude: number;
    windXPhase: number;
    sprite: GrassSpriteConfig;
    /** 預渲染草叢（ObstacleSpriteStore 的裝飾圖集）；載入前退回 sprite 程序化草叢 */
    decor: { type: string; bakeScale: number; scale: number; frameStep: number; countByVariant: readonly number[] };
}

export interface IceSheenDetailConfig {
    kind: 'ICE_SHEEN';
    baked: false;
    loop: LoopTiming;
    radiusRatio: number;
    gradientSpan: number;
    slideWrap: number;
    slideOffset: number;
    bandHalfWidth: number;
    bandPeakColor: string;
    bandEdgeColor: string;
    scratchColor: string;
    scratchWidth: number;
    scratches: readonly (readonly [number, number, number, number])[];
    framePad: number;
}

export interface SandRipplesDetailConfig {
    kind: 'SAND_RIPPLES';
    baked: true;
    fallbackColor: string;
    lineWidth: number;
    alpha: number;
    rowFrom: number;
    rowTo: number;
    rowSpacing: number;
    xFrom: number;
    xTo: number;
    xStep: number;
    waveFrequency: number;
    waveAmplitude: number;
    offsetAmplitude: number;
    variantPhases: readonly number[];
}

export interface RunesDetailConfig {
    kind: 'RUNES';
    baked: true;
    variantMask: readonly boolean[];
    arms: number;
    armLength: number;
    lineWidth: number;
    alpha: number;
}

interface NoDetailConfig {
    kind: 'NONE';
    baked: false;
}

type TerrainSurfaceDetailConfig =
    | GrassDetailConfig
    | IceSheenDetailConfig
    | SandRipplesDetailConfig
    | RunesDetailConfig
    | NoDetailConfig;

interface TerrainLiquidSurfaceConfig {
    color: string;
    intensity: number;
}

/**
 * 靜態地表裝飾（VISUAL_ROADMAP T2）：烘進地塊 sprite（bakeBlock），依地形 variant 決定擺幾個、擺哪裡。
 * spots 是頂面中心起算的地面座標（canvas 單位，y 已是等距壓縮後）；只用前半格（y ≥ 0），裝飾頂端才不會超出 sprite。
 */
export interface TerrainDecorConfig {
    type: string;
    scale: number;
    spots: readonly { x: number; y: number }[];
    /** 索引＝variant % length：這個 variant 擺前幾個 spot */
    countByVariant: readonly number[];
}

/**
 * 崖邊裝飾（VISUAL_ROADMAP T2）：烘進地塊 sprite，只畫在「前側、鄰格較低」的邊（edgeMask 位元且 edgeIsFront）。
 *  - FRINGE：垂草（沿邊每 spacing 一根，往下垂 minLen..maxLen）
 *  - EAVE：積雪簷（沿邊粗白帶＋垂冰）
 *  - GLOW：發光邊（加法描邊＋往下滴落的光痕；drips 0＝只描邊）
 */
export type TerrainEdgeConfig =
    | { kind: 'FRINGE'; color: string; tipColor: string; spacing: number; minLen: number; maxLen: number; width: number }
    | { kind: 'EAVE'; color: string; width: number; dripEvery: number; dripMin: number; dripMax: number; dripWidth: number }
    | { kind: 'GLOW'; color: string; width: number; alpha: number; dripEvery: number; dripMin: number; dripMax: number };

export interface TerrainAmbienceEntry {
    /** 非 null 時在崖邊（前側落差邊）烘進裝飾 */
    edge: TerrainEdgeConfig | null;
    /** 非 null 時烘進靜態地表裝飾 */
    decor: TerrainDecorConfig | null;
    detail: TerrainSurfaceDetailConfig;
    /** 非 null 時，地塊頂面疊一層循環液面（drawLiquid） */
    liquid: TerrainLiquidSurfaceConfig | null;
}

/**
 * 液面循環影格（熔岩地塊、液態危害；TerrainLoopAtlas.bakeLiquid）。
 * 結構：發光熔體（中心亮、邊緣暗的放射漸層＋脈動）→ 漂移的冷卻硬殼（無縫 Voronoi，裂縫露出熔體）→
 * 冒泡 → 邊緣暗環。所有動作的諧波數都是整數，頭尾影格無縫。
 */
export interface LiquidLoopConfig {
    loop: LoopTiming;
    radiusRatio: number;
    pad: number;
    baseAlpha: number;
    intensityStep: number;
    /** 烘焙像素密度（每 canvas 單位幾 px），繪製時縮回 canvas 單位 */
    bakeScale: number;
    /** 硬殼位移不同的變體數（依格子雜湊選，鄰格不同步） */
    variants: number;
    /** 熔體配色：由液面基準色往這些顏色混合（0..1） */
    melt: { coreColor: string; coreMix: number; hotColor: string; hotMix: number; edgeDarken: number; coreStop: number; hotStop: number };
    /** 熔體亮度脈動：1 + amp * sin(2π * harmonic * u) */
    pulse: { harmonic: number; amp: number };
    /** 無縫硬殼貼圖：tile＝邊長（地面座標 px）、cells＝格點數、crack＝裂縫半寬、heat＝裂縫旁硬殼泛紅的寬度 */
    crust: { tile: number; cells: number; seed: number; crack: number; heat: number; alpha: number; color: string; heatColor: string; grain: number };
    /** 硬殼沿圓周漂移（半徑 px、整數諧波），變體之間再錯開 variantShift 個 tile 比例 */
    drift: { radius: number; harmonic: number; variantShift: number };
    /** 冒泡：每個泡泡在週期內生滅 harmonic 次 */
    bubbles: { count: number; radius: number; orbit: number; harmonic: number; alpha: number; color: string };
    /** 邊緣暗環（硬殼堆積在岸邊） */
    rim: { color: string; width: number };
}

export interface WeatherAmbienceConfig {
    /** 品質階層 0 的生成間隔（秒）；低階層除以 VFX_BUDGET.TIER_EMISSION_RATIOS */
    interval: number;
    /** 品質階層 0 的同時存在天氣粒子上限；低階層乘以 TIER_EMISSION_RATIOS */
    maxActive: number;
    /** 1 或 2 種零件（T4：天氣改六角零件管線）；兩種時 primaryChance 為取第一種的機率 */
    parts: readonly PartSpec[];
    /** 零件的基準半徑（px）：粒子 size 除以它就是繪製縮放 */
    partRadius: number;
    primaryChance: number;
    /** 拉長型零件（spark）沿速度方向轉；其餘不轉 */
    alignToVelocity: boolean;
    size: AmbienceRange;
    vx: AmbienceRange;
    vy: AmbienceRange;
    /** 壽命（秒）；null = 生成範圍寬度 / vx（剛好飛越整個範圍） */
    life: number | null;
    /** ANYWHERE／LEFT_EDGE＝天氣範圍（地圖外擴 WEATHER_BOUNDS.padding）；ISLAND＝只在地圖格子範圍內（霧氣、光柱） */
    spawn: 'ANYWHERE' | 'LEFT_EDGE' | 'ISLAND';
    blendMode: GlobalCompositeOperation;
    /** 以下為地圖氛圍層（T3）用的覆寫；未設時用 WEATHER_BOUNDS 的高度、WEATHER_PART_ANIM、不旋轉 */
    z?: AmbienceRange;
    vz?: AmbienceRange;
    anim?: PartAnim;
    /** 固定旋轉（弧度，光柱斜射）；alignToVelocity 為 true 時忽略 */
    rotation?: number;
}

export interface WeatherBoundsConfig {
    fallbackW: number;
    fallbackH: number;
    offsetX: number;
    offsetY: number;
    pxPerTile: number;
    padding: number;
    zMin: number;
    zSpread: number;
}

export interface ActiveZone {
    q: number;
    r: number;
    radius: number;
    color: string;
    progress: number;
    team: Team;
}

