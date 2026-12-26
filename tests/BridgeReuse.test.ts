import { Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BridgeCapture } from '../engine/renderers/bridge/BridgeCapture';
import { BridgeFrame } from '../engine/renderers/bridge/BridgeFrame';
import { BridgeReuse } from '../engine/renderers/bridge/BridgeReuse';
import { EventLightCandidates } from '../engine/renderers/bridge/EventLightCandidates';
import { GroundDrapeLayer } from '../engine/renderers/GroundDrape';
import { forceSetQualityTier, getQualityTier } from '../engine/renderers/RenderQuality';
import { RenderDispatcher } from '../engine/renderers/RenderDispatcher';
import { RenderOp, RenderOpType } from '../engine/renderers/RenderList';
import { BridgeGeometry } from '../engine/render3d/bridge/BridgeGeometry';
import { BridgeLayer, bridgeTransparentSort } from '../engine/render3d/bridge/BridgeLayer';
import { BridgeTextures } from '../engine/render3d/bridge/BridgeTextures';
import { drawPart, type PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';
import type { PartLight } from '../engine/renderers/vfxparts/PartSpec';
import type { GameEngine, Agent } from '../engine/game';

vi.mock('../engine/graphics/CanvasUtils', async (original) => ({
    ...await original<typeof import('../engine/graphics/CanvasUtils')>(),
    createRawCanvas: (width: number, height: number) => ({
        width, height, getContext: () => ({ fillRect() {}, shadowOffsetX: 0, shadowOffsetY: 0 }),
    }),
}));

const img = { width: 8, height: 8 } as HTMLCanvasElement;
const light = { radius: 36, color: [1, 0.5, 0] } as PartLight;
const sprite = { frames: [img], blend: 'lighter', anchorX: 4, anchorY: 4, width: 8, height: 8, light } as unknown as PartSprite;

function fixture() {
    const agent = { id: 'hero', q: 0, r: 0, order: null, controller: 'PLAYER', dragOverQ: null as number | null, dragOverR: null };
    const e = { state: { time: { tick: 42 }, aim: { agentId: 'hero', slot: 0 } }, timeScale: 1,
        isRunning: true, mapVersion: 1, map: { generation: 1 }, mapConfig: { layout: 'FLAT' }, currentScene: { textureType: 'GRASS' },
        agents: [agent], matchFlow: { phase: 'BATTLE', playHeroId: 'hero' } };
    const op = new RenderOp();
    op.type = RenderOpType.PROJECTILE;
    op.time = 2;
    const ops = { ops: [op], count: 1 };
    const params = { time: 2, hover: { q: 0, r: 0 }, highlight: null as Agent | null, transition: false,
        zoom: 1, crop: 2, sourceScale: 1 };
    const cache = new BridgeReuse();
    const update = () => cache.update(e as unknown as GameEngine, ops, params.time, params.hover, params.highlight,
        params.transition, params.zoom, params.crop, params.sourceScale);
    return { e, agent, op, ops, params, cache, update };
}

afterEach(() => vi.restoreAllMocks());

describe('retained bridge', () => {
    it.each([
        ['tick', (f: Fixture) => f.e.state.time.tick++],
        ['battle time', (f: Fixture) => f.params.time++],
        ['pause', (f: Fixture) => { f.e.timeScale = 0; }],
        ['setup/edit', (f: Fixture) => { f.e.isRunning = false; }],
        ['hover', (f: Fixture) => f.params.hover.q++],
        ['selection/highlight', (f: Fixture) => { f.params.highlight = f.agent as unknown as Agent; }],
        ['aim', (f: Fixture) => f.e.state.aim.slot++],
        ['order', (f: Fixture) => { Object.assign(f.agent, { order: { type: 'MOVE', q: 2, r: 4 } }); }],
        ['drag', (f: Fixture) => { f.agent.dragOverQ = 0; }],
        ['transition', (f: Fixture) => { f.params.transition = true; }],
        ['map revision', (f: Fixture) => f.e.mapVersion++],
        ['map generation', (f: Fixture) => f.e.map.generation++],
        ['map config', (f: Fixture) => { f.e.mapConfig = { layout: 'FLAT' }; }],
        ['source scale', (f: Fixture) => { f.params.sourceScale = 0.5; }],
        ['unit cell', (f: Fixture) => f.agent.r++],
        ['zoom', (f: Fixture) => f.params.zoom++],
        ['crop margin', (f: Fixture) => f.params.crop++],
        ['context restore', (f: Fixture) => f.cache.invalidate()],
        ['projectile appearance', (f: Fixture) => f.op.pSpin++],
    ] as const)('refreshes after %s changes in the same tick', (_label, change) => {
        const f = fixture();
        expect(f.update()).toBe(false);
        expect(f.update()).toBe(true);
        change(f);
        expect(f.update()).toBe(false);
    });

    it('refreshes when the quality tier changes', () => {
        const tier = getQualityTier();
        const f = fixture();
        try {
            expect(f.update()).toBe(false);
            expect(f.update()).toBe(true);
            forceSetQualityTier(tier === 0 ? 1 : 0);
            expect(f.update()).toBe(false);
        } finally {
            forceSetQualityTier(tier);
        }
    });

    it('replays the same event light once and skips the record, sort and upload on reuse', () => {
        const f = fixture();
        const painter = vi.spyOn(RenderDispatcher, 'dispatch').mockImplementation(ctx => {
            drawPart(ctx, sprite, 2, 3, {});
        });
        const build = vi.spyOn(BridgeGeometry.prototype, 'build');
        const upload = vi.fn();
        const lights = new EventLightCandidates(8, 0);
        const capture = new BridgeCapture(lights);
        const textures = new BridgeTextures(upload);
        const layer = new BridgeLayer(textures);
        const frame = new BridgeFrame();
        const inputs = { ops: f.ops, frames: { list: [] }, drape: new GroundDrapeLayer(),
            ultWorld: { activeImpacts: () => [] } } as unknown as Parameters<BridgeCapture['capture']>[0];
        const draw = () => {
            capture.capture(inputs, 'FLAT', 2, frame, f.update());
            layer.sync(frame, 2, capture, 'FLAT');
        };
        draw();
        const first = { ...lights.points[0] };
        expect(lights.count).toBe(1);
        expect(painter).toHaveBeenCalledTimes(1);
        expect(build.mock.calls.filter(x => x[0] === capture.retained)).toHaveLength(1);
        expect(upload).toHaveBeenCalledTimes(1);
        draw();
        expect(lights.count).toBe(1);
        expect(lights.points[0]).toEqual(first);
        expect(painter).toHaveBeenCalledTimes(1);
        expect(build.mock.calls.filter(x => x[0] === capture.retained)).toHaveLength(1);
        expect(upload).toHaveBeenCalledTimes(1);
        expect(layer.info()).toMatchObject({ quads: 1, runs: 1 });
        layer.invalidate();
        draw();
        expect(painter).toHaveBeenCalledTimes(2);
        expect(build.mock.calls.filter(x => x[0] === capture.retained)).toHaveLength(2);
        layer.dispose();
        textures.dispose();
    });
});

describe('structured drape submission', () => {
    it('keeps source writes fixed as tiles grow, interleaves the other lanes, and omits falling tiles', () => {
        const f = fixture();
        const drape = new GroundDrapeLayer();
        const paint = vi.fn((ctx: CanvasRenderingContext2D) => ctx.drawImage(img, -4, -4));
        drape.addPainted(paint, f.agent as unknown as Agent, 0, 0, 100);
        const capture = new BridgeCapture();
        const layer = new BridgeLayer(new BridgeTextures(() => {}));
        vi.spyOn(RenderDispatcher, 'dispatch').mockImplementation(ctx => ctx.drawImage(img, 0, 0));
        const live = new BridgeFrame();
        const tiles = Array.from({ length: 13 }, (_, i) => {
            const tile = new RenderOp();
            tile.tx = i; tile.ty = i / 8; tile.th = i / 2; tile.tsize = 40;
            return tile;
        });
        const fall = tiles[12];
        fall.z = -1;
        const draw = (ops: RenderOp[]) => {
            capture.capture({ ops: { ops, count: ops.length }, frames: { list: [] }, drape,
                ultWorld: { activeImpacts: () => [] } } as unknown as Parameters<BridgeCapture['capture']>[0], 'FLAT', 2, live, false);
            layer.sync(live, 2, capture, 'FLAT');
        };
        const vfx = new RenderOp();
        vfx.type = RenderOpType.VFX;
        vfx.particle = {} as NonNullable<RenderOp['particle']>;
        draw([tiles[0], f.op, vfx, fall]);
        expect(capture.surface.count).toBe(1);
        expect(layer.info().quads).toBe(3);
        draw([tiles[0], f.op, vfx, ...tiles.slice(1)]);
        expect(paint).toHaveBeenCalledTimes(2);
        expect(capture.surface.count).toBe(1);
        expect(layer.info().quads).toBe(14);
        const ordered = [0, 1, 2].flatMap(lane => {
            const mesh = layer.group.children[lane].children[0];
            if (!(mesh instanceof Mesh)) return [];
            return mesh.geometry.groups.map(group => ({ group, lane, id: lane, z: 0, groupOrder: 0, renderOrder: 0 }));
        }).sort(bridgeTransparentSort);
        expect(ordered.map(item => item.lane)).toEqual([2, 1, 0, 2]);
        expect(ordered.at(-1)?.group).toMatchObject({ tileStart: 1, tileCount: 11 });
        layer.dispose();
    });
});

type Fixture = ReturnType<typeof fixture>;
