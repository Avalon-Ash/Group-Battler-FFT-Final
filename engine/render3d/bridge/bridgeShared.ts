// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShared — 畫家橋 3D 側共用的常數                     ║
// ║  職責：四邊形的頂點與索引數，由 Geometry、Layer、量測共用。║
// ║  來源圖的寬高在紀錄裡（BridgeQuad），讀法是 BridgeFrame 的 ║
// ║  imageWidth／imageHeight。                                 ║
// ╚══════════════════════════════════════════════════════════╝

export const BRIDGE_VERTICES_PER_QUAD = 4;
/** 一筆四邊形的索引（兩個三角形） */
export const BRIDGE_QUAD_INDICES = [0, 1, 2, 0, 2, 3] as const;
export const BRIDGE_INDICES_PER_QUAD = BRIDGE_QUAD_INDICES.length;
