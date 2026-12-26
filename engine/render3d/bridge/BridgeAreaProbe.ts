// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeAreaProbe — 畫家橋每一段的光柵化面積量測（量測用）  ║
// ║  職責：同一幀的紀錄，每一段（BridgeSegment）算四張面積，    ║
// ║        單位是「場景緩衝的像素數的幾倍」（1＝把整個緩衝      ║
// ║        鋪滿一層）：                                         ║
// ║          before  不收縮（整張四邊形）                       ║
// ║          after   收縮到裁切區域外框（BridgeCrop，目前的外擴） ║
// ║          visible 裁切區域本身（不外擴；片段著色器真正留下的  ║
// ║                  上限，沒有計入貼圖透明的部分）             ║
// ║          drawn   實際交給光柵化的幾何（涵蓋 GPU 鋪設） ║
// ║        四種都先對緩衝矩形裁切（畫面外不光柵化）。          ║
// ║  上游：Render3D 探針 bridgeAreas()（動態載入的 chunk，      ║
// ║        不進入口 bundle）；tools/ui-e2e/r3d-drape-clip.mjs。 ║
// ║  [ARCH] 面積由螢幕座標算：2D 世界到緩衝像素是一個仿射      ║
// ║  （正交相機，RenderSpec §15 K2），drawn 則直接把幾何的     ║
// ║  場景座標經相機投影，頂點照畫的順序存放。                 ║
// ╚══════════════════════════════════════════════════════════╝

import { DrapeAccess } from '../../renderers/grid/GroundPriority';
import { R3D_BRIDGE } from '../../../constants/render3d';
import type { HexLayout } from '../../../types';
import type { BridgeCapture } from '../../renderers/bridge/BridgeCapture';
import { DRAPE_HEX_HALF_H, DRAPE_HEX_PLANES, DRAPE_HEX_RADIUS, drapePlaneY, writeDrapeHexClip } from '../../renderers/bridge/BridgeDrape';
import { WorldSpace } from '../WorldSpace';
import { BRIDGE_PLANE_FLOATS, BridgeSegment, NO_BRIDGE_CLIP, type BridgeFrame } from '../../renderers/bridge/BridgeFrame';
import { cropToClip, createCropRange } from './BridgeCrop';
import { BRIDGE_VERTICES_PER_QUAD as VERTS_PER_QUAD } from './bridgeShared';

/** 2D 世界點 (x, y) → 緩衝像素：bx＝ox＋ax·x＋bx2·y，by＝oy＋ay·x＋by2·y */
interface WorldToBuffer {
    ox: number; oy: number;
    ax: number; ay: number;
    bx: number; by: number;
}

export interface BridgeAreaSource {
    frame: BridgeFrame;
    /** 畫的第 i 筆是紀錄的第幾筆（BridgeGeometry.drawOrder）。 */
    order: Uint32Array;
    /** 畫的第 i 筆第 c 個角的 2D 世界座標（BridgeGeometry.corner）。 */
    corner: (i: number, c: number) => { x: number; y: number };
}

interface BridgeAreaViewport {
    bufferW: number;
    bufferH: number;
    toBuffer: WorldToBuffer;
    /** 「收縮後」那一欄用的外擴（2D 世界 px） */
    marginPx: number;
}

export interface BridgeAreaInput extends BridgeAreaSource, BridgeAreaViewport {}

interface BridgeAreaRow {
    segment: string;
    quads: number;
    /** 帶裁切的筆數 */
    clipped: number;
    before: number;
    after: number;
    visible: number;
    drawn: number;
}

export interface BridgeAreaReport {
    bufferW: number;
    bufferH: number;
    rows: BridgeAreaRow[];
    total: BridgeAreaRow;
}

/** 對緩衝矩形裁切時多邊形最多再多幾個頂點（每條邊最多多一個） */
const SCREEN_EDGES = 4;
/** 多邊形頂點數上限：四邊形（可再被裁切半平面各多一個）再被緩衝矩形的四條邊各多一個 */
const MAX_VERTS = VERTS_PER_QUAD + R3D_BRIDGE.MAX_CLIP_PLANES + DRAPE_HEX_PLANES + SCREEN_EDGES;
const polyA = new Float64Array(MAX_VERTS * 2);
const polyB = new Float64Array(MAX_VERTS * 2);

