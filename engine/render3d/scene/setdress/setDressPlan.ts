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
// ║  [ARCH] 不占格：錨點在島後緣一側的邊中點往外 GAP_PX，所有  ║
// ║  塊的地面點最近的格都不在開局的格集合裡。                  ║
// ║  [ARCH] 縮圈不動：位置只由 SetDressSite 決定，它在地圖重建 ║
// ║  （map.generation）時記一次；之後格被拿掉不重算。          ║
// ║  [ARCH] 外觀層不碰模擬：亂數只用座標雜湊（floatXorHash2）。║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_SETDRESS, type R3dSetDressPiece } from '../../../../constants/render3d';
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
    /** 最高的地面（世界像素） */
    topHeightPx: number;
    /** 0～1：放左後還是右後 */
    side: number;
}

/** 一個佈景物的位置：地面點（未投影）、地面高度 */
export interface SetDressAnchor {
    role: 'LANDMARK' | 'SIDE';
    x: number;
    y: number;
    heightPx: number;
}

/** 擺好的一塊：地面點（未投影）、底的高度，其餘照 R3dSetDressPiece（它的左右軸＝世界 x，前後軸＝世界 y 的反向） */
export interface SetDressPlaced {
    piece: R3dSetDressPiece;
    x: number;
    y: number;
    heightPx: number;
}

export interface SetDressPlan {
    anchors: readonly SetDressAnchor[];
    placed: readonly SetDressPlaced[];
}

const EMPTY_PLAN: SetDressPlan = { anchors: [], placed: [] };

/** 記下開局當下島的範圍；沒有格回 null */
export function captureSetDressSite(map: SetDressMap, mapConfig: MapConfig): SetDressSite | null {
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let top = 0;
    let backLeft: { x: number; y: number } | null = null;
    let backRight: { x: number; y: number } | null = null;
    let left: { x: number; y: number } | null = null;
    let right: { x: number; y: number } | null = null;
    for (const key of map.mapKeys) {
        const hex = HexUtils.parseKey(key);
        const at = WorldSpace.groundOfHex(hex.q, hex.r, mapConfig);
        count++;
        sumX += at.x;
        sumY += at.y;
        top = Math.max(top, map.getHeightByKey(key));
        // 後緣那一排（y 最小）的兩端；最左、最右那一排裡最靠後的
        if (!backLeft || at.y < backLeft.y || (at.y === backLeft.y && at.x < backLeft.x)) backLeft = at;
        if (!backRight || at.y < backRight.y || (at.y === backRight.y && at.x > backRight.x)) backRight = at;
        if (!left || at.x < left.x || (at.x === left.x && at.y < left.y)) left = at;
        if (!right || at.x > right.x || (at.x === right.x && at.y < right.y)) right = at;
    }
    if (!backLeft || !backRight || !left || !right) return null;
    return {
        backLeft, backRight, left, right,
        centre: { x: sumX / count, y: sumY / count },
        topHeightPx: top,
        side: floatXorHash2(map.roads.size, map.obstacles.size, R3D_SETDRESS.SIDE_SEED),
    };
}

/** 這張圖的佈景：沒登記的地形是空的 */
export function planSetDress(biome: TerrainAmbienceBiome, site: SetDressSite): SetDressPlan {
    const landmark = R3D_SETDRESS.LANDMARKS[biome];
    if (!landmark) return EMPTY_PLAN;
    const onLeft = site.side < R3D_SETDRESS.SIDE_SPLIT;
    const corner = onLeft ? site.left : site.right;
    const back = onLeft ? site.backLeft : site.backRight;
    // 後緣那一側的島邊：從最側邊的格到後排的端點；地標在它的中點往外
    const midX = (corner.x + back.x) / 2;
    const midY = (corner.y + back.y) / 2;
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
    const anchor: SetDressAnchor = {
        role: 'LANDMARK',
        x: midX + outX * R3D_SETDRESS.GAP_PX,
        y: midY + outY * R3D_SETDRESS.GAP_PX,
        heightPx: site.topHeightPx * landmark.LEVEL,
    };
    // 每一塊照畫面的左右、前後擺（不跟島緣轉）：柱廊正面對鏡頭
    const placed = landmark.pieces.map((piece): SetDressPlaced => ({
        piece,
        x: anchor.x + piece.a,
        y: anchor.y - piece.o,
        heightPx: anchor.heightPx + piece.u,
    }));
    return { anchors: [anchor], placed };
}
