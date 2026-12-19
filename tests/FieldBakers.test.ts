import { describe, it, expect } from 'vitest';
import { bakeFlameField, bakeWave, fieldNoise, hexRoundDistance } from '../engine/renderers/vfxparts/FieldBakers';
import { partBounds, type PartSpec } from '../engine/renderers/vfxparts/PartSpec';
import { VFX_RAMPS } from '../data/vfx/parts/vfxPalette';

type Img = { width: number; height: number; data: Uint8ClampedArray };
function capture(draw: (ctx: CanvasRenderingContext2D) => void): Img {
    let img: Img | null = null;
    draw({
        createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (i: Img) => { img = i; },
    } as unknown as CanvasRenderingContext2D);
    return img!;
}

describe('雜訊場零件', () => {
    it('雜訊在 0 與 1 之間，週期 1 無縫', () => {
        for (let i = 0; i < 40; i++) {
            const u = i * 0.137, v = i * 0.071, n = fieldNoise(u, v);
            expect(n).toBeGreaterThanOrEqual(0);
            expect(n).toBeLessThanOrEqual(1);
            expect(fieldNoise(u + 1, v - 1)).toBeCloseTo(n, 4);
        }
    });

    it('六角距離：頂點與邊中點都在 1，圓化後往圓靠', () => {
        const mid = Math.sqrt(3) / 2;
        expect(hexRoundDistance(1, 0, 0)).toBeCloseTo(1);
        expect(hexRoundDistance(0, mid, 0)).toBeCloseTo(1);
        expect(hexRoundDistance(0, mid, 1)).toBeCloseTo(mid);
    });

    it('衝擊波：前緣最亮、中心全空、外框邊緣沒有被裁到', () => {
        const spec = { kind: 'wave', radius: 48, ramp: 'LION_HOLY', roughness: 0, seed: 0 } as const;
        const img = capture((ctx) => bakeWave(ctx, spec, VFX_RAMPS.LION_HOLY, 1));
        const b = partBounds(spec as PartSpec);
        const alphaAt = (x: number, y: number) => img.data[(Math.floor(b.anchorY + y) * img.width + Math.floor(b.anchorX + x)) * 4 + 3];
        expect(alphaAt(0, 0)).toBe(0);
        expect(alphaAt(47, 0)).toBeGreaterThan(alphaAt(30, 0));
        expect(alphaAt(30, 0)).toBeGreaterThan(0);
        for (let x = 0; x < img.width; x++) expect(img.data[x * 4 + 3]).toBe(0);
    });

    it('火焰影格首尾無縫：phase 0 與 1 逐像素相同，中間不同', () => {
        const spec = { kind: 'flame', height: 32, ramp: 'ASH_FIRE', jagged: true } as const;
        const at = (phase: number) => capture((ctx) => bakeFlameField(ctx, spec, VFX_RAMPS.ASH_FIRE, phase, 1)).data;
        const a = at(0), z = at(1), m = at(0.5);
        let loop = 0, moved = 0;
        for (let i = 0; i < a.length; i++) { loop = Math.max(loop, Math.abs(a[i] - z[i])); moved = Math.max(moved, Math.abs(a[i] - m[i])); }
        expect(loop).toBeLessThanOrEqual(1);
        expect(moved).toBeGreaterThan(50);
    });
});
