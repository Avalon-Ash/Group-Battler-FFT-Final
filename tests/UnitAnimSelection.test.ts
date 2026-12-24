import { describe, it, expect, beforeEach } from 'vitest';
import { Agent } from '../engine/core/Agent';
import { AIState, Team, Role, ActionState, Skill } from '../types';
import { MapConfig } from '../engine/utils';
import {
    selectUnitAnim,
    selectUnitDirection,
    getAgentPhaseOffset,
    type UnitBeatInput
} from '../data/units/appearance/unitAnim';
import { windupProgress } from '../data/units/appearance/swing';
import { computeDeathFade } from '../data/units/appearance/deathMotion';

const none: UnitBeatInput = { swing: null, hurt: null, shove: null };

const dummyConfig: MapConfig = {
    w: 10,
    h: 10,
    offsetX: 0,
    offsetY: 0,
    layout: 'FLAT'
};

const dummySkill: Skill = {
    id: 'test_skill',
    tag: 'ACTIVE',
    role: Role.MAGE,
    name: 'Test Spell',
    range: 3,
    cast: 1.0,
    cd: 5.0,
    cost: 20,
    gain: 0,
    type: 'SINGLE',
    power: 100,
    color: '#ff0000'
};

describe('unit animation and facing selection', () => {

    describe('1. selectUnitAnim priority', () => {
        let agent: Agent;

        beforeEach(() => {
            agent = new Agent('agent_p', Team.BLUE, 0, 0, dummyConfig);
            agent.role = Role.MAGE;
            agent.skills = [dummySkill];
        });

        it('Priority 1: Death takes precedence over all other animation states', () => {
            // Set all conflicting states active
            agent.view.hitFlashTimer = 0.15;
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5;
            agent.isMoving = true;
            agent.hp = 0;
            agent.deathTimer = 0.375; // 50% of the 0.75s fall

            expect(selectUnitAnim(agent)).toMatchObject({ anim: 'death', progress: null });
            expect(computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION).fall).toBeCloseTo(0.5, 9);
        });

        it('Death animation clamps at the end when finished', () => {
            expect(computeDeathFade(2.0, agent.DEATH_ANIM_DURATION).fall).toBe(1);
        });

        it('受擊蓋過走路與待機，但不蓋正在出手的動作（ADR 0070）', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0.12;
            agent.isMoving = true;
            const result = selectUnitAnim(agent);
            expect(result.anim).toBe('hit');
            expect(result.progress).toBeCloseTo(1 - 0.12 / 0.15, 9);

            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5;
            expect(selectUnitAnim(agent).anim).toBe('cast');
        });

        it('兩次出手之間站著：actionState 停在 CASTING 也不空揮', () => {
            agent.hp = 100;
            agent.actionState = ActionState.CASTING;
            expect(selectUnitAnim(agent)).toMatchObject({ anim: 'idle', progress: null });
        });

        it('放出去之後走路、受擊都不蓋；收刀時只讓走路', () => {
            agent.hp = 100;
            agent.isMoving = true;
            const clock = { tau: 0, windup: 1, release: null };
            const swing = { tag: 'BASIC' as const, progress: 0.7, recovering: false, clock };
            expect(selectUnitAnim(agent, true, undefined, { ...none, swing, hurt: 0.2 })).toEqual({ anim: 'attack', progress: 0.7, released: true });
            swing.recovering = true;
            expect(selectUnitAnim(agent, true, undefined, { ...none, swing }).anim).toBe('walk');
            agent.isMoving = false;
            expect(selectUnitAnim(agent, true, undefined, { ...none, swing, hurt: 0.2 }).anim).toBe('attack');
        });

        it('被控住的動作：冰凍 > 失衡 > 恐懼 > 暈眩，都蓋過揮到一半與受擊（ADR 0071）', () => {
            agent.hp = 100;
            const swing = { tag: 'BASIC' as const, progress: 0.7, recovering: false, clock: { tau: 0, windup: 1, release: null } };
            const all = { swing, hurt: 0.2, shove: { progress: 0.4, ahead: false } };
            agent.effects.STUN.remaining = 1;
            const seen = (beats: UnitBeatInput) => selectUnitAnim(agent, true, undefined, beats);
            expect(seen({ ...all, shove: null })).toEqual({ anim: 'stun', progress: null, released: false });
            agent.effects.FEAR.remaining = 1;
            expect(seen({ ...all, shove: null }).anim, '還沒跑起來').toBe('stun');
            agent.isMoving = true;
            expect(seen({ ...all, shove: null }).anim).toBe('flee');
            expect(seen(all)).toEqual({ anim: 'pushed', progress: 0.4, released: false });
            expect(seen({ ...all, shove: { progress: 0.4, ahead: true } }).anim, '往自己面對的方向去').toBe('pulled');
            agent.view.visualStatus = 'FROZEN';
            const held = seen(all).progress;
            expect(seen({ ...all, shove: { progress: 0.9, ahead: true } }), '定在同一格').toEqual({ anim: 'pushed', progress: held, released: false });
        });

        it('控場結束後 AI 狀態還留在「被控中」：不算暈眩', () => {
            agent.hp = 100;
            agent.aiState = AIState.CC_INTERRUPTED;
            expect(selectUnitAnim(agent).anim).toBe('idle');
        });

        it('出手中被推不換動作：模擬沒有打斷它', () => {
            agent.hp = 100;
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5;
            expect(selectUnitAnim(agent, true, undefined, { ...none, shove: { progress: 0.1, ahead: false } }).anim).toBe('cast');
        });

        it('定身只換待機：照樣能打、能放招', () => {
            agent.hp = 100;
            agent.effects.ROOT.remaining = 1;
            expect(selectUnitAnim(agent)).toMatchObject({ anim: 'root', progress: null });
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5;
            expect(selectUnitAnim(agent).anim).toBe('cast');
        });

        it('Priority 3: Cast / Attack takes precedence over move and idle', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5; // halfway through 1.0s cast
            agent.isMoving = true;

            const result = selectUnitAnim(agent);
            expect(result.anim).toBe('cast');
            expect(result.progress).toBeCloseTo(windupProgress(0.5, 1), 9);
        });

        it('Cast falls back to attack when unit lacks cast animation', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.role = Role.WARRIOR; // Warrior does not have cast animation in KayKit
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5;

            const result = selectUnitAnim(agent, false);
            expect(result.anim).toBe('attack');
            expect(result.progress).toBeCloseTo(windupProgress(0.5, 1), 9);
        });

        it('Priority 4: Walk takes precedence over idle', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.castingSkillIdx = -1;
            agent.isMoving = true;

            expect(selectUnitAnim(agent)).toMatchObject({ anim: 'walk', progress: null });
        });

        it('Priority 5: Idle when no active action or movement', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.castingSkillIdx = -1;
            agent.isMoving = false;
            agent.actionState = ActionState.IDLE;

            expect(selectUnitAnim(agent)).toMatchObject({ anim: 'idle', progress: null });
        });
    });

    describe('2. Direction Selection & Hysteresis', () => {
        let agent: Agent;
        let target: Agent;

        beforeEach(() => {
            agent = new Agent('agent_dir', Team.BLUE, 0, 0, dummyConfig);
            target = new Agent('target_dir', Team.RED, 1, 0, dummyConfig);
        });

        it('faces SE when facing right and target is south (py > agent.py)', () => {
            agent.facing = 1;
            target.py = agent.py + 40;
            agent.target = target;

            const dir = selectUnitDirection(agent, 0);
            expect(dir).toBe('SE');
        });

        it('faces NE when facing right and target is north (py < agent.py)', () => {
            agent.facing = 1;
            target.py = agent.py - 40;
            agent.target = target;

            const dir = selectUnitDirection(agent, 0.5);
            expect(dir).toBe('NE');
        });

        it('faces SW when facing left and target is south (py > agent.py)', () => {
            agent.facing = -1;
            target.py = agent.py + 40;
            agent.target = target;

            const dir = selectUnitDirection(agent, 1.0);
            expect(dir).toBe('SW');
        });

        it('faces NW when facing left and target is north (py < agent.py)', () => {
            agent.facing = -1;
            target.py = agent.py - 40;
            agent.target = target;

            const dir = selectUnitDirection(agent, 1.5);
            expect(dir).toBe('NW');
        });

        it('applies hysteresis debounce for subtle vertical changes within threshold', () => {
            agent.facing = 1;
            target.py = agent.py + 40;
            agent.target = target;
            const initialDir = selectUnitDirection(agent, 2.0);
            expect(initialDir).toBe('SE');

            // Move target very slightly above agent, within 6px threshold
            target.py = agent.py - 2;
            const debouncedDir = selectUnitDirection(agent, 2.05); // only 50ms later
            expect(debouncedDir).toBe('SE'); // preserves SE
        });
    });

    describe('3. Unit Desync', () => {
        it('getAgentPhaseOffset yields different values for different IDs', () => {
            const p1 = getAgentPhaseOffset('unit_A');
            const p2 = getAgentPhaseOffset('unit_B');
            expect(p1).not.toBe(p2);
        });
    });
});
