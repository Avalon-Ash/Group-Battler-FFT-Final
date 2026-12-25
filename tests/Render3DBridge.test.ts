// 畫家橋的 3D 那一側（engine/render3d/bridge；ADR 0039、RenderSpec §15「畫家橋」）。不經 GL、不經 2D 畫布：
//   BridgeGeometry：一幀的紀錄 → 頂點與分段。四邊形在螢幕上的位置只由紀錄的平行四邊形決定（K2），平面只決定深度。
//   BridgeTextures：一張來源圖一張貼圖、只上傳一次、閒置太久就釋放。
//   BridgeLayer：每一段一個 group 與材質（一組貼圖、混合），先後＝紀錄的順序。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
    ClampToEdgeWrapping, Color, CustomBlending, LinearFilter, OneFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, OrthographicCamera,
    SRGBColorSpace, Vector3, type BufferAttribute, type WebGLRenderer, type ShaderMaterial, type Texture, type TypedArray,
} from 'three';
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js';
import { BridgeGeometry, uprightNudgePx } from '../engine/render3d/bridge/BridgeGeometry';
import { BRIDGE_CLIP_GROUP_SIZES } from '../engine/render3d/bridge/bridgeShared';
import { BridgeTextures } from '../engine/render3d/bridge/BridgeTextures';
import { BridgeLayer } from '../engine/render3d/bridge/BridgeLayer';
import { AdditiveOverlap } from '../engine/render3d/backend/AdditiveOverlap';
import type { LookState } from '../engine/render3d/lighting/BiomeLook';
import { RevealZones } from '../engine/render3d/scene/units/RevealZones';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, type BridgeQuad } from '../engine/renderers/bridge/BridgeFrame';
import { PointerProjector } from '../engine/math/PointerProjector';
import { R3D_BIOMES, R3D_BRIDGE, R3D_SPACE } from '../constants/render3d';

const VIEW = { x: 60, y: -10, zoom: 1.3 };
const LW = 1280;
const LH = 720;
/** 頂點緩衝是 Float32：場景座標（量級 1～10）只準到約 1e-7，投到畫布約 1e-5 px */
const F32_DIGITS = 5;
const F32_SCENE_EPS = 1e-5;
const F32_SCREEN_EPS_PX = 1e-3;
const VERTS_PER_QUAD = 4;
const INDICES_PER_QUAD = 6;

const fakeImage = (width: number, height: number) => ({ width, height }) as unknown as CanvasImageSource;
const IMG_A = fakeImage(64, 32);
const IMG_B = fakeImage(128, 128);

/** 用 three r187 實際的 upload 路徑，記錄傳輸與 GPU 上的資料。 */
function bufferUploads() {
    let bound: { bytes: Uint8Array };
    const uploads: { bytes: number; partial: boolean }[] = [];
    const gl = {
        FLOAT: 1,
        ARRAY_BUFFER: 2,
        ELEMENT_ARRAY_BUFFER: 3,
        UNSIGNED_BYTE: 4,
        UNSIGNED_SHORT: 5,
        UNSIGNED_INT: 6,
        createBuffer: () => ({ bytes: new Uint8Array(0) }),
        bindBuffer: (_target: number, buffer: typeof bound) => { bound = buffer; },
        bufferData: (_target: number, array: TypedArray) => {
            bound.bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength).slice();
            uploads.push({ bytes: array.byteLength, partial: false });
        },
        bufferSubData: (_target: number, offset: number, array: TypedArray, start = 0, count = array.length) => {
            const data = new Uint8Array(array.buffer, array.byteOffset + start * array.BYTES_PER_ELEMENT, count * array.BYTES_PER_ELEMENT);
            bound.bytes.set(data, offset);
            uploads.push({ bytes: data.length, partial: true });
        },
    };
    const attributes = new WebGLAttributes(gl as unknown as WebGL2RenderingContext);
    return {
        sync(g: BridgeGeometry) {
            uploads.length = 0;
            for (const attr of Object.values(g.geometry.attributes)) attributes.update(attr, gl.ARRAY_BUFFER);
            attributes.update(g.geometry.getIndex()!, gl.ELEMENT_ARRAY_BUFFER);
            return { bytes: uploads.reduce((sum, upload) => sum + upload.bytes, 0), partial: uploads.filter((upload) => upload.partial).length };
        },
        data(attr: BufferAttribute) {
            const buffer = attributes.get(attr)?.buffer as typeof bound | undefined;
            return new Float32Array(buffer?.bytes.buffer ?? new ArrayBuffer(0));
        },
    };
}

function add(frame: BridgeFrame, over: Partial<BridgeQuad> = {}): BridgeQuad {
    const q = frame.next(over.image ?? IMG_A);
    Object.assign(q, {
        sx: 0, sy: 0, sw: 64, sh: 32, ox: 100, oy: 200, ux: 40, uy: 0, vx: 0, vy: 20, alpha: 1, r: 1, g: 1, b: 1,
        blend: BridgeBlend.OVER, plane: BridgePlane.UPRIGHT, planeY: 230, segment: BridgeSegment.VFX, clip: NO_BRIDGE_CLIP,
    }, over);
    return q;
}

function camera() {
    const cam = new OrthographicCamera();
    WorldSpace.placeCamera(cam, VIEW.x, VIEW.y, VIEW.zoom, LW, LH);
    return cam;
}
const cam = camera();
const project = (p: Vector3) => WorldSpace.toCanvas(p, cam, LW, LH, { x: 0, y: 0, depth: 0 });
const canvas2d = (x: number, y: number) => PointerProjector.worldToCanvas(x, y, LW, LH, VIEW);

