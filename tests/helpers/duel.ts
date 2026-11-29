// 控制類回歸測試的共用場景：開一場、AI 全部靜默，需要的單位由測試自己挑與擺。
import { buildBattle } from '../../tools/balance/simFingerprint';
import type { GameEngine } from '../../engine/game';
import type { Agent } from '../../engine/core/Agent';
import type { Skill } from '../../types';
import { HexUtils } from '../../engine/utils';
import { DEFAULT_SKILL_DB } from '../../skillDatabase';

export interface Duel {
    engine: GameEngine;
    /** 兩邊的單位（陣營不同） */
    allies: Agent[];
    enemies: Agent[];
}

export function startDuel(seed = 3): Duel {
    const engine = buildBattle('TEAMS', seed);
    engine.play();
    for (const a of engine.agents) a.bt = null;
    const side = engine.agents[0].side;
    return { engine, allies: engine.agents.filter((a) => a.side === side), enemies: engine.agents.filter((a) => a.side !== side) };
}

/** 任一招出廠技能的副本（只當 CC 的來源資料用）。 */
export const anySkill = (): Skill => ({ ...DEFAULT_SKILL_DB[0] });

/** 瞬間把單位放到最接近 (q, r) 的可站空格。 */
export function placeNear(engine: GameEngine, agent: Agent, q: number, r: number): void {
    const spot = HexUtils.range({ q, r }, 3)
        .filter((h) => engine.isValid(h.q, h.r) && !engine.map.isBlocked(h.q, h.r, engine, agent.id))
        .sort((a, b) => HexUtils.dist(a, { q, r }) - HexUtils.dist(b, { q, r }))[0];
    engine.updateAgentPosition(agent, spot.q, spot.r);
    const px = HexUtils.toPx(spot.q, spot.r, engine.mapConfig);
    agent.px = px.x;
    agent.py = px.y;
    agent.physics.x = 0;
    agent.physics.y = 0;
}
