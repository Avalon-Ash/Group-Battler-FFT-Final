// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeGeometry — 畫家橋：一幀的紀錄 → 頂點（ADR 0039）    ║
// ║  職責：把 BridgeFrame 的每一筆四邊形寫進一個動態的         ║
// ║        BufferGeometry（每筆 4 個頂點、6 個索引），並把     ║
// ║        連續而且 GL 狀態相同的切成一段（run，一段一次繪製）。║
// ║  [ARCH] 切段（ADR 0042）：只在「是不是 screen、寫不寫深度」 ║
// ║  改變或來源圖超過 R3D_BRIDGE.BATCH_TEXTURES 張時切；裁切   ║
// ║  是頂點屬性（到每條半平面的距離），貼圖槽與加法是 tag。    ║
// ║  先後＝紀錄的順序，唯一例外：連續的 screen 互換先後結果不  ║
// ║  變，照來源圖排在一起（drawOrder 是畫的次序 → 紀錄）。     ║
// ║  上游：engine/renderers/bridge/BridgeFrame（純資料）。     ║
// ║  [ARCH] 座標只經 WorldSpace：貼地的角＝fromGroundPlane     ║
// ║  （高度＝planeY＋R3D_BRIDGE.GROUND_LIFT_PX）；直立的角＝   ║
// ║  fromUprightPlane（地面線＝planeY，推移照段：見            ║
// ║  uprightNudgePx）。本檔不自己換算。                        ║
// ║  [ARCH] 不碰 2D context、不 import painter；不建立也不上傳 ║
// ║  貼圖（那是 BridgeTextures）。node 測試直接跑。            ║
// ║  [ARCH] 帶裁切的筆（貼地鋪設逐格六角、危害區）build 給    ║
// ║  cropMarginPx 時收縮到裁切區域的外框（BridgeCrop）：只縮    ║
// ║  四邊形與來源矩形（uv、world 仍是原四邊形的同一個仿射      ║
// ║  函數），不改位置、順序、混合、顏色、段；紀錄（BridgeFrame）║
// ║  不變，著色器照舊算反鋸齒。大圖被一格六角裁切時不再整張    ║
// ║  光柵化 N 次。                                             ║
// ║  [ARCH] 頂點照畫的順序放，索引固定不動（ADR 0074）：每幀  ║
// ║  改寫的索引在 iPhone 上要等顯示卡。屬性上傳本幀的有效前綴，║
// ║  裁切各組送到最後一筆用到它的為止；首次建立或 GL 還原由    ║
// ║  three 上傳整份。                                          ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Vector3 } from 'three';
import { R3D_BRIDGE } from '../../../constants/render3d';
import {
    BRIDGE_PLANE_FLOATS,
    BridgeBlend,
    BridgePlane,
    BridgeSegment,
    NO_BRIDGE_CLIP,
    type BridgeBlendKind,
    type BridgeFrame,
    type BridgeSegmentKind,
} from '../../renderers/bridge/BridgeFrame';
import { WorldSpace } from '../WorldSpace';
import { cropToClip, createCropRange } from './BridgeCrop';
import {
    BRIDGE_CLIP_GROUP_SIZES, BRIDGE_CLIP_INSIDE, BRIDGE_INDICES_PER_QUAD, BRIDGE_QUAD_INDICES,
    BRIDGE_VERTICES_PER_QUAD as VERTS_PER_QUAD, getBridgeImageHeight, getBridgeImageWidth,
} from './bridgeShared';

const POS_SIZE = 3;
const UV_SIZE = 2;
const COLOR_SIZE = 4;
const WORLD_SIZE = 2;
const COLOR_OFFSET = UV_SIZE;
const WORLD_OFFSET = COLOR_OFFSET + COLOR_SIZE;
const SURFACE_STRIDE = WORLD_OFFSET + WORLD_SIZE;
const INDEX_SIZE = 1;
/** tag：貼圖槽號、是不是加法（0／1）、有效裁切組數，各一個位元組。第四個是補位：步距要是 4 的倍數，Metal 才不用每幀另轉一份。 */
const TAG_FIELDS = 3;
const VERTEX_STRIDE_ALIGN = 4;
const TAG_SIZE = Math.ceil(TAG_FIELDS / VERTEX_STRIDE_ALIGN) * VERTEX_STRIDE_ALIGN;
/** WebGL2 保留全 1 的索引作 primitive restart。 */
const UINT16_RESTART_INDEX = 0xffff;

