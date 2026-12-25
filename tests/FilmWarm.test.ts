import { describe, it, expect, vi, afterEach } from 'vitest';
import { VFX_FILMS } from '../data/vfx/parts/filmManifest';
import { filmSource } from '../engine/renderers/vfxparts/FilmSheets';
import { createVFXPartStore, partFrameCount, warmFilms } from '../engine/renderers/vfxparts/VFXPartStore';

// 單位出場就解碼它的小招連續圖：第一次施放命中那一刻（+0.02 s）就要有影格，不能等施放時才開始解碼。
const surface = (w: number, h: number) => ({
    canvas: { width: w, height: h } as HTMLCanvasElement,
    ctx: new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as CanvasRenderingContext2D,
});

afterEach(() => vi.unstubAllGlobals());

describe('warmFilms', () => {
    it('出場時暖機後，第一次取用就是完整影格而不是 1×1 空白', async () => {
        const id = 'fx_active_blue_radiant_burst';
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob() })));
        vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ ...filmSource(id), close() {} })));
        const store = createVFXPartStore(surface, () => 0);
        warmFilms([id], store);
        await new Promise((r) => setTimeout(r, 20));
        const sprite = store.get({ kind: 'film', film: id });
        expect(partFrameCount(sprite)).toBe(VFX_FILMS[id].frames);
        expect(sprite.frames[0].width).toBeGreaterThan(1);
    });
});
