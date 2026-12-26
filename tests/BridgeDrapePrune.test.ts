// GPU 鋪設的資料協定。用獨立凸多邊形裁切當參考，對照 GPU 使用的資料。
import { describe, expect, it } from 'vitest';
import { HEX_SIZE, ISO_SCALE_Y } from '../constants';
import { DRAPE_HEX_PLANES, DRAPE_HEX_RADIUS, drapePlaneY, writeDrapeHexClip } from '../engine/renderers/bridge/BridgeDrape';
import { BridgeBlend, BridgeFrame, BridgeSegment, BRIDGE_PLANE_FLOATS } from '../engine/renderers/bridge/BridgeFrame';
import { BridgeGeometry, QUAD_TEXELS, TAG_ADD } from '../engine/render3d/bridge/BridgeGeometry';
import { BRIDGE_VERTEX_SHADER, BRIDGE_FRAGMENT_SHADER } from '../engine/render3d/bridge/bridgeShader';
import { createRandomStream } from '../engine/math/rng';
import { HexGeometry } from '../engine/graphics/utils/HexGeometry';
import type { DrapeMemberInfo } from '../engine/renderers/GroundDrape';
import { RenderOp } from '../engine/renderers/RenderList';

interface Point { x: number; y: number }
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });

function clip(poly: Point[], hex: Point[]): Point[] {
    for (let j = 0; j < hex.length; j++) {
        const a = hex[j], edge = minus(hex[(j + 1) % hex.length], a);
        const next: Point[] = [];
        for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i + 1) % poly.length];
            const dp = cross(edge, minus(p, a)), dq = cross(edge, minus(q, a));
            if (dp >= 0) next.push(p);
            if ((dp < 0) !== (dq < 0)) {
                const t = dp / (dp - dq);
                next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
            }
        }
        poly = next;
    }
    return poly;
}

function inside(poly: Point[], p: Point): boolean {
    return poly.length >= 3 && poly.every((a, i) => cross(minus(poly[(i + 1) % poly.length], a), minus(p, a)) >= 0);
}

