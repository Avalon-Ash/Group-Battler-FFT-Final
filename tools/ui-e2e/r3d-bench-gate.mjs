// ╔══════════════════════════════════════════════════════════════════╗
// ║  r3d-bench-gate — 新渲染器每一步都跑的固定回放閘門（會紅）       ║
// ║  職責：用 ?r3d=1&bench=auto 把三份固定回放（bench-20、bench-40、 ║
// ║    bench-40-ult）各開一頁跑完，在手機條件下（393x695、DPR 3、    ║
// ║    觸控、CPU 降速 2 倍、ios-constraints-shim 的能力裁剪與記帳）  ║
// ║    量：繪製呼叫、貼圖與 renderbuffer 記帳峰值、穩態畫布上傳、    ║
// ║    context 遺失、頁面錯誤，並對照開案書過關表判紅綠。            ║
// ║  上游：engine/bench/AutoBench（回報每組的 draw call 與上傳）、   ║
// ║    window.__R3D__.info()、lib/ios-constraints-shim.js（記帳）、  ║
// ║    data/bench/benchPlans.ts（三份回放的順序）。                  ║
// ║  用法：先 npm run build（工具自己不 build），再                  ║
// ║    npm run r3d:bench-gate                       三份都跑          ║
// ║    npm run r3d:bench-gate:worst                 只跑 40 隻奧義    ║
// ║    選項：--gpu=high（預設 low＝內顯替身）、--only=u20|u40|       ║
// ║      u40ult、--warm=8、--sec=45（每份量測秒數，要 ≥ 回放長度）、 ║
// ║      --expect fail（自我檢查：預期判紅，判紅才回傳 0）、         ║
// ║      --limit-gpu-mb=N、--limit-calls=N、--limit-fps=N、--limit-ratio=N║
// ║      （只用來驗證「不是永遠    ║
// ║      紅」：覆寫門檻，輸出會醒目標示，不得用來交差）。            ║
// ║  [ARCH] 開瀏覽器量東西，跟 ios-sim 一致：要在 npm run perf:heavy ║
// ║  裡跑（占 HEAVY 鎖）：                                           ║
// ║    npm run perf:heavy -- --what=r3d-bench-gate -- node tools/ui-e2e/r3d-bench-gate.mjs
// ║  [ARCH] 每份回放先量舊管線（lit=0，不帶 r3d）再量新渲染器；FPS    ║
// ║  判：絕對值 ≥ 30（MEASUREMENT.md §3.3）、內顯下限 ≥ 60（ADR 0055）；║
// ║  比值 新÷舊 只印（ADR 0055）。門檻在下面 LIMITS，出處在旁邊； ║
// ║  過關表首次量測後只能收緊，放寬要問使用者。                      ║
// ╚══════════════════════════════════════════════════════════════════╝

import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const MB = 1024 * 1024;

/** iPhone 14 Pro 的 Safari 視窗（CSS 像素）與裝置像素比（同 ios-sim.mjs） */
const DEVICE = { width: 393, height: 695, scale: 3 };
/** CPU 降速倍率（同 ios-sim.mjs：A16 單核略慢於這台的 7800X3D，再留發熱降頻的餘裕） */
const CPU_THROTTLE = 2;

/** 固定回放的順序與單位數（和 data/bench/benchPlans.ts 的 BENCH_PLANS.auto 對照；啟動時讀正本核對） */
const GROUPS = [
    { id: 'u20', seed: 0, units: 20, drawCallLimit: 'U20' },
    { id: 'u40', seed: 1, units: 40, drawCallLimit: 'U40' },
    { id: 'u40ult', seed: 2, units: 40, drawCallLimit: 'U40' },
];

/**
 * 判紅綠的新渲染器那一趟釘這組旗標：門檻（過關表）訂在障礙物真模型（12-07）與地被層（12-09）之前，比照 r3d:shots。
 * 照出貨設定（兩者都開）另跑一趟，繪製次數只印資訊列、不判紅綠（上層主席 12-09 裁定：140 不動、不重訂）。
 */
const JUDGED_PIN = 'cover=0&obst3d=0';

