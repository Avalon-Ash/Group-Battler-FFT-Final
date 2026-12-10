// ╔══════════════════════════════════════════════════════════╗
// ║  Render3DGate — 新渲染器的開關與延後載入（ADR 0037、0041） ║
// ║  職責：讀畫面選項 renderer3d（網址 > 已存 > 預設，ADR      ║
// ║        0049）；要用時動態載入 ./Render3D（three.js          ║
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
// ║  [ARCH] 自動退回 2.5D（ADR 0049）：WebGL2 不可用在載入    ║
// ║         three.js 之前就判定；建立失敗或 context 遺失沒還  ║
// ║         原，記進 sessionStorage 後重載（舊管線的素材在模  ║
// ║         組載入時就依 requested 關掉了，只能重載）。退回不 ║
// ║         改已存設定。                                       ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_FALLBACK } from '../../constants/displayOptions';
import { getDisplayOptions, setRendererState } from '../settings/DisplayOptions';
import { decideRenderer, type R3dFallbackReason } from './RendererChoice';
import type { GameEngine } from '../game';
import type { Render3D } from './Render3D';
import type { WorldGateReport } from './loading/WorldGate';

let instance: Render3D | 'pending' | null = null;
let host: HTMLElement | null = null;
let loadPromise: Promise<Render3D | null> | null = null;
let readyPromise: Promise<WorldGateReport | null> | null = null;

function readSession(key: string): string | null {
    try {
        return window.sessionStorage?.getItem(key) ?? null;
    } catch {
        return null;
    }
}

/** 錯誤訊息加堆疊（Safari 的堆疊不重複訊息），截在 DETAIL_MAX_CHARS */
function describeError(e: unknown): string {
    return `${e} ${(e as Error)?.stack ?? ''}`.slice(0, R3D_FALLBACK.DETAIL_MAX_CHARS);
}

/** 建一個 WebGL2 context 試試，用完立刻釋放 */
function probeWebGL2(): boolean {
    try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return false;
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return true;
    } catch {
        return false;
    }
}

const choice = typeof window === 'undefined'
    ? { use3d: false, fallback: null }
    : decideRenderer({ wants3d: getDisplayOptions().renderer3d, sessionFallback: readSession(R3D_FALLBACK.SESSION_KEY), webgl2: probeWebGL2 });
const requested = choice.use3d;
setRendererState({
    active3d: requested,
    fallback: choice.fallback,
    fallbackDetail: (choice.fallback && readSession(R3D_FALLBACK.DETAIL_KEY)) || null,
});

/** 3D 用不了：記下原因並重載成 2.5D（同一分頁之後都走 2.5D，關掉分頁重開會再試） */
function fallBackTo2D(reason: R3dFallbackReason, detail: string | null = null): void {
    try {
        window.sessionStorage?.setItem(R3D_FALLBACK.SESSION_KEY, reason);
        window.sessionStorage?.setItem(R3D_FALLBACK.DETAIL_KEY, detail ?? '');
    } catch { /* 沒有 sessionStorage：重載後會再試一次，失敗就停在空畫面（和退回前相同） */ }
    location.reload();
}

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
        const created = new m.Render3D(() => fallBackTo2D('context-lost'));
        if (host) created.mount(host);
        instance = created;
        return created;
    }).catch((e: unknown) => {
        instance = null;
        const detail = describeError(e);
        report(`unsupported ${detail}`);
        closeLoading();
        fallBackTo2D('init-failed', detail);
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
