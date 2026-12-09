/**
 * 新渲染器（?r3d=1）單位不被事件光洗白的檢查（npm run r3d:unit-washout）。
 *
 * 起因（2026-12-09 使用者回報「單位周圍發光過曝」）：事件光（R3D_EVENT_LIGHT）強度到 INTENSITY_MAX，
 * 光源離單位頭頂約一個場景單位，平方反比讓單位直接光衝到平常的幾十倍，整隻洗成白的。
 * 修法是單位材質的直接光照度上限（R3D_UNIT.DIRECT_LIGHT_CAP，保色相、不動底色明暗）。
 *
 * 情境：交付回放 public/replays/deliver-<地形>.json，走到 SCENES 的 tick 後暫停，鏡頭固定在原點 ZOOM，低環境光（預設）。
 * 同一頁、同一凍結幀，用 window.__R3D__.setUnitLightCap 切「沒上限」與「預設上限」各拍一張，只拍 GL 畫布、藏掉畫家橋
 * （量的是單位模型本身；特效貼圖的白另有 r3d:fxtone-check）。
 *
 * 量法：每隻單位的框（腳底點往上 BOX.H、左右各 BOX.HALF_W，CSS 像素）裡，三通道都 > NEAR_WHITE 的像素比例；取各地形最大的那隻。
 * 判定：
 *   1 預設上限：每個地形的最大值 ≤ MAX_WHITE。
 *   P 前提：沒上限時至少一個地形 > MAX_WHITE（探針真的拍到洗白；否則這支檢查無效，獨立報紅）。
 * 輸出：tools/ui-e2e/out/r3d-unit-washout/（每地形兩張 GL 圖與 result.json）。退出碼 1＝任何一項不過。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, 'out', 'r3d-unit-washout');
mkdirSync(out, { recursive: true });

/** 使用者回報的三刻（截圖工具 tools/ui-e2e/out/deliver 用同一組 tick） */
const SCENES = [['VOID', 311], ['DESERT', 397], ['FOREST', 198]];
const ZOOM = 0.8;
const VIEWPORT = { width: 1600, height: 900 };
/** 單位框：HEX_SIZE（48）× ZOOM 的倍數，對應 chibi 單位在這個縮放下的身高與半寬 */
const HEX_PX = 48 * ZOOM;
const BOX = { HALF_W: Math.round(HEX_PX * 0.45), H: Math.round(HEX_PX * 1.6) };
const NEAR_WHITE = 235;
/** 預設上限下單位框的近白比例上限（修後量到的最大值加餘量，數字表見提交訊息） */
const MAX_WHITE = 0.08;
/** 「沒上限」用的照度上限（遠大於任何事件光能給的照度） */
const NO_CAP = 1e6;
const RUN_FRAMES_MAX = 20000;
const SETTLE_FRAMES = 90;
const READY_MS = 90000;

const failures = [];
const { server, port } = await startServer(3460 + Math.floor(Math.random() * 30));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
console.log(`[unit-washout] node pid ${process.pid}`);

const frames = (page, n) => page.evaluate(async (n) => { for (let k = 0; k < n; k++) await new Promise((r) => requestAnimationFrame(r)); }, n);

async function shotGl(page) {
    await page.evaluate(() => {
        const gl = [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2'));
        if (!gl) throw new Error('GL canvas not found');
        gl.setAttribute('data-washout-gl', '');
        const hide = document.createElement('style');
        hide.id = 'washout-gl-only';
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-washout-gl] { visibility: visible !important; }';
        document.head.appendChild(hide);
    });
    await frames(page, 3);
    const buf = await page.screenshot();
    await page.evaluate(() => document.getElementById('washout-gl-only')?.remove());
    return buf;
}

