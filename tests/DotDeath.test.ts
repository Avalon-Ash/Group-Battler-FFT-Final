// C2.4：持續傷害打死人要算施放者的擊殺，死掉的那一個 tick 不再回血、不再行動。
import { describe, it, expect, vi } from 'vitest';
import { CCManager } from '../engine/systems/combat/CCManager';
import { SIM_STEP_S } from '../engine/core/Replay';
import { startDuel, anySkill } from './helpers/duel';
import type { GameEvent } from '../types';

/** 受害者只剩一滴血、身上有來自 killer 的持續傷害。 */
function dying() {
    const { engine, allies, enemies } = startDuel();
    const [killer, other] = allies;
    const [victim] = enemies;
    engine.tick(SIM_STEP_S);
    CCManager.applyCC(killer, victim, anySkill(), 'DOT', 3, 100, undefined, engine);
    victim.hp = 0.5;
    victim.shield = 0;
    victim.lastHitSourceId = other.id;
    const events: GameEvent[] = [];
    engine.bus.on('GAME_EVENT', (e: GameEvent) => events.push({ ...e }));
    return { engine, killer, victim, events };
}

describe('C2.4 持續傷害致死', () => {
    it('擊殺算在持續傷害的施放者身上，死亡在同一個 tick 處理', () => {
        const { engine, killer, victim, events } = dying();
        engine.tick(SIM_STEP_S);
        expect(victim.hp).toBe(0);
        const kill = events.find((e) => e.type === 'KILL' && e.targetId === victim.id);
        expect(kill?.sourceId).toBe(killer.id);
        expect(victim.deadLogged).toBe(true);
    });

    it('同一個 tick 的持續治療不會把他救活', () => {
        const { engine, victim } = dying();
        victim.effects.HOT.remaining = 3;
        victim.effects.HOT.value = 600;
        engine.tick(SIM_STEP_S);
        expect(victim.hp).toBe(0);
    });

    it('死掉的那一個 tick 不再跑控制與移動（恐懼不會讓屍體起步）', () => {
        const { engine, victim } = dying();
        victim.effects.FEAR.remaining = 2;
        victim.fearMoveTimer = 0;
        victim.isMoving = false;
        victim.path = [];
        const move = vi.spyOn(engine, 'moveAgentToHex');
        engine.tick(SIM_STEP_S);
        expect(move.mock.calls.filter((c) => c[0] === victim)).toEqual([]);
        expect(victim.isMoving).toBe(false);
        expect(victim.path).toEqual([]);
    });
});
