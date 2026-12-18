import { describe, it, expect } from 'vitest';
import { HUDSystem } from '../engine/presentation/hud';
import { EventHUDMapper } from '../engine/presentation/visuals/EventHUDMapper';
import { GameEngine } from '../engine/game';
import { GridSystem } from '../engine/systems/grid';
import { COMBAT_PARAM } from '../constants';
import type { GameEvent } from '../types';

/** 同一個單位短時間內的補血併成一個累加的數字；傷害、回魔、別的單位照舊各自一個。 */
describe('補血飄字合併', () => {
    const setup = () => {
        const hud = new HUDSystem(), mapper = new EventHUDMapper(), grid = new GridSystem();
        const engine = new GameEngine({ audio: false });
        const send = (ev: Partial<GameEvent>) =>
            mapper.process({ type: 'HEAL', pos: { x: 0, y: 0 }, targetId: 'T1', ...ev } as GameEvent, engine, hud, grid, { reportImpact: () => {} });
        return { hud, send, wait: (dt: number) => hud.update(dt, engine), texts: () => hud.damageNumbers.map((t) => t.text) };
    };

    it('連續補血累加成一個數字，重新計時並回到新事件的位置', () => {
        const { hud, send, wait, texts } = setup();
        send({ value: 30 });
        wait(0.6);
        send({ value: 12, pos: { x: 500, y: 0 } });
        expect(texts()).toEqual(['+42']);
        const t = hud.damageNumbers[0];
        expect(t.life).toBe(t.maxLife);
        expect(t.vy).toBeLessThan(0);
        expect(Math.abs(t.x - 500)).toBeLessThan(20);
    });

    it('持續治療每拍只加那一拍補的量（事件的 value 是每秒速率）', () => {
        const { send, wait, texts } = setup();
        for (let i = 0; i < 4; i++) {
            send({ value: 25, rate: 25, periodicKind: 'HOT' });
            wait(COMBAT_PARAM.PERIODIC_FEEDBACK_SEC);
        }
        expect(texts()).toEqual([`+${Math.round(4 * 25 * COMBAT_PARAM.PERIODIC_FEEDBACK_SEC)}`]);
    });

    it('回魔不和補血相加，傷害與別的單位不合併', () => {
        const { send, texts } = setup();
        send({ value: 30 });
        send({ value: 25, text: 'MP' });
        send({ type: 'DAMAGE', value: 10 });
        send({ type: 'DAMAGE', value: 10 });
        send({ value: 7, targetId: 'T2' });
        send({ value: 5 });
        expect(texts().sort()).toEqual(['+35', '+25', '10', '10', '+7'].sort());
    });

    it('數字消失後重新起算，物件池重用不帶舊值', () => {
        const { hud, send, wait, texts } = setup();
        send({ value: 30 });
        wait(2);
        expect(hud.damageNumbers).toHaveLength(0);
        send({ type: 'DAMAGE', value: 10 });
        send({ value: 5 });
        expect(texts()).toEqual(['10', '+5']);
    });
});
