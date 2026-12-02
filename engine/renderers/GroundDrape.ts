// ╔══════════════════════════════════════════════════════════╗
// ║  GroundDrape — 貼地鋪設層（FFT 風格：法陣鋪在每格頂面）    ║
// ║  職責：本幀的大型平貼特效（法陣、震波、龜裂…）不進 RenderList ║
// ║        排序，登記在這裡；RenderDispatcher 畫每個 TERRAIN op  ║
// ║        時，貼到該格頂面六邊形、貼合該格高度與漂浮位移。     ║
// ║  [ARCH] 規則見 engine/renderers/RenderSpec.ts §1、§2、§9：    ║
// ║  鋪設特效不是排序 op，所以沒有「單位站在法陣上」的排序環；    ║
// ║  站在該格的單位在該格 TERRAIN 之後才畫，棋座壓在法陣上       ║
// ║  （ART_SPEC §13）。分類與參數：constants/vfx.ts GROUND_DRAPE。    ║
// ║  池化：懸空平面的畫布組每幀借還一次，不綁在登記項的位置上：     ║
// ║  同時有幾個平面就只有幾組（綁位置時平面換個位置就多一組，      ║
// ║  iPhone 解析度實測 208 張、737 MB，分頁被回收，2026-11-04）。   ║
// ║  每 CANVAS_TRIM_FRAMES 幀檢查一次：沒用到的釋放（寬高設 0），   ║
// ║  需求遠小於容量的縮小。                                       ║
// ║  除了粒子，也接受「繪製函式＋單位」（施法 AOE 地面預警），    ║
// ║  一律走離屏畫布；函式是靜態參考，不每幀配置閉包。            ║
// ║  懸空平面（planeZ，詠唱環）：不貼頂面，而是以固定高度逐格裁切；║
// ║  頂面高過平面的格子不畫（被擋住），施法者那格只畫後半，前半  ║
// ║  由 AURA op 在施法者之後補畫（RenderSpec §9）。              ║
// ║  不用路徑裁切（iPhone 上是最貴的一步）：貼頂面的特效依混合    ║
// ║  模式合成一張圖，懸空平面各自一張，都與預烘六角遮罩合成成     ║
// ║  三色層（DrapeHexMask），逐格只貼矩形。                       ║
// ║  打光的特效遮罩那一趟（maskOnTile，ADR 0034）：同一段逐格邏輯， ║
// ║  不貼進 Canvas 2D，交給 DrapeMaskSink（LightingPass）由 GL 畫：  ║
// ║  平面成員在暫存裡再畫一次，每格裁成六角（不讀三色層）。         ║
// ╚══════════════════════════════════════════════════════════╝

import type { Particle } from "../presentation/vfx/state";
import type { HexLayout } from "../../types";
import { ParticleRenderer } from "../presentation/vfx/renderers/ParticleRenderer";
import { GROUND_DRAPE, ISO_SCALE_Y, RENDER_QUALITY } from "../../constants";
import type { RenderOp } from "./RenderList";
import { applyHexMask, tileMaskColor } from "./DrapeHexMask";
import { isMemoryConstrainedDevice } from "./RenderQuality";
import { createRawCanvas } from "../graphics/CanvasUtils";
import type { Agent } from "../core/Agent";

/** 以單位為參數、畫在原點（特效中心＝地平面）的貼地繪製函式。必須是靜態函式參考（不每幀建立閉包）。 */
export type DrapePainter = (ctx: CanvasRenderingContext2D, agent: Agent, battleTime: number, layout: HexLayout) => void;

/** GroundDrapeLayer 單一成員的唯讀資料（由 readMember 填進呼叫端暫存，每幀零配置） */
export interface DrapeMemberInfo {
    x: number;
    footY: number;
    reach: number;
    /** NaN＝貼頂面；有限數＝懸空平面高度 */
    planeZ: number;
    ownQ: number;
    ownR: number;
    blend: GlobalCompositeOperation;
}

/**
 * 打光的特效遮罩那一趟（LightingPass，ADR 0034）：鋪設不貼進 Canvas 2D，交給 sink 由 GL 畫，格子、範圍、
 * 混合都照世界那一趟（maskOnTile 和 drawOnTile 共用同一段）。每個平面本幀第一次用到時 beginPlane 開一張暫存
 * （像素＝平面畫布的像素），回記錄畫布，成員照世界那一趟的畫法再畫一次；每一格 tile 一筆：來源矩形＝平面畫布
 * 像素、目的＝局部座標、混合、鋪設六角的中心（局部，即三色層烘遮罩時的那一格）；rw > 0 時另加矩形裁切
 * （施法者那格的後半）。
 */
