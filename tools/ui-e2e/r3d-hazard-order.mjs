/**
 * 危害區直出的層序檢查（seams.md 包 1）：同一個 tick、同一個鏡位，危害區「直出」開與關各拍一張，
 * 必須逐像素相同；而且要真的有交錯可驗（火在障礙物前面、火在障礙物後面兩個方向）。
 *
 * 擺法（FOREST、平地、12x8，沒有單位，戰鬥時間不動）：
 *   FIRE_FRONT   一棵樹（OBSTACLE），正前方（螢幕下方）的鄰格是熔岩（FIRE）→ 火在樹前面，火舌要蓋住樹幹。
 *   FIRE_BEHIND  一棵樹，正後方（螢幕上方）的鄰格是熔岩 → 樹在火前面，樹要擋住火舌的下半。
 * 每個畫面各拍（只有 GL 畫布）：
 *   ON      直出開（HazardDirectMode.ON）
 *   OFF     直出關（記錄畫布路徑，舊序＝RenderList 的序；當作標準答案）
 *   NOHAZ   危害區拿掉（只有樹），用來證明火真的畫出來、而且和樹的範圍有重疊
 * 檢查（不過就退出碼 1）：
 *   1. ON 對 OFF：整張畫面差異像素（任一通道差 > DIFF_CHANNEL_MIN）= 0。
 *   2. OFF 對 NOHAZ：FIRE_FRONT、FIRE_BEHIND 的「樹框」（樹腳往上 TREE_BOX_UP × 格距）內差異像素各 > MIN_OVERLAP_PX
 *      （火和樹在螢幕上真的重疊，交錯才有東西可驗）。
 *   3. 頁面沒有錯誤；兩張之間鏡頭沒動。
 * 輸出：docs/plans/render-arch/seams/hazard/（front_on.png、front_off.png、front_nohaz.png、behind_*.png、result.json）。
 * 用法（先 npm run build）：npm run perf:heavy -- --what=r3d-seams -- node tools/ui-e2e/r3d-hazard-order.mjs [--out=<資料夾>]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchBrowser, START_TEXT } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.find((a) => a.startsWith('--out='));
const out = argOut ? resolve(argOut.slice(6)) : resolve(here, '../../docs/plans/render-arch/seams/hazard');
mkdirSync(out, { recursive: true });

const VIEWPORT = { width: 1600, height: 900 };
const MAP = { w: 12, h: 8 };
const SEED = 42;
const BIOME = 'FOREST';
const OBSTACLE_TYPE = 'TREE';
const typeArg = process.argv.find((a) => a.startsWith('--type='));
const HAZARD_TYPE = typeArg ? typeArg.slice(7) : 'FIRE';
/** 鏡頭縮放與兩組擺法在格距上的水平間隔 */
const ZOOM = 2.4;
const COLUMN_SPACING = 3.2;
/** 擺法：名稱、火在樹的哪一側 */
const CELLS = [
    /** rise：火那一格抬高多少（世界像素）。火在前面時抬高，火舌才升到樹幹的範圍、有可驗的重疊；火在後面不抬（抬了會被自己的地塊柱擋掉） */
    { name: 'FIRE_FRONT', side: 'FRONT', rise: 40 },
    { name: 'FIRE_BEHIND', side: 'BACK', rise: 0 },
];
/** 樹框：以樹腳為準，左右各 HALF_W、往上 UP、往下 DOWN（單位：螢幕上的格距） */
const TREE_BOX = { HALF_W: 0.45, UP: 0.9, DOWN: 0.15 };
const DIFF_CHANNEL_MIN = 2;
const MIN_OVERLAP_PX = 30;
const SETTLE_SHOTS_MAX = 8;
const SETTLE_GAP_MS = 150;
/** HazardDirectMode（engine/renderers/bridge/HazardEmit.ts）：ON＝0、OFF＝1 */
const MODE = { ON: 0, OFF: 1 };

const failures = [];
const { server, port } = await startServer(3243);
const browser = await launchBrowser({ headed: false, unthrottled: false });
const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) pageErrors.push(m.text()); });

await page.goto(`http://localhost:${port}/?r3d=1&${R3D_EXTRAS_OFF}&mute&quality=0`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 20000 }).catch(() => {});
await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
await page.getByText(START_TEXT).click();
await page.waitForTimeout(800);
const state = await page.evaluate(() => String(window.__R3D__?.state ?? 'missing'));
if (!state.startsWith('active')) failures.push(`r3d not active: ${state}`);

