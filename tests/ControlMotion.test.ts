// 被推被拉的動作（ADR 0071）：模擬真的推動了才記，方向照實際移動，往自己面對的方向去就是「被拉」。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameEngine } from '../engine/game';
import { CCManager } from '../engine/systems/combat/CCManager';
import { HexUtils } from '../engine/utils';
import { BLOCK_HEIGHT } from '../constants';
import { R3D_UNIT } from '../constants/render3d';
import { SHOVE_S } from '../data/vfx/ult_contact';
import { unitBeats } from '../engine/presentation/vfx/UnitBeats';
import { Role, Team, type Skill } from '../types';
import type { Agent } from '../engine/core/Agent';

const skill = { id: 'x', name: 'x', tag: 'ACTIVE', element: 'PHYSICAL' } as unknown as Skill;

describe('被推被拉', () => {
    let engine: GameEngine, target: Agent, source: Agent;
    const shove = (type: 'KNOCKBACK' | 'PULL') => {
        engine.events.length = 0;
        CCManager.applyCC(source, target, skill, type, 0, 3, type === 'PULL' ? undefined : HexUtils.toPx(target.q - 1, 0, engine.mapConfig), engine);
        return engine.events.filter((e) => e.type === 'CC_APPLIED');
    };

    beforeEach(() => {
        engine = new GameEngine({ audio: false });
        engine.map.obstacles.clear();
        engine.map.obstaclesHash.clear();
        for (let q = -6; q <= 6; q++) engine.map.heightMap.set(HexUtils.key({ q, r: 0 }), 0);
        source = engine.agentManager.addAgent(engine, Team.RED, -3, 0, 1000, Role.WARRIOR)!;
        target = engine.agentManager.addAgent(engine, Team.BLUE, 0, 0, 1000, Role.WARRIOR)!;
        target.weight = 0;
    });
    afterEach(() => { unitBeats.reset(); engine.stop(); engine.clear(); });

    it('真的動了才帶標記；被牆擋住就沒有', () => {
        expect(shove('KNOCKBACK').map((e) => e.shoved)).toEqual([true]);
        engine.map.heightMap.set(HexUtils.key({ q: target.q + 1, r: 0 }), 9 * BLOCK_HEIGHT);
        expect(shove('KNOCKBACK').some((e) => e.shoved)).toBe(false);
    });

    it('其他控場不帶標記', () => {
        CCManager.applyCC(source, target, skill, 'STUN', 1, 0, undefined, engine);
        expect(engine.events.some((e) => e.shoved)).toBe(false);
    });

    it('方向是實際移動的方向：推開往右，拉近往左；過了 SHOVE_S 就沒有，時間倒回也沒有', () => {
        shove('KNOCKBACK');
        unitBeats.bodies.shoved(target, 5);
        expect(unitBeats.bodies.shove(target, 5)).toMatchObject({ progress: 0 });
        expect(unitBeats.bodies.shove(target, 5)!.x).toBeGreaterThan(0.5);
        expect(unitBeats.bodies.shove(target, 5 + SHOVE_S)).toBeNull();
        expect(unitBeats.bodies.shove(target, 4.9)).toBeNull();
        target.physics.x = target.physics.y = 0;
        shove('PULL');
        unitBeats.bodies.shoved(target, 6);
        expect(unitBeats.bodies.shove(target, 6)!.x).toBeLessThan(-0.5);
    });

    it('每個動作都有自己的過渡時間，而且比最短的控場短', () => {
        for (const anim of ['stun', 'pushed', 'pulled', 'root', 'flee'] as const) expect(R3D_UNIT.BLEND_S[anim]).toBeLessThanOrEqual(0.14);
    });
});
