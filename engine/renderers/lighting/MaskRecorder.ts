// ╔══════════════════════════════════════════════════════════╗
// ║  MaskRecorder — 遮罩串流的擷取畫布（ADR 0034）             ║
// ║  職責：一張 1×1 的 Canvas 2D，自己的 drawImage、save／      ║
// ║        restore、路徑與 clip 換成記錄：painter 照原樣跑一次，║
// ║        每一次 drawImage 記下來源、矩形、當下的變換、不透明 ║
// ║        度、混合與裁切（凸多邊形→裝置像素的半平面）。        ║
// ║        交給 MaskStream 依繪製順序由 GL 畫。                 ║
// ║  上游：LightingPass.tag（特效 op、直立物挖洞、玩法標示：     ║
// ║        OVERLAY op、地塊基礎疊層、棋座與它的挖洞）、          ║
// ║        LightingPass 的 DrapeMaskSink（鋪設平面的成員）、     ║
// ║        bridge/BridgeCapture（畫家橋記錄端，ADR 0039：另外    ║
// ║        讀每筆的原始混合 compositeOp、純色染色 cr/cg/cb 與    ║
// ║        平面標記 plane）。                                    ║
// ║  [ARCH] 事件光開啟時，來源零件的光、錨點附在同一筆貼圖。 ║
// ║  [ARCH] 純色的凸多邊形 fill（六角填色）＝一張純白來源圖貼在  ║
// ║        多邊形外框、裁成那個多邊形（和現在的裁切取交集）；     ║
// ║        純色、miter 接角的封閉凸多邊形 stroke＝每條邊一塊梯形  ║
// ║        （內外兩條邊反鋸齒，接角的兩條分角線是硬邊，相鄰兩塊  ║
// ║        不重疊）。三參數 drawImage＝原尺寸（MaskStream 依貼圖  ║
// ║        尺寸補）。不透明度＝globalAlpha × 顏色本身的 alpha。   ║
// ║  [ARCH] 位置、旋轉、縮放、淡入淡出都不在這裡算：不透明度、  ║
// ║        混合由原生 context 自己累積（含 save／restore）；變換 ║
// ║        由這裡照 Canvas 2D 的定義累積（translate、scale、     ║
// ║        rotate、transform、setTransform，save／restore 一起   ║
// ║        存取），只在 drawImage 當下讀（RenderSpec §1 尾段）。 ║
// ║        不讀原生 getTransform：它每次配置一個 DOMMatrix。     ║
// ║        painter 不知道自己被記錄。                           ║
// ║  [ARCH] 記不下來的一律計數、不畫：上面以外的繪製（漸層或     ║
// ║        圖樣填色、曲線路徑、文字、clearRect…）、曲線或凹的裁切、║
// ║        alpha 規則不是「相加封頂／a + d(1 − a)／d(1 − a)」的  ║
// ║        混合、濾鏡與陰影。量測與 vfx-strip 把它們當失敗。     ║
// ║  [ARCH] 對 alpha 來說：lighter＝相加封頂；source-over 與所有 ║
// ║        blend mode（screen、multiply…）＝a + d(1 − a)；       ║
// ║        destination-out＝d(1 − a)（W3C Compositing §9）。     ║
// ╚══════════════════════════════════════════════════════════╝

import { LIGHTING } from '../../../constants';
import { createRawCanvas } from '../../graphics/CanvasUtils';
import { bridgeLightContexts, partLightMark, planeMark, UNMARKED_PLANE } from '../bridge/PlaneMark';
import type { PartLight } from '../vfxparts/PartSpec';

/** 混合（只看 alpha）：OVER＝a + d(1 − a)、ADD＝min(1, a + d)、OUT＝d(1 − a) */
export const MaskBlend = { OVER: 0, ADD: 1, OUT: 2 } as const;
export type MaskBlendKind = typeof MaskBlend[keyof typeof MaskBlend];

