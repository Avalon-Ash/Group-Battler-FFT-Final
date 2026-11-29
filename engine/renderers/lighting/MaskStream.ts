// ╔══════════════════════════════════════════════════════════╗
// ║  MaskStream — 依繪製順序由 GL 畫的遮罩（ADR 0034）          ║
// ║  職責：一張 RGBA8 貼圖（遮罩解析度，LIGHTING.MASK_SCALE）， ║
// ║        r＝特效覆蓋率、g＝玩法標示覆蓋率（著色器只讀這兩個   ║
// ║        通道的 alpha 意義）。每一筆是一個 instance：來源貼圖、║
// ║        變換、來源矩形、不透明度、寫哪個通道、混合、裁切。    ║
// ║        依（來源、混合、通道、裁切）切段，一段一次 instanced  ║
// ║        繪製；疊合順序＝加入的順序。                          ║
// ║  上游：LightingPass.tag（MaskRecorder 記下的 drawImage）。   ║
// ║  [ARCH] 混合照 Canvas 2D 的 alpha 規則（MaskRecorder 檔頭）：║
// ║        OVER＝ONE, ONE_MINUS_SRC_ALPHA；ADD＝ONE, ONE（RGBA8  ║
// ║        自己封頂）；OUT＝ZERO, ONE_MINUS_SRC_ALPHA。           ║
// ║  [ARCH] 裁切是裝置像素的半平面，換裁切就切段（uniform）；     ║
// ║        反鋸齒在遮罩解析度算（半平面距離 × uK ＋ 0.5）。       ║
// ║  [ARCH] 位置與形狀只讀記錄到的參數與變換，不自己算（RenderSpec ║
// ║        §1 尾段）。context 還原時 LightingPass 重建整個物件。   ║
// ╚══════════════════════════════════════════════════════════╝

import type { AlphaTextureCache } from './AlphaTextureCache';
import type { GlProgram, GlProgramFactory } from './GeoMaskGpu';
import { MaskBlend, MAX_CLIP_PLANES, NO_CLIP, PLANE_FLOATS, type MaskBlendKind, type MaskRecorder } from './MaskRecorder';
import { STREAM_FRAG, STREAM_VERT } from './shaders';

/** 通道（位元）：FX＝r（特效遮罩）、INFO＝g（玩法標示遮罩） */
export const MaskChannel = { FX: 1, INFO: 2 } as const;
const CHANNEL_BITS = [1, 2, 4, 8] as const;

/** 頂點屬性：0＝四邊形角（aPos，共用 LightingPass 的 QUAD 緩衝），之後每個 instance 四個 vec4 */
const ATTR_QUAD = 0;
const INST_ATTRS = ['iM0', 'iM1', 'iDst', 'iUv'] as const;
const ATTRIBS: readonly string[] = ['aPos', ...INST_ATTRS];
const VEC4 = 4;
const STRIDE = INST_ATTRS.length * VEC4;
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT;
const QUAD_VERTS = 4;
/** instance 緩衝的起始容量（一幀的筆數超過就加倍） */
const INITIAL_INSTANCES = 1024;
/** 裁切表的起始容量（裁切狀態數，超過就加倍） */
const INITIAL_CLIPS = 16;

/** 診斷（量測與比對探針讀）：本幀的筆數、繪製段數、來源不能上傳而丟掉的 */
export interface MaskStreamStats {
    instances: number;
    runs: number;
    unsupported: number;
}

export class MaskStream {
    private readonly prog: GlProgram;
    private readonly vao: WebGLVertexArrayObject | null;
    private readonly buffer: WebGLBuffer | null;
    private bufferFloats = 0;
    private data = new Float32Array(INITIAL_INSTANCES * STRIDE);
    private count = 0;
    /** 每筆的切段依據：來源貼圖、混合、通道、裁切序號 */
    private readonly texOf: (WebGLTexture | null)[] = [];
    private readonly blendOf: MaskBlendKind[] = [];
    private readonly chanOf: number[] = [];
    private readonly clipOf: number[] = [];
    /** 本幀的裁切（裝置像素的半平面），每個裁切 MAX_CLIP_PLANES × PLANE_FLOATS 個 float */
    private clips = new Float32Array(MAX_CLIP_PLANES * PLANE_FLOATS * INITIAL_CLIPS);
    private readonly clipN: number[] = [];
    private tex: WebGLTexture | null = null;
    private fbo: WebGLFramebuffer | null = null;
    private w = 0;
    private h = 0;
    private ok = false;
    public readonly stats: MaskStreamStats = { instances: 0, runs: 0, unsupported: 0 };

