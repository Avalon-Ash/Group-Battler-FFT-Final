import { describe, it, expect } from 'vitest';
import type { Texture } from 'three';
import { R3D_BRIDGE } from '../constants/render3d';
import { BridgeTextures } from '../engine/render3d/bridge/BridgeTextures';
import {
    type PartSpec,
    normalizePartSpec,
    partBakeScale,
    partBounds,
} from '../engine/renderers/vfxparts/PartSpec';
import {
    createVFXPartStore, partBakersReady,
    getPartSourceScale,
} from '../engine/renderers/vfxparts/VFXPartStore';

/** 記錄 setTransform 的假 2D context（不 mock 全域 DOM，沿用 VFXParts.test.ts 寫法） */
function makeFakeCtx(transforms?: number[][]): CanvasRenderingContext2D {
    const gradient = { addColorStop: () => {} };
    const target: Record<string, unknown> = {
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
    };
    return new Proxy(target, {
        get(t, prop: string) {
            if (prop in t) return t[prop];
            if (prop === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
            if (prop.startsWith('create')) return () => gradient;
            if (prop === 'setTransform') {
                return (...args: number[]) => {
                    transforms?.push(args);
                };
            }
            return () => undefined;
        },
        set(t, prop: string, v) {
            t[prop] = v;
            return true;
        },
    }) as unknown as CanvasRenderingContext2D;
}

const makeFakeSurface = (transforms?: number[][]) => (w: number, h: number) => ({
    canvas: { width: w, height: h } as HTMLCanvasElement,
    ctx: makeFakeCtx(transforms),
});

/** 半徑 256 的六角環：縮小到 0.45 倍後仍大於 R3D_BRIDGE.DOWNSCALE_MIN_PIXELS，會踩到 BridgeTextures.downscale */
const SHARP_SPEC: PartSpec = { kind: 'ring', radius: 256, thickness: 6, ramp: 'LION_HOLY' };
const SOFT_SPEC: PartSpec = { kind: 'glow', radius: 256, ramp: 'LION_HOLY' };
const SHARP_NORM = normalizePartSpec(SHARP_SPEC);
const SHARP_BOUNDS = partBounds(SHARP_NORM);
const SOFT_NORM = normalizePartSpec(SOFT_SPEC);
const SOFT_BOUNDS = partBounds(SOFT_NORM);

// 畫法延後載入；沒等它，烘焙測試只會畫到空白
await partBakersReady;

describe('VFXPartStore 受限裝置縮小烘焙（M1）', () => {
    it('受限＋新渲染器設定倍率時，烘焙倍率等於設定的倍率，世界單位不變並登記來源倍率', () => {
        const transforms: number[][] = [];
        const store = createVFXPartStore(makeFakeSurface(transforms), () => 0, true);
        const scale = 0.45;
        store.setBakeScale(scale);
        expect(store.bakeScale()).toBe(scale);

        for (const [spec, norm, bounds] of [
            [SHARP_SPEC, SHARP_NORM, SHARP_BOUNDS],
            [SOFT_SPEC, SOFT_NORM, SOFT_BOUNDS],
        ] as const) {
            transforms.length = 0;
            const effective = partBakeScale(norm) * scale;
            const sprite = store.get(spec);
            const expectedW = Math.max(1, Math.ceil(bounds.width * effective));
            const expectedH = Math.max(1, Math.ceil(bounds.height * effective));
            expect(sprite.frames[0].width).toBe(expectedW);
            expect(sprite.frames[0].height).toBe(expectedH);
            expect(sprite.width).toBe(bounds.width);
            expect(sprite.height).toBe(bounds.height);
            expect(sprite.bytes).toBe(expectedW * expectedH * 4 * sprite.frames.length);
            expect(getPartSourceScale(sprite.frames[0])).toBe(scale);
            expect(transforms[0]?.[0]).toBeCloseTo(effective, 6);
            expect(transforms[0]?.[3]).toBeCloseTo(effective, 6);
        }
    });

    it('不受限裝置即使呼叫 setBakeScale，烘焙倍率與畫布尺寸維持原樣', () => {
        const desktop = createVFXPartStore(makeFakeSurface(), () => 0, false);
        desktop.setBakeScale(0.45);
        expect(desktop.bakeScale()).toBe(1);
        const sprite = desktop.get(SHARP_SPEC);
        expect(sprite.frames[0].width).toBe(Math.ceil(SHARP_BOUNDS.width * partBakeScale(SHARP_NORM)));
        expect(sprite.frames[0].height).toBe(Math.ceil(SHARP_BOUNDS.height * partBakeScale(SHARP_NORM)));
        expect(getPartSourceScale(sprite.frames[0])).toBe(1);
    });

    it('受限裝置未開新渲染器（未呼叫 setBakeScale）時，烘焙倍率與畫布尺寸維持原樣', () => {
        const touch2d = createVFXPartStore(makeFakeSurface(), () => 0, true);
        expect(touch2d.bakeScale()).toBe(1);
        const sprite = touch2d.get(SHARP_SPEC);
        expect(sprite.frames[0].width).toBe(Math.ceil(SHARP_BOUNDS.width * partBakeScale(SHARP_NORM)));
        expect(sprite.frames[0].height).toBe(Math.ceil(SHARP_BOUNDS.height * partBakeScale(SHARP_NORM)));
        expect(getPartSourceScale(sprite.frames[0])).toBe(1);
    });

    it('改倍率後快取失效並以新倍率重烘；重複設定相同倍率不清快取', () => {
        const store = createVFXPartStore(makeFakeSurface(), () => 0, true);
        store.setBakeScale(0.45);
        const first = store.get(SHARP_SPEC);
        expect(store.size()).toBe(1);

        // 相同倍率不失效
        store.setBakeScale(0.45);
        expect(store.size()).toBe(1);
        expect(store.get(SHARP_SPEC)).toBe(first);

        // 換成另一個倍率：清空快取、重烘成新尺寸
        store.setBakeScale(0.75);
        expect(store.size()).toBe(0);
        expect(store.bytes()).toBe(0);
        const second = store.get(SHARP_SPEC);
        expect(second).not.toBe(first);
        expect(second.frames[0].width).toBe(Math.ceil(SHARP_BOUNDS.width * partBakeScale(SHARP_NORM) * 0.75));
        expect(getPartSourceScale(second.frames[0])).toBe(0.75);

        // 調回 1：清空快取、恢復原尺寸
        store.setBakeScale(1);
        expect(store.size()).toBe(0);
        const full = store.get(SHARP_SPEC);
        expect(full.frames[0].width).toBe(Math.ceil(SHARP_BOUNDS.width * partBakeScale(SHARP_NORM)));
        expect(getPartSourceScale(full.frames[0])).toBe(1);
    });
});

describe('BridgeTextures 拿到已縮小烘焙的來源圖不再縮第二次（M1）', () => {
    it('已縮小的零件圖直接照來源圖大小上傳，未縮小的來源圖照舊縮，兩者最終尺寸相差 ≤ 1 px', () => {
        const scale = 0.45;
        const constrainedStore = createVFXPartStore(makeFakeSurface(), () => 0, true);
        constrainedStore.setBakeScale(scale);
        const preScaled = constrainedStore.get(SHARP_SPEC).frames[0];
        // 確認已縮小的畫布像素數仍超過門檻：若橋沒認出它已縮過，一定會再縮一次
        expect(preScaled.width * preScaled.height).toBeGreaterThanOrEqual(R3D_BRIDGE.DOWNSCALE_MIN_PIXELS);

        const fullStore = createVFXPartStore(makeFakeSurface(), () => 0, false);
        const unscaled = fullStore.get(SHARP_SPEC).frames[0];

        let scratchDraws = 0;
        const scratchCanvas = { width: 0, height: 0 } as HTMLCanvasElement;
        const scratchCtx = {
            drawImage: () => {
                scratchDraws++;
            },
        } as unknown as CanvasRenderingContext2D;

        const uploaded: Texture[] = [];
        const bridge = new BridgeTextures(
            (t) => { uploaded.push(t); },
            () => scale,
            () => ({ canvas: scratchCanvas, ctx: scratchCtx }),
        );

        bridge.beginFrame();

        // 1. 已依 0.45 烘焙的零件圖：不進暫存畫布、上傳大小＝來源圖大小
        const texPre = bridge.get(preScaled);
        expect(scratchDraws).toBe(0);
        expect(texPre.image).toBe(preScaled);
        const preBytes = preScaled.width * preScaled.height * 4;
        expect(bridge.stats().bytes).toBe(preBytes);

        // 2. 原尺寸來源圖（倍率 1）：照 sourceScale 縮到暫存畫布再上傳
        const texUnscaled = bridge.get(unscaled);
        expect(scratchDraws).toBe(1);
        expect(texUnscaled.image).toBe(scratchCanvas);
        const downW = Math.max(1, Math.ceil(unscaled.width * scale));
        const downH = Math.max(1, Math.ceil(unscaled.height * scale));
        expect(bridge.stats().bytes - preBytes).toBe(downW * downH * 4);
        // 兩種路徑最終上傳尺寸一致（±1 px）
        expect(Math.abs(preScaled.width - downW)).toBeLessThanOrEqual(1);
        expect(Math.abs(preScaled.height - downH)).toBeLessThanOrEqual(1);

        // 3. 若零件以較高倍率（0.75）烘焙而目標是 0.45，只補縮剩餘比例（0.45 / 0.75），不是再乘 0.45
        constrainedStore.setBakeScale(0.75);
        const midScaled = constrainedStore.get(SHARP_SPEC).frames[0];
        const beforeMidBytes = bridge.stats().bytes;
        bridge.get(midScaled);
        expect(scratchDraws).toBe(2);
        const remW = Math.max(1, Math.ceil(midScaled.width * (scale / 0.75)));
        const remH = Math.max(1, Math.ceil(midScaled.height * (scale / 0.75)));
        expect(bridge.stats().bytes - beforeMidBytes).toBe(remW * remH * 4);
        expect(Math.abs(remW - downW)).toBeLessThanOrEqual(1);
        expect(Math.abs(remH - downH)).toBeLessThanOrEqual(1);

        bridge.endFrame();
        expect(uploaded).toHaveLength(3);
    });
});
