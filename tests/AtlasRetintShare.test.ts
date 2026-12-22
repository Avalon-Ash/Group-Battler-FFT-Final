import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SpriteAtlasStore } from '../engine/renderers/units/SpriteAtlasStore';
import { variantKey } from '../data/units/factionTint';

/**
 * 換色變體共用原圖像素（docs/archive/plans/canvas-workset.md §6 P2）：同一基底還有別的換色變體在等時，原圖只讀回一次；
 * 寫進換色畫布的值要和每張各自讀回、就地換色的結果逐位元相同。用假畫布（逐像素的記憶體緩衝）在 node 裡比。
 */

const RGBA = 4;
/** 超過換色分段的列數（256），最後一段不滿 */
const W = 5, H = 600;
const BASE = 'BLUE:MAGE:MALE';
const HUES = [135, 285];

interface FakeImageData { width: number; height: number; data: Uint8ClampedArray }

function makeSource(): { width: number; height: number; pixels: Uint8ClampedArray } {
    const pixels = new Uint8ClampedArray(W * H * RGBA);
    for (let i = 0; i < pixels.length; i += RGBA) {
        const k = i / RGBA;
        // 藍色系、灰、皮膚與透明像素都有
        pixels[i] = (k * 37) % 256;
        pixels[i + 1] = (k * 59) % 256;
        pixels[i + 2] = 120 + (k * 13) % 136;
        pixels[i + 3] = k % 7 === 0 ? 0 : 255;
    }
    return { width: W, height: H, pixels };
}

/** 假畫布：willReadFrequently 的那張（換色畫布）記下來，之後讀它的緩衝 */
function installFakeCanvas() {
    const retinted: Uint8ClampedArray[] = [];
    let readPx = 0;
    vi.stubGlobal('ImageData', class {
        width: number; height: number; data: Uint8ClampedArray;
        constructor(w: number, h: number) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * RGBA); }
    });
    vi.stubGlobal('document', {
        createElement: () => {
            const canvas = { width: 0, height: 0, getContext: (_t: string, opts?: { willReadFrequently?: boolean }) => {
                const buf = new Uint8ClampedArray(canvas.width * canvas.height * RGBA);
                if (opts?.willReadFrequently) retinted.push(buf);
                const rowBytes = canvas.width * RGBA;
                return {
                    drawImage: (src: { pixels?: Uint8ClampedArray }, ...rest: number[]) => { if (src.pixels && rest.length === 2) buf.set(src.pixels); },
                    getImageData: (x: number, y: number, w: number, h: number): FakeImageData => {
                        readPx += w * h;
                        return { width: w, height: h, data: buf.slice(y * rowBytes, (y + h) * rowBytes) };
                    },
                    putImageData: (img: FakeImageData, dx: number, dy: number, _dX = 0, _dY = 0, _dW = img.width, dH = img.height) => {
                        buf.set(img.data.subarray(0, dH * rowBytes), dy * rowBytes);
                    },
                    fillRect: () => {},
                };
            } };
            return canvas;
        },
    });
    return { retinted, readPx: () => readPx };
}

describe('SpriteAtlasStore hue variants share the source read', () => {
    beforeEach(() => { vi.stubGlobal('window', undefined); });
    afterEach(() => { vi.unstubAllGlobals(); });

    const bakeBoth = (pending: boolean) => {
        const fake = installFakeCanvas();
        const store = new SpriteAtlasStore();
        const keys = HUES.map((h) => variantKey(BASE, h));
        for (let i = 0; i < HUES.length; i++) {
            store['wantedKeys'] = new Set(pending ? keys.slice(i) : []);
            const entry = store['bakeAtlas'](makeSource() as unknown as ImageBitmap, null, HUES[i], BASE);
            store['atlases'].set(keys[i], entry);
            store['pruneRetintSources']();
        }
        return { ...fake, kept: store['retintSources'].size };
    };

    it('reads the source once and writes the same pixels as reading per variant', () => {
        const solo = bakeBoth(false);
        const shared = bakeBoth(true);
        expect(solo.retinted).toHaveLength(2);
        expect(shared.retinted).toHaveLength(2);
        expect(solo.readPx()).toBe(2 * W * H);
        expect(shared.readPx()).toBe(W * H);
        for (let i = 0; i < HUES.length; i++) expect(shared.retinted[i]).toEqual(solo.retinted[i]);
        // 兩個換色版本確實不同（測得到換色）
        expect(solo.retinted[0]).not.toEqual(solo.retinted[1]);
        expect(shared.kept).toBe(0);
    });
});
