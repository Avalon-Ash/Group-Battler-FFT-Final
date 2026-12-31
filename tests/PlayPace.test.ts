import { describe, it, expect } from 'vitest';
import { UNIT_DB } from '../data/units';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { skillTip } from '../data/ui/labels/skillTip';
import { captureMatch, restoreMatch } from '../engine/core/MatchSnapshot';
import { buildBattle, emit } from './contracts/simState';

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
});

describe('技能說明', () => {
    it('每一招都有敘述，附帶狀態都有中文名', () => {
        for (const s of DEFAULT_SKILL_DB) {
            const tip = skillTip(s);
            expect(tip.desc, s.id).not.toBe('');
            expect(tip.effects.join(''), s.id).not.toMatch(/[A-Z]/);
        }
    });
});
