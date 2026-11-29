// C2.3：恐懼要逃離「施加恐懼的人」，和嘲諷者、上一個打到自己的人無關。
import { describe, it, expect, vi } from 'vitest';
import { CCManager } from '../engine/systems/combat/CCManager';
import { SIM_STEP_S } from '../engine/core/Replay';
import { HexUtils } from '../engine/utils';
import { startDuel, anySkill, placeNear } from './helpers/duel';

describe('C2.3 恐懼的逃離對象', () => {
    it('三個不同的人：往遠離恐懼施加者的方向逃', () => {
        const { engine, allies, enemies } = startDuel();
        const [victim] = enemies;
        const [scarer, taunter, attacker] = allies;
        placeNear(engine, victim, 0, 0);
        placeNear(engine, scarer, 3, 0);
        placeNear(engine, taunter, -3, 0);
        placeNear(engine, attacker, -3, 2);
        CCManager.applyCC(taunter, victim, anySkill(), 'TAUNT', 5, undefined, undefined, engine);
        victim.lastHitSourceId = attacker.id;
        CCManager.applyCC(scarer, victim, anySkill(), 'FEAR', 3, undefined, undefined, engine);

        const move = vi.spyOn(engine, 'moveAgentToHex');
        victim.isMoving = false;
        victim.fearMoveTimer = 0;
        const from = { q: victim.q, r: victim.r };
        engine.controls.update(victim, SIM_STEP_S, engine);
        expect(move).toHaveBeenCalledTimes(1);
        const dest = move.mock.calls[0][1];
        const gained = (other: typeof scarer) => HexUtils.dist(dest, other) - HexUtils.dist(from, other);
        // 逃離中心是施加恐懼的人：和他拉開的距離，要多於和嘲諷者拉開的距離
        expect(gained(scarer)).toBeGreaterThan(gained(taunter));
        expect(victim.effects.FEAR.sourceId).toBe(scarer.id);
    });

    it('恐懼結束或被驅散後不留來源', () => {
        const { engine, allies, enemies } = startDuel();
        const [victim] = enemies;
        CCManager.applyCC(allies[0], victim, anySkill(), 'FEAR', 3, undefined, undefined, engine);
        CCManager.dispelEffects(victim, 'DEBUFF');
        expect(victim.effects.FEAR.sourceId).toBeNull();
        CCManager.applyCC(allies[0], victim, anySkill(), 'FEAR', SIM_STEP_S, undefined, undefined, engine);
        engine.controls.update(victim, 1, engine);
        expect(victim.effects.FEAR.sourceId).toBeNull();
    });
});
