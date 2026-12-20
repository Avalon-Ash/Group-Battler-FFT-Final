import { describe, it, expect, vi } from 'vitest';

const warm = vi.hoisted(() => vi.fn());
vi.mock('../engine/renderers/vfxparts/VFXPartStore', () => ({ warmFilms: warm }));
import { VisualSystem } from '../engine/presentation/VisualSystem';
import { DEFAULT_SKILL_DB as SKILL_DB } from '../skillDatabase';

// 開戰前就放在場上的單位沒有 SPAWN 事件：連續圖照樣要在第一次 flush 備好（解碼），不能等到第一次施放。
describe('VisualSystem.flush 備連續圖', () => {
    it('場上已有的單位、沒有任何事件，也對每個單位備一次', () => {
        warm.mockClear();
        const skill = SKILL_DB.find((s) => s.id === 'tb_a4')!;
        const agent = { id: 1, team: 0, skillIds: [skill.id] };
        const engine = { agents: [agent], skillDB: SKILL_DB } as never;
        const vs = new VisualSystem();
        vs.flush([], engine, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
        vs.flush([], engine, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
        expect(warm).toHaveBeenCalledTimes(1);
        expect(warm.mock.calls[0][0]).toContain('fx_active_blue_radiant_burst');
    });
});