const setup = await page.evaluate(async ({ MAP, SEED, BIOME, OBSTACLE_TYPE, HAZARD_TYPE, ZOOM, COLUMN_SPACING, CELLS }) => {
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
    for (const t of cache.tileList) e.map.setHeight(`${t.q},${t.r}`, 0);
    for (const key of [...e.map.obstacles.keys()]) {
        const [q, r] = key.split(',').map(Number);
        e.bus.emit('UI_COMMAND', { type: 'REMOVE_OBSTACLE', q, r });
    }
    e.state.spatialHazards.length = 0;
    e.mapVersion++;
    await frame(); await frame();
    cache.ensure(e);
    const tiles = cache.tileList;
    const { HexUtils } = await import('/engine/utils.ts');
    const cx = tiles.reduce((s, t) => s + t.px, 0) / tiles.length;
    const cy = tiles.reduce((s, t) => s + t.py, 0) / tiles.length;
    const spacing = Math.min(...tiles.slice(1).map((o) => Math.hypot(o.px - tiles[0].px, o.py - tiles[0].py)));
    const nearest = (x, y) => tiles.reduce((best, t) => (Math.hypot(t.px - x, t.py - y) < Math.hypot(best.px - x, best.py - y) ? t : best), tiles[0]);
    const neighborOf = (t, side) => {
        const ns = HexUtils.neighbors({ q: t.q, r: t.r }).map((n) => tiles.find((o) => o.q === n.q && o.r === n.r)).filter(Boolean);
        return ns.reduce((best, n) => ((side === 'FRONT' ? n.py > best.py : n.py < best.py) ? n : best), ns[0]);
    };
    const cells = {};
    const hazards = [];
    const count = CELLS.length;
    CELLS.forEach((c, i) => {
        const t = nearest(cx + (i - (count - 1) / 2) * COLUMN_SPACING * spacing, cy);
        const fire = neighborOf(t, c.side);
        e.map.setHeight(`${fire.q},${fire.r}`, c.rise);
        e.bus.emit('UI_COMMAND', { type: 'SET_OBSTACLE', q: t.q, r: t.r, obstacleType: OBSTACLE_TYPE });
        hazards.push({
            id: `order-${c.name}`, type: HAZARD_TYPE, cells: [{ q: fire.q, r: fire.r }], duration: 1e9, sourceId: 'order-probe', team: 0, side: 0,
            color: '#ea580c', power: 0, tickInterval: 1e9, lastTickTime: 0, centerQ: fire.q, centerR: fire.r,
        });
        cells[c.name] = { tree: { q: t.q, r: t.r, px: t.px, py: t.py }, fire: { q: fire.q, r: fire.r } };
    });
    e.mapVersion++;
    window.__ORDER_HAZARDS__ = hazards;
    e.state.spatialHazards.push(...hazards);
    await frame(); await frame();
    const list = Object.values(cells).flatMap((c) => [c.tree, c.fire]);
    const mx = list.reduce((s, t) => s + (t.px ?? 0), 0) / list.filter((t) => t.px !== undefined).length;
    const cam = e.renderer.camera;
    for (let i = 0; i < 6; i++) {
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: mx, y: cy, zoom: ZOOM });
        for (let k = 0; k < 20; k++) await frame();
    }
    // 格距換成螢幕像素：相鄰兩格中心投影的距離
    const a = window.__R3D__.project(tiles[0].px, tiles[0].py, 0);
    const b = window.__R3D__.project(tiles[0].px + spacing, tiles[0].py, 0);
    const result = {};
    for (const [name, c] of Object.entries(cells)) {
        const foot = window.__R3D__.project(c.tree.px, c.tree.py, 0);
        result[name] = { ...c, footScreen: { x: foot.x, y: foot.y } };
    }
    return { cells: result, spacingScreenPx: Math.hypot(b.x - a.x, b.y - a.y), cam: { x: cam.x, y: cam.y, zoom: cam.zoom } };
}, { MAP, SEED, BIOME, OBSTACLE_TYPE, HAZARD_TYPE, ZOOM, COLUMN_SPACING, CELLS });
console.log(`[r3d-hazard-order] setup: ${JSON.stringify(setup)}`);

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

