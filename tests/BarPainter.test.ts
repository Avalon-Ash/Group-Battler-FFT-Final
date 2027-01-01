import { afterEach, describe, expect, it, vi } from 'vitest';
import { HUD_COLORS } from '../constants';
import { BarPainter } from '../engine/renderers/hud/BarPainter';
import { getAgentSkin } from '../data/units/factionTint';
import { buildBattle } from './contracts/simState';

const blank = () => new Proxy({} as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => ({ addColorStop: () => undefined })), set: (t, k, v) => { t[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
const made = vi.hoisted(() => ({ count: 0 }));
vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...(await original<object>()),
    createCanvas: (w: number, h: number) => { made.count++; return { canvas: { width: w, height: h }, ctx: blank() }; },
}));

describe('頭頂血條', () => {
    afterEach(() => BarPainter.dropSkins());

    /** 手機會把預先畫好的小圖收走（2027-01-01 真手機回報：血條變黑）。drawImage 什麼都沒畫出來時，條上仍要有顏色 */
    it('小圖內容不見時，血量與魔力仍看得到', () => {
        const agent = buildBattle('TEAMS', 7).agents[0];
        agent.hp = agent.maxHp / 2;
        agent.mp = agent.maxMp;
        const ctx = blank();
        const filled: { color: unknown; w: number }[] = [];
        ctx.fillRect = (_x, _y, w) => { filled.push({ color: ctx.fillStyle, w }); };
        BarPainter.drawUnitBars(ctx, agent, 0, 0, false);
        const width = (color: string) => filled.find((f) => f.color === color)?.w ?? 0;
        expect(width(getAgentSkin(agent).hud.top)).toBeGreaterThan(20);
        expect(width(HUD_COLORS.MP.top)).toBeGreaterThan(40);
    });

    it('丟掉小圖之後會重畫', () => {
        const agent = buildBattle('TEAMS', 7).agents[0];
        const draw = () => { const before = made.count; BarPainter.drawUnitBars(blank(), agent, 0, 0, false); return made.count - before; };
        expect(draw()).toBeGreaterThan(0);
        expect(draw()).toBe(0);
        BarPainter.dropSkins();
        expect(draw()).toBeGreaterThan(0);
    });
});
