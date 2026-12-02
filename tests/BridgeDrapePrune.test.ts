// 畫家橋的貼地鋪設：裁切邊太多時去掉切不到這一塊的邊（pruneClipPlanes），畫面不能變。
import { describe, it, expect } from 'vitest';
import { BRIDGE_PLANE_FLOATS } from '../engine/renderers/bridge/BridgeFrame';
import { CLIP_EMPTY, DRAPE_HEX_PLANES, pruneClipPlanes, writeDrapeHexClip } from '../engine/renderers/bridge/BridgeDrape';
import { MAX_CLIP_PLANES } from '../engine/renderers/lighting/MaskRecorder';
import type { HexLayout } from '../types';

const HEX_R = 48.5;
/** 反鋸齒的柔邊不到這麼寬：邊界以外這麼遠的點，有沒有那條邊結果要一樣 */
const SOFT_EDGE_PX = 2;
const SAMPLES = 24;

/** 邊數 sides 的正多邊形，圓心 (x, y)、內切圓半徑 r */
function polygon(sides: number, x: number, y: number, r: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        out.push(-Math.cos(a), -Math.sin(a), r + Math.cos(a) * x + Math.sin(a) * y);
    }
    return out;
}

function build(layout: HexLayout, cx: number, cy: number, member: number[]): { planes: Float32Array; total: number } {
    const planes = new Float32Array((DRAPE_HEX_PLANES + MAX_CLIP_PLANES) * BRIDGE_PLANE_FLOATS);
    writeDrapeHexClip(planes, 0, cx, cy, HEX_R, layout);
    planes.set(member, DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS);
    return { planes, total: DRAPE_HEX_PLANES + member.length / BRIDGE_PLANE_FLOATS };
}

/** 柔邊覆蓋率：和著色器一樣逐條相乘 */
function coverage(planes: Float32Array, count: number, x: number, y: number): number {
    let c = 1;
    for (let i = 0; i < count; i++) {
        const b = i * BRIDGE_PLANE_FLOATS;
        const d = planes[b] * x + planes[b + 1] * y + planes[b + 2];
        c *= Math.min(1, Math.max(0, d / SOFT_EDGE_PX + 0.5));
    }
    return c;
}

describe('pruneClipPlanes', () => {
    const QUAD = { ox: -120, oy: -90, ux: 240, uy: 0, vx: 0, vy: 180 };

    for (const layout of ['FLAT', 'POINTY'] as HexLayout[]) {
        it(`${layout}：去掉邊之後，四邊形裡每一點的覆蓋率不變；每格都放得進上限`, () => {
            const member = polygon(MAX_CLIP_PLANES, 0, 0, 110);
            let pruned = 0;
            let emptied = 0;
            for (let cx = -200; cx <= 200; cx += 25) {
                for (let cy = -150; cy <= 150; cy += 25) {
                    const { planes, total } = build(layout, cx, cy, member);
                    const before = planes.slice();
                    const kept = pruneClipPlanes(planes, DRAPE_HEX_PLANES, total, QUAD, 0, 0);
                    expect(kept).toBeLessThanOrEqual(MAX_CLIP_PLANES);
                    if (kept < total) pruned++;
                    if (kept === CLIP_EMPTY) emptied++;
                    for (let i = 0; i <= SAMPLES; i++) {
                        for (let j = 0; j <= SAMPLES; j++) {
                            const x = QUAD.ox + (QUAD.ux * i) / SAMPLES;
                            const y = QUAD.oy + (QUAD.vy * j) / SAMPLES;
                            const a = coverage(before, total, x, y);
                            const b = kept === CLIP_EMPTY ? 0 : coverage(planes, kept, x, y);
                            expect(Math.abs(a - b), `${cx},${cy} @ ${x},${y}`).toBeLessThan(1e-4);
                        }
                    }
                }
            }
            expect(pruned).toBeGreaterThan(0);
            expect(emptied).toBeGreaterThan(0);
        });
    }

    it('整塊都在裡面回 0（不必裁），和「這格沒東西」分得開；四邊形的位移算進去', () => {
        const { planes, total } = build('FLAT', 0, 0, polygon(MAX_CLIP_PLANES, 0, 0, 1000));
        const small = { ox: -10, oy: -10, ux: 20, uy: 0, vx: 0, vy: 20 };
        expect(pruneClipPlanes(planes.slice(), DRAPE_HEX_PLANES, total, small, 0, 0)).toBe(0);
        expect(pruneClipPlanes(planes.slice(), DRAPE_HEX_PLANES, total, small, 300, 0)).toBe(CLIP_EMPTY);
    });
});
