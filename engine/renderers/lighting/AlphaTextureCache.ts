// ╔══════════════════════════════════════════════════════════╗
// ║  AlphaTextureCache — 遮罩用的來源圖貼圖（只存 alpha）      ║
// ║  職責：精靈、零件、液面這類靜態烘焙圖第一次用到時上傳成    ║
// ║        一個位元組一像素的貼圖（gl.ALPHA），之後不再上傳；  ║
// ║        尺寸變了重傳；TEX_IDLE_FRAMES 幀沒用到就刪。         ║
// ║  上游：GeoMaskGpu（幾何遮罩）、MaskStream（遮罩串流），     ║
// ║        LightingPass 建一份給兩者共用（ADR 0032、0034）。    ║
// ║  [ARCH] 來源圖必須是不會原地重畫的靜態圖：快取鍵是圖本身與 ║
// ║        尺寸，原地重畫（同尺寸）的畫布會用到舊內容。每幀重畫 ║
// ║        的鋪設平面不經這裡（MaskStream 的暫存貼圖）。        ║
// ║  [ARCH] UNPACK_FLIP_Y_WEBGL 由 LightingPass 開著：貼圖上下  ║
// ║        翻轉，來源矩形的 v 由使用者翻（1 − y／高）。         ║
// ║  [ARCH] context 還原時 LightingPass 重建整個物件。          ║
// ╚══════════════════════════════════════════════════════════╝

import { LIGHTING } from '../../../constants';

export interface AlphaTexture {
    readonly tex: WebGLTexture | null;
    readonly w: number;
    readonly h: number;
    used: number;
}

/** 可以上傳成貼圖、也知道自己尺寸的來源（精靈、零件與障礙物圖集實際用到的種類） */
type SizedSource = HTMLCanvasElement | HTMLImageElement | ImageBitmap | OffscreenCanvas;

function sized(image: CanvasImageSource): SizedSource | null {
    if (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement) return image;
    if (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) return image;
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) return image;
    if (typeof OffscreenCanvas !== 'undefined' && image instanceof OffscreenCanvas) return image;
    return null;
}

function sizeOf(s: SizedSource): { w: number; h: number } {
    if (typeof HTMLImageElement !== 'undefined' && s instanceof HTMLImageElement) return { w: s.naturalWidth, h: s.naturalHeight };
    return { w: s.width, h: s.height };
}

/** 一個位元組一像素（gl.ALPHA） */
const ALPHA_BYTES = 1;

export class AlphaTextureCache {
    private readonly cache = new Map<CanvasImageSource, AlphaTexture>();
    private frame = 0;
    /** 本幀上傳了幾張（診斷） */
    public uploads = 0;

    constructor(private readonly gl: WebGL2RenderingContext) {}

    /** 每幀開頭：刪掉太久沒用的貼圖 */
    public begin(): void {
        this.frame++;
        this.uploads = 0;
        for (const [img, c] of this.cache) {
            if (this.frame - c.used > LIGHTING.GEO.TEX_IDLE_FRAMES) {
                this.gl.deleteTexture(c.tex);
                this.cache.delete(img);
            }
        }
    }

    /** 這張圖的貼圖（沒有就上傳）；不是可上傳的種類或尺寸為 0 回 null */
    public get(image: CanvasImageSource): AlphaTexture | null {
        const s = sized(image);
        if (!s) return null;
        const { w, h } = sizeOf(s);
        let c = this.cache.get(image);
        if (w <= 0 || h <= 0) {
            // 被釋放的畫布（寬高設 0）：丟掉舊貼圖，之後同一個物件再長回來時一定重傳
            if (c) { this.gl.deleteTexture(c.tex); this.cache.delete(image); }
            return null;
        }
        if (!c || c.w !== w || c.h !== h) {
            const gl = this.gl;
            if (c) gl.deleteTexture(c.tex);
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, gl.UNSIGNED_BYTE, s);
            c = { tex, w, h, used: this.frame };
            this.cache.set(image, c);
            this.uploads++;
        }
        c.used = this.frame;
        return c;
    }

    public get count(): number { return this.cache.size; }

    public get bytes(): number {
        let n = 0;
        for (const c of this.cache.values()) n += c.w * c.h * ALPHA_BYTES;
        return n;
    }
}