describe('GPU drape data contract', () => {
    it('packs one source rectangle per part, including colors, consecutive blend states and degenerate parts', () => {
        const rng = createRandomStream(61226);
        const frame = new BridgeFrame();
        const info: DrapeMemberInfo[] = [];
        const img = { width: 400, height: 200 } as HTMLCanvasElement;
        const geom = new BridgeGeometry();
        for (let i = 0; i < 36; i++) {
            const q = frame.next(img);
            const angle = rng() * 2 * Math.PI;
            const a = rng() * 160, b = i % 4 === 0 ? 0 : rng() * 120;
            const blend = [BridgeBlend.OVER, BridgeBlend.ADD, BridgeBlend.SCREEN][i % 3];
            Object.assign(q, {
                segment: BridgeSegment.DRAPE, blend, alpha: rng(),
                ox: rng() * 60 - 75, oy: rng() * 45 - 60,
                ux: Math.cos(angle) * a, uy: Math.sin(angle) * a * ISO_SCALE_Y,
                vx: -Math.sin(angle) * b, vy: Math.cos(angle) * b * ISO_SCALE_Y,
                sx: 20, sy: 40, sw: 180, sh: 80,
                r: 17 / 255, g: 92 / 255, b: 196 / 255,
            });
            info.push({ x: 0, footY: 0, planeZ: NaN, ownQ: 0, ownR: 0, reach: 160, blend: 'source-over', cast: false });
        }
        geom.build(frame, null, info);
        expect(geom.quadCount).toBe(frame.count);
        expect(geom.drapeMeta.value).toBe(frame.count * QUAD_TEXELS);
        const packed = geom.uniforms.uQuads.value!.image.data as Float32Array;
        for (let i = 0; i < frame.count; i++) {
            const q = frame.at(geom.drawOrder()[i]);
            const run = Array.from({ length: geom.runCount }, (_, k) => geom.runAt(k))
                .find(r => i >= r.start && i < r.start + r.count)!;
            const at = i * QUAD_TEXELS * 4;
            const [ox, oy, ux, uy, vx, vy, , , s0, t0, ds, dt, rgb, alpha, tag] = packed.subarray(at, at + 16);
            expect(run.screen).toBe(q.blend === BridgeBlend.SCREEN);
            expect(tag >= TAG_ADD).toBe(q.blend === BridgeBlend.ADD);
            expect(rgb).toBe(0x115cc4);
            expect(alpha).toBeCloseTo(q.alpha, 6);

            const det = ux * vy - uy * vx;
            if (q.vx === 0 && q.vy === 0) {
                expect(det).toBe(0);
                continue;
            }
            expect(det).not.toBe(0);
            for (const layout of ['POINTY', 'FLAT'] as const) {
                const planes = new Float32Array(DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS);
                writeDrapeHexClip(planes, 0, 0, 0, DRAPE_HEX_RADIUS, layout);
                for (const height of [-11, 0, 16.5, 37]) {
                    const tile = new RenderOp();
                    tile.tx = (i % 7) - 12; tile.y = 9; tile.th = height; tile.ty = tile.y + 0.125;
                    tile.tsize = HEX_SIZE;
                    const plane = drapePlaneY(tile), cy = tile.ty - tile.th;
                    const ref = clip([
                        { x: q.ox, y: q.oy - plane },
                        { x: q.ox + q.ux, y: q.oy - plane + q.uy },
                        { x: q.ox + q.ux + q.vx, y: q.oy - plane + q.uy + q.vy },
                        { x: q.ox + q.vx, y: q.oy - plane + q.vy },
                    ], HexGeometry.getVertices(DRAPE_HEX_RADIUS, true, layout).map(
                        p => ({ x: p.x + tile.tx, y: p.y + cy })));
                    for (let k = 0; k < 64; k++) {
                        const p = { x: tile.tx + (rng() - 0.5) * 110, y: cy + (rng() - 0.5) * 66 };
                        const dx = p.x - ox, dy = p.y + plane - oy;
                        const u = (dx * vy - dy * vx) / det, v = (ux * dy - uy * dx) / det;
                        const hex = Array.from({ length: DRAPE_HEX_PLANES }, (_, edge) => edge * BRIDGE_PLANE_FLOATS)
                            .every(j => planes[j] * (p.x - tile.tx) + planes[j + 1] * (p.y - cy) + planes[j + 2] >= 0);
                        expect(hex && u >= 0 && u <= 1 && v >= 0 && v <= 1).toBe(inside(ref, p));
                        if (!inside(ref, p)) continue;
                        const refDelta = { x: p.x - q.ox, y: p.y + plane - q.oy };
                        const U = { x: q.ux, y: q.uy }, V = { x: q.vx, y: q.vy };
                        expect(s0 + u * ds).toBeCloseTo((q.sx + q.sw * cross(refDelta, V) / cross(U, V)) / img.width, 5);
                        expect(t0 + v * dt).toBeCloseTo((q.sy + q.sh * cross(U, refDelta) / cross(U, V)) / img.height, 5);
                    }
                }
            }
        }
        expect(packed[geom.drapeMeta.value * 4 + 2]).toBe(info[0].reach);
        expect(BRIDGE_VERTEX_SHADER).toContain('uDrapeTileStart + gl_InstanceID');
        expect(BRIDGE_VERTEX_SHADER).toContain('dot(distance, distance) > reach * reach');
        expect(BRIDGE_VERTEX_SHADER).toMatch(/if \(determinant == 0\.0/);
        expect(BRIDGE_FRAGMENT_SHADER).toContain('greaterThan(vDrapeUv, vec2(1.0))');
        expect(BRIDGE_FRAGMENT_SHADER).toContain('out vec4 lightRemaining');
        expect(BRIDGE_FRAGMENT_SHADER).toContain('#ifdef FX_WEIGHT');
        geom.dispose();
    });
});