/** 一次被記下的 drawImage。sw < 0＝整張圖；dw < 0＝原尺寸（三參數形式）；a..f＝當下的畫布變換；clip＝裁切狀態（MaskRecorder.clipAt），NO_CLIP＝沒有 */
export interface RecordedBlit {
    image: CanvasImageSource;
    sx: number; sy: number; sw: number; sh: number;
    dx: number; dy: number; dw: number; dh: number;
    a: number; b: number; c: number; d: number; e: number; f: number;
    alpha: number;
    blend: MaskBlendKind;
    clip: number;
    /** 當下的 globalCompositeOperation（畫家橋用來區分 source-over／lighter／screen） */
    compositeOp: string;
    /** 染色（0～1）：貼圖是 1、1、1；純色填色／描邊是 fillStyle／strokeStyle 的 RGB */
    cr: number; cg: number; cb: number;
    /** 貼圖當下的平面標記（planeMark.current：BridgePlane 值或 UNMARKED_PLANE） */
    plane: number;
    light: PartLight | null;
    lightU: number;
    lightV: number;
    lightScale: number;
}

export const NO_CLIP = -1;
/** 整張圖的來源寬（sw）標記；原尺寸的目的寬（dw）標記 */
const WHOLE_IMAGE = -1;
const NATURAL_SIZE = -1;
/**
 * 一個裁切狀態最多幾個半平面：最多的是棋座矩形 4 ＋ 地塊柱外形（columnShape，兩個六角的凸包）最多 8
 * （LightingPass.hidePedestalsBehind）；其次是懸空平面施法者那格（六角 6＋矩形 4）。
 */
export const MAX_CLIP_PLANES = 12;
/** 描邊一塊梯形的半平面數：外緣、內緣、兩條分角線 */
const STROKE_PIECE_PLANES = 4;
/** 硬邊（描邊接角的分角線）：半平面乘這個倍數，著色器的反鋸齒寬度縮成 1／HARD_EDGE 個目的像素 */
const HARD_EDGE = 256;
/**
 * 填色、描邊的四邊形往外多蓋的裝置像素：裁切反鋸齒在邊外再推半個目的像素
 * （遮罩解析度 LIGHTING.MASK_SCALE ≥ 0.25 時 ≤ 2 裝置像素）。
 */
const FILL_PAD_PX = 2;
/** 純色來源圖（全白、不透明）的邊長；線性取樣下整張都是 1 */
const SOLID_PX = 4;
const HEX_COLOR_LEN = 7;
const HEX_ALPHA_COLOR_LEN = 9;
/** '#rrggbb' 各色板起點 */
const HEX_R_START = 1;
const HEX_G_START = 3;
const HEX_B_START = 5;
const BYTE_MAX = 255;
const HEX_RADIX = 16;
/** 一個半平面：(nx, ny, c)，nx·x + ny·y + c ≥ 0 在裡面，|n|＝1（裝置像素） */
export const PLANE_FLOATS = 3;
/** 一條路徑最多記幾個頂點（超過就當成記不下來的裁切） */
const MAX_PATH_POINTS = 16;
/** 邊長小於這個（裝置像素）的邊不算（重複點） */
const MIN_EDGE_PX = 1e-6;
/** 裁切半平面表的起始容量（裁切狀態數，超過就加倍） */
const INITIAL_CLIP_STATES = 8;
/** drawImage 的參數個數：九參數形式（來源矩形＋目的矩形）、五參數形式（目的矩形） */
const SLICE_ARGS = 8;
const RECT_ARGS = 4;

/** 不改 alpha 規則就能照原樣畫的混合：source-over 與所有 blend mode 的 alpha 都是 a + d(1 − a) */
const OVER_MODES: ReadonlySet<string> = new Set([
    'source-over', 'screen', 'multiply', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
    'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity',
]);
const NO_SHADOW = 'rgba(0, 0, 0, 0)';

/** Canvas 2D 的混合對應到哪一種 alpha 規則；不在三種之內回 null */
export function maskBlendOf(op: string): MaskBlendKind | null {
    if (op === 'lighter') return MaskBlend.ADD;
    if (op === 'destination-out') return MaskBlend.OUT;
    return OVER_MODES.has(op) ? MaskBlend.OVER : null;
}

function clamp01(v: number): number {
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}

/**
 * 純色的 RGBA（0～1）：Canvas 2D 讀回的 fillStyle／strokeStyle 是 '#rrggbb' 或 'rgba(r, g, b, a)'；
 * 漸層、圖樣與其他寫法回 −1（記不下來）。RGB 寫進 out，回傳 alpha。
 */
