// BridgeCrop：帶裁切的橋四邊形收縮到裁切區域外框（engine/render3d/bridge/BridgeCrop、BridgeGeometry.build 的 cropMarginPx）。
// 要證明的是「收縮只改幾何範圍、不改任何一點的 UV 與 2D 世界座標」，以及「著色器看得到的像素一個都不少」：
//   1. 隨機四邊形（含旋轉）、隨機凸裁切：落在裁切區域（外擴 margin）裡的點一定在收縮後的 (s, t) 外框裡；
//   2. 整筆在裁切外的回 false，BridgeGeometry 寫成零面積、段與索引照舊；
//   3. BridgeGeometry：收縮前後，同一個 2D 世界點的 UV 與 world 屬性逐點相同（四個角的仿射對應）；沒給 margin 或沒有裁切＝逐位元不變；
//   4. 只用前 MAX_CLIP_PLANES 個半平面（著色器也只套這些）。
import { describe, it, expect } from 'vitest';
import { clipBounds, createCropRange, cropToBox, cropToClip } from '../engine/render3d/bridge/BridgeCrop';
import { BridgeGeometry } from '../engine/render3d/bridge/BridgeGeometry';
import { BRIDGE_INDICES_PER_QUAD } from '../engine/render3d/bridge/bridgeShared';
import { BridgeBlend, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP } from '../engine/renderers/bridge/BridgeFrame';
import { R3D_BRIDGE } from '../constants/render3d';
import { createRandomStream } from '../engine/math/rng';

const SEED = 20261201;
const CASES = 400;
const POINTS_PER_CASE = 200;
const HEX_SIDES = 6;
const HEX_RADIUS = 44;
const MARGIN_PX = 3;
const EPS = 1e-9;
/** 世界座標 → 來源圖座標的對應在 Float32 屬性上的容許誤差 */
const F32_EPS = 1e-3;

/** 以 (cx, cy) 為中心、半徑 r 的正六角的半平面（nx·x＋ny·y＋c ≥ 0 在裡面，單位法線） */
function hexPlanes(cx: number, cy: number, r: number, squashY: number): number[] {
    const out: number[] = [];
    const apothem = r * Math.cos(Math.PI / HEX_SIDES);
    for (let i = 0; i < HEX_SIDES; i++) {
        const a = (i / HEX_SIDES) * Math.PI * 2 + Math.PI / HEX_SIDES;
        // 往內的法線；Y 方向壓扁後重新正規化（平面仍是單位法線）
        let nx = -Math.cos(a);
        let ny = -Math.sin(a) / squashY;
        const len = Math.hypot(nx, ny);
        nx /= len;
        ny /= len;
        const px = cx + Math.cos(a) * apothem;
        const py = cy + Math.sin(a) * apothem * squashY;
        out.push(nx, ny, -(nx * px + ny * py));
    }
    return out;
}

function dist(planes: ArrayLike<number>, count: number, x: number, y: number): number {
    let d = Infinity;
    for (let p = 0; p < count; p++) d = Math.min(d, planes[p * 3] * x + planes[p * 3 + 1] * y + planes[p * 3 + 2]);
    return d;
}

