// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeCapture — 畫家橋的記錄端（ADR 0038、0039）          ║
// ║  職責：讓現有的 painter 在記錄畫布上照原樣跑一次，把記到   ║
// ║        的每一筆貼圖與純色填色寫成 BridgeFrame 的紀錄       ║
// ║        （2D 世界座標、平面標記、所屬的段）。               ║
// ║  上游：RenderPipeline.bridgeInputs（這一幀排好的 op、單位  ║
// ║        快照、狀態零件層、單位的繪製入口）；記錄畫布是      ║
// ║        lighting/MaskRecorder（原為 2D 遮罩串流的記錄端，   ║
// ║        同一個改寫 context 的機制，不另寫一份）。           ║
// ║  下游：engine/render3d/bridge（只吃紀錄）。                ║
// ║  [ARCH] 這個檔只由新渲染器（延後載入）與工具 import：      ║
// ║  進入點不 import 它。                                      ║
// ║  [ARCH] 不畫的：地塊本體與地表細節、單位本體精靈與屍體     ║
// ║  精靈（3D 畫）、單位的影子貼圖（真的陰影取代）、殘影、     ║
// ║  剪影、AURA op 補畫的詠唱環前半（drawAura 傳 frame = null，║
// ║  不重複畫；完整詠唱環已作為懸空平面經 BridgeDrape 記錄在   ║
// ║  DRAPE 段）。                                              ║
// ║  [ARCH] 貼地鋪設與懸空平面（DRAPE，BridgeDrape）：TERRAIN  ║
// ║  op 畫完格線標示之後依序接鋪設；施法者格不在本幀 TERRAIN   ║
// ║  op 時於 op 迴圈結束後補 emit 懸空平面。                   ║
// ║  [ARCH] 棋座（PEDESTAL）的水平面＝腳下高度，不推算。       ║
// ║  [ARCH] 單位身上的貼地零件可以浮在空中（護盾的環、頭頂的   ║
// ║  光圈）：它畫在腳底上方多高，水平面就在地面上方多高        ║
// ║  （planeY＝腳下高度＋max(0, 腳底的繪製 Y − 四邊形中心的    ║
// ║  繪製 Y)）。這是從位置推的近似：環的中心在單位軸線上時     ║
// ║  是對的；繞著單位轉的小零件會把前後的偏移當成高低。要      ║
// ║  精確得讓 drawPart 自己帶高度，還沒做。                    ║
// ║  [ARCH] 奧義命中光爆（ULT_IMPACT）最後逐顆記：加法直立面，  ║
// ║  planeY＝地面 Y＋這一顆的半徑（整顆在命中點前面，下半截     ║
// ║  不會被自己腳下的地面切掉；前方的高地塊仍會擋住它）。       ║
// ║  [ARCH] 不對齊裝置像素：記錄的座標是 op 的原始畫點         ║
// ║  （舊管線的 RenderDispatcher.snap 是為了 2D 的格線）。     ║
// ║  [ARCH] 危害區直出（HazardEmit，seams.md 包 1）：HAZARD op ║
// ║  不經記錄畫布，用 HazardPainter.layout 直接寫進同一個      ║
// ║  frame 的同一個位置（op 迴圈裡）；層序＝RenderList 的序。  ║
// ║  setHazardMode 切換（OFF 照舊記錄；CHECK 兩條都跑比對）。  ║
// ║  [ARCH] 事件光只觀察同一批已記錄的 PartSpec 光源，沿用   ║
// ║  四邊形的平面與裁切；候選緩衝每次 capture 清空重用。     ║
// ║  [ARCH] 預警格（縮圈）在 3D 用自己的外觀 R3D_WARNING_LOOK： ║
// ║  記錄期間 GridOverlays.setWarningLook 換上、finally 還原。  ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import type { BridgeInputs } from '../RenderPipeline';
import {
    BRIDGE_SEGMENT_PLANE, BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, bridgeBlendOf,
    type BridgePlaneKind, type BridgeSegmentKind,
} from './BridgeFrame';
import { BRIDGE_IDENTITY, BridgeDrape, isDrawableImage } from './BridgeDrape';
import { MaskRecorder, NO_CLIP } from '../lighting/MaskRecorder';
import { RenderDispatcher } from '../RenderDispatcher';
import { RenderOpType } from '../RenderList';
import { HazardPainter } from '../grid/painters/HazardPainter';
import {
    HazardDirectMode, HazardEmitter, compareQuadRanges, createHazardCheckStats,
    type HazardCheckStats, type HazardDirectModeKind,
} from './HazardEmit';
import { GridOverlays } from '../grid/GridOverlays';
import { R3D_WARNING_LOOK } from '../../../constants/render3d';
import type { Particle } from '../../presentation/vfx/state';
import type { EventLightCandidates } from './EventLightCandidates';

/** 這一段不屬於任何單位（flush 的 floorDrawY） */
const NO_FLOOR = Number.NEGATIVE_INFINITY;
/** 平行四邊形的中心＝原點加兩條邊各一半 */
const HALF = 0.5;

