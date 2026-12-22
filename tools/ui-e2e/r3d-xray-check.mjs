/**
 * 新渲染器（?r3d=1）被擋住的單位的剪影（UnitXray）與障礙物局部淡出（RevealZones）的檢查：固定的擺法，不靠戰鬥。
 *
 * 擺法（FOREST、平地、12x8，鏡頭對到六隻單位，由左到右）：
 *   TILE_BLUE、TILE_RED   一隻單位，正前方（螢幕下方）的鄰格抬高成柱子（TILE_RISE_PX，比單位高）→ 被地塊柱擋住。
 *   TREE_BLUE、TREE_RED   一隻單位，正前方的鄰格放一棵樹（OBSTACLE，橋的直立四邊形）→ 被障礙物擋住。
 *   BEHIND                一隻單位，正後方的鄰格放一棵樹 → 樹在單位後面，沒擋到單位。
 *   OPEN                  一隻單位，前方一格內沒有任何高地塊與障礙物 → 沒被擋住。
 * 同一個靜止畫面（戰鬥時間不動）拍只有 GL 畫布的圖：
 *   ON   剪影開、淡出開（預設）          OFF   剪影關、淡出開
 *   NOFADE 剪影開、淡出關（探針 setRevealVisible(false)）
 *   UNITS 橋整層關（探針 setBridgeVisible(false)）：只有地塊與單位，當作「單位本來長怎樣」。
 * 檢查（不過就退出碼 1；--before 只跑剪影的舊檢查，用來在改動前拍「現況」圖）：
 *   剪影（ON 對 OFF）：
 *     TILE_*、TREE_*：單位範圍框內差異像素 > MIN_DIFF_PX，差異像素的平均顏色往剪影色（UNIT_SPRITE.silhouetteFill，白）移動
 *       （開的那張離白色比關的那張近，三個通道的平均都不降）。
 *     OPEN、BEHIND：單位範圍框內差異像素 = 0。
 *   陣營色（同一組差異像素）：用 R3D_UNIT.XRAY_ALPHA 把剪影色還原（on = off × (1 − a) + c × a），
 *     藍方的 B − R > TINT_GAP、紅方的 R − B > TINT_GAP；同一種遮擋下紅藍兩色的色相差 >= TINT_HUE_DIFF_MIN 度。
 *   淡出（ON 對 NOFADE）：
 *     TREE_*：單位頭肩框內，「和 UNITS 同色」的像素在淡出開時比關時多（增加 >= MIN_REVEAL_PX）。
 *     淡出開與關的整張畫面差異像素：TREE_* 的範圍框以外 = 0（含 TILE_*、BEHIND、OPEN，沒擋到單位的障礙物也在內）。
 *   另外：頁面沒有錯誤、穩態以畫布為來源的貼圖上傳 0、繪製呼叫數（calls）淡出開 = 關（淡出不多一次繪製）。
 * 輸出：tools/ui-e2e/out/r3d-xray/…；xray_on.png、xray_off.png（合成畫面，同一幀的開與關）在 tools/ui-e2e/out/。
 * 用法：node tools/ui-e2e/r3d-xray-check.mjs [--before]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchBrowser, START_TEXT } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const outRoot = join(here, 'out');
const out = join(outRoot, 'r3d-xray');
mkdirSync(out, { recursive: true });
const BEFORE_ONLY = process.argv.includes('--before');

const VIEWPORT = { width: 1600, height: 900 };
const MAP = { w: 12, h: 8 };
const SEED = 42;
const BIOME = 'FOREST';
const UNIT_ROLE = 'WARRIOR';
const UNITS_READY_MS = 20000;
/** 地塊擋住的那一格抬高多少（世界像素）：比單位的頭頂高度（約 59）高出很多 */
const TILE_RISE_PX = 160;
const OBSTACLE_TYPE = 'TREE';
/** 鏡頭縮放與六隻單位在格距上的水平間隔（以最近鄰距離為單位） */
const ZOOM = 1.45;
const COLUMN_SPACING = 1.9;
/** 擺法：名稱、陣營（0＝藍、1＝紅，engine/types/Enums 的 Team）、擋住的東西、擋在哪一側 */
const CELLS = [
    { name: 'TILE_BLUE', team: 0, block: 'TILE', side: 'FRONT' },
    { name: 'TILE_RED', team: 1, block: 'TILE', side: 'FRONT' },
    { name: 'TREE_BLUE', team: 0, block: 'TREE', side: 'FRONT' },
    { name: 'TREE_RED', team: 1, block: 'TREE', side: 'FRONT' },
    { name: 'BEHIND', team: 0, block: 'TREE', side: 'BACK' },
    { name: 'OPEN', team: 1, block: null, side: null },
];
/** 單位範圍框：以腳底為準，左右各 HALF_W_RATIO × 頭頂高度（螢幕像素）、往上 UP_RATIO × 頭頂高度、往下 DOWN_RATIO × 頭頂高度 */
const BOX = { HALF_W_RATIO: 0.45, UP_RATIO: 1.05, DOWN_RATIO: 0.1 };
/** 頭肩框：同樣以腳底為準，上緣＝UP_RATIO、下緣＝往上 HEAD_LOW_RATIO × 頭頂高度（只取上半身） */
const HEAD_BOX = { HALF_W_RATIO: 0.45, UP_RATIO: 1.05, LOW_RATIO: 0.45 };
/** 淡出的整張畫面比對要排除的範圍（TREE_* 單位周圍）：左右各 HALF_W_RATIO、上 UP_RATIO、下 DOWN_RATIO × 頭頂高度 */
const FADE_EXCLUDE = { HALF_W_RATIO: 1.1, UP_RATIO: 1.8, DOWN_RATIO: 0.3 };
/** 差異像素：任一通道差超過這個值才算（過濾編碼雜訊；同一幀 GL 畫面本來就逐像素相同） */
const DIFF_CHANNEL_MIN = 2;
const MIN_DIFF_PX = 30;
/** 平均顏色往剪影色移動：每個通道至少不降（容許誤差） */
const CHANNEL_DROP_EPS = 0.5;
/** 還原出的剪影色：藍方 B − R、紅方 R − B 至少這麼大（0～255）；紅藍的色相差至少這麼多度 */
const TINT_GAP = 12;
const TINT_HUE_DIFF_MIN = 40;
/** 淡出：「和 UNITS 同色」的容許誤差（任一通道），以及淡出開比關多出來的像素數下限 */
const SAME_COLOR_EPS = 3;
const MIN_REVEAL_PX = 30;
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

