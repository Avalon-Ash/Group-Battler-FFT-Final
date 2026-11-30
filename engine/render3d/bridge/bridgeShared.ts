// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShared — 畫家橋 3D 側共用的常數與來源圖尺寸         ║
// ║  職責：集中四邊形索引數與 CanvasImageSource 寬高讀取，     ║
// ║        避免 BridgeGeometry、BridgeTextures、BridgeLayer    ║
// ║        各自重複定義。                                      ║
// ║  下游：BridgeGeometry、BridgeTextures、BridgeLayer。       ║
// ║  [ARCH] 讀寬高不用 instanceof（node 測試傳假物件）：       ║
// ║  有 naturalWidth／naturalHeight 就用它，否則用 width／     ║
// ║  height。不碰 DOM、不碰 2D context。                       ║
// ╚══════════════════════════════════════════════════════════╝

/** 一筆四邊形的索引數（兩個三角形：0-1-2、0-2-3） */
export const BRIDGE_INDICES_PER_QUAD = 6;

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
