// C2.5：這一擊把目標打死（含斬殺）之後，不再對他套控制；其他命中動作照跑。
import { describe, it, expect } from 'vitest';
import { SIM_STEP_S } from '../engine/core/Replay';
import { startDuel, anySkill, placeNear } from './helpers/duel';
import type { Skill, GameEvent, HitAction } from '../types';

const CONTROL: readonly HitAction[] = [
    { action: 'STATUS', status: 'STUN', duration: 2 },
    { action: 'STATUS', status: 'KNOCKBACK', force: 3 },
    { action: 'SELF_DAMAGE', value: 10 },
];

function strike(power: number, onHit: readonly HitAction[], targetHp: (maxHp: number) => number) {
    const { engine, allies, enemies } = startDuel();
    const [source] = allies;
    const [target] = enemies;
    engine.tick(SIM_STEP_S);
    placeNear(engine, source, 0, 0);
    placeNear(engine, target, 1, 0);
    target.hp = targetHp(target.maxHp);
    target.shield = 0;
    const skill: Skill = { ...anySkill(), id: 'lethal-test', type: 'SINGLE', power, onHit, hits: undefined };
    const at = { q: target.q, r: target.r };
    const sourceHp = source.hp;
    engine.events.length = 0;
    engine.combat.skillExecutor.resolveHit(source, target, skill, { x: source.px, y: source.py }, engine, false);
    const applied = engine.events.filter((e: GameEvent) => e.type === 'CC_APPLIED' && e.targetId === target.id);
    return { source, target, at, applied, selfDamage: sourceHp - source.hp };
}

describe('C2.5 致死的一擊不套控制', () => {
    it.each([
        ['直接傷害打死', 500, CONTROL, () => 1],
        ['斬殺', 1, [{ action: 'EXECUTE', value: 2 } as const, ...CONTROL], (max: number) => max * 0.1],
    ] as const)('%s：沒有暈眩、擊退、遞減層數與控制事件，反噬照扣', (_name, power, onHit, hp) => {
        const r = strike(power, onHit, hp);
        expect(r.target.hp).toBe(0);
        expect(r.applied).toEqual([]);
        expect(r.target.effects.STUN.remaining).toBe(0);
        expect(r.target.drStacks.stun ?? 0).toBe(0);
        expect({ q: r.target.q, r: r.target.r }).toEqual(r.at);
        expect(r.selfDamage).toBeGreaterThan(0);
    });
});
