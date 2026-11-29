// ╔══════════════════════════════════════════════════════════╗
// ║  MaskStream — 依繪製順序由 GL 畫的遮罩（ADR 0034）          ║
// ║  職責：一張 RGBA8 貼圖（遮罩解析度，LIGHTING.MASK_SCALE）， ║
// ║        r＝特效覆蓋率、g＝玩法標示覆蓋率（著色器只讀這兩個   ║
// ║        通道的 alpha 意義）。每一筆是一個 instance：來源貼圖、║
// ║        變換、來源矩形、不透明度、寫哪個通道、混合、裁切。    ║
// ║        依（目的、來源、混合、通道、裁切）切段，一段一次      ║
// ║        instanced 繪製；疊合順序＝加入的順序。                ║
// ║  上游：LightingPass.tag（MaskRecorder 記下的 drawImage 與    ║
// ║        純色填色、描邊；特效進 r、玩法標示進 g、直立物挖洞    ║
// ║        兩個通道一起）、                                       ║
// ║        LightingPass 的 DrapeMaskSink（貼地鋪設的平面暫存與  ║
// ║        逐格六角裁切，GroundDrape.drawOnTile 的遮罩那一趟）。 ║
// ║  [ARCH] 混合照 Canvas 2D 的 alpha 規則（MaskRecorder 檔頭）：║
// ║        OVER＝ONE, ONE_MINUS_SRC_ALPHA；ADD＝ONE, ONE（RGBA8  ║
// ║        自己封頂）；OUT＝ZERO, ONE_MINUS_SRC_ALPHA。           ║
// ║  [ARCH] 暫存貼圖（鋪設平面）：本幀先畫完所有暫存，再畫主串流；║
// ║        暫存的內容每幀重畫，不進 AlphaTextureCache。暫存的像素 ║
// ║        ＝鋪設平面畫布的像素（GroundDrape 的 drawnScale），所以 ║
// ║        平面內的來源矩形照用。                                ║
// ║        暫存貼圖跨幀沿用：每張挑本幀還沒用、放得下的最小一張， ║
// ║        邊長是 2 的次方；LIGHTING.GEO.TEX_IDLE_FRAMES 幀沒用就刪。║
// ║  [ARCH] 裁切：一般裁切（光束、施法者那格）是裝置像素的半平面，║
// ║        換裁切就切段（uniform）；鋪設的六角是每格一個中心      ║
// ║        （instance）＋本幀共用的形狀（uniform），不切段。      ║
// ║        裁切的反鋸齒在目的解析度算（半平面距離 × uK ＋ 0.5）。 ║
// ║  [ARCH] 位置與形狀只讀記錄到的參數與變換，不自己算（RenderSpec ║
// ║        §1 尾段）。context 還原時 LightingPass 重建整個物件。   ║
// ╚══════════════════════════════════════════════════════════╝

import { LIGHTING } from '../../../constants';
import type { AlphaTextureCache } from './AlphaTextureCache';
import type { GlProgram, GlProgramFactory } from './GeoMaskGpu';
import { MaskBlend, MAX_CLIP_PLANES, NO_CLIP, PLANE_FLOATS, type MaskBlendKind, type MaskRecorder } from './MaskRecorder';
import { STREAM_FRAG, STREAM_VERT } from './shaders';

const CHANNEL_BITS = [1, 2, 4, 8] as const;
/** 四個通道都寫（暫存貼圖，讀 a） */
const ALL_CHANNELS = CHANNEL_BITS[0] | CHANNEL_BITS[1] | CHANNEL_BITS[2] | CHANNEL_BITS[3];
/** 通道（位元）：FX＝r（特效遮罩）、INFO＝g（玩法標示遮罩）；ALL＝暫存貼圖 */
export const MaskChannel = { FX: CHANNEL_BITS[0], INFO: CHANNEL_BITS[1], ALL: ALL_CHANNELS } as const;

