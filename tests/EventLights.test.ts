import { describe, expect, it, vi } from 'vitest';
import { PointLight, Scene } from 'three';
import { R3D_EVENT_LIGHT, R3D_LIGHT_LEVEL } from '../constants/render3d';
import { createEventLights } from '../engine/render3d/lighting/EventLights';
import { BridgeCapture } from '../engine/renderers/bridge/BridgeCapture';
import { BridgeFrame } from '../engine/renderers/bridge/BridgeFrame';
import { HazardEmitter } from '../engine/renderers/bridge/HazardEmit';
import { normalizePartSpec, partLight } from '../engine/renderers/vfxparts/PartSpec';
import { drawPart, type PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';
import { GroundDrapeLayer } from '../engine/renderers/GroundDrape';

vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...await original<typeof import('../engine/graphics/CanvasUtils')>(),
    createRawCanvas: (width: number, height: number) => {
        const ctx = {
            save() {}, restore() {}, fillRect() {}, setLineDash() {},
            shadowOffsetX: 0, shadowOffsetY: 0,
        };
        return { width, height, getContext: () => ctx };
    },
}));

const L = R3D_EVENT_LIGHT;
const glow = { kind: 'glow', radius: 48, ramp: 'ASH_FIRE' } as const;
const light = partLight(normalizePartSpec(glow))!;
const image = { width: 16, height: 16 } as HTMLCanvasElement;
const sprite: PartSprite = {
    width: 16, height: 16, anchorX: 4, anchorY: 12, frames: [image],
    light, blend: 'lighter', fps: 1, bytes: 0, key: 'fixture',
};
const lightsIn = (scene: Scene) => {
    const result: PointLight[] = [];
    scene.traverse((node) => { if (node instanceof PointLight) result.push(node); });
    return result;
};

describe('EventLights', () => {
    it('clusters nearby sources and keeps a fixed light count and intensity ceiling', () => {
        const scene = new Scene();
        const events = createEventLights(scene, '')!;
        const { candidates } = events;
        candidates.add(0, 0, 0, true, light, 100, 1);
        candidates.add(5, 0, 0, true, light, 100, 1);
        events.update(candidates, 2);
        const lights = lightsIn(scene);
        expect(lights).toHaveLength(L.MAX);
        expect(lights.filter((point) => point.intensity > 0)).toHaveLength(1);
        expect(lights[0].intensity).toBeCloseTo(L.INTENSITY_MAX * R3D_LIGHT_LEVEL, 1);

        candidates.reset();
        for (let i = 0; i <= L.MAX; i++) candidates.add(i * L.MIN_SEPARATION_PX * 3, 0, 0, true, light, 1, 1);
        events.update(candidates, 1);
        expect(lights.filter((point) => point.intensity > 0)).toHaveLength(L.MAX);
        expect(lights.every((point) => !point.castShadow)).toBe(true);
        events.dispose();
        expect(lightsIn(scene)).toEqual([]);
    });

    it('keeps the same light across a cluster boundary and fades it out without removing it', () => {
        const scene = new Scene();
        const events = createEventLights(scene, '')!;
        const { candidates } = events;
        candidates.add(L.MIN_SEPARATION_PX - 1, 0, 0, true, light, 1, 1);
        events.update(candidates, 1);
        const lights = lightsIn(scene);
        const point = lights.find((p) => p.intensity > 0)!;
        const before = point.position.x;
        candidates.reset();
        candidates.add(L.MIN_SEPARATION_PX + 1, 0, 0, true, light, 1, 1);
        events.update(candidates, 1 / 60);
        expect(point.position.x).toBeGreaterThan(before);
        expect(lights.filter((p) => p.intensity > 0)).toEqual([point]);
        const intensity = point.intensity;
        events.update(null, 1 / 60);
        expect(point.intensity).toBeGreaterThan(0);
        expect(point.intensity).toBeLessThan(intensity);
        events.update(null, 5);
        expect(point.intensity).toBe(0);
        expect(lightsIn(scene)).toEqual(lights);
        events.dispose();
    });

    it('allocates no lights with the switch off and collects only PartSpec lights from hazard parts', () => {
        const scene = new Scene();
        expect(createEventLights(scene, '?evlights=0')).toBeNull();
        expect(lightsIn(scene)).toEqual([]);

        const events = createEventLights(scene, '')!;
        const frame = new BridgeFrame();
        const emitter = new HazardEmitter();
        emitter.begin(frame, 0, 0, events.candidates);
        emitter.part({ ...sprite, light: partLight({ ...glow, hard: true }) }, 0, 0, {});
        emitter.part(sprite, 0, 0, { alpha: 0 });
        emitter.part(sprite, 0, 0, {});
        expect(frame.count).toBe(2);
        expect(events.candidates.count).toBe(1);
        events.dispose();
    });

    it('captures the transformed part anchor and ignores raw additive blits', () => {
        const events = createEventLights(new Scene(), '')!;
        const bridge = new BridgeCapture(events.candidates);
        let draw = true;
        const inputs = {
            ops: { ops: [], count: 0 }, frames: { list: [] }, drape: new GroundDrapeLayer(),
            status: {}, units: {}, isTileValid: null,
            ultWorld: {
                activeImpacts: () => draw ? [{ y: 100 }] : [],
                impactRadius: () => 20,
                drawImpact(ctx: CanvasRenderingContext2D) {
                    ctx.translate(20, 30);
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.drawImage(image, 0, 0);
                    drawPart(ctx, sprite, 10, 40, { scale: 2, rotation: Math.PI / 2 });
                },
            },
        } as unknown as Parameters<BridgeCapture['capture']>[0];
        const frame = new BridgeFrame();
        bridge.capture(inputs, 'FLAT', 0, frame);
        expect(frame.count).toBe(2);
        expect(events.candidates.count).toBe(1);
        expect(events.candidates.points[0]).toMatchObject({ x: 30, y: 70, planeY: 120, ground: false });

        draw = false;
        bridge.capture(inputs, 'FLAT', 1, frame);
        expect(events.candidates.count).toBe(0);
        events.dispose();
    });
});
