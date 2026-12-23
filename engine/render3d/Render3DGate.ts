// ╔══════════════════════════════════════════════════════════╗
// ║  Render3DGate — 3D 渲染器的延後載入與失敗處理              ║
// ║  （ADR 0037、0041）                                        ║
// ║  職責：動態載入 ./Render3D（three.js 不進               ║
// ║        進入點）、開關 index.html 的 #boot-loading 讀取頁； ║
// ║        保管 GL 畫布的宿主元素；提供世界閘門                ║
// ║        whenWorldReady（等 Render3D 建好、預載必備清單與著  ║
// ║        色器暖機完成，同一頁多次呼叫回同一個 Promise）。    ║
// ║  上游：engine/renderer.ts（Facade）每幀問 getRender3D()；  ║
// ║        hooks/useGameApp.ts 與 engine/bench/AutoBench.ts 在 ║
// ║        開展示局或回放前 await whenWorldReady(engine)，回   ║
// ║        null（3D 開不起來）就不開打。                       ║
// ║  [ARCH] 狀態寫在 window.__R3D__ 供量測工具讀。沒有 window  ║
// ║         （node 測試、無頭工具）時什麼都不載。              ║
// ║  [ARCH] 讀取頁一載入就顯示，隨 Render3D.load() 更新進度，  ║
// ║         閘門打開（正在等 context 還原就等到還原）或換成失  ║
// ║         敗畫面就關掉，之後不再開（換場不出現）。           ║
// ║  [ARCH] 宿主的掛上與拿掉可以重入（React StrictMode 會     ║
// ║         先清理再掛一次）：拿掉時不釋放渲染器。            ║
// ║  [ARCH] 失敗處理（R3D_FAILURE）：沒有 WebGL2 直接顯示失敗  ║
// ║         畫面（index.html 的 #r3d-failure）；建立失敗、     ║
// ║         context 遺失沒還原，這個分頁先自動重載一次，       ║
// ║         RELOAD_COOLDOWN_MS 內再失敗才顯示。index.tsx 的    ║
// ║         分包載不到（vite:preloadError）用同一次額度。      ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_FAILURE } from '../../constants/displayOptions';
import { activeEngine } from '../core/ActiveEngine';
import type { GameEngine } from '../game';
import type { Render3D } from './Render3D';
import type { WorldGateReport } from './loading/WorldGate';

type R3dFailureReason = 'no-webgl2' | 'init-failed' | 'context-lost';

/** 開門前等 context 還原時，隔多久看一次 */
const CONTEXT_POLL_MS = 100;

let instance: Render3D | null = null;
let host: HTMLElement | null = null;
let loadPromise: Promise<Render3D | null> = Promise.resolve(null);
let readyPromise: Promise<WorldGateReport | null> | null = null;
/** 已經判定 3D 開不起來（正要重載，或失敗畫面已經顯示） */
let failed = false;
/** 已經叫瀏覽器重載了，這一頁馬上要換掉 */
let reloading = false;

/** 錯誤訊息加堆疊（Safari 的堆疊不重複訊息），截在 DETAIL_MAX_CHARS */
function describeError(e: unknown): string {
    return `${e} ${(e as Error)?.stack ?? ''}`.slice(0, R3D_FAILURE.DETAIL_MAX_CHARS);
}

/** 建一個 WebGL2 context 試試，用完立刻釋放。約 0.2 秒，所以只在建立失敗後用來分辨原因，不擋在開機路上 */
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

/** 'loading'｜'failed <原因> <訊息>'；建立成功後由 Render3D 換成它自己的探針物件 */
function report(state: string): void {
    (window as unknown as { __R3D__?: unknown }).__R3D__ = { state };
}