const UPRIGHT_NUDGE_PX: Readonly<Record<BridgeSegmentKind, number>> = {
    [BridgeSegment.TILE_OVERLAY]: 0,
    [BridgeSegment.OVERLAY]: 0,
    [BridgeSegment.HAZARD]: 0,
    [BridgeSegment.OBSTACLE]: 0,
    [BridgeSegment.PEDESTAL]: 0,
    [BridgeSegment.CORE_BEHIND]: -R3D_BRIDGE.UNIT_DEPTH_PX,
    [BridgeSegment.CORE_FRONT]: R3D_BRIDGE.UNIT_DEPTH_PX,
    [BridgeSegment.AURA]: R3D_BRIDGE.UNIT_DEPTH_PX,
    [BridgeSegment.VFX]: R3D_BRIDGE.UNIT_DEPTH_PX,
    [BridgeSegment.PROJECTILE]: 0,
    [BridgeSegment.STATUS]: R3D_BRIDGE.UNIT_DEPTH_PX,
    [BridgeSegment.ULT_IMPACT]: R3D_BRIDGE.UNIT_DEPTH_PX,
    [BridgeSegment.DRAPE]: 0,
};

/** 一段：畫的第 start .. start＋count 筆，同一種 GL 混合、同一組來源圖 */
export interface BridgeRun {
    start: number;
    count: number;
    /** true＝screen；false＝不透明度混合與加法（同一個混合狀態，加法輸出的 alpha 是 0） */
    screen: boolean;
    /** 來源圖，索引＝頂點 tag 的槽號；有效的是前 imageCount 張（陣列重用） */
    images: CanvasImageSource[];
    imageCount: number;
}

/**
 * 這個四邊形寫不寫深度：障礙物（OBSTACLE）的不透明度混合（OVER）才寫。單位被它擋住的部分才有深度可比（剪影）；
 * 障礙物的加法疊層、其他段（特效、棋座、標示）一律不寫，維持 K3 的「透明物不寫深度」。
 */
function bridgeWritesDepth(segment: BridgeSegmentKind, blend: BridgeBlendKind): boolean {
    return segment === BridgeSegment.OBSTACLE && blend === BridgeBlend.OVER;
}

/**
 * 直立的四邊形照所屬的段沿地面推多少（未投影的世界像素，往鏡頭為正）：
 * 單位身上的前層（CORE_FRONT、STATUS、AURA）與特效（VFX）＝＋R3D_BRIDGE.UNIT_DEPTH_PX；
 * CORE_BEHIND＝−R3D_BRIDGE.UNIT_DEPTH_PX；其餘（OBSTACLE、PROJECTILE、HAZARD…）＝0。
 */
export function uprightNudgePx(segment: BridgeSegmentKind): number {
    return UPRIGHT_NUDGE_PX[segment];
}

/** 這張圖在這一段的槽號；還沒有就加進去，滿了回 -1 */
function slotOf(run: BridgeRun, image: CanvasImageSource): number {
    for (let k = run.imageCount - 1; k >= 0; k--) {
        if (run.images[k] === image) return k;
    }
    if (run.imageCount >= R3D_BRIDGE.BATCH_TEXTURES) return -1;
    run.images[run.imageCount] = image;
    return run.imageCount++;
}

/** 容量長大時才建立範圍；three 上傳後會清空 updateRanges。 */
class BridgeUploadPrefix {
    private readonly activeRange = { start: 0, count: 0 };
    private uploadedVersion = 0;

    constructor(private readonly buffer: BufferAttribute | InterleavedBuffer) {
        buffer.setUsage(DynamicDrawUsage).onUpload(() => {
            this.uploadedVersion = buffer.version;
            buffer.clearUpdateRanges();
        });
    }

    public mark(components: number): void {
        const buffer = this.buffer;
        if (components === 0) {
            // 這份幾何只有一個 renderer；取消未繪製幀留下的上傳要求。
            buffer.version = this.uploadedVersion;
            buffer.clearUpdateRanges();
            return;
        }
        this.activeRange.count = components;
        buffer.updateRanges[0] = this.activeRange;
        buffer.needsUpdate = true;
    }
}

