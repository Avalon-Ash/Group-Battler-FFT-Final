// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeFrame — 畫家橋的紀錄格式（ADR 0038、0039）          ║
// ║  職責：一幀裡橋要畫的每一筆貼圖，寫成和 Canvas 2D、three   ║
// ║        都無關的純資料：來源圖與來源矩形、在 2D 世界座標    ║
// ║        裡的平行四邊形、不透明度、染色、混合、裁切、        ║
// ║        平面標記與它的參數。                                ║
// ║  上游：BridgeCapture（讓現有的 painter 用 MaskRecorder 這支║
// ║        畫筆跑一次，畫筆把每一筆直接寫成這些紀錄）。        ║
// ║  下游：engine/render3d/bridge（只吃這份紀錄，不碰 2D       ║
// ║        context、不 import painter）。                      ║
// ║  [ARCH] 座標是「2D 世界座標」：和 painter 畫的時候同一個   ║
// ║  座標系（X＝世界 px、Y＝已經乘過 ISO_SCALE_Y 並扣掉高度的  ║
// ║  繪製 Y），不含鏡頭。換成 3D 位置只在 WorldSpace           ║
// ║  （RenderSpec §15）。                                      ║
// ║  [ARCH] 平面是明確標記，不照形狀猜（ADR 0039）：           ║
// ║    GROUND  貼地：四個角在高度 planeY 的水平面上。          ║
// ║            planeY＝離零平面的高度（世界 px；已含漂浮，     ║
// ║            扣掉轉場位移），所以地面點的 py＝繪製 Y＋planeY。║
// ║    UPRIGHT 直立：四個角在一個鉛直面上，鉛直面站在地面線    ║
// ║            py＝planeY 上。planeY＝所屬 op 的排序鍵         ║
// ║            （op.y＋op.sortBias）；往鏡頭或往後推的量由     ║
// ║            3D 那一側照 segment 加，不在這裡加。            ║
// ║  [ARCH] 螢幕上的位置只由平行四邊形決定，和 planeY 無關     ║
// ║  （正交相機）：planeY 錯只會錯遮擋，不會錯位置。           ║
// ║  [ARCH] 每幀重用同一批物件（pool），紀錄在下一次 reset     ║
// ║  之前有效；跨幀紀錄只在對應資料失效時 reset。                                                ║
// ╚══════════════════════════════════════════════════════════╝

import { BridgePlane, type BridgePlaneKind } from './PlaneMark';

export { BridgePlane, type BridgePlaneKind };

/** 混合（ADR 0039）：OVER＝source-over、ADD＝lighter、SCREEN＝screen。其餘種類不產生紀錄，算進 stats.badBlend */
export const BridgeBlend = { OVER: 0, ADD: 1, SCREEN: 2 } as const;
export type BridgeBlendKind = typeof BridgeBlend[keyof typeof BridgeBlend];

/** Canvas 2D 的混合 → 橋的混合；不支援的回 null */
export function bridgeBlendOf(op: string): BridgeBlendKind | null {
    if (op === 'source-over') return BridgeBlend.OVER;
    if (op === 'lighter') return BridgeBlend.ADD;
    if (op === 'screen') return BridgeBlend.SCREEN;
    return null;
}

/**
 * 這一筆屬於哪一段（哪種 op 的哪個部分）。3D 那一側照它決定直立面往前或往後推多少；統計與驗收也照它分。
 * 預設平面寫在 BRIDGE_SEGMENT_PLANE；經 drawPart 畫的零件照 drawPart 自己的 ground 標記，蓋過預設。
 */
export enum BridgeSegment {
    /** TERRAIN op 帶的基礎疊層（狀態地色、縮圈染色、地塊光、有單位的格） */
    TILE_OVERLAY,
    /** OVERLAY op：射程、游標、預警、背水一戰的格線標示 */
    OVERLAY,
    /** HAZARD op：危害區（液面與零件） */
    HAZARD,
    /** OBSTACLE op：障礙物精靈與它的加法疊層 */
    OBSTACLE,
    /** UNIT op 的棋座（陣營色框） */
    PEDESTAL,
    /** UNIT op 的核心寶石，壓在角色後面的那一層 */
    CORE_BEHIND,
    /** UNIT op 的核心寶石，角色前面的那一層 */
    CORE_FRONT,
    /** AURA op：施法光環（不含由貼地鋪設畫的詠唱環） */
    AURA,
    /** VFX op：特效粒子 */
    VFX,
    /** PROJECTILE op：投射物與拖尾 */
    PROJECTILE,
    /** 世界尾段的狀態零件層（StatusOrchestrator，逐單位） */
    STATUS,
    /** 奧義命中光爆（UltWorldRenderer；逐顆，在狀態零件層之後） */
    ULT_IMPACT,
    /** 貼地鋪設與懸空平面（GroundDrape 的成員，由 BridgeDrape 記） */
    DRAPE,
}
export type BridgeSegmentKind = BridgeSegment;

