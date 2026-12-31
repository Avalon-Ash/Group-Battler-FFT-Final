
// [ENTITY] 純資料容器，不放任何方法。
// 生命週期（存檔／重置）在 AgentLifecycle.ts；其他邏輯請移至對應 System。

import { Skill, Hex, BodyTypeId, EffectSlots, SpecialVisualStatus, AgentView, FactionLook } from "../../types";
import type { ControllerKind, Order, Stance } from "../../types";
import { Team, Role, MovementType, AnimState, AIState, ActionState } from "../types/Enums";
import type { AIMode } from "../../types";
import { HexUtils, MapConfig } from "../utils";
import { BTNode } from "../behaviorTree";
import { AGENT_CONSTANTS } from "../../constants";
import { createEffectSlots } from "./Effects";
import { createAgentView } from "./ViewCommands";

export type { SpecialVisualStatus, AgentView };

export class Agent {
    public id: string;
    public team: Team;
    /** 敵我與勝負用的陣營（engine/core/Allegiance.ts）。一般模式等於 team；大逃殺每人一個 */
    public side: number;
    public role: Role;
    public q: number;
    public r: number;
    public px: number;
    public py: number;
    public bodyType?: BodyTypeId;
    /** 陣營外觀（換色版本）。生成時由 agentManager 寫入；三個陣營以下等於 { skinTeam: team, hue: null } */
    public look: FactionLook;

    public hp: number = 100;
    public maxHp: number = 100;
    public shield: number = 0;
    public maxShield: number = 0;
    public mp: number = 0;
    public maxMp: number = 100;
    public moveSpeed: number = 1.0;
    public moveSpeedMult: number = 1.0;
    public jump: number = 1;
    public weight: number = 1;
    public movementType: MovementType = MovementType.GROUND;

    public skillIds: (string | null)[] = [null, null, null, null];
    public skills: (Skill | null)[] = [];
    public castingSkillIdx: number = -1;
    public castTimer: number = 0;
    public castingAnimationTimer: number = 0;
    public curCDs: number[] = [0, 0, 0, 0];
    public currentTelegraph: {q: number, r: number}[] | null = null;

    public isMoving: boolean = false;
    public path: Hex[] = [];
    public trajectory: Hex[] = [];
    public moveProgress: number = 0;
    /**
     * 走路中：半格換路的起點（當時的 px／py），null＝這一步從目前格心出發。沒在走：停在格子之間的站位（只有玩家單位），null＝站在格心。
     * 寫入者：移動域（MovementSystem、MotionCommands 設，MotionEngine 清）
     */
    public stepFrom: { x: number; y: number } | null = null;
    public stuckTicks: number = 0;
    public facing: number = 1;
    public target: Agent | null = null;
    /** 施法的地面落點／靠近隊友的格（戰鬥用） */
    public targetHex: Hex | null = null;
    /** 這個戰鬥時間之前不重新選敵（嘲諷、站在危險格除外） */
    public targetLockUntil: number = 0;
    /** 這個戰鬥時間之前不因目的地改變重新尋路（路徑失效不受限） */
    public nextRepathAt: number = 0;
    /** RETREAT 的逃生目的地；只由 EscapeWarning 寫入，和 targetHex 分開 */
    public escapeHex: Hex | null = null;
    /** [契約 G2] 施法目標（對友軍施法時和戰鬥目標 target 分開）；沒在選招或施法時是 null。target 只表示戰鬥目標。唯一寫入者 SkillStateMachine */
    public castTarget: Agent | null = null;
    /** [契約 G3] 控制者：決定用哪一張模式圖。唯一寫入者 UICommandSystem（SET_CONTROLLER） */
    public controller: ControllerKind = 'AI';
    /** 玩家單位沒有指令時的姿態（PLAY P7；唯一寫入者 UICommandSystem 的 SET_STANCE，見 AgentOwnership） */
    public stance: Stance = 'HOLD';
    /** [契約 G3] 玩家指令（null＝沒有）。ORDER_* 指令寫入，玩家圖的執行節點在完成時清掉 */
    public order: Order | null = null;
    public aiState: AIState = AIState.IDLE;
    /** 狀態拓樸目前的節點（null＝還沒開始）與進入時間；只由 ModeMachine 寫入 */
    public aiMode: AIMode | null = null;
    public aiModeSince: number = 0;
    public aiModeTrace: { t: number; from: AIMode | null; to: AIMode; why: string }[] = [];
    public bt: BTNode | null = null;
    
    public aiUpdateTimer: number = 0;
    public aiUpdateInterval: number = AGENT_CONSTANTS.DEFAULT_AI_UPDATE_INTERVAL;
    public forceAiUpdate: boolean = false;

    // SSOT Update: Store terrain height 'h' to ensure trails respect topography
    public trailHistory: {x: number, y: number, z: number, h: number}[] = [];

    // [ECS-lite S1] 狀態效果槽位（每種 EffectKind 固定一槽，零每幀配置）
    public effects: EffectSlots = createEffectSlots();

    public banished: boolean = false;
    public outOfBounds: boolean = false;


    public drStacks: Record<string, number> = {};
    public drTimers: Record<string, number> = {};

    public dragOverQ: number | null = null;
    public dragOverR: number | null = null;
    public view: AgentView = createAgentView();
    // [ownership] CC 施加的特殊外觀（狀態域：CCManager 施加、ControlSystem 到期清除）；visualStatus 由 AnimationSystem 從它推導。
    public ccVisual: SpecialVisualStatus = 'NONE';
    public hasLandedLastStand: boolean = false; // Track one-time EMP hit
    public spawnTimer: number = 0;
    public _interruptCooldown: number = 0;
    public _castCompleteCooldown: number = 0;

    public deadLogged: boolean = false;
    public deathTimer: number = 0;
    public readonly DEATH_ANIM_DURATION = AGENT_CONSTANTS.DEATH_ANIM_DURATION;
    public fullyDead: boolean = false;
    /** 死亡那一刻的擊飛初速（像素／秒），AgentManager 寫入；null＝沒死 */
    public deathLaunch: { vx: number; vy: number; vz: number } | null = null;
    public animState: AnimState = AnimState.IDLE;
    public lastHitDamage: number = 0;
    public lastHitSourceId: string | null = null;
    public actionState: ActionState = ActionState.IDLE;
    public fearMoveTimer: number = 0;

    public physics = {
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        angle: 0, vAngle: 0
    };

    public initialState: { q: number, r: number, maxHp: number, skillIds: (string|null)[], role: Role, bodyType?: BodyTypeId };

    constructor(id: string, team: Team, q: number, r: number, config: MapConfig) {
        this.id = id;
        this.team = team;
        this.side = team;
        this.look = { skinTeam: team, hue: null };
        this.role = Role.WARRIOR;
        this.q = q;
        this.r = r;

        const p = HexUtils.toPx(q, r, config);
        this.px = p.x;
        this.py = p.y;
        this.facing = team === Team.BLUE ? 1 : -1;
        
        this.aiUpdateInterval = AGENT_CONSTANTS.DEFAULT_AI_UPDATE_INTERVAL;
        this.aiUpdateTimer = 0;

        this.initialState = { q, r, maxHp: 100, skillIds: [], role: Role.WARRIOR, bodyType: this.bodyType };
    }
}
