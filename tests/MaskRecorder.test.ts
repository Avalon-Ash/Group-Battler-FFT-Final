import { describe, expect, it, vi } from 'vitest';
import { convexPlanes, MAX_CLIP_PLANES, MaskRecorder, NO_FLOOR } from '../engine/renderers/bridge/MaskRecorder';
import {
    BRIDGE_PLANE_FLOATS as PLANE_FLOATS, BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, type BridgeQuad,
} from '../engine/renderers/bridge/BridgeFrame';
import { planeMark, UNMARKED_PLANE } from '../engine/renderers/bridge/PlaneMark';

// MaskRecorder（ADR 0040、0079）：長得像 Canvas 2D 的畫筆，每一筆直接寫成 BridgeFrame 的四邊形。
// 記不下來的（凹多邊形、曲線、其他混合）要計數，不可默默照畫。node 沒有畫布：純色來源圖與認顏色用的 context 給假的。
vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...await original<typeof import('../engine/graphics/CanvasUtils')>(),
    createRawCanvas: () => { const ctx = { fillStyle: '', fillRect() { /* 純色來源圖 */ } }; return { width: 4, height: 4, getContext: () => ctx }; },
}));

const inside = (pl: Float32Array, n: number, x: number, y: number): boolean => {
    for (let i = 0; i < n; i++) {
        const o = i * PLANE_FLOATS;
        if (pl[o] * x + pl[o + 1] * y + pl[o + 2] < 0) return false;
    }
    return true;
};

describe('convexPlanes', () => {
    it('矩形（兩種方向）→ 4 個單位法向量的半平面，裡外判斷正確', () => {
        for (const pts of [[0, 0, 10, 0, 10, 5, 0, 5], [0, 0, 0, 5, 10, 5, 10, 0]]) {
            const out = new Float32Array(4 * PLANE_FLOATS);
            expect(convexPlanes(pts, 4, out, 0)).toBe(4);
            for (let i = 0; i < 4; i++) expect(Math.hypot(out[i * 3], out[i * 3 + 1])).toBeCloseTo(1);
            expect(inside(out, 4, 5, 2)).toBe(true);
            expect(inside(out, 4, 11, 2)).toBe(false);
            expect(inside(out, 4, 5, -1)).toBe(false);
            // 距離＝裝置像素：離右邊 2 px
            const right = [0, 1, 2, 3].map(i => out[i * 3] * 8 + out[i * 3 + 1] * 2 + out[i * 3 + 2]);
            expect(Math.min(...right)).toBeCloseTo(2);
        }
    });

    it('重複點不寫成半平面；凹多邊形與退化的回 −1', () => {
        const out = new Float32Array(8 * PLANE_FLOATS);
        expect(convexPlanes([0, 0, 10, 0, 10, 0, 10, 5, 0, 5], 5, out, 0)).toBe(4);
        expect(convexPlanes([0, 0, 10, 0, 5, 2, 10, 5, 0, 5], 5, out, 0)).toBe(-1);
        expect(convexPlanes([0, 0, 5, 0, 10, 0], 3, out, 0)).toBe(-1);
        expect(convexPlanes([0, 0, 1, 1], 2, out, 0)).toBe(-1);
    });
});

const img = { width: 8, height: 6 } as unknown as CanvasImageSource;
const GROUND_Y = 11, UPRIGHT_Y = 22;

