// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShared — 畫家橋 3D 側共用的常數與來源圖尺寸         ║
// ║  職責：集中四邊形索引數與 CanvasImageSource 寬高讀取，     ║
// ║        避免 BridgeGeometry、BridgeTextures、BridgeLayer    ║
// ║        各自重複定義。                                      ║
// ║  下游：BridgeGeometry、BridgeTextures、BridgeLayer。       ║
// ║  半平面分組與缺省距離由 Geometry、著色器、量測共用。     ║
// ║  [ARCH] 讀寬高不用 instanceof（node 測試傳假物件）：       ║
// ║  有 naturalWidth／naturalHeight 就用它，否則用 width／     ║
// ║  height。不碰 DOM、不碰 2D context。                       ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_BRIDGE } from '../../../constants/render3d';

export const BRIDGE_VERTICES_PER_QUAD = 4;
/** 一筆四邊形的索引（兩個三角形） */
export const BRIDGE_QUAD_INDICES = [0, 1, 2, 0, 2, 3] as const;
export const BRIDGE_INDICES_PER_QUAD = BRIDGE_QUAD_INDICES.length;
/** 在常用的六邊形後另起一組，只有多於六條邊的筆才須上傳後面兩組。 */
const CLIP_GROUP_ENDS = [4, 6, 8, R3D_BRIDGE.MAX_CLIP_PLANES];
export const BRIDGE_CLIP_GROUP_SIZES = CLIP_GROUP_ENDS.map((end, i) => end - (CLIP_GROUP_ENDS[i - 1] ?? 0));
/** 沒用到的半平面距離（2D 世界 px），片段著色器算出的覆蓋率是 1。 */
export const BRIDGE_CLIP_INSIDE = 1e6;

/** 來源圖的原始像素寬：圖片用 naturalWidth，其餘（畫布、假物件）用 width */
export function getBridgeImageWidth(image: CanvasImageSource): number {
    if ('naturalWidth' in image && typeof image.naturalWidth === 'number') return image.naturalWidth;
    if ('width' in image && typeof image.width === 'number') return image.width;
    return 0;
}

/** 來源圖的原始像素高：圖片用 naturalHeight，其餘（畫布、假物件）用 height */
export function getBridgeImageHeight(image: CanvasImageSource): number {
    if ('naturalHeight' in image && typeof image.naturalHeight === 'number') return image.naturalHeight;
    if ('height' in image && typeof image.height === 'number') return image.height;
    return 0;
}
