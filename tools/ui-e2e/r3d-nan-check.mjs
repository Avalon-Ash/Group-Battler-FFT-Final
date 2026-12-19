/**
 * 新渲染器（?r3d=1）的場景緩衝沒有 NaN／Inf 的檢查（npm run r3d:nan-check）。
 *
 * 起因（2026-12-19 使用者回報「沙漠會閃黑」）：岩柱模型的退化三角形讓一個像素的法線變成 NaN，泛光的降採樣把它擴成整塊純黑。
 *
 * 情境：交付回放 public/replays/deliver-<地形>.json，鏡頭每幀平移縮放（壞像素只在三角形剛好蓋到取樣點時出現，要掃很多角度）。
 * 回放打完會停在最後一刻，之後是靜止場景照樣掃鏡頭；兩段的幀數分開印。
 * 判定：每一幀讀 HDR 場景緩衝，非有限值的像素數必須是 0；每個地形至少掃 FRAMES 幀。
 * 選項：--biomes=desert,ice　--frames=3000。退出碼 1＝任何一項不過。
 */
import { chromium } from 'playwright-core';
import { startServer } from './lib/coord-probes.mjs';

const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const BIOMES = arg('biomes', 'desert,forest,ice,magma,void').split(',');
/** 修前沙漠約每 140 幀壞一幀（RTX 4070），3000 幀足夠抓到 */
const FRAMES = Number(arg('frames', 3000));
const VIEWPORT = { width: 2000, height: 993 };
const READY_MS = 120000;

const failures = [];
const { server, port } = await startServer(3560 + Math.floor(Math.random() * 30));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
console.log(`[nan-check] node pid ${process.pid}`);
try {
    for (const biome of BIOMES) {
        const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${port}/?r3d=1&replay=deliver-${biome}.json&mute`);
        await page.waitForFunction(() => !!window.__TACTICAL_ENGINE__?.commands?.replay && window.__R3D__?.frames > 5, null, { timeout: READY_MS });
        const r = await page.evaluate(async ({ FRAMES }) => {
            // 和引擎同一份後製套件：從轉譯後的 Backend.ts 取網址（vite 帶雜湊）
            const source = await (await fetch('/engine/render3d/backend/Backend.ts')).text();
            const { EffectComposer } = await import(source.match(/from\s+"([^"]*postprocessing[^"]*)"/)[1]);
            const engine = window.__TACTICAL_ENGINE__;
            const result = { scanned: 0, moving: 0, badFrames: 0, first: null, biome: '', hdr: window.__R3D__.info().hdr, gpu: window.__R3D__.state };
            const render = EffectComposer.prototype.render;
            let half = new Uint16Array(0);
            let lastTick = -1;
            EffectComposer.prototype.render = function (...args) {
                render.apply(this, args);
                const { width, height } = this.inputBuffer;
                if (half.length !== width * height * 4) half = new Uint16Array(width * height * 4);
                this.getRenderer().readRenderTargetPixels(this.inputBuffer, 0, 0, width, height, half);
                const { tick } = engine.state.time;
                result.scanned++;
                if (tick !== lastTick) result.moving++;
                lastTick = tick;
                // 半浮點的指數位元全 1＝NaN 或 Inf
                const at = half.findIndex((v) => (v & 0x7c00) === 0x7c00);
                if (at < 0) return;
                const { x, y, zoom } = engine.renderer.camera;
                result.badFrames++;
                result.first ??= { tick, camera: { x, y, zoom }, pixel: [(at >> 2) % width, Math.floor((at >> 2) / width)] };
            };
            engine.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
            for (let i = 0; i < FRAMES; i++) {
                const camera = engine.renderer.camera;
                const t = i / 60;
                camera.targetZoom = camera.zoom = 1.05 + 0.45 * Math.sin(t * 0.37);
                camera.targetX = camera.x = 260 * Math.sin(t * 0.23);
                camera.targetY = camera.y = 160 * Math.cos(t * 0.31);
                await new Promise((done) => requestAnimationFrame(done));
            }
            EffectComposer.prototype.render = render;
            result.biome = window.__R3D__.info().biome;
            return result;
        }, { FRAMES });
        console.log(`${r.biome.padEnd(7)} frames ${r.scanned} (battle ${r.moving}, still ${r.scanned - r.moving})  bad ${r.badFrames}${r.first ? `  first ${JSON.stringify(r.first)}` : ''}`);
        if (r.badFrames) failures.push(`${biome}: ${r.badFrames} of ${r.scanned} frames have NaN/Inf pixels in the scene buffer`);
        // 前提：真的掃到那個地形、那麼多幀，而且緩衝是半浮點（8 位元存不了 NaN）
        if (!r.hdr || r.scanned < FRAMES * 0.95 || r.biome !== biome.toUpperCase()) failures.push(`PREMISE ${biome}: hdr ${r.hdr}, scanned ${r.scanned}, biome ${r.biome}`);
        if (errors.length) failures.push(`${biome}: page errors ${errors.slice(0, 2).join(' | ')}`);
        if (biome === BIOMES[BIOMES.length - 1]) console.log(r.gpu);
        await ctx.close();
    }
} finally {
    await browser.close();
    await server.close();
}
if (failures.length) { console.log('FAIL'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
console.log('PASS');