/** 用一支畫筆畫一段，回寫出來的紀錄 */
function draw(paint: (c: CanvasRenderingContext2D) => void, opts: { segment?: BridgeSegment; floor?: number; blend?: GlobalCompositeOperation; override?: BridgeQuad['blend'] } = {}): BridgeFrame {
    const out = new BridgeFrame();
    paint(new MaskRecorder().begin(out, opts.segment ?? BridgeSegment.VFX, opts.floor ?? NO_FLOOR, GROUND_Y, UPRIGHT_Y, null, opts.blend, opts.override));
    return out;
}
const geometry = (q: BridgeQuad): number[] => [q.ox, q.oy, q.ux, q.uy, q.vx, q.vy].map(v => Math.round(v * 1e6) / 1e6 + 0);
/** 這一點到那一筆裁切的最小帶號距離（> 0＝在裡面） */
function depthIn(f: BridgeFrame, q: BridgeQuad, x: number, y: number): number {
    const c = f.clipAt(q.clip);
    let min = Infinity;
    for (let i = 0; i < c.count; i++) {
        const o = c.start + i * PLANE_FLOATS;
        min = Math.min(min, c.planes[o] * x + c.planes[o + 1] * y + c.planes[o + 2]);
    }
    return min;
}
const square = (c: CanvasRenderingContext2D, a: number, b: number): void => {
    c.beginPath(); c.moveTo(a, a); c.lineTo(b, a); c.lineTo(b, b); c.lineTo(a, b); c.closePath();
};

