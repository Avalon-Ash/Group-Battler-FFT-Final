// ╔══════════════════════════════════════════════════════════╗
// ║  LightingDiag — 打光通道的 ?perf 診斷與飛行記錄            ║
// ║  職責：?perf 時記每幀打光的成本與量（GL 從 DOM 來源上傳的  ║
// ║        張數、像素、毫秒；存活貼圖依格式的位元組；tag、遮罩、 ║
// ║        世界上傳、GL、貼回各段毫秒），給 ?perf 畫面一組文字行；║
// ║        每 LIGHTING.FLIGHT.MS 把這組數字寫進 localStorage，   ║
// ║        下次開頁顯示上一筆與有沒有正常關頁（崩潰前的最後一筆）。║
// ║  上游：LightingPass（建立、tag 計時、present 各段計時）；     ║
// ║        tactical.drawDebug 讀 LightingPass.diagLines。         ║
// ║  [ARCH] 只觀察，不改畫面：沒有 ?perf 時不建立，GL 方法不包。 ║
// ║        計數在 GL context 這一層（包這個 context 的            ║
// ║        texImage2D、bindTexture、activeTexture、deleteTexture）， ║
// ║        不依賴遮罩的實作（AlphaTextureCache、MaskStream 換掉也照算）。║
// ║  [ARCH] WebKit 從畫布上傳是同步讀回，上傳的毫秒是實際成本；   ║
// ║        GL 繪製是非同步的，gl 那段只是送出指令的時間。        ║
// ╚══════════════════════════════════════════════════════════╝

import { LIGHTING, RENDER_PERF } from '../../../constants';
import { RenderStats } from '../RenderStats';
import { getQualityTier } from '../RenderQuality';
import { TerrainRenderer } from '../grid/TerrainRenderer';

const BYTES_PER_MB = 1048576;
const PX_PER_MPX = 1e6;
/** 每像素位元組：ALPHA／R8＝1、RGBA16F＝8、RGBA32F＝16、其他（RGBA8）＝4 */
const BPP_ONE = 1;
const BPP_HALF4 = 8;
const BPP_FLOAT4 = 16;
const BPP_RGBA8 = 4;
/** texImage2D 從 DOM 來源上傳的參數個數（target, level, internalformat, format, type, source） */
const DOM_SOURCE_ARGS = 6;
/** 配置版的參數位置：internalformat、寬、高 */
const ARG_IFMT = 2;
const ARG_W = 3;
const ARG_H = 4;

/** 存活貼圖的分類：src＝遮罩來源（ALPHA，從圖集、零件畫布上傳）、frame＝每幀上傳的畫布（世界、背景）、hdr＝RGBA16F render target、rgba8＝RGBA8 配置（遮罩貼圖、鋪設暫存池） */
type Kind = 'src' | 'frame' | 'hdr' | 'rgba8';
const KINDS: readonly Kind[] = ['src', 'frame', 'hdr', 'rgba8'];

interface Live { bytes: number; kind: Kind }

type Lap = 'tag' | 'mask' | 'upload' | 'gl' | 'blit';
const LAPS: readonly Lap[] = ['tag', 'mask', 'upload', 'gl', 'blit'];

