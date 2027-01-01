// ╔══════════════════════════════════════════════════════════╗
// ║  PlayRehearsal — 選主角畫面的真戰場技能試演（模擬層）      ║
// ║  職責：在真正地圖與戰鬥管線上佈好主角與不還手的木樁，      ║
// ║        依技能特性擺位並下 ORDER_CAST 演完整招，離開時      ║
// ║        清乾淨不留殘留。                                    ║
// ║  上游：hooks/usePlayRehearsal.ts、tests/PlayRehearsal.test.ts。║
// ║  [ARCH] 屬模擬層，不得 import 表現層；寫入引擎一律經       ║
// ║  UI_COMMAND，不直接改 Agent 欄位。                         ║
// ╚══════════════════════════════════════════════════════════╝

import type { GameEngine } from '../../game';
import { Role, Team } from '../../../types';
import type { BodyTypeId, Hex, Skill, SkillStatus, UICommand } from '../../../types';
import { CAST_RULES, GAME_LOOP_PARAM, SKILL_SLOTS } from '../../../constants';
import { castMotion, hasHitAction, hasStatusIn, targetModeOf } from '../../core/SkillQueries';
import { hitOffset } from '../../math/HitCadence';
import { ultImpactDelay } from '../../math/UltFall';

const REHEARSAL_CONFIG = {
    MAP_W: 14,
    MAP_H: 12,
    SCENE_ID: 'FOREST',
    MAP_SEED: 20270101,
    CAST_SEED: 20270102,
    /** 清掉單位 spawnTimer（0.5s）需要的 60Hz tick 數 */
    SETTLE_TICKS: 32,
    HERO_MAX_HP: 3000,
    HERO_START_HP: 2400,
    ALLY_MAX_HP: 3000,
    ALLY_START_HP: 1500,
    ENEMY_MAX_HP: 6000,
    HOLD_BASIC_S: 0.6,
    HOLD_SKILL_S: 0.8,
    HOLD_ULT_S: 0.95,
    HOLD_HAZARD_S: 1.05,
    MAX_WAIT_BASIC_S: 1.0,
    MAX_WAIT_SKILL_S: 1.35,
    MAX_WAIT_ULT_S: 1.65,
    MAX_WAIT_HAZARD_S: 1.55,
    RANGE_MID: 2,
    PROJECTILE_FALLBACK_S: 0.3,
    SLOT_COUNT: 4,
} as const;

const SIM_DT = 1 / GAME_LOOP_PARAM.SIM_HZ;

const ALLY_BUFF_STATUSES: ReadonlySet<SkillStatus> = new Set<SkillStatus>([
    'SHIELD', 'HOT', 'INVINCIBLE', 'HASTE', 'REFLECT', 'LIFESTEAL',
]);

const HOSTILE_STATUSES: ReadonlySet<SkillStatus> = new Set<SkillStatus>([
    'STUN', 'BANISH', 'KNOCKBACK', 'PULL', 'DOT', 'SILENCE', 'ROOT', 'FEAR', 'TAUNT', 'BLIND', 'POLYMORPH', 'VULNERABLE', 'SLOW',
]);

const SLOT_BY_TAG: Readonly<Record<Skill['tag'], number>> = {
    ULT: SKILL_SLOTS.ULT,
    ACTIVE: SKILL_SLOTS.ACTIVE,
    BASIC: SKILL_SLOTS.BASIC,
    MOBILITY: SKILL_SLOTS.MOBILITY,
};

const CLOSE_FORMATION = {
    hero: { q: 0, r: 0 } as Hex,
    enemies: [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 2, r: -1 }] as readonly Hex[],
    allies: [{ q: 1, r: 0 }, { q: 1, r: -1 }] as readonly Hex[],
    hybridAllies: [{ q: 0, r: -1 }, { q: 0, r: 1 }] as readonly Hex[],
    hybridEnemies: [{ q: 2, r: 0 }, { q: 2, r: -1 }] as readonly Hex[],
    contextEnemy: { q: 2, r: 0 } as Hex,
} as const;

const MID_FORMATION = {
    hero: { q: -1, r: 0 } as Hex,
    enemies: [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 2, r: -1 }] as readonly Hex[],
    allies: [{ q: 1, r: 0 }, { q: 1, r: -1 }] as readonly Hex[],
} as const;