export interface DrapeMaskSink {
    hasPlane(key: object): boolean;
    beginPlane(key: object, w: number, h: number): CanvasRenderingContext2D | null;
    endPlane(): void;
    tile(key: object, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number,
        blend: GlobalCompositeOperation, hx: number, hy: number, rx: number, ry: number, rw: number, rh: number): void;
}

interface DrapeEntry {
    p: Particle | null;
    /** 非粒子的鋪設來源（與 p 擇一） */
    painter: DrapePainter | null;
    painterAgent: Agent | null;
    /** 懸空平面的繪製用高度（NaN＝貼在各格頂面）；ownQ／ownR＝施法者腳下格（只畫後半） */
    planeZ: number;
    ownQ: number;
    ownR: number;
    /** 特效中心的世界 X（螢幕 X） */
    x: number;
    /** 特效中心的足跡 Y（含轉場位移，不含高度與漂浮） */
    footY: number;
    /** 未投影的涵蓋半徑（已乘 REACH_MARGIN）：判斷哪些格被蓋到 */
    reach: number;
    /** 邏輯像素的半寬／半高（含餘量）：離屏畫布範圍 */
    extW: number;
    extH: number;
    progress: number;
    // ── 離屏畫布（只有懸空平面用；貼頂面的進合成圖） ──
    canvas: HTMLCanvasElement | null;
    cctx: CanvasRenderingContext2D | null;
    /** 本幀已畫好的區域（裝置像素）與縮放；drawnStamp !== 當前幀代表尚未畫 */
    drawnStamp: number;
    drawnW: number;
    drawnH: number;
    drawnScale: number;
    /** 這一幀借到的畫布組；canvas、cctx、layers、layerCtxs 都指向它 */
    surface: PlaneSurface | null;
    /** 與預烘六角遮罩合成後的三色層（DrapeHexMask），用到才建；layerStamps 記每層本幀是否已合成 */
    layers: (HTMLCanvasElement | null)[];
    layerCtxs: (CanvasRenderingContext2D | null)[];
    layerStamps: number[];
}

/** 懸空平面的一組畫布（來源圖加三色層）；每幀借還，同時有幾個平面就只有幾組 */
interface PlaneSurface {
    canvas: HTMLCanvasElement;
    cctx: CanvasRenderingContext2D | null;
    layers: (HTMLCanvasElement | null)[];
    layerCtxs: (CanvasRenderingContext2D | null)[];
    /** 本次整理週期內實際需要的最大寬高（裝置像素）；整理時據此縮小或釋放，然後歸零 */
    peakW: number;
    peakH: number;
}

/** 預烘遮罩的三色層與來源圖（DrapeEntry 與 DrapePlane 共用同一套合成） */
type MaskHolder = Pick<DrapeEntry, 'canvas' | 'drawnW' | 'drawnH' | 'drawnScale' | 'layers' | 'layerCtxs' | 'layerStamps'>;

/** 同一種混合模式的貼頂面特效合成的一張圖：不管場上幾個特效，每幀都只有這張加三色層 */
interface DrapePlane extends MaskHolder {
    blend: GlobalCompositeOperation;
    cctx: CanvasRenderingContext2D | null;
    /** 這張圖左上角的世界座標（足跡平面，不含高度與漂浮） */
    minX: number;
    minY: number;
    /** 本幀登記到這張圖的特效與其涵蓋範圍聯集 */
    members: DrapeEntry[];
    maxX: number;
    maxY: number;
    peakW: number;
    peakH: number;
    /** 這格已經貼過了（一格只貼一次，涵蓋它的特效都已合在圖裡） */
    lastTile: number;
}

const NO_LAYERS: (HTMLCanvasElement | null)[] = [];
const NO_LAYER_CTXS: (CanvasRenderingContext2D | null)[] = [];

function createEntry(): DrapeEntry {
    return {
        p: null, painter: null, painterAgent: null, planeZ: NaN, ownQ: 0, ownR: 0, x: 0, footY: 0, reach: 0, extW: 0, extH: 0, progress: 0,
        canvas: null, cctx: null, drawnStamp: -1, drawnW: 0, drawnH: 0, drawnScale: 1, surface: null,
        layers: NO_LAYERS, layerCtxs: NO_LAYER_CTXS, layerStamps: [-1, -1, -1],
    };
}