const LIMITS = {
    /** 貼圖加 renderbuffer 記帳的峰值：開案書 docs/plans/render-arch.md §5 過關表「記憶體」列，換場峰值 ≤ 192 MiB（和 ios-sim 的 GPU_LEDGER_PEAK_MB 同值） */
    GPU_LEDGER_PEAK_MB: 192,
    /** 繪製呼叫中位數的警示線（ADR 0052 起不判紅，只印 WARN）：原過關表「20 隻 … draw call ≤ 90」（render-arch.md §5）；MEASUREMENT.md §4 L0 表同值 */
    DRAW_CALLS_MEDIAN: { U20: 90, U40: 140 },
    /** 穩態畫布上傳（引擎探針 steadyCanvas）：ADR 0037、過關表「上傳」列＝0 */
    STEADY_CANVAS_UPLOADS: 0,
    /** 頁面錯誤、context 遺失：過關表「穩定度」列（零非預期的 context 遺失）；頁面錯誤沿用 ios-sim 的 0 */
    PAGE_ERRORS: 0,
    CONTEXT_LOST: 0,
    /** FPS 絕對值判紅線：MEASUREMENT.md §3.3，< 30 停下來查（判紅）；30～45 只印警告 */
    IGPU_FPS_RED_LINE: 30,
    IGPU_FPS_WARN_LINE: 45,
    /**
     * FPS 比值：新渲染器平均 FPS ÷ 舊管線（lit=0）平均 FPS，同一趟、同一張顯示卡量，不得低於這個值（指揮裁定 2026-11-30：新的不得比舊的 lit=0 慢）。
     * 只在內顯（替身）上判；高效能顯示卡上 GPU 不是瓶頸，比值反映 CPU 側，只印不判。現況參考：指揮的 CPU 拆解量測報告（measure-cpu-breakdown，最重回放內顯約 1.44 倍、4070 約 0.83～0.99 倍）。
     */
    FPS_RATIO_MIN: 1.0,
    /**
     * 內顯（替身）上新渲染器平均 FPS 的絕對下限（ADR 0055，使用者 2026-12-10）：美術輪是刻意加像素成本，
     * 判紅看這條；新舊比（FPS_RATIO_MIN）只印不判。手機實機由使用者在合併前看。
     */
    IGPU_FPS_FLOOR: 60,
    /** 量測的穩態畫布上傳若在殼層（shim）看見超過這個次數（扣掉橋的首次上傳後）就印警告；判定只看引擎探針 */
    SHIM_UNDECLARED_UPLOADS_WARN: 0,
};

/** 舊管線基準裡，幀間隔超過這麼久（毫秒）當成停頓不算進 FPS（和 data/bench/benchPlans.ts 的 BENCH_PARAM.HIDDEN_GAP_MS 同值：新渲染器那邊超過它整段重來） */
const OLD_HIDDEN_GAP_MS = 1000;

const DEFAULTS = {
    /** 每份回放暖機秒數（不計入統計）：同上一輪量測用的 8 */
    WARM_S: 8,
    /** 每份回放量測秒數：回放 21～40 秒（MEASUREMENT.md §2.1），45 秒＝至少跑完整份一遍 */
    MEASURE_S: 45,
    /** 一頁從載入到量完的等待上限的額外餘裕（秒，加在暖機＋量測之上；含載入與回放檔下載） */
    SLACK_S: 120,
    /** 輪詢頁面狀態的間隔（毫秒） */
    POLL_MS: 1000,
    /** 預覽伺服器埠（和 ios-sim 的 5192、bench-check 的 5194 錯開） */
    PORT: 5193,
    /** 頁面端取樣間隔（毫秒）：記帳峰值由 shim 逐次更新，這裡只是把結果存進 sessionStorage 躲過換組重新載入 */
    PAGE_SAMPLE_MS: 250,
    /** 內顯替身的 Chromium 旗標（同 ios-sim.mjs）；高效能的換掉 low_power 那一項 */
    GPU_FLAGS_COMMON: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--disable-features=UseGammaContrastRegistrySettings'],
};

/** 檢查 dist 有沒有比原始碼舊：這些路徑底下（含）最新的修改時間不能晚於 dist/index.html */
const SOURCE_PATHS = ['engine', 'components', 'constants', 'constants.ts', 'data', 'hooks', 'styles', 'types', 'types.ts', 'public', 'index.html', 'index.tsx', 'App.tsx', 'index.css', 'skillDatabase.ts', 'vite.config.ts', 'package.json'];
/** dist 比原始碼舊多少毫秒內還當成新的（檔案系統時間解析度） */
const STALE_TOLERANCE_MS = 2000;