/** 每一段的預設平面（直接貼圖、純色填色用它；drawPart 自己標的蓋過它） */
export const BRIDGE_SEGMENT_PLANE: Readonly<Record<BridgeSegmentKind, BridgePlaneKind>> = {
    [BridgeSegment.TILE_OVERLAY]: BridgePlane.GROUND,
    [BridgeSegment.OVERLAY]: BridgePlane.GROUND,
    [BridgeSegment.HAZARD]: BridgePlane.GROUND,
    [BridgeSegment.OBSTACLE]: BridgePlane.UPRIGHT,
    [BridgeSegment.PEDESTAL]: BridgePlane.GROUND,
    [BridgeSegment.CORE_BEHIND]: BridgePlane.UPRIGHT,
    [BridgeSegment.CORE_FRONT]: BridgePlane.UPRIGHT,
    [BridgeSegment.AURA]: BridgePlane.UPRIGHT,
    [BridgeSegment.VFX]: BridgePlane.UPRIGHT,
    [BridgeSegment.PROJECTILE]: BridgePlane.UPRIGHT,
    [BridgeSegment.STATUS]: BridgePlane.UPRIGHT,
    [BridgeSegment.ULT_IMPACT]: BridgePlane.UPRIGHT,
    [BridgeSegment.DRAPE]: BridgePlane.GROUND,
};

/** 來源圖的原始像素寬：圖片用 naturalWidth、影片用 videoWidth，其餘（畫布、點陣圖）用 width；還沒載完或被釋放的是 0 */
export function imageWidth(image: CanvasImageSource): number {
    const i = image as { naturalWidth?: number; videoWidth?: number; width?: unknown };
    const w = i.naturalWidth ?? i.videoWidth ?? i.width;
    return typeof w === 'number' ? w : 0;
}

/** 來源圖的原始像素高，規則同 imageWidth */
export function imageHeight(image: CanvasImageSource): number {
    const i = image as { naturalHeight?: number; videoHeight?: number; height?: unknown };
    const h = i.naturalHeight ?? i.videoHeight ?? i.height;
    return typeof h === 'number' ? h : 0;
}

/** 一筆貼圖。平行四邊形：來源矩形的 (u, v)∈[0,1]² 對到 2D 世界座標 (ox＋u·ux＋v·vx, oy＋u·uy＋v·vy) */
export interface BridgeQuad {
    /** 來源圖（畫布或圖片）。純色填色用共用的白色來源圖，顏色在 r、g、b */
    image: CanvasImageSource;
    /** 來源圖的原始寬高（next 寫；3D 那一側不必再問一次瀏覽器） */
    imageW: number; imageH: number;
    /** 來源矩形（來源圖的像素；整張圖時已經填成 0、0、寬、高） */
    sx: number; sy: number; sw: number; sh: number;
    ox: number; oy: number;
    ux: number; uy: number;
    vx: number; vy: number;
    /** 不透明度（globalAlpha × 純色本身的 alpha），0～1 */
    alpha: number;
    /** 染色（0～1）：貼圖是 1、1、1；純色填色是那個顏色 */
    r: number; g: number; b: number;
    blend: BridgeBlendKind;
    plane: BridgePlaneKind;
    /** 平面的參數，意義隨 plane（見檔頭） */
    planeY: number;
    segment: BridgeSegmentKind;
    /** 裁切狀態的序號（BridgeFrame.clipAt）；NO_BRIDGE_CLIP＝沒有 */
    clip: number;
}

export const NO_BRIDGE_CLIP = -1;
/** 一個半平面的浮點數個數：(nx, ny, c)，nx·x＋ny·y＋c ≥ 0 在裡面，|n|＝1，單位是 2D 世界 px */
export const BRIDGE_PLANE_FLOATS = 3;