/** 多邊形 src[0..n) 對一條軸對齊的邊裁切（axis 0＝x、1＝y；keepGreater＝保留大於 bound 的那一側） */
function clipAxis(src: Float64Array, n: number, axis: number, bound: number, keepGreater: boolean, dst: Float64Array): number {
    let m = 0;
    for (let i = 0; i < n; i++) {
        const j = i + 1 === n ? 0 : i + 1;
        const sv = src[i * 2 + axis] - bound;
        const ev = src[j * 2 + axis] - bound;
        const sIn = keepGreater ? sv >= 0 : sv <= 0;
        const eIn = keepGreater ? ev >= 0 : ev <= 0;
        if (sIn) {
            dst[m * 2] = src[i * 2];
            dst[m * 2 + 1] = src[i * 2 + 1];
            m++;
        }
        if (sIn !== eIn) {
            const k = sv / (sv - ev);
            dst[m * 2] = src[i * 2] + (src[j * 2] - src[i * 2]) * k;
            dst[m * 2 + 1] = src[i * 2 + 1] + (src[j * 2 + 1] - src[i * 2 + 1]) * k;
            m++;
        }
    }
    return m;
}

/** 多邊形（buf[0..n)，緩衝像素）對緩衝矩形 [0,W]×[0,H] 裁切後的面積 */
function areaOnScreen(buf: Float64Array, n: number, w: number, h: number): number {
    if (n < 3) return 0;
    let src = polyA;
    let dst = polyB;
    src.set(buf.subarray(0, n * 2));
    let m = n;
    const edges: [number, number, boolean][] = [[0, 0, true], [0, w, false], [1, 0, true], [1, h, false]];
    for (const [axis, bound, greater] of edges) {
        m = clipAxis(src, m, axis, bound, greater, dst);
        const t = src;
        src = dst;
        dst = t;
        if (m < 3) return 0;
    }
    let sum = 0;
    for (let i = 0; i < m; i++) {
        const j = i + 1 === m ? 0 : i + 1;
        sum += src[i * 2] * src[j * 2 + 1] - src[j * 2] * src[i * 2 + 1];
    }
    return Math.abs(sum) / 2;
}

const quadBuf = new Float64Array(VERTS_PER_QUAD * 2);
const polyBuf = new Float64Array(MAX_VERTS * 2);

function emptyRow(segment: string): BridgeAreaRow {
    return { segment, quads: 0, clipped: 0, before: 0, after: 0, visible: 0, drawn: 0 };
}