const RANGED_FORMATION = {
    hero: { q: -1, r: 0 } as Hex,
    /** 三個排成三角形：同一欄疊著站，血條會互相蓋住 */
    enemies: [{ q: 2, r: -1 }, { q: 3, r: -2 }, { q: 3, r: -1 }] as readonly Hex[],
    lineEnemies: [{ q: 2, r: 0 }, { q: 3, r: 0 }, { q: 2, r: -1 }] as readonly Hex[],
} as const;

interface RehearsalFormation {
    readonly hero: Hex;
    readonly enemies: readonly Hex[];
    readonly allies: readonly Hex[];
    readonly supportive: boolean;
    readonly targetAlly: boolean;
}

export interface RehearsalCast {
    readonly heroId: string;
    readonly primaryTargetId: string | null;
    readonly targetIds: readonly string[];
    readonly skill: Skill;
    readonly slot: number;
    readonly supportive: boolean;
    readonly startTime: number;
    /** 第一下打中的時間 */
    readonly impactTime: number;
    readonly impactEndTime: number;
    readonly minDoneTime: number;
    readonly maxDoneTime: number;
    readonly focusHex: Hex;
}

function send(engine: GameEngine, cmd: UICommand): void {
    engine.bus.emit('UI_COMMAND', cmd);
}

/** 該招是否以友軍／自己為主要作用對象（治療或威力 0 的增益技，不含放逐等負面控制）。 */
export function isSupportiveSkill(skill: Skill): boolean {
    if (skill.power < 0) return true;
    return skill.power === 0 && hasStatusIn(skill, ALLY_BUFF_STATUSES);
}

/** 依技能射程、位移、貫穿與敵友性決定主角與木樁站位（全在平坦無樹石的中央區）。 */
function planRehearsalFormation(skill: Skill): RehearsalFormation {
    const supportive = isSupportiveSkill(skill);
    if (supportive) {
        if (skill.range === 0 && skill.type === 'SINGLE') {
            return { hero: CLOSE_FORMATION.hero, enemies: [CLOSE_FORMATION.contextEnemy], allies: [], supportive: true, targetAlly: false };
        }
        if (skill.range === 0) {
            const alsoHostile = hasStatusIn(skill, HOSTILE_STATUSES);
            return {
                hero: CLOSE_FORMATION.hero,
                enemies: alsoHostile ? CLOSE_FORMATION.hybridEnemies : [],
                allies: alsoHostile ? CLOSE_FORMATION.hybridAllies : CLOSE_FORMATION.allies,
                supportive: true,
                targetAlly: true,
            };
        }
        return { hero: MID_FORMATION.hero, enemies: [], allies: MID_FORMATION.allies, supportive: true, targetAlly: true };
    }

    if (skill.range <= 1 || castMotion(skill) === 'BACK') {
        return { hero: CLOSE_FORMATION.hero, enemies: CLOSE_FORMATION.enemies, allies: [], supportive: false, targetAlly: false };
    }
    if (skill.range <= REHEARSAL_CONFIG.RANGE_MID) {
        return { hero: MID_FORMATION.hero, enemies: MID_FORMATION.enemies, allies: [], supportive: false, targetAlly: false };
    }
    const enemies = hasHitAction(skill, 'LINE_THROUGH') ? RANGED_FORMATION.lineEnemies : RANGED_FORMATION.enemies;
    return { hero: RANGED_FORMATION.hero, enemies, allies: [], supportive: false, targetAlly: false };
}

function clearAllSkillSlots(engine: GameEngine, agentId: string): void {
    for (let s = 0; s < REHEARSAL_CONFIG.SLOT_COUNT; s++) {
        send(engine, { type: 'SET_AGENT_SKILL', agentId, slot: s, skillId: null });
    }
}

function stopHeroCast(engine: GameEngine): void {
    let hadCast = false;
    for (const a of engine.agents) {
        if (a.controller === 'PLAYER') {
            if (a.castingSkillIdx !== -1) hadCast = true;
            send(engine, { type: 'ORDER_STOP', agentId: a.id });
        }
    }
    // 正在詠唱時推進 1 tick 把 CAST_CANCEL 送到匯流排，讓 AudioSystem 立刻收掉奧義蓄力聲
    if (hadCast && engine.isRunning) {
        engine.tick(SIM_DT);
    }
}

