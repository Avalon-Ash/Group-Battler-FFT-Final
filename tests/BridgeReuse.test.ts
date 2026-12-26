import { Camera, InstancedBufferGeometry, Mesh, Scene, type ShaderMaterial, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BridgeCapture } from '../engine/renderers/bridge/BridgeCapture';
import { BridgeFrame, BridgeSegment } from '../engine/renderers/bridge/BridgeFrame';
import { BridgeReuse } from '../engine/renderers/bridge/BridgeReuse';
import { EventLightCandidates } from '../engine/renderers/bridge/EventLightCandidates';
import { GroundDrapeLayer } from '../engine/renderers/GroundDrape';
import { forceSetQualityTier, getQualityTier } from '../engine/renderers/RenderQuality';
import { GridOverlays } from '../engine/renderers/grid/GridOverlays';
import { HazardDirectMode } from '../engine/renderers/bridge/HazardEmit';
import { RenderDispatcher } from '../engine/renderers/RenderDispatcher';
import { RenderList, RenderOp, RenderOpType } from '../engine/renderers/RenderList';
import { BridgeGeometry } from '../engine/render3d/bridge/BridgeGeometry';
import { BridgeLayer } from '../engine/render3d/bridge/BridgeLayer';
import { measureBridgeLayers } from '../engine/render3d/bridge/BridgeAreaProbe';
import { AdditiveOverlap } from '../engine/render3d/backend/AdditiveOverlap';
import { HEX_SIZE, RENDER_LIST_PARAM, VFX_RENDER } from '../constants';
import type { Particle } from '../engine/presentation/vfx/state';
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
    op.type = RenderOpType.OVERLAY;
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
        ['overlay inputs', (f: Fixture) => { f.op.oWarning = true; }],
    ] as const)('refreshes after %s changes in the same tick', (_label, change) => {
        const f = fixture();
        expect(f.update()).toBe(false);
        expect(f.update()).toBe(true);
        change(f);
        expect(f.update()).toBe(false);
    });

    it('ignores projectile data and skips render ops on frames where reuse is prohibited', () => {
        const f = fixture();
        const projectile = new RenderOp();
        projectile.type = RenderOpType.PROJECTILE;
        f.ops.ops.push(projectile);
        f.ops.count++;
        expect(f.update()).toBe(false);
        projectile.pSpin++;
        expect(f.update()).toBe(true);
        const read = vi.fn(() => f.op);
        Object.defineProperty(f.ops.ops, '0', { configurable: true, get: read });
        f.e.timeScale = 0;
        expect(f.update()).toBe(false);
        expect(read).not.toHaveBeenCalled();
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
        const cached = [capture.tileOverlays, capture.hazards, capture.overlays];
        const cachedBuildCount = () => build.mock.calls.filter(x => cached.includes(x[0])).length;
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
        expect(cachedBuildCount()).toBe(cached.length);
        expect(upload).toHaveBeenCalledTimes(1);
        draw();
        expect(lights.count).toBe(1);
        expect(lights.points[0]).toEqual(first);
        expect(painter).toHaveBeenCalledTimes(1);
        expect(cachedBuildCount()).toBe(cached.length);
        expect(upload).toHaveBeenCalledTimes(1);
        expect(layer.info()).toMatchObject({ quads: 1, runs: 1 });
        layer.invalidate();
        draw();
        expect(painter).toHaveBeenCalledTimes(2);
        expect(cachedBuildCount()).toBe(cached.length * 2);
        layer.dispose();
        textures.dispose();
    });
});