/** 離屏畫布單邊上限：觸控裝置較低，避免合成圖加三色層吃太多記憶體 */
function maxCanvasPx(): number {
    return isMemoryConstrainedDevice() ? GROUND_DRAPE.MAX_CANVAS_PX_TOUCH : GROUND_DRAPE.MAX_CANVAS_PX;
}

export class GroundDrapeLayer {
    private readonly entries: DrapeEntry[] = [];
    private readonly planes = new Map<GlobalCompositeOperation, DrapePlane>();
    /** 這一幀沒人借的畫布組 */
    private readonly freeSurfaces: PlaneSurface[] = [];
    private planesStamp = -1;
    private tileToken = 0;
    private count = 0;
    private stamp = 0;

    /** 每幀提交之前呼叫一次 */
    public begin(): void {
        for (let i = 0; i < this.count; i++) this.returnSurface(this.entries[i]);
        this.count = 0;
        this.stamp++;
        if (this.stamp % GROUND_DRAPE.CANVAS_TRIM_FRAMES === 0) this.trimCanvases();
    }

    /** 整理離屏畫布：整個週期沒用到的釋放；容量超過需求 CANVAS_SHRINK_RATIO 倍的縮到需求大小 */
    private trimCanvases(): void {
        const step = GROUND_DRAPE.CANVAS_GROW_STEP_PX;
        for (const plane of this.planes.values()) {
            if (plane.peakW === 0 && plane.canvas) {
                for (const c of [plane.canvas, ...plane.layers]) {
                    if (c) { c.width = 0; c.height = 0; }
                }
                plane.canvas = null;
                plane.cctx = null;
                plane.layers = [null, null, null];
                plane.layerCtxs = [null, null, null];
            }
            plane.peakW = 0;
            plane.peakH = 0;
        }
        const free = this.freeSurfaces;
        let kept = 0;
        for (let i = 0; i < free.length; i++) {
            const s = free[i];
            const c = s.canvas;
            if (s.peakW === 0 || s.peakH === 0) {
                // 寬高設 0 才會立刻還回點陣記憶體（WebKit 不等 GC）
                for (const layer of s.layers) {
                    if (layer) { layer.width = 0; layer.height = 0; }
                }
                c.width = 0;
                c.height = 0;
                continue;
            }
            const needW = Math.ceil(s.peakW / step) * step;
            const needH = Math.ceil(s.peakH / step) * step;
            if (c.width * c.height > needW * needH * GROUND_DRAPE.CANVAS_SHRINK_RATIO) {
                c.width = needW;
                c.height = needH;
                for (const layer of s.layers) {
                    if (layer) { layer.width = needW; layer.height = needH; }
                }
            }
            s.peakW = 0;
            s.peakH = 0;
            free[kept++] = s;
        }
        free.length = kept;
    }

    /** 把這一項借的畫布組還回去 */
    private returnSurface(e: DrapeEntry): void {
        if (!e.surface) return;
        this.freeSurfaces.push(e.surface);
        e.surface = null;
        e.canvas = null;
        e.cctx = null;
        e.layers = NO_LAYERS;
        e.layerCtxs = NO_LAYER_CTXS;
    }

    /** 借一組畫布；沒有閒置的才新建 */
    private borrowSurface(e: DrapeEntry): PlaneSurface {
        let s = this.freeSurfaces.pop();
        if (!s) {
            const canvas = createRawCanvas();
            s = { canvas, cctx: canvas.getContext('2d'), layers: [null, null, null], layerCtxs: [null, null, null], peakW: 0, peakH: 0 };
        }
        e.surface = s;
        e.canvas = s.canvas;
        e.cctx = s.cctx;
        e.layers = s.layers;
        e.layerCtxs = s.layerCtxs;
        return s;
    }

    public get size(): number { return this.count; }

    /**
     * 唯讀讀取第 index 個成員的資料（填進呼叫端暫存 out，不配置）。
     * 超出範圍或沒有可繪來源回傳 false；不改變任何內部狀態。
     */
    public readMember(index: number, out: DrapeMemberInfo): boolean {
        if (index < 0 || index >= this.count) return false;
        const e = this.entries[index];
        if (!e.p && (!e.painter || !e.painterAgent)) return false;
        out.x = e.x;
        out.footY = e.footY;
        out.reach = e.reach;
        out.planeZ = e.planeZ;
        out.ownQ = e.ownQ;
        out.ownR = e.ownR;
        out.blend = !Number.isNaN(e.planeZ) ? GROUND_DRAPE.PLANE_BLEND : this.blendOf(e);
        return true;
    }