const vertexIndex = (g: BridgeGeometry, quad: number, corner = 0) => g.geometry.getIndex()!.getX(quad * INDICES_PER_QUAD) + corner;

/** 第 quad 筆的第 corner 個頂點（0＝(0,0)、1＝(1,0)、2＝(1,1)、3＝(0,1)） */
function vertex(g: BridgeGeometry, quad: number, corner: number) {
    const i = vertexIndex(g, quad, corner);
    const pos = g.geometry.getAttribute('position');
    const uv = g.geometry.getAttribute('uv');
    const color = g.geometry.getAttribute('color');
    const world = g.geometry.getAttribute('world');
    return {
        position: new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)),
        uv: [uv.getX(i), uv.getY(i)],
        color: [color.getX(i), color.getY(i), color.getZ(i), color.getW(i)],
        world: [world.getX(i), world.getY(i)],
    };
}
/** 紀錄的平行四邊形四個角的 2D 世界座標，順序同頂點 */
const corners2d = (q: BridgeQuad) => [
    [q.ox, q.oy], [q.ox + q.ux, q.oy + q.uy], [q.ox + q.ux + q.vx, q.oy + q.uy + q.vy], [q.ox + q.vx, q.oy + q.vy],
];

describe('BridgeGeometry：位置與平面', () => {
    it('貼地：四個角投回螢幕＝紀錄的 2D 點；都在高度 planeY＋GROUND_LIFT_PX 的水平面上', () => {
        const frame = new BridgeFrame();
        const q = add(frame, { plane: BridgePlane.GROUND, planeY: 48, segment: BridgeSegment.OVERLAY, ux: 40, uy: 6, vx: -8, vy: 20 });
        const g = new BridgeGeometry();
        g.build(frame);
        const want = corners2d(q);
        for (let c = 0; c < VERTS_PER_QUAD; c++) {
            const v = vertex(g, 0, c);
            const got = project(v.position);
            const exp = canvas2d(want[c][0], want[c][1]);
            expect(Math.hypot(got.x - exp.x, got.y - exp.y), `角 ${c}`).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
            expect(v.position.y).toBeCloseTo(WorldSpace.heightLength(48 + R3D_BRIDGE.GROUND_LIFT_PX), F32_DIGITS);
            expect(v.position.distanceTo(WorldSpace.fromGroundPlane(want[c][0], want[c][1], 48 + R3D_BRIDGE.GROUND_LIFT_PX, new Vector3()))).toBeLessThan(F32_SCENE_EPS);
        }
    });

    it('直立：四個角投回螢幕＝紀錄的 2D 點；都在同一個鉛直面上（同一條地面線）', () => {
        const frame = new BridgeFrame();
        const q = add(frame, { plane: BridgePlane.UPRIGHT, planeY: 260, segment: BridgeSegment.OBSTACLE, ox: 90, oy: 150, ux: 50, uy: 4, vx: -6, vy: 70 });
        const g = new BridgeGeometry();
        g.build(frame);
        const want = corners2d(q);
        const z0 = vertex(g, 0, 0).position.z;
        for (let c = 0; c < VERTS_PER_QUAD; c++) {
            const v = vertex(g, 0, c);
            const got = project(v.position);
            const exp = canvas2d(want[c][0], want[c][1]);
            expect(Math.hypot(got.x - exp.x, got.y - exp.y), `角 ${c}`).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
            expect(v.position.z).toBeCloseTo(z0, F32_DIGITS);
            expect(v.position.distanceTo(WorldSpace.fromUprightPlane(want[c][0], want[c][1], 260, uprightNudgePx(BridgeSegment.OBSTACLE), new Vector3()))).toBeLessThan(F32_SCENE_EPS);
        }
    });

    it('planeY 只決定深度：換一個 planeY，螢幕上的位置不變、深度會變', () => {
        for (const plane of [BridgePlane.GROUND, BridgePlane.UPRIGHT]) {
            const a = new BridgeFrame();
            const b = new BridgeFrame();
            add(a, { plane, planeY: 100 });
            add(b, { plane, planeY: 180 });
            const ga = new BridgeGeometry();
            const gb = new BridgeGeometry();
            ga.build(a);
            gb.build(b);
            for (let c = 0; c < VERTS_PER_QUAD; c++) {
                const pa = project(vertex(ga, 0, c).position);
                const pb = project(vertex(gb, 0, c).position);
                expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeLessThan(F32_SCREEN_EPS_PX);
                expect(Math.abs(pa.depth - pb.depth)).toBeGreaterThan(1e-6);
            }
        }
    });

    it('推移照段：單位身上的前層與特效往鏡頭、核心的後層往後、障礙物與投射物不推', () => {
        const front = R3D_BRIDGE.UNIT_DEPTH_PX;
        for (const s of [BridgeSegment.CORE_FRONT, BridgeSegment.STATUS, BridgeSegment.AURA, BridgeSegment.VFX]) expect(uprightNudgePx(s), BridgeSegment[s]).toBe(front);
        expect(uprightNudgePx(BridgeSegment.CORE_BEHIND)).toBe(-front);
        for (const s of [BridgeSegment.OBSTACLE, BridgeSegment.PROJECTILE, BridgeSegment.HAZARD, BridgeSegment.OVERLAY, BridgeSegment.TILE_OVERLAY, BridgeSegment.PEDESTAL, BridgeSegment.DRAPE]) expect(uprightNudgePx(s), BridgeSegment[s]).toBe(0);
    });

    it('深度：單位身上的前層比單位的軸線近、後層比軸線遠；貼地的比同一點的地面近', () => {
        // 單位腳點的排序鍵 K、胸口在腳點上方 30 px：軸線上的那一點＝WorldSpace.fromDrawn(x, K, K − 30)
        const K = 300, X = 140, chestY = K - 30;
        const axis = project(WorldSpace.fromDrawn(X, K, chestY, new Vector3())).depth;
        const depthOf = (segment: BridgeSegment) => {
            const frame = new BridgeFrame();
            add(frame, { plane: BridgePlane.UPRIGHT, planeY: K, segment, ox: X, oy: chestY, ux: 10, uy: 0, vx: 0, vy: 10 });
            const g = new BridgeGeometry();
            g.build(frame);
            return project(vertex(g, 0, 0).position).depth;
        };
        // 正規化深度：越小越近
        expect(depthOf(BridgeSegment.STATUS)).toBeLessThan(axis);
        expect(depthOf(BridgeSegment.CORE_BEHIND)).toBeGreaterThan(axis);
        expect(depthOf(BridgeSegment.OBSTACLE)).toBeCloseTo(axis, 9);

        // 貼地：高度 H 的格子頂面上的一點（畫在 (X, topY)），四邊形的角要比頂面那一點近
        const H = 72, topY = 250;
        const ground = project(WorldSpace.fromGroundPlane(X, topY, H, new Vector3())).depth;
        const frame = new BridgeFrame();
        add(frame, { plane: BridgePlane.GROUND, planeY: H, segment: BridgeSegment.TILE_OVERLAY, ox: X, oy: topY, ux: 10, uy: 0, vx: 0, vy: 10 });
        const g = new BridgeGeometry();
        g.build(frame);
        expect(project(vertex(g, 0, 0).position).depth).toBeLessThan(ground);
    });
});

