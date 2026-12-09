// ╔══════════════════════════════════════════════════════════╗
// ║  UploadCounter — 貼圖上傳計數（MEASUREMENT.md §4 的 L0）   ║
// ║  職責：攔下 WebGL 的貼圖上傳，數「來源是畫布或             ║
// ║        ImageBitmap」的次數，分載入、穩態、context 還原後   ║
// ║        重傳三類。穩態每幀必須是 0（ADR 0037）。            ║
// ║  上游：從試作頁 proto3d/stats.ts 搬來；只在新渲染器啟用時  ║
// ║        安裝（它會改 WebGL 的 prototype）。                 ║
// ║  [ARCH] 載入窗（beginLoad／endLoad）：第一幀之後才到的     ║
// ║        素材（單位模型的圖集）在宣告的窗內上傳，算載入；    ║
// ║        窗外的上傳才算穩態。窗可以巢狀，要成對呼叫。        ║
// ║  [ARCH] 整頁只裝一次：重複呼叫回傳同一個計數器，prototype  ║
// ║        不會被包兩層（否則每次上傳會被數兩次）。            ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_STATS } from '../../../constants/render3d';

const UPLOAD_METHODS = ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D'] as const;

export interface UploadCounts {
    loading: number;
    steady: number;
    /** steady 裡來源是畫布的次數（其餘是 ImageBitmap） */
    steadyCanvas: number;
    restore: number;
}

export interface UploadCounter {
    /** 載入完成後呼叫：之後的上傳才算穩態 */
    markSteady(): void;
    /** 開一個載入窗：到對應的 endLoad 為止，上傳都算載入（成對呼叫，可巢狀） */
    beginLoad(): void;
    endLoad(): void;
    /** context 還原時呼叫：接下來一小段時間的上傳是重傳 */
    noteRestore(): void;
    read(): UploadCounts;
}

function isCanvasSource(x: unknown): boolean {
    return (typeof HTMLCanvasElement !== 'undefined' && x instanceof HTMLCanvasElement)
        || (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas);
}

function isBitmapSource(x: unknown): boolean {
    return typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap;
}

let installed: UploadCounter | null = null;

export function installUploadCounter(): UploadCounter {
    if (installed) return installed;
    const counts: UploadCounts = { loading: 0, steady: 0, steadyCanvas: 0, restore: 0 };
    let steady = false;
    let loadDepth = 0;
    let restoreUntil = 0;
    const note = (canvas: boolean) => {
        if (!steady || loadDepth > 0) counts.loading++;
        else if (performance.now() < restoreUntil) counts.restore++;
        else {
            counts.steady++;
            if (canvas) counts.steadyCanvas++;
        }
    };
    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, unknown>;
    for (const name of UPLOAD_METHODS) {
        const original = proto[name];
        if (typeof original !== 'function') continue;
        proto[name] = function (this: unknown, ...args: unknown[]) {
            for (const a of args) {
                if (isCanvasSource(a)) { note(true); break; }
                if (isBitmapSource(a)) { note(false); break; }
            }
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        };
    }
    installed = {
        markSteady() {
            steady = true;
        },
        beginLoad() {
            loadDepth++;
        },
        endLoad() {
            loadDepth = Math.max(0, loadDepth - 1);
        },
        noteRestore() {
            restoreUntil = performance.now() + R3D_STATS.RESTORE_GRACE_MS;
        },
        read: () => ({ ...counts }),
    };
    return installed;
}
