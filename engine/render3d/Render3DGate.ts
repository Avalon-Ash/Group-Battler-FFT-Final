// ╔══════════════════════════════════════════════════════════╗
// ║  Render3DGate — 新渲染器的開關與延後載入（ADR 0037）       ║
// ║  職責：讀網址 ?r3d=1；要用時動態載入 ./Render3D（three.js  ║
// ║        不進進入點）；保管 GL 畫布的宿主元素。             ║
// ║  上游：engine/renderer.ts（Facade）每幀問 getRender3D()。  ║
// ║  [ARCH] 回 null＝走舊的 RenderPipeline（沒要求，或建立失  ║
// ║         敗）；'pending'＝要求了、還在載入，這幾幀主畫布   ║
// ║         只清空，不畫舊世界。狀態寫在 window.__R3D__ 供    ║
// ║         量測工具讀。沒有 window（node 測試、無頭工具）時  ║
// ║         永遠是沒要求。                                    ║
// ║  [ARCH] 宿主的掛上與拿掉可以重入（React StrictMode 會     ║
// ║         先清理再掛一次）：拿掉時不釋放渲染器。            ║
// ╚══════════════════════════════════════════════════════════╝

import { RENDER_QUALITY } from '../../constants';
import type { Render3D } from './Render3D';
import type { WorldGateReport } from './loading/WorldGate';

let instance: Render3D | 'pending' | null = null;
let host: HTMLElement | null = null;

function readRequest(): boolean {
    if (typeof window === 'undefined') return false;
    const v = new URLSearchParams(location.search).get(RENDER_QUALITY.R3D_QUERY_KEY);
    return v !== null && v !== '0' && v !== 'false';
}

const requested = readRequest();

/** 'loading'｜'unsupported <原因>'；建立成功後由 Render3D 換成它自己的探針物件 */
function report(state: string): void {
    (window as unknown as { __R3D__?: unknown }).__R3D__ = { state };
}

if (requested) {
    instance = 'pending';
    report('loading');
    void import('./Render3D').then((m) => {
        const created = new m.Render3D();
        if (host) created.mount(host);
        instance = created;
    }).catch((e: unknown) => {
        instance = null;
        report(`unsupported ${String(e)}`);
    });
}

/** 網址有沒有要求新渲染器（建立失敗時仍是 true：主畫布已經照它的需要建成透明的） */
export function isRender3DRequested(): boolean {
    return requested;
}

export function getRender3D(): Render3D | 'pending' | null {
    return instance;
}

/**
 * 世界閘門（ADR 0041 第 7 條，L2）：開機流程與量測頁在開展示局或回放之前 await 它。
 * 沒要求新渲染器（或建立失敗）時立刻回 null；要求了就等渲染器建好、必備清單載完（含著色器暖機）或逾時，回報告。
 * 只擋「戰鬥從什麼時候開始」，不碰模擬（ADR 0027）。L0 殼：現在立刻回 null，L2 實作。
 */
export function whenWorldReady(): Promise<WorldGateReport | null> {
    return Promise.resolve(null);
}

/** GL 畫布要放進去的元素（components/GameCanvas 給的）；null＝元素被拿掉 */
export function setRender3DHost(el: HTMLElement | null): void {
    host = el;
    if (el && instance && instance !== 'pending') instance.mount(el);
}
