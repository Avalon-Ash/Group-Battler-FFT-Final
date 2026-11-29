
export function createCanvas(w: number, h: number) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return { canvas, ctx };
}

/** 有寬高的畫布（HTMLCanvasElement、OffscreenCanvas，測試用的假物件也行） */
type Sized = { width: number; height: number };

/**
 * 釋放要丟掉的離屏畫布：寬高設 0 立刻還回點陣，不等 GC。
 * Chromium 丟掉的畫布點陣留在 GPU 行程直到 GC（docs/plans/canvas-workset.md §3.2）；WebKit 也是寬高設 0 才不等 GC。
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
