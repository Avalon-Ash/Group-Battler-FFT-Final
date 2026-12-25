// ╔══════════════════════════════════════════════════════════╗
// ║  MaskRecorder — 特效的畫筆：畫布呼叫直接寫成四邊形         ║
// ║  職責：長得像 Canvas 2D 的純 JS 物件（ADR 0040 B2、0079）。║
// ║        painter 照原樣呼叫 drawImage、save、rotate、clip…，  ║
// ║        每一筆當下就寫進 BridgeFrame；沒有真的畫布，也沒有   ║
// ║        中間那份紀錄。                                      ║
// ║  上游：BridgeCapture、BridgeDrape（begin 給目的地與所屬的段）。║
// ║  下游：BridgeFrame → engine/render3d/bridge。              ║
// ║  [ARCH] 純色的凸多邊形 fill（六角填色）＝一張純白來源圖貼在  ║
// ║        多邊形外框、裁成那個多邊形（和現在的裁切取交集）；     ║
// ║        純色、miter 接角的封閉凸多邊形 stroke＝每條邊一塊梯形  ║
// ║        （內外兩條邊反鋸齒，接角的兩條分角線是硬邊，相鄰兩塊  ║
// ║        不重疊）。不透明度＝globalAlpha × 顏色本身的 alpha。  ║
// ║  [ARCH] 狀態照 Canvas 2D 的規則：globalAlpha 給範圍外的值    ║
// ║        會被忽略（留舊值），不是夾住；save／restore 一起存取  ║
// ║        變換、裁切與樣式。顏色字串由瀏覽器正規化一次後快取。  ║
// ║  [ARCH] 平面：drawPart 標的（planeMark）優先，沒標的吃那一段 ║
// ║        的預設。單位身上的貼地零件可以浮在空中：畫在腳底上方  ║
// ║        多高，水平面就高多少（floorDrawY；近似，繞著單位轉的  ║
// ║        小零件會把前後的偏移當成高低）。                      ║
// ║  [ARCH] 記不下來的一律計數、不畫：上面以外的繪製（漸層或     ║
// ║        圖樣填色、曲線路徑、文字、fillRect…）、曲線或凹的裁切、║
// ║        source-over／lighter／screen 以外的混合、濾鏡與陰影。 ║
// ║        runtime-smoke 把它們當失敗。                          ║
// ╚══════════════════════════════════════════════════════════╝

import { LIGHTING } from '../../../constants';
import { createRawCanvas } from '../../graphics/CanvasUtils';
import type { PartLight } from '../vfxparts/PartSpec';
import {
    BRIDGE_PLANE_FLOATS as PLANE_FLOATS, BRIDGE_SEGMENT_PLANE, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP,
    bridgeBlendOf, imageHeight, imageWidth,
    type BridgeBlendKind, type BridgeFrame, type BridgePlaneKind, type BridgeQuad, type BridgeSegmentKind,
} from './BridgeFrame';
import { bridgeLightContexts, partLightMark, planeMark, UNMARKED_PLANE } from './PlaneMark';

/** begin 的 floorDrawY：這一段不屬於任何單位 */
export const NO_FLOOR = Number.NEGATIVE_INFINITY;
/** 平行四邊形的中心＝原點加兩條邊各一半 */
const HALF = 0.5;
/**
 * 一個裁切狀態最多幾個半平面；超過的記不下來（badClip）。貼地鋪設逐格加的六角 6 個也算在這個上限裡（BridgeDrape）。
 */
export const MAX_CLIP_PLANES = 12;
/** 描邊一塊梯形的半平面數：外緣、內緣、兩條分角線 */
const STROKE_PIECE_PLANES = 4;
/** 硬邊（描邊接角的分角線）：半平面乘這個倍數，著色器的反鋸齒寬度縮成 1／HARD_EDGE 個目的像素 */
const HARD_EDGE = 256;
/**
 * 填色、描邊的四邊形往外多蓋的像素：裁切反鋸齒在邊外再推半個目的像素。
 */
