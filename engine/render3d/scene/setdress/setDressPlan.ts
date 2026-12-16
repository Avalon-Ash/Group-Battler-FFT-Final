// ╔══════════════════════════════════════════════════════════╗
// ║  setDressPlan — S4 島緣佈景的擺位（純函式）                ║
// ║  職責：開局當下記下島的範圍（captureSetDressSite），再算   ║
// ║        主地標放哪、每一塊在哪（planSetDress）。            ║
// ║  上游：格集合、高度、路格數與障礙物數讀 MapSystem；地標的  ║
// ║        拼法在 R3D_SETDRESS.LANDMARKS。                     ║
// ║  [ARCH] 座標協議 RenderSpec §15「島緣佈景」：輸出是未投影  ║
// ║  的世界座標加高度（世界像素）：格心取                      ║
// ║  WorldSpace.groundOfHex，換成場景位置只經                  ║
// ║  WorldSpace.fromUnprojected；本檔不自己換算。              ║
// ║  [ARCH] 每一塊照畫面的左右、前後擺，不跟島緣轉。          ║
// ║  [ARCH] 不占格：錨點在島外 GAP_PX，所有塊的地面點最近的格  ║
// ║  都不在開局的格集合裡。橫向畫面照預設取景哪裡有空挑：島的  ║
// ║  取景長寬比（同 GAME_CAMERA_FIT 的填充）比 SIDE_ASPECT 窄 ║
// ║  ＝左右有空，放在最側那一格外、前後在後排與島心之間       ║
// ║  （DEPTH）；否則＝上方有空，放在後緣一側的島邊上（從側角   ║
// ║  算 ALONG）往外。                                          ║
// ║  [ARCH] 直立畫面（placement＝BACK_BEHIND，ADR 0047）：島   ║
// ║  比畫面寬、兩側在畫面外，錨點改到後排的正後方（離島心     ║
// ║  BEHIND.ASIDE_PX、後排往後 BEHIND.GAP_PX）。               ║
// ║  [ARCH] 縮圈不動：位置只由 SetDressSite 決定，它在地圖重建 ║
// ║  （map.generation）時記一次；之後格被拿掉不重算。          ║
// ║  [ARCH] 一圈小浮島（R3D_SETDRESS.RING）：島心往外、外接    ║
// ║  半徑再加 GAP_PX，前方的放低（FRONT_DROP_PX）；離主地標    ║
// ║  太近的位置空著。                                          ║
// ║  [ARCH] 落瀑（fall）的源頭掛在地標錨點上，跟著地標走；    ║
// ║  沙條的位置由 fallStreak 從時間算，沒有跨幀狀態。          ║
// ║  [ARCH] 外觀層不碰模擬：亂數只用座標雜湊（floatXorHash2）。║
// ╚══════════════════════════════════════════════════════════╝

import { GAME_CAMERA_FIT, HEX_SIZE } from '../../../../constants';
import { R3D_SETDRESS, type R3dSetDressFall, type R3dSetDressLandmark, type R3dSetDressPiece } from '../../../../constants/render3d';
import type { TerrainAmbienceBiome } from '../../../../types';
import { floatXorHash2 } from '../../../math/hash';
import type { MapSystem } from '../../../systems/map';
import { HexUtils, type MapConfig } from '../../../utils';
import { WorldSpace } from '../../WorldSpace';

/** 佈景要讀的地圖資料 */
export type SetDressMap = Pick<MapSystem, 'mapKeys' | 'roads' | 'obstacles' | 'getHeightByKey'>;

/** 開局當下島的範圍（未投影的世界座標）；之後縮圈不改它 */
export interface SetDressSite {
    /** 島後緣那一排最靠左、最靠右的格心，與最左、最右的格心 */
    backLeft: { x: number; y: number };
    backRight: { x: number; y: number };
    left: { x: number; y: number };
    right: { x: number; y: number };
    /** 所有格心的平均（只用來判斷哪邊是島外） */
    centre: { x: number; y: number };
    /** 開局當下每個格心（未投影）；用來算島在某個方向的邊緣 */
    centres: readonly { x: number; y: number }[];
    /** 開局當下這張圖的摘要（座標雜湊的輸入）：障礙物與路格的格座標各加總成一個整數（ADR 0047：只用格數的話沒有路的地形每場都一樣） */
    digestA: number;
    digestB: number;
    /** 最高的地面（世界像素） */
    topHeightPx: number;
    /** 0～1：放左後還是右後 */
    side: number;
    /** 預設取景框住的範圍的寬 ÷ 高（螢幕像素；格心與地面高度，加上 GAME_CAMERA_FIT.PAD_HEXES 的填充，同 useGameCamera.centerCamera） */
    fitAspect: number;
}

