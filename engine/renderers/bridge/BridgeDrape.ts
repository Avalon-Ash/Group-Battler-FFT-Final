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
// ║  [ARCH] 紀錄仍是整個成員的四邊形加那一格的六角裁切；光柵化   ║
// ║  面積的收縮在 3D 那一側（BridgeGeometry.build 的 crop），    ║
// ║  所以這裡的紀錄位置不受影響。                              ║
// ║  [ARCH] 只讀 GroundDrapeLayer：不改它的任何狀態，不碰      ║
// ║  drawOnTile（舊管線照舊）。                                ║
// ║  [ARCH] 事件光只從保有零件錨點的一份鋪設紀錄收一次。      ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import { ISO_SCALE_Y } from '../../../constants';
import { HexGeometry } from '../../graphics/utils/HexGeometry';
import { DRAPE_HEX_RADIUS } from '../DrapeHexMask';
import type { DrapeMemberInfo, GroundDrapeLayer } from '../GroundDrape';
import type { RenderOp } from '../RenderList';
import { convexPlanes, MAX_CLIP_PLANES, NO_CLIP, type MaskRecorder, type RecordedBlit } from '../lighting/MaskRecorder';
import type { EventLightCandidates } from './EventLightCandidates';
import {
    BRIDGE_PLANE_FLOATS, BridgeBlend, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, bridgeBlendOf,
    type BridgeBlendKind, type BridgeFrame,
} from './BridgeFrame';

/** 一格的六角裁切有幾個半平面 */
export const DRAPE_HEX_PLANES = 6;
/** 一格六角裁切佔幾個浮點數 */
const DRAPE_HEX_FLOATS = DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS;
/** 單格鋪設六角在 Y 方向的半高（世界 px，含 ISO_SCALE_Y 壓扁） */
const TILE_HEX_HALF_H = DRAPE_HEX_RADIUS * ISO_SCALE_Y;
/** 成員自有裁切半平面暫存的起始容量（半平面數；不夠就加倍） */
const INITIAL_MEMBER_PLANES = 24;

/** 世界座標單位矩陣（記錄畫布起始變換，不含鏡頭；BridgeCapture 與 BridgeDrape 共用） */
export const BRIDGE_IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as DOMMatrixReadOnly;

/** 讀取來源圖的原始寬高（圖片用 naturalWidth／naturalHeight，畫布與其他用 width／height），寫進 out 不配置 */
/** 這張來源圖現在畫不畫得出來：寬高是 0（還沒載完的圖片、被釋放的畫布）就畫不出來，Canvas 2D 的 drawImage 也是略過 */
export function isDrawableImage(img: CanvasImageSource, scratch: { w: number; h: number }): boolean {
    readImageSize(img, scratch);
    return scratch.w > 0 && scratch.h > 0;
}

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

function buildUnitHexPlanes(layout: HexLayout): Float32Array {
    const verts = HexGeometry.getVertices(1, true, layout);
    const pts = new Float64Array(DRAPE_HEX_PLANES * 2);
    for (let i = 0; i < DRAPE_HEX_PLANES; i++) {
        pts[i * 2] = verts[i].x;
        pts[i * 2 + 1] = verts[i].y;
    }
    const planes = new Float32Array(DRAPE_HEX_FLOATS);
    convexPlanes(pts, DRAPE_HEX_PLANES, planes, 0);
    return planes;
}

/** 單位半徑（hexR＝1、中心原點）的六角半平面，平頂與尖頂各預先算一次；每格只縮放與平移，零配置 */
const UNIT_FLAT_PLANES = buildUnitHexPlanes('FLAT');
const UNIT_POINTY_PLANES = buildUnitHexPlanes('POINTY');

/**
 * 把「中心 (cx, cy)、未投影半徑 hexR 的那一格頂面六角」寫成 DRAPE_HEX_PLANES 個半平面（每個 BRIDGE_PLANE_FLOATS 個數：
 * a、b、c，a·x ＋ b·y ＋ c ≥ 0 是裡面；(a, b) 是單位長），從 out[offset] 起寫。座標是 2D 世界 px（畫出來的位置），
 * 六角在 Y 方向照 ISO_SCALE_Y 壓扁；頂點的位置和 HexGeometry 畫這一格頂面用的是同一組（layout 決定平頂或尖頂）。
 * hexR 由呼叫端給（鋪設用 DRAPE_HEX_RADIUS：格子半徑加 GROUND_DRAPE.CLIP_EXPAND_PX）。
 */
