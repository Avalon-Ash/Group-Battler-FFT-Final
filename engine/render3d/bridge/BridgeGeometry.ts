// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeGeometry — 畫家橋：一幀的紀錄 → 資料貼圖（ADR 0083）║
// ║  職責：把 BridgeFrame 的每一筆四邊形寫成資料貼圖裡的四格   ║
// ║        （QUAD_TEXELS），四個角由頂點著色器算；並把連續而且 ║
// ║        GL 狀態相同的切成一段（run，一段一次繪製）。        ║
// ║  [ARCH] 切段（ADR 0042）：只在「是不是 screen、寫不寫深度」 ║
// ║  改變或來源圖超過 R3D_BRIDGE.BATCH_TEXTURES 張時切；裁切   ║
// ║  是每筆的資料，貼圖槽與加法是 tag。                        ║
// ║  先後由 BridgeOrder 重排：不影響任何像素的才對調          ║
// ║  （drawOrder 是畫的次序 → 紀錄）。                         ║
// ║  上游：engine/renderers/bridge/BridgeFrame（純資料）。     ║
// ║  [ARCH] 場景座標的換算只在 WorldSpace（PROJECTED_GLSL）：   ║
// ║  這裡存 2D 世界座標與一個平面高度（貼地＝planeY＋           ║
// ║  R3D_BRIDGE.GROUND_LIFT_PX；直立＝地面線 planeY 加推移）。  ║
// ║  [ARCH] 不碰 2D context、不 import painter；不建立也不上傳 ║
// ║  貼圖（那是 BridgeTextures）。node 測試直接跑。            ║
// ║  [ARCH] 帶裁切的一般筆（如危害區）build 給    ║
// ║  cropMarginPx 時收縮到裁切區域的外框（BridgeCrop）：只縮    ║
// ║  四邊形與來源矩形（uv、world 仍是原四邊形的同一個仿射      ║
// ║  函數），不改位置、順序、混合、顏色、段；紀錄（BridgeFrame）║
// ║  不變，著色器照舊算反鋸齒。大圖被一格六角裁切時不再整張    ║
// ║  光柵化 N 次。                                             ║
// ║  [ARCH] 頂點與索引是固定的（第幾筆、哪個角），不重送；每幀 ║
// ║  只送資料貼圖用到的那幾列（鋪設另帶成員與格高）：先是照畫的順序排的四邊形，      ║
// ║  後面接裁切的半平面（每條一格，同一個裁切只存一份）。      ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferAttribute, BufferGeometry, DataTexture, FloatType, InstancedBufferGeometry, NearestFilter, RGBAFormat, Sphere, Vector3 } from 'three';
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
import type { RenderOp } from '../../renderers/RenderList';
import { drapePlaneY } from '../../renderers/bridge/BridgeDrape';
import type { DrapeMemberInfo } from '../../renderers/GroundDrape';
import { WorldSpace } from '../WorldSpace';
import { clipBounds, createCropRange, cropToBox, cropToClip } from './BridgeCrop';
import { BOX_SIZE, BridgeOrder, bridgeWritesDepth, writeBox } from './BridgeOrder';
import { BRIDGE_INDICES_PER_QUAD, BRIDGE_QUAD_INDICES, BRIDGE_VERTICES_PER_QUAD as VERTS_PER_QUAD } from './bridgeShared';

