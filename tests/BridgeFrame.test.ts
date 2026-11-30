// 畫家橋的紀錄格式（engine/renderers/bridge/BridgeFrame，ADR 0039）：容器、裁切表、混合對應、每一段的預設平面，
// 以及 drawPart 的平面標記。記錄端（BridgeCapture）要瀏覽器的 2D 畫布，由 npm run r3d:capture-check 實跑驗。
import { describe, it, expect } from 'vitest';
import {
    BRIDGE_PLANE_FLOATS, BRIDGE_SEGMENT_PLANE, BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, bridgeBlendOf,
} from '../engine/renderers/bridge/BridgeFrame';
import { UNMARKED_PLANE, planeMark } from '../engine/renderers/bridge/PlaneMark';
import type { BridgeCapture } from '../engine/renderers/bridge/BridgeCapture';
import { drawPart, type PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';
import { ISO_SCALE_Y } from '../constants';

const image = {} as CanvasImageSource;

describe('BridgeFrame', () => {
    it('next 依序給紀錄、reset 之後重用同一批物件', () => {
        const frame = new BridgeFrame();
        const a = frame.next(image);
        const b = frame.next(image);
        expect(frame.count).toBe(2);
        expect(frame.at(0)).toBe(a);
        expect(frame.at(1)).toBe(b);
        expect(a.clip).toBe(NO_BRIDGE_CLIP);
        frame.stats.nonBlit = 3;
        frame.reset();
        expect(frame.count).toBe(0);
        expect(frame.stats).toEqual({ nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 });
        expect(frame.next(image)).toBe(a);
    });

    it('裁切表：加進去的半平面照原樣讀得回來，超過起始容量會長大', () => {
        const frame = new BridgeFrame();
        const first = frame.addClip([1, 0, -5, 0, 1, -7], 0, 2);
        const many = Float32Array.from({ length: 300 * BRIDGE_PLANE_FLOATS }, (_, i) => i);
        const second = frame.addClip(many, BRIDGE_PLANE_FLOATS, 299);
        expect(first).toBe(0);
        expect(second).toBe(1);
        const c0 = frame.clipAt(first);
        expect(c0.count).toBe(2);
        expect(Array.from(c0.planes.subarray(c0.start, c0.start + 2 * BRIDGE_PLANE_FLOATS))).toEqual([1, 0, -5, 0, 1, -7]);
        const c1 = frame.clipAt(second);
        expect(c1.count).toBe(299);
        expect(c1.planes[c1.start]).toBe(BRIDGE_PLANE_FLOATS);
        expect(c1.planes[c1.start + 299 * BRIDGE_PLANE_FLOATS - 1]).toBe(300 * BRIDGE_PLANE_FLOATS - 1);
        frame.reset();
        expect(frame.addClip([0, 1, 0], 0, 1)).toBe(0);
    });

    it('混合：只有 source-over、lighter、screen 有對應，其餘是 null（記不下來）', () => {
        expect(bridgeBlendOf('source-over')).toBe(BridgeBlend.OVER);
        expect(bridgeBlendOf('lighter')).toBe(BridgeBlend.ADD);
        expect(bridgeBlendOf('screen')).toBe(BridgeBlend.SCREEN);
        for (const op of ['multiply', 'overlay', 'soft-light', 'destination-out', 'xor']) expect(bridgeBlendOf(op), op).toBeNull();
    });

    it('每一段都有預設平面：地面上的段是 GROUND，其餘 UPRIGHT', () => {
        const ground = ['TILE_OVERLAY', 'OVERLAY', 'HAZARD', 'PEDESTAL', 'DRAPE'];
        // enum 的 entries 也有「數字 → 名字」那一半：只走「名字 → 數字」
        const named = Object.entries(BridgeSegment).filter((e): e is [string, BridgeSegment] => typeof e[1] === 'number');
        expect(named.length).toBe(Object.keys(BRIDGE_SEGMENT_PLANE).length);
        for (const [name, seg] of named) {
            expect(BRIDGE_SEGMENT_PLANE[seg], name).toBe(ground.includes(name) ? BridgePlane.GROUND : BridgePlane.UPRIGHT);
        }
    });
});

describe('drawPart 的平面標記（PlaneMark）', () => {
    /** 只記 drawImage 當下的標記與有沒有壓扁的假 context */
    function fakeCtx() {
        const seen: { mark: number; scaleY: number }[] = [];
        let scaleY = 1;
        const ctx = {
            canvas: {}, globalAlpha: 1, globalCompositeOperation: 'source-over',
            save() { /* 不需要 */ }, restore() { scaleY = 1; }, translate() { /* 不需要 */ }, rotate() { /* 不需要 */ },
            scale(_x: number, y: number) { scaleY *= y; },
            drawImage() { seen.push({ mark: planeMark.current, scaleY }); },
            getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
        };
        return { ctx: ctx as unknown as CanvasRenderingContext2D, seen };
    }
    const sprite: PartSprite = { frames: [{} as HTMLCanvasElement], width: 10, height: 10, anchorX: 5, anchorY: 5, blend: 'source-over', light: null, fps: 0, bytes: 400, key: 'k' };

    it('貼圖的那一刻標明平面，貼完清掉；ground 導出壓扁，scaleY 是直立拉長', () => {
        expect(planeMark.current).toBe(UNMARKED_PLANE);
        const { ctx, seen } = fakeCtx();
        drawPart(ctx, sprite, 0, 0, { ground: true });
        drawPart(ctx, sprite, 0, 0, {});
        drawPart(ctx, sprite, 0, 0, { scaleY: 1.7 });
        drawPart(ctx, sprite, 0, 0, { rotation: 0.3 });
        expect(seen).toEqual([
            { mark: BridgePlane.GROUND, scaleY: ISO_SCALE_Y },
            { mark: BridgePlane.UPRIGHT, scaleY: 1 },
            { mark: BridgePlane.UPRIGHT, scaleY: 1.7 },
            { mark: BridgePlane.UPRIGHT, scaleY: 1 },
        ]);
        expect(planeMark.current).toBe(UNMARKED_PLANE);
    });

    it('看不見的零件（alpha 0）不貼圖，標記也不留下', () => {
        const { ctx, seen } = fakeCtx();
        drawPart(ctx, sprite, 0, 0, { ground: true, alpha: 0 });
        expect(seen.length).toBe(0);
        expect(planeMark.current).toBe(UNMARKED_PLANE);
    });
});

describe('BridgeCapture 的介面', () => {
    it('capture(inputs, layout, t, out) 回傳傳進去的那個 BridgeFrame', () => {
        // 型別層的檢查（記錄端要瀏覽器的 2D 畫布，不在 node 建立）
        const signature: BridgeCapture['capture'] extends (inputs: never, layout: never, t: number, out: BridgeFrame) => BridgeFrame ? true : false = true;
        expect(signature).toBe(true);
    });
});
