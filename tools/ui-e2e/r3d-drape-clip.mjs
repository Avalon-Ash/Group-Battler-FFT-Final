/**
 * 帶裁切的橋四邊形收縮（BridgeCrop、BridgeGeometry.build）的量測與逐像素驗收（seams 的鋪設／危害區光柵化面積修正）。
 *
 * 手機條件（393x695、DPR 3、觸控；3D 緩衝依受限裝置的世界解析度上限縮小）、最重的固定回放（bench-40-ult）播到橋的四邊形夠多的那一幀就凍結
 * （戰鬥時間停、導播關），之後同一頁、同一幀、同鏡位交替開關收縮：
 *   1. 前提：緩衝比主畫布小（受限路徑在作用）、單位數對、DRAPE 帶裁切的筆數在數百到數千的量級；
 *   2. 面積表（每段一列，單位＝緩衝像素數的倍數）：before（整張）、after（收縮）、visible（裁切區域本身）、drawn（實際寫進
 *      頂點緩衝的幾何，開／關各量一次，要對得上 after／before）；
 *   3. A/A：收縮開、連拍兩張必須逐像素相同（否則畫面沒凍住，A/B 不算數）；
 *   4. A/B：收縮關 vs 開。嚴格標準是每個通道差 ≤ 1／255（DIFF_MAX），但改變四邊形的三角剖分一定會讓少數像素差更多
 *      （float32 內插與 MSAA／泛光／色調映射放大的捨入；兩種都正確的外擴，2.5 對 8 個緩衝像素，彼此也差同量級）。
 *      所以判定看雜訊上限：差 > DIFF_MAX 的像素 ≤ NOISE_MAX_FRACTION、最大差 ≤ NOISE_MAX_DIFF；嚴格那一欄照樣印出；
 *   5. 反向驗證：外擴設成負值（把裁出的框縮小），差 > DIFF_MAX 的像素必須 ≥ REVERSE_MIN_OVER，否則比對沒有鑑別力；
 *   兩個鏡位：回放自己的鏡位、鏡頭縮放下限附近（CAMERA_ZOOM.min，外擴要夠大的最壞情況）。
 * 不過就退出碼 1。輸出：tools/ui-e2e/out/drape-clip/<時間>/（png、result.json）與表格。
 * 用法（先不需要 build，開發伺服器）：npm run perf:heavy -- --what=drape-clip -- npm run r3d:drape-clip
 *   選項：--min-quads=3300（凍結在橋的四邊形數至少這麼多的那一幀）、--gpu=high|low
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEVICE = { width: 393, height: 695, scale: 3 };
/** 手機條件下主畫布的裝置像素；受限裝置的 3D 緩衝要比它小（R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED 在作用），尺寸跟著那個常數變，不寫死 */
const MAIN_CANVAS_PX = { w: DEVICE.width * DEVICE.scale, h: DEVICE.height * DEVICE.scale };
const EXPECT_UNITS_MIN = 30;
const DRAPE_CLIPPED_MIN = 100;
/** 逐像素比對：每個通道最多差這麼多（0～255） */
const DIFF_MAX = 1;
/** 雜訊上限：A/B 差 > DIFF_MAX 的像素占全部的比例上限、最大通道差上限（0～255）。實測 8 次、兩個鏡位的最大值 1e-4、72；反向驗證是 0.14 */
const NOISE_MAX_FRACTION = 3e-4;
const NOISE_MAX_DIFF = 96;
/** 反向驗證：差 > DIFF_MAX 的像素至少要有這麼多（實測 ≥ 3e5） */
const REVERSE_MIN_OVER = 10000;
/** 反向驗證：外擴設成這麼多個緩衝像素（負值＝裁出的框縮小） */
const REVERSE_MARGIN_BUFFER_PX = -6;
/** 第二個鏡位的縮放（CAMERA_ZOOM.min 0.4 稍上；外擴換成世界 px 在這裡最大） */
const LOW_ZOOM = 0.45;
const REPLAY = 'bench-40-ult.json';
const FIND_TIMEOUT_MS = 120000;
const SETTLE_FRAMES = 12;
const GPU_FLAGS = ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--disable-features=UseGammaContrastRegistrySettings'];

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const a = argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.split('=')[1] : dflt; };
const MIN_QUADS = Number(opt('min-quads', '3300'));
const GPU = opt('gpu', 'high');
/** 實驗用：把「開」的外擴改成這個值（緩衝像素）；沒給＝R3D_BRIDGE.CROP_MARGIN_BUFFER_PX */
const MARGIN_OVERRIDE = opt('margin', '') === '' ? undefined : Number(opt('margin', ''));

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = resolve(HERE, 'out/drape-clip', stamp);
mkdirSync(OUT, { recursive: true });
const failures = [];
const shim = readFileSync(resolve(HERE, 'lib/ios-constraints-shim.js'), 'utf8');
const profile = (() => { try { const p = JSON.parse(readFileSync(resolve(HERE, 'ios-profile.json'), 'utf8')); return p && p.webgl2 ? p : null; } catch { return null; } })();

