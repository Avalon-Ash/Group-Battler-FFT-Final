
// ╔══════════════════════════════════════════════════════════╗
// ║  AgentManager — 單位生命週期管理                         ║
// ║  職責：addAgent / handleDeadState / updateDeathState      ║
// ║  [ARCH] deathTimer 由此累計，deathMotion.ts 導出死亡動畫  ║
// ║  deathLaunch（擊飛初速）由此建立，deathMotion.ts 讀它     ║
// ╚══════════════════════════════════════════════════════════╝

import { GameEngine } from "../game";           // GameEngine 仍從 game.ts 取（避免循環依賴）
import { hasHitAction, roleSkills } from "../core/SkillQueries";
import { Agent } from "../core/Agent";
import { Role, Team, Skill, BodyTypeId, AnimState, ActionState, FactionLook } from "../../types";            // [ARCH] Agent 型別契約統一從 types.ts 取
import { UNIT_DB } from "../../data/units";
import { FACTION_VISUALS } from "../../data/vfx/faction_visuals";
import { AGENT_CONSTANTS, PHYSICS, ROYALE_RULES } from "../../constants";
import { random } from "../math/rng";
import { pickBodyType } from "../../data/units/appearance/bodyTypes";
import { unitEventPos } from "../events/EventPos";

export type DeadStateContext = Pick<GameEngine, 'log' | 'events' | 'bus' | 'getTerrainHeight' | 'mapConfig' | 'agents' | 'map'>;

export class AgentManager {
    /**
     * 體型雜湊的鹽（沒指定體型的單位用）。每顆引擎各一份（以前是靜態欄位，多顆引擎互相干擾）；
     * START_GAME 改成這一場的種子（唯一寫入者 UICommandSystem），戰中生成的單位才能重播（契約 S2）。
     */
    public matchSalt: number = 0;

    /**
     * 開戰／重開前的單位準備（P10 自 game.ts facade 移入）：依 skillIds 重建技能、重建行為樹、動畫與行動狀態歸 IDLE。
     * @param resetAction false 時保留 actionState（restart 前已由 resetAgent（engine/core/AgentLifecycle.ts）清過，與舊行為逐位元相同）
     */
    public static prepareForBattle(agent: Agent, engine: GameEngine, resetAction: boolean = true) {
        agent.skills = agent.skillIds.map(id => engine.skillDB.find(s => s.id === id) || null);
        agent.bt = engine.ai.buildAI(agent, engine);
        agent.animState = AnimState.IDLE;
        if (resetAction) agent.actionState = ActionState.IDLE;
    }

    /** 這場的開局血量：大逃殺時各職業與平均的差距減半；其他玩法回 undefined（用職業血量）。 */
    public static spawnHp(role: Role, engine: Pick<GameEngine, 'battleSetup'>): number | undefined {
        if (engine.battleSetup.factions < ROYALE_RULES.MIN_FACTIONS) return undefined;
        const all = Object.values(UNIT_DB).map(u => u.maxHp);
        const mean = all.reduce((x, y) => x + y, 0) / all.length;
        return Math.round(mean + (UNIT_DB[role].maxHp - mean) * ROYALE_RULES.HP_GAP_SCALE);
    }

    /**
     * 由職業導出、開戰快照不存的欄位（移速、移動類型、跳躍、重量）。職業→數值只在這裡對應：
     * 生成（applyRoleStats）與 EDIT_AGENT 換職業共用，換職業後還原快照才會和現場一致（契約 S2）。
     */
    public static applyRoleMotion(agent: Agent, setup?: GameEngine['battleSetup']) {
        const stats = UNIT_DB[agent.role];
        if (!stats) return;
        agent.moveSpeed = stats.moveSpeed * (setup?.pace ?? 1);
        agent.movementType = stats.movementType;
        agent.jump = stats.jump;
        agent.weight = stats.weight;
    }

    /**
     * EDIT_AGENT 換職業：血量上限、魔力上限換成新職業的（大逃殺照 spawnHp 縮小差距），
     * 現有血量、魔力照原本的比例縮放（開戰前是滿血，換完仍是滿血；還活著的不會被縮成 0）。
     * 上限的來源和生成同一處（UNIT_DB、spawnHp），移動數值走 applyRoleMotion。
     */
    public static applyRoleChange(agent: Agent, engine: Pick<GameEngine, 'battleSetup'>) {
        const stats = UNIT_DB[agent.role];
        if (!stats) return;
        const hpRatio = agent.maxHp > 0 ? agent.hp / agent.maxHp : 1;
        const mpRatio = agent.maxMp > 0 ? agent.mp / agent.maxMp : 0;
        agent.maxHp = AgentManager.spawnHp(agent.role, engine) ?? stats.maxHp;
        const hp = Math.round(agent.maxHp * hpRatio);
        agent.hp = agent.hp > 0 ? Math.max(1, hp) : 0;
        agent.maxMp = stats.maxMp;
        agent.mp = Math.round(agent.maxMp * mpRatio);
        AgentManager.applyRoleMotion(agent, engine.battleSetup);
    }

