import { describe, it, expect, beforeEach } from 'vitest';
import { Agent } from '../engine/core/Agent';
import { Team, Role, ActionState, Skill } from '../types';
import { MapConfig } from '../engine/utils';
import {
    selectUnitAnim,
    selectSpriteDirection,
    getAgentPhaseOffset
} from '../data/units/appearance/selectSpriteFrame';
import { computeDeathFade } from '../data/units/appearance/deathMotion';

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

            expect(selectUnitAnim(agent)).toEqual({ anim: 'death', progress: null });
            expect(computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION).fall).toBeCloseTo(0.5, 9);
        });

        it('Death animation clamps at the end when finished', () => {
            expect(computeDeathFade(2.0, agent.DEATH_ANIM_DURATION).fall).toBe(1);
        });

        it('Priority 2: Hit reaction takes precedence over cast, attack, walk and idle', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0.12;
            agent.castingSkillIdx = 0;
            agent.isMoving = true;

            const result = selectUnitAnim(agent);
            expect(result.anim).toBe('hit');
            expect(result.progress).toBeCloseTo(1 - 0.12 / 0.15, 9);
        });

        it('Priority 3: Cast / Attack takes precedence over move and idle', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5; // halfway through 1.0s cast
            agent.isMoving = true;

            const result = selectUnitAnim(agent);
            expect(result.anim).toBe('cast');
            expect(result.progress).toBeCloseTo(0.5, 9);
        });

        it('Cast falls back to attack when unit lacks cast animation', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.role = Role.WARRIOR; // Warrior does not have cast animation in KayKit
            agent.castingSkillIdx = 0;
            agent.castTimer = 0.5;

            const result = selectUnitAnim(agent, false);
            expect(result.anim).toBe('attack');
            expect(result.progress).toBeCloseTo(0.5, 9);
        });

        it('Priority 4: Walk takes precedence over idle', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.castingSkillIdx = -1;
            agent.isMoving = true;

            expect(selectUnitAnim(agent)).toEqual({ anim: 'walk', progress: null });
        });

        it('Priority 5: Idle when no active action or movement', () => {
            agent.hp = 100;
            agent.view.hitFlashTimer = 0;
            agent.castingSkillIdx = -1;
            agent.isMoving = false;
            agent.actionState = ActionState.IDLE;

            expect(selectUnitAnim(agent)).toEqual({ anim: 'idle', progress: null });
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

            const dir = selectSpriteDirection(agent, 0);
            expect(dir).toBe('SE');
        });

        it('faces NE when facing right and target is north (py < agent.py)', () => {
            agent.facing = 1;
            target.py = agent.py - 40;
            agent.target = target;

            const dir = selectSpriteDirection(agent, 0.5);
            expect(dir).toBe('NE');
        });

        it('faces SW when facing left and target is south (py > agent.py)', () => {
            agent.facing = -1;
            target.py = agent.py + 40;
            agent.target = target;

            const dir = selectSpriteDirection(agent, 1.0);
            expect(dir).toBe('SW');
        });

        it('faces NW when facing left and target is north (py < agent.py)', () => {
            agent.facing = -1;
            target.py = agent.py - 40;
            agent.target = target;

            const dir = selectSpriteDirection(agent, 1.5);
            expect(dir).toBe('NW');
        });

        it('applies hysteresis debounce for subtle vertical changes within threshold', () => {
            agent.facing = 1;
            target.py = agent.py + 40;
            agent.target = target;
            const initialDir = selectSpriteDirection(agent, 2.0);
            expect(initialDir).toBe('SE');

            // Move target very slightly above agent, within 6px threshold
            target.py = agent.py - 2;
            const debouncedDir = selectSpriteDirection(agent, 2.05); // only 50ms later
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