function parseColor(style: string | CanvasGradient | CanvasPattern, out: { r: number; g: number; b: number }): number {
    if (typeof style !== 'string') return -1;
    if (style.startsWith('#')) {
        if (style.length !== HEX_COLOR_LEN && style.length !== HEX_ALPHA_COLOR_LEN) return -1;
        out.r = clamp01(parseInt(style.slice(HEX_R_START, HEX_G_START), HEX_RADIX) / BYTE_MAX);
        out.g = clamp01(parseInt(style.slice(HEX_G_START, HEX_B_START), HEX_RADIX) / BYTE_MAX);
        out.b = clamp01(parseInt(style.slice(HEX_B_START, HEX_COLOR_LEN), HEX_RADIX) / BYTE_MAX);
        return style.length === HEX_COLOR_LEN ? 1 : parseInt(style.slice(HEX_COLOR_LEN), HEX_RADIX) / BYTE_MAX;
    }
    const m = RGB_FUNC.exec(style);
    if (!m) return -1;
    const parts = m[1].split(',');
    if (parts.length === RGB_PARTS) {
        out.r = clamp01(Number(parts[0]) / BYTE_MAX);
        out.g = clamp01(Number(parts[1]) / BYTE_MAX);
        out.b = clamp01(Number(parts[2]) / BYTE_MAX);
        return 1;
    }
    const a = Number(parts[RGB_PARTS]);
    if (parts.length !== RGB_PARTS + 1 || !Number.isFinite(a)) return -1;
    out.r = clamp01(Number(parts[0]) / BYTE_MAX);
    out.g = clamp01(Number(parts[1]) / BYTE_MAX);
    out.b = clamp01(Number(parts[2]) / BYTE_MAX);
    return Math.max(0, Math.min(1, a));
}
/** rgb(r, g, b) 或 rgba(r, g, b, a)：括號裡的內容 */
const RGB_FUNC = /^rgba?\((.*)\)$/;
const RGB_PARTS = 3;

let solid: HTMLCanvasElement | null = null;
/** 純色來源圖（全白、不透明；靜態，AlphaTextureCache 只上傳一次） */
function solidSource(): HTMLCanvasElement {
    if (!solid) {
        const c = createRawCanvas(SOLID_PX, SOLID_PX);
        const x = c.getContext('2d');
        if (!x) throw new Error('canvas2d');
        x.fillStyle = LIGHTING.MASK_SOLID;
        x.fillRect(0, 0, SOLID_PX, SOLID_PX);
        solid = c;
    }
    return solid;
}

/** 記不下來的計數（累計；量測工具與 vfx-strip 讀） */
export interface MaskRecorderStats {
    blits: number;
    /** 不是 drawImage 的繪製（fill、stroke、fillRect、fillText、clearRect、putImageData…） */
    nonBlit: number;
    /** 曲線、多段或凹的裁切、半平面超過上限、clip(Path2D) */
    badClip: number;
    /** alpha 規則不在三種之內的混合 */
    badBlend: number;
    /** 濾鏡或陰影 */
    badState: number;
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

type Native = Pick<CanvasRenderingContext2D, 'save' | 'restore'>;
/** 2D 仿射變換 (a, b, c, d, e, f) 的分量數 */
const MATRIX_FLOATS = 6;
/** 記錄畫布邊長（px）：只拿它的 context 記狀態，從不拿來顯示 */
const RECORD_CANVAS_PX = 1;
/** Canvas 2D 規格的描邊預設值 */
const DEFAULT_LINE_WIDTH = 1;
const DEFAULT_MITER_LIMIT = 10;
const NO_DASH: number[] = [];
/** 原生 save 累積到這個數就在下一次 begin 清空記錄畫布：沒有人顯示它，瀏覽器不會送出累積的 save／restore，放著就一直長（Chromium 實測每秒約 1 MB） */
export const MAX_PENDING_NATIVE_SAVES = 4096;

export class MaskRecorder {
    public readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly native: Native;
    /** 上次清空記錄畫布之後的原生 save 數 */
    private nativeSaves = 0;
    private readonly pool: RecordedBlit[] = [];
    private count = 0;
    /** 裁切狀態：每個狀態在 planes 裡的起點與半平面數；本次記錄內不可變（子狀態複製父狀態再加） */
    private readonly clipStart: number[] = [];
    private readonly clipCount: number[] = [];
    private planes = new Float32Array(MAX_CLIP_PLANES * PLANE_FLOATS * INITIAL_CLIP_STATES);
    private planeFloats = 0;
    private clip: number = NO_CLIP;
    private readonly clipStack: number[] = [];
    /** 目前的變換（裝置像素）與 save 存下的 */
    private ma = 1; private mb = 0; private mc = 0; private md = 1; private me = 0; private mf = 0;
    private readonly mStack: number[] = [];
    /** 目前的路徑（裝置像素）：只記單一子路徑的折線；complex＝曲線或多段 */
    private readonly pathPts = new Float64Array(MAX_PATH_POINTS * 2);
    private pathLen = 0;
    private pathSubpaths = 0;
    private pathComplex = false;
    private pathClosed = false;
    /** 描邊的暫存：每個頂點往內的單位法向量（邊 i 的）、分角線方向與 miter 長度（每幀不配置） */
    private readonly edgeN = new Float64Array(MAX_PATH_POINTS * 2);
    private readonly edgeC = new Float64Array(MAX_PATH_POINTS);
    private readonly piece = new Float32Array(STROKE_PIECE_PLANES * PLANE_FLOATS);
    private readonly colorOut = { r: 1, g: 1, b: 1 };
    private readonly solid: HTMLCanvasElement;
    public readonly stats: MaskRecorderStats = { blits: 0, nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 };

