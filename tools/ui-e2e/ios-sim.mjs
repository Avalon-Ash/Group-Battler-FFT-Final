// ╔══════════════════════════════════════════════════════════════════╗
// ║  ios-sim — 不用手機的 iPhone 基本驗證（L1.5，MEASUREMENT.md §8） ║
// ║  職責：同一個網址跑兩趟並判定紅綠：                              ║
// ║    A. 限制趟：Chromium 用內顯（弱顯示卡）、CPU 降速、iPhone 的   ║
// ║       視窗大小，注入 lib/ios-constraints-shim.js：數穩態的畫布   ║
// ║       上傳、記貼圖與畫布的記憶體、照裝置設定檔裁剪 WebGL 能力、  ║
// ║       量平均 FPS。                                               ║
// ║    B. 引擎趟：Playwright 的 WebKit（Safari 同引擎）加同一份      ║
// ║       裁剪：有沒有錯誤、有沒有在畫。                             ║
// ║  用法：npm run build 之後                                        ║
// ║    node tools/ui-e2e/ios-sim.mjs --name proto --url "proto3d.html?r=webgl&units=40"
// ║    選項：--seconds 12（量測秒數）、--settle 8（載入等待秒數）、  ║
// ║          --expect fail（自我檢查：預期判紅，判紅才算通過）、     ║
// ║          --dev（開 dev server 而不是 dist/）、--no-webkit        ║
// ║  [ARCH] 這是「已知會出事的型態」的模型，不是 iPhone：綠不保證    ║
// ║  實機沒事，紅幾乎一定有事。門檻在下面的 LIMITS，出處寫在旁邊。   ║
// ║  開瀏覽器量東西要包在 npm run perf:heavy 裡（METHODOLOGY）。     ║
// ╚══════════════════════════════════════════════════════════════════╝

import { createServer, preview } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const MB = 1024 * 1024;

/** iPhone 14 Pro 的 Safari 視窗（CSS 像素）與裝置像素比 */
const DEVICE = { width: 393, height: 695, scale: 3 };

const LIMITS = {
    /** 穩態每幀「畫布 → 貼圖」上傳：規則是 0（ADR 0037）。整段只有零星幾次當成「戰鬥中才第一次用到的圖」，警告不判紅 */
    STEADY_CANVAS_UPLOADS_WARN_TOTAL: 1,
    STEADY_CANVAS_UPLOADS_FAIL_PER_FRAME: 0.05,
    /**
     * 畫家橋的首次上傳（ADR 0039：零件圖第一次被橋用到時，在宣告的載入窗裡上傳一次）。不算上面那條的穩態上傳，
     * 但每一次在 WebKit 上都是一次畫布讀回：每秒超過這個數就警告（實機量過再訂判紅的數字）；
     * 平均每幀到這個數就判紅（那是披著首次上傳的每幀上傳，例如來源畫布每幀換新的）。
     */
    BRIDGE_FIRST_UPLOADS_WARN_PER_SEC: 2,
    BRIDGE_FIRST_UPLOADS_FAIL_PER_FRAME: 0.5,
    /** 自己記帳的貼圖與 renderbuffer 最高值（開案書 §5 過關表：換場峰值 192 MiB） */
    GPU_LEDGER_PEAK_MB: 192,
    /** 存活畫布的像素記憶體。iOS 的 Safari 對所有畫布的總量有上限（歷來 256～384 MB，超過就拿不到 context）；取 384 */
    CANVAS_LEDGER_PEAK_MB: 384,
    /** 內顯在手機畫布尺寸下的平均 FPS（MEASUREMENT.md §3.3 的警戒線；校準點：iPhone 封頂 60 時內顯 45） */
    IGPU_FPS_PASS: 45,
    IGPU_FPS_FAIL: 30,
    /** CPU 降速倍率：A16 單核略慢於這台的 7800X3D，再留發熱降頻的餘裕 */
    CPU_THROTTLE: 2,
};