/** 頂點屬性：0＝四邊形角（aPos，共用 LightingPass 的 QUAD 緩衝），之後每個 instance 五個 vec4 */
const ATTR_QUAD = 0;
const INST_ATTRS = ['iM0', 'iM1', 'iDst', 'iUv', 'iHex'] as const;
const ATTRIBS: readonly string[] = ['aPos', ...INST_ATTRS];
const VEC4 = 4;
const STRIDE = INST_ATTRS.length * VEC4;
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT;
const QUAD_VERTS = 4;
/** instance 緩衝的起始容量（一幀的筆數超過就加倍） */
const INITIAL_INSTANCES = 1024;
/** 裁切表的起始容量（裁切狀態數，超過就加倍） */
const INITIAL_CLIPS = 16;
/** 鋪設六角的邊數 */
export const HEX_PLANES = 6;
/** 目的：主串流（暫存用 0、1、2… 的序號） */
const MAIN = -1;
/** 暫存貼圖的最小邊長；要更大時長到下一個 2 的次方（重配會讓 GPU 同步、一次數 ms，次數要少） */
const TEMP_MIN_PX = 256;

/** 不小於 n 的 2 的次方（至少 TEMP_MIN_PX，最多 max） */
function tempSize(n: number, max: number): number {
    let s = TEMP_MIN_PX;
    while (s < n) s *= 2;
    return Math.min(s, max);
}

interface Target {
    tex: WebGLTexture | null;
    fbo: WebGLFramebuffer | null;
    w: number;
    h: number;
    ok: boolean;
    /** 暫存：最後一次用到的幀（池的最適配與閒置回收） */
    used: number;
}

/** 診斷（量測與比對探針讀）：本幀的筆數、繪製段數、來源不能上傳而丟掉的、暫存張數與開不了的 */
export interface MaskStreamStats {
    instances: number;
    runs: number;
    unsupported: number;
    temps: number;
    tempFailed: number;
}

export class MaskStream {
    private readonly prog: GlProgram;
    private readonly vao: WebGLVertexArrayObject | null;
    private readonly buffer: WebGLBuffer | null;
    private bufferFloats = 0;
    private data = new Float32Array(INITIAL_INSTANCES * STRIDE);
    private count = 0;
    /** 每筆的切段依據：目的（MAIN 或暫存序號）、來源貼圖、混合、通道、裁切序號 */
    private readonly dstOf: number[] = [];
    private readonly texOf: (WebGLTexture | null)[] = [];
    private readonly blendOf: MaskBlendKind[] = [];
    private readonly chanOf: number[] = [];
    private readonly clipOf: number[] = [];
    /** 本幀的一般裁切（裝置像素的半平面），每個裁切 MAX_CLIP_PLANES × PLANE_FLOATS 個 float */
    private clips = new Float32Array(MAX_CLIP_PLANES * PLANE_FLOATS * INITIAL_CLIPS);
    private readonly clipN: number[] = [];
    /** 暫存貼圖：池（跨幀沿用配置，每張挑放得下的最小的一張；TEX_IDLE_FRAMES 幀沒用到就刪）與本幀的指派 */
    private readonly pool: Target[] = [];
    private readonly temps: Target[] = [];
    private tempUsed = 0;
    private frame = 0;
    private readonly tempOf = new Map<object, number>();
    private tempOpen = MAIN;
    private readonly target: Target = { tex: null, fbo: null, w: 0, h: 0, ok: false, used: 0 };
    private readonly maxTex: number;
    public readonly stats: MaskStreamStats = { instances: 0, runs: 0, unsupported: 0, temps: 0, tempFailed: 0 };

    constructor(private readonly gl: WebGL2RenderingContext, private readonly f: GlProgramFactory, quad: WebGLBuffer | null,
        private readonly cache: AlphaTextureCache) {
        this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
        this.prog = f.program(STREAM_VERT, STREAM_FRAG(MAX_CLIP_PLANES, HEX_PLANES), ATTRIBS);
        this.vao = gl.createVertexArray();
        gl.bindVertexArray(this.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.enableVertexAttribArray(ATTR_QUAD);
        gl.vertexAttribPointer(ATTR_QUAD, 2, gl.FLOAT, false, 0, 0);
        this.buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        for (let i = 0; i < INST_ATTRS.length; i++) {
            gl.enableVertexAttribArray(ATTR_QUAD + 1 + i);
            gl.vertexAttribDivisor(ATTR_QUAD + 1 + i, 1);
        }
        gl.bindVertexArray(null);
    }

    /** 每幀開頭：清空；太久沒用到的暫存貼圖刪掉 */
    public begin(): void {
        this.frame++;
        const pool = this.pool;
        let kept = 0;
        for (const t of pool) {
            if (this.frame - t.used > LIGHTING.GEO.TEX_IDLE_FRAMES) { this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fbo); }
            else pool[kept++] = t;
        }
        pool.length = kept;
        this.count = 0;
        this.clipN.length = 0;
        this.tempUsed = 0;
        this.tempOf.clear();
        this.tempOpen = MAIN;
        this.stats.unsupported = this.stats.tempFailed = 0;
    }