export class BridgeGeometry {
    /**
     * 頂點屬性（每個頂點）：position（3，場景座標）、uv（2）、color（4：r、g、b、不透明度）、world（2：2D 世界座標，
     * 著色器用它算障礙物淡出）。索引：每筆 0-1-2、0-2-3；頂點順序：(u,v)＝(0,0)、(1,0)、(1,1)、(0,1)。
     * uv：來源圖左上角是 (0,0)（貼圖不翻轉）：(sx ÷ 圖寬, sy ÷ 圖高) 起、(sw ÷ 圖寬, sh ÷ 圖高) 寬高。
     * 圖的寬高：圖片用 naturalWidth／naturalHeight，其餘用 width／height。
     */
    public readonly geometry = new BufferGeometry();

    private capacity = 0;
    private quads = 0;
    private additive = false;
    private runsCount = 0;
    private readonly runs: BridgeRun[] = [];
    /** 每一段寫不寫深度（和 runs 同一個索引；BridgeRun 本身的形狀不動） */
    private readonly runDepth: boolean[] = [];
    /** 每一段有沒有加法或 screen 的四邊形（和 runs 同一個索引；特效亮部保色相要多寫權重的就是這些段） */
    private readonly runFxBlend: boolean[] = [];

    private posArr = new Float32Array(0);
    private surfaceArr = new Float32Array(0);
    private tagArr = new Uint8Array(0);
    private posUpload!: BridgeUploadPrefix;
    private surfaceUpload!: BridgeUploadPrefix;
    private tagUpload!: BridgeUploadPrefix;
    private readonly clipArrs: Float32Array[] = [];
    private readonly clipUploads: BridgeUploadPrefix[] = [];
    /** 各裁切組要送到第幾筆（這一幀最後一筆用到這組的＋1） */
    private readonly clipEnds = BRIDGE_CLIP_GROUP_SIZES.map(() => 0);
    private slotToQuad = new Uint32Array(0);
    /** 排 screen 用：一張來源圖在這一串裡的序號、每筆的序號、計數 */
    private readonly imageRank = new Map<CanvasImageSource, number>();
    private ranks = new Uint32Array(0);
    private rankStart = new Uint32Array(0);

    private readonly cornerPos = new Vector3();
    private readonly crop = createCropRange();

    /** 這一幀寫了幾筆四邊形 */
    public get quadCount(): number {
        return this.quads;
    }

    public get hasAdditive(): boolean {
        return this.additive;
    }

    /** 這一幀有幾段（runAt(0..runCount−1)） */
    public get runCount(): number {
        return this.runsCount;
    }

    public runAt(i: number): BridgeRun {
        return this.runs[i];
    }

    /** 畫的第 i 筆是紀錄的第幾筆（有效的是前 quadCount 個） */
    public drawOrder(): Uint32Array {
        return this.slotToQuad;
    }

    /** 第 i 段寫不寫深度（bridgeWritesDepth；同一段的四邊形都一樣，因為它是切段的條件之一） */
    public runWritesDepth(i: number): boolean {
        return this.runDepth[i];
    }

    /** 第 i 段有沒有加法（ADD）或 screen 的四邊形；這個判斷只在 build 做一次，其他地方讀這裡 */
    public runHasFxBlend(i: number): boolean {
        return this.runFxBlend[i];
    }

