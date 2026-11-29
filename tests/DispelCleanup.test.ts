// C2.2：效果不論怎麼結束（到期、驅散、被清洗），附屬狀態都要收掉。
import { describe, it, expect } from 'vitest';
import { CCManager } from '../engine/systems/combat/CCManager';
import { SIM_STEP_S } from '../engine/core/Replay';
import { startDuel, anySkill } from './helpers/duel';

describe('C2.2 驅散後的附屬狀態', () => {
    it.each([
        ['POLYMORPH', 'DEBUFF', 'enemy'],
        ['INVINCIBLE', 'BUFF', 'ally'],
    ] as const)('驅散 %s 後 ccVisual 回到 NONE', (kind, polarity, relation) => {
        const { engine, allies, enemies } = startDuel();
        const source = allies[0];
        const target = relation === 'ally' ? allies[1] : enemies[0];
        CCManager.applyCC(source, target, { ...anySkill(), specialVisualStatus: kind }, kind, 5, undefined, undefined, engine);
        expect(target.ccVisual).toBe(kind);
        CCManager.dispelEffects(target, polarity);
        engine.controls.update(target, SIM_STEP_S, engine);
        expect(target.effects[kind].remaining).toBe(0);
        expect(target.ccVisual).toBe('NONE');
    });

    it('驅散嘲諷後不留嘲諷來源', () => {
        const { engine, allies, enemies } = startDuel();
        CCManager.applyCC(allies[0], enemies[0], anySkill(), 'TAUNT', 5, undefined, undefined, engine);
        expect(enemies[0].effects.TAUNT.sourceId).toBe(allies[0].id);
        CCManager.dispelEffects(enemies[0], 'DEBUFF');
        expect(enemies[0].effects.TAUNT.sourceId).toBeNull();
    });
});