export function writeDrapeHexClip(out: Float32Array, offset: number, cx: number, cy: number, hexR: number, layout: HexLayout): void {
    const unit = layout === 'FLAT' ? UNIT_FLAT_PLANES : UNIT_POINTY_PLANES;
    for (let i = 0; i < DRAPE_HEX_PLANES; i++) {
        const src = i * BRIDGE_PLANE_FLOATS;
        const dst = offset + src;
        const nx = unit[src];
        const ny = unit[src + 1];
        out[dst] = nx;
        out[dst + 1] = ny;
        out[dst + 2] = unit[src + 2] * hexR - (nx * cx + ny * cy);
    }
}

/** 一條邊離得比這個遠就算切不到（2D 世界 px；反鋸齒的柔邊在這之內） */
const PRUNE_MARGIN_PX = 4;
/** pruneClipPlanes：這一格沒有東西可畫 */
export const CLIP_EMPTY = -1;
const pruneCorners = new Float64Array(DRAPE_HEX_PLANES * 2);

/**
 * planes[0..total) 裡去掉切不到東西的邊：六角的邊看四邊形的四個角，成員自己的邊看六角的六個角（六角的邊要照相鄰順序）。
 * 就地壓縮，回剩下幾條（0＝整塊都在裡面，不必裁）；四邊形整個在六角某條邊外、或六角整個在某條成員邊外時回 CLIP_EMPTY（這一格沒有東西）。
 */
export function pruneClipPlanes(
    planes: Float32Array, hexPlanes: number, total: number,
    quad: { ox: number; oy: number; ux: number; uy: number; vx: number; vy: number }, shiftX: number, shiftY: number,
): number {
    for (let i = 0; i < hexPlanes; i++) {
        const a = i * BRIDGE_PLANE_FLOATS;
        const b = ((i + 1) % hexPlanes) * BRIDGE_PLANE_FLOATS;
        const det = planes[a] * planes[b + 1] - planes[b] * planes[a + 1];
        pruneCorners[i * 2] = (planes[a + 1] * planes[b + 2] - planes[b + 1] * planes[a + 2]) / det;
        pruneCorners[i * 2 + 1] = (planes[b] * planes[a + 2] - planes[a] * planes[b + 2]) / det;
    }
    let kept = 0;
    for (let p = 0; p < total; p++) {
        const base = p * BRIDGE_PLANE_FLOATS;
        const nx = planes[base];
        const ny = planes[base + 1];
        const c = planes[base + 2];
        let min = Infinity;
        let max = -Infinity;
        const isHex = p < hexPlanes;
        const corners = isHex ? 4 : hexPlanes;
        for (let k = 0; k < corners; k++) {
            const x = isHex ? quad.ox + shiftX + (k & 1) * quad.ux + (k >> 1) * quad.vx : pruneCorners[k * 2];
            const y = isHex ? quad.oy + shiftY + (k & 1) * quad.uy + (k >> 1) * quad.vy : pruneCorners[k * 2 + 1];
            const d = nx * x + ny * y + c;
            if (d < min) min = d;
            if (d > max) max = d;
        }
        if (max < -PRUNE_MARGIN_PX) return CLIP_EMPTY;
        if (min > PRUNE_MARGIN_PX) continue;
        planes.copyWithin(kept * BRIDGE_PLANE_FLOATS, base, base + BRIDGE_PLANE_FLOATS);
        kept++;
    }
    return kept;
}

/** 單一成員在原點記下的一筆四邊形（每幀重用物件池） */
interface CapturedQuad {
    image: CanvasImageSource;
    sx: number; sy: number; sw: number; sh: number;
    ox: number; oy: number;
    ux: number; uy: number;
    vx: number; vy: number;
    minX: number; maxX: number; minY: number; maxY: number;
    alpha: number;
    r: number; g: number; b: number;
    blend: BridgeBlendKind;
    light: RecordedBlit['light'];
    lightU: number;
    lightV: number;
    lightScale: number;
    /** 成員自帶裁切在 memberPlanes 的浮點數起點；clipCount === 0 表示無裁切 */
    clipStart: number;
    clipCount: number;
}

/** 本幀已記錄的一個 GroundDrapeLayer 成員（每幀重用物件池） */
interface CapturedMember {
    entryIndex: number;
    x: number;
    footY: number;
    planeZ: number;
    ownQ: number;
    ownR: number;
    isRaised: boolean;
    quadStart: number;
    quadCount: number;
    emitted: boolean;
}