// setdress=0、backdrop=0：島緣佈景的落瀑與天空的雲每幀在流（畫面時間），前後兩張截圖會差在它身上；這支只驗剪影與局部淡出，畫面要靜止
await page.goto(`http://localhost:${port}/?r3d=1&${R3D_EXTRAS_OFF}&mute&quality=0&setdress=0&backdrop=0`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 20000 }).catch(() => {});
await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
await page.getByText(START_TEXT).click();
await page.waitForTimeout(800);
const state = await page.evaluate(() => String(window.__R3D__?.state ?? 'missing'));
if (!state.startsWith('active')) failures.push(`r3d not active: ${state}`);

/** 擺好六種局面：回傳每種局面的單位 id 與腳底的畫面位置 */
const setup = await page.evaluate(async ({ MAP, SEED, BIOME, UNIT_ROLE, UNITS_READY_MS, TILE_RISE_PX, OBSTACLE_TYPE, ZOOM, COLUMN_SPACING, CELLS }) => {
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
    /** 這一格螢幕正前方（畫面下方）或正後方（畫面上方）的鄰格：鄰格裡 py 最大或最小的 */
    const neighborOf = (t, side) => {
        const ns = HexUtils.neighbors({ q: t.q, r: t.r }).map((n) => tiles.find((o) => o.q === n.q && o.r === n.r)).filter(Boolean);
        return ns.reduce((best, n) => ((side === 'FRONT' ? n.py > best.py : n.py < best.py) ? n : best), ns[0]);
    };
    const cells = {};
    const count = CELLS.length;
    CELLS.forEach((c, i) => {
        const t = nearest(cx + (i - (count - 1) / 2) * COLUMN_SPACING * spacing, cy);
        cells[c.name] = t;
        if (c.block === 'TILE') e.map.setHeight(keyOf(neighborOf(t, c.side)), TILE_RISE_PX);
        if (c.block === 'TREE') {
            const tree = neighborOf(t, c.side);
            e.bus.emit('UI_COMMAND', { type: 'SET_OBSTACLE', q: tree.q, r: tree.r, obstacleType: OBSTACLE_TYPE });
        }
    });
    e.mapVersion++;
    for (const c of CELLS) {
        const t = cells[c.name];
        e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: c.team, q: t.q, r: t.r, role: UNIT_ROLE, bodyType: 'MALE' });
    }
    // 這個場景要的是站定的單位：PLACE_AGENT 會設 spawnTimer（出生下落與淡入，CooldownSystem 在模擬跑時才遞減），
    // 這裡模擬不跑，單位會一直停在出生的第一幀（從上方、近乎透明）。2026-12-02 新渲染器接上出生動態（bodyMotion）後才看得到差別。
    for (const a of e.agents) a.spawnTimer = 0;
    const t0 = performance.now();
    for (;;) {
        await frame();
        const u = window.__R3D__.info().units;
        if (u && u.pending === 0 && u.drawn === CELLS.length) break;
        if (performance.now() - t0 > UNITS_READY_MS) break;
    }
    // 鏡頭：所有格子的重心，等它停住
    const list = Object.values(cells);
    const mx = list.reduce((s, t) => s + t.px, 0) / list.length;
    const my = list.reduce((s, t) => s + t.py, 0) / list.length;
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
}, { MAP, SEED, BIOME, UNIT_ROLE, UNITS_READY_MS, TILE_RISE_PX, OBSTACLE_TYPE, ZOOM, COLUMN_SPACING, CELLS });
console.log(`[r3d-xray] setup: ${JSON.stringify(setup.cells)} cam ${JSON.stringify(setup.cam)} units ${JSON.stringify(setup.units)}`);
for (const [name, c] of Object.entries(setup.cells)) if (!c.id || !c.foot) failures.push(`${name}: unit not drawn`);
const hasReveal = await page.evaluate(() => typeof window.__R3D__.setRevealVisible === 'function');
if (!BEFORE_ONLY && !hasReveal) failures.push('probe setRevealVisible missing');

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

