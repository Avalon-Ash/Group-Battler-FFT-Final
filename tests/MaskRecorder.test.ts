import { describe, expect, it } from 'vitest';
import { convexPlanes, MaskBlend, maskBlendOf, PLANE_FLOATS } from '../engine/renderers/lighting/MaskRecorder';

// MaskRecorder（ADR 0034）：記錄畫布把裁切換成半平面、把 Canvas 2D 的混合換成三種 alpha 規則。
// 記不下來的（凹多邊形、其他混合）要回報，不可默默照畫。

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

describe('maskBlendOf', () => {
    it('lighter＝相加、destination-out＝挖洞、source-over 與 blend mode＝a + d(1 − a)、其他記不下來', () => {
        expect(maskBlendOf('lighter')).toBe(MaskBlend.ADD);
        expect(maskBlendOf('destination-out')).toBe(MaskBlend.OUT);
        for (const op of ['source-over', 'screen', 'multiply', 'overlay']) expect(maskBlendOf(op)).toBe(MaskBlend.OVER);
        for (const op of ['copy', 'source-in', 'destination-in', 'xor', 'destination-over']) expect(maskBlendOf(op)).toBeNull();
    });
});

// 記錄畫布本身：假 context 只追蹤變換與狀態（原生的 save／restore／getTransform），其餘方法由 MaskRecorder 換掉
interface M { a: number; b: number; c: number; d: number; e: number; f: number }
function fakeCtx() {
    let m: M = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const stack: { m: M; alpha: number; op: string }[] = [];
    const ctx = {
        globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)',
        shadowOffsetX: 0, shadowOffsetY: 0,
        fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', miterLimit: 10,
        dash: [] as number[],
        getLineDash: (): number[] => ctx.dash,
        setLineDash: (d: number[]): void => { ctx.dash = d; },
        // 純色來源圖在 MaskRecorder 換掉方法之前畫（假 context 共用同一個物件）
        fillRect() { /* 純色來源圖 */ },
        setTransform(a: number, b: number, c: number, d: number, e: number, f: number) { m = { a, b, c, d, e, f }; },
        getTransform: () => ({ ...m }),
        translate(x: number, y: number) { m = { ...m, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f }; },
        save() { stack.push({ m, alpha: ctx.globalAlpha, op: ctx.globalCompositeOperation }); },
        restore() { const s = stack.pop(); if (s) { m = s.m; ctx.globalAlpha = s.alpha; ctx.globalCompositeOperation = s.op; } },
    };
    return ctx;
}

