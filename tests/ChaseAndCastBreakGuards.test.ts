// C2.6：行為樹兩處條件。非普攻槽（含機動槽）的追擊退路不可吞掉出手機會；
// 要不要為了腳下的敵方危害中斷詠唱，照 engine/ai/HazardRisk.ts 扛不扛得住。
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { GameEngine } from '../engine/game';
import { Team, Role, NodeState, type Skill } from '../types';
import { SKILL_SLOTS } from '../constants';
import { BTActions } from '../engine/ai/BTRegistry';
import { isHostileSkill } from '../engine/ai/TargetingSystem';

describe('C2.6 行為樹條件', () => {
    let engine: GameEngine;

    beforeEach(() => {
        engine = new GameEngine({ audio: false });
        engine.play();
        for (const key of engine.map.mapKeys) {
            const [q, r] = key.split(',').map(Number);
            engine.map.removeObstacle(q, r);
            engine.map.setHeight(key, 0);
        }
    });

    afterEach(() => {
        engine.stop();
        engine.clear();
    });

    const mk = (team: Team, q: number, r: number) => {
        const a = engine.agentManager.addAgent(engine, team, q, r, 500, Role.WARRIOR);
        if (!a) throw new Error(`addAgent failed @${q},${r}`);
        return a;
    };

    describe('ChaseTarget 在機動槽', () => {
        const setup = (hostile: boolean, enemyAt: number) => {
            const a = mk(Team.BLUE, 0, 0);
            const e = mk(Team.RED, enemyAt, 0);
            const factory = engine.skillDB.find((s: Skill) => s.tag === 'MOBILITY' && s.range > 0);
            if (!factory) throw new Error('no ranged MOBILITY skill');
            // 出廠機動技全是對敵的；非對敵的只會來自編輯器改過的技能（無傷害、無敵意效果）
            const skill: Skill = hostile ? factory : { ...factory, power: 0, onHit: [], range: 1 };
            expect(isHostileSkill(skill)).toBe(hostile);
            a.skills[SKILL_SLOTS.MOBILITY] = skill;
            a.skillIds[SKILL_SLOTS.MOBILITY] = skill.id;
            a.target = e;
            return a;
        };
        const chase = (a: ReturnType<typeof setup>, slot: number) => BTActions['ChaseTarget'](a, engine, { slot });

        it('非對敵的機動技不追敵人', () => {
            const a = setup(false, 4);
            expect(chase(a, SKILL_SLOTS.MOBILITY)).toBe(NodeState.FAILURE);
            expect(a.isMoving).toBe(false);
        });

        it('已在射程內：交給下一個槽位出手，不回 SUCCESS', () => {
            expect(chase(setup(true, 1), SKILL_SLOTS.MOBILITY)).toBe(NodeState.FAILURE);
        });

        it('定身且目標在射程內：交給下一個槽位出手', () => {
            const a = setup(true, 1);
            a.effects.ROOT.remaining = 3;
            expect(chase(a, SKILL_SLOTS.MOBILITY)).toBe(NodeState.FAILURE);
        });

        it('普攻槽不變：在射程內回 SUCCESS（就位等冷卻）', () => {
            expect(chase(setup(true, 1), SKILL_SLOTS.BASIC)).toBe(NodeState.SUCCESS);
        });
    });

    describe('EscapeWarning 中斷詠唱', () => {
        const castOnHazard = (duration: number, power: number) => {
            const a = mk(Team.BLUE, 0, 0);
            mk(Team.RED, 4, 0);
            engine.state.spatialHazards.push({
                id: 'h', type: 'GRAVITY', cells: [{ q: 0, r: 0 }], duration, sourceId: 'x', team: Team.RED, side: Team.RED,
                color: '#fff', power, tickInterval: 1, lastTickTime: 0,
            });
            a.castingSkillIdx = SKILL_SLOTS.ACTIVE;
            a.castTimer = 1;
            BTActions['EscapeWarning'](a, engine, {});
            return a.castingSkillIdx;
        };

        it.each([
            ['留到結束會死', 10, 1000, -1],
            ['馬上就結束、扛得住', 0.2, 10, SKILL_SLOTS.ACTIVE],
            ['持續很久但扛得住', 10, 1, SKILL_SLOTS.ACTIVE],
        ])('%s（剩 %s 秒、每秒 %s）', (_name, duration, power, expected) => {
            expect(castOnHazard(duration, power)).toBe(expected);
        });
    });
});
