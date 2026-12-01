// ╔══════════════════════════════════════════════════════════════════╗
// ║  r3d-direct-measure — 直接提交實驗的交錯量測                       ║
// ║  職責：同一份固定回放（預設 bench-40-ult）、手機條件（393x695、    ║
// ║    DPR 3、觸控、CPU 降速 2 倍、ios-constraints-shim）、內顯，      ║
// ║    把幾種設定（direct=0 全關、direct=1 全開、direct=hazard 等、    ║
// ║    old＝舊管線 lit=0）交錯跑 reps 輪，量：繪製呼叫中位數、FPS、    ║
// ║    每幀 capture／橋同步／直接提交同步／three 提交毫秒、貼圖加      ║
// ║    renderbuffer 記帳峰值、圖集與事件光統計、穩態畫布上傳。         ║
// ║  用法：先 npm run build，再包在 perf:heavy 裡：                    ║
// ║    npm run perf:heavy -- --what=r3d-direct -- node tools/ui-e2e/r3d-direct-measure.mjs --variants=0,1,old --reps=3 ║
// ║    選項：--sec=30（量測秒數）、--warm=8、--seed=2、--gpu=low|high  ║
// ║  輸出：tools/ui-e2e/out/direct-measure/<時間>.json 與表格。        ║
// ║  [ARCH] 絕對 FPS 會漂（同一個 build 兩天差三成），只在同一趟內比。 ║
// ╚══════════════════════════════════════════════════════════════════╝

import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const MB = 1024 * 1024;
const DEVICE = { width: 393, height: 695, scale: 3 };
/** CPU 降速倍率（同 r3d-bench-gate） */
const CPU_THROTTLE = 2;
const PORT = 5199;
const POLL_MS = 1000;
const SAMPLE_MS = 250;
const SLACK_S = 120;
/** 舊管線的 FPS 由頁面自己收幀間隔；超過這麼久（毫秒）的間隔當成停頓（同 r3d-bench-gate） */
const OLD_HIDDEN_GAP_MS = 1000;
const GPU_FLAGS = ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--disable-features=UseGammaContrastRegistrySettings'];

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const a = argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.split('=')[1] : dflt; };
const VARIANTS = opt('variants', '0,1').split(',');
const REPS = Number(opt('reps', '2'));
const SEC = Number(opt('sec', '30'));
const WARM = Number(opt('warm', '8'));
const SEED = Number(opt('seed', '2'));
const GPU = opt('gpu', 'low');
const EXTRA = opt('extra', '');

if (!existsSync(resolve(ROOT, 'dist/index.html'))) { console.error('dist/ missing: npm run build first'); process.exit(2); }
const shim = readFileSync(resolve(HERE, 'lib/ios-constraints-shim.js'), 'utf8');
const profilePath = resolve(HERE, 'ios-profile.json');
const loaded = existsSync(profilePath) ? JSON.parse(readFileSync(profilePath, 'utf8')) : null;
const profile = loaded && loaded.webgl2 ? loaded : null;
const OUT = resolve(ROOT, 'tools/ui-e2e/out/direct-measure');
mkdirSync(OUT, { recursive: true });

/** 頁面端：記帳峰值、每幀各段耗時、舊管線的幀間隔 */
function pageProbe(cfg) {
    const BENCH_KEY = 'tactical.bench';
    const STASH_KEY = 'measure.stash';
    try {
        if (!sessionStorage.getItem(BENCH_KEY)) sessionStorage.setItem(BENCH_KEY, JSON.stringify({ plan: 'auto', index: cfg.seed, results: [] }));
    } catch { /* 無妨 */ }
    const stash = { peakGpu: 0, peakTexture: 0, peakRenderbuffer: 0, canvasUploadsAtStart: null, canvasUploads: 0, measuring: false, timing: null, direct: null, bridge: null, calls: [] };
    let lastCall = 0;
    const tick = () => {
        try {
            const raw = sessionStorage.getItem(BENCH_KEY);
            const st = raw ? JSON.parse(raw) : null;
            if (st && st.results && st.results.length > 0) return;
            const sim = window.__IOS_SIM__;
            if (sim) {
                const m = sim.memory;
                stash.peakGpu = m.peakGpuBytes;
                stash.peakTexture = m.peakTextureBytes;
                stash.peakRenderbuffer = m.peakRenderbufferBytes;
                stash.canvasUploads = sim.uploads.canvas;
            }
            const R = window.__R3D__;
            const status = document.querySelector('[data-bench-progress]');
            const measuring = !!status && /MEASURING/.test(status.textContent || '');
            if (measuring && !stash.measuring && R && R.resetTiming) {
                stash.measuring = true;
                stash.canvasUploadsAtStart = stash.canvasUploads;
                R.resetTiming();
                stash.calls = [];
            }
            if (!measuring && stash.measuring) stash.measuring = false;
            if (measuring && R && R.info) {
                stash.timing = R.timing();
                const info = R.info();
                stash.direct = info.direct;
                stash.bridge = { quads: info.bridge.quads, runs: info.bridge.runs, uploads: info.bridge.uploads };
                if (performance.now() - lastCall > 1000) { lastCall = performance.now(); stash.calls.push(info.calls); }
            }
            sessionStorage.setItem(STASH_KEY, JSON.stringify(stash));
        } catch { /* 下一次再試 */ }
    };
    setInterval(tick, cfg.sampleMs);
    if (cfg.collectOld) {
        const iv = [];
        const gaps = [];
        let last = 0;
        let t0 = 0;
        let started = 0;
        const loop = (t) => {
            if (!t0 && document.querySelector('[data-bench-progress]')) t0 = t;
            if (t0 && t - t0 >= cfg.warmMs) {
                if (!started) started = t;
                if (last) { const d = t - last; if (d > cfg.hiddenGapMs) gaps.push(d); else iv.push(d); }
                if (t - started >= cfg.measureMs) {
                    const sum = iv.reduce((x, y) => x + y, 0);
                    sessionStorage.setItem('measure.old', JSON.stringify({ frames: iv.length, seconds: sum / 1000 }));
                    return;
                }
            }
            last = t;
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }
}

const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: false }, logLevel: 'error' });
const port = server.config.preview.port;
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };

