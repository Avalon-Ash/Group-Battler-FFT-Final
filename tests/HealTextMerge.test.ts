import { describe, it, expect } from 'vitest';
import { HUDSystem } from '../engine/presentation/hud';
import { EventHUDMapper } from '../engine/presentation/visuals/EventHUDMapper';
import { GameEngine } from '../engine/game';
import { GridSystem } from '../engine/systems/grid';
import { DAMAGE_TEXT_COLORS } from '../constants';
import { Role, Team, type GameEvent } from '../types';

/** 同一個單位短時間內的補血併成一個累加的數字；傷害、回魔、別的單位照舊各自一個。 */
describe('補血飄字合併', () => {
    const setup = () => {
        const hud = new HUDSystem(), mapper = new EventHUDMapper(), grid = new GridSystem();
        const engine = new GameEngine({ audio: false });
        const send = (ev: Partial<GameEvent>) =>
            mapper.process({ type: 'HEAL', pos: { x: 0, y: 0 }, targetId: 'T1', ...ev } as GameEvent, engine, hud, grid, { reportImpact: () => {} });
        return { engine, hud, send, wait: (dt: number) => hud.update(dt, engine), texts: () => hud.damageNumbers.map((t) => t.text) };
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

    it('持續傷害與持續治療：每拍顯示那一拍的量，加起來等於實際增減的血量', () => {
        const { engine, send, texts } = setup();
        const unit = engine.agentManager.addAgent(engine, Team.BLUE, 0, 0, 1000, Role.TANK)!;
        const run = (kind: 'DOT' | 'HOT', value: number) => {
            Object.assign(unit, { maxHp: 1000, hp: 500, shield: 0 });
            Object.assign(unit.effects[kind], { remaining: 2, max: 2, value });
            engine.events.length = 0;
            for (let t = 0; t < 40; t++) engine.effects.update(unit, 0.05, engine);
            const events = engine.events.filter((e) => e.periodicKind === kind);
            expect(events.reduce((sum, e) => sum + e.value!, 0)).toBeCloseTo(unit.hp - 500, 0);
            return events;
        };
        run('DOT', 40);
        for (const e of run('HOT', 25)) send(e);
        expect(texts()).toEqual(['+50']);
    });

    it('回魔標 MP、用自己的顏色，不和補血相加；傷害與別的單位不合併', () => {
        const { hud, send, texts } = setup();
        send({ value: 30 });
        send({ value: 25, text: 'MP', color: DAMAGE_TEXT_COLORS.MANA_RESTORE });
        expect(hud.damageNumbers[1].color).toBe(DAMAGE_TEXT_COLORS.MANA_RESTORE);
        send({ type: 'DAMAGE', value: 10 });
        send({ type: 'DAMAGE', value: 10 });
        send({ value: 7, targetId: 'T2' });
        send({ value: 5 });
        expect(texts().sort()).toEqual(['+35', '+25 MP', '10', '10', '+7'].sort());
    });

    it('格擋、閃避沒有數值：只印字；帶數值的照舊「數字 字」，真的 0 也照印', () => {
        const { send, texts } = setup();
        send({ type: 'DAMAGE', text: 'BLOCK' });
        send({ type: 'DAMAGE', text: 'MISS' });
        send({ type: 'DAMAGE', text: 'ABSORB', value: -13 });
        send({ type: 'DAMAGE', text: 'RECOIL', value: 0 });
        expect(texts()).toEqual(['BLOCK', 'MISS', '13 吸收', '0 RECOIL']);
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
