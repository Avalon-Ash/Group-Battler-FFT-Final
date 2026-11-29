// ╔══════════════════════════════════════════════════════════╗
// ║  LightingGate — 打光通道的延後載入與開關（ADR 0029）        ║
// ║  職責：打光通道的程式（著色器）不進進入點，這裡只留開關與   ║
// ║        動態載入；RenderPipeline 每幀問 getLightingPass()。 ║
// ║  [ARCH] 回 null＝走原本的 Canvas 2D 直接路徑（關閉、還在    ║
// ║         載入、WebGL2 拿不到）。狀態字串寫在                ║
// ║         window.__LIGHTING__ 供量測工具讀，不影響畫面。     ║
// ║  [ARCH] 開關（ADR 0030）：網址 ?lit=1 開、?lit=0 關，沒寫   ║
// ║         時看 RENDER_QUALITY.LIT_DEFAULT_ON，不分裝置；      ║
// ║         關閉時不載入、不建 GL context，__LIGHTING__ 維持    ║
// ║         undefined。                                        ║
// ║  [ARCH] 載入後不因效能關閉（ADR 0030）：跑不動時由自適應    ║
// ║         品質降解析度，通道留著。這裡不讀品質階層。          ║
// ║  [ARCH] 新渲染器（?r3d=1，ADR 0037）開啟時不載入：光照在    ║
// ║         3D 場景裡算，這條通道沒有世界畫布可處理。          ║
// ╚══════════════════════════════════════════════════════════╝

import { RENDER_QUALITY } from '../../../constants';
import { isRender3DRequested } from '../../render3d/Render3DGate';
import type { LightingPass } from './LightingPass';

let pass: LightingPass | null = null;

/** 'loading'｜'active <顯示卡字串>'｜'unsupported <原因>' */
function report(state: string): void {
    (window as unknown as { __LIGHTING__?: string }).__LIGHTING__ = state;
}

/** 網址 ?lit=1|0 優先；沒寫時看 RENDER_QUALITY.LIT_DEFAULT_ON */
function requested(): boolean {
    if (typeof window === 'undefined' || isRender3DRequested()) return false;
    const v = new URLSearchParams(location.search).get(RENDER_QUALITY.LIT_QUERY_KEY);
    return v === null ? RENDER_QUALITY.LIT_DEFAULT_ON : v !== '0' && v !== 'false';
}

if (requested()) {
    report('loading');
    void import('./LightingPass').then((m) => {
        pass = new m.LightingPass();
        report(`active ${pass.gpu}`);
    }).catch((e: unknown) => report(`unsupported ${String(e)}`));
}

export function getLightingPass(): LightingPass | null {
    return pass;
}