    /** 換控制者（契約 G3）後重建這個單位的 AI：圖由控制者決定（AISystem.buildAI）。開戰前不用，開戰時 prepareForBattle 會建 */
    public static rebuildAI(agent: Agent, engine: GameEngine): void {
        agent.bt = engine.ai.buildAI(agent, engine);
    }

    public static applyRoleStats(agent: Agent, hpOverride?: number, applyJitter: boolean = false, setup?: GameEngine['battleSetup']) {
        const stats = UNIT_DB[agent.role];
        if (stats) {
            agent.maxHp = hpOverride || stats.maxHp;
            agent.hp = agent.maxHp;
            agent.maxMp = stats.maxMp;
            AgentManager.applyRoleMotion(agent, setup);
        }

        if (applyJitter) {
            const baseInterval = AGENT_CONSTANTS.AI_UPDATE_INTERVAL_BY_ROLE[agent.role] ?? AGENT_CONSTANTS.DEFAULT_AI_UPDATE_INTERVAL;
            agent.aiUpdateInterval = baseInterval + random() * AGENT_CONSTANTS.AI_UPDATE_INTERVAL_JITTER;
            agent.aiUpdateTimer = 0;
        }
    }

    public addAgent(engine: GameEngine, team: Team, q: number, r: number, hpOverride?: number, roleOverride?: Role, bodyTypeOverride?: BodyTypeId, sideOverride?: number, lookOverride?: FactionLook, idOverride?: string): Agent | null {
        if (!engine.map.isValid(q, r) || engine.map.isBlocked(q, r, engine)) return null;
        
        // idOverride：還原開戰快照時沿用原本的 id（engine/core/MatchSnapshot.ts），不消耗流水號
        const id = idOverride ?? engine.nextId(team === Team.BLUE ? 'BLU' : 'RED');
        const a = new Agent(id, team, q, r, engine.mapConfig);
        if (sideOverride !== undefined) a.side = sideOverride;
        if (lookOverride) a.look = lookOverride;
        
        if (roleOverride) {
            a.role = roleOverride;
        } else {
            const allRoles = [Role.TANK, Role.WARRIOR, Role.RANGER, Role.MAGE, Role.SUPPORT];
            a.role = allRoles[Math.floor(random() * allRoles.length)];
        }
        
        a.bodyType = bodyTypeOverride ?? pickBodyType(a.id, this.matchSalt);
        AgentManager.applyRoleStats(a, hpOverride ?? AgentManager.spawnHp(a.role, engine), false, engine.battleSetup);

        const validSkills = roleSkills(engine.skillDB, a.role, team);
        const rndS = (ar: Skill[]) => ar.length > 0 ? ar[Math.floor(random() * ar.length)].id : null;
        // 大逃殺的大招與主動從所有職業、隊伍抽（普攻仍照職業）。獨自一人的陣營不抽要靠隊友才有用的自傷補血。
        const { factions, unitsPerFaction } = engine.battleSetup;
        const slotSkills = factions < ROYALE_RULES.MIN_FACTIONS ? validSkills : engine.skillDB.filter(s =>
            unitsPerFaction > 1 || !hasHitAction(s, 'SELF_DAMAGE'));

        a.skillIds = [
            rndS(slotSkills.filter(s => s.tag === 'ULT')),
            rndS(slotSkills.filter(s => s.tag === 'ACTIVE')),
            rndS(validSkills.filter(s => s.tag === 'BASIC')),
            // 機動技一定是自己職業的，大逃殺也一樣：它是職業定位
            rndS(validSkills.filter(s => s.tag === 'MOBILITY'))
        ];
        
        const visual = FACTION_VISUALS[team] || FACTION_VISUALS[Team.BLUE];
        a.spawnTimer = 0.5;
        engine.events.push({ type: 'SPAWN', pos: unitEventPos(a, engine), color: visual.primaryColor, sourceId: a.id });

        if (engine.battleStarted) {
            a.skills = a.skillIds.map(id => engine.skillDB.find(s => s.id === id) || null);
            a.bt = engine.ai.buildAI(a, engine);
            // SSOT: Initial state handled by AnimationSystem
        }

        engine.agents.push(a);
        engine.map.registerAgent(a);
        return a;
    }