describe('BridgeGeometry：屬性與分段', () => {
    it('uv 不翻轉、照來源矩形；圖片用 naturalWidth／naturalHeight；color 與 world 照紀錄', () => {
        const frame = new BridgeFrame();
        const q = add(frame, { image: IMG_B, sx: 32, sy: 16, sw: 64, sh: 48, alpha: 0.5, r: 0.2, g: 0.4, b: 0.6 });
        const photo = { naturalWidth: 200, naturalHeight: 100, width: 0, height: 0 } as unknown as CanvasImageSource;
        add(frame, { image: photo, sx: 50, sy: 25, sw: 100, sh: 50 });
        const g = new BridgeGeometry();
        g.build(frame);
        expect(vertex(g, 0, 0).uv[0]).toBeCloseTo(32 / 128, 6);
        expect(vertex(g, 0, 0).uv[1]).toBeCloseTo(16 / 128, 6);
        expect(vertex(g, 0, 1).uv[0]).toBeCloseTo(96 / 128, 6);
        expect(vertex(g, 0, 1).uv[1]).toBeCloseTo(16 / 128, 6);
        expect(vertex(g, 0, 2).uv[0]).toBeCloseTo(96 / 128, 6);
        expect(vertex(g, 0, 2).uv[1]).toBeCloseTo(64 / 128, 6);
        expect(vertex(g, 0, 3).uv[0]).toBeCloseTo(32 / 128, 6);
        expect(vertex(g, 0, 3).uv[1]).toBeCloseTo(64 / 128, 6);
        expect(vertex(g, 1, 0).uv[0]).toBeCloseTo(0.25, 6);
        expect(vertex(g, 1, 2).uv[1]).toBeCloseTo(0.75, 6);
        const want = corners2d(q);
        for (let c = 0; c < VERTS_PER_QUAD; c++) {
            const v = vertex(g, 0, c);
            expect(v.color[0]).toBeCloseTo(0.2, 6);
            expect(v.color[1]).toBeCloseTo(0.4, 6);
            expect(v.color[2]).toBeCloseTo(0.6, 6);
            expect(v.color[3]).toBeCloseTo(0.5, 6);
            expect(v.world[0]).toBeCloseTo(want[c][0], 4);
            expect(v.world[1]).toBeCloseTo(want[c][1], 4);
        }
    });

    it('索引每筆 0-1-2、0-2-3；drawRange＝這一幀的索引數', () => {
        const frame = new BridgeFrame();
        add(frame);
        add(frame);
        const g = new BridgeGeometry();
        g.build(frame);
        expect(g.quadCount).toBe(2);
        const index = g.geometry.getIndex()!;
        expect(Array.from({ length: INDICES_PER_QUAD * 2 }, (_, i) => index.getX(i))).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
        expect(g.geometry.drawRange.start).toBe(0);
        expect(g.geometry.drawRange.count).toBe(INDICES_PER_QUAD * 2);
    });

    const runsOf = (g: BridgeGeometry) => Array.from({ length: g.runCount }, (_, i) => {
        const r = g.runAt(i);
        return { start: r.start, count: r.count, screen: r.screen, images: r.images.slice(0, r.imageCount) };
    });
    const tag = (g: BridgeGeometry, quad: number) => {
        const a = g.geometry.getAttribute('tag');
        return [a.getX(vertexIndex(g, quad)), a.getY(vertexIndex(g, quad))];
    };

    it('來源圖、裁切、疊加或加法不同都不斷段；順序不動；每筆帶貼圖槽號與是不是加法', () => {
        const frame = new BridgeFrame();
        const clip = frame.addClip([1, 0, -5, 0, 1, -7], 0, 2);
        add(frame, { image: IMG_A, blend: BridgeBlend.OVER });
        add(frame, { image: IMG_B, blend: BridgeBlend.OVER });
        add(frame, { image: IMG_A, blend: BridgeBlend.ADD, clip });
        add(frame, { image: IMG_B, blend: BridgeBlend.SCREEN });
        add(frame, { image: IMG_A, blend: BridgeBlend.OVER });
        const g = new BridgeGeometry();
        g.build(frame);
        expect(runsOf(g)).toEqual([
            { start: 0, count: 3, screen: false, images: [IMG_A, IMG_B] },
            { start: 3, count: 1, screen: true, images: [IMG_B] },
            { start: 4, count: 1, screen: false, images: [IMG_A] },
        ]);
        expect([0, 1, 2, 3, 4].map((i) => tag(g, i))).toEqual([[0, 0], [1, 0], [0, 1], [0, 0], [0, 0]]);
    });

    it('一段最多 BATCH_TEXTURES 張來源圖，超過就換段', () => {
        const frame = new BridgeFrame();
        const n = R3D_BRIDGE.BATCH_TEXTURES;
        for (let i = 0; i <= n; i++) add(frame, { image: fakeImage(8, 8) });
        const g = new BridgeGeometry();
        g.build(frame);
        expect(runsOf(g).map((r) => [r.start, r.count, r.images.length])).toEqual([[0, n, n], [n, 1, 1]]);
    });

    it('連續的 screen 可以換先後（結果和先後無關）：照來源圖排在一起；別的混合一筆都不動', () => {
        const frame = new BridgeFrame();
        add(frame, { image: IMG_A, blend: BridgeBlend.OVER, ox: 1 });
        add(frame, { image: IMG_A, blend: BridgeBlend.SCREEN, ox: 2 });
        add(frame, { image: IMG_B, blend: BridgeBlend.SCREEN, ox: 3 });
        add(frame, { image: IMG_A, blend: BridgeBlend.SCREEN, ox: 4 });
        add(frame, { image: IMG_B, blend: BridgeBlend.ADD, ox: 5 });
        add(frame, { image: IMG_A, blend: BridgeBlend.OVER, ox: 6 });
        const g = new BridgeGeometry();
        g.build(frame);
        expect([0, 1, 2, 3, 4, 5].map((i) => vertex(g, i, 0).world[0])).toEqual([1, 2, 4, 3, 5, 6]);
        expect(Array.from(g.drawOrder().subarray(0, 6))).toEqual([0, 1, 3, 2, 4, 5]);
    });

    it('裁切是每個頂點到每條半平面的距離；沒用到的半平面永遠在裡面', () => {
        const frame = new BridgeFrame();
        const planes = [1, 0, -5, 0, 1, -7, -1, 0, 90, 0.6, 0.8, 3, 0, -1, 400];
        const clip = frame.addClip(planes, 0, 5);
        const q = add(frame, { clip });
        add(frame);
        const g = new BridgeGeometry();
        g.build(frame);
        const dist = (quad: number, corner: number, plane: number) => clipDistance(g, quad, corner, plane);
        corners2d(q).forEach(([x, y], c) => {
            for (let p = 0; p < 5; p++) expect(dist(0, c, p)).toBeCloseTo(planes[p * 3] * x + planes[p * 3 + 1] * y + planes[p * 3 + 2], 3);
            for (let p = 5; p < R3D_BRIDGE.MAX_CLIP_PLANES; p++) expect(dist(0, c, p)).toBeGreaterThan(0);
            for (let p = 0; p < R3D_BRIDGE.MAX_CLIP_PLANES; p++) expect(dist(1, c, p)).toBeGreaterThan(0);
        });
    });

    it('障礙物的不透明度混合段寫深度（獨立成段）；其他段、障礙物的加法疊層都不寫', () => {
        const frame = new BridgeFrame();
        add(frame, { segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.OVER });
        add(frame, { segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.OVER });
        add(frame, { segment: BridgeSegment.VFX, blend: BridgeBlend.OVER });
        add(frame, { segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.ADD });
        add(frame, { segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.OVER });
        const g = new BridgeGeometry();
        g.build(frame);
        expect(g.runCount).toBe(3);
        expect(Array.from({ length: g.runCount }, (_, i) => g.runWritesDepth(i))).toEqual([true, false, true]);
        expect(Array.from({ length: g.runCount }, (_, i) => g.runAt(i).count)).toEqual([2, 2, 1]);
    });

    it('容量不夠就長大；夠的時候原地覆寫（屬性陣列不換）；空的一幀沒有東西可畫', () => {
        const big = new BridgeFrame();
        const many = R3D_BRIDGE.CAPACITY_STEP + 44;
        for (let i = 0; i < many; i++) add(big, { ox: i });
        const g = new BridgeGeometry();
        g.build(big);
        expect(g.quadCount).toBe(many);
        expect(vertex(g, many - 1, 0).world[0]).toBeCloseTo(many - 1, 4);
        const array = g.geometry.getAttribute('position').array;
        const small = new BridgeFrame();
        add(small, { ox: 7 });
        g.build(small);
        expect(g.quadCount).toBe(1);
        expect(g.geometry.getAttribute('position').array).toBe(array);
        expect(g.geometry.drawRange.count).toBe(INDICES_PER_QUAD);
        expect(vertex(g, 0, 0).world[0]).toBeCloseTo(7, 4);
        g.build(new BridgeFrame());
        expect(g.quadCount).toBe(0);
        expect(g.runCount).toBe(0);
        expect(g.geometry.drawRange.count).toBe(0);
    });
});