function parseArgs(argv) {
    const out = { gpu: 'low', only: null, warm: DEFAULTS.WARM_S, sec: DEFAULTS.MEASURE_S, expect: 'pass', limitGpuMb: null, limitCalls: null, limitFps: null, limitRatio: null, query: '' };
    for (let i = 0; i < argv.length; i++) {
        let a = argv[i];
        let v = null;
        const eq = a.indexOf('=');
        if (a.startsWith('--') && eq > 0) { v = a.slice(eq + 1); a = a.slice(0, eq); }
        const next = () => (v !== null ? v : argv[++i]);
        if (a === '--gpu') out.gpu = next();
        else if (a === '--only') out.only = next();
        else if (a === '--warm') out.warm = Number(next());
        else if (a === '--sec') out.sec = Number(next());
        else if (a === '--expect') out.expect = next();
        else if (a === '--limit-gpu-mb') out.limitGpuMb = Number(next());
        else if (a === '--limit-calls') out.limitCalls = Number(next());
        else if (a === '--limit-fps') out.limitFps = Number(next());
        else if (a === '--limit-ratio') out.limitRatio = Number(next());
        else if (a === '--query') out.query = next();
        else { console.error(`unknown option ${argv[i]}`); process.exit(2); }
    }
    if (!['low', 'high'].includes(out.gpu)) { console.error('--gpu must be low or high'); process.exit(2); }
    if (out.only && !GROUPS.some((g) => g.id === out.only)) { console.error(`--only must be one of ${GROUPS.map((g) => g.id).join(', ')}`); process.exit(2); }
    return out;
}

function newestMtime(path) {
    const abs = resolve(ROOT, path);
    if (!existsSync(abs)) return 0;
    const st = statSync(abs);
    if (!st.isDirectory()) return st.mtimeMs;
    let newest = st.mtimeMs;
    for (const name of readdirSync(abs)) newest = Math.max(newest, newestMtime(resolve(path, name)));
    return newest;
}

function requireFreshDist() {
    const index = resolve(ROOT, 'dist/index.html');
    if (!existsSync(index)) {
        console.error('r3d-bench-gate: dist/ not found. Run `npm run build` first (this tool does not build).');
        process.exit(2);
    }
    const distMs = statSync(index).mtimeMs;
    let newestPath = null;
    let newestMs = 0;
    for (const p of SOURCE_PATHS) {
        const ms = newestMtime(p);
        if (ms > newestMs) { newestMs = ms; newestPath = p; }
    }
    if (newestMs > distMs + STALE_TOLERANCE_MS) {
        console.error(`r3d-bench-gate: dist/ is older than the sources (newest under "${newestPath}", ${new Date(newestMs).toISOString()} > dist ${new Date(distMs).toISOString()}). Run \`npm run build\` first.`);
        process.exit(2);
    }
}

/**
 * 頁面端（每個文件載入前注入）：
 *  1. 第一次載入時把自動量測的進度種成「從第 seed 組開始」，一頁只跑一組（組跑完頁面會重新載入接著跑下一組，工具收到結果就關掉）。
 *  2. 每隔一小段時間把 shim 的記帳峰值與橋的探針存進 sessionStorage（組跑完後頁面會重新載入，變數會沒；
 *     已經有結果之後就不再寫，免得被下一組蓋掉）。
 */