function parseArgs(argv) {
    const out = { name: 'run', urls: [], seconds: 12, settle: 8, expect: 'pass', dev: false, webkit: true };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--url') out.urls.push(argv[++i]);
        else if (a === '--name') out.name = argv[++i];
        else if (a === '--seconds') out.seconds = Number(argv[++i]);
        else if (a === '--settle') out.settle = Number(argv[++i]);
        else if (a === '--expect') out.expect = argv[++i];
        else if (a === '--dev') out.dev = true;
        else if (a === '--no-webkit') out.webkit = false;
    }
    if (!out.urls.length) {
        console.error('usage: node tools/ui-e2e/ios-sim.mjs --name <名> --url "<頁面與查詢>" [--seconds N] [--settle N] [--expect fail] [--dev] [--no-webkit]');
        process.exit(2);
    }
    return out;
}

const opts = parseArgs(process.argv.slice(2));
const OUT = resolve('tools/ui-e2e/out/ios-sim');
mkdirSync(OUT, { recursive: true });
const shim = readFileSync(resolve(HERE, 'lib/ios-constraints-shim.js'), 'utf8');
const profilePath = resolve(HERE, 'ios-profile.json');
// 還沒在實機擷取時，檔案是只有說明的佔位（webgl2 是 null）：當成沒有設定檔，不裁剪
const loadedProfile = existsSync(profilePath) ? JSON.parse(readFileSync(profilePath, 'utf8')) : null;
const profile = loadedProfile && loadedProfile.webgl2 ? loadedProfile : null;

const server = opts.dev
    ? await createServer({ server: { port: 5191, strictPort: false }, logLevel: 'error' })
    : await preview({ preview: { port: 5192, strictPort: false }, logLevel: 'error' });
if (opts.dev) await server.listen();
const port = opts.dev ? server.config.server.port : server.config.preview.port;
const closeServer = () => (opts.dev ? server.close() : new Promise((r) => server.httpServer.close(r)));

async function openPage(browser, url, withCpuThrottle) {
    const ctx = await browser.newContext({ viewport: { width: DEVICE.width, height: DEVICE.height }, deviceScaleFactor: DEVICE.scale, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 240)));
    await page.addInitScript((cfg) => { window.__IOS_SIM_CONFIG__ = cfg; }, { profile });
    await page.addInitScript(shim);
    if (withCpuThrottle) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: LIMITS.CPU_THROTTLE });
    }
    await page.goto(`http://localhost:${port}/${url}`, { waitUntil: 'load', timeout: 90000 });
    return { ctx, page, errors };
}

const snap = (page) => page.evaluate(() => (window.__IOS_SIM__ ? window.__IOS_SIM__.snapshot() : null));
const mb = (bytes) => Math.round((bytes / MB) * 10) / 10;

