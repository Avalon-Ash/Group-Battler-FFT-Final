import { describe, it, expect } from 'vitest';
import { UNIT_DB } from '../data/units';
import { PLAY_PARAM } from '../constants';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { skillTip } from '../data/ui/labels/skillTip';
import { captureMatch, restoreMatch } from '../engine/core/MatchSnapshot';
import { buildBattle, emit } from './contracts/simState';
import { GameEngine } from '../engine/game';
import { Role } from '../types';
import { MatchFlowSystem } from '../engine/systems/match/MatchFlowSystem';

describe('PLAY 走路速度倍率', () => {
    it('進開戰快照，還原後一樣；沒帶就回到原速', () => {
        const e = buildBattle('TEAMS', 7);
        const { factions, unitsPerFaction } = e.battleSetup;
        const base = (k: number) => e.agents.every((a) => a.moveSpeed === UNIT_DB[a.role].moveSpeed * k);
        expect(base(1)).toBe(true);
        const plain = captureMatch(e);

        emit(e, { type: 'SET_BATTLE_SETUP', setup: { factions, unitsPerFaction, pace: 1.3 } });
        const fast = captureMatch(e);
        restoreMatch(e, structuredClone(fast));
        expect(base(1.3)).toBe(true);
        restoreMatch(e, structuredClone(plain));
        expect(base(1)).toBe(true);

        emit(e, { type: 'SET_BATTLE_SETUP', setup: { factions, unitsPerFaction, pace: 1.3 } });
        emit(e, { type: 'SET_BATTLE_SETUP', setup: { factions, unitsPerFaction } });
        expect(e.battleSetup.pace).toBeUndefined();
    });

    it('只在 PLAY 有效：回到展示、再切手動，單位都是原速', () => {
        const e = new GameEngine({ audio: false });
        let seed = 700;
        const flow = new MatchFlowSystem(e, { nextSeed: () => seed++ });
        const paces = () => new Set(e.agents.map((a) => +(a.moveSpeed / UNIT_DB[a.role].moveSpeed).toFixed(3)));
        flow.startPlay({ role: Role.WARRIOR });
        expect(paces()).toEqual(new Set([PLAY_PARAM.PACE]));
        flow.nextPlayMatch();
        expect(paces()).toEqual(new Set([PLAY_PARAM.PACE]));
        flow.exitPlay();
        expect(paces()).toEqual(new Set([1]));

        flow.startPlay({ role: Role.WARRIOR });
        flow.setShowcase(false);
        flow.newBattlefield(true);
        expect(paces()).toEqual(new Set([1]));
    });
});

describe('技能說明', () => {
    it('每一招都有敘述，附帶狀態都有中文名', () => {
        for (const s of DEFAULT_SKILL_DB) {
            const tip = skillTip(s);
            expect(tip.desc, s.id).not.toBe('');
            expect(tip.effects.join(''), s.id).not.toMatch(/[A-Z]/);
        }
    });

    it('敘述是給玩家看的：不寫開發用語', () => {
        for (const s of DEFAULT_SKILL_DB) expect(s.desc, s.id).not.toMatch(/[A-Za-z]|單體|群體|高傷|微暈|才放/);
    });

    it('陷阱踩到才觸發的狀態也列出來', () => {
        const trap = DEFAULT_SKILL_DB.find((s) => s.id === 'rb_a4')!;
        expect(skillTip(trap).effects).toContain('踩到：禁錮定身 2.5 秒');
    });

    it('補血的招寫出治療量，不寫成威力', () => {
        const heals = DEFAULT_SKILL_DB.filter((s) => s.power < 0);
        expect(heals.length).toBeGreaterThan(0);
        for (const s of heals) {
            const { stats } = skillTip(s);
            expect(stats, s.id).toContain(`治療 ${-s.power}`);
            expect(stats.join(' '), s.id).not.toContain('威力');
        }
    });
});
