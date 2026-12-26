// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeCrop — 帶裁切的四邊形收縮到它的可見範圍（ADR 0039） ║
// ║  職責：一筆四邊形（平行四邊形 o＋s·u＋t·v，(s, t)∈[0,1]²） ║
// ║        帶著凸多邊形裁切（半平面，2D 世界 px）時，算出裁切   ║
// ║        區域在 (s, t) 參數空間的外框（外擴 margin）。         ║
// ║        BridgeGeometry 用它把四邊形和 UV 縮成那個外框：同一   ║
// ║        張大圖被一格六角裁切時，不再整張光柵化再丟掉。       ║
// ║  上游：BridgeGeometry（build）、BridgeAreaProbe（量測）。    ║
// ║  [ARCH] 只改幾何的範圍，不改任何一點的位置、UV、顏色：      ║
// ║  子平行四邊形的 vWorld、uv 都是原四邊形上同一個仿射函數，   ║
// ║  內插結果和原本相同；著色器照舊算每條邊的反鋸齒，所以      ║
// ║  margin 要蓋住反鋸齒帶（R3D_BRIDGE.CROP_MARGIN_BUFFER_PX）。║
// ║  [ARCH] 只用著色器真的會套的那幾個半平面（前 R3D_BRIDGE.   ║
// ║  MAX_CLIP_PLANES 個，BridgeLayer 同一個上限），多算會把     ║
// ║  著色器看得到的像素切掉。                                   ║
// ║  [ARCH] 純數學、不配置（暫存陣列模組內重用），node 測試直接 ║
// ║  跑。                                                       ║
// ╚══════════════════════════════════════════════════════════╝

import { DRAPE_HEX_PLANES } from '../../renderers/bridge/BridgeDrape';
import { R3D_BRIDGE } from '../../../constants/render3d';
import { BRIDGE_PLANE_FLOATS } from '../../renderers/bridge/BridgeFrame';

/** 多邊形頂點數的上限：單位正方形 4 個，每個半平面最多多一個 */
const MAX_POLY_VERTS = 4 + R3D_BRIDGE.MAX_CLIP_PLANES + DRAPE_HEX_PLANES;

/** 算裁切區域本身的外框時，起點用這麼大的正方形（2D 世界 px，邊長的一半；比任何戰場都大） */
const WORLD_HALF = 1e5;

/**
 * planes[start ..] 的 count 個半平面圍出的區域（外擴 margin）的外框，寫進 out[at..at+3]：左、上、右、下；沒有區域時右 < 左。
 * 同一格的裁切很多筆共用，先算一次；正擺的四邊形拿它相交就好（cropToBox）。
 */
export function clipBounds(planes: ArrayLike<number>, start: number, count: number, margin: number, out: Float64Array, at: number): void {
    const size = WORLD_HALF * 2;
    const n = clipSquare(-WORLD_HALF, -WORLD_HALF, size, 0, 0, size, planes, start, Math.min(count, R3D_BRIDGE.MAX_CLIP_PLANES), margin);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
        const x = clipped[i * 2] * size - WORLD_HALF, y = clipped[i * 2 + 1] * size - WORLD_HALF;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
    }
    out[at] = x0; out[at + 1] = y0; out[at + 2] = x1; out[at + 3] = y1;
}

/**
 * 正擺的四邊形（ux、vy > 0，沒有旋轉）對裁切外框（clipBounds）取範圍，寫進 out。比 cropToClip 寬鬆：四邊形只碰到外框的角落時會多留一點，
 * 多留的由著色器丟掉。回傳 false＝沒有重疊。
 */
export function cropToBox(ox: number, oy: number, ux: number, vy: number, box: Float64Array, at: number, out: CropRange): boolean {
    out.s0 = Math.max(0, (box[at] - ox) / ux);
    out.s1 = Math.min(1, (box[at + 2] - ox) / ux);
    out.t0 = Math.max(0, (box[at + 1] - oy) / vy);
    out.t1 = Math.min(1, (box[at + 3] - oy) / vy);
    return out.s0 < out.s1 && out.t0 < out.t1;
}

export interface CropRange {
    /** 裁切區域（外擴 margin）在 (s, t) 的外框，已夾在 [0, 1] */
    s0: number;
    s1: number;
    t0: number;
    t1: number;
    /** 裁切區域（不外擴）在 (s, t) 的多邊形：poly[0 .. polyCount × 2) 是 s、t 交錯的頂點；只有 cropToClip 的 wantPoly 為 true 才填 */
    poly: Float64Array;
    polyCount: number;
}

export function createCropRange(): CropRange {
    return { s0: 0, s1: 0, t0: 0, t1: 0, poly: new Float64Array(MAX_POLY_VERTS * 2), polyCount: 0 };
}

