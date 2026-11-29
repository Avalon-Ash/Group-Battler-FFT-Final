// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/stats — 幀時間統計與貼圖上傳計數                        ║
// ║  職責：最近 N 秒的幀間隔 → 中位 FPS、p95、1% low、最長單幀；     ║
// ║        攔下 WebGL／WebGPU 的貼圖上傳，數來源是畫布或             ║
// ║        ImageBitmap 的次數（開案書 §5 M0：穩態每幀必須是 0）。    ║
// ╚══════════════════════════════════════════════════════════════════╝

import { STATS } from './config';

export interface FrameStats {
    frames: number;
    medianFps: number;
    p95Ms: number;
    /** 最慢 1% 的幀換算的 FPS */
    low1Fps: number;
    maxMs: number;
    /** 骨架動畫與繪製提交各自的 CPU 毫秒（中位數） */
    animMs: number;
    renderMs: number;
    hudMs: number;
}

interface Sample {
    t: number;
    dt: number;
    anim: number;
    render: number;
    hud: number;
}

function quantile(sorted: number[], q: number): number {
    if (!sorted.length) return 0;
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
}

/** 長跑紀錄的一筆：從載入起算第幾秒結算、那一段的統計 */
export interface LogEntry {
    atS: number;
    medianFps: number;
    p95Ms: number;
    low1Fps: number;
    maxMs: number;
}

export class FrameMeter {
    private samples: Sample[] = [];
    /** 長跑紀錄：不受 reset() 影響，從載入一路累積 */
    private bucket: number[] = [];
    private bucketStart = -1;
    readonly log: LogEntry[] = [];

    add(nowMs: number, dtMs: number, animMs: number, renderMs: number, hudMs: number): void {
        this.samples.push({ t: nowMs, dt: dtMs, anim: animMs, render: renderMs, hud: hudMs });
        const cutoff = nowMs - STATS.WINDOW_S * STATS.MS_PER_S;
        while (this.samples.length && this.samples[0].t < cutoff) this.samples.shift();
        if (this.bucketStart < 0) this.bucketStart = nowMs;
        this.bucket.push(dtMs);
        if (nowMs - this.bucketStart >= STATS.LOG_INTERVAL_S * STATS.MS_PER_S) {
            const dts = this.bucket.sort((a, b) => a - b);
            this.log.push({
                atS: Math.round(nowMs / STATS.MS_PER_S),
                medianFps: STATS.MS_PER_S / Math.max(0.001, quantile(dts, 0.5)),
                p95Ms: quantile(dts, STATS.P95),
                low1Fps: STATS.MS_PER_S / Math.max(0.001, quantile(dts, STATS.P99)),
                maxMs: dts[dts.length - 1],
            });
            if (this.log.length > STATS.LOG_MAX) this.log.shift();
            this.bucket = [];
            this.bucketStart = nowMs;
        }
    }

    reset(): void {
        this.samples = [];
    }

    read(): FrameStats | null {
        if (this.samples.length < STATS.MIN_FRAMES) return null;
        const dts = this.samples.map((s) => s.dt).sort((a, b) => a - b);
        const med = (pick: (s: Sample) => number) => quantile(this.samples.map(pick).sort((a, b) => a - b), 0.5);
        const p99 = quantile(dts, STATS.P99);
        return {
            frames: dts.length,
            medianFps: STATS.MS_PER_S / Math.max(0.001, quantile(dts, 0.5)),
            p95Ms: quantile(dts, STATS.P95),
            low1Fps: STATS.MS_PER_S / Math.max(0.001, p99),
            maxMs: dts[dts.length - 1],
            animMs: med((s) => s.anim),
            renderMs: med((s) => s.render),
            hudMs: med((s) => s.hud),
        };
    }
}

/** 貼圖上傳計數：來源是畫布（含 OffscreenCanvas）或 ImageBitmap 的次數 */
export interface UploadCounter {
    /** 載入完成後呼叫：之後的上傳才算「穩態」 */
    markSteady(): void;
    /** context 或裝置還原時呼叫：接下來一小段時間的上傳是重傳，另外計 */
    noteRestore(): void;
    /** 載入期間、穩態、還原重傳各有幾次 */
    read(): { loading: number; steady: number; steadyCanvas: number; restore: number };
}

function isCanvasSource(x: unknown): boolean {
    return (typeof HTMLCanvasElement !== 'undefined' && x instanceof HTMLCanvasElement)
        || (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas);
}

function isBitmapSource(x: unknown): boolean {
    return typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap;
}

export function installUploadCounter(): UploadCounter {
    let steady = false;
    let loading = 0;
    let steadyCount = 0;
    let steadyCanvas = 0;
    let restore = 0;
    let restoreUntil = 0;
    const note = (canvas: boolean) => {
        if (!steady) loading++;
        else if (performance.now() < restoreUntil) restore++;
        else {
            steadyCount++;
            if (canvas) steadyCanvas++;
        }
    };
    const scan = (args: unknown[]) => {
        for (const a of args) {
            if (isCanvasSource(a)) return note(true);
            if (isBitmapSource(a)) return note(false);
        }
    };
    const patchGl = (proto: object | undefined) => {
        if (!proto) return;
        for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D'] as const) {
            const target = proto as Record<string, unknown>;
            const original = target[name];
            if (typeof original !== 'function') continue;
            target[name] = function (this: unknown, ...args: unknown[]) {
                scan(args);
                return (original as (...a: unknown[]) => unknown).apply(this, args);
            };
        }
    };
    patchGl(typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext.prototype : undefined);
    patchGl(typeof WebGLRenderingContext !== 'undefined' ? WebGLRenderingContext.prototype : undefined);
    const queueCtor = (globalThis as { GPUQueue?: { prototype: Record<string, unknown> } }).GPUQueue;
    if (queueCtor) {
        const original = queueCtor.prototype.copyExternalImageToTexture;
        if (typeof original === 'function') {
            queueCtor.prototype.copyExternalImageToTexture = function (this: unknown, ...args: unknown[]) {
                const source = (args[0] as { source?: unknown } | undefined)?.source;
                scan([source]);
                return (original as (...a: unknown[]) => unknown).apply(this, args);
            };
        }
    }
    return {
        markSteady() {
            steady = true;
        },
        noteRestore() {
            restoreUntil = performance.now() + STATS.RESTORE_GRACE_MS;
        },
        read: () => ({ loading, steady: steadyCount, steadyCanvas, restore }),
    };
}