function clipDistance(g: BridgeGeometry, quad: number, corner: number, plane: number): number {
    const index = vertexIndex(g, quad, corner);
    const groups = g.geometry.getAttribute('tag').getZ(index);
    for (let group = 0; group < BRIDGE_CLIP_GROUP_SIZES.length; group++) {
        const size = BRIDGE_CLIP_GROUP_SIZES[group];
        if (plane < size) return group < groups ? g.geometry.getAttribute(`clip${group}`).getComponent(index, plane) : 1e6;
        plane -= size;
    }
    throw new Error('Invalid clip plane');
}

describe('BridgeGeometry：頂點上傳', () => {
    const fullBytesPerQuad = 396;
    // 索引不重送，只有第一次在 fullBytesPerQuad 裡
    const bytesWithoutClip = 192;
    const bytesWithSixPlanes = 288;
    const bytesWithAllPlanes = 384;

    it('只送有效前綴；縮小時不送尾端，用量再增加時送出新資料', () => {
        const g = new BridgeGeometry();
        const gpu = bufferUploads();
        const frame = new BridgeFrame();
        add(frame);
        add(frame, { ox: 125 });
        g.build(frame);
        const pos = g.geometry.getAttribute('position') as BufferAttribute;
        const range = pos.updateRanges[0];
        const tail = VERTS_PER_QUAD * pos.itemSize;
        expect(gpu.sync(g)).toEqual({ bytes: R3D_BRIDGE.CAPACITY_STEP * fullBytesPerQuad, partial: 0 });
        const oldTail = pos.getX(VERTS_PER_QUAD);

        frame.reset();
        add(frame, { ox: 200 });
        g.build(frame);
        expect(pos.updateRanges[0]).toBe(range);
        expect(gpu.sync(g)).toEqual({ bytes: bytesWithoutClip, partial: 3 });
        expect(gpu.data(pos)[0]).toBe(pos.getX(0));
        expect(gpu.data(pos)[tail]).toBe(oldTail);

        frame.reset();
        g.build(frame);
        expect(gpu.sync(g)).toEqual({ bytes: 0, partial: 0 });
        add(frame, { ox: 250 });
        add(frame, { ox: 300 });
        g.build(frame);
        expect(pos.updateRanges[0]).toBe(range);
        expect(gpu.sync(g)).toEqual({ bytes: 2 * bytesWithoutClip, partial: 3 });
        expect(pos.getX(VERTS_PER_QUAD)).not.toBe(oldTail);
        expect(gpu.data(pos)[tail]).toBe(pos.getX(VERTS_PER_QUAD));
    });

    it('超過容量先釋放舊 GPU 緩衝；新緩衝與 context 還原都由 CPU 的完整資料建立', () => {
        const g = new BridgeGeometry();
        const gpu = bufferUploads();
        const frame = new BridgeFrame();
        add(frame);
        g.build(frame);
        gpu.sync(g);
        const oldPos = g.geometry.getAttribute('position');
        const count = R3D_BRIDGE.CAPACITY_STEP + 1;
        let disposedWhileAttached = false;
        g.geometry.addEventListener('dispose', () => { disposedWhileAttached = g.geometry.getAttribute('position') === oldPos; });
        for (let i = 1; i < count; i++) add(frame, { ox: i });
        g.build(frame);
        expect(disposedWhileAttached).toBe(true);
        const pos = g.geometry.getAttribute('position') as BufferAttribute;
        expect(pos).not.toBe(oldPos);
        const tailVertex = (count - 1) * VERTS_PER_QUAD;
        const tail = tailVertex * pos.itemSize;
        const full = { bytes: 2 * R3D_BRIDGE.CAPACITY_STEP * fullBytesPerQuad, partial: 0 };
        expect(gpu.sync(g)).toEqual(full);
        expect(gpu.data(pos)[tail]).toBe(pos.getX(tailVertex));

        const restored = bufferUploads();
        expect(restored.sync(g)).toEqual(full);
        expect(restored.data(pos)[tail]).toBe(pos.getX(tailVertex));
        g.build(frame);
        expect(restored.sync(g)).toEqual({ bytes: count * bytesWithoutClip, partial: 3 });
    });

    // iPhone 的 WebGL（ANGLE → Metal）：改寫過的索引，第一次繪製前 CPU 要等顯示卡；flat 變數讓每次繪製都先改寫索引（ADR 0074）
    it('索引建好就不再改：換順序、換裁切、增減筆數都不重送；3D 的著色器不宣告 flat、索引不做部分更新', () => {
        const g = new BridgeGeometry();
        const frame = new BridgeFrame();
        add(frame);
        g.build(frame);
        const index = g.geometry.getIndex()!;
        const { version } = index;
        const before = Array.from(index.array);
        for (let n = 1; n <= 5; n++) {
            frame.reset();
            for (let i = 0; i < n; i++) add(frame, { image: i % 2 ? IMG_A : IMG_B, blend: BridgeBlend.SCREEN, clip: i % 2 ? frame.addClip([1, 0, n], 0, 1) : NO_BRIDGE_CLIP });
            g.build(frame);
        }
        expect(g.geometry.getIndex()).toBe(index);
        expect(index.version).toBe(version);
        expect(Array.from(index.array)).toEqual(before);

        const root = join(process.cwd(), 'engine', 'render3d');
        const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|js)$/.test(f))
            .map((f) => ({ file: f.replaceAll('\\', '/'), text: readFileSync(join(root, f), 'utf8') }));
        const using = (pattern: RegExp) => sources.filter((s) => pattern.test(s.text)).map((s) => s.file);
        // 各自唯一一處是實機對照舊送法用的（R3D_BRIDGE.OLD_SEND_QUERY_KEY）
        expect(using(/^\s*flat\s+(varying|in|out)\b/m)).toEqual(['bridge/bridgeShader.ts']);
        expect(using(/\bindex\.addUpdateRange\(/)).toEqual(['bridge/BridgeGeometry.ts']);
    });

    it('按裁切面數只送用到的組；縮小、跳過繪製、再擴大都不讀上一幀的距離', () => {
        const gpu = bufferUploads();
        const g = new BridgeGeometry();
        const frame = new BridgeFrame();
        const planes = (n: number, c: number) => Array.from({ length: n }).flatMap(() => [1, 0.25, c]);
        const writeFrame = (n: number, c: number) => {
            frame.reset();
            add(frame, { ox: 11 });
            add(frame, { ox: 22, clip: frame.addClip(planes(n, c), 0, n) });
            g.build(frame);
        };

        writeFrame(R3D_BRIDGE.MAX_CLIP_PLANES, -50);
        gpu.sync(g);
        writeFrame(6, -70);
        expect(gpu.sync(g)).toEqual({ bytes: 2 * bytesWithSixPlanes, partial: 5 });
        expect(vertex(g, 0, 0).world[0]).toBe(11);
        expect(vertex(g, 1, 0).world[0]).toBe(22);
        expect(clipDistance(g, 0, 0, 0)).toBe(1e6);
        expect(clipDistance(g, 1, 0, 5)).toBe(2);
        expect(clipDistance(g, 1, 0, 6)).toBe(1e6);

        writeFrame(R3D_BRIDGE.MAX_CLIP_PLANES, -90);
        frame.reset();
        add(frame);
        g.build(frame);
        expect(gpu.sync(g)).toEqual({ bytes: bytesWithoutClip, partial: 3 });

        writeFrame(R3D_BRIDGE.MAX_CLIP_PLANES, -120);
        expect(gpu.sync(g)).toEqual({ bytes: 2 * bytesWithAllPlanes, partial: 7 });
        const last = g.geometry.getAttribute('clip3') as BufferAttribute;
        expect(gpu.data(last)[VERTS_PER_QUAD * last.itemSize]).toBe(-48);
    });

    it('所有裁切面數都維持原畫序、頂點對應與 Float32 距離', () => {
        const frame = new BridgeFrame();
        const max = R3D_BRIDGE.MAX_CLIP_PLANES;
        const planes = Float32Array.from(Array.from({ length: max }, (_, p) => [0.37 + p / max, -0.83 + p / max, p + 0.92]).flat());
        for (let count = 0; count <= max; count++) {
            const clip = count === 0 ? NO_BRIDGE_CLIP : frame.addClip(planes, 0, count);
            add(frame, { clip, ox: 0.13 + count, oy: -2.53, ux: 3.17, uy: 0.39, vx: 0.57, vy: 5.27 });
        }
        const g = new BridgeGeometry();
        g.build(frame);
        for (let quad = 0; quad < frame.count; quad++) {
            for (const [corner, [x, y]] of corners2d(frame.at(quad)).entries()) {
                expect(vertex(g, quad, corner).world).toEqual([Math.fround(x), Math.fround(y)]);
                for (let p = 0; p < max; p++) {
                    const i = p * 3;
                    const expected = p < quad ? Math.fround(planes[i] * x + planes[i + 1] * y + planes[i + 2]) : 1e6;
                    expect(clipDistance(g, quad, corner, p)).toBe(expected);
                }
            }
        }
    });

    it('索引超過 16 位容量時升為 32 位，保留完整頂點索引', () => {
        const frame = new BridgeFrame();
        const count = (1 << 16) / VERTS_PER_QUAD + 1;
        for (let i = 0; i < count; i++) add(frame);
        const g = new BridgeGeometry();
        g.build(frame);
        const index = g.geometry.getIndex()!;
        expect(index.array).toBeInstanceOf(Uint32Array);
        expect(index.getX(count * INDICES_PER_QUAD - 1)).toBe(count * VERTS_PER_QUAD - 1);
    });
});

