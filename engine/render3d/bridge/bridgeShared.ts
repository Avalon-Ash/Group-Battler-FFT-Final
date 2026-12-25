// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShared — 畫家橋 3D 側共用的常數                     ║
// ║  職責：四邊形索引數、半平面分組與缺省距離，由 Geometry、   ║
// ║        Layer、著色器、量測共用。                           ║
// ║  來源圖的寬高在紀錄裡（BridgeQuad），讀法是 BridgeFrame 的 ║
// ║  imageWidth／imageHeight。                                 ║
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