describe('MaskRecorder', () => {
    it('drawImage 的三種寫法都直接寫成四邊形：來源矩形、變換後的平行四邊形、不透明度、混合、段', () => {
        const f = draw((c) => {
            c.setTransform(2, 0, 0, 2, 10, 20);
            c.globalAlpha = 0.5;
            c.drawImage(img, 3, 4);
            c.globalCompositeOperation = 'lighter';
            c.drawImage(img, 0, 0, 4, 5);
            c.globalCompositeOperation = 'screen';
            c.drawImage(img, 1, 2, 3, 4, 5, 6, 7, 9);
        }, { segment: BridgeSegment.PROJECTILE });
        expect(f.count).toBe(3);
        const [a, b, c] = [f.at(0), f.at(1), f.at(2)];
        expect([a, b, c].map(geometry)).toEqual([[16, 28, 16, 0, 0, 12], [10, 20, 8, 0, 0, 10], [20, 32, 14, 0, 0, 18]]);
        expect([a.sx, a.sy, a.sw, a.sh]).toEqual([0, 0, 8, 6]);
        expect([c.sx, c.sy, c.sw, c.sh]).toEqual([1, 2, 3, 4]);
        expect([a.blend, b.blend, c.blend]).toEqual([BridgeBlend.OVER, BridgeBlend.ADD, BridgeBlend.SCREEN]);
        for (const q of [a, b, c]) {
            expect([q.imageW, q.imageH, q.alpha, q.r, q.g, q.b, q.clip, q.segment]).toEqual([8, 6, 0.5, 1, 1, 1, NO_BRIDGE_CLIP, BridgeSegment.PROJECTILE]);
        }
    });

    it('變換照 Canvas 2D 的定義累積：scale、rotate、transform、setTransform、save／restore', () => {
        const T = (fn: (c: CanvasRenderingContext2D) => void): number[] => geometry(draw((c) => { fn(c); c.drawImage(img, 0, 0, 1, 1); }).at(0));
        expect(T((c) => { c.translate(3, 4); c.scale(2, 3); c.translate(1, 1); })).toEqual([5, 7, 2, 0, 0, 3]);
        expect(T((c) => { c.rotate(Math.PI / 2); c.translate(1, 0); })).toEqual([0, 1, 0, 1, -1, 0]);
        expect(T((c) => { c.save(); c.scale(5, 5); c.restore(); c.translate(1, 2); })).toEqual([1, 2, 1, 0, 0, 1]);
        expect(T((c) => { c.translate(9, 9); c.setTransform(2, 0, 0, 2, 10, 20); c.transform(1, 0, 0, 1, 3, 4); })).toEqual([16, 28, 2, 0, 0, 2]);
        expect(T((c) => { c.translate(9, 9); c.resetTransform(); })).toEqual([0, 0, 1, 0, 0, 1]);
        expect(T((c) => { c.restore(); c.translate(1, 1); })).toEqual([1, 1, 1, 0, 0, 1]);
    });

    it('狀態照 Canvas 2D 的規則：globalAlpha 範圍外的值忽略；save／restore 收回樣式與裁切；begin 從預設開始', () => {
        const f = draw((c) => {
            c.globalAlpha = 0.5;
            c.globalAlpha = 1.4; c.globalAlpha = -1; c.globalAlpha = Number.NaN;
            c.drawImage(img, 0, 0);
            c.save();
            square(c, 0, 4); c.clip();
            c.globalAlpha = 0.25; c.globalCompositeOperation = 'lighter';
            c.drawImage(img, 0, 0);
            c.restore();
            c.drawImage(img, 0, 0);
            c.globalAlpha = 0;
            c.drawImage(img, 0, 0);
        });
        expect(f.count).toBe(3);
        expect([0, 1, 2].map(i => [f.at(i).alpha, f.at(i).blend, f.at(i).clip !== NO_BRIDGE_CLIP])).toEqual([
            [0.5, BridgeBlend.OVER, false], [0.25, BridgeBlend.ADD, true], [0.5, BridgeBlend.OVER, false],
        ]);
        const rec = new MaskRecorder();
        const c = rec.begin(new BridgeFrame(), BridgeSegment.VFX, NO_FLOOR, 0, 0, null);
        c.lineWidth = 9; c.lineJoin = 'round'; c.miterLimit = 2; c.setLineDash([3, 4]); c.globalAlpha = 0.1; c.translate(5, 5); c.save();
        const next = new BridgeFrame();
        const d = rec.begin(next, BridgeSegment.VFX, NO_FLOOR, 0, 0, null, 'lighter');
        expect([d.lineWidth, d.lineJoin, d.miterLimit, d.getLineDash(), d.globalAlpha]).toEqual([1, 'miter', 10, [], 1]);
        d.drawImage(img, 0, 0);
        expect([next.at(0).ox, next.at(0).blend]).toEqual([0, BridgeBlend.ADD]);
    });

    it('裁切寫成半平面：同一個裁切共用一份，沒用到的不寫進紀錄', () => {
        const f = draw((c) => {
            c.save(); square(c, 50, 60); c.clip(); c.restore();
            c.translate(10, 20);
            c.beginPath(); c.rect(0, 0, 8, 8); c.clip();
            c.drawImage(img, 0, 0);
            c.drawImage(img, 1, 1);
        });
        expect([f.at(0).clip, f.at(1).clip]).toEqual([0, 0]);
        expect(f.clipCountOf(0)).toBe(4);
        expect(depthIn(f, f.at(0), 14, 24)).toBeCloseTo(4);
        expect(depthIn(f, f.at(0), 19, 24)).toBeCloseTo(-1);
    });

    it('平面：drawPart 標的優先，沒標的吃那一段的預設；單位身上的貼地零件畫多高水平面就多高', () => {
        const mark = (plane: number, segment: BridgeSegment, floor?: number): number[] => {
            planeMark.current = plane;
            const q = draw((c) => c.drawImage(img, 0, 90, 8, 10), { segment, floor }).at(0);
            planeMark.current = UNMARKED_PLANE;
            return [q.plane, q.planeY];
        };
        expect(mark(UNMARKED_PLANE, BridgeSegment.VFX)).toEqual([BridgePlane.UPRIGHT, UPRIGHT_Y]);
        expect(mark(UNMARKED_PLANE, BridgeSegment.PEDESTAL)).toEqual([BridgePlane.GROUND, GROUND_Y]);
        expect(mark(BridgePlane.GROUND, BridgeSegment.VFX)).toEqual([BridgePlane.GROUND, GROUND_Y]);
        // 四邊形中心在繪製 Y＝95；腳底在 100 → 高 5
        expect(mark(BridgePlane.GROUND, BridgeSegment.STATUS, 100)).toEqual([BridgePlane.GROUND, GROUND_Y + 5]);
        expect(mark(BridgePlane.GROUND, BridgeSegment.STATUS, 80)).toEqual([BridgePlane.GROUND, GROUND_Y]);
    });

    it('純色凸多邊形 fill：純白來源圖貼在外框、裁成那個多邊形，顏色與它自己的不透明度分開記', () => {
        const f = draw((c) => {
            c.scale(2, 2);
            c.globalAlpha = 0.5;
            c.fillStyle = 'rgba(10, 20, 30, 0.4)';
            square(c, 1, 3);
            c.fill();
        });
        const q = f.at(0);
        expect(q.alpha).toBeCloseTo(0.2);
        expect([q.r, q.g, q.b].map(v => Math.round(v * 255))).toEqual([10, 20, 30]);
        expect(q.ox).toBeLessThan(2); expect(q.ox + q.ux).toBeGreaterThan(6);
        expect(depthIn(f, q, 4, 4)).toBeGreaterThan(0);
        expect(depthIn(f, q, 7, 4)).toBeLessThan(0);
    });

    it('封閉凸多邊形 stroke：每條邊一塊梯形，線上的點恰好在一塊裡，正中央與線外都不在', () => {
        const f = draw((c) => { c.strokeStyle = '#ffffff'; c.lineWidth = 2; square(c, 0, 10); c.stroke(); });
        expect(f.count).toBe(4);
        const hits = (x: number, y: number): number => [0, 1, 2, 3].filter(i => depthIn(f, f.at(i), x, y) > 0).length;
        for (const [x, y] of [[5, 0.5], [10.5, 5], [0.3, 0.6]]) expect(hits(x, y)).toBe(1);
        expect(hits(5, 5)).toBe(0);
        expect(hits(5, -1.5)).toBe(0);
    });

    it('矩形裁切 4 ＋ 八邊形填色 8 在 MAX_CLIP_PLANES 以內', () => {
        const f = draw((c) => {
            c.beginPath(); c.rect(0, 0, 10, 10); c.clip();
            c.beginPath();
            for (let i = 0; i < 8; i++) c.lineTo(5 + 4 * Math.cos(i * Math.PI / 4), 5 + 4 * Math.sin(i * Math.PI / 4));
            c.closePath();
            c.fill();
        });
        expect(f.clipCountOf(f.at(0).clip)).toBe(MAX_CLIP_PLANES);
    });

    it('成員混合蓋過每一筆自己的混合', () => {
        const f = draw((c) => { c.drawImage(img, 0, 0); c.globalCompositeOperation = 'lighter'; c.drawImage(img, 0, 0); }, { blend: 'screen', override: BridgeBlend.SCREEN });
        expect([f.at(0).blend, f.at(1).blend]).toEqual([BridgeBlend.SCREEN, BridgeBlend.SCREEN]);
    });

    it('記不下來的計數、不畫：文字、漸層、開放路徑、曲線、凹多邊形、其他混合、濾鏡；沒有尺寸的圖略過', () => {
        const stats = (paint: (c: CanvasRenderingContext2D) => void): number[] => {
            const f = draw(paint);
            return [f.count, f.stats.nonBlit, f.stats.badClip, f.stats.badBlend, f.stats.badState];
        };
        expect(stats((c) => { c.fillRect(0, 0, 1, 1); c.fillText('a', 0, 0); })).toEqual([0, 2, 0, 0, 0]);
        expect(stats((c) => { (c as { fillStyle: unknown }).fillStyle = {}; square(c, 0, 4); c.fill(); })).toEqual([0, 1, 0, 0, 0]);
        expect(stats((c) => { c.beginPath(); c.moveTo(1, 1); c.lineTo(3, 1); c.lineTo(3, 3); c.stroke(); })).toEqual([0, 1, 0, 0, 0]);
        expect(stats((c) => { c.beginPath(); c.arc(0, 0, 5, 0, 1); c.clip(); })).toEqual([0, 0, 1, 0, 0]);
        expect(stats((c) => { c.beginPath(); for (const [x, y] of [[0, 0], [10, 0], [5, 2], [10, 5], [0, 5]]) c.lineTo(x, y); c.fill(); })).toEqual([0, 0, 1, 0, 0]);
        expect(stats((c) => { c.globalCompositeOperation = 'multiply'; c.drawImage(img, 0, 0); })).toEqual([0, 0, 0, 1, 0]);
        expect(stats((c) => { c.filter = 'blur(2px)'; c.drawImage(img, 0, 0); })).toEqual([1, 0, 0, 0, 1]);
        expect(stats((c) => c.drawImage({ width: 0, height: 0 } as unknown as CanvasImageSource, 0, 0))).toEqual([0, 0, 0, 0, 0]);
    });
});
