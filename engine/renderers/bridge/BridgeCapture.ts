// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeCapture — 畫家橋的記錄端（ADR 0038、0039）          ║
// ║  職責：讓現有的 painter 在記錄畫布上照原樣跑一次，把記到   ║
// ║        的每一筆貼圖與純色填色寫成 BridgeFrame 的紀錄       ║
// ║        （2D 世界座標、平面標記、所屬的段）。               ║
// ║  上游：RenderPipeline.bridgeInputs（這一幀排好的 op、單位  ║
// ║        快照、狀態零件層、單位的繪製入口）；記錄畫布是      ║
// ║        lighting/MaskRecorder（和舊打光通道的遮罩串流共用   ║
// ║        同一個改寫 context 的機制，不另寫一份）。           ║
// ║  下游：engine/render3d/bridge（只吃紀錄）。                ║
// ║  [ARCH] 這個檔只由新渲染器（延後載入）與工具 import：      ║
// ║  進入點不 import 它。                                      ║
// ║  [ARCH] 不畫的：地塊本體與地表細節、單位本體精靈與屍體     ║
// ║  精靈（3D 畫）、單位的影子貼圖（真的陰影取代）、殘影、     ║
// ║  剪影、貼地鋪設與懸空平面（DRAPE，第二階段）、AURA op 補   ║
// ║  畫的詠唱環前半（它屬於懸空平面）。                        ║
// ║  [ARCH] 單位身上的貼地零件可以浮在空中（護盾的環、頭頂的   ║
// ║  光圈）：它畫在腳底上方多高，水平面就在地面上方多高        ║
// ║  （planeY＝腳下高度＋max(0, 腳底的繪製 Y − 四邊形中心的    ║
// ║  繪製 Y)）。這是從位置推的近似：環的中心在單位軸線上時     ║
// ║  是對的；繞著單位轉的小零件會把前後的偏移當成高低。要      ║
// ║  精確得讓 drawPart 自己帶高度，還沒做。                    ║
// ║  [ARCH] 不對齊裝置像素：記錄的座標是 op 的原始畫點         ║
// ║  （舊管線的 RenderDispatcher.snap 是為了 2D 的格線）。     ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import type { BridgeInputs } from '../RenderPipeline';
import {
    BRIDGE_SEGMENT_PLANE, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, bridgeBlendOf,
    type BridgePlaneKind, type BridgeSegmentKind,
} from './BridgeFrame';
import { MaskRecorder, NO_CLIP } from '../lighting/MaskRecorder';
import { RenderDispatcher } from '../RenderDispatcher';
import { RenderOpType } from '../RenderList';
import { GridOverlays } from '../grid/GridOverlays';

/** 這一段不屬於任何單位（flush 的 floorDrawY） */
const NO_FLOOR = Number.NEGATIVE_INFINITY;
/** 平行四邊形的中心＝原點加兩條邊各一半 */
const HALF = 0.5;
/** 世界座標單位矩陣（記錄畫布起始變換，不含鏡頭） */
const IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrixReadOnly;

/** 讀取來源圖的原始寬高（圖片用 naturalWidth／naturalHeight，畫布與其他用 width／height），寫進 out 不配置 */
function readImageSize(img: CanvasImageSource, out: { w: number; h: number }): void {
    if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
        out.w = img.naturalWidth;
        out.h = img.naturalHeight;
        return;
    }
    if (typeof HTMLVideoElement !== 'undefined' && img instanceof HTMLVideoElement) {
        out.w = img.videoWidth;
        out.h = img.videoHeight;
        return;
    }
    if ('width' in img && 'height' in img) {
        const w = img.width;
        const h = img.height;
        out.w = typeof w === 'number' ? w : w.baseVal.value;
        out.h = typeof h === 'number' ? h : h.baseVal.value;
        return;
    }
    out.w = 0;
    out.h = 0;
}

export class BridgeCapture {
    private recorder: MaskRecorder | null = null;
    /** 同一次 begin／end 內，MaskRecorder 裁切序號 → BridgeFrame 裁切序號（去重、重用陣列） */
    private readonly clipMap: number[] = [];
    private readonly imgSize = { w: 0, h: 0 };