describe('BridgeCrop.cropToClip', () => {
    it('著色器看得到的點（任一半平面外不超過 margin）一定在收縮後的 (s, t) 外框裡；旋轉、斜切的四邊形也成立', () => {
        const rand = createRandomStream(SEED);
        const range = createCropRange();
        let inside = 0;
        for (let k = 0; k < CASES; k++) {
            const ox = (rand() - 0.5) * 400;
            const oy = (rand() - 0.5) * 400;
            const rot = rand() * Math.PI * 2;
            const w = 60 + rand() * 600;
            const h = 60 + rand() * 600;
            const shear = (rand() - 0.5) * 0.8;
            const ux = Math.cos(rot) * w;
            const uy = Math.sin(rot) * w;
            const vx = -Math.sin(rot) * h + ux * shear;
            const vy = Math.cos(rot) * h + uy * shear;
            const cx = ox + ux * rand() + vx * rand();
            const cy = oy + uy * rand() + vy * rand();
            const planes = hexPlanes(cx, cy, HEX_RADIUS, 0.5);
            const ok = cropToClip(ox, oy, ux, uy, vx, vy, planes, 0, HEX_SIDES, MARGIN_PX, range);
            const det = ux * vy - uy * vx;
            for (let i = 0; i < POINTS_PER_CASE; i++) {
                // 在六角附近撒點
                const x = cx + (rand() - 0.5) * HEX_RADIUS * 3;
                const y = cy + (rand() - 0.5) * HEX_RADIUS * 3;
                const s = ((x - ox) * vy - (y - oy) * vx) / det;
                const t = (ux * (y - oy) - uy * (x - ox)) / det;
                if (s < 0 || s > 1 || t < 0 || t > 1) continue;
                if (dist(planes, HEX_SIDES, x, y) < -MARGIN_PX + EPS) continue;
                inside++;
                expect(ok).toBe(true);
                expect(s).toBeGreaterThanOrEqual(range.s0 - EPS);
                expect(s).toBeLessThanOrEqual(range.s1 + EPS);
                expect(t).toBeGreaterThanOrEqual(range.t0 - EPS);
                expect(t).toBeLessThanOrEqual(range.t1 + EPS);
            }
            if (ok) {
                expect(range.s0).toBeGreaterThanOrEqual(0);
                expect(range.s1).toBeLessThanOrEqual(1);
                expect(range.t0).toBeGreaterThanOrEqual(0);
                expect(range.t1).toBeLessThanOrEqual(1);
            }
        }
        expect(inside).toBeGreaterThan(CASES);
    });

    it('裁切區域和四邊形完全不相交（外擴後也是）回 false', () => {
        const planes = hexPlanes(1000, 1000, HEX_RADIUS, 0.5);
        expect(cropToClip(0, 0, 100, 0, 0, 100, planes, 0, HEX_SIDES, MARGIN_PX, createCropRange())).toBe(false);
    });

    it('外擴越大外框越大；外擴 0 的外框正好是裁切多邊形的外框，wantPoly 給出那個多邊形', () => {
        const planes = hexPlanes(50, 50, HEX_RADIUS, 1);
        const tight = createCropRange();
        const wide = createCropRange();
        // 單位正方形放大成 100×100：s、t 就是 x、y 除以 100
        cropToClip(0, 0, 100, 0, 0, 100, planes, 0, HEX_SIDES, 0, tight, true);
        cropToClip(0, 0, 100, 0, 0, 100, planes, 0, HEX_SIDES, 10, wide);
        expect(wide.s0).toBeLessThan(tight.s0);
        expect(wide.s1).toBeGreaterThan(tight.s1);
        expect(tight.polyCount).toBe(HEX_SIDES);
        const xs = Array.from({ length: tight.polyCount }, (_, i) => tight.poly[i * 2]);
        expect(Math.min(...xs)).toBeCloseTo(tight.s0, 9);
        expect(Math.max(...xs)).toBeCloseTo(tight.s1, 9);
    });

    it('非單位法向量（描邊接角的硬邊半平面乘了 HARD_EDGE）外擴的世界 px 仍是 margin，和單位法向量的結果一樣', () => {
        const HARD_EDGE = 256;
        const unit = hexPlanes(50, 50, HEX_RADIUS, 0.5);
        const scaled = unit.map((v) => v * HARD_EDGE);
        const a = createCropRange();
        const b = createCropRange();
        cropToClip(0, 0, 100, 0, 0, 100, unit, 0, HEX_SIDES, 10, a);
        cropToClip(0, 0, 100, 0, 0, 100, scaled, 0, HEX_SIDES, 10, b);
        expect(b.s0).toBeCloseTo(a.s0, 9);
        expect(b.s1).toBeCloseTo(a.s1, 9);
        expect(b.t0).toBeCloseTo(a.t0, 9);
        expect(b.t1).toBeCloseTo(a.t1, 9);
    });

    it('只用前 MAX_CLIP_PLANES 個半平面（著色器也只套這些）', () => {
        const base = hexPlanes(50, 50, HEX_RADIUS, 1);
        // 後面再塞一個把全部砍光的半平面：超過上限的部分不算
        const planes = [...base];
        while (planes.length / 3 < R3D_BRIDGE.MAX_CLIP_PLANES) planes.push(1, 0, 1e6);
        planes.push(1, 0, -1e6);
        const range = createCropRange();
        expect(cropToClip(0, 0, 100, 0, 0, 100, planes, 0, planes.length / 3, MARGIN_PX, range)).toBe(true);
    });
});

describe('BridgeCrop.cropToBox（正擺的四邊形用共用的外框）', () => {
    it('範圍一定包住 cropToClip 的範圍；兩邊都說有重疊或只有外框那邊說有', () => {
        const rng = createRandomStream(SEED);
        const box = new Float64Array(4), loose = createCropRange(), exact = createCropRange();
        let both = 0;
        for (let i = 0; i < CASES; i++) {
            const planes = hexPlanes(rng() * 200 - 100, rng() * 200 - 100, HEX_RADIUS, 0.5);
            const ox = rng() * 200 - 150, oy = rng() * 200 - 150, ux = 5 + rng() * 200, vy = 5 + rng() * 200;
            clipBounds(planes, 0, HEX_SIDES, MARGIN_PX, box, 0);
            const some = cropToClip(ox, oy, ux, 0, 0, vy, planes, 0, HEX_SIDES, MARGIN_PX, exact);
            const boxed = cropToBox(ox, oy, ux, vy, box, 0, loose);
            if (!some) continue;
            expect(boxed).toBe(true);
            both++;
            expect(loose.s0).toBeLessThanOrEqual(exact.s0 + EPS);
            expect(loose.s1).toBeGreaterThanOrEqual(exact.s1 - EPS);
            expect(loose.t0).toBeLessThanOrEqual(exact.t0 + EPS);
            expect(loose.t1).toBeGreaterThanOrEqual(exact.t1 - EPS);
        }
        expect(both).toBeGreaterThan(CASES / 4);
    });
});