function placeHero(engine: GameEngine, team: Team, role: Role, bodyType: BodyTypeId, hex: Hex, skill: Skill | null): string | null {
    send(engine, { type: 'PLACE_AGENT', team, q: hex.q, r: hex.r, role, bodyType });
    const hero = engine.getAgentAt(hex.q, hex.r);
    if (!hero) return null;
    send(engine, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
    send(engine, {
        type: 'EDIT_AGENT',
        agentId: hero.id,
        maxHp: REHEARSAL_CONFIG.HERO_MAX_HP,
        hp: REHEARSAL_CONFIG.HERO_START_HP,
        mp: hero.maxMp,
    });
    clearAllSkillSlots(engine, hero.id);
    if (skill) {
        send(engine, { type: 'SET_AGENT_SKILL', agentId: hero.id, slot: SLOT_BY_TAG[skill.tag], skillId: skill.id });
    }
    return hero.id;
}

function placeDummy(engine: GameEngine, team: Team, role: Role, hex: Hex, maxHp: number, hp: number): string | null {
    send(engine, { type: 'PLACE_AGENT', team, q: hex.q, r: hex.r, role });
    const dummy = engine.getAgentAt(hex.q, hex.r);
    if (!dummy) return null;
    send(engine, { type: 'EDIT_AGENT', agentId: dummy.id, maxHp, hp });
    clearAllSkillSlots(engine, dummy.id);
    return dummy.id;
}

function settleSpawn(engine: GameEngine): void {
    for (let i = 0; i < REHEARSAL_CONFIG.SETTLE_TICKS; i++) {
        engine.tick(SIM_DT);
    }
}

/** 進選主角畫面時先把試演場建好（蓋在舞台後面），點技能就能直接演、不等換圖。 */
export function enterRehearsalArena(engine: GameEngine, role: Role, team: Team, bodyType: BodyTypeId): void {
    stopHeroCast(engine);
    send(engine, { type: 'SET_REHEARSAL_MODE', enabled: true });
    // 觀戰時自己縮放過的話，鏡頭會守住那個倍率，試演就推不近
    send(engine, { type: 'CAMERA_RESET_ZOOM' });
    send(engine, { type: 'SET_TIME_SCALE', timeScale: 1 });
    send(engine, { type: 'STOP_GAME' });
    send(engine, { type: 'CLEAR_BOARD', keepScene: true, skipRebuild: true });
    engine.seedSimulation(REHEARSAL_CONFIG.MAP_SEED);
    send(engine, {
        type: 'RANDOMIZE_MAP',
        w: REHEARSAL_CONFIG.MAP_W,
        h: REHEARSAL_CONFIG.MAP_H,
        layout: 'FLAT',
        sceneId: REHEARSAL_CONFIG.SCENE_ID,
        randomizeScene: false,
    });
    stageIdleHero(engine, role, team, bodyType);
}

/** 在既有試演場上重排待機主角與敵方木樁（換職業或陣營、演完退回舞台時用；不重建地圖）。 */
export function stageIdleHero(engine: GameEngine, role: Role, team: Team, bodyType: BodyTypeId): void {
    if (!engine.isRehearsal) return;
    stopHeroCast(engine);
    send(engine, { type: 'STOP_GAME' });
    send(engine, { type: 'CLEAR_BOARD', keepScene: true, skipRebuild: true });
    const enemyTeam = team === Team.BLUE ? Team.RED : Team.BLUE;
    placeHero(engine, team, role, bodyType, MID_FORMATION.hero, null);
    for (const h of MID_FORMATION.enemies) {
        placeDummy(engine, enemyTeam, Role.RANGER, h, REHEARSAL_CONFIG.ENEMY_MAX_HP, REHEARSAL_CONFIG.ENEMY_MAX_HP);
    }
    send(engine, { type: 'START_GAME', seed: REHEARSAL_CONFIG.CAST_SEED });
    settleSpawn(engine);
    send(engine, { type: 'STOP_GAME' });
}

/** 清空上一招殘留、擺好這一招的木樁並立刻送 ORDER_CAST；回傳本次試演的時間與目標資訊。 */
export function startRehearsalCast(
    engine: GameEngine,
    role: Role,
    team: Team,
    bodyType: BodyTypeId,
    skill: Skill,
): RehearsalCast | null {
    if (!engine.isRehearsal) enterRehearsalArena(engine, role, team, bodyType);
    stopHeroCast(engine);
    send(engine, { type: 'SET_TIME_SCALE', timeScale: 1 });
    send(engine, { type: 'STOP_GAME' });
    send(engine, { type: 'CLEAR_BOARD', keepScene: true, skipRebuild: true });

    const formation = planRehearsalFormation(skill);
    const enemyTeam = team === Team.BLUE ? Team.RED : Team.BLUE;
    const heroId = placeHero(engine, team, role, bodyType, formation.hero, skill);
    if (!heroId) return null;

    const enemyIds: string[] = [];
    for (const h of formation.enemies) {
        const id = placeDummy(engine, enemyTeam, Role.RANGER, h, REHEARSAL_CONFIG.ENEMY_MAX_HP, REHEARSAL_CONFIG.ENEMY_MAX_HP);
        if (id) enemyIds.push(id);
    }
    const allyIds: string[] = [];
    for (const h of formation.allies) {
        const id = placeDummy(engine, team, Role.WARRIOR, h, REHEARSAL_CONFIG.ALLY_MAX_HP, REHEARSAL_CONFIG.ALLY_START_HP);
        if (id) allyIds.push(id);
    }

    send(engine, { type: 'START_GAME', seed: REHEARSAL_CONFIG.CAST_SEED });
    settleSpawn(engine);

    const startTime = engine.battleTime;
    const slot = SLOT_BY_TAG[skill.tag];
    const mode = targetModeOf(skill);
    const targetIds = formation.targetAlly ? allyIds : enemyIds;
    const primaryTargetId = targetIds[0] ?? null;

    if (mode === 'SELF' || primaryTargetId === null) {
        send(engine, { type: 'ORDER_CAST', agentId: heroId, slot });
    } else {
        send(engine, { type: 'ORDER_CAST', agentId: heroId, slot, targetId: primaryTargetId });
    }
    // 先推進 1 tick 讓指令落地起手，鏡頭與畫布第一幀就看得到詠唱動作與法陣
    engine.tick(SIM_DT);

    const windupS = Math.max(skill.cast, CAST_RULES.MIN_CAST_DURATION);
    const fallDelayS = ultImpactDelay(skill.id);
    const projDelayS = (skill.projectileSpeed ?? 0) > 0 ? REHEARSAL_CONFIG.PROJECTILE_FALLBACK_S : 0;
    const multiHitS = skill.hits ? hitOffset(skill.hits, skill.hits.count - 1) : 0;
    const hasHazard = skill.onImpact?.some((a) => a.action === 'HAZARD') === true;
    const impactTime = startTime + windupS + fallDelayS + projDelayS;
    const impactEndTime = impactTime + multiHitS;
    const minHold = hasHazard
        ? REHEARSAL_CONFIG.HOLD_HAZARD_S
        : skill.tag === 'ULT'
            ? REHEARSAL_CONFIG.HOLD_ULT_S
            : skill.tag === 'BASIC'
                ? REHEARSAL_CONFIG.HOLD_BASIC_S
                : REHEARSAL_CONFIG.HOLD_SKILL_S;
    const maxHold = hasHazard
        ? REHEARSAL_CONFIG.MAX_WAIT_HAZARD_S
        : skill.tag === 'ULT'
            ? REHEARSAL_CONFIG.MAX_WAIT_ULT_S
            : skill.tag === 'BASIC'
                ? REHEARSAL_CONFIG.MAX_WAIT_BASIC_S
                : REHEARSAL_CONFIG.MAX_WAIT_SKILL_S;

    const focusHex = (formation.targetAlly ? formation.allies[0] : formation.enemies[0]) ?? formation.hero;
    return {
        heroId,
        primaryTargetId,
        targetIds,
        skill,
        slot,
        supportive: formation.supportive,
        startTime,
        impactTime,
        impactEndTime,
        minDoneTime: impactEndTime + minHold,
        maxDoneTime: impactEndTime + maxHold,
        focusHex,
    };
}

/** 離開選主角畫面：清乾淨木樁、殘留、鏡頭與試演旗標。 */
export function exitRehearsalArena(engine: GameEngine): void {
    stopHeroCast(engine);
    send(engine, { type: 'STOP_GAME' });
    send(engine, { type: 'CLEAR_BOARD', keepScene: true, skipRebuild: true });
    send(engine, { type: 'SET_REHEARSAL_MODE', enabled: false });
    send(engine, { type: 'SET_VIEW_INSETS', top: 0, right: 0, bottom: 0, left: 0 });
    send(engine, { type: 'CAMERA_RESET_ZOOM' });
}