/** 一個佈景物的位置：地面點（未投影）、地面高度 */
export interface SetDressAnchor {
    role: 'LANDMARK' | 'ISLET';
    x: number;
    y: number;
    heightPx: number;
}

/** 地標放哪：島後緣一側（橫向畫面），或後排的正後方（直立畫面，島的兩側在畫面外） */
export type SetDressPlacement = 'BACK_SIDE' | 'BACK_BEHIND';

/** 擺好的一塊：地面點（未投影）、底的高度，其餘照 R3dSetDressPiece（它的左右軸＝世界 x，前後軸＝世界 y 的反向） */
export interface SetDressPlaced {
    piece: R3dSetDressPiece;
    x: number;
    y: number;
    heightPx: number;
}

/** 落瀑的源頭：地面點（未投影）、源頭的高度；沙從這裡往下流 spec.LENGTH_PX */
export interface SetDressFall {
    spec: R3dSetDressFall;
    x: number;
    y: number;
    heightPx: number;
}

/** 某一刻的一條沙條：相對源頭的左右位移、上下兩端（往下為負，世界像素）、寬度倍率 */
export interface FallStreak {
    aside: number;
    top: number;
    bottom: number;
    width: number;
}

export interface SetDressPlan {
    anchors: readonly SetDressAnchor[];
    placed: readonly SetDressPlaced[];
    fall: SetDressFall | null;
}

/** 摘要裡每一格貢獻的整數範圍 */
const DIGEST_RANGE = 4096;
const EMPTY_PLAN: SetDressPlan = { anchors: [], placed: [], fall: null };

/**
 * 第 index 條沙條在 timeSec 的樣子（純函式，沒有跨幀狀態）：從源頭冒出來、往下流、到底端被截短後消失，再從頭來。
 * 上下兩端永遠在 [-LENGTH_PX, 0] 之內；越往下越靠中間、越細（整束收成 END_WIDTH 倍）。
 */
export function fallStreak(spec: R3dSetDressFall, index: number, timeSec: number, out: FallStreak): FallStreak {
    const length = spec.STREAK_PX[0] + floatXorHash2(index, 0, spec.SEED) * (spec.STREAK_PX[1] - spec.STREAK_PX[0]);
    const speed = spec.SPEED_PX[0] + floatXorHash2(index, 1, spec.SEED) * (spec.SPEED_PX[1] - spec.SPEED_PX[0]);
    const travel = spec.LENGTH_PX + length;
    const cycle = floatXorHash2(index, 2, spec.SEED) + (Math.max(0, timeSec) * speed) / travel;
    const head = (cycle - Math.floor(cycle)) * travel;
    out.top = -Math.max(0, head - length);
    out.bottom = -Math.min(spec.LENGTH_PX, head);
    const depth = -(out.top + out.bottom) / 2 / spec.LENGTH_PX;
    out.width = 1 - (1 - spec.END_WIDTH) * depth;
    out.aside = (floatXorHash2(index, 3, spec.SEED) * 2 - 1) * spec.HALF_WIDTH_PX * out.width;
    return out;
}

