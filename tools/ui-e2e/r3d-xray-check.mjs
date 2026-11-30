/**
 * 新渲染器（?r3d=1）被擋住的單位的剪影（UnitXray，RenderSpec §15）的檢查：固定的擺法，不靠戰鬥。
 *
 * 擺法（FOREST、平地、12x8，鏡頭對到三隻單位）：
 *   TILE   一隻單位，正前方（螢幕下方）的鄰格抬高成柱子（TILE_RISE_PX，比單位高）→ 單位被地塊柱擋住。
 *   TREE   一隻單位，正前方的鄰格放一棵樹（OBSTACLE，橋的直立四邊形）→ 單位被障礙物擋住。
 *   OPEN   一隻單位，前方一格內沒有任何高地塊與障礙物 → 沒被擋住。
 * 每個擺法在同一個靜止畫面（戰鬥時間不動）拍兩張只有 GL 畫布的圖：剪影開（預設）、關（探針 setXrayVisible(false)）。
 * 檢查（不過就退出碼 1）：
 *   TILE、TREE：單位範圍框內差異像素 > MIN_DIFF_PX，而且差異像素的平均顏色往剪影色（UNIT_SPRITE.silhouetteFill）移動
 *     （開的那張離剪影色比關的那張近，三個通道的平均都不降）。
 *   OPEN：單位範圍框內差異像素 = 0。
 *   另外：頁面沒有錯誤、穩態以畫布為來源的貼圖上傳 0。
 * 輸出：tools/ui-e2e/out/r3d-xray/…；xray_on.png、xray_off.png（合成畫面，同一幀的開與關）在 tools/ui-e2e/out/。
 * 用法：node tools/ui-e2e/r3d-xray-check.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchBrowser, START_TEXT } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const outRoot = join(here, 'out');
const out = join(outRoot, 'r3d-xray');
mkdirSync(out, { recursive: true });

const VIEWPORT = { width: 1600, height: 900 };
const MAP = { w: 12, h: 8 };
const SEED = 42;
const BIOME = 'FOREST';
const UNIT_ROLE = 'WARRIOR';
const UNITS_READY_MS = 20000;
/** 地塊擋住的那一格抬高多少（世界像素）：比單位的頭頂高度（約 59）高出很多 */
const TILE_RISE_PX = 160;
const OBSTACLE_TYPE = 'TREE';
/** 鏡頭縮放與三隻單位在格距上的水平間隔（以最近鄰距離為單位） */
const ZOOM = 1.6;
const COLUMN_SPACING = 2.6;
/** 單位範圍框：以腳底為準，左右各 HALF_W_RATIO × 頭頂高度（螢幕像素）、往上 UP_RATIO × 頭頂高度、往下 DOWN_RATIO × 頭頂高度 */
const BOX = { HALF_W_RATIO: 0.45, UP_RATIO: 1.05, DOWN_RATIO: 0.1 };
/** 差異像素：任一通道差超過這個值才算（過濾編碼雜訊；同一幀 GL 畫面本來就逐像素相同） */
const DIFF_CHANNEL_MIN = 2;
const MIN_DIFF_PX = 30;
/** 平均顏色往剪影色移動：每個通道至少不降（容許誤差） */
const CHANNEL_DROP_EPS = 0.5;
const SETTLE_SHOTS_MAX = 8;
const SETTLE_GAP_MS = 150;

const failures = [];
const { server, port } = await startServer(3241);
const browser = await launchBrowser({ headed: false, unthrottled: false });
const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) pageErrors.push(m.text()); });

await page.goto(`http://localhost:${port}/?r3d=1&mute&quality=0`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 20000 }).catch(() => {});
await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
await page.getByText(START_TEXT).click();
await page.waitForTimeout(800);
const state = await page.evaluate(() => String(window.__R3D__?.state ?? 'missing'));
if (!state.startsWith('active')) failures.push(`r3d not active: ${state}`);