const FILL_PAD_PX = 2;
/** 純色來源圖（全白、不透明）的邊長；線性取樣下整張都是 1 */
const SOLID_PX = 4;
/** 一條路徑最多記幾個頂點（超過就當成記不下來的裁切） */
const MAX_PATH_POINTS = 16;
/** 邊長小於這個（世界 px）的邊不算（重複點） */
const MIN_EDGE_PX = 1e-6;
/** 裁切半平面表的起始容量（裁切狀態數，超過就加倍） */
const INITIAL_CLIP_STATES = 8;
const BYTE_MAX = 255;
const HEX_RADIX = 16;

/** 零件光的去處：一般的段＝事件光候選；貼地鋪設先留著，逐格貼出去時才收 */
export interface PartLightSink {
    addQuad(out: BridgeFrame, q: BridgeQuad, light: PartLight, u: number, v: number, scale: number): boolean;
}

interface Rgba { r: number; g: number; b: number; a: number }
type CanvasStyle = string | CanvasGradient | CanvasPattern;

/** 顏色快取最多幾種（逐幀變的顏色字串會一直是新的，滿了整份重來） */
const MAX_COLORS = 512;
const colors = new Map<string, Rgba | null>();
/** 正規化顏色之前先填的記號：讀回來還是它＝那個字串不是顏色 */
const NOT_A_COLOR = '#010203';
const HEX_COLOR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/;
/** rgb(r, g, b) 或 rgba(r, g, b, a) */
const RGB_COLOR = /^rgba?\(([^,]+),([^,]+),([^,]+)(?:,([^,]+))?\)$/;

let solid: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
/** 純色來源圖（全白、不透明；靜態，使用端只上傳一次）；它的 context 順便用來認顏色字串、量字寬 */
function solidSource(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    if (!solid) {
        const canvas = createRawCanvas(SOLID_PX, SOLID_PX);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas2d');
        ctx.fillStyle = LIGHTING.MASK_SOLID;
        ctx.fillRect(0, 0, SOLID_PX, SOLID_PX);
        solid = { canvas, ctx };
    }
    return solid;
}

/** 顏色字串 → RGBA（0～1）；漸層、圖樣、認不得的回 null（記不下來） */
function colorOf(style: CanvasStyle): Rgba | null {
    if (typeof style !== 'string') return null;
    let color = colors.get(style);
    if (color === undefined) {
        const { ctx } = solidSource();
        ctx.fillStyle = NOT_A_COLOR;
        ctx.fillStyle = style;
        color = ctx.fillStyle === NOT_A_COLOR ? null : parseColor(ctx.fillStyle);
        if (colors.size >= MAX_COLORS) colors.clear();
        colors.set(style, color);
    }
    return color;
}

/** Canvas 2D 讀回的顏色：'#rrggbb' 或 'rgba(r, g, b, a)' */
function parseColor(css: string): Rgba | null {
    const hex = HEX_COLOR.exec(css);
    const m = hex ?? RGB_COLOR.exec(css);
    if (!m) return null;
    const byte = (s: string): number => Math.max(0, Math.min(1, (hex ? parseInt(s, HEX_RADIX) : Number(s)) / BYTE_MAX));
    const [, r, g, b, a] = m;
    const alpha = a === undefined ? 1 : Number(a);
    return Number.isFinite(alpha) ? { r: byte(r), g: byte(g), b: byte(b), a: Math.max(0, Math.min(1, alpha)) } : null;
}

/**
 * 凸多邊形（n 個頂點 x0, y0, x1, y1…，順逆時針皆可）→ 半平面，寫進 out[o..]，回寫了幾個；不是凸多邊形或退化回 −1。
 * 邊長小於 MIN_EDGE_PX 的邊（重複點）不寫。
 */
export function convexPlanes(p: ArrayLike<number>, n: number, out: Float32Array, o: number): number {
    if (n < 3) return -1;
    let area = 0;
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1];
    }
    if (area === 0) return -1;
    const sign = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, k = (i + 2) % n;
        const ex = p[j * 2] - p[i * 2], ey = p[j * 2 + 1] - p[i * 2 + 1];
        const fx = p[k * 2] - p[j * 2], fy = p[k * 2 + 1] - p[j * 2 + 1];
        if ((ex * fy - ey * fx) * sign < 0) return -1;
    }
    let w = 0;
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ex = p[j * 2] - p[i * 2], ey = p[j * 2 + 1] - p[i * 2 + 1];
        const len = Math.hypot(ex, ey);
        if (len <= MIN_EDGE_PX) continue;
        // 內側：sign × cross(邊, q − p_i) ≥ 0 → n＝sign × (−ey, ex)／|邊|
        const nx = -ey * sign / len, ny = ex * sign / len;
        out[o++] = nx; out[o++] = ny; out[o++] = -(nx * p[i * 2] + ny * p[i * 2 + 1]);
        w++;
    }
    return w;
}