    /**
     * 把這一幀的紀錄寫進頂點緩衝並切段。容量不夠時以 R3D_BRIDGE.CAPACITY_STEP 為單位長大（換新的屬性陣列）；
     * 夠的時候原地覆寫、只標本幀的上傳範圍，不配置。寫完 geometry 的 drawRange＝這一幀的索引數。
     * cropMarginPx 不是 null 時，帶裁切的四邊形收縮到裁切區域的外框（外擴 cropMarginPx 個 2D 世界 px；BridgeCrop）：
     * 位置、UV、紀錄都不變，只是不再整張光柵化再由著色器丟掉；null＝照原來的整張。
     */
    public build(frame: BridgeFrame, cropMarginPx: number | null = null): void {
        const count = frame.count;
        this.quads = count;
        this.additive = false;
        this.runsCount = 0;
        if (count === 0) {
            this.geometry.setDrawRange(0, 0);
            return;
        }
        if (count > this.capacity) {
            this.grow(count);
        }

        const posArr = this.posArr;
        const surfaceArr = this.surfaceArr;
        const pt = this.cornerPos;

        this.fillOrder(frame, count);
        const order = this.slotToQuad;
        const tagArr = this.tagArr;
        const clipEnds = this.clipEnds;
        clipEnds.fill(0);

        let curRun: BridgeRun | null = null;

        for (let i = 0; i < count; i++) {
            const q = frame.at(order[i]);

            const depthWrite = bridgeWritesDepth(q.segment, q.blend);
            const screen = q.blend === BridgeBlend.SCREEN;
            let slot = -1;
            if (curRun && curRun.screen === screen && this.runDepth[this.runsCount - 1] === depthWrite) {
                slot = slotOf(curRun, q.image);
            }
            if (curRun === null || slot < 0) {
                let run: BridgeRun | undefined = this.runs[this.runsCount];
                if (!run) {
                    run = { start: i, count: 0, screen, images: [], imageCount: 0 };
                    this.runs.push(run);
                }
                run.start = i;
                run.count = 0;
                run.screen = screen;
                run.imageCount = 0;
                this.runDepth[this.runsCount] = depthWrite;
                this.runFxBlend[this.runsCount] = false;
                curRun = run;
                this.runsCount++;
                slot = slotOf(run, q.image);
            }
            curRun.count++;
            const vertex = i * VERTS_PER_QUAD;
            let pOff = vertex * POS_SIZE;

            let qox = q.ox;
            let qoy = q.oy;
            let qux = q.ux;
            let quy = q.uy;
            let qvx = q.vx;
            let qvy = q.vy;
            let qsx = q.sx;
            let qsy = q.sy;
            let qsw = q.sw;
            let qsh = q.sh;
            if (cropMarginPx !== null && q.clip !== NO_BRIDGE_CLIP) {
                const crop = this.crop;
                if (cropToClip(qox, qoy, qux, quy, qvx, qvy, frame.clipPlaneBuffer(), frame.clipStartOf(q.clip), frame.clipCountOf(q.clip), cropMarginPx, crop)) {
                    const ds = crop.s1 - crop.s0;
                    const dt = crop.t1 - crop.t0;
                    qox = q.ox + crop.s0 * q.ux + crop.t0 * q.vx;
                    qoy = q.oy + crop.s0 * q.uy + crop.t0 * q.vy;
                    qux = q.ux * ds;
                    quy = q.uy * ds;
                    qvx = q.vx * dt;
                    qvy = q.vy * dt;
                    qsx = q.sx + crop.s0 * q.sw;
                    qsy = q.sy + crop.t0 * q.sh;
                    qsw = q.sw * ds;
                    qsh = q.sh * dt;
                } else {
                    // 整筆都在裁切之外：寫成零面積（一筆都不少，段與索引照舊），不光柵化任何像素
                    qux = quy = qvx = qvy = 0;
                    qsw = qsh = 0;
                }
            }

            const x0 = qox;
            const y0 = qoy;
            const x1 = x0 + qux;
            const y1 = y0 + quy;
            const x2 = x1 + qvx;
            const y2 = y1 + qvy;
            const x3 = x0 + qvx;
            const y3 = y0 + qvy;

            if (q.plane === BridgePlane.GROUND) {
                const heightPx = q.planeY + R3D_BRIDGE.GROUND_LIFT_PX;
                WorldSpace.fromGroundPlane(x0, y0, heightPx, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
                WorldSpace.fromGroundPlane(x1, y1, heightPx, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
                WorldSpace.fromGroundPlane(x2, y2, heightPx, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
                WorldSpace.fromGroundPlane(x3, y3, heightPx, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
            } else {
                const nudge = UPRIGHT_NUDGE_PX[q.segment];
                WorldSpace.fromUprightPlane(x0, y0, q.planeY, nudge, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
                WorldSpace.fromUprightPlane(x1, y1, q.planeY, nudge, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
                WorldSpace.fromUprightPlane(x2, y2, q.planeY, nudge, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
                WorldSpace.fromUprightPlane(x3, y3, q.planeY, nudge, pt);
                posArr[pOff++] = pt.x; posArr[pOff++] = pt.y; posArr[pOff++] = pt.z;
            }

            const imgW = getBridgeImageWidth(q.image);
            const imgH = getBridgeImageHeight(q.image);
            const invW = imgW > 0 ? 1 / imgW : 0;
            const invH = imgH > 0 ? 1 / imgH : 0;
            const u0 = qsx * invW;
            const v0 = qsy * invH;
            const u1 = (qsx + qsw) * invW;
            const v1 = (qsy + qsh) * invH;

            let sOff = vertex * SURFACE_STRIDE;
            surfaceArr[sOff] = u0; surfaceArr[sOff + 1] = v0;
            surfaceArr[sOff + WORLD_OFFSET] = x0; surfaceArr[sOff + WORLD_OFFSET + 1] = y0;
            sOff += SURFACE_STRIDE;
            surfaceArr[sOff] = u1; surfaceArr[sOff + 1] = v0;
            surfaceArr[sOff + WORLD_OFFSET] = x1; surfaceArr[sOff + WORLD_OFFSET + 1] = y1;
            sOff += SURFACE_STRIDE;
            surfaceArr[sOff] = u1; surfaceArr[sOff + 1] = v1;
            surfaceArr[sOff + WORLD_OFFSET] = x2; surfaceArr[sOff + WORLD_OFFSET + 1] = y2;
            sOff += SURFACE_STRIDE;
            surfaceArr[sOff] = u0; surfaceArr[sOff + 1] = v1;
            surfaceArr[sOff + WORLD_OFFSET] = x3; surfaceArr[sOff + WORLD_OFFSET + 1] = y3;

            const groups = this.writeClip(frame, q.clip, vertex, x0, y0, x1, y1, x2, y2, x3, y3);
            for (let k = 0; k < groups; k++) clipEnds[k] = i + 1;
            const isAdd = q.blend === BridgeBlend.ADD ? 1 : 0;
            this.additive ||= isAdd === 1;
            if (isAdd === 1 || screen) this.runFxBlend[this.runsCount - 1] = true;
            sOff = vertex * SURFACE_STRIDE + COLOR_OFFSET;
            let tagOff = vertex * TAG_SIZE;
            for (let v = 0; v < VERTS_PER_QUAD; v++, sOff += SURFACE_STRIDE) {
                surfaceArr[sOff] = q.r;
                surfaceArr[sOff + 1] = q.g;
                surfaceArr[sOff + 2] = q.b;
                surfaceArr[sOff + 3] = q.alpha;
                tagArr[tagOff] = slot;
                tagArr[tagOff + 1] = isAdd;
                tagArr[tagOff + 2] = groups;
                tagOff += TAG_SIZE;
            }
        }

        const activeVerts = count * VERTS_PER_QUAD;
        this.posUpload.mark(activeVerts * POS_SIZE);
        this.surfaceUpload.mark(activeVerts * SURFACE_STRIDE);
        this.tagUpload.mark(activeVerts * TAG_SIZE);
        for (let group = 0; group < clipEnds.length; group++) {
            this.clipUploads[group].mark(clipEnds[group] * VERTS_PER_QUAD * BRIDGE_CLIP_GROUP_SIZES[group]);
        }
        this.geometry.setDrawRange(0, count * BRIDGE_INDICES_PER_QUAD);
    }

    /** 實機對照用（R3D_BRIDGE.OLD_SEND_QUERY_KEY）：照 ADR 0074 之前，每幀重送這一幀的索引 */
    public resendIndex(): void {
        const index = this.geometry.getIndex()!;
        index.clearUpdateRanges();
        index.addUpdateRange(0, this.quads * BRIDGE_INDICES_PER_QUAD);
        index.needsUpdate = this.quads > 0;
    }

    public dispose(): void {
        this.geometry.dispose();
        this.runs.length = 0;
        this.quads = 0;
        this.runsCount = 0;
    }

    /** 畫的順序：照紀錄，只有連續的 screen 那一串照來源圖第一次出現的先後排在一起（計數排序，同圖保持原先後） */
    private fillOrder(frame: BridgeFrame, count: number): void {
        const order = this.slotToQuad;
        const ranks = this.ranks;
        const starts = this.rankStart;
        const rankOf = this.imageRank;
        let i = 0;
        while (i < count) {
            if (frame.at(i).blend !== BridgeBlend.SCREEN) {
                order[i] = i;
                i++;
                continue;
            }
            rankOf.clear();
            let end = i;
            while (end < count && frame.at(end).blend === BridgeBlend.SCREEN) {
                const image = frame.at(end).image;
                let rank = rankOf.get(image);
                if (rank === undefined) {
                    rank = rankOf.size;
                    rankOf.set(image, rank);
                    starts[rank] = 0;
                }
                ranks[end] = rank;
                starts[rank]++;
                end++;
            }
            let at = i;
            for (let r = 0; r < rankOf.size; r++) {
                const size = starts[r];
                starts[r] = at;
                at += size;
            }
            for (let k = i; k < end; k++) order[starts[ranks[k]]++] = k;
            i = end;
        }
        rankOf.clear();
    }

    /** 四個角到裁切每條半平面的距離，維持原本的 Float32 捨入與內插。 */
    private writeClip(frame: BridgeFrame, clip: number, vertex: number, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): number {
        if (clip === NO_BRIDGE_CLIP) return 0;
        const count = Math.min(frame.clipCountOf(clip), R3D_BRIDGE.MAX_CLIP_PLANES);
        const planes = frame.clipPlaneBuffer();
        const start = frame.clipStartOf(clip);
        let p = 0;
        let group = 0;
        for (; p < count; group++) {
            const size = BRIDGE_CLIP_GROUP_SIZES[group];
            const arr = this.clipArrs[group];
            for (let k = 0; k < size; k++, p++) {
                const o = vertex * size + k;
                if (p >= count) {
                    for (let v = 0; v < VERTS_PER_QUAD; v++) arr[o + v * size] = BRIDGE_CLIP_INSIDE;
                    continue;
                }
                const base = start + p * BRIDGE_PLANE_FLOATS;
                const nx = planes[base];
                const ny = planes[base + 1];
                const c = planes[base + 2];
                arr[o] = nx * x0 + ny * y0 + c;
                arr[o + size] = nx * x1 + ny * y1 + c;
                arr[o + size * 2] = nx * x2 + ny * y2 + c;
                arr[o + size * 3] = nx * x3 + ny * y3 + c;
            }
        }
        return group;
    }

    private grow(needed: number): void {
        // three 在 dispose 時移除當下掛著的 GPU buffers，必須在替換前釋放。
        if (this.capacity > 0) this.geometry.dispose();
        const nextCap = Math.ceil(needed / R3D_BRIDGE.CAPACITY_STEP) * R3D_BRIDGE.CAPACITY_STEP;
        this.allocate(nextCap);
        this.slotToQuad = new Uint32Array(nextCap);
        this.ranks = new Uint32Array(nextCap);
        this.rankStart = new Uint32Array(nextCap);
    }

    /** 暖機沿用正式屬性格式；四個頂點在原點，專門編譯材質。 */
    public static createWarmupGeometry(): BufferGeometry {
        const bridge = new BridgeGeometry();
        bridge.allocate(1);
        bridge.geometry.setDrawRange(0, BRIDGE_INDICES_PER_QUAD);
        return bridge.geometry;
    }

    private allocate(capacity: number): void {
        this.capacity = capacity;
        const verts = capacity * VERTS_PER_QUAD;
        this.posArr = new Float32Array(verts * POS_SIZE);
        this.posUpload = this.setAttribute('position', this.posArr, POS_SIZE);
        this.surfaceArr = new Float32Array(verts * SURFACE_STRIDE);
        const surface = new InterleavedBuffer(this.surfaceArr, SURFACE_STRIDE);
        this.surfaceUpload = new BridgeUploadPrefix(surface);
        this.geometry.setAttribute('uv', new InterleavedBufferAttribute(surface, UV_SIZE, 0));
        this.geometry.setAttribute('color', new InterleavedBufferAttribute(surface, COLOR_SIZE, COLOR_OFFSET));
        this.geometry.setAttribute('world', new InterleavedBufferAttribute(surface, WORLD_SIZE, WORLD_OFFSET));
        this.tagArr = new Uint8Array(verts * TAG_SIZE);
        this.tagUpload = this.setAttribute('tag', this.tagArr, TAG_SIZE);
        for (let group = 0; group < BRIDGE_CLIP_GROUP_SIZES.length; group++) {
            const size = BRIDGE_CLIP_GROUP_SIZES[group];
            const array = new Float32Array(verts * size);
            this.clipArrs[group] = array;
            this.clipUploads[group] = this.setAttribute(`clip${group}`, array, size);
        }
        // 索引建一次就不再改（ADR 0074）：每幀改寫的索引，iPhone 上第一次繪製前要等顯示卡做完
        const indices = new (verts <= UINT16_RESTART_INDEX ? Uint16Array : Uint32Array)(capacity * BRIDGE_INDICES_PER_QUAD);
        for (let i = 0; i < indices.length; i++) {
            indices[i] = Math.floor(i / BRIDGE_INDICES_PER_QUAD) * VERTS_PER_QUAD + BRIDGE_QUAD_INDICES[i % BRIDGE_INDICES_PER_QUAD];
        }
        this.geometry.setIndex(new BufferAttribute(indices, INDEX_SIZE));
    }

    private setAttribute(name: string, array: Float32Array | Uint8Array, itemSize: number): BridgeUploadPrefix {
        const attribute = new BufferAttribute(array, itemSize);
        this.geometry.setAttribute(name, attribute);
        return new BridgeUploadPrefix(attribute);
    }
}