    constructor(private readonly gl: WebGL2RenderingContext, private readonly f: GlProgramFactory, quad: WebGLBuffer | null,
        private readonly cache: AlphaTextureCache) {
        this.prog = f.program(STREAM_VERT, STREAM_FRAG(MAX_CLIP_PLANES), ATTRIBS);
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

    /** 每幀開頭：清空 */
    public begin(): void {
        this.count = 0;
        this.clipN.length = 0;
        this.stats.unsupported = 0;
    }

    private grow(): void {
        const grown = new Float32Array(this.data.length * 2);
        grown.set(this.data);
        this.data = grown;
    }

    /** 裁切存進本幀的表，回序號 */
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
     * 把 MaskRecorder 剛記下的 n 筆依序加進來。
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
            if ((this.count + 1) * STRIDE > this.data.length) this.grow();
            const whole = rec.isWhole(b);
            const sx = whole ? 0 : b.sx, sy = whole ? 0 : b.sy, sw = whole ? t.w : b.sw, sh = whole ? t.h : b.sh;
            const n0 = this.count, o = this.data;
            let k = n0 * STRIDE;
            o[k++] = b.a; o[k++] = b.b; o[k++] = b.c; o[k++] = b.d;
            o[k++] = b.e; o[k++] = b.f; o[k++] = b.alpha; o[k++] = 0;
            o[k++] = b.dx; o[k++] = b.dy; o[k++] = b.dw; o[k++] = b.dh;
            // 貼圖上下翻轉（UNPACK_FLIP_Y_WEBGL）：v 跟著翻
            o[k++] = sx / t.w; o[k++] = 1 - sy / t.h; o[k++] = (sx + sw) / t.w; o[k] = 1 - (sy + sh) / t.h;
            this.texOf[n0] = t.tex;
            this.blendOf[n0] = b.blend;
            this.chanOf[n0] = ch;
            this.clipOf[n0] = lastId;
            this.count = n0 + 1;
        }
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

    /** 主串流的 RGBA8 貼圖；尺寸沒變就沿用 */
    private ensureTarget(w: number, h: number): boolean {
        if (this.tex && this.w === w && this.h === h) return this.ok;
        const gl = this.gl;
        gl.deleteTexture(this.tex);
        gl.deleteFramebuffer(this.fbo);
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
        this.tex = tex; this.fbo = fbo; this.w = w; this.h = h;
        this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        return this.ok;
    }

    /**
     * 本幀的所有筆依序畫進遮罩貼圖（mW×mH＝遮罩解析度，k＝遮罩相對主畫布的解析度）。
     * 回傳遮罩貼圖；建不起來回 null。結束時 GL 狀態還原成 LightingPass 預設的（不混合、blendFunc ONE, ONE、
     * 四個通道都寫、沒綁 VAO）。
     */
    public render(mW: number, mH: number, k: number): WebGLTexture | null {
        const gl = this.gl, p = this.prog, f = this.f;
        if (!this.ensureTarget(mW, mH)) return null;
        const n = this.count;
        const st = this.stats;
        st.instances = n;
        st.runs = 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, mW, mH);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (n === 0) return this.tex;
        gl.useProgram(p.id);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(f.loc(p, 'tSrc'), 0);
        gl.uniform1f(f.loc(p, 'uK'), k);
        gl.uniform2f(f.loc(p, 'uRes'), mW, mH);
        gl.bindVertexArray(this.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        if (this.bufferFloats < this.data.length) {
            gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
            this.bufferFloats = this.data.length;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, n * STRIDE);
        gl.enable(gl.BLEND);
        let clipSet = Number.NaN;
        for (let start = 0; start < n;) {
            const tex = this.texOf[start], blend = this.blendOf[start], ch = this.chanOf[start], clip = this.clipOf[start];
            let end = start + 1;
            while (end < n && this.texOf[end] === tex && this.blendOf[end] === blend && this.chanOf[end] === ch && this.clipOf[end] === clip) end++;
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
            st.runs++;
            start = end;
        }
        gl.disable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.colorMask(true, true, true, true);
        gl.bindVertexArray(null);
        return this.tex;
    }
}