/** save／restore 存取的狀態 */
interface PenState {
    globalAlpha: number;
    globalCompositeOperation: GlobalCompositeOperation;
    fillStyle: CanvasStyle;
    strokeStyle: CanvasStyle;
    lineWidth: number;
    lineJoin: CanvasLineJoin;
    miterLimit: number;
    dash: number[];
    filter: string;
    shadowColor: string;
    shadowBlur: number;
    shadowOffsetX: number;
    shadowOffsetY: number;
    /** 目前的裁切狀態（NO_BRIDGE_CLIP＝沒有） */
    clipId: number;
    /** 變換（2D 仿射，Canvas 2D 的 a～f） */
    ma: number; mb: number; mc: number; md: number; me: number; mf: number;
}

/** Canvas 2D 規格的預設值：每次 begin 從這裡開始，不沿用上一次留下的 */
const DEFAULT_STATE: Readonly<PenState> = {
    globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: LIGHTING.MASK_DEFAULT_STYLE, strokeStyle: LIGHTING.MASK_DEFAULT_STYLE,
    lineWidth: 1, lineJoin: 'miter', miterLimit: 10, dash: [], filter: 'none',
    shadowColor: 'rgba(0, 0, 0, 0)', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    clipId: NO_BRIDGE_CLIP, ma: 1, mb: 0, mc: 0, md: 1, me: 0, mf: 0,
};

function copyState(from: Readonly<PenState>, to: PenState): void {
    to.globalAlpha = from.globalAlpha;
    to.globalCompositeOperation = from.globalCompositeOperation;
    to.fillStyle = from.fillStyle;
    to.strokeStyle = from.strokeStyle;
    to.lineWidth = from.lineWidth;
    to.lineJoin = from.lineJoin;
    to.miterLimit = from.miterLimit;
    to.dash = from.dash;
    to.filter = from.filter;
    to.shadowColor = from.shadowColor;
    to.shadowBlur = from.shadowBlur;
    to.shadowOffsetX = from.shadowOffsetX;
    to.shadowOffsetY = from.shadowOffsetY;
    to.clipId = from.clipId;
    to.ma = from.ma; to.mb = from.mb; to.mc = from.mc; to.md = from.md; to.me = from.me; to.mf = from.mf;
}

/**
 * begin 回傳的就是自己（型別當成 CanvasRenderingContext2D）：方法與欄位的名字照 Canvas 2D，
 * painter 用得到的都在；沒列的方法 painter 一呼叫就會丟錯，不會默默少畫。
 */
export class MaskRecorder implements PenState {
    // 狀態（PenState）；globalAlpha 在下面
    private alphaNow = 1;
    public globalCompositeOperation: GlobalCompositeOperation = DEFAULT_STATE.globalCompositeOperation;
    public fillStyle: CanvasStyle = DEFAULT_STATE.fillStyle;
    public strokeStyle: CanvasStyle = DEFAULT_STATE.strokeStyle;
    public lineWidth = DEFAULT_STATE.lineWidth;
    public lineJoin: CanvasLineJoin = DEFAULT_STATE.lineJoin;
    public miterLimit = DEFAULT_STATE.miterLimit;
    public dash = DEFAULT_STATE.dash;
    public filter = DEFAULT_STATE.filter;
    public shadowColor = DEFAULT_STATE.shadowColor;
    public shadowBlur = 0;
    public shadowOffsetX = 0;
    public shadowOffsetY = 0;
    public clipId = NO_BRIDGE_CLIP;
    public ma = 1; public mb = 0; public mc = 0; public md = 1; public me = 0; public mf = 0;
    private readonly stack: PenState[] = [];
    private depth = 0;

