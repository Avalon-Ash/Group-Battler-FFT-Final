// 一招配哪個聲音（engine/systems/audio/skillCues.ts）：50 招奧義都有落地與蓄力聲，小招與狀態照元素走
import { describe, it, expect } from 'vitest';
import { CUE_TABLE } from '../data/audio/cues';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import type { GameEvent } from '../types';
import { areaCue, castCue, hazardCue, projectileCue, statusCue, ultCue, ultVariant } from '../engine/systems/audio/skillCues';

const skill = (id: string) => DEFAULT_SKILL_DB.find(s => s.id === id)!;
const status = (patch: Partial<GameEvent>) => statusCue({ type: 'CC_APPLIED', pos: { x: 0, y: 0 }, ...patch });

describe('skillCues', () => {
    it('every ultimate lands on a lead sound and charges on its own, and all thirteen landings are used', () => {
        const ults = DEFAULT_SKILL_DB.filter(s => s.tag === 'ULT');
        const landings = new Set(ults.map(s => ultCue(s.id)));
        for (const id of landings) expect(CUE_TABLE[id].tier).toBe('LEAD');
        expect([...landings].sort()).toEqual(Object.keys(CUE_TABLE).filter(id => id.startsWith('ULT_')).sort());
        for (const s of ults) {
            expect(castCue(s), s.id).toMatch(/^CHARGE_/);
            expect(areaCue(s), s.id).toBeUndefined();
        }
    });

    it.each([
        ['mr_u1', 'ULT_METEOR'], ['rr_u3', 'ULT_FIRE'], ['wb_u4', 'ULT_BLADE'], ['tb_u4', 'ULT_QUAKE'],
        ['sb_u1', 'ULT_BLESS'], ['tb_u5', 'ULT_BLESS'], ['sr_u2', 'ULT_PACT'], ['tr_u3', 'ULT_PACT'],
        // 威力 0 但衝著敵人來的不是祝福
        ['mb_u3', 'ULT_ARCANE'], ['tr_u4', 'ULT_VOID'], ['sr_u3', 'ULT_VOID'],
    ])('%s lands as %s', (id, cue) => expect(ultCue(id)).toBe(cue));

    it('the meteor falls with its own sound, and the sword storm and the arrow volley keep their own take', () => {
        expect(castCue(skill('mr_u1'))).toBe('CHARGE_METEOR');
        expect(castCue(skill('rr_u3'))).toBe('CHARGE_FIRE');
        const takes = ['wb_u4', 'rb_u5'].map(id => CUE_TABLE[ultCue(id)].files[ultVariant(id)!]);
        expect(takes).toEqual(['assets/audio/sfx/ult_blade_1.ogg', 'assets/audio/sfx/ult_blade_2.ogg']);
        expect(ultVariant('mr_u1')).toBeUndefined();
    });

    it('small skills sound like their element, and blue-team tech lightning on support skills sounds holy', () => {
        expect(projectileCue(skill('mb_b2'))).toBe('MAGIC_LIGHTNING');
        expect(projectileCue(skill('sb_b3'))).toBe('MAGIC_HOLY');
        expect(projectileCue(skill('mr_b1'))).toBe('MAGIC_POISON');
        expect(projectileCue(skill('rr_b3'))).toBe('BOW');
        expect(projectileCue(skill('wr_b2'))).toBe('SLASH');
        expect(areaCue(skill('mr_a2'))).toBe('MAGIC_DARK');
        expect(areaCue(skill('tb_a3'))).toBe('IMPACT_GROUND');
        expect(castCue(skill('mr_a2'))).toBe('CAST_DARK');
        expect(castCue(skill('wb_a4'))).toBeUndefined();        // 刀的破風在揮下去那一刻，不在起手
        expect(hazardCue('POISON')).toBe('MAGIC_POISON');
        expect(hazardCue('FIRE')).toBe('MAGIC_FIRE');
    });

    it('statuses: stuns stun, shields shield, pushes whoosh, and nothing new stays silent', () => {
        expect(status({ effectKind: 'STUN', statusNew: true })).toBe('CC_STUN');
        expect(status({ effectKind: 'STUN', statusNew: true, statusResult: 'IMMUNE' })).toBeUndefined();
        expect(status({ effectKind: 'STUN', statusNew: false })).toBeUndefined();
        expect(status({ grantedAmount: 50 })).toBe('SHIELD');
        expect(status({ effectKind: 'INVINCIBLE', statusNew: true })).toBe('SHIELD');
        expect(status({ effectKind: 'HOT', statusNew: true })).toBe('MAGIC_HEAL');
        expect(status({ effectKind: 'SLOW', statusNew: true, skillId: 'rb_a1' })).toBe('MAGIC_ICE');
        expect(status({})).toBe('WIND');
    });
});