/** 擺好三種局面：回傳每種局面的單位 id 與腳底的畫面位置 */
const setup = await page.evaluate(async ({ MAP, SEED, BIOME, UNIT_ROLE, UNITS_READY_MS, TILE_RISE_PX, OBSTACLE_TYPE, ZOOM, COLUMN_SPACING }) => {
    const e = window.__TACTICAL_ENGINE__;
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    (await import('/engine/math/rng.ts')).seedSetupStream(SEED);
    e.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
    e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: MAP.w, h: MAP.h, layout: 'FLAT', sceneId: BIOME, randomizeScene: false });
    e.bus.emit('UI_COMMAND', { type: 'CLEAR_BOARD', keepScene: true });
    e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
    e.battleTime = 0;
    await frame(); await frame();
    const cache = e.renderer.tactical.gridCache;
    cache.ensure(e);
    // 平地、沒有障礙物
    for (const t of cache.tileList) e.map.setHeight(`${t.q},${t.r}`, 0);
    for (const key of [...e.map.obstacles.keys()]) {
        const [q, r] = key.split(',').map(Number);
        e.bus.emit('UI_COMMAND', { type: 'REMOVE_OBSTACLE', q, r });
    }
    e.mapVersion++;
    await frame(); await frame();
    cache.ensure(e);
    const tiles = cache.tileList;
    const { HexUtils } = await import('/engine/utils.ts');
    const cx = tiles.reduce((s, t) => s + t.px, 0) / tiles.length;
    const cy = tiles.reduce((s, t) => s + t.py, 0) / tiles.length;
    const spacing = Math.min(...tiles.slice(1).map((o) => Math.hypot(o.px - tiles[0].px, o.py - tiles[0].py)));
    const nearest = (x, y) => tiles.reduce((best, t) => (Math.hypot(t.px - x, t.py - y) < Math.hypot(best.px - x, best.py - y) ? t : best), tiles[0]);
    const keyOf = (t) => `${t.q},${t.r}`;
    /** 這一格螢幕正前方（畫面下方）的鄰格：鄰格裡 py 最大的 */
    const frontOf = (t) => {
        const ns = HexUtils.neighbors({ q: t.q, r: t.r }).map((n) => tiles.find((o) => o.q === n.q && o.r === n.r)).filter(Boolean);
        return ns.reduce((best, n) => (n.py > best.py ? n : best), ns[0]);
    };
    const tileCell = nearest(cx - COLUMN_SPACING * spacing, cy);
    const treeCell = nearest(cx, cy);
    const openCell = nearest(cx + COLUMN_SPACING * spacing, cy);
    const riser = frontOf(tileCell);
    e.map.setHeight(keyOf(riser), TILE_RISE_PX);
    const tree = frontOf(treeCell);
    e.bus.emit('UI_COMMAND', { type: 'SET_OBSTACLE', q: tree.q, r: tree.r, obstacleType: OBSTACLE_TYPE });
    e.mapVersion++;
    const cells = { TILE: tileCell, TREE: treeCell, OPEN: openCell };
    for (const [name, t] of Object.entries(cells)) {
        e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: name === 'OPEN' ? 1 : 0, q: t.q, r: t.r, role: UNIT_ROLE, bodyType: 'MALE' });
    }
    const t0 = performance.now();
    for (;;) {
        await frame();
        const u = window.__R3D__.info().units;
        if (u && u.pending === 0 && u.drawn === 3) break;
        if (performance.now() - t0 > UNITS_READY_MS) break;
    }
    // 鏡頭：三個格子的重心，等它停住
    const mx = (tileCell.px + treeCell.px + openCell.px) / 3;
    const my = (tileCell.py + treeCell.py + openCell.py) / 3;
    const cam = e.renderer.camera;
    for (let i = 0; i < 6; i++) {
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: mx, y: my - 40, zoom: ZOOM });
        for (let k = 0; k < 20; k++) await frame();
    }
    const { projectionHeadHeight } = await import('/data/units/appearance/projection.ts');
    const { resolveBodyType } = await import('/data/units/appearance/bodyTypes.ts');
    const agentAt = (t) => e.agents.find((a) => a.q === t.q && a.r === t.r);
    const pts = window.__R3D__.unitPoints();
    const result = {};
    for (const [name, t] of Object.entries(cells)) {
        const agent = agentAt(t);
        const p = pts.find((q) => q.id === agent?.id);
        const headPx = agent ? projectionHeadHeight(resolveBodyType(agent)) : 0;
        // 頭頂高度換成螢幕像素：同一點往上 headPx 世界像素投影的差
        const foot = window.__R3D__.project(agent.px, agent.py, 0);
        const top = window.__R3D__.project(agent.px, agent.py, headPx);
        result[name] = { id: agent?.id ?? null, foot: p ?? null, headScreenPx: foot.y - top.y, q: t.q, r: t.r };
    }
    return { cells: result, cam: { x: cam.x, y: cam.y, zoom: cam.zoom }, units: window.__R3D__.info().units };
}, { MAP, SEED, BIOME, UNIT_ROLE, UNITS_READY_MS, TILE_RISE_PX, OBSTACLE_TYPE, ZOOM, COLUMN_SPACING });
console.log(`[r3d-xray] setup: ${JSON.stringify(setup.cells)} cam ${JSON.stringify(setup.cam)} units ${JSON.stringify(setup.units)}`);
for (const [name, c] of Object.entries(setup.cells)) if (!c.id || !c.foot) failures.push(`${name}: unit not drawn`);