describe('BridgeTextures', () => {
    function cache() {
        const uploaded: Texture[] = [];
        const textures = new BridgeTextures((t) => { uploaded.push(t); });
        return { textures, uploaded };
    }

    it('一張來源圖一張貼圖、只上傳一次；設定避開 WebKit 的轉換路徑', () => {
        const { textures, uploaded } = cache();
        textures.beginFrame();
        const a = textures.get(IMG_A);
        expect(textures.get(IMG_A)).toBe(a);
        const b = textures.get(IMG_B);
        expect(b).not.toBe(a);
        textures.endFrame();
        expect(uploaded).toEqual([a, b]);
        expect(a.image).toBe(IMG_A);
        expect(a.flipY).toBe(false);
        expect(a.premultiplyAlpha).toBe(true);
        expect(a.colorSpace).toBe(SRGBColorSpace);
        expect(a.generateMipmaps).toBe(false);
        expect(a.minFilter).toBe(LinearFilter);
        expect(a.magFilter).toBe(LinearFilter);
        expect(a.wrapS).toBe(ClampToEdgeWrapping);
        expect(a.wrapT).toBe(ClampToEdgeWrapping);
        expect(textures.stats()).toEqual({ textures: 2, bytes: 64 * 32 * 4 + 128 * 128 * 4, uploads: 2, evictions: 0 });
    });

    it('連續 TEXTURE_IDLE_FRAMES 幀沒用到就釋放；一直在用的不釋放；再用到重新上傳', () => {
        const { textures, uploaded } = cache();
        let disposed = 0;
        textures.beginFrame();
        const idle = textures.get(IMG_A);
        idle.addEventListener('dispose', () => { disposed++; });
        const busy = textures.get(IMG_B);
        textures.endFrame();
        for (let i = 0; i < R3D_BRIDGE.TEXTURE_IDLE_FRAMES - 1; i++) {
            textures.beginFrame();
            textures.get(IMG_B);
            textures.endFrame();
        }
        expect(disposed, '還差一幀').toBe(0);
        textures.beginFrame();
        textures.get(IMG_B);
        textures.endFrame();
        expect(disposed).toBe(1);
        expect(textures.stats()).toMatchObject({ textures: 1, bytes: 128 * 128 * 4, uploads: 2, evictions: 1 });
        textures.beginFrame();
        expect(textures.get(IMG_B)).toBe(busy);
        const again = textures.get(IMG_A);
        textures.endFrame();
        expect(again).not.toBe(idle);
        expect(uploaded.length).toBe(3);
        expect(textures.stats()).toMatchObject({ textures: 2, uploads: 3, evictions: 1 });
    });

    it('dispose 釋放全部', () => {
        const { textures } = cache();
        textures.beginFrame();
        let disposed = 0;
        textures.get(IMG_A).addEventListener('dispose', () => { disposed++; });
        textures.get(IMG_B).addEventListener('dispose', () => { disposed++; });
        textures.endFrame();
        textures.dispose();
        expect(disposed).toBe(2);
        expect(textures.stats().textures).toBe(0);
    });
});