function pageGate(cfg) {
    const BENCH_KEY = 'tactical.bench';
    const STASH_KEY = 'gate.stash';
    try {
        if (!sessionStorage.getItem(BENCH_KEY)) sessionStorage.setItem(BENCH_KEY, JSON.stringify({ plan: 'auto', index: cfg.seed, results: [] }));
    } catch { /* 無妨：工具會發現沒有結果而判紅 */ }
    const stash = { peakTexture: 0, peakRenderbuffer: 0, peakGpu: 0, peakCanvas: 0, peakAll: 0, canvases: 0, shimCanvasUploads: 0, shimCanvasUploadsAtMeasureStart: null, bridgeUploads: 0, bridgeUploadsAtMeasureStart: null, runs: [], quads: [], measuring: false, samples: 0 };
    const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
    let lastRunSampleMs = 0;
    const tick = () => {
        try {
            const raw = sessionStorage.getItem(BENCH_KEY);
            const st = raw ? JSON.parse(raw) : null;
            if (st && st.results && st.results.length > 0) return; // 這一組已經完成，凍結
            const sim = window.__IOS_SIM__;
            if (sim) {
                const m = sim.memory;
                stash.peakTexture = m.peakTextureBytes;
                stash.peakRenderbuffer = m.peakRenderbufferBytes;
                stash.peakGpu = m.peakGpuBytes;
                stash.peakAll = m.peakBytes;
                stash.peakCanvas = Math.max(stash.peakCanvas, m.canvasBytes);
                stash.canvases = sim.canvases;
                stash.shimCanvasUploads = sim.uploads.canvas;
            }
            const info = window.__R3D__ && window.__R3D__.info ? window.__R3D__.info() : null;
            const status = document.querySelector('[data-bench-progress]');
            const measuring = !!status && /MEASURING/.test(status.textContent || '');
            if (info && info.bridge) stash.bridgeUploads = info.bridge.uploads;
            if (measuring && !stash.measuring) {
                stash.measuring = true;
                stash.shimCanvasUploadsAtMeasureStart = stash.shimCanvasUploads;
                stash.bridgeUploadsAtMeasureStart = stash.bridgeUploads;
                stash.runs = [];
                stash.quads = [];
                lastRunSampleMs = 0;
            }
            if (!measuring && stash.measuring) { // 回到暖機（被切走重來）：重新起算
                stash.measuring = false;
            }
            if (measuring && info && info.bridge && performance.now() - lastRunSampleMs >= cfg.runSampleMs) {
                lastRunSampleMs = performance.now();
                stash.runs.push(info.bridge.runs);
                stash.quads.push(info.bridge.quads);
            }
            stash.samples++;
            sessionStorage.setItem(STASH_KEY, JSON.stringify({ ...stash, runsSummary: { median: median(stash.runs), max: stash.runs.length ? Math.max(...stash.runs) : null }, quadsSummary: { median: median(stash.quads), max: stash.quads.length ? Math.max(...stash.quads) : null } }));
        } catch { /* sessionStorage 或探針暫時讀不到：下一次再試 */ }
    };
    setInterval(tick, cfg.sampleMs);
    if (cfg.collect) {
        // 舊管線的基準：AutoBench 在舊管線下遇到每隔十幾秒的數秒停頓（回放重播）會把整段量測重來而永遠量不完，
        // 所以舊管線改由這裡自己收 rAF 幀間隔：自量測面板出現起暖機 warmMs，再收 measureMs；超過 hiddenGapMs 的間隔不算進 FPS，另計次數與時間。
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
                    const sorted = [...iv].sort((a, b) => a - b);
                    const sum = iv.reduce((x, y) => x + y, 0);
                    const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
                    sessionStorage.setItem('gate.old', JSON.stringify({ done: true, frames: iv.length, seconds: sum / 1000, medianMs: pick(0.5), p95Ms: pick(0.95), maxMs: Math.max(...iv, ...gaps), stalls: gaps.length, stallSeconds: gaps.reduce((x, y) => x + y, 0) / 1000, wallSeconds: (t - started) / 1000 }));
                    return;
                }
            }
            last = t;
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }
}

const opts = parseArgs(process.argv.slice(2));
requireFreshDist();

const gpuFlag = opts.gpu === 'high' ? '--force_high_performance_gpu' : '--force_low_power_gpu';
const shim = readFileSync(resolve(HERE, 'lib/ios-constraints-shim.js'), 'utf8');
const profilePath = resolve(HERE, 'ios-profile.json');
const loadedProfile = existsSync(profilePath) ? JSON.parse(readFileSync(profilePath, 'utf8')) : null;
const profile = loadedProfile && loadedProfile.webgl2 ? loadedProfile : null;
const OUT = resolve(ROOT, 'tools/ui-e2e/out/bench-gate');
mkdirSync(OUT, { recursive: true });

