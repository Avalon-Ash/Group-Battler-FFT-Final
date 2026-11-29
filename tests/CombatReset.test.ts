// C2.1：重開／清盤要清掉戰鬥系統的跨局狀態（落下中的天降奧義、飛行中的投射物）。
import { describe, it, expect } from 'vitest';
import { buildBattle } from '../tools/balance/simFingerprint';
import { stepSimulation, SIM_STEP_S } from '../engine/core/Replay';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { ultImpactDelay } from '../engine/math/UltFall';
import type { GameEngine } from '../engine/game';
import type { GameEvent } from '../types';

const FALL = DEFAULT_SKILL_DB.find((s) => s.id === 'mr_u1')!;

const silenceAi = (engine: GameEngine): void => { for (const a of engine.agents) a.bt = null; };

const runFor = (engine: GameEngine, seconds: number): void => {
    for (let t = 0; t < seconds; t += SIM_STEP_S) stepSimulation(engine);
};

/** 開一場，讓紅方一人把天降奧義詠唱完，停在「已出手、還沒落地」。 */
function battleWithPendingFall(): GameEngine {
    const engine = buildBattle('TEAMS', 5);
    engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
    silenceAi(engine);
    runFor(engine, 1);
    const caster = engine.agents.find((a) => a.team === FALL.team)!;
    const enemy = engine.agents.find((a) => a.side !== caster.side)!;
    caster.skills[0] = FALL;
    caster.skillIds[0] = FALL.id;
    caster.target = enemy;
    caster.targetHex = { q: enemy.q, r: enemy.r };
    caster.mp = caster.maxMp;
    caster.curCDs[0] = 0;
    engine.combat.initiateCast(caster, 0, engine);
    let finished = false;
    const onEvent = (e: GameEvent): void => { if (e.type === 'CAST_FINISH' && e.skill?.id === FALL.id) finished = true; };
    engine.bus.on('GAME_EVENT', onEvent);
    for (let t = 0; t < FALL.cast + 0.5 && !finished; t += SIM_STEP_S) stepSimulation(engine);
    engine.bus.off('GAME_EVENT', onEvent);
    expect(finished, '奧義要先詠唱完').toBe(true);
    return engine;
}

/** 下一局跑過舊結算時刻，回傳這段期間落地的舊奧義次數。 */
function staleImpactsInNextBattle(engine: GameEngine, oldTime: number): number {
    let impacts = 0;
    engine.bus.on('GAME_EVENT', (e: GameEvent) => { if (e.type === 'IMPACT_AOE' && e.skill?.id === FALL.id) impacts++; });
    silenceAi(engine);
    runFor(engine, oldTime + ultImpactDelay(FALL.id) + 0.5);
    return impacts;
}

describe('C2.1 戰鬥系統跨局重置', () => {
    it('restart() 之後上一局落下中的奧義不會在下一局結算', () => {
        const engine = battleWithPendingFall();
        const oldTime = engine.battleTime;
        engine.restart();
        engine.play();
        expect(staleImpactsInNextBattle(engine, oldTime)).toBe(0);
    });

    it('RESET_GAME（清盤後還原開戰快照）同樣不留落下中的奧義', () => {
        const engine = battleWithPendingFall();
        const oldTime = engine.battleTime;
        engine.bus.emit('UI_COMMAND', { type: 'RESET_GAME' });
        engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
        expect(staleImpactsInNextBattle(engine, oldTime)).toBe(0);
    });

    it.each(['restart', 'clear'] as const)('%s() 把飛行中的投射物還給投射物池', (path) => {
        const engine = buildBattle('TEAMS', 5);
        engine.play();
        for (let i = 0; i < 1800 && engine.projectiles.length === 0; i++) stepSimulation(engine);
        const flying = [...engine.projectiles];
        expect(flying.length).toBeGreaterThan(0);
        engine[path]();
        expect(engine.projectiles).toHaveLength(0);
        expect(flying.filter((p) => p.active)).toEqual([]);
    });
});