/** 裁切後的一筆：平行四邊形與來源矩形（BridgeQuad 的同名欄位）各在第幾個 */
const RECT = { OX: 0, OY: 1, UX: 2, UY: 3, VX: 4, VY: 5, SX: 6, SY: 7, SW: 8, SH: 9 } as const;
const RECT_SIZE = Object.keys(RECT).length;
const TEXEL_FLOATS = 4;
/** 資料貼圖一列幾格（4 的倍數，一筆不跨列） */
export const DATA_TEX_WIDTH = 1024;
/** 一筆四格，每格四個數：平行四邊形前四個；後兩個、平面高度、是不是貼地；來源矩形（UV 的起點與寬高）；顏色（三個位元組併成一個整數）、不透明度、tag、裁切 */
export const QUAD_TEXELS = 4;
const QUAD = { OX: 0, OY: 1, UX: 2, UY: 3, VX: 4, VY: 5, PLANE: 6, GROUND: 7, U: 8, V: 9, DU: 10, DV: 11, RGB: 12, ALPHA: 13, TAG: 14, CLIP: 15 } as const;
const QUAD_FLOATS = QUAD_TEXELS * TEXEL_FLOATS;
/** tag＝貼圖槽號，加法再加這個數 */
export const TAG_ADD = 64;
/** 裁切＝第一條半平面在第幾格 × 這個數 ＋ 有幾條（0＝沒有） */
export const CLIP_SIDES = 16;
const BYTE = 256, BYTE_MAX = 255;
/** 固定的頂點：第幾筆、s、t（四個角 (0,0)、(1,0)、(1,1)、(0,1)） */
const VERTEX_SIZE = 3;
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
const INDEX_SIZE = 1;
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
    /** 來源圖，索引＝tag 的槽號。這一段沒用到的槽留著前面幾段的圖（不必重綁），這一幀還沒放過的是 null */
    images: (CanvasImageSource | null)[];
}

/**
 * 直立的四邊形照所屬的段沿地面推多少（未投影的世界像素，往鏡頭為正）：
 * 單位身上的前層（CORE_FRONT、STATUS、AURA）與特效（VFX）＝＋R3D_BRIDGE.UNIT_DEPTH_PX；
 * CORE_BEHIND＝−R3D_BRIDGE.UNIT_DEPTH_PX；其餘（OBSTACLE、PROJECTILE、HAZARD…）＝0。
 */
export function uprightNudgePx(segment: BridgeSegmentKind): number {
    return UPRIGHT_NUDGE_PX[segment];
}

export class BridgeGeometry {
    /** 固定的頂點與索引；每筆 0-1-2、0-2-3 */
    public readonly geometry: BufferGeometry;
    /** 材質讀的資料貼圖（容量長大會換一張，所以材質要共用這個物件） */
    public readonly uniforms: { uQuads: { value: DataTexture | null } } = { uQuads: { value: null } };

    public readonly drapeMeta = { value: 0 };
    public tileBase = 0;
    private capacity = 0;
    private quads = 0;
    private additive = false;
    private runsCount = 0;
    private readonly runs: BridgeRun[] = [];
    /** 每一段寫不寫深度（和 runs 同一個索引；BridgeRun 本身的形狀不動） */
    private readonly runDepth: boolean[] = [];
    /** 每一段有沒有加法或 screen 的四邊形（和 runs 同一個索引；特效亮部保色相要多寫權重的就是這些段） */
    private readonly runFxBlend: boolean[] = [];

    private data = new Float32Array(0);
    private readonly rowViews: Float32Array[] = [];
    /** 這一幀寫了幾格（四邊形加裁切） */
    private texels = 0;
    private slotToQuad = new Uint32Array(0);
    private readonly order = new BridgeOrder();
    /** 貼圖槽現在放哪張圖、最近被第幾段用到（每幀清空） */
    private readonly slotImages: (CanvasImageSource | null)[] = new Array<null>(R3D_BRIDGE.BATCH_TEXTURES).fill(null);
    private readonly slotRun = new Int32Array(R3D_BRIDGE.BATCH_TEXTURES);
    /** 每筆裁切後的平行四邊形（RECT_SIZE 個數一筆）與它的外框 */
    private rects = new Float64Array(0);
    private boxes = new Float64Array(0);

    private readonly crop = createCropRange();
    /** 每個裁切狀態的外框（BOX_SIZE 個數一個；NaN＝這一幀還沒算） */
    private clipBoxes = new Float64Array(0);