function createCapturedQuad(image: CanvasImageSource): CapturedQuad {
    return {
        image, sx: 0, sy: 0, sw: 0, sh: 0, ox: 0, oy: 0, ux: 0, uy: 0, vx: 0, vy: 0,
        minX: 0, maxX: 0, minY: 0, maxY: 0, alpha: 1, r: 1, g: 1, b: 1,
        blend: BridgeBlend.OVER, clipStart: 0, clipCount: 0,
        light: null, lightU: 0, lightV: 0, lightScale: 0,
    };
}

function createCapturedMember(): CapturedMember {
    return {
        entryIndex: 0, x: 0, footY: 0, planeZ: NaN, ownQ: 0, ownR: 0,
        isRaised: false, quadStart: 0, quadCount: 0, emitted: false,
    };
}

/**
 * 畫家橋記錄端的貼地鋪設（ADR 0039）：每幀 prepare 把 GroundDrapeLayer 的每個成員在 MaskRecorder 上畫一次，
 * 記成原點局部四邊形；onTile 逐格複製、加位移與六角裁切（貼頂面）或在施法者格 emit（懸空平面）；
 * flushRemaining 在 op 迴圈後補 emit 沒遇到施法者格的懸空平面。
 */
export class BridgeDrape {
    private readonly members: CapturedMember[] = [];
    private memberCount = 0;
    private readonly quads: CapturedQuad[] = [];
    private quadCount = 0;
    private memberPlanes = new Float32Array(INITIAL_MEMBER_PLANES * BRIDGE_PLANE_FLOATS);
    private memberPlaneFloats = 0;
    private hasSurface = false;
    private pendingRaised = 0;
    private readonly clipScratch = new Float32Array((DRAPE_HEX_PLANES + MAX_CLIP_PLANES) * BRIDGE_PLANE_FLOATS);
    private readonly imgSize = { w: 0, h: 0 };
    private readonly memberInfo: DrapeMemberInfo = {
        x: 0, footY: 0, reach: 0, planeZ: NaN, ownQ: 0, ownR: 0, blend: 'source-over',
    };

    /** 本幀開始時把 GroundDrapeLayer 每個成員在 MaskRecorder 上畫一次並存成局部四邊形 */
    public prepare(drape: GroundDrapeLayer, rec: MaskRecorder, layout: HexLayout, t: number, out: BridgeFrame): void {
        this.memberCount = 0;
        this.quadCount = 0;
        this.memberPlaneFloats = 0;
        this.hasSurface = false;
        this.pendingRaised = 0;

        const total = drape.size;
        if (total === 0) return;

        const info = this.memberInfo;
        const size = this.imgSize;

        for (let i = 0; i < total; i++) {
            if (!drape.readMember(i, info)) continue;
            const isRaised = !Number.isNaN(info.planeZ);
            const initBlend: GlobalCompositeOperation = isRaised ? 'source-over' : info.blend;
            const ctx = rec.begin(BRIDGE_IDENTITY, 1, initBlend);
            drape.paintEntry(i, ctx, layout, t);
            const n = rec.end();
            if (n === 0) continue;

            const memberBlend = bridgeBlendOf(info.blend);
            const overrideBlend = memberBlend === BridgeBlend.SCREEN || memberBlend === BridgeBlend.ADD ? memberBlend : null;
            const quadStart = this.quadCount;

            for (let j = 0; j < n; j++) {
                const b = rec.at(j);
                const blend = memberBlend === null
                    ? null
                    : (overrideBlend !== null ? overrideBlend : bridgeBlendOf(b.compositeOp));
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

                const ox = b.a * b.dx + b.c * b.dy + b.e;
                const oy = b.b * b.dx + b.d * b.dy + b.f;
                const ux = b.a * dw;
                const uy = b.b * dw;
                const vx = b.c * dh;
                const vy = b.d * dh;

                let clipStart = 0;
                let clipCount = 0;
                if (b.clip !== NO_CLIP) {
                    clipCount = rec.clipPlaneCount(b.clip);
                    const floats = clipCount * BRIDGE_PLANE_FLOATS;
                    if (this.memberPlaneFloats + floats > this.memberPlanes.length) {
                        const grown = new Float32Array(Math.max(this.memberPlanes.length * 2, this.memberPlaneFloats + floats));
                        grown.set(this.memberPlanes);
                        this.memberPlanes = grown;
                    }
                    const srcBuf = rec.clipPlaneBuffer();
                    const srcOff = rec.clipPlaneStart(b.clip);
                    clipStart = this.memberPlaneFloats;
                    for (let k = 0; k < floats; k++) this.memberPlanes[clipStart + k] = srcBuf[srcOff + k];
                    this.memberPlaneFloats += floats;
                }

                let q = this.quads[this.quadCount];
                if (!q) {
                    q = createCapturedQuad(b.image);
                    this.quads.push(q);
                }
                this.quadCount++;
                q.image = b.image;
                q.sx = sx; q.sy = sy; q.sw = sw; q.sh = sh;
                q.ox = ox; q.oy = oy; q.ux = ux; q.uy = uy; q.vx = vx; q.vy = vy;
                q.minX = ox + Math.min(0, ux) + Math.min(0, vx);
                q.maxX = ox + Math.max(0, ux) + Math.max(0, vx);
                q.minY = oy + Math.min(0, uy) + Math.min(0, vy);
                q.maxY = oy + Math.max(0, uy) + Math.max(0, vy);
                q.alpha = b.alpha;
                q.r = b.cr; q.g = b.cg; q.b = b.cb;
                q.blend = blend;
                q.clipStart = clipStart;
                q.clipCount = clipCount;
                q.light = b.light;
                q.lightU = b.lightU;
                q.lightV = b.lightV;
                q.lightScale = b.lightScale;
            }

            const quadCount = this.quadCount - quadStart;
            if (quadCount === 0) continue;

            let mem = this.members[this.memberCount];
            if (!mem) {
                mem = createCapturedMember();
                this.members.push(mem);
            }
            this.memberCount++;
            mem.entryIndex = i;
            mem.x = info.x;
            mem.footY = info.footY;
            mem.planeZ = info.planeZ;
            mem.ownQ = info.ownQ;
            mem.ownR = info.ownR;
            mem.isRaised = isRaised;
            mem.quadStart = quadStart;
            mem.quadCount = quadCount;
            mem.emitted = false;
            if (isRaised) this.pendingRaised++;
            else this.hasSurface = true;
        }
    }