/** 記下這次自動重載的時間。回傳能不能重載：冷卻時間內重載過、或 sessionStorage 不能用（記不住就會一直重載）都不行 */
export function claimAutoReload(): boolean {
    try {
        const last = Number(window.sessionStorage.getItem(R3D_FAILURE.SESSION_KEY));
        if (Date.now() - last < R3D_FAILURE.RELOAD_COOLDOWN_MS) return false;
        window.sessionStorage.setItem(R3D_FAILURE.SESSION_KEY, String(Date.now()));
        return true;
    } catch {
        return false;
    }
}

/** 載入的東西壞了：能重載就重載。回傳有沒有在重載 */
export function autoReload(): boolean {
    if (!reloading && claimAutoReload()) {
        reloading = true;
        location.reload();
    }
    return reloading;
}

let closeLoading: () => void = () => undefined;

function fail(reason: R3dFailureReason, detail: string): void {
    failed = true;
    report(`failed ${reason} ${detail}`);
    // 沒有 WebGL2 重載也不會有；其他兩種多半是暫時的（下載中斷、切回 App 時記憶體不夠）
    if (reason !== 'no-webgl2' && autoReload()) return;
    closeLoading();
    // 打到一半才遺失 context：停掉模擬與聲音，不在失敗畫面後面繼續打
    activeEngine.get()?.destroy();
    const panel = document.getElementById('r3d-failure');
    if (!panel) return;
    panel.querySelector('.rf-reason')!.textContent = reason;
    panel.querySelector('.rf-detail')!.textContent = detail;
    panel.setAttribute('data-open', '');
    document.getElementById('root')?.setAttribute('inert', '');
    panel.querySelector('button')!.focus();
}

function initFailed(e: unknown): null {
    if (probeWebGL2()) fail('init-failed', describeError(e));
    else fail('no-webgl2', 'WebGL2 is not available in this browser.');
    return null;
}

function openLoading(): void {
    const el = document.getElementById('boot-loading');
    if (!el) return;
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
        const r = instance?.load();
        if (r) {
            const pct = r.required > 0 ? Math.min(100, Math.round((r.ready / r.required) * 100)) : 0;
            if (bar) bar.style.width = `${pct}%`;
            if (num) num.textContent = r.required > 0 ? `${r.ready} / ${r.required} (${pct}%)` : `${pct}%`;
            if (r.state === 'open' && !instance?.awaitingContext) {
                closeLoading();
                return;
            }
        }
        rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    report('loading');
    openLoading();
    loadPromise = import('./Render3D').then((m) => {
        const created = new m.Render3D(() => fail('context-lost', `not restored within ${R3D_FAILURE.RESTORE_WAIT_MS} ms`));
        if (host) created.mount(host);
        instance = created;
        return created;
    }).catch(initFailed);
}

/** null＝還在載入，或 3D 開不起來 */
export function getRender3D(): Render3D | null {
    return instance;
}

/**
 * 世界閘門（ADR 0041 第 7 條，L2）：開機流程與量測頁在開展示局或回放之前 await 它。
 * 等渲染器建好、必備清單載完（含著色器暖機）或逾時，回報告；3D 開不起來時回 null，呼叫端不要開打。
 * 同一頁多次呼叫回同一個 Promise。只擋「戰鬥從什麼時候開始」，不碰模擬（ADR 0027）。
 */
export function whenWorldReady(engine?: GameEngine): Promise<WorldGateReport | null> {
    readyPromise ??= loadPromise.then((r3d) => (r3d ? r3d.preload(engine) : null)).catch(initFailed).then(async (opened) => {
        // 載入途中遺失 context：等它還原或判定失敗，不在黑畫面後面開打
        while (instance?.awaitingContext && !failed) await new Promise((resolve) => setTimeout(resolve, CONTEXT_POLL_MS));
        if (!opened || failed) return null;
        closeLoading();
        return opened;
    });
    return readyPromise;
}

/** GL 畫布要放進去的元素（components/GameCanvas 給的）；null＝元素被拿掉 */
export function setRender3DHost(el: HTMLElement | null): void {
    host = el;
    if (el) instance?.mount(el);
}
