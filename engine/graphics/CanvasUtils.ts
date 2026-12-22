
// ╔══════════════════════════════════════════════════════════╗
// ║  CanvasUtils — 離屏與 2D 畫布的唯一建立與釋放入口          ║
// ║  職責：集中 document.createElement('canvas')，以弱參照登記 ║
// ║        這一頁建過的全部畫布（不延長壽命）；提供單張歸零    ║
// ║        releaseCanvas 與整頁換頁歸零 releaseAllCanvases。   ║
// ╚══════════════════════════════════════════════════════════╝

const trackedCanvases = new Set<WeakRef<HTMLCanvasElement>>();
const canvasCleanup = typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<WeakRef<HTMLCanvasElement>>((ref) => { trackedCanvases.delete(ref); })
    : null;

function trackCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
    if (typeof WeakRef !== 'undefined') {
        const ref = new WeakRef(canvas);
        trackedCanvases.add(ref);
        canvasCleanup?.register(canvas, ref);
    }
    return canvas;
}

/** 建立一張未設 context 品質的畫布並登記（散在各檔的 document.createElement('canvas') 統一走這裡） */
export function createRawCanvas(w?: number, h?: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    if (w !== undefined) canvas.width = w;
    if (h !== undefined) canvas.height = h;
    return trackCanvas(canvas);
}

export function createCanvas(w: number, h: number) {
    const canvas = createRawCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return { canvas, ctx };
}

/** 有寬高的畫布（HTMLCanvasElement、OffscreenCanvas，測試用的假物件也行） */
type Sized = { width: number; height: number };

/**
 * 釋放要丟掉的離屏畫布：寬高設 0 立刻還回點陣，不等 GC。
 * Chromium 丟掉的畫布點陣留在 GPU 行程直到 GC（docs/archive/plans/canvas-workset.md §3.2）；WebKit 也是寬高設 0 才不等 GC。
 * 呼叫端要確定之後沒人會再畫它：drawImage 一張寬或高為 0 的畫布會丟 InvalidStateError。
 * 同一幀稍早已經畫過的沒關係（drawImage 當下就取了來源的快照）。
 */
export function releaseCanvas(canvas: Sized | null | undefined): void {
    if (!canvas) return;
    canvas.width = 0;
    canvas.height = 0;
}

/** releaseCanvas 過的畫布（快取裡活著的畫布寬高都大於 0）：外面還留著參照的人用它判斷能不能再畫 */
export function isCanvasReleased(canvas: Sized): boolean {
    return canvas.width === 0 || canvas.height === 0;
}

/** 換頁釋放（pagehide，persisted === false）：把這一頁登記過與 DOM 裡全部畫布歸零，立刻還回點陣記憶體 */
export function releaseAllCanvases(): void {
    for (const ref of trackedCanvases) {
        const canvas = ref.deref();
        if (canvas) releaseCanvas(canvas);
    }
    trackedCanvases.clear();
    if (typeof document !== 'undefined') {
        const domCanvases = document.querySelectorAll('canvas');
        for (let i = 0; i < domCanvases.length; i++) {
            releaseCanvas(domCanvases[i]);
        }
    }
}
