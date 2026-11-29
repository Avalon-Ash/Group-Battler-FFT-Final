import { GameEngine } from '../../game';
import {
    AgentView,
    DirectorView,
    ZoneView,
    CameraTuningView,
    LogView,
    GamePlaybackView,
} from '../../../types/UIViewModel';
import { Skill, Team, AIState, ActionState, BattleSetup } from '../../../types';
import { UI_SETTINGS } from '../../../constants';
import { displayAiState } from '../../core/AgentDerived';
import { querySpawnableHexes } from './editorQueries';
import { stableView } from './stableView';

export interface BattleSetupView {
    readonly factions: number;
    readonly unitsPerFaction: number;
    readonly pool: number;
    readonly maxFactions: number;
    readonly maxUnitsPerFaction: number;
}

export interface DirectorTargetView {
    readonly id: string;
    readonly team: Team;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly targetId: string | null;
    readonly aiState: AIState;
    readonly actionState: ActionState;
}

let agentViewCaches = new WeakMap<GameEngine, Map<string, AgentView>>();
let directorTargetViewCaches = new WeakMap<GameEngine, DirectorTargetView | null>();
let directorViewCaches = new WeakMap<GameEngine, DirectorView>();
let zoneViewCaches = new WeakMap<GameEngine, ZoneView>();
let cameraTuningViewCaches = new WeakMap<GameEngine, CameraTuningView>();
let logViewCaches = new WeakMap<GameEngine, LogView>();
let playbackViewCaches = new WeakMap<GameEngine, GamePlaybackView>();
let battleSetupViewCaches = new WeakMap<GameEngine, BattleSetupView>();

/**
 * Resets selector memoization caches. Primarily used in unit tests.
 */
export function clearSelectorCache(): void {
    agentViewCaches = new WeakMap();
    directorTargetViewCaches = new WeakMap();
    directorViewCaches = new WeakMap();
    zoneViewCaches = new WeakMap();
    cameraTuningViewCaches = new WeakMap();
    logViewCaches = new WeakMap();
    playbackViewCaches = new WeakMap();
    battleSetupViewCaches = new WeakMap();
}

/**
 * Returns a stable read-only AgentView for the given agentId.
 * If properties have not changed since last query, returns the identical object reference.
 */
export function selectAgentView(
    engine: GameEngine,
    agentId: string | null | undefined
): AgentView | null {
    if (!agentId) return null;
    const agent = engine.agents.find((a) => a.id === agentId);
    if (!agent) return null;

    let cache = agentViewCaches.get(engine);
    if (!cache) {
        cache = new Map<string, AgentView>();
        agentViewCaches.set(engine, cache);
    }

    const prev = cache.get(agentId);

    const isDead = agent.hp <= 0 || agent.banished || agent.fullyDead;
    const targetId = agent.target ? agent.target.id : (agent.effects.TAUNT.sourceId ?? undefined);
    const targetHex = agent.targetHex ? { q: agent.targetHex.q, r: agent.targetHex.r } : undefined;

    const currentCastSkill =
        agent.castingSkillIdx >= 0 ? (agent.skills[agent.castingSkillIdx] ?? null) : null;
    const castProgress =
        currentCastSkill && currentCastSkill.cast > 0
            ? Math.min(1, agent.castTimer / currentCastSkill.cast)
            : 0;

    const skills = agent.skills.filter((s): s is Skill => s !== null);

    if (
        prev &&
        prev.hp === agent.hp &&
        prev.maxHp === agent.maxHp &&
        prev.mp === agent.mp &&
        prev.maxMp === agent.maxMp &&
        prev.shield === agent.shield &&
        prev.q === agent.q &&
        prev.r === agent.r &&
        prev.role === agent.role &&
        prev.animState === agent.animState &&
        prev.isDead === isDead &&
        prev.targetId === targetId &&
        prev.currentCastSkill === currentCastSkill &&
        prev.castProgress === castProgress &&
        prev.skills.length === skills.length
    ) {
        return prev;
    }

    const next: AgentView = {
        id: agent.id,
        team: agent.team,
        role: agent.role,
        hp: agent.hp,
        maxHp: agent.maxHp,
        mp: agent.mp,
        maxMp: agent.maxMp,
        shield: agent.shield,
        q: agent.q,
        r: agent.r,
        animState: agent.animState,
        isDead,
        targetId,
        targetHex,
        currentCastSkill,
        castProgress,
        skills,
    };

    cache.set(agentId, next);
    return next;
}

/**
 * Returns a stable read-only DirectorView snapshot.
 */
export function selectDirectorView(engine: GameEngine): DirectorView {
    const enabled = Boolean(engine.director.enabled);
    const targetAgentId = engine.state.director.targetId;
    const targetAgent = targetAgentId ? selectAgentView(engine, targetAgentId) : null;

    return stableView(directorViewCaches, engine, {
        enabled,
        targetAgentId,
        targetAgent,
    });
}