    constructor(surface = false) {
        this.geometry = surface ? new InstancedBufferGeometry() : new BufferGeometry();
        if (this.geometry instanceof InstancedBufferGeometry) this.geometry.instanceCount = 1;
    }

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
     * 把這一幀的紀錄寫進資料貼圖並切段。筆數不夠時以 R3D_BRIDGE.CAPACITY_STEP 為單位長大；
     * 夠的時候原地覆寫、只送用到的列，不配置。寫完 geometry 的 drawRange＝這一幀的索引數。
     * cropMarginPx 不是 null 時，帶裁切的四邊形收縮到裁切區域的外框（外擴 cropMarginPx 個 2D 世界 px；BridgeCrop）：
     * 位置、UV、紀錄都不變，只是不再整張光柵化再由著色器丟掉；null＝照原來的整張。
     */
    public build(frame: BridgeFrame, cropMarginPx: number | null = null,
        ranges: readonly number[] | null = null, surface: readonly DrapeMemberInfo[] | null = null,
        tiles?: readonly Readonly<RenderOp>[]): void {
        const count = frame.count;
        this.quads = count;
        this.additive = false;
        this.runsCount = 0;
        this.texels = 0;
        if (count === 0) {
            this.geometry.setDrawRange(0, 0);
            return;
        }
        if (count > this.capacity) {
            this.grow(count);
        }

        this.cropAll(frame, count, cropMarginPx);
        const { rects, slotToQuad: order } = this;
        if (surface || ranges?.length === 0) {
            for (let i = 0; i < count; i++) order[i] = i;
        } else if (ranges) {
            let from = 0;
            for (let i = 0; i < ranges.length; i++) {
                this.order.arrange(frame, ranges[i], this.boxes, order, from);
                from = ranges[i];
            }
        } else {
            this.order.arrange(frame, count, this.boxes, order);
        }
        this.writePlanes(frame, count * QUAD_TEXELS, surface ? count : 0, tiles?.length ?? 0);
        if (tiles) this.writeTiles(tiles);
        const { data } = this;

        this.slotImages.fill(null);
        this.slotRun.fill(0);
        let curRun: BridgeRun | null = null;

        for (let i = 0; i < count; i++) {
            const q = frame.at(order[i]);

            const depthWrite = bridgeWritesDepth(q);
            const screen = q.blend === BridgeBlend.SCREEN;
            let slot = -1;
            if (curRun && curRun.screen === screen && this.runDepth[this.runsCount - 1] === depthWrite) {
                slot = this.slotOf(q.image);
            }
            if (curRun === null || slot < 0) {
                this.keepSlots(curRun);
                let run: BridgeRun | undefined = this.runs[this.runsCount];
                if (!run) {
                    run = { start: i, count: 0, screen, images: [] };
                    this.runs.push(run);
                }
                run.start = i;
                run.count = 0;
                run.screen = screen;
                this.runDepth[this.runsCount] = depthWrite;
                this.runFxBlend[this.runsCount] = false;
                curRun = run;
                this.runsCount++;
                slot = this.slotOf(q.image);
            }
            curRun.count++;
            const isAdd = q.blend === BridgeBlend.ADD;
            this.additive ||= isAdd;
            if (isAdd || screen) this.runFxBlend[this.runsCount - 1] = true;

            const at = order[i] * RECT_SIZE, o = i * QUAD_FLOATS;
            for (let k = RECT.OX; k <= RECT.VY; k++) data[o + k] = rects[at + k];
            const ground = q.plane === BridgePlane.GROUND;
            data[o + QUAD.PLANE] = ground ? q.planeY + R3D_BRIDGE.GROUND_LIFT_PX : WorldSpace.uprightLine(q.planeY, UPRIGHT_NUDGE_PX[q.segment]);
            data[o + QUAD.GROUND] = ground ? 1 : 0;
            if (surface) {
                const m = surface[order[i]], meta = (this.drapeMeta.value + i) * TEXEL_FLOATS;
                data[meta] = m.x;
                data[meta + 1] = m.footY;
                data[meta + 2] = m.reach;
            }
            const invW = q.imageW > 0 ? 1 / q.imageW : 0;
            const invH = q.imageH > 0 ? 1 / q.imageH : 0;
            data[o + QUAD.U] = rects[at + RECT.SX] * invW;
            data[o + QUAD.V] = rects[at + RECT.SY] * invH;
            data[o + QUAD.DU] = rects[at + RECT.SW] * invW;
            data[o + QUAD.DV] = rects[at + RECT.SH] * invH;
            data[o + QUAD.RGB] = (Math.round(q.r * BYTE_MAX) * BYTE + Math.round(q.g * BYTE_MAX)) * BYTE + Math.round(q.b * BYTE_MAX);
            data[o + QUAD.ALPHA] = q.alpha;
            data[o + QUAD.TAG] = isAdd ? slot + TAG_ADD : slot;
            data[o + QUAD.CLIP] = q.clip === NO_BRIDGE_CLIP ? 0
                : (count * QUAD_TEXELS + frame.clipStartOf(q.clip) / BRIDGE_PLANE_FLOATS) * CLIP_SIDES + Math.min(frame.clipCountOf(q.clip), R3D_BRIDGE.MAX_CLIP_PLANES);
        }

        this.keepSlots(curRun);
        this.upload();
        this.geometry.setDrawRange(0, count * BRIDGE_INDICES_PER_QUAD);
    }