const bufA = new Float64Array(MAX_POLY_VERTS * 2);
const bufB = new Float64Array(MAX_POLY_VERTS * 2);

/** 把 src[0..n) 對 d(s,t)＝a·s＋b·t＋c ≥ 0 這個半平面裁切，結果寫進 dst，回傳頂點數 */
function clipPoly(src: Float64Array, n: number, a: number, b: number, c: number, dst: Float64Array): number {
    let m = 0;
    for (let i = 0; i < n; i++) {
        const j = i + 1 === n ? 0 : i + 1;
        const sx = src[i * 2];
        const sy = src[i * 2 + 1];
        const ex = src[j * 2];
        const ey = src[j * 2 + 1];
        const ds = a * sx + b * sy + c;
        const de = a * ex + b * ey + c;
        const sIn = ds >= 0;
        if (sIn) {
            dst[m * 2] = sx;
            dst[m * 2 + 1] = sy;
            m++;
        }
        if (sIn !== (de >= 0)) {
            const k = ds / (ds - de);
            dst[m * 2] = sx + (ex - sx) * k;
            dst[m * 2 + 1] = sy + (ey - sy) * k;
            m++;
        }
    }
    return m;
}

/** clipSquare 最近一次的結果所在的暫存陣列（模組內共用，下一次呼叫就被覆寫） */
let clipped = bufA;

/** 單位正方形對 count 個半平面（每個以 margin 外擴）裁切，結果在 clipped 暫存陣列裡，回傳頂點數 */
function clipSquare(
    ox: number, oy: number, ux: number, uy: number, vx: number, vy: number,
    planes: ArrayLike<number>, start: number, count: number, margin: number,
): number {
    let src = bufA;
    let dst = bufB;
    src[0] = 0; src[1] = 0;
    src[2] = 1; src[3] = 0;
    src[4] = 1; src[5] = 1;
    src[6] = 0; src[7] = 1;
    let n = 4;
    for (let p = 0; p < count && n > 0; p++) {
        const base = start + p * BRIDGE_PLANE_FLOATS;
        const nx = planes[base];
        const ny = planes[base + 1];
        const a = nx * ux + ny * uy;
        const b = nx * vx + ny * vy;
        // 外擴 margin 世界 px：半平面的距離是 |n|·px（描邊接角的分角線乘了 HARD_EDGE，不是單位法向量）
        const c = nx * ox + ny * oy + planes[base + 2] + margin * Math.sqrt(nx * nx + ny * ny);
        n = clipPoly(src, n, a, b, c, dst);
        const t = src;
        src = dst;
        dst = t;
    }
    clipped = src;
    return n;
}

/**
 * 四邊形 (ox, oy)＋s·(ux, uy)＋t·(vx, vy) 對 planes[start ..] 的 count 個半平面（nx·x＋ny·y＋c ≥ 0 是裡面，
 * 2D 世界 px）裁切，外框外擴 margin（世界 px），寫進 out。回傳 false＝外擴後也沒有任何可見範圍（整筆可以不畫）。
 * 探針可另外帶鋪設六角的半平面；一般 count 超過 R3D_BRIDGE.MAX_CLIP_PLANES 的部分不算（著色器也不套）。wantPoly＝true 才另外填不外擴的多邊形（量測用）。
 */
export function cropToClip(
    ox: number, oy: number, ux: number, uy: number, vx: number, vy: number,
    planes: ArrayLike<number>, start: number, count: number, margin: number, out: CropRange, wantPoly = false, hexPlanes = 0,
): boolean {
    const used = Math.min(count, R3D_BRIDGE.MAX_CLIP_PLANES + hexPlanes);
    if (wantPoly) {
        // 先算不外擴的（暫存陣列會被下一次 clipSquare 覆寫，先複製出來）
        const tightN = clipSquare(ox, oy, ux, uy, vx, vy, planes, start, used, 0);
        out.poly.set(clipped.subarray(0, tightN * 2));
        out.polyCount = tightN;
    }
    const n = clipSquare(ox, oy, ux, uy, vx, vy, planes, start, used, margin);
    // 少於 3 個頂點（相切成點或線）沒有面積，當成空
    if (n < 3) {
        out.s0 = out.s1 = out.t0 = out.t1 = 0;
        return false;
    }
    const buf = clipped;
    let s0 = 1;
    let s1 = 0;
    let t0 = 1;
    let t1 = 0;
    for (let i = 0; i < n; i++) {
        const s = buf[i * 2];
        const t = buf[i * 2 + 1];
        if (s < s0) s0 = s;
        if (s > s1) s1 = s;
        if (t < t0) t0 = t;
        if (t > t1) t1 = t;
    }
    out.s0 = s0;
    out.s1 = s1;
    out.t0 = t0;
    out.t1 = t1;
    return true;
}