/** 只留 GL 畫布再截圖（2D 疊層與工具列都藏起來） */
async function shotGl(path) {
    await page.evaluate(() => {
        const main = document.querySelector('canvas');
        main.parentElement.querySelectorAll('canvas')[1].setAttribute('data-r3d-probe', '');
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
const raw = (buf) => sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const sameBuf = async (a, b) => { const [ra, rb] = await Promise.all([raw(a), raw(b)]); return Buffer.compare(ra.data, rb.data) === 0; };

/** 開或關剪影，等畫面穩（連拍兩張相同）後回傳 { gl, full } */
async function settledShot(xray, tag) {
    await page.evaluate((v) => window.__R3D__.setXrayVisible(v), xray);
    await page.waitForTimeout(200);
    for (let i = 0; i < SETTLE_SHOTS_MAX && !(await sameBuf(await shotGl(), await shotGl())); i++) await page.waitForTimeout(SETTLE_GAP_MS);
    const gl = await shotGl(join(out, `${tag}_gl.png`));
    const full = await page.screenshot({ path: join(out, `${tag}.png`) });
    const calls = await page.evaluate(() => window.__R3D__.info().calls);
    return { gl, full, calls };
}

const camNow = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
const on = await settledShot(true, 'xray_on');
const off = await settledShot(false, 'xray_off');
const camAfter = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
if (Math.abs(camNow.x - camAfter.x) > 0.01 || Math.abs(camNow.y - camAfter.y) > 0.01 || Math.abs(camNow.zoom - camAfter.zoom) > 0.00001) failures.push(`camera moved between shots: ${JSON.stringify(camNow)} -> ${JSON.stringify(camAfter)}`);
writeFileSync(join(outRoot, 'xray_on.png'), on.full);
writeFileSync(join(outRoot, 'xray_off.png'), off.full);

const [rOn, rOff] = await Promise.all([raw(on.gl), raw(off.gl)]);
const silhouetteFill = await page.evaluate(async () => {
    const { UNIT_SPRITE } = await import('/constants/units.ts');
    const hex = UNIT_SPRITE.silhouetteFill.replace('#', '');
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
});

/** 單位範圍框內：差異像素數、差異像素在開與關兩張裡的平均顏色 */
function measure(c) {
    const head = c.headScreenPx;
    const x0 = Math.max(0, Math.floor(c.foot.x - BOX.HALF_W_RATIO * head)), x1 = Math.min(rOn.info.width - 1, Math.ceil(c.foot.x + BOX.HALF_W_RATIO * head));
    const y0 = Math.max(0, Math.floor(c.foot.y - BOX.UP_RATIO * head)), y1 = Math.min(rOn.info.height - 1, Math.ceil(c.foot.y + BOX.DOWN_RATIO * head));
    let n = 0;
    const sumOn = [0, 0, 0], sumOff = [0, 0, 0];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * rOn.info.width + x) * 3;
        const d = Math.max(Math.abs(rOn.data[i] - rOff.data[i]), Math.abs(rOn.data[i + 1] - rOff.data[i + 1]), Math.abs(rOn.data[i + 2] - rOff.data[i + 2]));
        if (d < DIFF_CHANNEL_MIN) continue;
        n++;
        for (let k = 0; k < 3; k++) { sumOn[k] += rOn.data[i + k]; sumOff[k] += rOff.data[i + k]; }
    }
    const meanOn = sumOn.map((s) => (n ? s / n : 0)), meanOff = sumOff.map((s) => (n ? s / n : 0));
    const distTo = (m) => Math.hypot(m[0] - silhouetteFill[0], m[1] - silhouetteFill[1], m[2] - silhouetteFill[2]);
    const round1 = (v) => Math.round(v * 10) / 10;
    return {
        box: [x0, y0, x1, y1], diffPx: n, meanOn: meanOn.map(round1), meanOff: meanOff.map(round1),
        distOn: round1(distTo(meanOn)), distOff: round1(distTo(meanOff)),
        channelsNotDown: meanOn.every((v, k) => v >= meanOff[k] - CHANNEL_DROP_EPS),
    };
}

const report = { state, setup, silhouetteFill, cases: {}, callsOn: on.calls, callsOff: off.calls };
console.log(`[r3d-xray] draw calls: xray on ${on.calls}, off ${off.calls} (${on.calls - off.calls} extra for ${setup.units.drawn} units)`);
for (const name of ['TILE', 'TREE', 'OPEN']) {
    const c = setup.cells[name];
    if (!c.foot) continue;
    const m = measure(c);
    report.cases[name] = m;
    console.log(`[r3d-xray] ${name}: box ${JSON.stringify(m.box)} diff ${m.diffPx} px, mean on ${JSON.stringify(m.meanOn)} off ${JSON.stringify(m.meanOff)}, distance to silhouette color on ${m.distOn} off ${m.distOff}`);
    if (name === 'OPEN') {
        if (m.diffPx !== 0) failures.push(`OPEN: ${m.diffPx} px differ inside the unit box with the silhouette on vs off (an unblocked unit must not get a silhouette)`);
    } else {
        if (!(m.diffPx > MIN_DIFF_PX)) failures.push(`${name}: only ${m.diffPx} px differ inside the unit box (> ${MIN_DIFF_PX} wanted)`);
        else if (!(m.distOn < m.distOff && m.channelsNotDown)) failures.push(`${name}: changed pixels did not move toward the silhouette color (distance on ${m.distOn} vs off ${m.distOff}, channels not down ${m.channelsNotDown})`);
    }
}

const end = await page.evaluate(() => window.__R3D__.info());
report.uploads = end.uploads;
report.calls = end.calls;
if (end.uploads.steady !== 0) failures.push(`steady uploads ${end.uploads.steady}`);
if (end.uploads.steadyCanvas !== 0) failures.push(`steady canvas uploads ${end.uploads.steadyCanvas}`);
if (pageErrors.length) failures.push(`page errors: ${pageErrors.slice(0, 3).join(' | ')}`);
report.failures = failures;
writeFileSync(join(out, 'r3d-xray.json'), JSON.stringify(report, null, 2));
await browser.close();
await server.close();
console.log(failures.length ? `FAIL: ${failures.join('; ')}` : `PASS: r3d xray -> ${out}`);
process.exit(failures.length ? 1 : 0);