/** 記下開局當下島的範圍；沒有格回 null */
export function captureSetDressSite(map: SetDressMap, mapConfig: MapConfig): SetDressSite | null {
    const centres: { x: number; y: number }[] = [];
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let top = 0;
    let backLeft: { x: number; y: number } | null = null;
    let backRight: { x: number; y: number } | null = null;
    let left: { x: number; y: number } | null = null;
    let right: { x: number; y: number } | null = null;
    let screenTop = Infinity;
    let screenBottom = -Infinity;
    for (const key of map.mapKeys) {
        const hex = HexUtils.parseKey(key);
        const at = WorldSpace.groundOfHex(hex.q, hex.r, mapConfig);
        centres.push(at);
        count++;
        sumX += at.x;
        sumY += at.y;
        const height = map.getHeightByKey(key);
        top = Math.max(top, height);
        const screenY = WorldSpace.screenYOfUnprojected(at.y, height);
        screenTop = Math.min(screenTop, screenY);
        screenBottom = Math.max(screenBottom, screenY);
        // 後緣那一排（y 最小）的兩端；最左、最右那一排裡最靠後的
        if (!backLeft || at.y < backLeft.y || (at.y === backLeft.y && at.x < backLeft.x)) backLeft = at;
        if (!backRight || at.y < backRight.y || (at.y === backRight.y && at.x > backRight.x)) backRight = at;
        if (!left || at.x < left.x || (at.x === left.x && at.y < left.y)) left = at;
        if (!right || at.x > right.x || (at.x === right.x && at.y < right.y)) right = at;
    }
    if (!backLeft || !backRight || !left || !right) return null;
    // 這張圖的摘要：和走訪順序無關（加總），障礙物或路換了位置就不同
    let digestA = map.roads.size;
    let digestB = map.obstacles.size;
    for (const key of map.obstacles.keys()) {
        const hex = HexUtils.parseKey(key);
        digestA += Math.floor(floatXorHash2(hex.q, hex.r, R3D_SETDRESS.SIDE_SEED) * DIGEST_RANGE);
    }
    for (const key of map.roads) {
        const hex = HexUtils.parseKey(key);
        digestB += Math.floor(floatXorHash2(hex.r, hex.q, R3D_SETDRESS.SIDE_SEED) * DIGEST_RANGE);
    }
    const centre = { x: sumX / count, y: sumY / count };
    const pad = HEX_SIZE * GAME_CAMERA_FIT.PAD_HEXES;
    return {
        backLeft, backRight, left, right,
        centre,
        centres,
        digestA,
        digestB,
        topHeightPx: top,
        side: floatXorHash2(digestA, digestB, R3D_SETDRESS.SIDE_SEED),
        fitAspect: (right.x - left.x + pad) / (screenBottom - screenTop + pad),
    };
}

/** 這張圖的佈景：沒登記的地形是空的 */
export function planSetDress(biome: TerrainAmbienceBiome, site: SetDressSite, placement: SetDressPlacement = 'BACK_SIDE'): SetDressPlan {
    const landmark = R3D_SETDRESS.LANDMARKS[biome];
    if (!landmark) return EMPTY_PLAN;
    const onLeft = site.side < R3D_SETDRESS.SIDE_SPLIT;
    const level = site.topHeightPx * landmark.LEVEL * (placement === 'BACK_BEHIND' ? 1 : R3D_SETDRESS.SIDE_LEVEL);
    const anchor = placement === 'BACK_BEHIND' ? behindAnchor(site, onLeft, level)
        : site.fitAspect < R3D_SETDRESS.SIDE_ASPECT ? sideAnchor(site, onLeft, level) : backSideAnchor(site, onLeft, level);
    const main = place(landmark, anchor, onLeft);
    return landmark.islets ? withRing(main, landmark.islets, site) : main;
}

/** 圍著主島的一圈小浮島（R3D_SETDRESS.RING）：位置、大小、高度都只由開局當下的島決定 */
function withRing(main: SetDressPlan, islets: readonly (readonly R3dSetDressPiece[])[], site: SetDressSite): SetDressPlan {
    const ring = R3D_SETDRESS.RING;
    const hash = (i: number, k: number) => floatXorHash2(site.digestA + i, site.digestB, ring.SEED + k);
    const landmark = main.anchors[0];
    const anchors = [...main.anchors];
    const placed = [...main.placed];
    const first = Math.floor(hash(0, 0) * islets.length);
    for (let i = 0; i < ring.COUNT; i++) {
        const angle = ((i + (hash(i, 1) - 0.5) * ring.ANGLE_JITTER) / ring.COUNT) * Math.PI * 2;
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);
        // 島在這個方向的邊緣＝格心在這個方向上最遠的投影
        let edge = 0;
        for (const c of site.centres) edge = Math.max(edge, (c.x - site.centre.x) * dirX + (c.y - site.centre.y) * dirY);
        const reach = edge + ring.GAP_PX[0] + hash(i, 2) * (ring.GAP_PX[1] - ring.GAP_PX[0]);
        const x = site.centre.x + dirX * reach;
        const y = site.centre.y + dirY * reach;
        if (Math.hypot(x - landmark.x, y - landmark.y) < ring.CLEAR_PX) continue;
        // sin > 0＝在島的前方（靠鏡頭）：越靠前放越低
        const front = Math.max(0, Math.sin(angle));
        const heightPx = hash(i, 3) * site.topHeightPx * (1 - front) - ring.FRONT_DROP_PX * front;
        const scale = ring.SCALE[0] + hash(i, 4) * (ring.SCALE[1] - ring.SCALE[0]);
        anchors.push({ role: 'ISLET', x, y, heightPx });
        for (const piece of islets[(first + i) % islets.length]) {
            placed.push({
                piece: { ...piece, h: piece.h * scale, half: piece.half ? [piece.half[0] * scale, piece.half[1] * scale] : undefined },
                x: x + piece.a * scale,
                y: y - piece.o * scale,
                heightPx: heightPx + piece.u * scale,
            });
        }
    }
    return { anchors, placed, fall: main.fall };
}