async function runOne(variant) {
    const rec = { variant, errors: [] };
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...GPU_FLAGS, GPU === 'high' ? '--force_high_performance_gpu' : '--force_low_power_gpu'] });
    try {
        const ctx = await browser.newContext({ viewport: { width: DEVICE.width, height: DEVICE.height }, deviceScaleFactor: DEVICE.scale, hasTouch: true });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => rec.errors.push(String(e).slice(0, 300)));
        await page.addInitScript((cfg) => { window.__IOS_SIM_CONFIG__ = cfg; }, { profile });
        await page.addInitScript(shim);
        await page.addInitScript(pageProbe, { seed: SEED, sampleMs: SAMPLE_MS, collectOld: variant === 'old', warmMs: WARM * 1000, measureMs: SEC * 1000, hiddenGapMs: OLD_HIDDEN_GAP_MS });
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE });
        const query = variant === 'old' ? 'lit=0' : `r3d=1&direct=${variant}`;
        await page.goto(`http://localhost:${port}/?${query}${EXTRA ? `&${EXTRA}` : ''}&bench=auto&quality=0&mute&benchWarm=${WARM}&benchSec=${SEC}`, { waitUntil: 'load', timeout: 90000 });
        rec.gpu = await page.evaluate(() => {
            const gl = document.createElement('canvas').getContext('webgl2');
            const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
            return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        }).catch(() => '');
        const deadline = Date.now() + (WARM + SEC + SLACK_S) * 1000;
        let state = null;
        let old = null;
        while (Date.now() < deadline) {
            await page.waitForTimeout(POLL_MS);
            try {
                if (variant === 'old') {
                    const raw = await page.evaluate(() => sessionStorage.getItem('measure.old'));
                    if (raw) { old = JSON.parse(raw); break; }
                    continue;
                }
                state = await page.evaluate(() => { const raw = sessionStorage.getItem('tactical.bench'); return raw ? JSON.parse(raw) : null; });
            } catch { continue; }
            if (state && state.results && state.results.length >= 1) break;
        }
        if (variant === 'old') {
            if (!old) rec.failed = 'old pipeline did not finish';
            else rec.fps = old.frames / old.seconds;
        } else if (!state || !state.results || !state.results.length) {
            rec.failed = 'replay did not finish';
        } else {
            const b = state.results[0];
            rec.fps = b.stats.frames / b.stats.seconds;
            rec.medianFps = b.stats.medianFps;
            rec.p95Ms = b.stats.p95FrameMs;
            rec.drawCallsMedian = b.drawCalls ? b.drawCalls.median : null;
            rec.drawCallsMax = b.drawCalls ? b.drawCalls.max : null;
            rec.steadyCanvasUploads = b.uploads ? b.uploads.steadyCanvas : null;
            const stash = JSON.parse(await page.evaluate(() => sessionStorage.getItem('measure.stash')).catch(() => 'null') || 'null');
            if (stash) {
                rec.timing = stash.timing;
                rec.gpuLedgerPeakMB = Math.round(stash.peakGpu / MB * 10) / 10;
                rec.textureMB = Math.round(stash.peakTexture / MB * 10) / 10;
                rec.renderbufferMB = Math.round(stash.peakRenderbuffer / MB * 10) / 10;
                rec.canvasUploadsInWindow = stash.canvasUploadsAtStart === null ? null : stash.canvasUploads - stash.canvasUploadsAtStart;
                rec.bridge = stash.bridge;
                rec.direct = stash.direct;
                rec.callsSamples = stash.calls.length ? median(stash.calls) : null;
            }
        }
        await ctx.close();
    } catch (e) {
        rec.failed = `exception: ${String(e).slice(0, 300)}`;
    } finally {
        await browser.close();
    }
    return rec;
}

const runs = [];
try {
    for (let rep = 0; rep < REPS; rep++) {
        for (const v of VARIANTS) {
            const rec = await runOne(v);
            rec.rep = rep;
            runs.push(rec);
            const t = rec.timing;
            console.log(`rep ${rep} ${v.padEnd(6)} fps ${rec.fps ? rec.fps.toFixed(1) : 'n/a'}  calls ${rec.drawCallsMedian ?? '-'}  capture ${t ? t.captureMs.toFixed(2) : '-'}  bridgeSync ${t ? t.bridgeSyncMs.toFixed(2) : '-'}  directSync ${t ? t.directSyncMs.toFixed(2) : '-'}  render ${t ? t.renderMs.toFixed(2) : '-'}  gpuMB ${rec.gpuLedgerPeakMB ?? '-'}  ${rec.failed ?? ''}${rec.errors.length ? ` ERR ${rec.errors[0]}` : ''}`);
        }
    }
} finally {
    await new Promise((r) => server.httpServer.close(r));
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
writeFileSync(resolve(OUT, `${stamp}.json`), JSON.stringify({ at: new Date().toISOString(), opts: { VARIANTS, REPS, SEC, WARM, SEED, GPU, EXTRA }, gpu: runs.find((r) => r.gpu)?.gpu, runs }, null, 2));
console.log(`wrote ${resolve(OUT, `${stamp}.json`)}`);