    /**
     * TERRAIN op 畫完格線標示之後呼叫：對蓋到這一格的貼頂面成員 emit 貼地四邊形（裁成這一格的六角），
     * 並對腳下是這一格的懸空平面成員 emit 整個平面（不裁切）。掉落中的地塊（op.z < 0）不畫。
     */
    public onTile(drape: GroundDrapeLayer, op: RenderOp, layout: HexLayout, out: BridgeFrame, lights: EventLightCandidates | null = null): void {
        if (this.memberCount === 0 || op.z < 0) return;

        const tileCx = op.tx;
        const tileCy = op.ty - op.th;
        const planeY = op.y - tileCy;

        if (this.hasSurface) {
            const hexMinX = tileCx - DRAPE_HEX_RADIUS;
            const hexMaxX = tileCx + DRAPE_HEX_RADIUS;
            const hexMinY = tileCy - TILE_HEX_HALF_H;
            const hexMaxY = tileCy + TILE_HEX_HALF_H;
            let tileClipWritten = false;
            let tileClipId = NO_BRIDGE_CLIP;

            for (let m = 0; m < this.memberCount; m++) {
                const mem = this.members[m];
                if (mem.isRaised) continue;
                if (!drape.coversTile(mem.entryIndex, op)) continue;

                const shiftX = mem.x;
                const shiftY = mem.footY - planeY;
                const qEnd = mem.quadStart + mem.quadCount;

                for (let qi = mem.quadStart; qi < qEnd; qi++) {
                    const mq = this.quads[qi];
                    if (
                        mq.maxX + shiftX < hexMinX || mq.minX + shiftX > hexMaxX ||
                        mq.maxY + shiftY < hexMinY || mq.minY + shiftY > hexMaxY
                    ) {
                        continue;
                    }

                    let clipId: number;
                    if (mq.clipCount === 0) {
                        if (tileClipId === NO_BRIDGE_CLIP) {
                            if (!tileClipWritten) {
                                writeDrapeHexClip(this.clipScratch, 0, tileCx, tileCy, DRAPE_HEX_RADIUS, layout);
                                tileClipWritten = true;
                            }
                            tileClipId = out.addClip(this.clipScratch, 0, DRAPE_HEX_PLANES);
                        }
                        clipId = tileClipId;
                    } else {
                        if (!tileClipWritten) {
                            writeDrapeHexClip(this.clipScratch, 0, tileCx, tileCy, DRAPE_HEX_RADIUS, layout);
                            tileClipWritten = true;
                        }
                        this.copyShiftedPlanes(mq.clipStart, mq.clipCount, DRAPE_HEX_FLOATS, shiftX, shiftY);
                        let totalPlanes = DRAPE_HEX_PLANES + mq.clipCount;
                        if (totalPlanes > MAX_CLIP_PLANES) {
                            // 邊太多：去掉切不到這一塊的邊（不改畫面）；去完還放不下才算記不下來
                            totalPlanes = pruneClipPlanes(this.clipScratch, DRAPE_HEX_PLANES, totalPlanes, mq, shiftX, shiftY);
                            tileClipWritten = false;
                            if (totalPlanes === CLIP_EMPTY) continue;
                            if (totalPlanes > MAX_CLIP_PLANES) {
                                out.stats.badClip++;
                                continue;
                            }
                        }
                        clipId = totalPlanes > 0 ? out.addClip(this.clipScratch, 0, totalPlanes) : NO_BRIDGE_CLIP;
                    }

                    this.emitQuad(mq, shiftX, shiftY, planeY, clipId, out, lights);
                }
            }
        }

        if (this.pendingRaised > 0) {
            for (let m = 0; m < this.memberCount; m++) {
                const mem = this.members[m];
                if (!mem.isRaised || mem.emitted) continue;
                if (mem.ownQ === op.tq && mem.ownR === op.tr) {
                    this.emitRaised(mem, out, lights);
                }
            }
        }
    }