/** 門檻（可被 --limit-* 覆寫；覆寫會在輸出標示） */
const effLimits = {
    gpuMb: opts.limitGpuMb ?? LIMITS.GPU_LEDGER_PEAK_MB,
    calls: (g) => opts.limitCalls ?? LIMITS.DRAW_CALLS_MEDIAN[g.drawCallLimit],
    fpsRed: opts.limitFps ?? LIMITS.IGPU_FPS_RED_LINE,
    ratio: opts.limitRatio ?? LIMITS.FPS_RATIO_MIN,
};
const overridden = [opts.limitGpuMb, opts.limitCalls, opts.limitFps, opts.limitRatio].some((v) => v !== null);

const server = await preview({ root: ROOT, preview: { port: DEFAULTS.PORT, strictPort: false }, logLevel: 'error' });
const port = server.config.preview.port;
const closeServer = () => new Promise((r) => server.httpServer.close(r));

// 劇本核對：工具裡的順序要和 benchPlans 一致（用開發伺服器讀 TS 正本太重，直接讀檔比對 id 與單位數）
{
    const src = readFileSync(resolve(ROOT, 'data/bench/benchPlans.ts'), 'utf8');
    for (const g of GROUPS) {
        if (!new RegExp(`id: '${g.id}'[^}]*units: ${g.units}`).test(src)) {
            console.error(`r3d-bench-gate: benchPlans.ts no longer has group ${g.id} with ${g.units} units; update GROUPS in this tool.`);
            await closeServer();
            process.exit(2);
        }
    }
}

const mb = (bytes) => Math.round((bytes / MB) * 10) / 10;

async function runGroup(g, variant) {
    const t0 = Date.now();
    const rec = { variant, group: g.id, units: g.units, gpuMode: opts.gpu, warmS: opts.warm, measureS: opts.sec, at: new Date().toISOString(), errors: [], consoleErrors: [], failed: null };
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...DEFAULTS.GPU_FLAGS_COMMON, gpuFlag] });
    try {
        const ctx = await browser.newContext({ viewport: { width: DEVICE.width, height: DEVICE.height }, deviceScaleFactor: DEVICE.scale, hasTouch: true });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => rec.errors.push(String(e).slice(0, 300)));
        await page.addInitScript((cfg) => { window.__IOS_SIM_CONFIG__ = cfg; }, { profile });
        await page.addInitScript(shim);
        await page.addInitScript(pageGate, { seed: g.seed, sampleMs: DEFAULTS.PAGE_SAMPLE_MS, runSampleMs: 1000, collect: variant === 'old', warmMs: opts.warm * 1000, measureMs: opts.sec * 1000, hiddenGapMs: OLD_HIDDEN_GAP_MS });
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE });
        await page.goto(`http://localhost:${port}/?${variant === 'old' ? 'lit=0' : variant === 'r3d' ? `r3d=1&${JUDGED_PIN}&${R3D_EXTRAS_OFF}` : 'r3d=1'}&bench=auto&quality=0&mute&benchWarm=${opts.warm}&benchSec=${opts.sec}${opts.query ? `&${opts.query}` : ''}`, { waitUntil: 'load', timeout: 90000 });
        rec.gpu = await page.evaluate(() => {
            const gl = document.createElement('canvas').getContext('webgl2');
            const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
            return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        }).catch(() => '');
        const deadline = Date.now() + (opts.warm + opts.sec + DEFAULTS.SLACK_S) * 1000;
        let state = null;
        let oldDone = null;
        while (Date.now() < deadline) {
            await page.waitForTimeout(DEFAULTS.POLL_MS);
            try {
                if (variant === 'old') {
                    const raw = await page.evaluate(() => sessionStorage.getItem('gate.old'));
                    if (raw) { oldDone = JSON.parse(raw); break; }
                    continue;
                }
                state = await page.evaluate(() => {
                    const raw = sessionStorage.getItem('tactical.bench');
                    return raw ? JSON.parse(raw) : null;
                });
            } catch { continue; } // 換組重新載入的瞬間
            if (state && state.results && state.results.length >= 1) break;
        }
        if (variant === 'old') {
            if (!oldDone) rec.failed = 'the old-pipeline baseline did not finish within the time limit';
            else {
                rec.oldStats = oldDone;
                rec.bench = { units: g.units, restarts: 0, drawCalls: null, quads: null, uploads: null, context: null, stats: { frames: oldDone.frames, seconds: oldDone.seconds, medianFps: 1000 / oldDone.medianMs, p95FrameMs: oldDone.p95Ms, maxFrameMs: oldDone.maxMs } };
            }
        } else if (!state || !state.results || state.results.length < 1) {
            rec.failed = `the replay did not finish within the time limit (bench state ${JSON.stringify(state)})`;
        } else {
            rec.bench = state.results[0];
        }
        if (variant === 'r3d' && rec.bench) {
            const stash = await page.evaluate(() => sessionStorage.getItem('gate.stash')).catch(() => null);
            rec.stash = stash ? JSON.parse(stash) : null;
            if (!rec.stash) rec.failed = 'no accounting stash from the page (shim not injected?)';
        }
        await ctx.close();
    } catch (e) {
        rec.failed = `exception: ${String(e).slice(0, 400)}`;
    } finally {
        await browser.close();
    }
    rec.wallS = Math.round((Date.now() - t0) / 1000);
    return rec;
}