    /** 第 index 個成員是否蓋到這一格（與 onTile 共用同一個距離判斷，不改變任何內部狀態） */
    public coversTile(index: number, op: RenderOp): boolean {
        if (index < 0 || index >= this.count) return false;
        const e = this.entries[index];
        if (!e.p && (!e.painter || !e.painterAgent)) return false;
        return this.entryCoversTile(e, op.tx, op.y, op.tsize);
    }

    /** 把第 index 個成員畫在給定的 ctx 原點（原點＝成員中心，不改變任何內部狀態） */
    public paintEntry(index: number, ctx: CanvasRenderingContext2D, layout: HexLayout, battleTime: number): void {
        if (index < 0 || index >= this.count) return;
        this.paintMember(ctx, this.entries[index], layout, battleTime);
    }

    private entryCoversTile(e: DrapeEntry, tx: number, footY: number, hexR: number): boolean {
        const dx = tx - e.x;
        const dy = (footY - e.footY) / ISO_SCALE_Y;
        const reach = e.reach + hexR;
        return dx * dx + dy * dy <= reach * reach;
    }

    /** 此粒子型別是否以鋪設方式繪製（constants/vfx.ts GROUND_DRAPE.MODE；不在表內＝一般 op） */
    public static modeOf(type: string): 'DIRECT' | 'OFFSCREEN' | undefined {
        return GROUND_DRAPE.MODE[type];
    }

    public add(p: Particle, x: number, footY: number, halfW: number, progress: number): void {
        let e = this.entries[this.count];
        if (!e) { e = createEntry(); this.entries[this.count] = e; }
        this.count++;
        e.p = p;
        e.painter = null;
        e.painterAgent = null;
        e.planeZ = NaN;
        this.fill(e, x, footY, halfW);
        e.progress = progress;
    }

    /** 非粒子的貼地繪製（例：施法 AOE 預警）。painter 在原點畫出整個圖形，和粒子一起進合成圖。 */
    public addPainted(painter: DrapePainter, agent: Agent, x: number, footY: number, halfW: number): void {
        this.addEntryPainted(painter, agent, x, footY, halfW, NaN, 0, 0);
    }

    /**
     * 懸空平面（例：腰部高度的詠唱環）。planeZ＝平面的繪製用高度（已含施法者那格的漂浮位移）；
     * ownQ／ownR＝施法者腳下格：那格只畫平面的後半，前半由 AURA op 在施法者之後補畫。
     */
    public addPlane(painter: DrapePainter, agent: Agent, x: number, footY: number, halfW: number, planeZ: number, ownQ: number, ownR: number): void {
        this.addEntryPainted(painter, agent, x, footY, halfW, planeZ, ownQ, ownR);
    }

    private addEntryPainted(painter: DrapePainter, agent: Agent, x: number, footY: number, halfW: number, planeZ: number, ownQ: number, ownR: number): void {
        let e = this.entries[this.count];
        if (!e) { e = createEntry(); this.entries[this.count] = e; }
        this.count++;
        e.p = null;
        e.painter = painter;
        e.painterAgent = agent;
        e.planeZ = planeZ;
        e.ownQ = ownQ;
        e.ownR = ownR;
        // 繪製函式的零件外框（光暈、PAD）會略超出半徑，離屏畫布取正方形留餘量，避免上下被切成硬邊。
        this.fill(e, x, footY, halfW);
        e.extW = e.extH = halfW * GROUND_DRAPE.PAINTER_EXTENT + GROUND_DRAPE.CANVAS_PAD_PX;
        e.progress = 0;
    }

    private fill(e: DrapeEntry, x: number, footY: number, halfW: number): void {
        e.x = x;
        e.footY = footY;
        e.reach = halfW * GROUND_DRAPE.REACH_MARGIN;
        e.extW = e.reach + GROUND_DRAPE.CANVAS_PAD_PX;
        e.extH = e.reach * ISO_SCALE_Y + GROUND_DRAPE.CANVAS_PAD_PX;
        e.drawnStamp = -1;
    }

    /**
     * 畫一個 TERRAIN op 的格子頂面上，所有蓋到它的鋪設特效。
     * 位置：特效的足跡 Y 加上「該格漂浮位移」、減去「該格高度」＝特效地平面貼在這格頂面。
     * 掉落中的地塊（op.z < 0）不畫。
     */
    public drawOnTile(ctx: CanvasRenderingContext2D, op: RenderOp, snapX: number, snapY: number, layout: HexLayout, battleTime: number): void {
        this.onTile(ctx, null, op, snapX, snapY, layout, battleTime);
    }

