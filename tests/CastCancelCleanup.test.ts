import { describe, it, expect } from 'vitest';
import type { GameEngine } from '../engine/game';
import type { Agent } from '../engine/core/Agent';
import type { GameEvent } from '../types';
import { HexUtils } from '../engine/utils';
import { SKILL_SLOTS } from '../constants';
import { announcesCast } from '../engine/core/SkillQueries';
import { buildBattle, runTicks, emit } from './contracts/simState';

/**
 * 玩家取消前搖（ADR 0026）的事件契約：announcesCast 的招取消時發 CAST_CANCEL（詠唱字、詠唱序列靠它收尾），
 * 而且不發 CAST_BREAK（那是「被打斷」的演出：崩解、暈字、鏡頭震動）；不發 CAST_START 的招（普攻）取消時什麼事件都不發。
 * 呈現端怎麼收尾見 SequenceTargetBinding.test.ts 的 CAST_CANCEL 一則。
 */
const MAX_WAIT_TICKS = 180;
/** 取消的指令在下一個 tick 開頭套用（ADR 0015） */
const APPLY_TICKS = 2;

const setup = () => {
    const e = buildBattle('TEAMS', 41);
    emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
    const hero = e.agents[0];
    emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
    emit(e, { type: 'START_GAME', seed: 1 });
    runTicks(e, 1);
    const foe = e.agents.filter((a) => a.side !== hero.side).sort((a, b) => HexUtils.dist(a, hero) - HexUtils.dist(b, hero))[0];
    const adj = HexUtils.neighbors(hero).find((h) => e.isValid(h.q, h.r) && !e.isBlocked(h.q, h.r, foe.id));
    if (!adj) throw new Error('主角旁邊沒有空格');
    emit(e, { type: 'MOVE_AGENT', agentId: foe.id, q: adj.q, r: adj.r });
    runTicks(e, 1);
    const events: GameEvent[] = [];
    e.bus.on('GAME_EVENT', (ev: GameEvent) => { if (ev.sourceId === hero.id) events.push(ev); });
    return { e, hero, foe, events };
};
const untilWindup = (e: GameEngine, hero: Agent, slot: number) => {
    for (let i = 0; i < MAX_WAIT_TICKS && hero.castingSkillIdx !== slot; i++) runTicks(e, 1);
    expect(hero.castingSkillIdx).toBe(slot);
};

describe('玩家取消前搖：CAST_CANCEL 事件', () => {
    it('主動技前搖中下停止：發 CAST_CANCEL（帶技能與施法者），不發 CAST_BREAK', () => {
        const { e, hero, foe, events } = setup();
        const slot = SKILL_SLOTS.ACTIVE;
        const skill = hero.skills[slot];
        if (!skill) throw new Error('主角沒有主動技');
        expect(announcesCast(skill), '探針前提：這招會發 CAST_START').toBe(true);
        hero.mp = hero.maxMp;
        hero.curCDs[slot] = 0;
        emit(e, skill.range === 0
            ? { type: 'ORDER_CAST', agentId: hero.id, slot }
            : { type: 'ORDER_CAST', agentId: hero.id, slot, targetId: foe.id });
        untilWindup(e, hero, slot);
        expect(events.map((ev) => ev.type), '探針前提：詠唱開始時發過 CAST_START').toContain('CAST_START');
        emit(e, { type: 'ORDER_STOP', agentId: hero.id });
        runTicks(e, APPLY_TICKS);
        expect(hero.castingSkillIdx).toBe(-1);
        const cancels = events.filter((ev) => ev.type === 'CAST_CANCEL');
        expect(cancels).toHaveLength(1);
        expect(cancels[0].skill?.id).toBe(skill.id);
        expect(cancels[0].sourceId).toBe(hero.id);
        expect(events.map((ev) => ev.type)).not.toContain('CAST_BREAK');
    });

    it('普攻前搖中下停止：普攻不發 CAST_START，取消時也不發 CAST_CANCEL', () => {
        const { e, hero, foe, events } = setup();
        emit(e, { type: 'ORDER_ATTACK', agentId: hero.id, targetId: foe.id });
        untilWindup(e, hero, SKILL_SLOTS.BASIC);
        expect(announcesCast(hero.skills[SKILL_SLOTS.BASIC]!)).toBe(false);
        emit(e, { type: 'ORDER_STOP', agentId: hero.id });
        runTicks(e, APPLY_TICKS);
        expect(hero.castingSkillIdx).toBe(-1);
        expect(events.filter((ev) => ev.type === 'CAST_CANCEL' || ev.type === 'CAST_BREAK' || ev.type === 'CAST_START')).toHaveLength(0);
    });
});