    // begin 給的：寫到哪裡、所屬的段、平面高度、零件光、蓋過混合
    private out!: BridgeFrame;
    private segment: BridgeSegmentKind = BridgeSegment.VFX;
    private floorDrawY = NO_FLOOR;
    private groundPlaneY = 0;
    private uprightPlaneY = 0;
    private lights: PartLightSink | null = null;
    private blendOverride: BridgeBlendKind | null = null;

    /** 裁切狀態：每個狀態在 planes 裡的起點與半平面數，以及它在 out 的序號（用到才加）；子狀態複製父狀態再加 */
    private readonly clipStart: number[] = [];
    private readonly clipCount: number[] = [];
    private readonly clipOut: number[] = [];
    private planes = new Float32Array(MAX_CLIP_PLANES * PLANE_FLOATS * INITIAL_CLIP_STATES);
    private planeFloats = 0;

    /** 目前的路徑（變換後）：只記單一子路徑的折線；complex＝曲線或多段 */
    private readonly pathPts = new Float64Array(MAX_PATH_POINTS * 2);
    private pathLen = 0;
    private pathSubpaths = 0;
    private pathComplex = false;
    private pathClosed = false;
    private readonly pathPlanes = new Float32Array(MAX_PATH_POINTS * PLANE_FLOATS);
    /** 描邊的暫存：邊 i 往內的單位法向量與 c、頂點 i 接角的分角線方向與 miter 長度、一塊梯形的半平面 */
    private readonly edgeN = new Float64Array(MAX_PATH_POINTS * 2);
    private readonly edgeC = new Float64Array(MAX_PATH_POINTS);
    private readonly jointU = new Float64Array(MAX_PATH_POINTS * 2);
    private readonly jointM = new Float64Array(MAX_PATH_POINTS);
    private readonly piece = new Float32Array(STROKE_PIECE_PLANES * PLANE_FLOATS);
    private readonly solid = solidSource();

    constructor() {
        bridgeLightContexts.add(this.asContext());
    }

    private asContext(): CanvasRenderingContext2D {
        return this as unknown as CanvasRenderingContext2D;
    }

    /**
     * 開始畫一段：狀態回到預設，之後的每一筆寫進 out。回傳的 context 交給 painter，下一次 begin 之前有效；不能巢狀。
     * @param floorDrawY 所屬單位腳底的繪製 Y（單位身上的段）；不屬於單位的段給 NO_FLOOR
     * @param groundPlaneY 貼地的四邊形所在的高度
     * @param uprightPlaneY 直立的四邊形站的地面線
     * @param blend 起始的混合
     * @param blendOverride 不是 null 時每一筆都用它（貼地鋪設的成員混合）
     */
    public begin(
        out: BridgeFrame, segment: BridgeSegmentKind, floorDrawY: number, groundPlaneY: number, uprightPlaneY: number, lights: PartLightSink | null,
        blend: GlobalCompositeOperation = 'source-over', blendOverride: BridgeBlendKind | null = null,
    ): CanvasRenderingContext2D {
        this.out = out;
        this.segment = segment;
        this.floorDrawY = floorDrawY;
        this.groundPlaneY = groundPlaneY;
        this.uprightPlaneY = uprightPlaneY;
        this.lights = lights;
        this.blendOverride = blendOverride;
        copyState(DEFAULT_STATE, this);
        this.globalCompositeOperation = blend;
        this.depth = 0;
        this.clipStart.length = this.clipCount.length = this.clipOut.length = 0;
        this.planeFloats = 0;
        this.beginPath();
        return this.asContext();
    }

    // ── 狀態 ──

    public get globalAlpha(): number {
        return this.alphaNow;
    }

    /** 範圍外與 NaN 照 Canvas 2D 忽略 */
    public set globalAlpha(v: number) {
        if (v >= 0 && v <= 1) this.alphaNow = v;
    }

    public save(): void {
        copyState(this, this.stack[this.depth++] ??= { ...DEFAULT_STATE });
    }

    public restore(): void {
        if (this.depth > 0) copyState(this.stack[--this.depth], this);
    }

    public setLineDash(d: number[]): void {
        this.dash = d;
    }

