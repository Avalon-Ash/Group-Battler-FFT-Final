// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeDrape — 畫家橋記錄端的貼地鋪設（ADR 0039）          ║
// ║  職責：把 GroundDrapeLayer 這一幀登記的鋪設特效（法陣、    ║
// ║        震波、施法預警、詠唱環）寫成 BridgeFrame 的紀錄：   ║
// ║        貼頂面的「逐成員、逐格」各一組貼地四邊形，裁成那    ║
// ║        一格的六角；懸空平面（詠唱環）整個成員一組，不裁。  ║
// ║  上游：BridgeCapture 畫到 TERRAIN op 時呼叫（順序和舊管線  ║
// ║        的 RenderDispatcher 一樣：格線標示之後）。          ║
// ║  [ARCH] 成員的畫法只跑一次：每個成員每幀在 MaskRecorder    ║
// ║  上畫一次（原點＝成員中心），紀錄留在這個檔的暫存裡，      ║
// ║  逐格只複製紀錄、加位移與裁切；不逐格重跑 painter。        ║
// ║  [ARCH] 不合成離屏圖、不讀三色層：舊管線的合成圖是為了     ║
// ║  省 Canvas 2D 的路徑裁切，3D 這邊裁切在片段著色器算。      ║
// ║  [ARCH] 混合（近似）：舊管線先把同一種混合的成員合成一     ║
// ║  張圖再用那個混合貼回。這裡每筆紀錄的混合：成員的混合      ║
// ║  是 screen 或 lighter 時＝成員的混合；是 source-over 時＝  ║
// ║  那一筆自己的混合。                                        ║
// ║  [ARCH] 高度：貼頂面的 planeY＝那一格頂面的高度            ║
// ║  （op.y −（op.ty − op.th），和 TILE_OVERLAY 同一個式子）； ║
// ║  懸空平面的 planeY＝成員的 planeZ，被較高的地塊與單位      ║
// ║  擋住交給深度測試（舊管線的「高過平面的格不畫」「施法者    ║
// ║  那格只畫後半、前半由 AURA op 補」在這裡都不需要）。       ║
// ║  [ARCH] 只讀 GroundDrapeLayer：不改它的任何狀態，不碰      ║
// ║  drawOnTile／maskOnTile（舊管線與打光通道照舊）。          ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';

/** 一格的六角裁切有幾個半平面 */
export const DRAPE_HEX_PLANES = 6;

/**
 * 把「中心 (cx, cy)、未投影半徑 hexR 的那一格頂面六角」寫成 DRAPE_HEX_PLANES 個半平面（每個 BRIDGE_PLANE_FLOATS 個數：
 * a、b、c，a·x ＋ b·y ＋ c ≥ 0 是裡面；(a, b) 是單位長），從 out[offset] 起寫。座標是 2D 世界 px（畫出來的位置），
 * 六角在 Y 方向照 ISO_SCALE_Y 壓扁；頂點的位置和 HexGeometry 畫這一格頂面用的是同一組（layout 決定平頂或尖頂）。
 * hexR 由呼叫端給（鋪設用 DRAPE_HEX_RADIUS：格子半徑加 GROUND_DRAPE.CLIP_EXPAND_PX）。
 */
export function writeDrapeHexClip(out: Float32Array, offset: number, cx: number, cy: number, hexR: number, layout: HexLayout): void {
    void out; void offset; void cx; void cy; void hexR; void layout;
    throw new Error('writeDrapeHexClip: not implemented');
}