    constructor(private readonly recordPartLights = false) {
        this.solid = solidSource();
        const canvas = createRawCanvas(RECORD_CANVAS_PX, RECORD_CANVAS_PX);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas2d');
        this.canvas = canvas;
        this.ctx = ctx;
        if (recordPartLights) bridgeLightContexts.add(ctx);
        this.native = { save: ctx.save.bind(ctx), restore: ctx.restore.bind(ctx) };
        this.install();
    }

    /** 把這個 context 自己的方法換成記錄（只影響這一個 context） */
    private install(): void {
        const ctx = this.ctx, nat = this.native;
        const nonBlit = (): void => { this.stats.nonBlit++; };
        const curve = (): void => { this.pathComplex = true; };
        const methods: Record<string, (...args: never[]) => void> = {
            drawImage: (image: CanvasImageSource, ...n: number[]) => this.record(image, n),
            save: () => { nat.save(); this.nativeSaves++; this.clipStack.push(this.clip); this.mStack.push(this.ma, this.mb, this.mc, this.md, this.me, this.mf); },
            restore: () => {
                nat.restore();
                const c = this.clipStack.pop();
                if (c === undefined) return;
                this.clip = c;
                const k = this.mStack.length - MATRIX_FLOATS;
                const s = this.mStack;
                this.ma = s[k]; this.mb = s[k + 1]; this.mc = s[k + 2]; this.md = s[k + 3]; this.me = s[k + 4]; this.mf = s[k + MATRIX_FLOATS - 1];
                s.length = k;
            },
            setTransform: (a?: number | DOMMatrix2DInit, b?: number, c?: number, d?: number, e?: number, f?: number) => {
                if (typeof a === 'number') this.setM(a, b ?? 0, c ?? 0, d ?? 1, e ?? 0, f ?? 0);
                else this.setM(a?.a ?? a?.m11 ?? 1, a?.b ?? a?.m12 ?? 0, a?.c ?? a?.m21 ?? 0, a?.d ?? a?.m22 ?? 1, a?.e ?? a?.m41 ?? 0, a?.f ?? a?.m42 ?? 0);
            },
            resetTransform: () => this.setM(1, 0, 0, 1, 0, 0),
            transform: (a: number, b: number, c: number, d: number, e: number, f: number) => this.mul(a, b, c, d, e, f),
            translate: (x: number, y: number) => { this.me += this.ma * x + this.mc * y; this.mf += this.mb * x + this.md * y; },
            scale: (x: number, y: number) => { this.ma *= x; this.mb *= x; this.mc *= y; this.md *= y; },
            rotate: (t: number) => { const cs = Math.cos(t), sn = Math.sin(t); this.mul(cs, sn, -sn, cs, 0, 0); },
            getTransform: () => new DOMMatrix([this.ma, this.mb, this.mc, this.md, this.me, this.mf]),
            beginPath: () => { this.pathLen = 0; this.pathSubpaths = 0; this.pathComplex = false; this.pathClosed = false; },
            moveTo: (x: number, y: number) => { this.pathSubpaths++; this.point(x, y); },
            lineTo: (x: number, y: number) => { if (this.pathSubpaths === 0) this.pathSubpaths = 1; this.point(x, y); },
            // 填色與裁切的凸多邊形本來就封閉；描邊要知道有沒有封閉
            closePath: () => { this.pathClosed = true; },
            rect: (x: number, y: number, w: number, h: number) => {
                this.pathSubpaths++;
                this.point(x, y); this.point(x + w, y); this.point(x + w, y + h); this.point(x, y + h);
                this.pathClosed = true;
            },
            clip: (...args: unknown[]) => this.clipPath(args.length > 0 && typeof args[0] !== 'string'),
            arc: curve, arcTo: curve, ellipse: curve, quadraticCurveTo: curve, bezierCurveTo: curve, roundRect: curve,
            fill: (...args: unknown[]) => this.fillPath(args.length > 0 && typeof args[0] !== 'string'),
            stroke: (...args: unknown[]) => this.strokePath(args.length > 0),
            fillRect: nonBlit, strokeRect: nonBlit, clearRect: nonBlit,
            fillText: nonBlit, strokeText: nonBlit, putImageData: nonBlit,
        };
        for (const [name, value] of Object.entries(methods)) Object.defineProperty(ctx, name, { value, configurable: true });
    }