/** 設定開關，等畫面穩（連拍兩張相同）後回傳 { gl, full, calls } */
async function settledShot({ xray = true, reveal = true, bridge = true }, tag) {
    await page.evaluate(({ xray, reveal, bridge }) => {
        window.__R3D__.setXrayVisible(xray);
        if (typeof window.__R3D__.setRevealVisible === 'function') window.__R3D__.setRevealVisible(reveal);
        window.__R3D__.setBridgeVisible(bridge);
    }, { xray, reveal, bridge });
    await page.waitForTimeout(200);
    for (let i = 0; i < SETTLE_SHOTS_MAX && !(await sameBuf(await shotGl(), await shotGl())); i++) await page.waitForTimeout(SETTLE_GAP_MS);
    const gl = await shotGl(join(out, `${tag}_gl.png`));
    const full = await page.screenshot({ path: join(out, `${tag}.png`) });
    const calls = await page.evaluate(() => window.__R3D__.info().calls);
    return { gl, full, calls };
}

const camNow = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
const on = await settledShot({}, 'xray_on');
const off = await settledShot({ xray: false }, 'xray_off');
const noFade = BEFORE_ONLY || !hasReveal ? null : await settledShot({ reveal: false }, 'xray_nofade');
const unitsOnly = BEFORE_ONLY || !hasReveal ? null : await settledShot({ bridge: false }, 'xray_units');
const camAfter = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
await page.evaluate(() => {
    window.__R3D__.setXrayVisible(true);
    if (typeof window.__R3D__.setRevealVisible === 'function') window.__R3D__.setRevealVisible(true);
    window.__R3D__.setBridgeVisible(true);
});
if (Math.abs(camNow.x - camAfter.x) > 0.01 || Math.abs(camNow.y - camAfter.y) > 0.01 || Math.abs(camNow.zoom - camAfter.zoom) > 0.00001) failures.push(`camera moved between shots: ${JSON.stringify(camNow)} -> ${JSON.stringify(camAfter)}`);
writeFileSync(join(outRoot, 'xray_on.png'), on.full);
writeFileSync(join(outRoot, 'xray_off.png'), off.full);

const [rOn, rOff] = await Promise.all([raw(on.gl), raw(off.gl)]);
const [rNoFade, rUnits] = noFade && unitsOnly ? await Promise.all([raw(noFade.gl), raw(unitsOnly.gl)]) : [null, null];
const W = rOn.info.width;
const H = rOn.info.height;
const params = await page.evaluate(async () => {
    const { UNIT_SPRITE } = await import('/constants/units.ts');
    const render3d = await import('/constants/render3d.ts');
    const hex = UNIT_SPRITE.silhouetteFill.replace('#', '');
    return {
        silhouetteFill: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)),
        xrayAlpha: render3d.R3D_UNIT.XRAY_ALPHA ?? UNIT_SPRITE.silhouetteAlpha,
    };
});
const silhouetteFill = params.silhouetteFill;