/** 把一份原始紀錄變成要印的數字與判定 */
function judge(g, rec, oldRec) {
    const checks = [];
    const add = (name, status, detail) => checks.push({ name, status, detail });
    if (rec.failed) {
        add('replay finished', 'FAIL', rec.failed);
        return { checks, metrics: null };
    }
    const b = rec.bench;
    const s = rec.stash;
    const fps = b.stats.frames / b.stats.seconds;
    const metrics = {
        gpu: rec.gpu,
        units: b.units,
        frames: b.stats.frames,
        seconds: b.stats.seconds,
        fps,
        medianFps: b.stats.medianFps,
        p95FrameMs: b.stats.p95FrameMs,
        maxFrameMs: b.stats.maxFrameMs,
        drawCalls: b.drawCalls,
        triangles: b.triangles,
        bridgeQuads: b.quads,
        bridgeRuns: s.runsSummary,
        textureMB: mb(s.peakTexture),
        renderbufferMB: mb(s.peakRenderbuffer),
        gpuLedgerPeakMB: mb(s.peakGpu),
        canvasLedgerPeakMB: mb(s.peakCanvas),
        canvasesAlive: s.canvases,
        allPeakMB: mb(s.peakAll),
        steadyCanvasUploads: b.uploads ? b.uploads.steadyCanvas : null,
        steadyUploads: b.uploads ? b.uploads.steady : null,
        shimCanvasUploadsDuringMeasure: s.shimCanvasUploadsAtMeasureStart === null ? null : s.shimCanvasUploads - s.shimCanvasUploadsAtMeasureStart,
        bridgeFirstUploadsDuringMeasure: s.bridgeUploadsAtMeasureStart === null ? null : s.bridgeUploads - s.bridgeUploadsAtMeasureStart,
        bridgeFirstUploadsTotal: s.bridgeUploads,
        contextLost: b.context ? b.context.lost : null,
        contextRestored: b.context ? b.context.restored : null,
        pageErrors: rec.errors.length,
        restarts: b.restarts,
    };
    add('GPU string', metrics.gpu && metrics.gpu.length > 0 ? 'PASS' : 'FAIL', metrics.gpu ? metrics.gpu : 'UNMASKED_RENDERER_WEBGL unreadable');
    add('replay finished', metrics.frames > 10 && metrics.seconds >= opts.sec * 0.9 ? 'PASS' : 'FAIL', `${metrics.frames} frames in ${metrics.seconds.toFixed(1)} s, ${metrics.units} units at start, restarts ${metrics.restarts}`);
    if (!b.drawCalls) add('draw calls (median)', 'FAIL', 'no r3d probe samples (renderer not active?)');
    else {
        const limit = effLimits.calls(g);
        // ADR 0052：繪製次數只當警示，判定看每幀（下面的 FPS 紅線與新舊比值）
        add('draw calls (median, warning only)', b.drawCalls.median > limit ? 'WARN' : 'PASS', `median ${b.drawCalls.median}, max ${b.drawCalls.max} (limit median <= ${limit}); bridge quads median ${b.quads ? b.quads.median : 'n/a'} / max ${b.quads ? b.quads.max : 'n/a'}, bridge runs median ${s.runsSummary.median} / max ${s.runsSummary.max}`);
    }
    add('texture + renderbuffer ledger peak', metrics.gpuLedgerPeakMB > effLimits.gpuMb ? 'FAIL' : 'PASS', `${metrics.gpuLedgerPeakMB} MB (limit ${effLimits.gpuMb}) = texture ${metrics.textureMB} (own peak) + renderbuffer ${metrics.renderbufferMB} (own peak; they do not peak together, so the sum of the parts can exceed the total)`);
    add('canvas ledger peak (info)', 'PASS', `${metrics.canvasLedgerPeakMB} MB, ${metrics.canvasesAlive} canvases alive at the end; all categories peak ${metrics.allPeakMB} MB`);
    add('steady canvas uploads', b.uploads === null ? 'FAIL' : b.uploads.steadyCanvas > LIMITS.STEADY_CANVAS_UPLOADS ? 'FAIL' : 'PASS', b.uploads ? `${b.uploads.steadyCanvas} canvas-sourced (limit ${LIMITS.STEADY_CANVAS_UPLOADS}), ${b.uploads.steady} steady uploads of any kind; shim saw ${metrics.shimCanvasUploadsDuringMeasure} canvas uploads in the window; bridge first uploads: ${metrics.bridgeFirstUploadsDuringMeasure} in the window, ${metrics.bridgeFirstUploadsTotal} total` : 'no probe');
    const undeclared = metrics.shimCanvasUploadsDuringMeasure === null ? 0 : Math.max(0, metrics.shimCanvasUploadsDuringMeasure - (metrics.bridgeFirstUploadsDuringMeasure ?? 0));
    if (undeclared > LIMITS.SHIM_UNDECLARED_UPLOADS_WARN) add('shim saw undeclared canvas uploads', 'WARN', `${undeclared} (shim canvas uploads minus bridge first uploads in the measured window; not judged, the engine probe above is)`);
    add('context lost', b.context === null ? 'FAIL' : b.context.lost > LIMITS.CONTEXT_LOST ? 'FAIL' : 'PASS', b.context ? `${b.context.lost} lost, ${b.context.restored} restored in the window` : 'no probe');
    add('page errors', rec.errors.length > LIMITS.PAGE_ERRORS ? 'FAIL' : 'PASS', rec.errors.length ? rec.errors.slice(0, 3).join(' | ') : '0');
    const fmtFps = (m) => `${m.fps.toFixed(1)} avg, median ${m.medianFps.toFixed(1)}, p95 ${m.p95FrameMs.toFixed(1)} ms`;
    add('FPS absolute (judged)', fps < effLimits.fpsRed ? 'FAIL' : fps < LIMITS.IGPU_FPS_WARN_LINE ? 'WARN' : 'PASS', `${fmtFps(metrics)}, max frame ${metrics.maxFrameMs.toFixed(1)} ms (red line < ${effLimits.fpsRed}, warning line < ${LIMITS.IGPU_FPS_WARN_LINE}, MEASUREMENT.md 3.3)`);
    if (opts.gpu === 'low') add('FPS floor (ADR 0055)', fps < LIMITS.IGPU_FPS_FLOOR ? 'FAIL' : 'PASS', `${fps.toFixed(1)} avg (floor >= ${LIMITS.IGPU_FPS_FLOOR} on the low-power GPU)`);
    if (!oldRec || oldRec.failed || !oldRec.bench) {
        add('FPS ratio new/old(lit=0) (info, ADR 0055)', 'INFO', `the old-pipeline baseline run failed: ${oldRec ? oldRec.failed : 'not run'}`);
    } else {
        const ob = oldRec.bench.stats;
        const oldFps = ob.frames / ob.seconds;
        const ratio = fps / oldFps;
        metrics.oldPipeline = { fps: oldFps, medianFps: ob.medianFps, p95FrameMs: ob.p95FrameMs, maxFrameMs: ob.maxFrameMs, frames: ob.frames, seconds: ob.seconds, units: oldRec.bench.units, gpu: oldRec.gpu, pageErrors: oldRec.errors.length };
        metrics.fpsRatio = ratio;
        const judged = opts.gpu === 'low';
        const detail = `new ${fps.toFixed(1)} / old ${oldFps.toFixed(1)} = ${ratio.toFixed(2)}x (limit >= ${effLimits.ratio}); old pipeline lit=0 (gate's own rAF collector, ${oldRec.oldStats.stalls} stalls > ${OLD_HIDDEN_GAP_MS} ms = ${oldRec.oldStats.stallSeconds.toFixed(1)} s dropped from the FPS): ${oldFps.toFixed(1)} avg, median ${ob.medianFps.toFixed(1)}, p95 ${ob.p95FrameMs.toFixed(1)} ms, gpu "${oldRec.gpu}"`;
        add('FPS ratio new/old(lit=0) (info, ADR 0055)', 'INFO', judged ? `${detail}; printed only, not judged (ADR 0055: the FPS floor check is judged instead)` : `${detail}; not judged on --gpu=high: with a fast GPU the ratio measures CPU-side cost`);
    }
    return { checks, metrics };
}

