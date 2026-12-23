// 驟死警告畫在畫面正中央：drawDebug 在已經乘過 DPR 的座標裡畫，畫布寬要除回去。
import { afterEach, expect, it, vi } from 'vitest';
import type { GameEngine } from '../engine/game';
import { TacticalRenderer } from '../engine/renderers/tactical';

afterEach(() => vi.unstubAllGlobals());

it.each([1, 2])('DPR %i：兩行字都在畫面寬的一半', (dpr) => {
    vi.stubGlobal('window', { devicePixelRatio: dpr });
    vi.spyOn(performance, 'now').mockReturnValue(0); // 閃爍的亮相
    const cssWidth = 800;
    const drawn: [string, number][] = [];
    const ctx = { canvas: { width: cssWidth * dpr }, fillText: (text: string, x: number) => drawn.push([text, x]) } as unknown as CanvasRenderingContext2D;
    new TacticalRenderer().drawDebug(ctx, 60, { battleTime: 61 } as unknown as GameEngine);
    const notice = drawn.filter(([text]) => /SUDDEN DEATH|DAMAGE UP/.test(text));
    expect(notice.map(([, x]) => x)).toEqual([cssWidth / 2, cssWidth / 2]);
});