    public getLineDash(): number[] {
        return this.dash;
    }

    // ── 變換 ──

    public setTransform(a?: number | DOMMatrix2DInit, b = 0, c = 0, d = 1, e = 0, f = 0): void {
        if (typeof a === 'number') this.setM(a, b, c, d, e, f);
        else this.setM(a?.a ?? a?.m11 ?? 1, a?.b ?? a?.m12 ?? 0, a?.c ?? a?.m21 ?? 0, a?.d ?? a?.m22 ?? 1, a?.e ?? a?.m41 ?? 0, a?.f ?? a?.m42 ?? 0);
    }

    public resetTransform(): void {
        this.setM(1, 0, 0, 1, 0, 0);
    }

    public getTransform(): DOMMatrix {
        return new DOMMatrix([this.ma, this.mb, this.mc, this.md, this.me, this.mf]);
    }

    /** 目前的變換右乘 (a..f)（Canvas 2D transform 的定義） */
    public transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
        const { ma, mb, mc, md } = this;
        this.me += ma * e + mc * f; this.mf += mb * e + md * f;
        this.ma = ma * a + mc * b; this.mb = mb * a + md * b;
        this.mc = ma * c + mc * d; this.md = mb * c + md * d;
    }

    public translate(x: number, y: number): void {
        this.me += this.ma * x + this.mc * y; this.mf += this.mb * x + this.md * y;
    }

    public scale(x: number, y: number): void {
        this.ma *= x; this.mb *= x; this.mc *= y; this.md *= y;
    }

    public rotate(t: number): void {
        const cs = Math.cos(t), sn = Math.sin(t);
        this.transform(cs, sn, -sn, cs, 0, 0);
    }

    private setM(a: number, b: number, c: number, d: number, e: number, f: number): void {
        this.ma = a; this.mb = b; this.mc = c; this.md = d; this.me = e; this.mf = f;
    }

    // ── 路徑 ──

    public beginPath(): void {
        this.pathLen = this.pathSubpaths = 0;
        this.pathComplex = this.pathClosed = false;
    }

    public moveTo(x: number, y: number): void {
        this.pathSubpaths++;
        this.point(x, y);
    }

    public lineTo(x: number, y: number): void {
        if (this.pathSubpaths === 0) this.pathSubpaths = 1;
        this.point(x, y);
    }

    /** 填色與裁切的凸多邊形本來就封閉；描邊要知道有沒有封閉 */
    public closePath(): void {
        this.pathClosed = true;
    }

    public rect(x: number, y: number, w: number, h: number): void {
        this.pathSubpaths++;
        this.point(x, y); this.point(x + w, y); this.point(x + w, y + h); this.point(x, y + h);
        this.pathClosed = true;
    }

    public arc(): void { this.pathComplex = true; }
    public arcTo(): void { this.pathComplex = true; }
    public ellipse(): void { this.pathComplex = true; }
    public quadraticCurveTo(): void { this.pathComplex = true; }
    public bezierCurveTo(): void { this.pathComplex = true; }
    public roundRect(): void { this.pathComplex = true; }

    private point(x: number, y: number): void {
        if (this.pathLen >= MAX_PATH_POINTS) { this.pathComplex = true; return; }
        const i = this.pathLen * 2;
        this.pathPts[i] = this.ma * x + this.mc * y + this.me;
        this.pathPts[i + 1] = this.mb * x + this.md * y + this.mf;
        this.pathLen++;
    }

    // ── 記不下來的繪製 ──

    public fillRect(): void { this.out.stats.nonBlit++; }
    public strokeRect(): void { this.out.stats.nonBlit++; }
    public clearRect(): void { this.out.stats.nonBlit++; }
    public fillText(): void { this.out.stats.nonBlit++; }
    public strokeText(): void { this.out.stats.nonBlit++; }
    public putImageData(): void { this.out.stats.nonBlit++; }
    // 建立漸層本身不算；拿它來填的那一刻才計數
    public createLinearGradient(...n: Parameters<CanvasRenderingContext2D['createLinearGradient']>): CanvasGradient { return this.solid.ctx.createLinearGradient(...n); }
    public createRadialGradient(...n: Parameters<CanvasRenderingContext2D['createRadialGradient']>): CanvasGradient { return this.solid.ctx.createRadialGradient(...n); }

    // ── 裁切 ──

    /**
     * 新的裁切狀態＝現在的裁切 ∩ src 的 added 個半平面，回它的序號，不改 clipId；
     * 記不下來（added < 0＝不是凸多邊形、超過 MAX_CLIP_PLANES）計數並回 NO_BRIDGE_CLIP。
     */
    private intersect(src: Float32Array, added: number): number {
        const parent = this.clipId;
        const parentCount = parent === NO_BRIDGE_CLIP ? 0 : this.clipCount[parent];
        if (added < 0 || parentCount + added > MAX_CLIP_PLANES) {
            this.out.stats.badClip++;
            return NO_BRIDGE_CLIP;
        }
        const at = this.planeFloats;
        const own = at + parentCount * PLANE_FLOATS;
        const end = own + added * PLANE_FLOATS;
        if (end > this.planes.length) {
            const grown = new Float32Array(Math.max(end, this.planes.length * 2));
            grown.set(this.planes);
            this.planes = grown;
        }
        const pl = this.planes;
        if (parentCount > 0) pl.copyWithin(at, this.clipStart[parent], this.clipStart[parent] + parentCount * PLANE_FLOATS);
        for (let i = 0; i < added * PLANE_FLOATS; i++) pl[own + i] = src[i];
        this.planeFloats = end;
        this.clipCount.push(parentCount + added);
        this.clipOut.push(NO_BRIDGE_CLIP);
        return this.clipStart.push(at) - 1;
    }

    /** 目前路徑是不是單一子路徑的折線（凸不凸由 convexPlanes 判斷） */
    private simplePath(): boolean {
        return !this.pathComplex && this.pathSubpaths <= 1 && this.pathLen >= 3;
    }

    private intersectPath(): number {
        return this.intersect(this.pathPlanes, convexPlanes(this.pathPts, this.pathLen, this.pathPlanes, 0));
    }

    /** 目前路徑（單一凸多邊形）和現在的裁切取交集，成為新的裁切狀態；記不下來的計數，裁切照舊 */
    public clip(path?: Path2D | CanvasFillRule): void {
        if ((path !== undefined && typeof path !== 'string') || !this.simplePath()) { this.out.stats.badClip++; return; }
        const id = this.intersectPath();
        if (id !== NO_BRIDGE_CLIP) this.clipId = id;
    }

    // ── 畫 ──

    /** 這一次繪製的混合；看不見（alpha ≤ 0）或記不下來回 null */
    private blendFor(alpha: number): BridgeBlendKind | null {
        if (alpha <= 0) return null;
        const st = this.out.stats;
        const blend = this.blendOverride ?? bridgeBlendOf(this.globalCompositeOperation);
        if (blend === null) { st.badBlend++; return null; }
        if (this.filter !== 'none' || ((this.shadowBlur > 0 || this.shadowOffsetX !== 0 || this.shadowOffsetY !== 0) && colorOf(this.shadowColor)?.a !== 0)) st.badState++;
        return blend;
    }

    public drawImage(image: CanvasImageSource, x: number, y: number, w?: number, h?: number, dx?: number, dy?: number, dw?: number, dh?: number): void {
        const alpha = this.alphaNow;
        const blend = this.blendFor(alpha);
        if (blend === null) return;
        // 寬高是 0（還沒載完的圖片、被釋放的畫布）畫不出來
        const iw = imageWidth(image), ih = imageHeight(image);
        if (!(iw > 0 && ih > 0)) return;
        const q = this.out.next(image, iw, ih);
        let ox = x, oy = y, lw = w ?? iw, lh = h ?? ih;
        if (dx !== undefined && dy !== undefined && dw !== undefined && dh !== undefined) {
            q.sx = x; q.sy = y; q.sw = lw; q.sh = lh;
            ox = dx; oy = dy; lw = dw; lh = dh;
        } else {
            q.sx = 0; q.sy = 0; q.sw = iw; q.sh = ih;
        }
        const { ma, mb, mc, md } = this;
        q.ox = ma * ox + mc * oy + this.me;
        q.oy = mb * ox + md * oy + this.mf;
        q.ux = ma * lw;
        q.uy = mb * lw;
        q.vx = mc * lh;
        q.vy = md * lh;
        q.r = q.g = q.b = 1;
        const mark = planeMark.current;
        this.finish(q, alpha, blend, this.clipId, mark === UNMARKED_PLANE ? BRIDGE_SEGMENT_PLANE[this.segment] : mark as BridgePlaneKind);
        const { light } = partLightMark;
        if (light) this.lights?.addQuad(this.out, q, light, partLightMark.u, partLightMark.v, partLightMark.scale);
    }

    /** 純白來源圖貼在外框 (x0, y0)～(x1, y1)（往外多蓋 FILL_PAD_PX），裁成裁切狀態 clip */
    private solidQuad(x0: number, y0: number, x1: number, y1: number, alpha: number, blend: BridgeBlendKind, clip: number, color: Rgba): void {
        const P = FILL_PAD_PX;
        const q = this.out.next(this.solid.canvas, SOLID_PX, SOLID_PX);
        q.sx = 0; q.sy = 0; q.sw = SOLID_PX; q.sh = SOLID_PX;
        q.ox = x0 - P; q.oy = y0 - P;
        q.ux = x1 - x0 + P * 2; q.uy = 0;
        q.vx = 0; q.vy = y1 - y0 + P * 2;
        q.r = color.r; q.g = color.g; q.b = color.b;
        this.finish(q, alpha, blend, clip, BRIDGE_SEGMENT_PLANE[this.segment]);
    }

    /** 每一筆共同的欄位：不透明度、混合、段、裁切、平面 */
    private finish(q: BridgeQuad, alpha: number, blend: BridgeBlendKind, clip: number, plane: BridgePlaneKind): void {
        q.alpha = alpha;
        q.blend = blend;
        q.segment = this.segment;
        q.plane = plane;
        if (plane !== BridgePlane.GROUND) q.planeY = this.uprightPlaneY;
        // 單位身上浮在空中的貼地零件：畫在腳底上方多高，水平面就高多少（檔頭）
        else if (this.floorDrawY === NO_FLOOR) q.planeY = this.groundPlaneY;
        else q.planeY = this.groundPlaneY + Math.max(0, this.floorDrawY - (q.oy + (q.uy + q.vy) * HALF));
        if (clip === NO_BRIDGE_CLIP) {
            q.clip = NO_BRIDGE_CLIP;
            return;
        }
        if (this.clipOut[clip] === NO_BRIDGE_CLIP) this.clipOut[clip] = this.out.addClip(this.planes, this.clipStart[clip], this.clipCount[clip]);
        q.clip = this.clipOut[clip];
    }

    /** 純色填一個凸多邊形（目前路徑）：純白來源圖貼在外框，裁成那個多邊形 */
    public fill(path?: Path2D | CanvasFillRule): void {
        const color = colorOf(this.fillStyle);
        if ((path !== undefined && typeof path !== 'string') || !color || !this.simplePath()) { this.out.stats.nonBlit++; return; }
        const alpha = this.alphaNow * color.a;
        const blend = this.blendFor(alpha);
        if (blend === null) return;
        const id = this.intersectPath();
        if (id === NO_BRIDGE_CLIP) return;
        const p = this.pathPts;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < this.pathLen; i++) {
            x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]);
            y0 = Math.min(y0, p[i * 2 + 1]); y1 = Math.max(y1, p[i * 2 + 1]);
        }
        this.solidQuad(x0, y0, x1, y1, alpha, blend, id, color);
    }

    /**
     * 純色描一個封閉凸多邊形（目前路徑，miter 接角、沒有虛線）：每條邊一塊梯形，外緣與內緣是那條邊往外、往內推半個線寬，
     * 兩端是接角的分角線（硬邊，相鄰兩塊不重疊）。線寬照變換縮放（√|行列式|，等比變換才精確）。
     */
    public stroke(path?: Path2D): void {
        const st = this.out.stats;
        const color = colorOf(this.strokeStyle);
        const n = this.pathLen, p = this.pathPts;
        if (path || !color || !this.simplePath() || !this.pathClosed || this.lineJoin !== 'miter' || this.dash.length > 0) { st.nonBlit++; return; }
        const alpha = this.alphaNow * color.a;
        const blend = this.blendFor(alpha);
        if (blend === null) return;
        let area = 0;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
        if (area === 0) { st.badClip++; return; }
        const sign = area > 0 ? 1 : -1;
        // 每條邊往內的單位法向量 nI 與 c（nI·x + c ≥ 0 在多邊形內）
        const N = this.edgeN, C = this.edgeC, U = this.jointU, M = this.jointM;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const ex = p[j * 2] - p[i * 2], ey = p[j * 2 + 1] - p[i * 2 + 1];
            const len = Math.hypot(ex, ey);
            if (len <= MIN_EDGE_PX) { st.badClip++; return; }
            N[i * 2] = -ey * sign / len; N[i * 2 + 1] = ex * sign / len;
            C[i] = -(N[i * 2] * p[i * 2] + N[i * 2 + 1] * p[i * 2 + 1]);
        }
        const hw = this.lineWidth / 2 * Math.sqrt(Math.abs(this.ma * this.md - this.mb * this.mc));
        if (!(hw > 0)) return;
        // 頂點 v 的接角（邊 v−1 與邊 v）：往內的分角線方向 U 與 miter 長度 M（沿 U，半個線寬 ÷ cos(半角)）
        for (let v = 0; v < n; v++) {
            const pv = (v + n - 1) % n;
            const sx = N[pv * 2] + N[v * 2], sy = N[pv * 2 + 1] + N[v * 2 + 1];
            const sl = Math.hypot(sx, sy);
            const ux = sx / sl, uy = sy / sl;
            const cos = ux * N[v * 2] + uy * N[v * 2 + 1];
            // miter 超過 miterLimit 時 Canvas 2D 改成斜切（bevel），記不下來
            if (sl <= MIN_EDGE_PX || cos <= 0 || 1 / cos > this.miterLimit) { st.badClip++; return; }
            U[v * 2] = ux; U[v * 2 + 1] = uy;
            M[v] = hw / cos;
        }
        const pc = this.piece;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const nx = N[i * 2], ny = N[i * 2 + 1], c = C[i];
            // 外緣：nI·x + c + hw ≥ 0；內緣：−(nI·x + c) + hw ≥ 0
            pc[0] = nx; pc[1] = ny; pc[2] = c + hw;
            pc[3] = -nx; pc[4] = -ny; pc[5] = hw - c;
            this.cutJoint(PLANE_FLOATS * 2, i, j);
            this.cutJoint(PLANE_FLOATS * 3, j, i);
            const id = this.intersect(pc, STROKE_PIECE_PLANES);
            if (id === NO_BRIDGE_CLIP) return;
            // 外框：兩端的外、內 miter 點
            const ax = p[i * 2], ay = p[i * 2 + 1], bx = p[j * 2], by = p[j * 2 + 1];
            const aux = U[i * 2] * M[i], auy = U[i * 2 + 1] * M[i], bux = U[j * 2] * M[j], buy = U[j * 2 + 1] * M[j];
            this.solidQuad(
                Math.min(ax - aux, ax + aux, bx - bux, bx + bux), Math.min(ay - auy, ay + auy, by - buy, by + buy),
                Math.max(ax - aux, ax + aux, bx - bux, bx + bux), Math.max(ay - auy, ay + auy, by - buy, by + buy),
                alpha, blend, id, color,
            );
        }
    }

    /** 過頂點 v 的分角線寫進 piece[o..]：法向量垂直於分角線、朝向頂點 toward，乘 HARD_EDGE 成硬邊 */
    private cutJoint(o: number, v: number, toward: number): void {
        const p = this.pathPts, pc = this.piece;
        const px = p[v * 2], py = p[v * 2 + 1];
        let qx = -this.jointU[v * 2 + 1], qy = this.jointU[v * 2];
        if (qx * (p[toward * 2] - px) + qy * (p[toward * 2 + 1] - py) < 0) { qx = -qx; qy = -qy; }
        pc[o] = qx * HARD_EDGE; pc[o + 1] = qy * HARD_EDGE; pc[o + 2] = -(qx * px + qy * py) * HARD_EDGE;
    }
}