    /**
     * 開始記錄：回傳擷取畫布（變換＝base、不透明度 alpha、混合 blend、沒有裁切）。呼叫端把它交給 painter，畫完呼叫 end。
     * 不能巢狀；記錄結果在下一次 begin 之前有效。
     */
    public begin(base: DOMMatrixReadOnly, alpha: number, blend: GlobalCompositeOperation): CanvasRenderingContext2D {
        const ctx = this.ctx;
        this.dropPendingNative();
        this.setM(base.a, base.b, base.c, base.d, base.e, base.f);
        this.mStack.length = 0;
        ctx.globalAlpha = alpha;
        ctx.globalCompositeOperation = blend;
        ctx.filter = 'none';
        ctx.shadowBlur = 0;
        ctx.shadowColor = NO_SHADOW;
        ctx.fillStyle = ctx.strokeStyle = LIGHTING.MASK_DEFAULT_STYLE;
        // 描邊會讀的狀態也從預設開始：不沿用上一次記錄留下的，結果才不會隨 dropPendingNative 的時機變
        ctx.lineWidth = DEFAULT_LINE_WIDTH;
        ctx.lineJoin = 'miter';
        ctx.miterLimit = DEFAULT_MITER_LIMIT;
        ctx.setLineDash(NO_DASH);
        this.count = 0;
        this.clipStart.length = this.clipCount.length = 0;
        this.planeFloats = 0;
        this.clip = NO_CLIP;
        this.clipStack.length = 0;
        this.pathLen = this.pathSubpaths = 0;
        this.pathComplex = this.pathClosed = false;
        return ctx;
    }

    /** 指定畫布寬度會把 context 還原成預設狀態並丟掉累積的原生指令；換掉的方法是物件自己的屬性，不受影響 */
    private dropPendingNative(): void {
        if (this.nativeSaves < MAX_PENDING_NATIVE_SAVES) return;
        this.nativeSaves = 0;
        this.canvas.width = RECORD_CANVAS_PX;
    }

    /** 結束記錄，回傳記到幾張（at(0..n-1)） */
    public end(): number {
        return this.count;
    }

    public at(i: number): RecordedBlit {
        return this.pool[i];
    }

    public isWhole(b: RecordedBlit): boolean {
        return b.sw === WHOLE_IMAGE;
    }

    /** 三參數 drawImage（原尺寸）：目的寬高由使用者依來源圖的尺寸補 */
    public isNatural(b: RecordedBlit): boolean {
        return b.dw === NATURAL_SIZE;
    }

    /** 裁切狀態 i 的半平面（planes[start .. start + count × PLANE_FLOATS)） */
    public clipPlanes(i: number): { start: number; count: number; planes: Float32Array } {
        return { start: this.clipStart[i] * PLANE_FLOATS, count: this.clipCount[i], planes: this.planes };
    }

    /** 本次記錄累積的裁切狀態數 */
    public get clipStateCount(): number {
        return this.clipStart.length;
    }

    /** 半平面緩衝（搭配 clipPlaneStart／clipPlaneCount，零配置） */
    public clipPlaneBuffer(): Float32Array {
        return this.planes;
    }

    /** 裁切狀態 i 在 clipPlaneBuffer 裡的浮點數起始偏移 */
    public clipPlaneStart(i: number): number {
        return this.clipStart[i] * PLANE_FLOATS;
    }