export function measureBridgeAreas(input: BridgeAreaInput): BridgeAreaReport {
    const { frame, corner, order, bufferW, bufferH, toBuffer: m, marginPx } = input;
    const rows = new Map<number, BridgeAreaRow>();
    const total = emptyRow('TOTAL');
    const range = createCropRange();
    const screen = bufferW * bufferH;
    // 還沒有任何四邊形寫過幾何（沒有 position 屬性）或緩衝尺寸為 0：沒東西可量，回空表
    if (!(screen > 0)) return { bufferW, bufferH, rows: [], total };

    /** 平行四邊形 o＋s·u＋t·v 的 (s, t) 子矩形 [s0,s1]×[t0,t1] → quadBuf 四個角（緩衝像素） */
    const setSub = (ox: number, oy: number, ux: number, uy: number, vx: number, vy: number, s0: number, s1: number, t0: number, t1: number): void => {
        const put = (k: number, s: number, t: number): void => {
            const x = ox + s * ux + t * vx;
            const y = oy + s * uy + t * vy;
            quadBuf[k * 2] = m.ox + m.ax * x + m.bx * y;
            quadBuf[k * 2 + 1] = m.oy + m.ay * x + m.by * y;
        };
        put(0, s0, t0);
        put(1, s1, t0);
        put(2, s1, t1);
        put(3, s0, t1);
    };

    for (let i = 0; i < frame.count; i++) {
        const q = frame.at(order[i]);
        let row = rows.get(q.segment);
        if (!row) {
            row = emptyRow(BridgeSegment[q.segment]);
            rows.set(q.segment, row);
        }
        row.quads++;
        total.quads++;

        setSub(q.ox, q.oy, q.ux, q.uy, q.vx, q.vy, 0, 1, 0, 1);
        const full = areaOnScreen(quadBuf, 4, bufferW, bufferH) / screen;
        let after = full;
        let visible = full;
        if (q.clip !== NO_BRIDGE_CLIP) {
            row.clipped++;
            total.clipped++;
            if (cropToClip(q.ox, q.oy, q.ux, q.uy, q.vx, q.vy, frame.clipPlaneBuffer(), frame.clipStartOf(q.clip), frame.clipCountOf(q.clip), marginPx, range, true)) {
                setSub(q.ox, q.oy, q.ux, q.uy, q.vx, q.vy, range.s0, range.s1, range.t0, range.t1);
                after = areaOnScreen(quadBuf, 4, bufferW, bufferH) / screen;
            } else {
                after = 0;
            }
            for (let k = 0; k < range.polyCount; k++) {
                const s = range.poly[k * 2];
                const t = range.poly[k * 2 + 1];
                const x = q.ox + s * q.ux + t * q.vx;
                const y = q.oy + s * q.uy + t * q.vy;
                polyBuf[k * 2] = m.ox + m.ax * x + m.bx * y;
                polyBuf[k * 2 + 1] = m.oy + m.ay * x + m.by * y;
            }
            visible = areaOnScreen(polyBuf, range.polyCount, bufferW, bufferH) / screen;
        }

        for (let k = 0; k < VERTS_PER_QUAD; k++) {
            const { x, y } = corner(i, k);
            quadBuf[k * 2] = m.ox + m.ax * x + m.bx * y;
            quadBuf[k * 2 + 1] = m.oy + m.ay * x + m.by * y;
        }
        const drawn = areaOnScreen(quadBuf, 4, bufferW, bufferH) / screen;

        row.before += full;
        row.after += after;
        row.visible += visible;
        row.drawn += drawn;
        total.before += full;
        total.after += after;
        total.visible += visible;
        total.drawn += drawn;
    }

    return { bufferW, bufferH, rows: [...rows.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]), total };
}