/** 記不下來的（這一幀；不是 0 就代表畫面上少了東西，量測與驗收把它們當失敗） */
export interface BridgeFrameStats {
    /** 不是 drawImage、也不是純色凸多邊形填色的繪製（漸層、曲線、文字、fillRect…） */
    nonBlit: number;
    /** 記不下來的裁切（曲線、凹、太多邊） */
    badClip: number;
    /** 橋不支援的混合（不是 source-over、lighter、screen） */
    badBlend: number;
    /** 濾鏡或陰影 */
    badState: number;
}

const createQuad = (image: CanvasImageSource): BridgeQuad => ({
    image, imageW: 0, imageH: 0, sx: 0, sy: 0, sw: 0, sh: 0, ox: 0, oy: 0, ux: 0, uy: 0, vx: 0, vy: 0, alpha: 1, r: 1, g: 1, b: 1,
    blend: BridgeBlend.OVER, plane: BridgePlane.UPRIGHT, planeY: 0, segment: BridgeSegment.VFX, clip: NO_BRIDGE_CLIP,
});

/** 裁切表的起始容量（半平面數；不夠就加倍） */
const INITIAL_CLIP_PLANES = 64;

export class BridgeFrame {
    private readonly pool: BridgeQuad[] = [];
    private n = 0;
    private planes = new Float32Array(INITIAL_CLIP_PLANES * BRIDGE_PLANE_FLOATS);
    private planeFloats = 0;
    private readonly clipStart: number[] = [];
    private readonly clipCount: number[] = [];
    public readonly stats: BridgeFrameStats = { nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 };

    /** 這一幀有幾筆（at(0..count−1)，順序＝繪製順序＝透明物彼此的先後，K3） */
    public get count(): number {
        return this.n;
    }

    public at(i: number): BridgeQuad {
        return this.pool[i];
    }

    /** 開始新的一幀：清空紀錄、裁切表與統計（物件留著重用） */
    public reset(): void {
        this.n = 0;
        this.planeFloats = 0;
        this.clipStart.length = this.clipCount.length = 0;
        const s = this.stats;
        s.nonBlit = s.badClip = s.badBlend = s.badState = 0;
    }

    /** 拿下一筆來填（其他欄位是上一幀留下的值，呼叫端要每一欄都寫）；已經讀過圖的寬高就一起給 */
    public next(image: CanvasImageSource, w = imageWidth(image), h = imageHeight(image)): BridgeQuad {
        let q = this.pool[this.n];
        if (!q) {
            q = createQuad(image);
            this.pool.push(q);
        }
        this.n++;
        q.image = image;
        q.imageW = w;
        q.imageH = h;
        return q;
    }

    /**
     * 加一個裁切狀態（count 個半平面，從 src[offset] 起每個 BRIDGE_PLANE_FLOATS 個數），回它的序號。
     * 半平面的單位要是 2D 世界 px。
     */
    public addClip(src: ArrayLike<number>, offset: number, count: number): number {
        const floats = count * BRIDGE_PLANE_FLOATS;
        if (this.planeFloats + floats > this.planes.length) {
            const grown = new Float32Array(Math.max(this.planes.length * 2, this.planeFloats + floats));
            grown.set(this.planes);
            this.planes = grown;
        }
        for (let i = 0; i < floats; i++) this.planes[this.planeFloats + i] = src[offset + i];
        this.clipStart.push(this.planeFloats);
        this.clipCount.push(count);
        this.planeFloats += floats;
        return this.clipStart.length - 1;
    }

    /** 裁切半平面的緩衝（零配置讀法：搭配 clipStartOf、clipCountOf；緩衝長大時會換新陣列，每次用都重取） */
    public clipPlaneBuffer(): Float32Array {
        return this.planes;
    }

    /** 裁切狀態 i 的半平面在 clipPlaneBuffer 的起點（浮點索引） */
    public clipStartOf(i: number): number {
        return this.clipStart[i];
    }

    /** 裁切狀態 i 的半平面個數 */
    public clipCountOf(i: number): number {
        return this.clipCount[i];
    }

    /** 這一幀有幾個裁切狀態 */
    public get clipStateCount(): number {
        return this.clipStart.length;
    }

    /** 裁切狀態 i 的半平面：planes[start .. start＋count × BRIDGE_PLANE_FLOATS) */
    public clipAt(i: number): { planes: Float32Array; start: number; count: number } {
        return { planes: this.planes, start: this.clipStart[i], count: this.clipCount[i] };
    }
}