    /** 同 drawOnTile，畫進打光的特效遮罩（DrapeMaskSink）；要在同一幀世界那一趟畫過之後 */
    public maskOnTile(sink: DrapeMaskSink, op: RenderOp, snapX: number, snapY: number, layout: HexLayout, battleTime: number): void {
        this.onTile(null, sink, op, snapX, snapY, layout, battleTime);
    }

    private onTile(ctx: CanvasRenderingContext2D | null, sink: DrapeMaskSink | null, op: RenderOp, snapX: number, snapY: number, layout: HexLayout, battleTime: number): void {
        if (this.count === 0 || op.z < 0) return;
        const hexR = op.tsize;
        const topY = snapY - op.th;
        const bob = op.ty - op.y;
        if (ctx) this.renderPlanes(ctx, layout, battleTime);
        else if (this.planesStamp !== this.stamp) return;
        const tile = ++this.tileToken;
        let planes = 0;
        for (let i = 0; i < this.count; i++) {
            const e = this.entries[i];
            const p = e.p;
            if (!p && !e.painter) continue;
            if (!this.entryCoversTile(e, op.tx, op.y, hexR)) continue;
            if (!Number.isNaN(e.planeZ)) { planes++; continue; } // 懸空平面另一趟畫（不能套到頂面裁切）
            const plane = this.planes.get(this.blendOf(e));
            if (plane && plane.lastTile !== tile) {
                plane.lastTile = tile;
                this.blitPlane(ctx, plane, op, snapX, topY, hexR, layout, battleTime, sink);
            }
        }
        if (planes === 0) return;
        for (let i = 0; i < this.count; i++) {
            const e = this.entries[i];
            if (Number.isNaN(e.planeZ) || !e.painter) continue;
            if (!this.entryCoversTile(e, op.tx, op.y, hexR)) continue;
            this.drawPlaneOnTile(ctx, e, op, snapX, hexR, bob, layout, battleTime, sink);
        }
    }

    /**
     * 懸空平面在一格上的片段：平面高度上該格的六邊形（三色層的矩形）。該格頂面高過平面＝被擋住不畫；
     * 施法者那格只畫後半（平面中心線以上，矩形裁切），前半由 AURA op 補畫。
     */
    private drawPlaneOnTile(ctx: CanvasRenderingContext2D | null, e: DrapeEntry, op: RenderOp, snapX: number, hexR: number, bob: number, layout: HexLayout, battleTime: number, sink: DrapeMaskSink | null): void {
        const tileTop = op.th - bob;
        if (tileTop > e.planeZ + GROUND_DRAPE.PLANE_OCCLUDE_EPS) return;
        const clipY = Math.round(op.y - e.planeZ);
        const ox = Math.round(e.x);
        const oy = Math.round(e.footY - e.planeZ);
        // 施法者那格的後半：矩形裁切（寬 0＝沒有）
        const own = op.tq === e.ownQ && op.tr === e.ownR;
        const rx = snapX - hexR * 2, ry = clipY - hexR * 2, rw = own ? hexR * 4 : 0, rh = oy - ry;
        if (!ctx) {
            if (sink) this.blit(null, e, op, ox, oy, snapX, clipY, hexR, layout, battleTime, sink, rx, ry, rw, rh);
            return;
        }
        ctx.save();
        if (own) {
            ctx.beginPath();
            ctx.rect(rx, ry, rw, rh);
            ctx.clip();
        }
        this.blit(ctx, e, op, ox, oy, snapX, clipY, hexR, layout, battleTime, null, rx, ry, rw, rh);
        ctx.restore();
    }

    /** 成員照世界那一趟畫一次（ctx 的變換由呼叫端設在特效中心） */
    private paintMember(ctx: CanvasRenderingContext2D, e: DrapeEntry, layout: HexLayout, battleTime: number): void {
        if (e.p) ParticleRenderer.drawSingleParticle(ctx, e.p, 0, 0, e.progress, layout, battleTime);
        else if (e.painter && e.painterAgent) e.painter(ctx, e.painterAgent, battleTime, layout);
    }

