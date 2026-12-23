import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { releaseCanvas } from '../engine/graphics/CanvasUtils';
import { GlowTextCache } from '../engine/renderers/hud/GlowTextCache';
import { RENDER_HOTSPOT_CACHE } from '../constants';

/**
 * 丟掉的離屏畫布要明確釋放（寬高設 0）：沒釋放的畫布點陣留在 GPU 行程直到 GC（docs/archive/plans/canvas-workset.md §3.2、§6 P1）。
 * 釋放後不能再被畫：drawImage 一張寬或高為 0 的畫布會丟 InvalidStateError，整幀中斷。
 */

const makeCanvas = (width: number, height: number) => ({ width, height }) as unknown as HTMLCanvasElement;
const isCanvasReleased = (c: { width: number; height: number }) => c.width === 0 && c.height === 0;

describe('releaseCanvas', () => {
    it('sets both dimensions to 0 and is idempotent', () => {
        const c = makeCanvas(128, 32);
        expect(isCanvasReleased(c)).toBe(false);
        releaseCanvas(c);
        expect(c.width).toBe(0);
        expect(c.height).toBe(0);
        expect(isCanvasReleased(c)).toBe(true);
        releaseCanvas(c);
        releaseCanvas(null);
        expect(isCanvasReleased(c)).toBe(true);
    });
});

describe('GlowTextCache releases dropped sprites', () => {
    beforeEach(() => {
        const ctx = new Proxy({}, {
            get: (_t, prop) => (prop === 'measureText' ? () => ({ width: 10 }) : () => undefined),
            set: () => true,
        });
        vi.stubGlobal('document', {
            createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
        });
        GlowTextCache.clear();
    });
    afterEach(() => {
        GlowTextCache.clear();
        vi.unstubAllGlobals();
    });

    it('overflow eviction releases the oldest sprite only', () => {
        const first = GlowTextCache.getRect(4, 4, '#fff', 2, 1);
        const second = GlowTextCache.getRect(5, 4, '#fff', 2, 1);
        for (let i = 0; i < RENDER_HOTSPOT_CACHE.MAX_GLOW_TEXT_SPRITES - 1; i++) {
            GlowTextCache.getText(`t${i}`, '10px a', 10, '#fff', '#0ff', 2, 1);
        }
        expect(isCanvasReleased(first.canvas)).toBe(true);
        expect(isCanvasReleased(second.canvas)).toBe(false);
        expect(GlowTextCache.size()).toBe(RENDER_HOTSPOT_CACHE.MAX_GLOW_TEXT_SPRITES);
    });

    it('clear() releases every cached sprite', () => {
        const a = GlowTextCache.getText('A', '10px a', 10, '#fff', '#0ff', 2, 1);
        const b = GlowTextCache.getRect(4, 4, '#fff', 2, 1);
        GlowTextCache.clear();
        expect(isCanvasReleased(a.canvas)).toBe(true);
        expect(isCanvasReleased(b.canvas)).toBe(true);
    });
});