const selected = GROUPS.filter((g) => !opts.only || g.id === opts.only);
const report = { at: new Date().toISOString(), gpuMode: opts.gpu, limits: LIMITS, overridden, effective: { gpuMb: effLimits.gpuMb, calls: GROUPS.map((g) => [g.id, effLimits.calls(g)]) }, runs: [] };
const summary = [];
let anyFail = false;
try {
    if (overridden) console.log(`***** THRESHOLDS OVERRIDDEN (gpu ${effLimits.gpuMb} MB, calls ${opts.limitCalls ?? 'default'}, fps red line ${effLimits.fpsRed}, ratio ${effLimits.ratio}): for the "not always red" self-check only *****`);
    for (const g of selected) {
        let oldRec = await runGroup(g, 'old');
        if (oldRec.failed && !oldRec.bench) { console.log(`[gate] ${g.id} old pipeline: ${oldRec.failed}; retrying once`); oldRec = await runGroup(g, 'old'); }
        let rec = await runGroup(g, 'r3d');
        if (rec.failed && !rec.bench) { console.log(`[gate] ${g.id}: ${rec.failed}; retrying once`); rec = await runGroup(g, 'r3d'); }
        const { checks, metrics } = judge(g, rec, oldRec);
        const shipped = await runGroup(g, 'r3d-shipped');
        const sc = shipped.bench && shipped.bench.drawCalls;
        checks.push({ name: 'draw calls as shipped (info, not judged)', status: 'INFO', detail: sc ? `median ${sc.median}, max ${sc.max} with obstacle models and ground cover on (judged run pins ${JUDGED_PIN})` : `no samples: ${shipped.failed}` });
        const failed = checks.filter((c) => c.status === 'FAIL');
        if (failed.length) anyFail = true;
        console.log(`\n== ${g.id} (${g.units} units, old+new, ${opts.gpu === 'high' ? 'high-performance' : 'low-power'} GPU, warm ${opts.warm} s, measure ${opts.sec} s, ${rec.wallS} s wall; other jobs may have been running on this machine, so absolute FPS is noisy; the ratio is measured in the same run)`);
        for (const c of checks) console.log(`  [${c.status}] ${c.name}: ${c.detail}`);
        summary.push(`${g.id} ${failed.length ? `FAIL (${failed.map((c) => c.name).join('; ')})` : 'PASS'}`);
        const full = { ...rec, oldPipeline: oldRec, metrics, checks, verdict: failed.length ? 'FAIL' : 'PASS' };
        report.runs.push(full);
        writeFileSync(resolve(OUT, `${g.id}_${opts.gpu}.json`), JSON.stringify(full, null, 2));
    }
} finally {
    await closeServer();
}
writeFileSync(resolve(OUT, `summary_${opts.gpu}.json`), JSON.stringify(report, null, 2));
console.log(`\nSummary: ${summary.join(' | ')}`);
const expectFail = opts.expect === 'fail';
const ok = expectFail ? anyFail : !anyFail;
console.log(`r3d-bench-gate: ${anyFail ? 'RED' : 'GREEN'} (expected ${expectFail ? 'red' : 'green'}) -> ${ok ? 'OK' : 'NOT OK'}`);
process.exit(ok ? 0 : 1);
