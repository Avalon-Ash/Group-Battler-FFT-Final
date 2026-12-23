import { describe, expect, it } from 'vitest';
import { fitBanner } from '../engine/renderers/hud/TextPainter';
import { TEXT_ANIM } from '../constants';

/** 連殺字畫出來的四邊（裝置像素） */
function edges(at: { x: number; y: number }, zoom: number, canvas: { width: number; height: number }, w: number, h: number) {
    const fit = fitBanner({ a: zoom, e: at.x, f: at.y }, canvas, w, h);
    const [cx, cy] = [at.x + fit.dx * zoom, at.y + fit.dy * zoom];
    const [halfW, halfH] = [w * fit.scale * zoom / 2, h * fit.scale * zoom / 2];
    return { left: cx - halfW, right: cx + halfW, top: cy - halfH, bottom: cy + halfH, scale: fit.scale };
}

describe('連殺字留在畫面裡', () => {
    const phone = { width: 780, height: 1688 };
    const pad = phone.width * TEXT_ANIM.KILL_EDGE_PAD;

    it.each([[0, 0], [780, 1688], [-300, 800], [390, 2400]])('比畫面寬：整條縮小並置中（事件在 %d,%d）', (x, y) => {
        const e = edges({ x, y }, 2.4, phone, 500, 53);
        expect(e.scale).toBeLessThan(1);
        expect(e.left).toBeCloseTo(pad);
        expect(e.right).toBeCloseTo(phone.width - pad);
        expect(e.top).toBeGreaterThanOrEqual(0);
        expect(e.bottom).toBeLessThanOrEqual(phone.height);
    });

    it('放得下：不縮，只有太靠邊才往內推', () => {
        expect(fitBanner({ a: 2, e: 390, f: 800 }, phone, 200, 53)).toEqual({ scale: 1, dx: 0, dy: 0 });
        const e = edges({ x: 10, y: 800 }, 2, phone, 200, 53);
        expect(e.scale).toBe(1);
        expect(e.left).toBeCloseTo(pad);
    });
});
