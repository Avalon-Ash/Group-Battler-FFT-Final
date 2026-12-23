import { GameEngine } from '../../game';
import {
    AgentView,
    LogView,
} from '../../../types/UIViewModel';
import { Skill } from '../../../types';
import { UI_SETTINGS } from '../../../constants';
import { querySpawnableHexes } from './editorQueries';
import { stableView } from './stableView';

export interface BattleSetupView {
    readonly factions: number;
    readonly unitsPerFaction: number;
    readonly pool: number;
    readonly maxFactions: number;
    readonly maxUnitsPerFaction: number;
}

let agentViewCaches = new WeakMap<GameEngine, Map<string, AgentView>>();
let logViewCaches = new WeakMap<GameEngine, LogView>();
let battleSetupViewCaches = new WeakMap<GameEngine, BattleSetupView>();

/**
 * Resets selector memoization caches. Primarily used in unit tests.
 */
export function clearSelectorCache(): void {
    agentViewCaches = new WeakMap();
    logViewCaches = new WeakMap();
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
        lastId: logs[totalCount - 1]?.id ?? null,
    });
}