describe('MaskRecorder', () => {
    it('drawImage 記下變換、不透明度、混合與裁切；save／restore 收回裁切；非 drawImage 的繪製計數不畫', async () => {
        const fake = fakeCtx();
        const realDocument = (globalThis as { document?: unknown }).document;
        (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => fake }) };
        try {
            const { MaskRecorder, NO_CLIP } = await import('../engine/renderers/lighting/MaskRecorder');
            const rec = new MaskRecorder();
            const img = { width: 8, height: 8 } as unknown as CanvasImageSource;
            const c = rec.begin({ a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 } as DOMMatrixReadOnly, 0.5, 'destination-out');
            c.save();
            c.translate(1, 1);
            c.beginPath();
            c.rect(0, 0, 4, 4);
            c.clip();
            c.globalCompositeOperation = 'lighter';
            c.drawImage(img, 0, 0, 4, 4);
            c.restore();
            c.drawImage(img, 1, 2, 3, 4, 5, 6, 7, 8);
            c.fillRect(0, 0, 1, 1);
            expect(rec.end()).toBe(2);
            const a = rec.at(0), b = rec.at(1);
            expect([a.e, a.f, a.alpha, a.blend]).toEqual([12, 22, 0.5, MaskBlend.ADD]);
            expect(rec.isWhole(a)).toBe(true);
            expect(a.clip).not.toBe(NO_CLIP);
            const p = rec.clipPlanes(a.clip);
            expect(p.count).toBe(4);
            // 裁切在裝置像素：(12, 22)～(20, 30)
            const at = (x: number, y: number) => [0, 1, 2, 3].every(i => p.planes[p.start + i * 3] * x + p.planes[p.start + i * 3 + 1] * y + p.planes[p.start + i * 3 + 2] >= 0);
            expect(at(16, 26)).toBe(true);
            expect(at(21, 26)).toBe(false);
            expect([b.sx, b.sy, b.sw, b.sh, b.dx, b.dy, b.dw, b.dh, b.blend, b.clip]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, MaskBlend.OUT, NO_CLIP]);
            expect(rec.stats.nonBlit).toBe(1);
            // 變換照 Canvas 2D 的定義累積（記錄畫布自己算，不讀原生 getTransform）：scale、rotate、setTransform
            const T = (fn: () => void): number[] => {
                rec.begin({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrixReadOnly, 1, 'source-over');
                fn();
                c.drawImage(img, 0, 0, 1, 1);
                rec.end();
                const r = rec.at(0);
                return [r.a, r.b, r.c, r.d, r.e, r.f].map(v => Math.round(v * 1e6) / 1e6 + 0);
            };
            expect(T(() => { c.translate(3, 4); c.scale(2, 3); c.translate(1, 1); })).toEqual([2, 0, 0, 3, 5, 7]);
            expect(T(() => { c.rotate(Math.PI / 2); c.translate(1, 0); })).toEqual([0, 1, -1, 0, 0, 1]);
            expect(T(() => { c.save(); c.scale(5, 5); c.restore(); c.translate(1, 2); })).toEqual([1, 0, 0, 1, 1, 2]);
            expect(T(() => { c.translate(9, 9); c.setTransform(2, 0, 0, 2, 10, 20); c.transform(1, 0, 0, 1, 3, 4); })).toEqual([2, 0, 0, 2, 16, 28]);
            expect(T(() => { c.translate(9, 9); c.resetTransform(); })).toEqual([1, 0, 0, 1, 0, 0]);
            // 曲線裁切記不下來
            c.beginPath();
            (c as unknown as { arc: () => void }).arc();
            c.clip();
            expect(rec.stats.badClip).toBe(1);
        } finally {
            (globalThis as { document?: unknown }).document = realDocument;
        }
    });

    it('玩法標示（S3）：純色凸多邊形 fill、封閉凸多邊形 stroke、三參數 drawImage 都記得下來；漸層與開放路徑計數不畫', async () => {
        const fake = fakeCtx();
        const realDocument = (globalThis as { document?: unknown }).document;
        (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => fake }) };
        try {
            const { MaskRecorder, NO_CLIP, MAX_CLIP_PLANES } = await import('../engine/renderers/lighting/MaskRecorder');
            const rec = new MaskRecorder();
            const img = { width: 8, height: 8 } as unknown as CanvasImageSource;
            const planesAt = (clip: number) => {
                const p = rec.clipPlanes(clip);
                return (x: number, y: number) => {
                    let cov = 1;
                    for (let i = 0; i < p.count; i++) {
                        const o = p.start + i * 3;
                        cov = Math.min(cov, p.planes[o] * x + p.planes[o + 1] * y + p.planes[o + 2]);
                    }
                    return cov;
                };
            };
            // fill：變換 ×2，正方形 (1,1)～(3,3) → 裝置 (2,2)～(6,6)；alpha＝globalAlpha × 顏色 alpha
            const c = rec.begin({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 } as DOMMatrixReadOnly, 0.5, 'source-over');
            c.fillStyle = 'rgba(10, 20, 30, 0.4)';
            c.beginPath(); c.moveTo(1, 1); c.lineTo(3, 1); c.lineTo(3, 3); c.lineTo(1, 3); c.closePath();
            c.fill();
            // 漸層、開放路徑的描邊記不下來
            (c as unknown as { fillStyle: unknown }).fillStyle = {};
            c.fill();
            c.strokeStyle = '#ffffff';
            c.beginPath(); c.moveTo(1, 1); c.lineTo(3, 1); c.lineTo(3, 3);
            c.stroke();
            expect(rec.stats.nonBlit).toBe(2);
            expect(rec.end()).toBe(1);
            const f = rec.at(0);
            expect(f.alpha).toBeCloseTo(0.2);
            expect([f.a, f.b, f.c, f.d, f.e, f.f]).toEqual([1, 0, 0, 1, 0, 0]);
            expect(f.dx).toBeLessThan(2); expect(f.dx + f.dw).toBeGreaterThan(6);
            const inF = planesAt(f.clip);
            expect(inF(4, 4)).toBeGreaterThan(0);
            expect(inF(7, 4)).toBeLessThan(0);

            // stroke：正方形 (0,0)～(10,10)、線寬 2 → 4 塊梯形；邊上的點在恰好一塊裡面，正中央與線外都不在
            const s = rec.begin({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrixReadOnly, 1, 'source-over');
            s.strokeStyle = '#ffffff';
            s.lineWidth = 2;
            s.beginPath(); s.moveTo(0, 0); s.lineTo(10, 0); s.lineTo(10, 10); s.lineTo(0, 10); s.closePath();
            s.stroke();
            expect(rec.end()).toBe(4);
            const pieces = [0, 1, 2, 3].map(i => planesAt(rec.at(i).clip));
            const hits = (x: number, y: number) => pieces.filter(p => p(x, y) > 0).length;
            expect(hits(5, 0.5)).toBe(1);
            expect(hits(10.5, 5)).toBe(1);
            expect(hits(0.3, 0.6)).toBe(1);
            expect(hits(5, 5)).toBe(0);
            expect(hits(5, -1.5)).toBe(0);

            // 三參數 drawImage＝原尺寸；矩形裁切 4 ＋ 八邊形填色 8 ＝ MAX_CLIP_PLANES 以內
            const d = rec.begin({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrixReadOnly, 1, 'destination-out');
            d.drawImage(img, 3, 4);
            d.save();
            d.beginPath(); d.rect(0, 0, 10, 10); d.clip();
            d.beginPath();
            for (let i = 0; i < 8; i++) d.lineTo(5 + 4 * Math.cos(i * Math.PI / 4), 5 + 4 * Math.sin(i * Math.PI / 4));
            d.closePath();
            d.fill();
            d.restore();
            expect(rec.end()).toBe(2);
            expect(rec.isNatural(rec.at(0))).toBe(true);
            expect([rec.at(0).dx, rec.at(0).dy, rec.at(1).blend]).toEqual([3, 4, MaskBlend.OUT]);
            expect(rec.at(1).clip).not.toBe(NO_CLIP);
            expect(rec.clipPlanes(rec.at(1).clip).count).toBe(12);
            expect(MAX_CLIP_PLANES).toBeGreaterThanOrEqual(12);
        } finally {
            (globalThis as { document?: unknown }).document = realDocument;
        }
    });

    it('原生 save 累積到上限就在 begin 清空記錄畫布（沒人顯示的畫布會一直累積指令）；清空後照常記錄', async () => {
        const fake = fakeCtx();
        let pending = 0, most = 0, resets = 0;
        const nativeSave = fake.save;
        fake.save = () => { most = Math.max(most, ++pending); nativeSave(); };
        const canvas = { getContext: () => fake, height: 1, get width() { return 1; }, set width(_w: number) { if (pending > 0) resets++; pending = 0; } };
        const realDocument = (globalThis as { document?: unknown }).document;
        (globalThis as { document?: unknown }).document = { createElement: () => canvas };
        try {
            const { MaskRecorder, MAX_PENDING_NATIVE_SAVES } = await import('../engine/renderers/lighting/MaskRecorder');
            const rec = new MaskRecorder();
            const img = { width: 8, height: 8 } as unknown as CanvasImageSource;
            const SAVES = 100;
            for (let n = 0; n < MAX_PENDING_NATIVE_SAVES * 3; n += SAVES) {
                const c = rec.begin({ a: 1, b: 0, c: 0, d: 1, e: 7, f: 0 } as DOMMatrixReadOnly, 0.5, 'lighter');
                for (let i = 0; i < SAVES; i++) { c.save(); c.translate(1, 0); c.restore(); }
                c.drawImage(img, 0, 0);
                expect(rec.end()).toBe(1);
                expect([rec.at(0).e, rec.at(0).alpha, rec.at(0).blend]).toEqual([7, 0.5, MaskBlend.ADD]);
            }
            expect(resets).toBeGreaterThanOrEqual(2);
            expect(most).toBeLessThan(MAX_PENDING_NATIVE_SAVES + SAVES);
        } finally {
            (globalThis as { document?: unknown }).document = realDocument;
        }
    });

    it('begin 從預設的描邊狀態開始，不沿用上一次記錄留下的', async () => {
        const fake = fakeCtx();
        const realDocument = (globalThis as { document?: unknown }).document;
        (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => fake }) };
        try {
            const { MaskRecorder } = await import('../engine/renderers/lighting/MaskRecorder');
            const rec = new MaskRecorder();
            const base = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrixReadOnly;
            const c = rec.begin(base, 1, 'source-over');
            c.lineWidth = 9; c.lineJoin = 'round'; c.miterLimit = 2; c.setLineDash([3, 4]);
            rec.end();
            const d = rec.begin(base, 1, 'source-over');
            expect([d.lineWidth, d.lineJoin, d.miterLimit, d.getLineDash()]).toEqual([1, 'miter', 10, []]);
        } finally {
            (globalThis as { document?: unknown }).document = realDocument;
        }
    });
});