    /** 貼頂面平面的成員畫進 octx（平面畫布的像素，縮放 s；混合＝平面的混合） */
    private paintPlane(octx: CanvasRenderingContext2D, plane: DrapePlane, s: number, layout: HexLayout, battleTime: number): void {
        for (const e of plane.members) {
            octx.setTransform(s, 0, 0, s, (Math.round(e.x) - plane.minX) * s, (Math.round(e.footY) - plane.minY) * s);
            octx.globalAlpha = 1;
            octx.globalCompositeOperation = plane.blend;
            this.paintMember(octx, e, layout, battleTime);
        }
        octx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /** 懸空平面畫進 octx（離屏畫布的像素：中心＝特效中心，縮放 drawnScale） */
    private paintRaised(octx: CanvasRenderingContext2D, e: DrapeEntry, layout: HexLayout, battleTime: number): void {
        octx.setTransform(e.drawnScale, 0, 0, e.drawnScale, e.drawnW / 2, e.drawnH / 2);
        this.paintMember(octx, e, layout, battleTime);
        octx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /** 特效遮罩那一趟：這個平面本幀的暫存（第一次用到時開，成員再畫一次）；開不了回 false */
    private maskPlane(sink: DrapeMaskSink, key: DrapePlane | DrapeEntry, layout: HexLayout, battleTime: number): boolean {
        if (sink.hasPlane(key)) return true;
        const rec = sink.beginPlane(key, key.drawnW, key.drawnH);
        if (!rec) return false;
        if ('members' in key) this.paintPlane(rec, key, key.drawnScale, layout, battleTime);
        else this.paintRaised(rec, key, layout, battleTime);
        sink.endPlane();
        return true;
    }

    private blendOf(e: DrapeEntry): GlobalCompositeOperation {
        return e.p?.blendMode || GROUND_DRAPE.PAINTER_BLEND;
    }

    /** 本幀第一次畫地塊時，把所有貼頂面特效依混合模式合成各一張圖 */
    private renderPlanes(ctx: CanvasRenderingContext2D, layout: HexLayout, battleTime: number): void {
        if (this.planesStamp === this.stamp) return;
        this.planesStamp = this.stamp;
        for (const plane of this.planes.values()) {
            plane.members.length = 0;
            plane.minX = plane.minY = Infinity;
            plane.maxX = plane.maxY = -Infinity;
            plane.drawnW = 0;
            plane.lastTile = -1;
        }
        for (let i = 0; i < this.count; i++) {
            const e = this.entries[i];
            if ((!e.p && !e.painter) || !Number.isNaN(e.planeZ)) continue;
            const blend = this.blendOf(e);
            let plane = this.planes.get(blend);
            if (!plane) {
                plane = {
                    blend, canvas: null, cctx: null, drawnW: 0, drawnH: 0, drawnScale: 1, minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity,
                    members: [], peakW: 0, peakH: 0, lastTile: -1, layers: [null, null, null], layerCtxs: [null, null, null], layerStamps: [-1, -1, -1],
                };
                this.planes.set(blend, plane);
            }
            plane.members.push(e);
            plane.minX = Math.min(plane.minX, e.x - e.extW);
            plane.maxX = Math.max(plane.maxX, e.x + e.extW);
            plane.minY = Math.min(plane.minY, e.footY - e.extH);
            plane.maxY = Math.max(plane.maxY, e.footY + e.extH);
        }

        const tf = ctx.getTransform();
        const deviceScale = Math.hypot(tf.a, tf.b) || 1;
        const maxPx = maxCanvasPx();
        const step = GROUND_DRAPE.CANVAS_GROW_STEP_PX;
        for (const plane of this.planes.values()) {
            if (plane.members.length === 0) continue;
            const worldW = plane.maxX - plane.minX;
            const worldH = plane.maxY - plane.minY;
            const s = Math.min(deviceScale, maxPx / worldW, maxPx / worldH);
            const w = Math.ceil(worldW * s);
            const h = Math.ceil(worldH * s);
            if (!plane.canvas) {
                plane.canvas = createRawCanvas();
                plane.cctx = plane.canvas.getContext('2d');
            }
            const octx = plane.cctx;
            if (!octx) continue;
            if (plane.canvas.width < w) plane.canvas.width = Math.ceil(w / step) * step;
            if (plane.canvas.height < h) plane.canvas.height = Math.ceil(h / step) * step;
            plane.peakW = Math.max(plane.peakW, w);
            plane.peakH = Math.max(plane.peakH, h);
            octx.setTransform(1, 0, 0, 1, 0, 0);
            octx.imageSmoothingEnabled = true;
            octx.imageSmoothingQuality = RENDER_QUALITY.IMAGE_SMOOTHING;
            octx.globalAlpha = 1;
            octx.globalCompositeOperation = 'source-over';
            octx.clearRect(0, 0, w, h);
            this.paintPlane(octx, plane, s, layout, battleTime);
            plane.drawnW = w;
            plane.drawnH = h;
            plane.drawnScale = s;
        }
    }

    /**
     * 合成圖貼到這一格：來源矩形以格子在足跡平面的位置取，貼到該格頂面。
     * sink（特效遮罩那一趟）：不讀三色層，交給 sink 裁成這一格的六角（中心＝三色層烘遮罩的那一點）。
     */
    private blitPlane(ctx: CanvasRenderingContext2D | null, plane: DrapePlane, op: RenderOp, snapX: number, topY: number, hexR: number, layout: HexLayout,
        battleTime: number, sink: DrapeMaskSink | null): void {
        if (plane.drawnW === 0) return;
        const s = plane.drawnScale;
        const originX = (op.tx - plane.minX) * s, originY = (op.y - plane.minY) * s;
        const pad = GROUND_DRAPE.CLIP_EXPAND_PX + 1;
        const halfW = hexR + pad;
        const halfH = hexR * ISO_SCALE_Y + pad;
        // 世界座標的格子外框，裁到合成圖範圍內；世界與頂面只差一個平移
        const wx0 = Math.max(op.tx - halfW, plane.minX);
        const wy0 = Math.max(op.y - halfH, plane.minY);
        const wx1 = Math.min(op.tx + halfW, plane.minX + plane.drawnW / s);
        const wy1 = Math.min(op.y + halfH, plane.minY + plane.drawnH / s);
        if (wx1 <= wx0 || wy1 <= wy0) return;
        const sx = (wx0 - plane.minX) * s, sy = (wy0 - plane.minY) * s, dx = snapX + (wx0 - op.tx), dy = topY + (wy0 - op.y);
        if (sink) {
            if (this.maskPlane(sink, plane, layout, battleTime)) {
                sink.tile(plane, sx, sy, (wx1 - wx0) * s, (wy1 - wy0) * s, dx, dy, wx1 - wx0, wy1 - wy0, plane.blend,
                    dx + (originX - sx) / s, dy + (originY - sy) / s, 0, 0, 0, 0);
            }
            return;
        }
        const layer = this.maskedLayer(plane, op, layout, originX, originY);
        if (!layer || !ctx) return;
        const prev = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = plane.blend;
        ctx.drawImage(layer, sx, sy, (wx1 - wx0) * s, (wy1 - wy0) * s, dx, dy, wx1 - wx0, wy1 - wy0);
        ctx.globalCompositeOperation = prev;
    }

    /**
     * 懸空平面的三色層貼到這一格：只複製與該格外框相交的部分。
     * sink（特效遮罩那一趟，世界那一趟已畫好離屏畫布）：交給 sink 裁成六角，(rx, ry, rw, rh) 是另加的矩形裁切。
     */
    private blit(ctx: CanvasRenderingContext2D | null, e: DrapeEntry, op: RenderOp, ox: number, oy: number, hexX: number, hexTopY: number, hexR: number, layout: HexLayout, battleTime: number,
        sink: DrapeMaskSink | null, rx: number, ry: number, rw: number, rh: number): void {
        if (ctx ? !this.ensureRendered(ctx, e, layout, battleTime) : e.drawnStamp !== this.stamp || e.drawnW === 0) return;
        const originX = e.drawnW / 2 + (op.tx - e.x) * e.drawnScale, originY = e.drawnH / 2 + (op.y - e.footY) * e.drawnScale;
        const s = e.drawnScale;
        const w = e.drawnW, h = e.drawnH;
        // 離屏畫布中心 (w/2, h/2) 對應世界 (ox, oy)
        const dx0 = ox - w / (2 * s);
        const dy0 = oy - h / (2 * s);
        const pad = GROUND_DRAPE.CLIP_EXPAND_PX + 1;
        const bx0 = hexX - hexR - pad, bx1 = hexX + hexR + pad;
        const bh = hexR * ISO_SCALE_Y + pad;
        const by0 = hexTopY - bh, by1 = hexTopY + bh;
        const ix0 = Math.max(dx0, bx0), ix1 = Math.min(dx0 + w / s, bx1);
        const iy0 = Math.max(dy0, by0), iy1 = Math.min(dy0 + h / s, by1);
        if (ix1 <= ix0 || iy1 <= iy0) return;
        const sx = (ix0 - dx0) * s, sy = (iy0 - dy0) * s;
        if (sink) {
            if (this.maskPlane(sink, e, layout, battleTime)) {
                sink.tile(e, sx, sy, (ix1 - ix0) * s, (iy1 - iy0) * s, ix0, iy0, ix1 - ix0, iy1 - iy0, GROUND_DRAPE.PLANE_BLEND,
                    ix0 + (originX - sx) / s, iy0 + (originY - sy) / s, rx, ry, rw, rh);
            }
            return;
        }
        const canvas = this.maskedLayer(e, op, layout, originX, originY);
        if (!canvas || !ctx) return;
        ctx.globalCompositeOperation = GROUND_DRAPE.PLANE_BLEND;
        ctx.drawImage(canvas, sx, sy, (ix1 - ix0) * s, (iy1 - iy0) * s, ix0, iy0, ix1 - ix0, iy1 - iy0);
    }

    /**
     * 本幀第一次需要這一色時，把離屏圖複製一份並套上預烘遮罩。格子與特效的相對位置和格高無關，
     * 所以同一層能給所有同色格用；矩形外框只碰得到相鄰格，而相鄰格在這層是透明的。
     */
    private maskedLayer(e: MaskHolder, op: RenderOp, layout: HexLayout, originX: number, originY: number): HTMLCanvasElement | null {
        const source = e.canvas;
        if (!source) return null;
        const k = tileMaskColor(op.tq, op.tr);
        if (e.layerStamps[k] === this.stamp) return e.layers[k];
        e.layerStamps[k] = this.stamp;
        let layer = e.layers[k];
        if (!layer) {
            layer = createRawCanvas();
            e.layers[k] = layer;
            e.layerCtxs[k] = layer.getContext('2d');
        }
        const lctx = e.layerCtxs[k];
        if (!lctx) return null;
        if (layer.width < source.width) layer.width = source.width;
        if (layer.height < source.height) layer.height = source.height;
        const w = e.drawnW, h = e.drawnH;
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.globalCompositeOperation = 'source-over';
        lctx.clearRect(0, 0, w, h);
        lctx.drawImage(source, 0, 0, w, h, 0, 0, w, h);
        return applyHexMask(lctx, layout, originX, originY, e.drawnScale, w, h) ? layer : null;
    }

    /** 本幀第一次需要時，把特效以目前裝置縮放畫進自己的離屏畫布（之後同一幀的其他格直接複製） */
    private ensureRendered(ctx: CanvasRenderingContext2D, e: DrapeEntry, layout: HexLayout, battleTime: number): boolean {
        if (e.drawnStamp === this.stamp) return e.drawnW > 0;
        e.drawnStamp = this.stamp;
        e.drawnW = 0;
        if (typeof document === 'undefined' || (!e.p && !e.painter)) return false;

        const tf = ctx.getTransform();
        const deviceScale = Math.hypot(tf.a, tf.b) || 1;
        const maxPx = isMemoryConstrainedDevice() ? GROUND_DRAPE.MAX_PLANE_PX_TOUCH : GROUND_DRAPE.MAX_CANVAS_PX;
        const s = Math.min(deviceScale, maxPx / (2 * e.extW), maxPx / (2 * e.extH));
        // 偶數寬高：中心落在整數裝置像素，貼回主畫布時與直接繪製對得上
        const w = Math.ceil(e.extW * s) * 2;
        const h = Math.ceil(e.extH * s) * 2;

        const surface = e.surface ?? this.borrowSurface(e);
        const c = surface.canvas;
        const octx = surface.cctx;
        if (!octx) return false;
        const step = GROUND_DRAPE.CANVAS_GROW_STEP_PX;
        if (c.width < w) c.width = Math.ceil(w / step) * step;
        if (c.height < h) c.height = Math.ceil(h / step) * step;
        if (w > surface.peakW) surface.peakW = w;
        if (h > surface.peakH) surface.peakH = h;

        octx.setTransform(1, 0, 0, 1, 0, 0);
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = RENDER_QUALITY.IMAGE_SMOOTHING;
        octx.globalAlpha = 1;
        octx.globalCompositeOperation = 'source-over';
        octx.clearRect(0, 0, w, h);
        e.drawnW = w;
        e.drawnH = h;
        e.drawnScale = s;
        this.paintRaised(octx, e, layout, battleTime);
        return true;
    }
}