/** 限制趟：回傳量到的數字 */
async function limitsPass(url) {
    const browser = await chromium.launch({
        channel: 'msedge',
        headless: true,
        args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_low_power_gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
    });
    try {
        const { ctx, page, errors } = await openPage(browser, url, true);
        await page.waitForTimeout(opts.settle * 1000);
        // 畫家橋累計上傳了幾張來源圖（沒有新渲染器或沒有橋就是 0）
        const bridgeUploads = () => page.evaluate(() => window.__R3D__?.info?.().bridge?.uploads ?? 0);
        const a = await snap(page);
        const bridgeA = await bridgeUploads();
        await page.waitForTimeout(opts.seconds * 1000);
        const b = await snap(page);
        const bridgeB = await bridgeUploads();
        const gpu = await page.evaluate(() => {
            const gl = document.createElement('canvas').getContext('webgl2');
            const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
            return gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no webgl2';
        });
        // 新渲染器的探針（沒有就是 null）：GL 緩衝的尺寸、世界解析度的比例、載了幾種單位模型的圖集
        const r3d = await page.evaluate(() => {
            const i = window.__R3D__?.info?.();
            return i ? { bufferW: i.bufferW, bufferH: i.bufferH, worldScale: i.worldScale ?? null, unitAtlasUploads: i.uploads?.loading ?? null, units: i.units ?? null } : null;
        });
        await page.screenshot({ path: resolve(OUT, `${opts.name}_limits.png`) });
        await ctx.close();
        if (!a || !b) return { errors, missing: true };
        const frames = b.frames - a.frames;
        return {
            errors,
            gpu,
            fps: frames / opts.seconds,
            frames,
            steadyCanvasUploads: b.uploads.canvas - a.uploads.canvas,
            steadyCanvasMB: mb(b.uploads.canvasBytes - a.uploads.canvasBytes),
            bridgeFirstUploads: bridgeB - bridgeA,
            seconds: opts.seconds,
            loadingCanvasUploads: a.uploads.canvas,
            loadingCanvasMB: mb(a.uploads.canvasBytes),
            slowFormatUploads: b.uploads.slowFormat,
            flipYUploads: b.uploads.flipY,
            gpuLedgerMB: mb(b.memory.textureBytes + b.memory.renderbufferBytes),
            // 拆開記：貼圖（單位圖集、之後的零件圖、解析後的場景緩衝）與 renderbuffer（多重取樣的色彩與深度）
            textureMB: mb(b.memory.textureBytes),
            renderbufferMB: mb(b.memory.renderbufferBytes),
            r3d,
            canvasLedgerMB: mb(b.memory.canvasBytes),
            peakMB: mb(b.memory.peakBytes),
            canvases: b.canvases,
            deniedExtensions: b.denied.extensions,
            powerPreferenceHigh: b.denied.powerPreference,
        };
    } finally {
        await browser.close();
    }
}

/** 引擎趟：WebKit 有沒有錯、有沒有在畫 */
async function enginePass(url) {
    const browser = await webkit.launch({ headless: true });
    try {
        const { ctx, page, errors } = await openPage(browser, url, false);
        await page.waitForTimeout((opts.settle + 4) * 1000);
        const s = await snap(page);
        await page.screenshot({ path: resolve(OUT, `${opts.name}_webkit.png`) });
        await ctx.close();
        return { errors, frames: s ? s.frames : 0 };
    } finally {
        await browser.close();
    }
}