/**
 * Returns a stable read-only ZoneView snapshot.
 */
export function selectZoneView(engine: GameEngine): ZoneView {
    const enabled = Boolean(engine.zoneConfig.enabled);
    const currentRadius = engine.zones.safeRadius ?? engine.zoneConfig.initialRadius;
    const initialRadius = engine.zoneConfig.initialRadius;
    const shrinkInterval = engine.zoneConfig.shrinkInterval;
    const minRadius = engine.zoneConfig.minRadius;
    const nextShrinkCountdown = Math.max(0, Math.round(engine.zones.shrinkTimer ?? 0));
    const isLastStand = Boolean(engine.state.isLastStand);

    return stableView(zoneViewCaches, engine, {
        enabled,
        currentRadius,
        initialRadius,
        shrinkInterval,
        minRadius,
        nextShrinkCountdown,
        isLastStand,
    });
}

/**
 * Returns a stable read-only CameraTuningView snapshot.
 */
export function selectCameraTuningView(engine: GameEngine): CameraTuningView {
    const followStiffness = engine.renderer?.camera.followStiffness ?? UI_SETTINGS.CAMERA_STIFFNESS.followDefault;
    const zoomStiffness = engine.renderer?.camera.zoomStiffness ?? UI_SETTINGS.CAMERA_STIFFNESS.zoomDefault;


    return stableView(cameraTuningViewCaches, engine, {
        followStiffness,
        zoomStiffness,
    });
}

/**
 * Returns a stable read-only snapshot of the battle setup (factions × units per faction).
 */
export function selectBattleSetupView(engine: GameEngine): BattleSetupView {
    const { factions, unitsPerFaction } = engine.battleSetup;
    const pool = Math.min(querySpawnableHexes(engine).length - 1, UI_SETTINGS.BATTLE_MAX_UNITS);
    const maxFactions = Math.max(UI_SETTINGS.BATTLE_FACTIONS.min, pool);
    const maxUnitsPerFaction = Math.max(
        UI_SETTINGS.BATTLE_UNITS_PER_FACTION.min,
        Math.floor(pool / factions)
    );
    return stableView(battleSetupViewCaches, engine, {
        factions,
        unitsPerFaction,
        pool,
        maxFactions,
        maxUnitsPerFaction,
    });
}

/**
 * Returns a stable read-only LogView snapshot.
 */
export function selectLogView(engine: GameEngine): LogView {
    const logs = engine.logs;
    const totalCount = logs.length;

    return stableView(logViewCaches, engine, {
        logs,
        totalCount,
    });
}


/**
 * Returns a stable read-only GamePlaybackView snapshot.
 */
export function selectGamePlaybackView(engine: GameEngine): GamePlaybackView {
    const isRunning = engine.isRunning;
    const timeScale = engine.state.time.timeScale;
    const targetTimeScale = engine.state.time.targetTimeScale;
    const turn = Math.floor(engine.state.time.battleTime);
    const winner = engine.state.victory.winningTeam;

    return stableView(playbackViewCaches, engine, {
        isRunning,
        timeScale,
        targetTimeScale,
        turn,
        winner,
    });
}

/**
 * Returns a stable read-only DirectorTargetView snapshot for the current director target.
 * Returns null if no target is locked or the agent is not found.
 */
export function selectDirectorTargetView(engine: GameEngine): DirectorTargetView | null {
    const ds = engine.state?.director;
    if (!ds?.targetId) {
        directorTargetViewCaches.set(engine, null);
        return null;
    }
    const agent = engine.agents.find((a) => a.id === ds.targetId);
    if (!agent) {
        directorTargetViewCaches.set(engine, null);
        return null;
    }

    const prev = directorTargetViewCaches.get(engine);

    const id = agent.id;
    const team = agent.team;
    const hp = agent.hp;
    const maxHp = agent.maxHp;
    const mp = agent.mp;
    const maxMp = agent.maxMp;
    const targetId = agent.target?.id ?? null;
    const aiState = displayAiState(agent);
    const actionState = agent.actionState;

    if (
        prev &&
        prev.id === id &&
        prev.team === team &&
        prev.hp === hp &&
        prev.maxHp === maxHp &&
        prev.mp === mp &&
        prev.maxMp === maxMp &&
        prev.targetId === targetId &&
        prev.aiState === aiState &&
        prev.actionState === actionState
    ) {
        return prev;
    }

    const next: DirectorTargetView = {
        id,
        team,
        hp,
        maxHp,
        mp,
        maxMp,
        targetId,
        aiState,
        actionState,
    };

    directorTargetViewCaches.set(engine, next);
    return next;
}

