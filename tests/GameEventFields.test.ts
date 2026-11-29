// C1 #5：pushEvent 要把呼叫端給的欄位全部帶上。
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../engine/game';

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
});