export class BridgeCapture {
    private recorder: MaskRecorder | null = null;
    private readonly drape = new BridgeDrape();
    /** 同一次 begin／end 內，MaskRecorder 裁切序號 → BridgeFrame 裁切序號（去重、重用陣列） */
    private readonly clipMap: number[] = [];
    private readonly imgSize = { w: 0, h: 0 };
    private readonly hazardEmitter = new HazardEmitter();
    private hazardMode: HazardDirectModeKind = HazardDirectMode.ON;
    private obstacleSkip: ((type: string) => boolean) | null = null;
    private particleSkip: ((p: Particle) => boolean) | null = null;
    /** CHECK 模式下直出那一份的暫存 frame（和記錄畫布那份比對，用完即丟） */
    private hazardScratch: BridgeFrame | null = null;

    constructor(private readonly lights: EventLightCandidates | null = null) {}
    /** CHECK 模式的累計比對結果 */
    public readonly hazardCheck: HazardCheckStats = createHazardCheckStats();

    /** 危害區怎麼記：ON＝直出、OFF＝記錄畫布、CHECK＝兩條都跑比對（紀錄照記錄畫布） */
    public setHazardMode(mode: HazardDirectModeKind): void {
        this.hazardMode = mode;
    }

    /** 哪些障礙物種類不記錄（新渲染器改用模型畫的那幾種，ObstacleLayer.handles）；null＝全部照舊記錄精靈 */
    public setObstacleSkip(skip: ((type: string) => boolean) | null): void {
        this.obstacleSkip = skip;
    }

    /** 哪些粒子不記錄（新渲染器即時運算的奧義，LiveUlts.handles）；null＝全部記錄 */
    public setParticleSkip(skip: ((p: Particle) => boolean) | null): void {
        this.particleSkip = skip;
    }

    public getHazardMode(): HazardDirectModeKind {
        return this.hazardMode;
    }