/** 單位範圍框（螢幕像素，含端點，夾在畫面內） */
function boxOf(c, half, up, down) {
    const head = c.headScreenPx;
    return [
        Math.max(0, Math.floor(c.foot.x - half * head)), Math.max(0, Math.floor(c.foot.y - up * head)),
        Math.min(W - 1, Math.ceil(c.foot.x + half * head)), Math.min(H - 1, Math.ceil(c.foot.y + down * head)),
    ];
}
const hsvHue = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 1e-6) return 0;
    let h;
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    return ((h * 60) + 360) % 360;
};
const hueDiff = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

/** 單位範圍框內：差異像素數、差異像素在開與關兩張裡的平均顏色，以及用剪影透明度還原出的剪影色 */
function measure(c) {
    const [x0, y0, x1, y1] = boxOf(c, BOX.HALF_W_RATIO, BOX.UP_RATIO, BOX.DOWN_RATIO);
    let n = 0;
    const sumOn = [0, 0, 0], sumOff = [0, 0, 0], sumC = [0, 0, 0];
    const a = params.xrayAlpha;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * W + x) * 3;
        const d = Math.max(Math.abs(rOn.data[i] - rOff.data[i]), Math.abs(rOn.data[i + 1] - rOff.data[i + 1]), Math.abs(rOn.data[i + 2] - rOff.data[i + 2]));
        if (d < DIFF_CHANNEL_MIN) continue;
        n++;
        for (let k = 0; k < 3; k++) {
            sumOn[k] += rOn.data[i + k];
            sumOff[k] += rOff.data[i + k];
            // on = off × (1 − a) + c × a
            sumC[k] += Math.min(255, Math.max(0, (rOn.data[i + k] - rOff.data[i + k] * (1 - a)) / a));
        }
    }
    const meanOn = sumOn.map((s) => (n ? s / n : 0)), meanOff = sumOff.map((s) => (n ? s / n : 0));
    const tint = sumC.map((s) => (n ? s / n : 0));
    const distTo = (m) => Math.hypot(m[0] - silhouetteFill[0], m[1] - silhouetteFill[1], m[2] - silhouetteFill[2]);
    const round1 = (v) => Math.round(v * 10) / 10;
    return {
        box: [x0, y0, x1, y1], diffPx: n, meanOn: meanOn.map(round1), meanOff: meanOff.map(round1),
        distOn: round1(distTo(meanOn)), distOff: round1(distTo(meanOff)),
        channelsNotDown: meanOn.every((v, k) => v >= meanOff[k] - CHANNEL_DROP_EPS),
        tint: tint.map(round1), tintHue: round1(hsvHue(tint)),
    };
}

/** 頭肩框內：淡出開／關兩張裡，和「只有地塊與單位」那張同色的像素數 */
function revealCount(c) {
    const [x0, y0, x1, y1] = boxOf(c, HEAD_BOX.HALF_W_RATIO, HEAD_BOX.UP_RATIO, -HEAD_BOX.LOW_RATIO);
    let withFade = 0;
    let withoutFade = 0;
    const same = (r, i) => Math.max(Math.abs(r.data[i] - rUnits.data[i]), Math.abs(r.data[i + 1] - rUnits.data[i + 1]), Math.abs(r.data[i + 2] - rUnits.data[i + 2])) <= SAME_COLOR_EPS;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * W + x) * 3;
        if (same(rOn, i)) withFade++;
        if (same(rNoFade, i)) withoutFade++;
    }
    return { box: [x0, y0, x1, y1], withFade, withoutFade, gain: withFade - withoutFade };
}

const report = { state, setup, silhouetteFill, xrayAlpha: params.xrayAlpha, cases: {}, reveal: {}, callsOn: on.calls, callsOff: off.calls };
console.log(`[r3d-xray] draw calls: xray on ${on.calls}, off ${off.calls} (${on.calls - off.calls} extra for ${setup.units.drawn} units)`);
for (const { name } of CELLS) {
    const c = setup.cells[name];
    if (!c.foot) continue;
    const m = measure(c);
    report.cases[name] = m;
    console.log(`[r3d-xray] ${name}: box ${JSON.stringify(m.box)} diff ${m.diffPx} px, mean on ${JSON.stringify(m.meanOn)} off ${JSON.stringify(m.meanOff)}, distance to silhouette color on ${m.distOn} off ${m.distOff}, recovered tint ${JSON.stringify(m.tint)} hue ${m.tintHue}`);
    if (name === 'OPEN' || name === 'BEHIND') {
        if (m.diffPx !== 0) failures.push(`${name}: ${m.diffPx} px differ inside the unit box with the silhouette on vs off (an unblocked unit must not get a silhouette)`);
    } else {
        if (!(m.diffPx > MIN_DIFF_PX)) failures.push(`${name}: only ${m.diffPx} px differ inside the unit box (> ${MIN_DIFF_PX} wanted)`);
        else if (!(m.distOn < m.distOff && m.channelsNotDown)) failures.push(`${name}: changed pixels did not move toward the silhouette color (distance on ${m.distOn} vs off ${m.distOff}, channels not down ${m.channelsNotDown})`);
    }
}