const { server, port } = await startServer(3262);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...GPU_FLAGS, GPU === 'high' ? '--force_high_performance_gpu' : '--force_low_power_gpu'] });
const ctx = await browser.newContext({ viewport: { width: DEVICE.width, height: DEVICE.height }, deviceScaleFactor: DEVICE.scale, hasTouch: true });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) pageErrors.push(m.text()); });
await page.addInitScript((cfg) => { window.__IOS_SIM_CONFIG__ = cfg; }, { profile });
await page.addInitScript(shim);

// 天空的雲與島緣的落瀑照畫面時間一直流，凍住的畫面要先關掉它們才比得準
await page.goto(`http://localhost:${port}/?${R3D_EXTRAS_OFF}&quality=0&mute&setdress=0&backdrop=0${opt('query', '').replaceAll(':', '=')}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 30000 });
await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 30000 }).catch(() => {});
const gpuString = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
});
console.log(`[r3d-drape-clip] gpu: ${gpuString}`);
if (!gpuString) failures.push('no UNMASKED_RENDERER_WEBGL string: numbers are not valid evidence');

// 回放播到橋的四邊形夠多就凍結（戰鬥時間停、導播關）
const found = await page.evaluate(async ({ REPLAY, MIN_QUADS, FIND_TIMEOUT_MS }) => {
    const e = window.__TACTICAL_ENGINE__;
    const { fetchPublicReplay } = await import('/engine/presentation/ReplayIO.ts');
    const { startReplay } = await import('/engine/core/Replay.ts');
    const loaded = await fetchPublicReplay(REPLAY);
    e.matchFlow?.setShowcase(false);
    startReplay(e, loaded.file);
    const t0 = performance.now();
    let best = 0;
    for (;;) {
        await new Promise((r) => requestAnimationFrame(() => r()));
        if (!e.commands.replay?.active) { e.matchFlow?.setShowcase(false); startReplay(e, loaded.file); }
        const q = window.__R3D__.info().bridge.quads;
        if (q > best) best = q;
        if (q >= MIN_QUADS) break;
        if (performance.now() - t0 > FIND_TIMEOUT_MS) return { ok: false, best };
    }
    e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
    e.state.time.timeScale = 0;
    e.state.time.targetTimeScale = 0;
    return { ok: true, best, tick: e.state.time.tick, units: e.agents.length };
}, { REPLAY, MIN_QUADS, FIND_TIMEOUT_MS });
console.log(`[r3d-drape-clip] freeze: ${JSON.stringify(found)}`);
if (!found.ok) {
    console.error(`no frame with >= ${MIN_QUADS} bridge quads within the time limit (best ${found.best})`);
    await browser.close(); await server.close(); process.exit(1);
}
if (found.units < EXPECT_UNITS_MIN) failures.push(`units ${found.units} < ${EXPECT_UNITS_MIN}`);

async function settle() {
    await page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(() => r())); }, SETTLE_FRAMES);
}
async function shotGl(path) {
    await page.evaluate(() => {
        // 主畫布旁邊的宿主（components/GameCanvas）
        document.querySelector('canvas + div > canvas').setAttribute('data-r3d-probe', '');
        const hide = document.createElement('style');
        hide.id = 'r3d-probe-hide';
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-r3d-probe] { visibility: visible !important; }';
        document.head.appendChild(hide);
    });
    await page.waitForTimeout(60);
    const buf = await page.screenshot(path ? { path } : {});
    await page.evaluate(() => document.getElementById('r3d-probe-hide')?.remove());
    return buf;
}
const rawOf = (buf) => sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
async function diff(a, b) {
    const [ra, rb] = await Promise.all([rawOf(a), rawOf(b)]);
    if (ra.data.length !== rb.data.length) return { max: 255, over: -1, total: 0 };
    const ch = ra.info.channels;
    const w = ra.info.width;
    let max = 0;
    let over = 0;
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    for (let i = 0; i < ra.data.length; i += ch) {
        let px = 0;
        for (let c = 0; c < 3; c++) px = Math.max(px, Math.abs(ra.data[i + c] - rb.data[i + c]));
        if (px > max) max = px;
        if (px > DIFF_MAX) {
            over++;
            const p = i / ch;
            const x = p % w;
            const y = (p - x) / w;
            if (x < box.x0) box.x0 = x;
            if (x > box.x1) box.x1 = x;
            if (y < box.y0) box.y0 = y;
            if (y > box.y1) box.y1 = y;
        }
    }
    return { max, over, total: ra.data.length / ch, box: over ? box : null };
}
const setCrop = (enabled, margin) => page.evaluate(({ enabled, margin }) => window.__R3D__.setBridgeCrop(enabled, margin), { enabled, margin: margin ?? MARGIN_OVERRIDE });
const areas = () => page.evaluate(() => window.__R3D__.bridgeAreas());
const camera = () => page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });

function printTable(title, rep) {
    const fmt = (v) => v.toFixed(3).padStart(8);
    console.log(`\n${title}  (緩衝 ${rep.bufferW}x${rep.bufferH}；面積單位＝緩衝像素數的倍數)`);
    console.log('segment'.padEnd(14) + 'quads'.padStart(7) + 'clipped'.padStart(9) + '  before   after  visible  drawn');
    for (const r of [...rep.rows, rep.total]) console.log(r.segment.padEnd(14) + String(r.quads).padStart(7) + String(r.clipped).padStart(9) + fmt(r.before) + fmt(r.after) + fmt(r.visible) + fmt(r.drawn));
}

const result = { at: new Date().toISOString(), gpu: gpuString, freeze: found, views: {} };

/** 鏡頭停住：連續兩次讀到相同的位置與縮放 */
async function waitCameraStable() {
    let prev = null;
    for (let i = 0; i < 60; i++) {
        await settle();
        const c = await camera();
        if (prev && prev.x === c.x && prev.y === c.y && prev.zoom === c.zoom) return c;
        prev = c;
    }
    failures.push('camera did not settle');
    return prev;
}

async function runView(name, setup) {
    await setup();
    const cam = await waitCameraStable();
    const view = { camera: cam, unitPoints: await page.evaluate(() => window.__R3D__.unitPoints()) };
    await setCrop(true);
    await settle();
    const onAreas = await areas();
    await setCrop(false);
    await settle();
    const offAreas = await areas();
    view.areasOff = offAreas;
    view.areasOn = onAreas;
    if (!(onAreas.bufferW > 0 && onAreas.bufferH > 0 && onAreas.bufferW < MAIN_CANVAS_PX.w && onAreas.bufferH < MAIN_CANVAS_PX.h)) failures.push(`${name}: buffer ${onAreas.bufferW}x${onAreas.bufferH}, expected a constrained buffer smaller than the main canvas ${MAIN_CANVAS_PX.w}x${MAIN_CANVAS_PX.h}`);
    console.log(`[${name}] buffer ${onAreas.bufferW}x${onAreas.bufferH} (main canvas ${MAIN_CANVAS_PX.w}x${MAIN_CANVAS_PX.h})`);
    const drape = onAreas.rows.find((r) => r.segment === 'DRAPE');
    if (!drape || drape.clipped < DRAPE_CLIPPED_MIN) failures.push(`${name}: DRAPE clipped quads ${drape ? drape.clipped : 0} < ${DRAPE_CLIPPED_MIN} (frozen frame is not a drape-heavy frame)`);
    printTable(`${name}: 收縮關（drawn＝before）`, offAreas);
    printTable(`${name}: 收縮開（drawn＝after）`, onAreas);
    // drawn 要對得上模型
    for (const [label, rep, key] of [['off', offAreas, 'before'], ['on', onAreas, 'after']]) {
        const rel = Math.abs(rep.total.drawn - rep.total[key]) / Math.max(1e-9, rep.total[key]);
        view[`drawnVsModel_${label}`] = rel;
        if (rel > 0.02) failures.push(`${name}: drawn area (${label}) differs from the ${key} model by ${(rel * 100).toFixed(1)} %`);
    }

    // 逐像素
    // 開、關、開：兩張「開」之間隔著一次切換，相同才算畫面凍住（A/A），再拿「關」對「開」（A/B）
    await setCrop(true);
    await settle();
    const on1 = await shotGl(join(OUT, `${name}_on.png`));
    await setCrop(false);
    await settle();
    const off = await shotGl(join(OUT, `${name}_off.png`));
    await setCrop(true);
    await settle();
    const on2 = await shotGl();
    const aa = await diff(on1, on2);
    view.aa = aa;
    if (aa.max > 0) failures.push(`${name}: A/A not identical (max ${aa.max}, ${aa.over} px > ${DIFF_MAX}): frame is not frozen`);
    const ab = await diff(off, on1);
    await setCrop(true, 8);
    await settle();
    const wide = await shotGl(join(OUT, `${name}_wide.png`));
    view.cropVsWide = await diff(on1, wide);
    console.log(`[${name}] crop(2.5) vs crop(8): max ${view.cropVsWide.max}, px over ${DIFF_MAX}: ${view.cropVsWide.over}; wide vs off: ${JSON.stringify((await diff(off, wide)).over)}`);
    await setCrop(true);
    view.ab = ab;
    console.log(`[${name}] A/A max ${aa.max}; A/B(crop off vs on) max ${ab.max}, px over ${DIFF_MAX}: ${ab.over} / ${ab.total}${ab.box ? ` box ${JSON.stringify(ab.box)}` : ''}`);
    view.strictPass = ab.max <= DIFF_MAX;
    if (!view.strictPass) console.log(`[${name}] strict (<= ${DIFF_MAX}/255 everywhere): RED, ${ab.over} px over (${(ab.over / ab.total * 100).toFixed(4)} %)`);
    if (ab.over / ab.total > NOISE_MAX_FRACTION || ab.max > NOISE_MAX_DIFF) failures.push(`${name}: A/B above the noise bound (max ${ab.max} > ${NOISE_MAX_DIFF} or ${ab.over} px > ${NOISE_MAX_FRACTION * 100} %)`);
    await setCrop(true, REVERSE_MARGIN_BUFFER_PX);
    await settle();
    const rev = await shotGl(join(OUT, `${name}_reverse.png`));
    const rv = await diff(off, rev);
    view.reverse = rv;
    console.log(`[${name}] reverse (margin ${REVERSE_MARGIN_BUFFER_PX} buffer px): max ${rv.max}, px over ${DIFF_MAX}: ${rv.over}`);
    if (rv.over < REVERSE_MIN_OVER) failures.push(`${name}: reverse check did not turn red (margin ${REVERSE_MARGIN_BUFFER_PX}: ${rv.over} px < ${REVERSE_MIN_OVER}): the pixel comparison cannot tell a cropped frame apart`);
    await setCrop(true);
    result.views[name] = view;
}

await runView('replay_camera', async () => {
    await page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        const c = e.renderer.camera;
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: c.x, y: c.y, zoom: c.zoom });
    });
});
await runView('low_zoom', async () => {
    await page.evaluate(({ LOW_ZOOM }) => {
        const e = window.__TACTICAL_ENGINE__;
        const c = e.renderer.camera;
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: c.x, y: c.y, zoom: LOW_ZOOM });
    }, { LOW_ZOOM });
    await settle();
});

if (pageErrors.length) failures.push(`page errors: ${pageErrors.slice(0, 2).join(' | ')}`);
result.failures = failures;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 2));
console.log(`\nwrote ${join(OUT, 'result.json')}`);
await browser.close();
await server.close();
console.log(failures.length ? `r3d-drape-clip: RED\n  ${failures.join('\n  ')}` : 'r3d-drape-clip: GREEN');
process.exit(failures.length ? 1 : 0);