    /**
     * 把這一幀橋要畫的東西記進 out（先 out.reset()），回 out。紀錄的順序＝舊管線的繪製順序
     * （RenderList 的順序，最後是狀態零件層）。只讀 inputs，不畫到任何看得見的畫布、不改任何遊戲或表現層狀態。
     * @param inputs RenderPipeline.bridgeInputs()：要在同一幀的 prepareWorld 之後呼叫
     * @param layout 這一幀的版面（engine.mapConfig.layout）
     * @param t 這一幀的戰鬥時間（和舊管線畫這一幀用的同一個值）
     */
    public capture(inputs: BridgeInputs, layout: HexLayout, t: number, out: BridgeFrame): BridgeFrame {
        out.reset();
        const rec = this.recorder ?? (this.recorder = new MaskRecorder());
        const st = rec.stats;
        const prevNonBlit = st.nonBlit;
        const prevBadClip = st.badClip;
        const prevBadBlend = st.badBlend;
        const prevBadState = st.badState;

        const prevSnapDisabled = RenderDispatcher.setSnapDisabled(true);
        try {
            const { ops, units } = inputs;
            for (let i = 0; i < ops.count; i++) {
                const op = ops.ops[i];
                const type = op.type;
                if (type === RenderOpType.TERRAIN) {
                    if (op.z < 0) continue;
                    if (op.oStatus || op.oDanger || op.oHasUnit || (op.oLightCol && op.oLightInt > 0)) {
                        const ctx = rec.begin(IDENTITY, 1, 'source-over');
                        GridOverlays.drawOverlays(ctx, op.tx, op.ty, op.th, op.tsize, op.oStatus, op.oDanger, op.oLightCol, op.oLightInt,
                            false, '', false, false, false, op.oHasUnit, op.tq, op.tr, op.time, layout);
                        this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.TILE_OVERLAY, op.y - (op.ty - op.th), op.y + op.sortBias);
                    }
                } else if (type === RenderOpType.OVERLAY) {
                    const ctx = rec.begin(IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.OVERLAY, op.y - (op.ty - op.th), op.y + op.sortBias);
                } else if (type === RenderOpType.HAZARD) {
                    if (!op.oHazard) continue;
                    const ctx = rec.begin(IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.HAZARD, op.y - op.ty, op.y + op.sortBias);
                } else if (type === RenderOpType.OBSTACLE) {
                    const ctx = rec.begin(IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.OBSTACLE, op.y - op.ty, op.y + op.sortBias);
                } else if (type === RenderOpType.UNIT || type === RenderOpType.CORPSE) {
                    const agent = op.agent;
                    if (!agent || agent.hp <= 0 || op.uSilhouette) continue;
                    const frame = op.unitFrame;
                    const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                    const uprightY = frame ? frame.sortY + frame.sortBias : op.y + op.sortBias;
                    const floorY = frame ? frame.drawY : op.ty;

                    units.drawBridgePart(rec.begin(IDENTITY, 1, 'source-over'), 'PEDESTAL', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    this.flush(rec, rec.end(), out, floorY, BridgeSegment.PEDESTAL, groundY, uprightY);

                    units.drawBridgePart(rec.begin(IDENTITY, 1, 'source-over'), 'CORE_BEHIND', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    this.flush(rec, rec.end(), out, floorY, BridgeSegment.CORE_BEHIND, groundY, uprightY);

                    units.drawBridgePart(rec.begin(IDENTITY, 1, 'source-over'), 'UNIT_ATTACH', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    this.flush(rec, rec.end(), out, floorY, BridgeSegment.UNIT_ATTACH, groundY, uprightY);

                    units.drawBridgePart(rec.begin(IDENTITY, 1, 'source-over'), 'CORE_FRONT', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    this.flush(rec, rec.end(), out, floorY, BridgeSegment.CORE_FRONT, groundY, uprightY);
                } else if (type === RenderOpType.AURA) {
                    if (!op.agent) continue;
                    const frame = op.unitFrame;
                    const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                    units.drawAura(rec.begin(IDENTITY, 1, 'source-over'), op.agent, op.tx, op.ty, op.time, layout, null);
                    this.flush(rec, rec.end(), out, frame ? frame.drawY : op.ty, BridgeSegment.AURA, groundY, op.y + op.sortBias);
                } else if (type === RenderOpType.VFX) {
                    if (!op.particle) continue;
                    const ctx = rec.begin(IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.VFX, op.y - op.ty, op.y + op.sortBias);
                } else if (type === RenderOpType.PROJECTILE) {
                    const ctx = rec.begin(IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.PROJECTILE, op.y - op.pVisY, op.y + op.sortBias);
                }
            }

            const { frames, status, isTileValid } = inputs;
            const tileValid = isTileValid ?? undefined;
            const list = frames.list;
            for (let i = 0; i < list.length; i++) {
                const frame = list[i];
                const groundY = frame.sortY - frame.drawY;
                const uprightY = frame.sortY + frame.sortBias;
                status.drawUnit(rec.begin(IDENTITY, 1, 'source-over'), frame, t, layout, tileValid);
                this.flush(rec, rec.end(), out, frame.floorY, BridgeSegment.STATUS, groundY, uprightY);
            }
        } finally {
            RenderDispatcher.setSnapDisabled(prevSnapDisabled);
        }

        out.stats.nonBlit += st.nonBlit - prevNonBlit;
        out.stats.badClip += st.badClip - prevBadClip;
        out.stats.badBlend += st.badBlend - prevBadBlend;
        out.stats.badState += st.badState - prevBadState;
        return out;
    }

    /**
     * 把 MaskRecorder 剛記下的 n 筆換成 BridgeFrame 的四邊形紀錄。
     * @param floorDrawY 所屬單位腳底的繪製 Y（單位身上的段）；不屬於單位的段傳 NO_FLOOR
     */
    private flush(
        rec: MaskRecorder,
        n: number,
        out: BridgeFrame,
        floorDrawY: number,
        segment: BridgeSegmentKind,
        groundPlaneY: number,
        uprightPlaneY: number
    ): void {
        if (n === 0) return;
        const clipStates = rec.clipStateCount;
        const clipMap = this.clipMap;
        if (clipMap.length < clipStates) clipMap.length = clipStates;
        for (let c = 0; c < clipStates; c++) clipMap[c] = NO_BRIDGE_CLIP;

        const defaultPlane = BRIDGE_SEGMENT_PLANE[segment];
        const size = this.imgSize;

        for (let i = 0; i < n; i++) {
            const b = rec.at(i);
            const blend = bridgeBlendOf(b.compositeOp);
            if (blend === null) {
                out.stats.badBlend++;
                continue;
            }

            const whole = rec.isWhole(b);
            const natural = rec.isNatural(b);
            if (whole || natural) readImageSize(b.image, size);
            const sx = whole ? 0 : b.sx;
            const sy = whole ? 0 : b.sy;
            const sw = whole ? size.w : b.sw;
            const sh = whole ? size.h : b.sh;
            const dw = natural ? size.w : b.dw;
            const dh = natural ? size.h : b.dh;

            let clipId = NO_BRIDGE_CLIP;
            if (b.clip !== NO_CLIP) {
                clipId = clipMap[b.clip];
                if (clipId === NO_BRIDGE_CLIP) {
                    clipId = out.addClip(rec.clipPlaneBuffer(), rec.clipPlaneStart(b.clip), rec.clipPlaneCount(b.clip));
                    clipMap[b.clip] = clipId;
                }
            }

            const plane: BridgePlaneKind = b.plane === BridgePlane.GROUND || b.plane === BridgePlane.UPRIGHT
                ? b.plane
                : defaultPlane;

            const q = out.next(b.image);
            q.sx = sx; q.sy = sy; q.sw = sw; q.sh = sh;
            q.ox = b.a * b.dx + b.c * b.dy + b.e;
            q.oy = b.b * b.dx + b.d * b.dy + b.f;
            q.ux = b.a * dw;
            q.uy = b.b * dw;
            q.vx = b.c * dh;
            q.vy = b.d * dh;
            q.alpha = b.alpha;
            q.r = b.cr; q.g = b.cg; q.b = b.cb;
            q.blend = blend;
            q.plane = plane;
            if (plane !== BridgePlane.GROUND) q.planeY = uprightPlaneY;
            // 單位身上浮在空中的貼地零件：畫在腳底上方多高，水平面就高多少（檔頭）
            else if (floorDrawY === NO_FLOOR) q.planeY = groundPlaneY;
            else q.planeY = groundPlaneY + Math.max(0, floorDrawY - (q.oy + (q.uy + q.vy) * HALF));
            q.segment = segment;
            q.clip = clipId;
        }
    }
}