    private grow(): void {
        const grown = new Float32Array(this.data.length * 2);
        grown.set(this.data);
        this.data = grown;
    }

    /** 加一筆（來源矩形 sx..sh 是貼圖像素；hexOn 時裁成本幀的鋪設六角，中心 hx, hy 是裝置像素） */
    private push(tex: WebGLTexture | null, texW: number, texH: number,
        sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number,
        a: number, b: number, c: number, d: number, e: number, f: number, alpha: number,
        blend: MaskBlendKind, channel: number, clip: number, hx: number, hy: number, hexOn: boolean): void {
        if ((this.count + 1) * STRIDE > this.data.length) this.grow();
        const n = this.count, o = this.data;
        let i = n * STRIDE;
        o[i++] = a; o[i++] = b; o[i++] = c; o[i++] = d;
        o[i++] = e; o[i++] = f; o[i++] = alpha; o[i++] = hexOn ? 1 : 0;
        o[i++] = dx; o[i++] = dy; o[i++] = dw; o[i++] = dh;
        // 貼圖上下翻轉（AlphaTextureCache 的 UNPACK_FLIP_Y_WEBGL；暫存由 GL 畫，列 0 本來就在下面）：v 跟著翻
        o[i++] = sx / texW; o[i++] = 1 - sy / texH; o[i++] = (sx + sw) / texW; o[i++] = 1 - (sy + sh) / texH;
        o[i++] = hx; o[i++] = hy; o[i++] = 0; o[i] = 0;
        this.dstOf[n] = this.tempOpen;
        this.texOf[n] = tex;
        this.blendOf[n] = blend;
        this.chanOf[n] = this.tempOpen === MAIN ? channel : MaskChannel.ALL;
        this.clipOf[n] = clip;
        this.count = n + 1;
    }

    /** 一般裁切存進本幀的表，回序號 */
    private addClip(planes: Float32Array, start: number, count: number): number {
        const id = this.clipN.length;
        const stride = MAX_CLIP_PLANES * PLANE_FLOATS;
        if ((id + 1) * stride > this.clips.length) {
            const grown = new Float32Array(this.clips.length * 2);
            grown.set(this.clips);
            this.clips = grown;
        }
        this.clips.set(planes.subarray(start, start + count * PLANE_FLOATS), id * stride);
        this.clipN.push(count);
        return id;
    }

    /**
     * 把 MaskRecorder 剛記下的 n 筆依序加進來（目前開著的暫存，沒有就主串流）。
     * channel＝非挖洞那幾筆寫的通道、cutChannel＝挖洞（OUT）那幾筆寫的通道；0＝不加。
     */
    public addRecorded(rec: MaskRecorder, n: number, channel: number, cutChannel: number): void {
        let lastClip = NO_CLIP, lastId = NO_CLIP;
        for (let i = 0; i < n; i++) {
            const b = rec.at(i);
            const ch = b.blend === MaskBlend.OUT ? cutChannel : channel;
            if (ch === 0) continue;
            const t = this.cache.get(b.image);
            if (!t) { this.stats.unsupported++; continue; }
            if (b.clip !== lastClip) {
                lastClip = b.clip;
                if (b.clip === NO_CLIP) lastId = NO_CLIP;
                else { const p = rec.clipPlanes(b.clip); lastId = this.addClip(p.planes, p.start, p.count); }
            }
            const whole = rec.isWhole(b), natural = rec.isNatural(b);
            this.push(t.tex, t.w, t.h, whole ? 0 : b.sx, whole ? 0 : b.sy, whole ? t.w : b.sw, whole ? t.h : b.sh,
                b.dx, b.dy, natural ? t.w : b.dw, natural ? t.h : b.dh, b.a, b.b, b.c, b.d, b.e, b.f, b.alpha, b.blend, ch, lastId, 0, 0, false);
        }
    }

