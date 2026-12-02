// ╔══════════════════════════════════════════════════════════╗
// ║  Render3DGate — 新渲染器的開關與延後載入（ADR 0037、0041） ║
// ║  職責：讀網址 ?r3d=1；要用時動態載入 ./Render3D（three.js  ║
// ║        不進進入點）並開關 index.html 的 #boot-loading 讀取 ║
// ║        頁；保管 GL 畫布的宿主元素；提供世界閘門            ║
// ║        whenWorldReady（等 Render3D 建好、預載必備清單與著  ║
// ║        色器暖機完成，同一頁多次呼叫回同一個 Promise）。    ║
// ║  上游：engine/renderer.ts（Facade）每幀問 getRender3D()；  ║
// ║        hooks/useGameApp.ts 與 engine/bench/AutoBench.ts 在 ║
// ║        開展示局或回放前 await whenWorldReady(engine)。     ║
// ║  [ARCH] 回 null＝走舊的 RenderPipeline（沒要求，或建立失  ║
// ║         敗）；'pending'＝要求了、還在載入，這幾幀主畫布   ║
// ║         只清空，不畫舊世界。狀態寫在 window.__R3D__ 供    ║
// ║         量測工具讀。沒有 window（node 測試、無頭工具）時  ║
// ║         永遠是沒要求。                                    ║
// ║  [ARCH] 讀取頁（#boot-loading）只跟同一份 requested 走：  ║
// ║         要求新渲染器時立刻顯示，隨 Render3D.load() 更新進 ║
// ║         度，閘門打開或建立失敗就關掉且不再重開（換場不出現 ║
// ║         ，舊管線全程隱藏）。                               ║
// ║  [ARCH] 宿主的掛上與拿掉可以重入（React StrictMode 會     ║
// ║         先清理再掛一次）：拿掉時不釋放渲染器。            ║
// ╚══════════════════════════════════════════════════════════╝

import { RENDER_QUALITY } from '../../constants';
import type { GameEngine } from '../game';
import type { Render3D } from './Render3D';
import type { WorldGateReport } from './loading/WorldGate';

let instance: Render3D | 'pending' | null = null;
let host: HTMLElement | null = null;
let loadPromise: Promise<Render3D | null> | null = null;
let readyPromise: Promise<WorldGateReport | null> | null = null;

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

let closeLoading: () => void = () => undefined;

if (requested) {
    instance = 'pending';
    report('loading');
    if (typeof document !== 'undefined') {
        const el = document.getElementById('boot-loading');
        if (el) {
            const bar = document.getElementById('boot-bar');
            const num = document.getElementById('boot-num');
            let closed = false;
            let rafId = 0;
            el.setAttribute('data-open', '');
            closeLoading = () => {
                if (closed) return;
                closed = true;
                if (rafId) cancelAnimationFrame(rafId);
                el.removeAttribute('data-open');
            };
            const tick = (): void => {
                if (closed) return;
                const r = instance && instance !== 'pending' ? instance.load() : null;
                if (r) {
                    const pct = r.required > 0 ? Math.min(100, Math.round((r.ready / r.required) * 100)) : 0;
                    if (bar) bar.style.width = `${pct}%`;
                    if (num) num.textContent = r.required > 0 ? `${r.ready} / ${r.required} (${pct}%)` : `${pct}%`;
                    if (r.state === 'open') {
                        closeLoading();
                        return;
                    }
                }
                rafId = requestAnimationFrame(tick);
            };
            rafId = requestAnimationFrame(tick);
        }
    }
    loadPromise = import('./Render3D').then((m) => {
        const created = new m.Render3D();
        if (host) created.mount(host);
        instance = created;
        return created;
    }).catch((e: unknown) => {
        instance = null;
        report(`unsupported ${String(e)}`);
        closeLoading();
        return null;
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
 * 同一頁多次呼叫回同一個 Promise。只擋「戰鬥從什麼時候開始」，不碰模擬（ADR 0027）。
 */
export function whenWorldReady(engine?: GameEngine): Promise<WorldGateReport | null> {
    if (!requested || !loadPromise) return Promise.resolve(null);
    if (!readyPromise) {
        readyPromise = loadPromise
            .then((r3d) => (r3d ? r3d.preload(engine) : null))
            .finally(closeLoading);
    }
    return readyPromise;
}

/** GL 畫布要放進去的元素（components/GameCanvas 給的）；null＝元素被拿掉 */
export function setRender3DHost(el: HTMLElement | null): void {
    host = el;
    if (el && instance && instance !== 'pending') instance.mount(el);
}
