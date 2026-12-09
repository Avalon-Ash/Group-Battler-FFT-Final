// ╔══════════════════════════════════════════════════════════════════╗
// ║  r3d-hazard-check — 危害區直出和記錄畫布的逐筆比對（seams.md 包 1）║
// ║  職責：開 ?r3d=1&hazdirect=check&bench=auto，跑最重的固定回放      ║
// ║    （bench-40-ult）一段時間；check 模式下每個危害格兩條路都跑      ║
// ║    （記錄畫布路徑與直出），逐筆比對來源圖、來源矩形、四邊形、      ║
// ║    不透明度、混合、平面、planeY、段、裁切。不一致（筆數不同、      ║
// ║    欄位對不上、誤差超過容許）或沒比到東西就紅。                    ║
// ║  用法：先 npm run build（工具不 build），再包在 perf:heavy 裡：     ║
// ║    npm run perf:heavy -- --what=r3d-seams -- node tools/ui-e2e/r3d-hazard-check.mjs ║
// ║    選項：--sec=45（量測秒數）、--seed=2（回放組：0=u20、1=u40、2=u40ult）║
// ║  反向驗證：在 HazardEmitter.part 把直出的不透明度暫時乘 0.5、重新   ║
// ║    build，這個工具必須判紅（結果記在 docs/plans/render-arch/seams/hazard/）。║
// ╚══════════════════════════════════════════════════════════════════╝

import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const DEVICE = { width: 393, height: 695, scale: 3 };
const PORT = 5198;
/** 頁面載入後輪詢的間隔（毫秒） */
const POLL_MS = 1000;
/** 至少要比到這麼多個危害格與奧義粒子才算有驗到東西 */
const MIN_HAZARD_OPS = 200;

const argv = process.argv.slice(2);
const num = (name, dflt) => { const a = argv.find((x) => x.startsWith(`--${name}=`)); return a ? Number(a.split('=')[1]) : dflt; };
const SEC = num('sec', 45);
const SEED = num('seed', 2);

if (!existsSync(resolve(ROOT, 'dist/index.html'))) { console.error('dist/ missing: npm run build first'); process.exit(2); }
const OUT = resolve(ROOT, 'tools/ui-e2e/out/hazard-check');
mkdirSync(OUT, { recursive: true });

const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: false }, logLevel: 'error' });
const port = server.config.preview.port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--disable-features=UseGammaContrastRegistrySettings'] });
let result = null;
const errors = [];
try {
    const ctx = await browser.newContext({ viewport: { width: DEVICE.width, height: DEVICE.height }, deviceScaleFactor: DEVICE.scale, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    await page.addInitScript((seed) => { sessionStorage.setItem('tactical.bench', JSON.stringify({ plan: 'auto', index: seed, results: [] })); }, SEED);
    await page.goto(`http://localhost:${port}/?r3d=1&${R3D_EXTRAS_OFF}&hazdirect=check&bench=auto&quality=0&mute&benchWarm=1&benchSec=${SEC + 30}`, { waitUntil: 'load', timeout: 90000 });
    const deadline = Date.now() + (SEC + 60) * 1000;
    const t0 = Date.now();
    let info = null;
    while (Date.now() < deadline) {
        await page.waitForTimeout(POLL_MS);
        info = await page.evaluate(() => (window.__R3D__ && window.__R3D__.info ? window.__R3D__.info() : null)).catch(() => null);
        if (info && Date.now() - t0 > SEC * 1000) break;
    }
    result = info && info.hazardDirect ? { stats: info.hazardDirect.check, mode: info.hazardDirect.mode } : null;
} finally {
    await browser.close();
    await new Promise((r) => server.httpServer.close(r));
}

const failures = [];
if (!result) failures.push('no probe result (r3d not active?)');
else {
    const s = result.stats;
    if (result.mode !== 2) failures.push('check mode is off (HazardDirectMode.CHECK = 2)');
    if (!(s.ops >= MIN_HAZARD_OPS)) failures.push(`only ${s.ops} hazard ops compared (need >= ${MIN_HAZARD_OPS})`);
    if (s.countMismatch > 0) failures.push(`${s.countMismatch} ops with different quad counts`);
    if (s.fieldMismatch > 0) failures.push(`${s.fieldMismatch} quads with mismatching fields`);
}
if (errors.length) failures.push(`page errors: ${errors.slice(0, 2).join(' | ')}`);
writeFileSync(resolve(OUT, 'result.json'), JSON.stringify({ at: new Date().toISOString(), sec: SEC, seed: SEED, result, errors, failures }, null, 2));
console.log(JSON.stringify(result, null, 2));
console.log(failures.length ? `r3d-hazard-check: RED\n  ${failures.join('\n  ')}` : 'r3d-hazard-check: GREEN');
process.exit(failures.length ? 1 : 0);
