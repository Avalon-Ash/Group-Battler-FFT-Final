// 畫家橋的貼地鋪設（engine/renderers/bridge/BridgeDrape，ADR 0039）：一格頂面的六角裁切。
// 逐成員逐格的紀錄要瀏覽器的 2D 畫布，由 npm run r3d:capture-check 的鋪設段實跑驗。
import { describe, it, expect } from 'vitest';
import { BRIDGE_PLANE_FLOATS } from '../engine/renderers/bridge/BridgeFrame';
import { DRAPE_HEX_PLANES, writeDrapeHexClip } from '../engine/renderers/bridge/BridgeDrape';
import { ISO_SCALE_Y } from '../constants';
import { R3D_BRIDGE } from '../constants/render3d';
import { MAX_CLIP_PLANES } from '../engine/renderers/lighting/MaskRecorder';
import type { HexLayout } from '../types';

const CX = 320;
const CY = -75;
const HEX_R = 48.5;
const OFFSET = 9;
/** 正六角的內切圓半徑 ÷ 外接圓半徑 */
const INRADIUS_RATIO = Math.sqrt(3) / 2;
const DIRECTIONS = 72;
const EPS = 1e-3;
const LAYOUTS: HexLayout[] = ['FLAT', 'POINTY'];

function planes(layout: HexLayout): Float32Array {
    const out = new Float32Array(OFFSET + DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS + OFFSET).fill(Number.NaN);
    writeDrapeHexClip(out, OFFSET, CX, CY, HEX_R, layout);
    return out;
}

/** 這一點到六個半平面的最小帶號距離（≥ 0＝在裡面） */
function minDistance(p: Float32Array, x: number, y: number): number {
    let min = Infinity;
    for (let i = 0; i < DRAPE_HEX_PLANES; i++) {
        const base = OFFSET + i * BRIDGE_PLANE_FLOATS;
        min = Math.min(min, p[base] * x + p[base + 1] * y + p[base + 2]);
    }
    return min;
}

describe('writeDrapeHexClip', () => {
    for (const layout of LAYOUTS) {
        it(`${layout}：只寫 offset 起的 ${DRAPE_HEX_PLANES} 個半平面，法線是單位長`, () => {
            const p = planes(layout);
            for (let i = 0; i < OFFSET; i++) {
                expect(Number.isNaN(p[i])).toBe(true);
                expect(Number.isNaN(p[p.length - 1 - i])).toBe(true);
            }
            for (let i = 0; i < DRAPE_HEX_PLANES; i++) {
                const base = OFFSET + i * BRIDGE_PLANE_FLOATS;
                expect(Number.isFinite(p[base + 2])).toBe(true);
                expect(Math.hypot(p[base], p[base + 1])).toBeCloseTo(1, 5);
            }
        });

        it(`${layout}：中心與內切圓裡的點在裡面，外接圓外的點在外面（Y 照 ISO_SCALE_Y 壓扁）`, () => {
            const p = planes(layout);
            expect(minDistance(p, CX, CY)).toBeGreaterThan(0);
            for (let k = 0; k < DIRECTIONS; k++) {
                const a = (k / DIRECTIONS) * Math.PI * 2;
                const inner = HEX_R * INRADIUS_RATIO * (1 - EPS);
                const outer = HEX_R * (1 + EPS);
                expect(minDistance(p, CX + Math.cos(a) * inner, CY + Math.sin(a) * inner * ISO_SCALE_Y), `方向 ${k} 內`).toBeGreaterThan(0);
                expect(minDistance(p, CX + Math.cos(a) * outer, CY + Math.sin(a) * outer * ISO_SCALE_Y), `方向 ${k} 外`).toBeLessThan(0);
            }
        });

        it(`${layout}：正好六個頂點落在邊界上（外接圓上每 60 度一個）`, () => {
            const p = planes(layout);
            let onBoundary = 0;
            const STEPS = 360;
            for (let k = 0; k < STEPS; k++) {
                const a = (k / STEPS) * Math.PI * 2;
                const d = minDistance(p, CX + Math.cos(a) * HEX_R, CY + Math.sin(a) * HEX_R * ISO_SCALE_Y);
                expect(d).toBeLessThan(EPS);
                if (Math.abs(d) < EPS) onBoundary++;
            }
            expect(onBoundary).toBe(DRAPE_HEX_PLANES);
        });
    }

    it('平頂與尖頂的六角差 30 度：兩種版面的半平面不一樣', () => {
        const flat = planes('FLAT');
        const pointy = planes('POINTY');
        let same = 0;
        for (let i = OFFSET; i < OFFSET + DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS; i++) if (Math.abs(flat[i] - pointy[i]) < EPS) same++;
        expect(same).toBeLessThan(DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS);
    });
});

describe('裁切上限', () => {
    it('記錄畫布與 3D 那一側的上限是同一個數（著色器的陣列長度＝記錄端最多記幾個半平面）', () => {
        expect(R3D_BRIDGE.MAX_CLIP_PLANES).toBe(MAX_CLIP_PLANES);
    });
});
