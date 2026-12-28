// C1 #5：pushEvent 要把呼叫端給的欄位全部帶上。
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../engine/game';
import { SkillExecutor } from '../engine/systems/combat/SkillExecutor';
import { Role, Team, type Skill } from '../types';

describe('C1 #5 GameEvent 欄位', () => {
    it('pushEvent 保留每一個選填欄位（含 side、crit），位置含 z 複製一份', () => {
        const engine = new GameEngine({ audio: false });
        const pos = { x: 1, y: 2, z: 3 };
        engine.events.length = 0;
        engine.pushEvent('DAMAGE', pos, { value: 5, side: 1, crit: true });
        const [event] = engine.events;
        expect(event).toMatchObject({ type: 'DAMAGE', value: 5, side: 1, crit: true, pos });
        expect(event.pos).not.toBe(pos);
        engine.stop();
        engine.clear();
    });

    it('打在坦克盾上的那一擊，吸收與扣血都標 blocked；打別人不標', () => {
        const engine = new GameEngine({ audio: false });
        const hit = (role: Role) => {
            engine.clear();
            const source = engine.agentManager.addAgent(engine, Team.BLUE, 0, 0, 5000, Role.WARRIOR)!;
            const target = engine.agentManager.addAgent(engine, Team.RED, 1, 0, 5000, role)!;
            target.shield = 10;
            engine.events.length = 0;
            const skill: Skill = { id: 'test_block', name: '砍', tag: 'BASIC', role: Role.WARRIOR, range: 1, cast: 0.1, cd: 1, cost: 0, gain: 0, type: 'SINGLE', power: 400, color: '#fff', element: 'HOLY' };
            new SkillExecutor().resolveHit(source, target, skill, undefined, engine);
            return engine.events.filter((e) => e.type === 'DAMAGE' && e.text !== 'BLOCK').map((e) => [e.text ?? 'HP', e.blocked, e.text ? e.element : e.skill?.element]);
        };
        expect(hit(Role.TANK)).toEqual([['ABSORB', true, 'HOLY'], ['HP', true, 'HOLY']]);
        expect(hit(Role.MAGE)).toEqual([['ABSORB', false, 'HOLY'], ['HP', false, 'HOLY']]);
        engine.stop();
        engine.clear();
    });
});