    /** 裁切狀態 i 的半平面個數 */
    public clipPlaneCount(i: number): number {
        return this.clipCount[i];
    }

    private setM(a: number, b: number, c: number, d: number, e: number, f: number): void {
        this.ma = a; this.mb = b; this.mc = c; this.md = d; this.me = e; this.mf = f;
    }

    /** 目前的變換右乘 (a..f)（Canvas 2D transform 的定義） */
    private mul(a: number, b: number, c: number, d: number, e: number, f: number): void {
        const { ma, mb, mc, md } = this;
        this.me += ma * e + mc * f; this.mf += mb * e + md * f;
        this.ma = ma * a + mc * b; this.mb = mb * a + md * b;
        this.mc = ma * c + mc * d; this.md = mb * c + md * d;
    }

    private point(x: number, y: number): void {
        if (this.pathLen >= MAX_PATH_POINTS) { this.pathComplex = true; return; }
        const i = this.pathLen * 2;
        this.pathPts[i] = this.ma * x + this.mc * y + this.me;
        this.pathPts[i + 1] = this.mb * x + this.md * y + this.mf;
        this.pathLen++;
    }

    /**
     * 新的裁切狀態＝現在的裁切 ∩ 新的半平面；fill(out, o) 把新的半平面寫進 out[o..]、回寫了幾個（−1＝記不下來）。
     * 回新狀態的序號；記不下來（不凸、超過 MAX_CLIP_PLANES）回 NO_CLIP 且不改任何狀態。不改 this.clip。
     */
    private intersect(maxAdded: number, fill: (out: Float32Array, o: number) => number): number {
        const parent = this.clip;
        const parentCount = parent === NO_CLIP ? 0 : this.clipCount[parent];
        const need = this.planeFloats + (parentCount + maxAdded) * PLANE_FLOATS;
        if (need > this.planes.length) {
            const grown = new Float32Array(Math.max(need, this.planes.length * 2));
            grown.set(this.planes);
            this.planes = grown;
        }
        const pl = this.planes;
        const o = this.planeFloats + parentCount * PLANE_FLOATS;
        const added = fill(pl, o);
        if (added < 0 || parentCount + added > MAX_CLIP_PLANES) return NO_CLIP;
        if (parentCount > 0) pl.copyWithin(this.planeFloats, this.clipStart[parent] * PLANE_FLOATS, (this.clipStart[parent] + parentCount) * PLANE_FLOATS);
        this.clipStart.push(this.planeFloats / PLANE_FLOATS);
        this.clipCount.push(parentCount + added);
        this.planeFloats = o + added * PLANE_FLOATS;
        return this.clipStart.length - 1;
    }

    /** 目前路徑是不是單一子路徑的折線（凸不凸由 convexPlanes 判斷） */
    private simplePath(): boolean {
        return !this.pathComplex && this.pathSubpaths <= 1 && this.pathLen >= 3;
    }

    /** 目前路徑（單一凸多邊形）和現在的裁切取交集，成為新的裁切狀態；記不下來的計數，裁切照舊 */
    private clipPath(withPath2D: boolean): void {
        if (withPath2D || !this.simplePath()) { this.stats.badClip++; return; }
        const id = this.intersect(this.pathLen, (out, o) => convexPlanes(this.pathPts, this.pathLen, out, o));
        if (id === NO_CLIP) { this.stats.badClip++; return; }
        this.clip = id;
    }

    /** 這一次繪製的混合與不透明度（含顏色本身的 alpha）；記不下來或看不見回 null */
    private drawState(colorA: number): { alpha: number; blend: MaskBlendKind } | null {
        const ctx = this.ctx, st = this.stats;
        const alpha = ctx.globalAlpha * colorA;
        if (alpha <= 0) return null;
        const blend = maskBlendOf(ctx.globalCompositeOperation);
        if (blend === null) { st.badBlend++; return null; }
        if (ctx.filter !== 'none' || (ctx.shadowColor !== NO_SHADOW && (ctx.shadowBlur > 0 || ctx.shadowOffsetX !== 0 || ctx.shadowOffsetY !== 0))) st.badState++;
        return { alpha, blend };
    }