function sourceSize(src: unknown): { w: number; h: number } {
    if (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
    if (typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight };
    const s = src as { width?: number; height?: number } | null;
    return { w: s?.width ?? 0, h: s?.height ?? 0 };
}

export class LightingDiag {
    private unit = 0;
    private readonly bound = new Map<number, WebGLTexture | null>();
    private readonly live = new Map<WebGLTexture, Live>();
    /** 本幀：遮罩來源上傳（張、像素、毫秒）、每幀畫布上傳（張） */
    private srcN = 0;
    private srcPx = 0;
    private srcMs = 0;
    private maxSrcN = 0;
    private maxSrcPx = 0;
    private totalSrcN = 0;
    private frameUps = 0;
    private readonly ema: Record<Lap, number> = { tag: 0, mask: 0, upload: 0, gl: 0, blit: 0 };
    private srcMsEma = 0;
    private readonly acc: Record<Lap, number> = { tag: 0, mask: 0, upload: 0, gl: 0, blit: 0 };
    private mark = 0;
    /** 上一次寫飛行記錄的時間（第一幀就寫一筆） */
    private lastFlight = -Infinity;
    private readonly previous: string[] = [];
    private world = { w: 0, h: 0 };

    /** ?perf 時建立（包這個 context 的 GL 方法）；否則 null */
    public static create(gl: WebGL2RenderingContext): LightingDiag | null {
        return RenderStats.enabled ? new LightingDiag(gl) : null;
    }

    private constructor(private readonly gl: WebGL2RenderingContext) {
        this.instrument();
        try {
            const raw = localStorage.getItem(LIGHTING.FLIGHT.KEY);
            if (raw) {
                const rec = JSON.parse(raw) as { at?: string; clean?: boolean; lines?: string[] };
                this.previous.push(`prev ${rec.at ?? '?'} ${rec.clean ? 'closed normally' : 'NOT closed (crash or kill?)'}`, ...(rec.lines ?? []).map((l) => `prev ${l}`));
            }
        } catch { /* 沒有 localStorage：沒有上一筆 */ }
        // 正常關頁（換頁、重新整理、關分頁）把最後一筆標成正常結束；沒標到的下次開頁顯示成「沒有正常結束」
        window.addEventListener('pagehide', () => this.writeFlight(true));
    }

    private bytesPerPixel(ifmt: number): number {
        const gl = this.gl;
        if (ifmt === gl.ALPHA || ifmt === gl.LUMINANCE || ifmt === gl.R8) return BPP_ONE;
        if (ifmt === gl.RGBA16F) return BPP_HALF4;
        if (ifmt === gl.RGBA32F) return BPP_FLOAT4;
        return BPP_RGBA8;
    }

    private setLive(bytes: number, kind: Kind): void {
        const tex = this.bound.get(this.unit);
        if (tex) this.live.set(tex, { bytes, kind });
    }

    /** 包這個 context 的四個方法（只觀察，參數照原樣交給原方法） */
    private instrument(): void {
        const gl = this.gl;
        const active = gl.activeTexture.bind(gl);
        const bind = gl.bindTexture.bind(gl);
        const del = gl.deleteTexture.bind(gl);
        const tex = gl.texImage2D.bind(gl) as (...a: unknown[]) => void;
        Reflect.set(gl, 'activeTexture', (u: number) => { this.unit = u; active(u); });
        Reflect.set(gl, 'bindTexture', (target: number, t: WebGLTexture | null) => {
            if (target === gl.TEXTURE_2D) this.bound.set(this.unit, t);
            bind(target, t);
        });
        Reflect.set(gl, 'deleteTexture', (t: WebGLTexture | null) => { if (t) this.live.delete(t); del(t); });
        Reflect.set(gl, 'texImage2D', (...a: unknown[]) => {
            const ifmt = a[ARG_IFMT] as number;
            if (a.length === DOM_SOURCE_ARGS) {
                const { w, h } = sourceSize(a[DOM_SOURCE_ARGS - 1]);
                const t0 = performance.now();
                tex(...a);
                const ms = performance.now() - t0;
                const bytes = w * h * this.bytesPerPixel(ifmt);
                if (ifmt === gl.ALPHA) {
                    this.srcN++; this.srcPx += w * h; this.srcMs += ms; this.totalSrcN++;
                    this.setLive(bytes, 'src');
                } else {
                    this.frameUps++;
                    this.setLive(bytes, 'frame');
                }
                return;
            }
            tex(...a);
            const bpp = this.bytesPerPixel(ifmt);
            this.setLive((a[ARG_W] as number) * (a[ARG_H] as number) * bpp, bpp === BPP_HALF4 ? 'hdr' : 'rgba8');
        });
    }

    /** tag 一個 op 的耗時（LightingPass.tag 包住） */
    public addTag(ms: number): void {
        this.acc.tag += ms;
    }

    /** present 開始（之後依序 lap） */
    public begin(worldW: number, worldH: number): void {
        this.world = { w: worldW, h: worldH };
        this.mark = performance.now();
    }

    /** 從上一個記號到現在記成 lap 這一段 */
    public lap(lap: Exclude<Lap, 'tag'>): void {
        const now = performance.now();
        this.acc[lap] += now - this.mark;
        this.mark = now;
    }

    /** 一幀結束：各段 EMA、本幀最大，照 FLIGHT.MS 寫飛行記錄 */
    public end(): void {
        const k = RENDER_PERF.EMA_ALPHA;
        for (const l of LAPS) { this.ema[l] += (this.acc[l] - this.ema[l]) * k; this.acc[l] = 0; }
        this.srcMsEma += (this.srcMs - this.srcMsEma) * k;
        this.maxSrcN = Math.max(this.maxSrcN, this.srcN);
        this.maxSrcPx = Math.max(this.maxSrcPx, this.srcPx);
        this.lastFrame = { n: this.srcN, px: this.srcPx, frameUps: this.frameUps };
        this.srcN = this.srcPx = this.srcMs = this.frameUps = 0;
        const now = performance.now();
        if (now - this.lastFlight < LIGHTING.FLIGHT.MS) return;
        this.lastFlight = now;
        this.writeFlight(false);
    }

    private lastFrame = { n: 0, px: 0, frameUps: 0 };

    private writeFlight(clean: boolean): void {
        const t = TerrainRenderer.store.getStats();
        const lines = [...this.lines(false), `fps:${RenderStats.getFps()} tier:${getQualityTier()} terrain bakes:${t.misses} stale:${t.staleTileFallbacks}`];
        try { localStorage.setItem(LIGHTING.FLIGHT.KEY, JSON.stringify({ at: new Date().toISOString(), clean, lines })); } catch { /* 私密模式等：沒有飛行記錄 */ }
    }

    /** ?perf 畫面的打光行；withPrevious＝附上一次開頁最後的飛行記錄 */
    public lines(withPrevious = true): string[] {
        const bytes: Record<Kind, number> = { src: 0, frame: 0, hdr: 0, rgba8: 0 };
        const count: Record<Kind, number> = { src: 0, frame: 0, hdr: 0, rgba8: 0 };
        for (const v of this.live.values()) { bytes[v.kind] += v.bytes; count[v.kind]++; }
        const mb = (b: number): string => (b / BYTES_PER_MB).toFixed(1);
        const mpx = (px: number): string => (px / PX_PER_MPX).toFixed(2);
        const f = this.lastFrame, e = this.ema;
        const res = this.world.w / Math.max(1, window.innerWidth);
        const out = [
            `lit srcUp:${f.n}/${mpx(f.px)}Mpx max:${this.maxSrcN}/${mpx(this.maxSrcPx)}Mpx total:${this.totalSrcN} srcUpMs:${this.srcMsEma.toFixed(1)} canvasUp/frame:${f.frameUps}`,
            `lit tex ${KINDS.map((k) => `${k}:${count[k]}/${mb(bytes[k])}MB`).join(' ')} world:${this.world.w}x${this.world.h} x${res.toFixed(2)}`,
            `lit ms tag:${e.tag.toFixed(1)} mask:${e.mask.toFixed(1)} upload:${e.upload.toFixed(1)} gl:${e.gl.toFixed(1)} blit:${e.blit.toFixed(1)}`,
        ];
        if (withPrevious) out.push(...this.previous);
        return out;
    }
}