describe('BridgeLayer', () => {
    function layer() {
        const textures = new BridgeTextures(() => { /* 不經 GL */ });
        return { textures, layer: new BridgeLayer(textures) };
    }
    const materials = (l: BridgeLayer) => l.mesh.material as ShaderMaterial[];

    it('每一段一個 group 與材質：貼圖、混合係數、深度設定', () => {
        const { layer: l, textures } = layer();
        const frame = new BridgeFrame();
        add(frame, { image: IMG_A, blend: BridgeBlend.OVER });
        add(frame, { image: IMG_B, blend: BridgeBlend.ADD });
        add(frame, { image: IMG_B, blend: BridgeBlend.SCREEN });
        l.sync(frame);
        expect(l.info()).toEqual({ quads: 3, runs: 2, nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 });
        expect(l.group.children).toContain(l.mesh);
        expect(l.mesh.visible).toBe(true);
        expect(l.mesh.frustumCulled).toBe(false);
        expect(l.mesh.geometry.groups.map((g) => [g.start, g.count, g.materialIndex])).toEqual([
            [0, 2 * INDICES_PER_QUAD, 0], [2 * INDICES_PER_QUAD, INDICES_PER_QUAD, 1],
        ]);
        const want = [
            { images: [IMG_A, IMG_B], dst: OneMinusSrcAlphaFactor },
            { images: [IMG_B], dst: OneMinusSrcColorFactor },
        ];
        want.forEach((w, i) => {
            const m = materials(l)[i];
            const maps = m.uniforms.maps.value as (Texture | null)[];
            expect(maps.length).toBe(R3D_BRIDGE.BATCH_TEXTURES);
            expect(maps.filter((t) => t !== null)).toEqual(w.images.map((im) => textures.get(im)));
            expect(m.blending).toBe(CustomBlending);
            expect(m.blendSrc).toBe(OneFactor);
            expect(m.blendDst, `段 ${i} 的目的係數`).toBe(w.dst);
            expect(m.transparent).toBe(true);
            expect(m.depthTest).toBe(true);
            expect(m.depthWrite).toBe(false);
            expect(m.toneMapped).toBe(false);
            expect(m.fog).toBe(false);
            expect(m.uniforms.addGain.value).toBe(R3D_BRIDGE.ADD_GAIN);
        });
    });

    it('一段用的圖變少時，多出來的槽要清掉（不留已釋放的貼圖）', () => {
        const { layer: l } = layer();
        const two = new BridgeFrame();
        add(two, { image: IMG_A });
        add(two, { image: IMG_B });
        l.sync(two);
        const one = new BridgeFrame();
        add(one, { image: IMG_A });
        l.sync(one);
        const maps = () => materials(l)[0].uniforms.maps.value as (Texture | null)[];
        expect(maps().filter((t) => t !== null).length).toBe(1);
        l.sync(new BridgeFrame());
        expect(maps().every((t) => t === null)).toBe(true);
    });

    it('材質重用；空的一幀不畫；記不下來的計數照抄', () => {
        const { layer: l } = layer();
        const frame = new BridgeFrame();
        add(frame, { image: IMG_A });
        add(frame, { image: IMG_B, blend: BridgeBlend.SCREEN });
        l.sync(frame);
        const first = [...materials(l)];
        l.sync(frame);
        expect(materials(l)[0]).toBe(first[0]);
        expect(materials(l)[1]).toBe(first[1]);
        const empty = new BridgeFrame();
        empty.stats.nonBlit = 2;
        empty.stats.badBlend = 1;
        l.sync(empty);
        expect(l.mesh.visible).toBe(false);
        expect(l.info()).toEqual({ quads: 0, runs: 0, nonBlit: 2, badClip: 0, badBlend: 1, badState: 0 });
        l.sync(frame);
        expect(l.mesh.visible).toBe(true);
        expect(l.mesh.geometry.groups.length).toBe(2);
    });
});

