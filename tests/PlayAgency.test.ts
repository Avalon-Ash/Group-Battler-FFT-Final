import { describe, it, expect } from 'vitest';
import { GameEngine } from '../engine/game';
import { PLAY_PARAM } from '../constants';
import { UNIT_DB } from '../data/units';
import { effectiveTimeScale } from '../engine/core/FixedStep';
import { MatchFlowSystem } from '../engine/systems/match/MatchFlowSystem';
import { Role } from '../types';
import { DT, emit } from './contracts/simState';

/** PLAY 體檢（docs/plans/playtest-audit-2026-12-18.md）修的兩件事：瞄準不留到主角倒下之後、PLAY 的血量倍率。 */
const startPlay = () => {
    const e = new GameEngine({ audio: false });
    let seed = 900;
    const flow = new MatchFlowSystem(e, { isRosterReady: () => true, nextSeed: () => seed++ });
    flow.startPlay({ role: Role.WARRIOR });
    const hero = e.agents.find((a) => a.id === flow.playHeroId);
    if (!hero) throw new Error('沒有主角');
    return { e, flow, hero };
};

describe('PLAY：瞄準與血量', () => {
    it('瞄準中主角倒下：瞄準結束、觸控的慢動作解除', () => {
        const { e, hero } = startPlay();
        emit(e, { type: 'SET_AIM', aim: { agentId: hero.id, slot: hero.skillIds.findIndex((id) => id !== null), slowmo: true } });
        e.tick(DT);
        expect(effectiveTimeScale(e.state)).toBeCloseTo(e.state.time.timeScale * PLAY_PARAM.AIM_SLOWMO_FACTOR, 9);

        hero.hp = 0;
        e.tick(DT);
        expect(e.state.aim).toBeNull();
        expect(effectiveTimeScale(e.state)).toBe(e.state.time.timeScale);
    });

    it('PLAY 兩邊的血量乘 HP_SCALE；再來一場不會疊乘；回展示模式恢復原值', () => {
        const { e, flow } = startPlay();
        const scaled = () => e.agents.every((a) => a.maxHp === UNIT_DB[a.role].maxHp * PLAY_PARAM.HP_SCALE && a.hp === a.maxHp);
        expect(scaled()).toBe(true);
        flow.nextPlayMatch();
        expect(scaled()).toBe(true);
        flow.exitPlay();
        for (let i = 0; i < 60 * 30 && !e.battleStarted; i++) flow.update(DT);
        expect(e.agents.length).toBeGreaterThan(0);
        expect(e.agents.some((a) => a.maxHp === UNIT_DB[a.role].maxHp * PLAY_PARAM.HP_SCALE)).toBe(false);
    });
});