/** 每隻單位框裡的近白比例，回傳最大值與那隻的 id */
async function worstUnit(buf, points) {
    const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let worst = { id: '', ratio: 0 };
    for (const p of points) {
        const x0 = Math.max(0, Math.round(p.x - BOX.HALF_W)), x1 = Math.min(info.width, Math.round(p.x + BOX.HALF_W));
        const y0 = Math.max(0, Math.round(p.y - BOX.H)), y1 = Math.min(info.height, Math.round(p.y));
        let white = 0, n = 0;
        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                const i = (y * info.width + x) * 3;
                n++;
                if (data[i] > NEAR_WHITE && data[i + 1] > NEAR_WHITE && data[i + 2] > NEAR_WHITE) white++;
            }
        }
        const ratio = n ? white / n : 0;
        if (ratio > worst.ratio) worst = { id: p.id, ratio };
    }
    return worst;
}

const rows = [];
try {
    for (const [scene, tick] of SCENES) {
        const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${port}/?r3d=1&${R3D_EXTRAS_OFF}&replay=deliver-${scene.toLowerCase()}.json&mute`);
        await page.waitForFunction(() => !!window.__TACTICAL_ENGINE__?.commands?.replay && typeof window.__R3D__?.setUnitLightCap === 'function', null, { timeout: READY_MS });
        const state = await page.evaluate(async ({ tick, ZOOM, RUN_FRAMES_MAX, SETTLE_FRAMES }) => {
            const e = window.__TACTICAL_ENGINE__;
            const raf = () => new Promise((r) => requestAnimationFrame(r));
            e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
            const hold = () => { const c = e.renderer.camera; c.targetZoom = c.zoom = ZOOM; c.x = c.targetX = 0; c.y = c.targetY = 0; };
            let n = 0;
            while (e.state.time.tick < tick && n++ < RUN_FRAMES_MAX) { await raf(); hold(); }
            e.state.time.timeScale = 0; e.state.time.targetTimeScale = 0;
            for (let k = 0; k < SETTLE_FRAMES; k++) { await raf(); hold(); }
            const { R3D_UNIT } = await import('/constants/render3d.ts');
            window.__R3D__.setBridgeVisible(false);
            return { tick: e.state.time.tick, cap: R3D_UNIT.DIRECT_LIGHT_CAP, points: window.__R3D__.unitPoints() };
        }, { tick, ZOOM, RUN_FRAMES_MAX, SETTLE_FRAMES });
        await page.evaluate((v) => window.__R3D__.setUnitLightCap(v), NO_CAP);
        const noCapBuf = await shotGl(page);
        await page.evaluate((v) => window.__R3D__.setUnitLightCap(v), state.cap);
        const capBuf = await shotGl(page);
        writeFileSync(join(out, `${scene}_nocap.png`), noCapBuf);
        writeFileSync(join(out, `${scene}_cap.png`), capBuf);
        const noCap = await worstUnit(noCapBuf, state.points);
        const cap = await worstUnit(capBuf, state.points);
        rows.push({ scene, tick: state.tick, units: state.points.length, cap: state.cap, noCap, capped: cap, errors: errors.length });
        if (cap.ratio > MAX_WHITE) failures.push(`${scene}: unit ${cap.id} near-white ${cap.ratio.toFixed(3)} > ${MAX_WHITE} with cap ${state.cap}`);
        if (errors.length) failures.push(`${scene}: page errors ${errors.slice(0, 2).join(' | ')}`);
        await ctx.close();
    }
    if (!rows.some((r) => r.noCap.ratio > MAX_WHITE)) failures.push(`PREMISE: no scene washed out without the cap (max ${Math.max(...rows.map((r) => r.noCap.ratio)).toFixed(3)}); the probe did not catch the case`);
} finally {
    await browser.close();
    await server.close();
}

console.log('scene   tick  units  no-cap worst        capped worst');
for (const r of rows) console.log(`${r.scene.padEnd(7)} ${String(r.tick).padEnd(5)} ${String(r.units).padEnd(6)} ${r.noCap.ratio.toFixed(3)} (${r.noCap.id})`.padEnd(42) + ` ${r.capped.ratio.toFixed(3)} (${r.capped.id})`);
writeFileSync(join(out, 'result.json'), JSON.stringify({ MAX_WHITE, NEAR_WHITE, BOX, rows, failures }, null, 2));
if (failures.length) { console.log('FAIL'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
console.log('PASS');