/** 設定直出的模式與危害區有沒有，等畫面穩（連拍兩張相同）後回傳 GL 畫布截圖 */
async function settledShot({ mode, hazards }, tag) {
    await page.evaluate(({ mode, hazards }) => {
        const e = window.__TACTICAL_ENGINE__;
        window.__R3D__.setHazardDirect(mode);
        e.state.spatialHazards.length = 0;
        if (hazards) e.state.spatialHazards.push(...window.__ORDER_HAZARDS__);
    }, { mode, hazards });
    await page.waitForTimeout(250);
    for (let i = 0; i < SETTLE_SHOTS_MAX && !(await sameBuf(await shotGl(), await shotGl())); i++) await page.waitForTimeout(SETTLE_GAP_MS);
    return shotGl(join(out, `${tag}.png`));
}

const camNow = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
const on = await settledShot({ mode: MODE.ON, hazards: true }, 'all_on');
const off = await settledShot({ mode: MODE.OFF, hazards: true }, 'all_off');
const nohaz = await settledShot({ mode: MODE.OFF, hazards: false }, 'all_nohaz');
const camAfter = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
await page.evaluate(() => { window.__R3D__.setHazardDirect(0); window.__TACTICAL_ENGINE__.state.spatialHazards.push(...window.__ORDER_HAZARDS__); });
if (Math.abs(camNow.x - camAfter.x) > 0.01 || Math.abs(camNow.y - camAfter.y) > 0.01 || Math.abs(camNow.zoom - camAfter.zoom) > 0.00001) failures.push(`camera moved between shots: ${JSON.stringify(camNow)} -> ${JSON.stringify(camAfter)}`);

const [rOn, rOff, rNo] = await Promise.all([raw(on), raw(off), raw(nohaz)]);
const W = rOn.info.width;
const H = rOn.info.height;
const ch = rOn.info.channels;
function diffCount(a, b, box) {
    const [x0, y0, x1, y1] = box ?? [0, 0, W - 1, H - 1];
    let n = 0;
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            const i = (y * W + x) * ch;
            if (Math.abs(a.data[i] - b.data[i]) > DIFF_CHANNEL_MIN || Math.abs(a.data[i + 1] - b.data[i + 1]) > DIFF_CHANNEL_MIN || Math.abs(a.data[i + 2] - b.data[i + 2]) > DIFF_CHANNEL_MIN) n++;
        }
    }
    return n;
}
const result = { onVsOffPx: diffCount(rOn, rOff), cells: {} };
if (result.onVsOffPx !== 0) failures.push(`ON vs OFF: ${result.onVsOffPx} differing pixels over the whole frame (must be 0)`);
const sp = setup.spacingScreenPx;
for (const [name, c] of Object.entries(setup.cells)) {
    const box = [
        Math.max(0, Math.floor(c.footScreen.x - TREE_BOX.HALF_W * sp)), Math.max(0, Math.floor(c.footScreen.y - TREE_BOX.UP * sp)),
        Math.min(W - 1, Math.ceil(c.footScreen.x + TREE_BOX.HALF_W * sp)), Math.min(H - 1, Math.ceil(c.footScreen.y + TREE_BOX.DOWN * sp)),
    ];
    const overlap = diffCount(rOff, rNo, box);
    const onOverlap = diffCount(rOn, rNo, box);
    result.cells[name] = { box, offVsNohazInTreeBoxPx: overlap, onVsNohazInTreeBoxPx: onOverlap };
    if (overlap <= MIN_OVERLAP_PX) failures.push(`${name}: fire and tree do not overlap on screen (OFF vs NOHAZ in tree box: ${overlap} px <= ${MIN_OVERLAP_PX}); the scene cannot test ordering`);
}
if (pageErrors.length) failures.push(`page errors: ${pageErrors.slice(0, 2).join(' | ')}`);
writeFileSync(join(out, 'result.json'), JSON.stringify({ at: new Date().toISOString(), setup, result, failures, pageErrors }, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
await server.close();
console.log(failures.length ? `r3d-hazard-order: RED\n  ${failures.join('\n  ')}` : 'r3d-hazard-order: GREEN');
process.exit(failures.length ? 1 : 0);