    /** 本幀已有 key 的暫存 */
    public hasTemp(key: object): boolean {
        return this.tempOf.has(key);
    }

    /**
     * 開一張暫存貼圖（w×h 像素，key＝這一幀的平面）；之後 addRecorded 都進它，endTemp 收。
     * 尺寸超過 GL 上限或建不起來回 false（這一張不畫，記進 stats.tempFailed）。
     */
    public beginTemp(key: object, w: number, h: number): boolean {
        const max = this.maxTex;
        if (w <= 0 || h <= 0 || w > max || h > max) { this.stats.tempFailed++; return false; }
        // 本幀還沒用的裡面挑放得下的最小一張；都放不下就把最大的一張長大，池裡沒有空的才新建
        let fit: Target | null = null, big: Target | null = null;
        for (const c of this.pool) {
            if (c.used === this.frame) continue;
            if (c.w >= w && c.h >= h && (!fit || c.w * c.h < fit.w * fit.h)) fit = c;
            if (!big || c.w * c.h > big.w * big.h) big = c;
        }
        let t = fit ?? big;
        if (!t) { t = { tex: null, fbo: null, w: 0, h: 0, ok: false, used: 0 }; this.pool.push(t); }
        if (t.w < w || t.h < h) this.allocate(t, tempSize(Math.max(w, t.w), max), tempSize(Math.max(h, t.h), max), false);
        t.used = this.frame;
        if (!t.ok) { this.stats.tempFailed++; return false; }
        this.temps[this.tempUsed] = t;
        this.tempOf.set(key, this.tempUsed);
        this.tempOpen = this.tempUsed++;
        return true;
    }

    public endTemp(): void {
        this.tempOpen = MAIN;
    }

    /**
     * 暫存 key 的 (sx, sy, sw, sh)（暫存像素）貼進主串流：局部矩形 (dx, dy, dw, dh) 經 m（裝置像素的變換）、
     * 混合 blend、通道 channel，裁成本幀的鋪設六角（中心＝局部 (hx, hy)）；clip＝另加的一般裁切（裝置像素半平面，可無）。
     */
    public addTemp(key: object, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number,
        m: DOMMatrixReadOnly, blend: MaskBlendKind, channel: number, hx: number, hy: number,
        clip: Float32Array | null, clipCount: number): void {
        const id = this.tempOf.get(key);
        if (id === undefined) return;
        const t = this.temps[id];
        const clipId = clip ? this.addClip(clip, 0, clipCount) : NO_CLIP;
        this.push(t.tex, t.w, t.h, sx, sy, sw, sh, dx, dy, dw, dh, m.a, m.b, m.c, m.d, m.e, m.f, 1, blend, channel, clipId,
            m.a * hx + m.c * hy + m.e, m.b * hx + m.d * hy + m.f, true);
    }

    /**
     * 配置 w×h 的 RGBA8 貼圖與 FBO。check＝問驅動 FBO 完不完整（同步呼叫，只給主串流）；暫存不問：RGBA8 是 WebGL2 規定
     * 一定能當 render target 的格式，問一次要等 GPU（實測重配一次數 ms，lit-cost mask_time）。
     */
    private allocate(t: Target, w: number, h: number, check: boolean): void {
        const gl = this.gl;
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        t.tex = tex; t.fbo = fbo; t.w = w; t.h = h;
        t.ok = check ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE : fbo !== null && tex !== null;
    }

    private pointAttribs(first: number): void {
        const gl = this.gl;
        const base = first * STRIDE * FLOAT_BYTES;
        for (let i = 0; i < INST_ATTRS.length; i++) {
            gl.vertexAttribPointer(ATTR_QUAD + 1 + i, VEC4, gl.FLOAT, false, STRIDE * FLOAT_BYTES, base + i * VEC4 * FLOAT_BYTES);
        }
    }