if (!BEFORE_ONLY) {
    // 陣營色：藍方偏藍、紅方偏紅，同一種遮擋下兩色的色相分得開
    for (const block of ['TILE', 'TREE']) {
        const b = report.cases[`${block}_BLUE`];
        const r = report.cases[`${block}_RED`];
        if (!b || !r || b.diffPx <= MIN_DIFF_PX || r.diffPx <= MIN_DIFF_PX) continue;
        if (!(b.tint[2] - b.tint[0] > TINT_GAP)) failures.push(`${block}_BLUE: recovered silhouette color ${JSON.stringify(b.tint)} is not bluer than red by ${TINT_GAP}`);
        if (!(r.tint[0] - r.tint[2] > TINT_GAP)) failures.push(`${block}_RED: recovered silhouette color ${JSON.stringify(r.tint)} is not redder than blue by ${TINT_GAP}`);
        const dh = hueDiff(b.tintHue, r.tintHue);
        report.cases[`${block}_HUE_DIFF`] = dh;
        console.log(`[r3d-xray] ${block}: red vs blue silhouette hue difference ${Math.round(dh)} deg`);
        if (!(dh >= TINT_HUE_DIFF_MIN)) failures.push(`${block}: red and blue silhouettes differ by only ${Math.round(dh)} deg of hue (>= ${TINT_HUE_DIFF_MIN} wanted)`);
    }

    // 障礙物局部淡出
    if (rNoFade && rUnits) {
        for (const name of ['TREE_BLUE', 'TREE_RED']) {
            const c = setup.cells[name];
            if (!c.foot) continue;
            const m = revealCount(c);
            report.reveal[name] = m;
            console.log(`[r3d-xray] ${name} reveal: head box ${JSON.stringify(m.box)}, pixels equal to the unit-only frame: fade on ${m.withFade}, fade off ${m.withoutFade} (gain ${m.gain})`);
            if (!(m.gain >= MIN_REVEAL_PX)) failures.push(`${name}: the faded tree reveals only ${m.gain} more unit pixels in the head box (>= ${MIN_REVEAL_PX} wanted)`);
        }
        // 淡出開與關：TREE_* 範圍框以外整張畫面差異像素 = 0
        const excluded = ['TREE_BLUE', 'TREE_RED'].map((n) => {
            const c = setup.cells[n];
            const head = c.headScreenPx;
            return [
                Math.floor(c.foot.x - FADE_EXCLUDE.HALF_W_RATIO * head), Math.floor(c.foot.y - FADE_EXCLUDE.UP_RATIO * head),
                Math.ceil(c.foot.x + FADE_EXCLUDE.HALF_W_RATIO * head), Math.ceil(c.foot.y + FADE_EXCLUDE.DOWN_RATIO * head),
            ];
        });
        const inExcluded = (x, y) => excluded.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
        let outside = 0;
        let inside = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 3;
            const d = Math.max(Math.abs(rOn.data[i] - rNoFade.data[i]), Math.abs(rOn.data[i + 1] - rNoFade.data[i + 1]), Math.abs(rOn.data[i + 2] - rNoFade.data[i + 2]));
            if (d < DIFF_CHANNEL_MIN) continue;
            if (inExcluded(x, y)) inside++; else outside++;
        }
        report.reveal.diffOutside = outside;
        report.reveal.diffInside = inside;
        report.reveal.callsFadeOn = on.calls;
        report.reveal.callsFadeOff = noFade.calls;
        console.log(`[r3d-xray] fade on vs off: ${inside} px differ near the two tree units, ${outside} px elsewhere (0 wanted); draw calls on ${on.calls} off ${noFade.calls}`);
        if (outside !== 0) failures.push(`${outside} px differ between fade on and off outside the occluded units' boxes (an unblocked unit or an obstacle that blocks nobody must not change)`);
        if (on.calls !== noFade.calls) failures.push(`draw calls differ between fade on (${on.calls}) and off (${noFade.calls})`);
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