    public handleDeadState(a: Agent, engine: DeadStateContext, reason: string = '死亡', text?: string) {
        if (a.fullyDead || a.deadLogged) return;
        
        engine.log(a, 'DEATH', reason, null, reason === '墜落出局' ? `${a.id} 隨地板崩落虛空` : '陣亡');
        engine.events.push({ 
            type: 'DEATH', 
            pos: unitEventPos(a, engine), 
            sourceId: a.id, 
            targetId: a.id,
            team: a.team,
            ...(text ? { text } : {})
        });
        
        if (a.lastHitSourceId) {
            engine.events.push({
                type: 'KILL',
                pos: unitEventPos(a, engine),
                sourceId: a.lastHitSourceId,
                targetId: a.id
            });
            engine.bus.emit('KILL', { killerId: a.lastHitSourceId, victimId: a.id });
        }
            
        a.deadLogged = true;
        a.deathTimer = 0; // [FIX] Start accumulator at 0 (computeDeathFade reads it)
        
        // ── [FIX] Freeze physics on death ──
        a.physics.vx = 0;
        a.physics.vy = 0;
        a.physics.vz = 0;
        a.physics.x = 0;
        a.physics.y = 0;
        a.physics.z = 0;
        a.isMoving = false;
        a.outOfBounds = false;
        a.banished = false;
        a.effects.BANISH.remaining = 0;
        a.effects.BANISH.max = 0;
        a.effects.STASIS.remaining = 0;
        a.effects.STASIS.max = 0;
        a.path = [];
        a.trailHistory = [];
        // ──────────────────────────────────

        // [PROMPT] 透過 EventBus 通知 Renderer 清理及回收長效粒子
        engine.bus.emit('AGENT_RESET', { agentId: a.id });

        // [FIX] Trigger Unit Shatter (Ragdoll Parts)
        // 碎裂特效由 Renderer 訂閱 AGENT_DIED 播放（邏輯層不碰 VFX）。
        const groundZ = engine.getTerrainHeight(a.q, a.r);
        
        const IMPACT_STRENGTH = 300;
        let impactX = 0, impactY = 0;
        if (a.lastHitSourceId) {
            const src = engine.agents.find(x => x.id === a.lastHitSourceId);
            if (src) {
                const dx = a.px - src.px;
                const dy = a.py - src.py;
                const len = Math.sqrt(dx * dx + dy * dy) || 1;
                impactX = (dx / len) * IMPACT_STRENGTH;
                impactY = (dy / len) * IMPACT_STRENGTH;
            }
        }
        if (impactX === 0 && impactY === 0) {
            const angle = random() * Math.PI * 2;
            impactX = Math.cos(angle) * IMPACT_STRENGTH * AGENT_CONSTANTS.RANDOM_DEATH_IMPACT_FACTOR;
            impactY = Math.sin(angle) * IMPACT_STRENGTH * AGENT_CONSTANTS.RANDOM_DEATH_IMPACT_FACTOR;
        }
        
        // [ARCH] deathKnockOffset 讀這組初速，結合 deathTimer 推導死亡擊飛位移（渲染層無狀態）。
        a.deathLaunch = {
            vx: impactX * PHYSICS.DEATH_LAUNCH_IMPACT_SHARE,
            vy: impactY * PHYSICS.DEATH_LAUNCH_IMPACT_SHARE,
            vz: PHYSICS.DEATH_LAUNCH_SPEED_Z,
        };

        engine.bus.emit('AGENT_DIED', { agent: a, groundZ, impactX, impactY });
        // SSOT: AnimationSystem will see hp <= 0 and set AnimState.DEAD
        engine.map.unregisterAgent(a);
    }

    /**
     * [ARCH] 累計死亡計時器，死亡動畫、擊飛與淡出都由它導出（deathMotion.ts）
     * 當累計時間超過 DEATH_ANIM_DURATION 後將單位標記為 fullyDead
     */
    public updateDeathState(agent: Agent, dt: number) {
        if (agent.hp <= 0 && !agent.fullyDead) {
            agent.deathTimer += dt;

            // 墜入虛空（outOfBounds）的屍體沒有可播的死亡動畫，立即回收
            if (agent.outOfBounds || agent.deathTimer >= agent.DEATH_ANIM_DURATION) {
                // fullyDead 設為 true 後，deathTimer 停止累計（見外部 tick 判斷或此處 if 條件）
                agent.fullyDead = true;
            }
        }
    }
}