describe('BridgeGeometry.build 的收縮（cropMarginPx）', () => {
    const IMG = { width: 512, height: 256 } as unknown as CanvasImageSource;

    function frameWithClippedQuad(clipPlanes: number[], count: number): BridgeFrame {
        const frame = new BridgeFrame();
        const clip = frame.addClip(clipPlanes, 0, count);
        const q = frame.next(IMG);
        Object.assign(q, {
            sx: 16, sy: 8, sw: 480, sh: 240, ox: -200, oy: -100, ux: 400, uy: 60, vx: -30, vy: 220, alpha: 1, r: 1, g: 1, b: 1,
            blend: BridgeBlend.ADD, plane: BridgePlane.GROUND, planeY: 12, segment: BridgeSegment.DRAPE, clip,
        });
        return frame;
    }

    /** 第 quad 筆第 corner 個角的 world 或 uv（照資料貼圖的欄位算，和頂點著色器同式） */
    const vertexAttr = (g: BridgeGeometry, name: 'world' | 'uv', quad: number, corner: number): number[] => {
        if (name === 'world') return Object.values(g.corner(quad, corner));
        const d = (g.uniforms.uQuads.value!.image as { data: Float32Array }).data.subarray(quad * 16, quad * 16 + 16);
        const s = corner === 1 || corner === 2 ? 1 : 0, t = corner >= 2 ? 1 : 0;
        return [d[8] + s * d[10], d[9] + t * d[11]];
    };

    it('收縮後每個角的 world 與 uv 仍是原四邊形上同一個仿射函數（同一個 2D 世界點取到同一個來源座標）', () => {
        const planes = hexPlanes(-20, 40, HEX_RADIUS, 0.5);
        const frame = frameWithClippedQuad(planes, HEX_SIDES);
        const full = new BridgeGeometry();
        const cropped = new BridgeGeometry();
        full.build(frame);
        cropped.build(frame, MARGIN_PX);
        const q = frame.at(0);
        const det = q.ux * q.vy - q.uy * q.vx;
        let smaller = false;
        for (let corner = 0; corner < 4; corner++) {
            const [wx, wy] = vertexAttr(cropped, 'world', 0, corner);
            const [u, v] = vertexAttr(cropped, 'uv', 0, corner);
            // 原四邊形上這個世界點的 (s, t) 與它的來源座標
            const s = ((wx - q.ox) * q.vy - (wy - q.oy) * q.vx) / det;
            const t = (q.ux * (wy - q.oy) - q.uy * (wx - q.ox)) / det;
            expect(u * 512).toBeCloseTo(q.sx + s * q.sw, 2);
            expect(v * 256).toBeCloseTo(q.sy + t * q.sh, 2);
            const [fx, fy] = vertexAttr(full, 'world', 0, corner);
            if (Math.hypot(wx - fx, wy - fy) > F32_EPS) smaller = true;
        }
        expect(smaller).toBe(true);
    });

    it('一筆也不少、段與索引照舊；沒給 margin、沒有裁切的筆逐位元不變', () => {
        const frame = frameWithClippedQuad(hexPlanes(-20, 40, HEX_RADIUS, 0.5), HEX_SIDES);
        const plain = frame.next(IMG);
        Object.assign(plain, {
            sx: 0, sy: 0, sw: 512, sh: 256, ox: 10, oy: 10, ux: 80, uy: 0, vx: 0, vy: 40, alpha: 1, r: 1, g: 1, b: 1,
            blend: BridgeBlend.OVER, plane: BridgePlane.GROUND, planeY: 0, segment: BridgeSegment.OVERLAY, clip: NO_BRIDGE_CLIP,
        });
        const off = new BridgeGeometry();
        const on = new BridgeGeometry();
        off.build(frame);
        on.build(frame, MARGIN_PX);
        expect(on.quadCount).toBe(off.quadCount);
        expect(on.runCount).toBe(off.runCount);
        for (const name of ['uv', 'world'] as const) {
            for (let c = 0; c < 4; c++) expect(vertexAttr(on, name, 1, c)).toEqual(vertexAttr(off, name, 1, c));
        }
        // 預設（沒給 margin）等於關
        const dflt = new BridgeGeometry();
        dflt.build(frame);
        for (let c = 0; c < 4; c++) expect(vertexAttr(dflt, 'world', 0, c)).toEqual(vertexAttr(off, 'world', 0, c));
    });

    it('整筆在裁切之外：寫成零面積（四個角同一點），不少一筆', () => {
        const frame = frameWithClippedQuad(hexPlanes(5000, 5000, HEX_RADIUS, 0.5), HEX_SIDES);
        const g = new BridgeGeometry();
        g.build(frame, MARGIN_PX);
        expect(g.quadCount).toBe(1);
        const p0 = vertexAttr(g, 'world', 0, 0);
        for (let c = 1; c < 4; c++) expect(vertexAttr(g, 'world', 0, c)).toEqual(p0);
    });
});