describe('BridgeLayer 的障礙物局部淡出（RevealZones）', () => {
    it('只有寫深度的障礙物段帶淡出範圍數；uniform 的陣列就是 RevealZones 的陣列；淡出到最低低於不透明度門檻', () => {
        const zones = new RevealZones();
        const textures = new BridgeTextures(() => { /* 不經 GL */ });
        const l = new BridgeLayer(textures, zones);
        zones.begin();
        zones.add(10, 20, 30, 40, 1.5, 0, 0);
        zones.add(15, 25, 30, 40, 2.5, 0, 0);
        const frame = new BridgeFrame();
        add(frame, { image: IMG_A, segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.OVER });
        add(frame, { image: IMG_B, segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.ADD });
        add(frame, { image: IMG_A, segment: BridgeSegment.VFX, blend: BridgeBlend.OVER });
        l.sync(frame);
        const mats = l.mesh.material as ShaderMaterial[];
        expect(mats.map((m) => m.uniforms.revealCount.value)).toEqual([2, 0]);
        for (const m of mats) {
            expect(m.uniforms.revealZones.value).toBe(zones.ellipses);
            expect(m.uniforms.revealGroundZ.value).toBe(zones.groundZ);
            expect(m.uniforms.revealMin.value).toBeLessThan(R3D_BRIDGE.OBSTACLE_ALPHA_CUT);
        }
        zones.begin();
        l.sync(frame);
        expect(mats.map((m) => m.uniforms.revealCount.value)).toEqual([0, 0]);
    });
});