    /** 這張圖在現在這一段的槽號：已經在槽裡就沿用，否則換掉最久沒用到的；這一段把每個槽都用滿了回 -1 */
    private slotOf(image: CanvasImageSource): number {
        const { slotImages, slotRun, runsCount } = this;
        let oldest = -1;
        for (let k = 0; k < slotImages.length; k++) {
            if (slotImages[k] === image) {
                slotRun[k] = runsCount;
                return k;
            }
            if (slotRun[k] !== runsCount && (oldest < 0 || slotRun[k] < slotRun[oldest])) oldest = k;
        }
        if (oldest >= 0) {
            slotImages[oldest] = image;
            slotRun[oldest] = runsCount;
        }
        return oldest;
    }

    private keepSlots(run: BridgeRun | null): void {
        if (run) for (let k = 0; k < this.slotImages.length; k++) run.images[k] = this.slotImages[k];
    }

    /** 第 i 筆第 c 個角的 2D 世界座標，和著色器同一個算法（量測與測試讀） */
    public corner(i: number, c: number): { x: number; y: number } {
        const d = this.data, o = i * QUAD_FLOATS, [s, t] = CORNERS[c];
        return { x: d[o + QUAD.OX] + s * d[o + QUAD.UX] + t * d[o + QUAD.VX], y: d[o + QUAD.OY] + s * d[o + QUAD.UY] + t * d[o + QUAD.VY] };
    }

    public dispose(): void {
        this.geometry.dispose();
        this.uniforms.uQuads.value?.dispose();
        this.runs.length = 0;
        this.quads = 0;
        this.runsCount = 0;
    }