describe('structured drape submission', () => {
    it('keeps draw runs bounded when mixed terrain doubles', () => {
        const f = fixture();
        const drape = new GroundDrapeLayer();
        const paint = (ctx: CanvasRenderingContext2D) => ctx.drawImage(img, -180, -180, 360, 360);
        drape.add({} as Particle, 0, 0, 160, 0.5);
        drape.add({ blendMode: 'lighter' } as Particle, 8, 0, 160, 0.5);
        vi.spyOn(drape, 'paintEntry').mockImplementation((_index, ctx) => paint(ctx));
        const capture = new BridgeCapture();
        capture.setHazardMode(HazardDirectMode.OFF);
        const layer = new BridgeLayer(new BridgeTextures(() => {}));
        const live = new BridgeFrame();
        vi.spyOn(GridOverlays, 'drawOverlays').mockImplementation((ctx, x, y) => ctx.drawImage(img, x, y));
        vi.spyOn(RenderDispatcher, 'dispatch').mockImplementation((ctx, op) => ctx.drawImage(img, op.tx, op.ty));
        const draw = (tileCount: number): number => {
            const ops: RenderOp[] = [];
            for (let i = 0; i < tileCount; i++) {
                for (const type of [RenderOpType.TERRAIN, RenderOpType.HAZARD, RenderOpType.VFX, RenderOpType.OVERLAY]) {
                    const op = new RenderOp();
                    op.type = type;
                    op.tx = (i % 8) * 20; op.y = op.ty = Math.floor(i / 8) * 20;
                    op.tsize = HEX_SIZE; op.tq = i;
                    op.isGround = type === RenderOpType.VFX;
                    op.oStatus = 'fixture';
                    op.oHazard = { type: 'FIRE' } as RenderOp['oHazard'];
                    op.particle = {} as NonNullable<RenderOp['particle']>;
                    ops.push(op);
                }
            }
            capture.capture({ ops: { ops, count: ops.length }, frames: { list: [] }, drape,
                ultWorld: { activeImpacts: () => [] } } as unknown as Parameters<BridgeCapture['capture']>[0], 'FLAT', 2, live);
            layer.sync(live, 2, capture, 'FLAT');
            return layer.info().runs;
        };
        const small = draw(16);
        const large = draw(32);
        expect(large, `color runs ${small} → ${large}`).toBe(small);
        expect(small).toBe(6);
        layer.dispose();
    });

    it('preserves same-cell sublayers and brackets every color run exactly once', () => {
        const f = fixture();
        const agent = { ...f.agent, id: 'u0001' } as unknown as Agent;
        const drape = new GroundDrapeLayer();
        const paint = vi.fn((ctx: CanvasRenderingContext2D) => ctx.drawImage(img, -8, -8));
        drape.add({} as Particle, 0, 0, 100, 0);
        drape.addPlane(paint, agent, 0, 0, 2, 0, 0);
        vi.spyOn(drape, 'paintEntry').mockImplementation((_index, ctx) => paint(ctx));
        const capture = new BridgeCapture();
        capture.setHazardMode(HazardDirectMode.OFF);
        const overlap = new AdditiveOverlap({ getContext: () => ({}) } as unknown as WebGLRenderer);
        const events: string[] = [];
        vi.spyOn(overlap, 'begin').mockImplementation(enabled => { events.push(`begin:${enabled}`); });
        vi.spyOn(overlap, 'end').mockImplementation(() => { events.push('end'); });
        const layer = new BridgeLayer(new BridgeTextures(() => {}), undefined, overlap);
        const live = new BridgeFrame();
        const list = new RenderList();
        const addOp = (type: RenderOpType) => {
            const op = list.next();
            op.type = type;
            op.agent = agent;
            op.tsize = HEX_SIZE;
            return op;
        };
        addOp(RenderOpType.PROJECTILE).z = RENDER_LIST_PARAM.TOP_Z_THRESHOLD + 1;
        addOp(RenderOpType.AURA).sortBias = VFX_RENDER.AIR_SORT_BIAS;
        addOp(RenderOpType.OVERLAY);
        addOp(RenderOpType.VFX).particle = {} as Particle;
        const topGround = addOp(RenderOpType.VFX);
        topGround.particle = {} as Particle;
        topGround.isGround = topGround.pIsUlt = true;
        const ground = addOp(RenderOpType.VFX);
        ground.particle = {} as Particle;
        ground.isGround = true;
        addOp(RenderOpType.UNIT);
        addOp(RenderOpType.OBSTACLE).z = 0;
        addOp(RenderOpType.HAZARD).oHazard = { type: 'FIRE' } as RenderOp['oHazard'];
        addOp(RenderOpType.TERRAIN).oStatus = 'fixture';
        const falling = addOp(RenderOpType.TERRAIN);
        falling.z = -1; falling.tq = 1;
        list.sort();

        vi.spyOn(GridOverlays, 'drawOverlays').mockImplementation(ctx => ctx.drawImage(img, 0, 0));
        vi.spyOn(RenderDispatcher, 'dispatch').mockImplementation((ctx, op) => {
            if (op.type === RenderOpType.VFX) ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(img, 0, 0);
        });
        const inputs = { ops: list, frames: { list: [{}] }, drape,
            units: {
                drawBridgePart: (ctx: CanvasRenderingContext2D) => ctx.drawImage(img, 0, 0),
                drawAura: (ctx: CanvasRenderingContext2D) => ctx.drawImage(img, 0, 0),
            },
            status: { drawUnit: (ctx: CanvasRenderingContext2D) => ctx.drawImage(img, 0, 0) },
            ultWorld: {
                activeImpacts: () => [{ y: 0 }],
                impactRadius: () => 1,
                drawImpact: (ctx: CanvasRenderingContext2D) => ctx.drawImage(img, 0, 0),
            },
        } as unknown as Parameters<BridgeCapture['capture']>[0];
        capture.capture(inputs, 'FLAT', 2, live);
        layer.sync(live, 2, capture, 'FLAT');
        expect(paint).toHaveBeenCalledTimes(2);
        expect(capture.surface.count).toBe(1);
        expect(capture.surfaceTiles).toHaveLength(1);

        const sources = layer.areaSources(live, capture);
        const colors = layer.group.children.slice(0, -1).map(batch => batch.children[0] as Mesh);
        expect(colors.every((mesh, i) => i === 0 || mesh.renderOrder > colors[i - 1].renderOrder)).toBe(true);
        const scene = new Scene(), camera = new Camera();
        const renderer = {} as WebGLRenderer;
        let sourceIndex = 0;
        const drawn: BridgeSegment[] = [];
        for (const mesh of colors) {
            expect(mesh.visible).toBe(true);
            if (mesh.geometry instanceof InstancedBufferGeometry) {
                expect(mesh.geometry.instanceCount).toBe(1);
                drawn.push(BridgeSegment.DRAPE);
            } else {
                const source = sources[sourceIndex++];
                for (let i = 0; i < source.frame.count; i++) drawn.push(source.frame.at(source.order[i]).segment);
            }
            const materials = mesh.material as ShaderMaterial[];
            for (const group of mesh.geometry.groups) {
                const material = materials[group.materialIndex ?? 0];
                const glGroup = group as unknown as Parameters<Mesh['onBeforeRender']>[5];
                mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, material, glGroup);
                events.push(`run:${mesh.renderOrder}`);
                mesh.onAfterRender(renderer, scene, camera, mesh.geometry, material, glGroup);
            }
        }
        expect(drawn).toEqual([
            BridgeSegment.TILE_OVERLAY, BridgeSegment.DRAPE, BridgeSegment.DRAPE,
            BridgeSegment.HAZARD, BridgeSegment.VFX, BridgeSegment.AURA, BridgeSegment.OVERLAY,
            BridgeSegment.OBSTACLE, BridgeSegment.PEDESTAL, BridgeSegment.CORE_BEHIND, BridgeSegment.CORE_FRONT,
            BridgeSegment.VFX, BridgeSegment.VFX, BridgeSegment.PROJECTILE, BridgeSegment.STATUS, BridgeSegment.ULT_IMPACT,
        ]);
        expect(events[0]).toBe('begin:true');
        expect(events.at(-1)).toBe('end');
        expect(events.filter(event => !event.startsWith('run:'))).toEqual(['begin:true', 'end']);
        const areas = measureBridgeLayers({ bufferW: 80, bufferH: 80, marginPx: 2,
            toBuffer: { ox: 40, oy: 40, ax: 1, ay: 0, bx: 0, by: 1 } }, sources, capture, 'FLAT', 2);
        expect(areas.rows.map(row => row.segment)).toEqual(expect.arrayContaining(['DRAPE', 'TILE_OVERLAY', 'HAZARD', 'OVERLAY', 'AURA', 'PROJECTILE']));
        expect(areas.total.quads).toBe(drawn.length);

        layer.setDrawn(false);
        expect(colors.every(mesh => mesh.layers.mask === 0)).toBe(true);
        layer.setDrawn(true);
        expect(colors.every(mesh => mesh.layers.mask === 1)).toBe(true);
        layer.setActive(false);
        expect(layer.group.visible).toBe(false);
        expect(layer.info()).toMatchObject({ runs: 0, quads: 0 });
        layer.setActive(true);
        capture.capture(inputs, 'FLAT', 2, live, true);
        expect(capture.retainedChanged).toBe(true);
        layer.sync(live, 2, capture, 'FLAT');
        expect(colors.every(mesh => mesh.visible)).toBe(true);
        layer.dispose();
    });
});

type Fixture = ReturnType<typeof fixture>;