describe('BridgeLayer 的障礙物受光色（群系表 obstacleTint）', () => {
    it('只有寫深度的障礙物段乘受光色，其他段是白色；材質重用時跟著段換', () => {
        const l = new BridgeLayer(new BridgeTextures(() => { /* 不經 GL */ }));
        l.setLook({ obstacleTint: new Color(0.5, 0.25, 0.125) } as LookState);
        const tints = () => (l.mesh.material as ShaderMaterial[]).map((m) => (m.uniforms.runTint.value as Color).toArray());
        const frame = new BridgeFrame();
        add(frame, { image: IMG_A, segment: BridgeSegment.OBSTACLE, blend: BridgeBlend.OVER });
        add(frame, { image: IMG_A, segment: BridgeSegment.VFX, blend: BridgeBlend.OVER });
        l.sync(frame);
        expect(tints()).toEqual([[0.5, 0.25, 0.125], [1, 1, 1]]);
        const vfxOnly = new BridgeFrame();
        add(vfxOnly, { image: IMG_A, segment: BridgeSegment.VFX, blend: BridgeBlend.OVER });
        l.sync(vfxOnly);
        expect(tints()[0]).toEqual([1, 1, 1]);
    });

    it('除了沙漠，其他地形是白色（畫面和沒有這項功能時一樣）', () => {
        for (const [key, row] of Object.entries(R3D_BIOMES)) {
            if (key !== 'DESERT') expect([key, row.obstacleTint]).toEqual([key, 0xffffff]);
        }
    });
});

describe('BridgeLayer 的加法疊光附件（AdditiveOverlap；森林疊白第四版）', () => {
    /** 建構只取 context，不呼叫 GL：畫序與可見性不經 GL */
    const overlap = () => new AdditiveOverlap({ getContext: () => ({}) } as unknown as WebGLRenderer);
    const withOverlap = () => new BridgeLayer(new BridgeTextures(() => { /* 不經 GL */ }), new RevealZones(), overlap());

    it('畫序：段色 → 特效權重 → 疊光扣除，都排在下一個整數序之前', () => {
        const l = withOverlap();
        const [quad, weight, loss] = l.group.children;
        expect(l.group.children.length).toBe(3);
        expect(quad).toBe(l.mesh);
        expect(quad.renderOrder).toBe(0);
        expect(weight.renderOrder).toBe(R3D_BRIDGE.FX_WEIGHT_ORDER);
        expect(loss.renderOrder).toBe(R3D_BRIDGE.ADD_OVERLAP_ORDER);
        expect(quad.renderOrder).toBeLessThan(weight.renderOrder);
        expect(weight.renderOrder).toBeLessThan(loss.renderOrder);
        expect(loss.renderOrder).toBeLessThan(1);
    });

    it('hasAdditive：這一幀有加法混合的四邊形才畫扣除那一次；每幀重算，空的一幀關掉', () => {
        const l = withOverlap();
        const loss = l.group.children[2];
        expect(loss.visible).toBe(false);
        const plain = new BridgeFrame();
        add(plain);
        add(plain, { image: IMG_B, blend: BridgeBlend.SCREEN });
        l.sync(plain);
        expect(loss.visible).toBe(false);
        const lit = new BridgeFrame();
        add(lit);
        add(lit, { image: IMG_B, blend: BridgeBlend.ADD });
        l.sync(lit);
        expect(loss.visible).toBe(true);
        l.sync(plain);
        expect(loss.visible).toBe(false);
        l.sync(lit);
        l.sync(new BridgeFrame());
        expect(loss.visible).toBe(false);
    });

    it('沒給附件（8-bit 路徑）就沒有扣除那一次', () => {
        const l = new BridgeLayer(new BridgeTextures(() => { /* 不經 GL */ }));
        expect(l.group.children.length).toBe(2);
    });
});