    /**
     * 把這一幀橋要畫的東西記進 out（先 out.reset()），回 out。紀錄的順序＝舊管線的繪製順序
     * （RenderList 的順序，最後是狀態零件層）。只讀 inputs，不畫到任何看得見的畫布、不改任何遊戲或表現層狀態。
     * @param inputs RenderPipeline.bridgeInputs()：要在同一幀的 prepareWorld 之後呼叫
     * @param layout 這一幀的版面（engine.mapConfig.layout）
     * @param t 這一幀的戰鬥時間（和舊管線畫這一幀用的同一個值）
     */
    public capture(inputs: BridgeInputs, layout: HexLayout, t: number, out: BridgeFrame): BridgeFrame {
        out.reset();
        this.lights?.reset();
        const rec = this.recorder ?? (this.recorder = new MaskRecorder(this.lights !== null));
        const st = rec.stats;
        const prevNonBlit = st.nonBlit;
        const prevBadClip = st.badClip;
        const prevBadBlend = st.badBlend;
        const prevBadState = st.badState;

        const prevSnapDisabled = RenderDispatcher.setSnapDisabled(true);
        const prevWarningLook = GridOverlays.setWarningLook(R3D_WARNING_LOOK);
        try {
            const { ops, units, drape } = inputs;
            this.drape.prepare(drape, rec, layout, t, out);
            for (let i = 0; i < ops.count; i++) {
                const op = ops.ops[i];
                const type = op.type;
                if (type === RenderOpType.TERRAIN) {
                    if (op.z < 0) continue;
                    if (op.oStatus || op.oDanger || op.oHasUnit || (op.oLightCol && op.oLightInt > 0)) {
                        const ctx = rec.begin(BRIDGE_IDENTITY, 1, 'source-over');
                        GridOverlays.drawOverlays(ctx, op.tx, op.ty, op.th, op.tsize, op.oStatus, op.oDanger, op.oLightCol, op.oLightInt,
                            false, '', false, false, false, op.oHasUnit, op.tq, op.tr, op.time, layout);
                        this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.TILE_OVERLAY, op.y - (op.ty - op.th), op.y + op.sortBias);
                    }
                    this.drape.onTile(drape, op, layout, out, this.lights);
                } else if (type === RenderOpType.OVERLAY) {
                    const ctx = rec.begin(BRIDGE_IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.OVERLAY, op.y - (op.ty - op.th), op.y + op.sortBias);
                } else if (type === RenderOpType.HAZARD) {
                    if (!op.oHazard) continue;
                    const groundY = op.y - op.ty;
                    const uprightY = op.y + op.sortBias;
                    if (this.hazardMode === HazardDirectMode.ON) {
                        // 直出：寫進這一幀同一個 frame 的這個位置（橋→火→橋的先後由此保留）
                        this.hazardEmitter.begin(out, groundY, uprightY, this.lights);
                        HazardPainter.layout(this.hazardEmitter, op.tx, op.ty, op.oHazard, op.tq, op.tr, op.time, layout);
                        continue;
                    }
                    const l0 = out.count;
                    const ctx = rec.begin(BRIDGE_IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.HAZARD, groundY, uprightY);
                    if (this.hazardMode === HazardDirectMode.CHECK) {
                        const scratch = this.hazardScratch ?? (this.hazardScratch = new BridgeFrame());
                        scratch.reset();
                        this.hazardEmitter.begin(scratch, groundY, uprightY);
                        HazardPainter.layout(this.hazardEmitter, op.tx, op.ty, op.oHazard, op.tq, op.tr, op.time, layout);
                        compareQuadRanges(this.hazardCheck, out, l0, out.count, scratch, 0, scratch.count, `HAZARD ${op.oHazard.type} (${op.tq},${op.tr})`);
                    }
                } else if (type === RenderOpType.OBSTACLE) {
                    if (this.obstacleSkip?.(op.ttype)) continue;
                    const ctx = rec.begin(BRIDGE_IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.OBSTACLE, op.y - op.ty, op.y + op.sortBias);
                } else if (type === RenderOpType.UNIT || type === RenderOpType.CORPSE) {
                    const agent = op.agent;
                    if (!agent || agent.hp <= 0 || op.uSilhouette) continue;
                    const frame = op.unitFrame;
                    const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                    const uprightY = frame ? frame.sortY + frame.sortBias : op.y + op.sortBias;
                    const floorY = frame ? frame.drawY : op.ty;

                    units.drawBridgePart(rec.begin(BRIDGE_IDENTITY, 1, 'source-over'), 'PEDESTAL', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    // 棋座貼在腳下那一格的地面：不套「懸空的貼地零件」的高度推算（它的圖畫在腳底上方幾 px，推算會把它抬到小腿）
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.PEDESTAL, groundY, uprightY);

                    units.drawBridgePart(rec.begin(BRIDGE_IDENTITY, 1, 'source-over'), 'CORE_BEHIND', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    this.flush(rec, rec.end(), out, floorY, BridgeSegment.CORE_BEHIND, groundY, uprightY);

                    units.drawBridgePart(rec.begin(BRIDGE_IDENTITY, 1, 'source-over'), 'CORE_FRONT', agent, op.tx, op.ty, op.time, op.uSelected, layout, op.th, frame);
                    this.flush(rec, rec.end(), out, floorY, BridgeSegment.CORE_FRONT, groundY, uprightY);
                } else if (type === RenderOpType.AURA) {
                    if (!op.agent) continue;
                    const frame = op.unitFrame;
                    const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                    units.drawAura(rec.begin(BRIDGE_IDENTITY, 1, 'source-over'), op.agent, op.tx, op.ty, op.time, layout, null);
                    this.flush(rec, rec.end(), out, frame ? frame.drawY : op.ty, BridgeSegment.AURA, groundY, op.y + op.sortBias);
                } else if (type === RenderOpType.VFX) {
                    if (!op.particle || this.particleSkip?.(op.particle)) continue;
                    const ctx = rec.begin(BRIDGE_IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.VFX, op.y - op.ty, op.y + op.sortBias);
                } else if (type === RenderOpType.PROJECTILE) {
                    const ctx = rec.begin(BRIDGE_IDENTITY, 1, 'source-over');
                    RenderDispatcher.dispatch(ctx, op, layout, t, units);
                    this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.PROJECTILE, op.y - op.pVisY, op.y + op.sortBias);
                }
            }
            this.drape.flushRemaining(out, this.lights);

            const { frames, status, isTileValid } = inputs;
            const tileValid = isTileValid ?? undefined;
            const list = frames.list;
            for (let i = 0; i < list.length; i++) {
                const frame = list[i];
                const groundY = frame.sortY - frame.drawY;
                const uprightY = frame.sortY + frame.sortBias;
                status.drawUnit(rec.begin(BRIDGE_IDENTITY, 1, 'source-over'), frame, t, layout, tileValid);
                this.flush(rec, rec.end(), out, frame.floorY, BridgeSegment.STATUS, groundY, uprightY);
            }

            const { ultWorld } = inputs;
            const impacts = ultWorld.activeImpacts(t);
            for (let i = 0; i < impacts.length; i++) {
                const imp = impacts[i];
                ultWorld.drawImpact(rec.begin(BRIDGE_IDENTITY, 1, 'source-over'), imp, t);
                this.flush(rec, rec.end(), out, NO_FLOOR, BridgeSegment.ULT_IMPACT, 0, imp.y + ultWorld.impactRadius(imp, t));
            }
        } finally {
            RenderDispatcher.setSnapDisabled(prevSnapDisabled);
            GridOverlays.setWarningLook(prevWarningLook);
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
            if (!isDrawableImage(b.image, size)) continue;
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
            if (b.light) this.lights?.addQuad(out, q, b.light, b.lightU, b.lightV, b.lightScale);
        }
    }
}
