import { describe, expect, it } from 'vitest';
import { R3D_BRIDGE } from '../constants/render3d';
import { BOX_SIZE, BridgeOrder } from '../engine/render3d/bridge/BridgeOrder';
import { BridgeBlend, BridgeFrame, BridgeSegment, type BridgeBlendKind } from '../engine/renderers/bridge/BridgeFrame';

const image = (id: number) => ({ id, width: 8, height: 8 }) as unknown as CanvasImageSource;
type Item = { image: CanvasImageSource; blend: BridgeBlendKind; box: [number, number, number, number]; segment?: number };

function arrange(items: Item[]) {
    const frame = new BridgeFrame();
    const boxes = new Float64Array(items.length * BOX_SIZE);
    items.forEach((it, i) => {
        Object.assign(frame.next(it.image), { blend: it.blend, segment: it.segment ?? BridgeSegment.VFX });
        boxes.set(it.box, i * BOX_SIZE);
    });
    const order = new Uint32Array(items.length);
    new BridgeOrder().arrange(frame, items.length, boxes, order);
    return Array.from(order);
}
/** 真的有像素疊到（寬或高是 0 的不畫任何像素） */
const drawn = (a: Item) => a.box[2] > a.box[0] && a.box[3] > a.box[1];
const touches = (a: Item, b: Item) => drawn(a) && drawn(b) && a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3];
/** 照這個先後畫要切幾批：混合方式換了，或一批超過 BATCH_TEXTURES 張圖 */
const batches = (items: Item[], order: number[]) => {
    let n = 0, screen: boolean | null = null;
    const images = new Set<CanvasImageSource>();
    for (const i of order) {
        const s = items[i].blend === BridgeBlend.SCREEN;
        if (s !== screen || (!images.has(items[i].image) && images.size === R3D_BRIDGE.BATCH_TEXTURES)) { n++; images.clear(); screen = s; }
        images.add(items[i].image);
    }
    return n;
};

describe('BridgeOrder：不影響畫面才對調先後', () => {
    it('隨機的一幀：每筆恰好畫一次；互相蓋到的（除非兩筆都是 screen）先後不變；批數大減', () => {
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const pool = Array.from({ length: 40 }, (_, i) => image(i));
        const kinds = [BridgeBlend.OVER, BridgeBlend.ADD, BridgeBlend.SCREEN];
        // 範圍比遮罩一輪（1280 × 768）大，負座標、零面積、整片大圖都有
        const items: Item[] = Array.from({ length: 1500 }, () => {
            const x = rnd() * 3000 - 1500, y = rnd() * 2000 - 1000, big = rnd() < 0.01 ? 1500 : 1;
            return { image: pool[Math.floor(rnd() * pool.length)], blend: kinds[Math.floor(rnd() * 3)], box: [x, y, x + rnd() * 50 * big, y + (rnd() < 0.05 ? 0 : rnd() * 40 * big)] };
        });
        const order = arrange(items);
        expect([...order].sort((a, b) => a - b)).toEqual(items.map((_, i) => i));
        const at = new Array<number>(items.length);
        order.forEach((i, k) => { at[i] = k; });
        let checked = 0;
        for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
            if (!touches(items[i], items[j]) || (items[i].blend === BridgeBlend.SCREEN && items[j].blend === BridgeBlend.SCREEN)) continue;
            checked++;
            if (at[i] > at[j]) throw new Error(`${i} 與 ${j} 互相蓋到卻對調了`);
        }
        expect(checked).toBeGreaterThan(500);
        expect(batches(items, order)).toBeLessThan(batches(items, items.map((_, i) => i)) / 5);
    });

    it('寫深度的障礙物自成一批；蓋到它的不越過它', () => {
        const a = image(1);
        const items: Item[] = [
            { image: a, blend: BridgeBlend.OVER, box: [0, 0, 20, 20] },
            { image: a, blend: BridgeBlend.OVER, box: [10, 10, 30, 30], segment: BridgeSegment.OBSTACLE },
            { image: a, blend: BridgeBlend.OVER, box: [15, 15, 25, 25] },
            { image: a, blend: BridgeBlend.OVER, box: [200, 0, 220, 20] },
        ];
        const order = arrange(items);
        expect(order.filter((i) => i < 3)).toEqual([0, 1, 2]);
        // 沒蓋到的那筆併進現成的一批，不多開
        expect(Math.abs(order.indexOf(3) - order.indexOf(2))).toBe(1);
    });
});
