// 驟死警告畫在畫面正中央：畫布是裝置像素，畫布寬要除回 CSS 寬。
import { afterEach, expect, it, vi } from 'vitest';
import { HUDSystem } from '../engine/presentation/hud';
import { HUDRenderer } from '../engine/renderers/HUDRenderer';
import type { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it.each([1, 2])('DPR %i：兩行字都在畫面寬的一半', (dpr) => {
    vi.stubGlobal('window', { devicePixelRatio: dpr });
    vi.spyOn(performance, 'now').mockReturnValue(0); // 閃爍的亮相
    const cssWidth = 800;
    const drawn: [string, number][] = [];
    const noop = () => {};
    const ctx = {
        canvas: { width: cssWidth * dpr, height: 600 * dpr }, save: noop, restore: noop, resetTransform: noop, scale: noop,
        getTransform: () => ({ a: dpr, b: 0, c: 0, d: dpr, e: 0, f: 0 }),
        measureText: () => ({ width: 100 }), strokeText: noop, fillText: (text: string, x: number) => drawn.push([text, x]),
    } as unknown as CanvasRenderingContext2D;
    new HUDRenderer().draw(ctx, new HUDSystem(), { list: [] } as unknown as UnitFrameStore, null, 61, 'SUDDEN_DEATH');
    const notice = drawn.filter(([text]) => /SUDDEN DEATH|DAMAGE UP/.test(text));
    expect(notice.map(([, x]) => x)).toEqual([cssWidth / 2, cssWidth / 2]);
});
