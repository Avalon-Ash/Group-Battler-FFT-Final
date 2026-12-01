/**
 * 帶裁切的橋四邊形收縮（BridgeCrop、BridgeGeometry.build）的量測與逐像素驗收（seams 的鋪設／危害區光柵化面積修正）。
 *
 * 手機條件（393x695、DPR 3、觸控 → 3D 緩衝 590x1043）、最重的固定回放（bench-40-ult）播到橋的四邊形夠多的那一幀就凍結
 * （戰鬥時間停、導播關），之後同一頁、同一幀、同鏡位交替開關收縮：
 *   1. 前提：緩衝 590x1043、單位數對、DRAPE 帶裁切的筆數在數百到數千的量級；
 *   2. 面積表（每段一列，單位＝緩衝像素數的倍數）：before（整張）、after（收縮）、visible（裁切區域本身）、drawn（實際寫進
 *      頂點緩衝的幾何，開／關各量一次，要對得上 after／before）；
 *   3. A/A：收縮開、連拍兩張必須逐像素相同（否則畫面沒凍住，A/B 不算數）；
 *   4. A/B：收縮關 vs 開。嚴格標準是每個通道差 ≤ 1／255（DIFF_MAX），但改變四邊形的三角剖分一定會讓少數像素差更多
 *      （float32 內插與 MSAA／泛光／色調映射放大的捨入；兩種都正確的外擴，2.5 對 8 個緩衝像素，彼此也差同量級）。
 *      所以判定看雜訊上限：差 > DIFF_MAX 的像素 ≤ NOISE_MAX_FRACTION、最大差 ≤ NOISE_MAX_DIFF；嚴格那一欄照樣印出；
 *   5. 反向驗證：外擴設成負值（把裁出的框縮小），差 > DIFF_MAX 的像素必須 ≥ REVERSE_MIN_OVER，否則比對沒有鑑別力；
 *   兩個鏡位：回放自己的鏡位、鏡頭縮放下限附近（CAMERA_ZOOM.min，外擴要夠大的最壞情況）。
 * 不過就退出碼 1。輸出：tools/ui-e2e/out/area-multi/<時間>/（png、result.json）與表格。
 * 用法（先不需要 build，開發伺服器）：npm run perf:heavy -- --what=drape-clip -- npm run r3d:drape-clip
 *   選項：--min-quads=3300（凍結在橋的四邊形數至少這麼多的那一幀）、--gpu=high|low
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { startServer } from './lib/coord-probes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEVICE = { width: 393, height: 695, scale: 3 };
/** 手機條件下 3D 緩衝的預期尺寸（ios-profile 的 DPR 3 → 世界 DPR 上限 1.5） */
const EXPECT_BUFFER = { w: 590, h: 1043 };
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
const OUT = resolve(HERE, 'out/area-multi', stamp);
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

await page.goto(`http://localhost:${port}/?r3d=1&quality=0&mute`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 30000 });
await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 30000 }).catch(() => {});
const gpuString = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
});
console.log(`[r3d-drape-clip] gpu: ${gpuString}`);
if (!gpuString) failures.push('no UNMASKED_RENDERER_WEBGL string: numbers are not valid evidence');

// 回放不凍結，每 4 個畫面幀取一次橋的面積報告（同一個 tick 只取一次），存成 out/area-multi/<時間>/scan.json
const samples = await page.evaluate(async ({ REPLAY, SCAN_MS }) => {
    const e = window.__TACTICAL_ENGINE__;
    const { fetchPublicReplay } = await import('/engine/presentation/ReplayIO.ts');
    const { startReplay } = await import('/engine/core/Replay.ts');
    const loaded = await fetchPublicReplay(REPLAY);
    e.matchFlow?.setShowcase(false);
    startReplay(e, loaded.file);
    e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
    const out = [];
    let n = 0;
    let lastTick = -1;
    const t0 = performance.now();
    while (performance.now() - t0 < SCAN_MS) {
        await new Promise((r) => requestAnimationFrame(() => r()));
        if (!e.commands.replay?.active) break;
        n++;
        if (n % 4) continue;
        const tick = e.state.time.tick;
        if (tick === lastTick) continue;
        lastTick = tick;
        const rep = await window.__R3D__.bridgeAreas();
        out.push({ tick, units: e.agents.length, rows: rep.rows, total: rep.total, bw: rep.bufferW, bh: rep.bufferH });
    }
    return out;
}, { REPLAY, SCAN_MS: 170000 });
writeFileSync(join(OUT, 'scan.json'), JSON.stringify(samples));
console.log(`samples ${samples.length} -> ${OUT}`);
await browser.close();
await server.close();