function judge(l, e) {
    const checks = [];
    const add = (name, status, detail) => checks.push({ name, status, detail });
    if (l.missing) {
        add('注入', 'FAIL', '頁面上讀不到 __IOS_SIM__');
        return checks;
    }
    add('頁面錯誤（限制趟）', l.errors.length ? 'FAIL' : 'PASS', l.errors.length ? l.errors.slice(0, 3).join(' | ') : '0 筆');
    // 量測期間的畫布上傳＝畫家橋的首次上傳（宣告的）＋其餘（穩態，規則是 0）
    const undeclared = Math.max(0, l.steadyCanvasUploads - l.bridgeFirstUploads);
    const perFrame = l.frames > 0 ? undeclared / l.frames : 0;
    add('穩態畫布上傳', perFrame >= LIMITS.STEADY_CANVAS_UPLOADS_FAIL_PER_FRAME ? 'FAIL' : undeclared >= LIMITS.STEADY_CANVAS_UPLOADS_WARN_TOTAL ? 'WARN' : 'PASS',
        `${undeclared} 次／${l.frames} 幀（每幀 ${perFrame.toFixed(2)} 次）；量測期間畫布上傳共 ${l.steadyCanvasUploads} 次 ${l.steadyCanvasMB} MB，其中畫家橋首次上傳 ${l.bridgeFirstUploads} 次；載入期間 ${l.loadingCanvasUploads} 次 ${l.loadingCanvasMB} MB`);
    const firstPerFrame = l.frames > 0 ? l.bridgeFirstUploads / l.frames : 0;
    const firstPerSec = l.seconds > 0 ? l.bridgeFirstUploads / l.seconds : 0;
    add('畫家橋首次上傳', firstPerFrame >= LIMITS.BRIDGE_FIRST_UPLOADS_FAIL_PER_FRAME ? 'FAIL' : firstPerSec >= LIMITS.BRIDGE_FIRST_UPLOADS_WARN_PER_SEC ? 'WARN' : 'PASS',
        `${l.bridgeFirstUploads} 次／${l.seconds} 秒（每秒 ${firstPerSec.toFixed(1)} 次、每幀 ${firstPerFrame.toFixed(2)} 次；警告線每秒 ${LIMITS.BRIDGE_FIRST_UPLOADS_WARN_PER_SEC}、判紅每幀 ${LIMITS.BRIDGE_FIRST_UPLOADS_FAIL_PER_FRAME}）`);
    add('WebKit 慢路徑（ALPHA／LUMINANCE、flipY 的畫布上傳）', l.slowFormatUploads + l.flipYUploads > 0 ? 'WARN' : 'PASS', `格式 ${l.slowFormatUploads} 次、flipY ${l.flipYUploads} 次`);
    add('貼圖與 renderbuffer 記帳', l.gpuLedgerMB > LIMITS.GPU_LEDGER_PEAK_MB ? 'FAIL' : 'PASS', `${l.gpuLedgerMB} MB（上限 ${LIMITS.GPU_LEDGER_PEAK_MB}）＝貼圖 ${l.textureMB}＋renderbuffer ${l.renderbufferMB}${l.r3d ? `；GL 緩衝 ${l.r3d.bufferW}x${l.r3d.bufferH}（worldScale ${l.r3d.worldScale}）、載入期貼圖上傳 ${l.r3d.unitAtlasUploads} 次` : ''}`);
    add('畫布記帳', l.canvasLedgerMB > LIMITS.CANVAS_LEDGER_PEAK_MB ? 'FAIL' : 'PASS', `${l.canvasLedgerMB} MB、${l.canvases} 張（上限 ${LIMITS.CANVAS_LEDGER_PEAK_MB}）；合計最高 ${l.peakMB} MB`);
    add('內顯平均 FPS（手機畫布、CPU 降速）', l.fps < LIMITS.IGPU_FPS_FAIL ? 'FAIL' : l.fps < LIMITS.IGPU_FPS_PASS ? 'WARN' : 'PASS', `${l.fps.toFixed(1)}（${l.gpu}）`);
    const denied = Object.keys(l.deniedExtensions);
    add('用到設定檔沒有的擴充', denied.length ? 'WARN' : 'PASS', denied.length ? denied.join(', ') : profile ? '沒有' : '沒有裝置設定檔，沒裁剪');
    if (l.powerPreferenceHigh) add('powerPreference: high-performance', 'WARN', `${l.powerPreferenceHigh} 次（WebKit bug 276959）`);
    if (e) {
        add('頁面錯誤（WebKit 引擎）', e.errors.length ? 'FAIL' : 'PASS', e.errors.length ? e.errors.slice(0, 3).join(' | ') : '0 筆');
        add('WebKit 引擎有在畫', e.frames > 0 ? 'PASS' : 'FAIL', `${e.frames} 幀`);
    }
    return checks;
}

let anyFail = false;
const report = { name: opts.name, at: new Date().toISOString(), profile: profile ? profile.userAgent ?? 'ios-profile.json' : null, limits: LIMITS, runs: [] };
try {
    for (const url of opts.urls) {
        const l = await limitsPass(url);
        const e = opts.webkit ? await enginePass(url) : null;
        const checks = judge(l, e);
        report.runs.push({ url, limits: l, webkit: e, checks });
        console.log(`\n== ${url}`);
        for (const c of checks) {
            if (c.status === 'FAIL') anyFail = true;
            console.log(`  [${c.status}] ${c.name}：${c.detail}`);
        }
    }
} finally {
    await closeServer();
}
writeFileSync(resolve(OUT, `${opts.name}.json`), JSON.stringify(report, null, 2));
const expectFail = opts.expect === 'fail';
const ok = expectFail ? anyFail : !anyFail;
console.log(`\nios-sim ${opts.name}: ${anyFail ? '有紅' : '全綠或只有警告'}（預期${expectFail ? '判紅' : '不判紅'}）→ ${ok ? 'OK' : 'NOT OK'}`);
process.exit(ok ? 0 : 1);