    /** 純色來源圖貼在裝置像素的外框 (x0, y0)～(x1, y1)（往外多蓋 FILL_PAD_PX），裁切狀態 clip */
    private solidBlit(x0: number, y0: number, x1: number, y1: number, alpha: number, blend: MaskBlendKind, clip: number,
        cr: number, cg: number, cb: number): void {
        const P = FILL_PAD_PX;
        this.push(this.solid, 0, 0, WHOLE_IMAGE, WHOLE_IMAGE, x0 - P, y0 - P, x1 - x0 + P * 2, y1 - y0 + P * 2,
            1, 0, 0, 1, 0, 0, alpha, blend, clip, this.ctx.globalCompositeOperation, cr, cg, cb, UNMARKED_PLANE);
    }

    /** 純色填一個凸多邊形（目前路徑）：純白來源圖貼在外框，裁成那個多邊形 */
    private fillPath(withPath2D: boolean): void {
        const st = this.stats;
        const a = parseColor(this.ctx.fillStyle, this.colorOut);
        if (withPath2D || a < 0 || !this.simplePath()) { st.nonBlit++; return; }
        const s = this.drawState(a);
        if (!s) return;
        const id = this.intersect(this.pathLen, (out, o) => convexPlanes(this.pathPts, this.pathLen, out, o));
        if (id === NO_CLIP) { st.badClip++; return; }
        const p = this.pathPts;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < this.pathLen; i++) {
            x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]);
            y0 = Math.min(y0, p[i * 2 + 1]); y1 = Math.max(y1, p[i * 2 + 1]);
        }
        this.solidBlit(x0, y0, x1, y1, s.alpha, s.blend, id, this.colorOut.r, this.colorOut.g, this.colorOut.b);
    }

    /**
     * 純色描一個封閉凸多邊形（目前路徑，miter 接角、沒有虛線）：每條邊一塊梯形，外緣與內緣是那條邊往外、往內推半個線寬，
     * 兩端是接角的分角線（硬邊，相鄰兩塊不重疊）。線寬照變換縮放（√|行列式|，等比變換才精確）。
     */
    private strokePath(withPath2D: boolean): void {
        const ctx = this.ctx, st = this.stats;
        const a = parseColor(ctx.strokeStyle, this.colorOut);
        const n = this.pathLen, p = this.pathPts;
        if (withPath2D || a < 0 || !this.simplePath() || !this.pathClosed || ctx.lineJoin !== 'miter' || ctx.getLineDash().length > 0) { st.nonBlit++; return; }
        const s = this.drawState(a);
        if (!s) return;
        const cr = this.colorOut.r, cg = this.colorOut.g, cb = this.colorOut.b;
        let area = 0;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
        if (area === 0) { st.badClip++; return; }
        const sign = area > 0 ? 1 : -1;
        // 每條邊往內的單位法向量 nI 與 c（nI·x + c ≥ 0 在多邊形內）
        const N = this.edgeN, C = this.edgeC;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const ex = p[j * 2] - p[i * 2], ey = p[j * 2 + 1] - p[i * 2 + 1];
            const len = Math.hypot(ex, ey);
            if (len <= MIN_EDGE_PX) { st.badClip++; return; }
            N[i * 2] = -ey * sign / len; N[i * 2 + 1] = ex * sign / len;
            C[i] = -(N[i * 2] * p[i * 2] + N[i * 2 + 1] * p[i * 2 + 1]);
        }
        const hw = ctx.lineWidth / 2 * Math.sqrt(Math.abs(this.ma * this.md - this.mb * this.mc));
        if (!(hw > 0)) return;
        // 頂點 v 的接角（邊 v−1 與邊 v）：往內的分角線方向 u 與 miter 長度（沿 u，半個線寬 ÷ cos(半角)）
        const joint = (v: number): { ux: number; uy: number; m: number } | null => {
            const pv = (v + n - 1) % n;
            const sx = N[pv * 2] + N[v * 2], sy = N[pv * 2 + 1] + N[v * 2 + 1];
            const sl = Math.hypot(sx, sy);
            if (sl <= MIN_EDGE_PX) return null;
            const ux = sx / sl, uy = sy / sl;
            const cos = ux * N[v * 2] + uy * N[v * 2 + 1];
            // miter 超過 miterLimit 時 Canvas 2D 改成斜切（bevel），記不下來
            if (cos <= 0 || 1 / cos > ctx.miterLimit) return null;
            return { ux, uy, m: hw / cos };
        };
        const pc = this.piece;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const A = joint(i), B = joint(j);
            if (!A || !B) { st.badClip++; return; }
            const ax = p[i * 2], ay = p[i * 2 + 1], bx = p[j * 2], by = p[j * 2 + 1];
            const nx = N[i * 2], ny = N[i * 2 + 1], c = C[i];
            // 外緣：nI·x + c + hw ≥ 0；內緣：−(nI·x + c) + hw ≥ 0
            pc[0] = nx; pc[1] = ny; pc[2] = c + hw;
            pc[3] = -nx; pc[4] = -ny; pc[5] = hw - c;
            // 兩端的分角線（過頂點、沿 u）：法向量垂直於 u、朝向這條邊的另一端，乘 HARD_EDGE 成硬邊
            const cut = (o: number, px: number, py: number, ux: number, uy: number, tx: number, ty: number): void => {
                let qx = -uy, qy = ux;
                if (qx * (tx - px) + qy * (ty - py) < 0) { qx = -qx; qy = -qy; }
                pc[o] = qx * HARD_EDGE; pc[o + 1] = qy * HARD_EDGE; pc[o + 2] = -(qx * px + qy * py) * HARD_EDGE;
            };
            cut(PLANE_FLOATS * 2, ax, ay, A.ux, A.uy, bx, by);
            cut(PLANE_FLOATS * 3, bx, by, B.ux, B.uy, ax, ay);
            const id = this.intersect(STROKE_PIECE_PLANES, (out, o) => { out.set(pc, o); return STROKE_PIECE_PLANES; });
            if (id === NO_CLIP) { st.badClip++; return; }
            // 外框：兩端的外、內 miter 點
            const xs = [ax - A.ux * A.m, ax + A.ux * A.m, bx - B.ux * B.m, bx + B.ux * B.m];
            const ys = [ay - A.uy * A.m, ay + A.uy * A.m, by - B.uy * B.m, by + B.uy * B.m];
            this.solidBlit(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), s.alpha, s.blend, id, cr, cg, cb);
        }
    }

    private record(image: CanvasImageSource, n: number[]): void {
        const st = this.stats;
        const s = this.drawState(1);
        if (!s) return;
        let sx = 0, sy = 0, sw = WHOLE_IMAGE, sh = WHOLE_IMAGE, dx: number, dy: number, dw = NATURAL_SIZE, dh = NATURAL_SIZE;
        if (n.length >= SLICE_ARGS) {
            [sx, sy, sw, sh, dx, dy, dw, dh] = n;
        } else if (n.length >= RECT_ARGS) {
            [dx, dy, dw, dh] = n;
        } else if (n.length >= 2) {
            // 三參數形式：原尺寸（MaskStream 依貼圖尺寸補 dw、dh）
            [dx, dy] = n;
        } else {
            st.nonBlit++;
            return;
        }
        this.push(image, sx, sy, sw, sh, dx, dy, dw, dh, this.ma, this.mb, this.mc, this.md, this.me, this.mf,
            s.alpha, s.blend, this.clip, this.ctx.globalCompositeOperation, 1, 1, 1, planeMark.current);
        if (this.recordPartLights && partLightMark.light) {
            const blit = this.pool[this.count - 1];
            blit.light = partLightMark.light;
            blit.lightU = partLightMark.u;
            blit.lightV = partLightMark.v;
            blit.lightScale = partLightMark.scale;
        }
    }

    private push(image: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number,
        ma: number, mb: number, mc: number, md: number, me: number, mf: number, alpha: number, blend: MaskBlendKind, clip: number,
        compositeOp: string, cr: number, cg: number, cb: number, plane: number): void {
        let b = this.pool[this.count];
        if (!b) {
            b = { image, sx, sy, sw, sh, dx, dy, dw, dh, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, alpha, blend, clip, compositeOp, cr, cg, cb, plane,
                light: null, lightU: 0, lightV: 0, lightScale: 0 };
            this.pool.push(b);
        }
        this.count++;
        this.stats.blits++;
        b.image = image; b.sx = sx; b.sy = sy; b.sw = sw; b.sh = sh; b.dx = dx; b.dy = dy; b.dw = dw; b.dh = dh;
        b.a = ma; b.b = mb; b.c = mc; b.d = md; b.e = me; b.f = mf;
        b.alpha = alpha; b.blend = blend; b.clip = clip;
        b.compositeOp = compositeOp; b.cr = cr; b.cg = cg; b.cb = cb; b.plane = plane;
        b.light = null;
    }
}