    private setBlend(kind: MaskBlendKind): void {
        const gl = this.gl;
        if (kind === MaskBlend.ADD) gl.blendFunc(gl.ONE, gl.ONE);
        else if (kind === MaskBlend.OUT) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    private setChannel(bits: number): void {
        this.gl.colorMask((bits & CHANNEL_BITS[0]) !== 0, (bits & CHANNEL_BITS[1]) !== 0, (bits & CHANNEL_BITS[2]) !== 0, (bits & CHANNEL_BITS[3]) !== 0);
    }

    /** 目的 dst 的所有筆依序切段畫出（呼叫前已綁好 framebuffer、viewport、program、VAO 與共用 uniform） */
    private drawRuns(dst: number): void {
        const gl = this.gl, p = this.prog, f = this.f, n = this.count;
        let clipSet = Number.NaN;
        for (let start = 0; start < n;) {
            if (this.dstOf[start] !== dst) { start++; continue; }
            const tex = this.texOf[start], blend = this.blendOf[start], ch = this.chanOf[start], clip = this.clipOf[start];
            let end = start + 1;
            while (end < n && this.dstOf[end] === dst && this.texOf[end] === tex && this.blendOf[end] === blend
                && this.chanOf[end] === ch && this.clipOf[end] === clip) end++;
            if (clip !== clipSet) {
                clipSet = clip;
                const count = clip === NO_CLIP ? 0 : this.clipN[clip];
                gl.uniform1i(f.loc(p, 'uClipN'), count);
                if (count > 0) {
                    const stride = MAX_CLIP_PLANES * PLANE_FLOATS;
                    gl.uniform3fv(f.loc(p, 'uClip'), this.clips, clip * stride, stride);
                }
            }
            this.setBlend(blend);
            this.setChannel(ch);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            this.pointAttribs(start);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, QUAD_VERTS, end - start);
            this.stats.runs++;
            start = end;
        }
    }

    /**
     * 先畫本幀的暫存，再把主串流畫進遮罩貼圖（mW×mH＝遮罩解析度，k＝遮罩相對主畫布的解析度）。
     * hex＝本幀鋪設六角的半平面（裝置像素，相對格中心，HEX_PLANES 個），沒有鋪設可傳 null。
     * 回傳遮罩貼圖；建不起來回 null。結束時 GL 狀態還原成 LightingPass 預設的（不混合、blendFunc ONE, ONE、
     * 四個通道都寫、沒綁 VAO）。
     */
    public render(mW: number, mH: number, k: number, hex: Float32Array | null): WebGLTexture | null {
        const gl = this.gl, p = this.prog, f = this.f, main = this.target;
        if (!(main.tex && main.w === mW && main.h === mH)) this.allocate(main, mW, mH, true);
        if (!main.ok) return null;
        const n = this.count;
        const st = this.stats;
        st.instances = n;
        st.runs = 0;
        st.temps = this.tempUsed;
        if (n > 0) {
            gl.useProgram(p.id);
            gl.activeTexture(gl.TEXTURE0);
            gl.uniform1i(f.loc(p, 'tSrc'), 0);
            if (hex) gl.uniform3fv(f.loc(p, 'uHex'), hex, 0, HEX_PLANES * PLANE_FLOATS);
            gl.bindVertexArray(this.vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
            if (this.bufferFloats < this.data.length) {
                gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
                this.bufferFloats = this.data.length;
            }
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, n * STRIDE);
            gl.enable(gl.BLEND);
            // 暫存：每張只畫自己的那幾筆（暫存像素＝平面畫布像素，uK＝1）
            gl.uniform1f(f.loc(p, 'uK'), 1);
            for (let i = 0; i < this.tempUsed; i++) {
                const t = this.temps[i];
                gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
                gl.viewport(0, 0, t.w, t.h);
                gl.colorMask(true, true, true, true);
                gl.clear(gl.COLOR_BUFFER_BIT);
                gl.uniform2f(f.loc(p, 'uRes'), t.w, t.h);
                this.drawRuns(i);
            }
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, main.fbo);
        gl.viewport(0, 0, mW, mH);
        gl.colorMask(true, true, true, true);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (n > 0) {
            gl.uniform1f(f.loc(p, 'uK'), k);
            gl.uniform2f(f.loc(p, 'uRes'), mW, mH);
            this.drawRuns(MAIN);
            gl.disable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE);
            gl.colorMask(true, true, true, true);
            gl.bindVertexArray(null);
        }
        return main.tex;
    }
}
