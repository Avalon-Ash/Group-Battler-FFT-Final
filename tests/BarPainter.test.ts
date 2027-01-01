import { afterEach, describe, expect, it, vi } from 'vitest';
import { BarPainter } from '../engine/renderers/hud/BarPainter';
import { buildBattle } from './contracts/simState';

const blank = () => new Proxy({} as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => ({ addColorStop: () => undefined })), set: (t, k, v) => { t[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
const made = vi.hoisted(() => ({ count: 0, paints: 0 }));
vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...(await original<object>()),
    createCanvas: (w: number, h: number) => { made.count++; const ctx = blank(); ctx.clearRect = () => { made.paints++; }; ctx.isContextLost = () => false; return { canvas: { width: w, height: h }, ctx }; },
}));

describe('頭頂血條', () => {
    afterEach(() => BarPainter.dropSkins());

    /** 手機會把預先畫好的小圖收走（2027-01-01 真手機回報：血條變黑） */
    it('小圖隔一陣子原地重畫，不另外建畫布', () => {
        vi.useFakeTimers({ toFake: ['performance'] });
        try {
            const agent = buildBattle('TEAMS', 7).agents[0];
            const draw = () => { const before = { ...made }; BarPainter.drawUnitBars(blank(), agent, 0, 0, false); return { canvases: made.count - before.count, paints: made.paints - before.paints }; };
            expect(draw().canvases).toBeGreaterThan(0);
            expect(draw()).toEqual({ canvases: 0, paints: 0 });
            vi.advanceTimersByTime(5000);
            const later = draw();
            expect(later.canvases).toBe(0);
            expect(later.paints).toBeGreaterThan(0);
        } finally { vi.useRealTimers(); }
    });
});