    /** op 迴圈結束後呼叫：把施法者腳下格不在本幀 TERRAIN op（畫面外或掉落中）的懸空平面補 emit */
    public flushRemaining(out: BridgeFrame, lights: EventLightCandidates | null = null): void {
        if (this.pendingRaised === 0) return;
        for (let m = 0; m < this.memberCount; m++) {
            const mem = this.members[m];
            if (mem.isRaised && !mem.emitted) this.emitRaised(mem, out, lights);
        }
    }

    private emitRaised(mem: CapturedMember, out: BridgeFrame, lights: EventLightCandidates | null): void {
        mem.emitted = true;
        this.pendingRaised--;
        const shiftX = mem.x;
        const shiftY = mem.footY - mem.planeZ;
        const qEnd = mem.quadStart + mem.quadCount;
        for (let qi = mem.quadStart; qi < qEnd; qi++) {
            const mq = this.quads[qi];
            let clipId = NO_BRIDGE_CLIP;
            if (mq.clipCount > 0) {
                if (mq.clipCount > MAX_CLIP_PLANES) {
                    out.stats.badClip++;
                    continue;
                }
                this.copyShiftedPlanes(mq.clipStart, mq.clipCount, 0, shiftX, shiftY);
                clipId = out.addClip(this.clipScratch, 0, mq.clipCount);
            }
            this.emitQuad(mq, shiftX, shiftY, mem.planeZ, clipId, out, lights);
        }
    }

    private copyShiftedPlanes(srcStart: number, count: number, dstStart: number, shiftX: number, shiftY: number): void {
        const src = this.memberPlanes;
        const dst = this.clipScratch;
        for (let p = 0; p < count; p++) {
            const s = srcStart + p * BRIDGE_PLANE_FLOATS;
            const d = dstStart + p * BRIDGE_PLANE_FLOATS;
            const nx = src[s];
            const ny = src[s + 1];
            dst[d] = nx;
            dst[d + 1] = ny;
            dst[d + 2] = src[s + 2] - (nx * shiftX + ny * shiftY);
        }
    }

    private emitQuad(mq: CapturedQuad, shiftX: number, shiftY: number, planeY: number, clipId: number, out: BridgeFrame, lights: EventLightCandidates | null): void {
        const q = out.next(mq.image);
        q.sx = mq.sx; q.sy = mq.sy; q.sw = mq.sw; q.sh = mq.sh;
        q.ox = mq.ox + shiftX; q.oy = mq.oy + shiftY;
        q.ux = mq.ux; q.uy = mq.uy;
        q.vx = mq.vx; q.vy = mq.vy;
        q.alpha = mq.alpha;
        q.r = mq.r; q.g = mq.g; q.b = mq.b;
        q.blend = mq.blend;
        q.plane = BridgePlane.GROUND;
        q.planeY = planeY;
        q.segment = BridgeSegment.DRAPE;
        q.clip = clipId;
        if (mq.light && lights?.addQuad(out, q, mq.light, mq.lightU, mq.lightV, mq.lightScale)) mq.light = null;
    }
}