    /** 每筆先縮到裁切區域的外框（build 的 cropMarginPx），算好外框給 BridgeOrder；整筆在裁切外的是零面積 */
    private cropAll(frame: BridgeFrame, count: number, cropMarginPx: number | null): void {
        const { rects, boxes, crop } = this;
        if (this.clipBoxes.length < frame.clipStateCount * BOX_SIZE) this.clipBoxes = new Float64Array(frame.clipStateCount * BOX_SIZE * 2);
        const clipBoxes = this.clipBoxes.fill(Number.NaN);
        const planes = frame.clipPlaneBuffer();
        for (let i = 0; i < count; i++) {
            const q = frame.at(i);
            let { ox, oy, ux, uy, vx, vy, sx, sy, sw, sh } = q;
            if (cropMarginPx !== null && q.clip !== NO_BRIDGE_CLIP) {
                const start = frame.clipStartOf(q.clip), sides = frame.clipCountOf(q.clip), at = q.clip * BOX_SIZE;
                const straight = uy === 0 && vx === 0 && ux > 0 && vy > 0;
                if (straight && Number.isNaN(clipBoxes[at])) clipBounds(planes, start, sides, cropMarginPx, clipBoxes, at);
                if (straight ? cropToBox(ox, oy, ux, vy, clipBoxes, at, crop) : cropToClip(ox, oy, ux, uy, vx, vy, planes, start, sides, cropMarginPx, crop)) {
                    const ds = crop.s1 - crop.s0;
                    const dt = crop.t1 - crop.t0;
                    ox = q.ox + crop.s0 * q.ux + crop.t0 * q.vx;
                    oy = q.oy + crop.s0 * q.uy + crop.t0 * q.vy;
                    ux = q.ux * ds;
                    uy = q.uy * ds;
                    vx = q.vx * dt;
                    vy = q.vy * dt;
                    sx = q.sx + crop.s0 * q.sw;
                    sy = q.sy + crop.t0 * q.sh;
                    sw = q.sw * ds;
                    sh = q.sh * dt;
                } else {
                    // 整筆都在裁切之外：寫成零面積（一筆都不少，段與索引照舊），不光柵化任何像素
                    ux = uy = vx = vy = 0;
                    sw = sh = 0;
                }
            }
            const o = i * RECT_SIZE;
            rects[o + RECT.OX] = ox; rects[o + RECT.OY] = oy; rects[o + RECT.UX] = ux; rects[o + RECT.UY] = uy; rects[o + RECT.VX] = vx; rects[o + RECT.VY] = vy;
            rects[o + RECT.SX] = sx; rects[o + RECT.SY] = sy; rects[o + RECT.SW] = sw; rects[o + RECT.SH] = sh;
            const left = ox + Math.min(0, ux) + Math.min(0, vx), top = oy + Math.min(0, uy) + Math.min(0, vy);
            const right = ox + Math.max(0, ux) + Math.max(0, vx), bottom = oy + Math.max(0, uy) + Math.max(0, vy);
            writeBox(boxes, i, left, top, right, bottom);
        }
    }

    /** 這一幀的裁切半平面接在四邊形後面，一條一格 */
    private writePlanes(frame: BridgeFrame, from: number, surfaceCount: number, tileCount: number): void {
        const states = frame.clipStateCount;
        const planes = states === 0 ? 0 : (frame.clipStartOf(states - 1) / BRIDGE_PLANE_FLOATS + frame.clipCountOf(states - 1));
        this.drapeMeta.value = from + planes;
        this.tileBase = this.drapeMeta.value + surfaceCount;
        this.texels = this.tileBase + tileCount;
        this.reserve(this.texels);
        const { data } = this, src = frame.clipPlaneBuffer();
        for (let i = 0, o = from * TEXEL_FLOATS, k = 0; i < planes; i++, o += TEXEL_FLOATS, k += BRIDGE_PLANE_FLOATS) {
            data[o] = src[k];
            data[o + 1] = src[k + 1];
            data[o + 2] = src[k + 2];
        }
    }

    private writeTiles(tiles: readonly Readonly<RenderOp>[]): void {
        for (let i = 0; i < tiles.length; i++) {
            const tile = tiles[i], offset = (this.tileBase + i) * TEXEL_FLOATS;
            this.data[offset] = tile.tx;
            this.data[offset + 1] = tile.ty - tile.th;
            this.data[offset + 2] = drapePlaneY(tile);
            this.data[offset + 3] = tile.tsize;
        }
    }

