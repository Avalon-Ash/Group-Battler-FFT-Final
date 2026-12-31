import { describe, it, expect } from 'vitest';
import { resolveHeldMove } from '../engine/systems/ui/tapIntent';
import { querySpawnableHexes } from '../engine/systems/ui/editorQueries';
import { buildBattle, runTicks, emit } from './contracts/simState';

/** 按住右鍵時的規則：只在目的地真的變了、而且不會打斷技能時才送移動。 */
describe('resolveHeldMove', () => {
    const setup = () => {
        const e = buildBattle('TEAMS', 41);
        const hero = e.agents[0];
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        emit(e, { type: 'START_GAME', seed: 41 });
        runTicks(e, 1);
        const free = querySpawnableHexes(e).filter((c) => !e.agents.some((a) => a.q === c.q && a.r === c.r));
        return { e, hero, a: free[0], b: free[free.length - 1] };
    };

    it('換了格子就送移動；同一格不重送、站著的那一格不送', () => {
        const { e, hero, a, b } = setup();
        const go = resolveHeldMove(e, hero, a);
        expect(go).toMatchObject({ kind: 'ORDER', command: { type: 'ORDER_MOVE', q: a.q, r: a.r } });
        if (go.kind === 'ORDER') emit(e, go.command);
        runTicks(e, 1);
        expect(resolveHeldMove(e, hero, a).kind).toBe('NONE');
        expect(resolveHeldMove(e, hero, b).kind).toBe('ORDER');
        hero.order = null;
        expect(resolveHeldMove(e, hero, { q: hero.q, r: hero.r }).kind).toBe('NONE');
    });

    it('游標在敵人那一格仍是移動，不改成攻擊', () => {
        const { e, hero } = setup();
        const foe = e.agents.find((x) => x.team !== hero.team)!;
        expect(resolveHeldMove(e, hero, foe)).toMatchObject({ kind: 'ORDER', command: { type: 'ORDER_MOVE' } });
    });

    it('技能指令還沒放出去、瞄準中、暫停時不送', () => {
        const { e, hero, a } = setup();
        hero.order = { type: 'CAST', slot: 1 };
        expect(resolveHeldMove(e, hero, a).kind).toBe('NONE');
        hero.order = null;
        e.state.aim = { agentId: hero.id, slot: 1 };
        expect(resolveHeldMove(e, hero, a).kind).toBe('NONE');
        e.state.aim = null;
        e.stop();
        expect(resolveHeldMove(e, hero, a).kind).toBe('NONE');
    });
});