/** 只在量測探針被呼叫時展開實例，以舊面積欄位比較 GPU 的矩形與實際裁切範圍。 */
function measureBridgeSurface(input: BridgeAreaViewport, capture: BridgeCapture, layout: HexLayout,
    drawnMargin: number, report: BridgeAreaReport): void {
    const { bufferW, bufferH, toBuffer: m, marginPx } = input;
    const screen = bufferW * bufferH;
    if (!(screen > 0) || capture.surfaceTiles.length === 0) return;
    const row = report.rows.find(r => r.segment === 'DRAPE') ?? emptyRow('DRAPE');
    if (!report.rows.includes(row)) report.rows.push(row);
    const planes = new Float32Array((R3D_BRIDGE.MAX_CLIP_PLANES + DRAPE_HEX_PLANES) * BRIDGE_PLANE_FLOATS);
    const range = createCropRange();
    const src = capture.surface.clipPlaneBuffer();
    const { surface, surfaceTiles } = capture;
    const put = (buf: Float64Array, k: number, x: number, y: number): void => {
        buf[k * 2] = m.ox + m.ax * x + m.bx * y;
        buf[k * 2 + 1] = m.oy + m.ay * x + m.by * y;
    };
    const rect = (l: number, t: number, r: number, b: number): number => {
        if (l >= r || t >= b) return 0;
        put(quadBuf, 0, l, t); put(quadBuf, 1, r, t); put(quadBuf, 2, r, b); put(quadBuf, 3, l, b);
        return areaOnScreen(quadBuf, 4, bufferW, bufferH) / screen;
    };
    for (const tile of surfaceTiles) {
        const planeY = drapePlaneY(tile), cx = tile.tx, cy = tile.ty - tile.th;
        writeDrapeHexClip(planes, 0, cx, cy, DRAPE_HEX_RADIUS, layout);
        for (let j = 0; j < surface.count; j++) {
            const q = surface.at(j), member = capture.surfaceMembers[j];
            if (tile.oDrape === DrapeAccess.CAST_ONLY && !member.cast) continue;
            const dx = cx - member.x, dy = WorldSpace.unprojectFootDeltaY(tile.y - member.footY);
            const reach = member.reach + tile.tsize;
            if (dx * dx + dy * dy > reach * reach || q.ux * q.vy === q.uy * q.vx) continue;
            const y = q.oy - planeY;
            const l = q.ox + Math.min(0, q.ux) + Math.min(0, q.vx);
            const t = y + Math.min(0, q.uy) + Math.min(0, q.vy);
            const r = q.ox + Math.max(0, q.ux) + Math.max(0, q.vx);
            const b = y + Math.max(0, q.uy) + Math.max(0, q.vy);
            if (r < cx - DRAPE_HEX_RADIUS || l > cx + DRAPE_HEX_RADIUS ||
                b < cy - DRAPE_HEX_HALF_H || t > cy + DRAPE_HEX_HALF_H) continue;
            let count = DRAPE_HEX_PLANES;
            if (q.clip !== NO_BRIDGE_CLIP) {
                const start = surface.clipStartOf(q.clip), n = surface.clipCountOf(q.clip);
                for (let k = 0; k < n; k++) {
                    const at = start + k * BRIDGE_PLANE_FLOATS, dst = count++ * BRIDGE_PLANE_FLOATS;
                    planes[dst] = src[at];
                    planes[dst + 1] = src[at + 1];
                    planes[dst + 2] = src[at + 2] + src[at + 1] * planeY;
                }
            }
            put(quadBuf, 0, q.ox, y);
            put(quadBuf, 1, q.ox + q.ux, y + q.uy);
            put(quadBuf, 2, q.ox + q.ux + q.vx, y + q.uy + q.vy);
            put(quadBuf, 3, q.ox + q.vx, y + q.vy);
            const before = areaOnScreen(quadBuf, 4, bufferW, bufferH) / screen;
            cropToClip(q.ox, y, q.ux, q.uy, q.vx, q.vy, planes, 0, count, marginPx, range, true, DRAPE_HEX_PLANES);
            for (let k = 0; k < range.polyCount; k++) {
                const u = range.poly[k * 2], v = range.poly[k * 2 + 1];
                put(polyBuf, k, q.ox + u * q.ux + v * q.vx, y + u * q.uy + v * q.vy);
            }
            const visible = areaOnScreen(polyBuf, range.polyCount, bufferW, bufferH) / screen;
            const clippedBox = (expand: number) => rect(Math.max(l, cx - DRAPE_HEX_RADIUS - expand),
                Math.max(t, cy - DRAPE_HEX_HALF_H - expand), Math.min(r, cx + DRAPE_HEX_RADIUS + expand),
                Math.min(b, cy + DRAPE_HEX_HALF_H + expand));
            const after = clippedBox(marginPx), drawn = clippedBox(drawnMargin);
            for (const item of [row, report.total]) {
                item.quads++; item.clipped++; item.before += before;
                item.after += after; item.visible += visible; item.drawn += drawn;
            }
        }
    }
}

function mergeBridgeAreas(dst: BridgeAreaReport, src: BridgeAreaReport): void {
    for (const row of src.rows) {
        const target = dst.rows.find(r => r.segment === row.segment);
        if (target) addArea(target, row);
        else dst.rows.push(row);
    }
    addArea(dst.total, src.total);
}

function addArea(target: BridgeAreaRow, row: BridgeAreaRow): void {
    target.quads += row.quads; target.clipped += row.clipped; target.before += row.before;
    target.after += row.after; target.visible += row.visible; target.drawn += row.drawn;
}

/** 同一視角的各層合併成既有的面積報告。 */
export function measureBridgeLayers(input: BridgeAreaViewport, sources: readonly BridgeAreaSource[],
    capture: BridgeCapture | null, layout: HexLayout, drawnMargin: number): BridgeAreaReport {
    const report: BridgeAreaReport = { bufferW: input.bufferW, bufferH: input.bufferH, rows: [], total: emptyRow('TOTAL') };
    for (const source of sources) mergeBridgeAreas(report, measureBridgeAreas({ ...input, ...source }));
    if (capture) measureBridgeSurface(input, capture, layout, drawnMargin, report);
    return report;
}