    /** 資料貼圖放得下這麼多格；不夠就換一張大的（先前寫的不留，每幀都重寫） */
    private reserve(texels: number): void {
        if (texels * TEXEL_FLOATS <= this.data.length) return;
        const rows = Math.ceil(texels / DATA_TEX_WIDTH * R3D_BRIDGE.DATA_HEADROOM);
        this.data = new Float32Array(rows * DATA_TEX_WIDTH * TEXEL_FLOATS);
        this.rowViews.length = 0;
        this.uniforms.uQuads.value?.dispose();
        const texture = new DataTexture(this.data, DATA_TEX_WIDTH, rows, RGBAFormat, FloatType);
        texture.minFilter = texture.magFilter = NearestFilter;
        this.uniforms.uQuads.value = texture;
    }

    /**
     * 一次只交用到的那幾列。不用 three 的部分更新：它每一列都把整塊資料交出去再跳過前面，WebKit 可能整塊搬。
     * 第一次要交整張（顯示卡那邊照它的高度配置），所以 context 還原後要重建（invalidate）。
     */
    private upload(): void {
        const texture = this.uniforms.uQuads.value!;
        if (texture.version > 0) {
            const rows = Math.ceil(this.texels / DATA_TEX_WIDTH), { image } = texture;
            if (image.height !== rows) {
                image.height = rows;
                image.data = this.rowViews[rows] ??= this.data.subarray(0, rows * DATA_TEX_WIDTH * TEXEL_FLOATS);
            }
        }
        texture.needsUpdate = true;
    }

    /** context 還原後呼叫：下一次 build 重建資料貼圖 */
    public invalidate(): void {
        this.uniforms.uQuads.value?.dispose();
        this.uniforms.uQuads.value = null;
        this.data = new Float32Array(0);
        this.rowViews.length = 0;
    }

    private grow(needed: number): void {
        // three 在 dispose 時移除當下掛著的 GPU buffers，必須在替換前釋放。
        if (this.capacity > 0) this.geometry.dispose();
        const nextCap = Math.ceil(needed / R3D_BRIDGE.CAPACITY_STEP) * R3D_BRIDGE.CAPACITY_STEP;
        this.allocate(nextCap);
        this.slotToQuad = new Uint32Array(nextCap);
        this.rects = new Float64Array(nextCap * RECT_SIZE);
        this.boxes = new Float64Array(nextCap * BOX_SIZE);
    }

    /** 暖機：一筆零面積的四邊形，專門編譯材質 */
    public static createWarmup(surface = false): BridgeGeometry {
        const bridge = new BridgeGeometry(surface);
        bridge.allocate(1);
        bridge.drapeMeta.value = QUAD_TEXELS;
        bridge.tileBase = QUAD_TEXELS + 1;
        bridge.texels = surface ? bridge.tileBase + 1 : QUAD_TEXELS;
        bridge.reserve(bridge.texels);
        bridge.upload();
        bridge.geometry.setDrawRange(0, BRIDGE_INDICES_PER_QUAD);
        return bridge;
    }

    private allocate(capacity: number): void {
        this.capacity = capacity;
        const verts = capacity * VERTS_PER_QUAD;
        const fixed = new Float32Array(verts * VERTEX_SIZE);
        for (let v = 0; v < verts; v++) {
            const [s, t] = CORNERS[v % VERTS_PER_QUAD];
            fixed.set([Math.floor(v / VERTS_PER_QUAD), s, t], v * VERTEX_SIZE);
        }
        // position 是資料索引，透明排序用的中心不能隨紀錄數改變。
        this.geometry.boundingSphere ??= new Sphere(new Vector3(0, 0.5, 0.5), 0);
        this.geometry.setAttribute('position', new BufferAttribute(fixed, VERTEX_SIZE));
        const indices = new (verts <= UINT16_RESTART_INDEX ? Uint16Array : Uint32Array)(capacity * BRIDGE_INDICES_PER_QUAD);
        for (let i = 0; i < indices.length; i++) {
            indices[i] = Math.floor(i / BRIDGE_INDICES_PER_QUAD) * VERTS_PER_QUAD + BRIDGE_QUAD_INDICES[i % BRIDGE_INDICES_PER_QUAD];
        }
        this.geometry.setIndex(new BufferAttribute(indices, INDEX_SIZE));
    }
}