/** 直立畫面：後排的正後方，離島心左右 ASIDE_PX */
function behindAnchor(site: SetDressSite, onLeft: boolean, heightPx: number): SetDressAnchor {
    const behind = R3D_SETDRESS.BEHIND;
    return {
        role: 'LANDMARK',
        x: site.centre.x + (onLeft ? -behind.ASIDE_PX : behind.ASIDE_PX),
        y: site.backLeft.y - behind.GAP_PX,
        heightPx,
    };
}

/** 橫向、左右有空（島的取景比畫面窄）：最側那一格再往外 GAP_PX，前後落在後排與島心之間（DEPTH） */
function sideAnchor(site: SetDressSite, onLeft: boolean, heightPx: number): SetDressAnchor {
    const side = onLeft ? site.left : site.right;
    return {
        role: 'LANDMARK',
        x: side.x + (onLeft ? -R3D_SETDRESS.GAP_PX : R3D_SETDRESS.GAP_PX),
        y: site.backLeft.y + (site.centre.y - site.backLeft.y) * R3D_SETDRESS.DEPTH,
        heightPx,
    };
}

/** 橫向、上方有空（島的取景比畫面寬）：島後緣一側的島邊上、從側角算 ALONG 的那一點往外 */
function backSideAnchor(site: SetDressSite, onLeft: boolean, heightPx: number): SetDressAnchor {
    const corner = onLeft ? site.left : site.right;
    const back = onLeft ? site.backLeft : site.backRight;
    // 後緣那一側的島邊：從最側邊的格到後排的端點；越靠側角在畫面上越低（上緣常被預設取景切掉）
    const midX = corner.x + (back.x - corner.x) * R3D_SETDRESS.ALONG;
    const midY = corner.y + (back.y - corner.y) * R3D_SETDRESS.ALONG;
    let alongX = back.x - corner.x;
    let alongY = back.y - corner.y;
    const length = Math.hypot(alongX, alongY) || 1;
    alongX /= length;
    alongY /= length;
    let outX = -alongY;
    let outY = alongX;
    if (outX * (midX - site.centre.x) + outY * (midY - site.centre.y) < 0) {
        outX = -outX;
        outY = -outY;
    }
    return {
        role: 'LANDMARK',
        x: midX + outX * R3D_SETDRESS.GAP_PX,
        y: midY + outY * R3D_SETDRESS.GAP_PX,
        heightPx,
    };
}

function place(landmark: R3dSetDressLandmark, anchor: SetDressAnchor, onLeft: boolean): SetDressPlan {
    // 每一塊照畫面的左右、前後擺（不跟島緣轉）：柱廊正面對鏡頭
    const placed = landmark.pieces.map((piece): SetDressPlaced => ({
        piece,
        x: anchor.x + piece.a,
        y: anchor.y - piece.o,
        heightPx: anchor.heightPx + piece.u,
    }));
    const fall = landmark.fall
        ? { spec: landmark.fall, x: anchor.x + (onLeft ? -landmark.fall.a : landmark.fall.a), y: anchor.y - landmark.fall.o, heightPx: anchor.heightPx + landmark.fall.u }
        : null;
    return { anchors: [anchor], placed, fall };
}
