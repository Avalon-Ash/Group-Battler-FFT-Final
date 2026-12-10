// ╔══════════════════════════════════════════════════════════════╗
// ║ r3d-floor-readability：地板材質的可讀性量尺（開案書 floor-material §3）║
// ║  1. 紅色縮圈預警格對它正下方崖面的亮度差（脈動最暗的一刻）≥ 門檻。   ║
// ║  2. 安靜地面上格線對兩側頂面的亮度差 ≥ 依地形的下限（GRID_MIN_DELTA）。 ║
// ║  格子位置從引擎狀態算（gridCache.tileList、warningTiles、地形高度），║
// ║  不靠顏色遮罩（紅花、紅色浮字不會被當成紅格）。                    ║
// ║  用法：node tools/ui-e2e/r3d-floor-readability.mjs [--scene FOREST]  ║
// ║        [--red-tick 198] [--grid-tick 120] [--query '&k=v']           ║
// ╚══════════════════════════════════════════════════════════════╝
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : def; };
const SCENE = arg('--scene', 'FOREST');
const RED_TICK = Number(arg('--red-tick', '198'));
const GRID_TICK = Number(arg('--grid-tick', '120'));
const EXTRA = arg('--query', '');
/** 預設量出貨的畫面（加料開著，評審看的板也是）；--extras-off 關掉鏡頭拉近、移軸、飄落、網點 */
const EXTRAS = argv.includes('--extras-off') ? `&${R3D_EXTRAS_OFF}` : '';
/** --r3d=0 量 2.5D（同一條螢幕公式） */
const R3D = arg('--r3d', '1');
/** --only red|grid 只跑一項（調參時省時間；驗收跑全部） */
const ONLY = arg('--only', '');

/** 紅格對下方崖面的亮度差下限（0～255；使用者 2026-12-10 定 15，上層主席同日定案在這把尺上；亮度只當安全網，13_as 量到 −5 是靠色相與外框分開，開案書 floor-material §8.6） */
const RED_MIN_DELTA = 15;
/** 預警格的脈動週期約 1.26 秒（R3D_WARNING_LOOK.FREQ 5）：隔 PULSE_STEP_MS 拍 PULSE_SHOTS 張，涵蓋一整個週期，取最暗那張 */
const PULSE_SHOTS = 6;
const PULSE_STEP_MS = 230;
/** 取樣框（以格的「前緣半高」h＝格心到前緣中點的螢幕距離為單位）：格內 |dx| ≤ 0.8h、|dy| ≤ 0.5h；
 *  崖面取前緣往下 1.1h～2.6h（跳過頂緣倒角與草皮唇，落在條紋崖面） */
const BOX = { CELL_X: 0.8, CELL_Y: 0.5, DEEP: [1.1, 2.6] };
/**
 * 格線對兩側頂面的亮度差下限，依地形各自定（上層主席 2026-12-10 裁定，開案書 floor-material §3）：
 * 不低於「該地形上線版 − 連跑雜訊」，最高 GRID_CAP（森林定的 30：上線版高於它的地形，新版到 30 就夠讀，不要求追平）。
 * 上線版＝main 396bfcb3 用這把尺量的值（森林取 #7 之前 ?floor=0 兩次的低值 32.5）；雜訊＝森林同設定連跑的差 2.4。
 * 動到上線版的格線時重量這張表。
 */
const GRID_SHIPPED = { FOREST: 32.5, DESERT: 25.0, ICE: 58.0, MAGMA: 16.5, VOID: 8.6 };
const GRID_NOISE = 2.4;
const GRID_CAP = 30;
const GRID_MIN_DELTA = Math.min(GRID_CAP, (GRID_SHIPPED[SCENE] ?? GRID_CAP + GRID_NOISE) - GRID_NOISE);
/** 前方鄰格要比它低多少（以 h 為單位）才算底下有崖面 */
const DROP_MIN = 1.2;
const LINE = { HALF: 1, SIDE_FROM: 4, SIDE_TO: 7, ALONG: 5 };
/** 全島入鏡（1600×900）的縮放，同 tools/ui-e2e/out 的對照板 */
const VIEW = { W: 1600, H: 900, ZOOM: 0.8 };

const luma = (d, w, x, y) => { const i = (y * w + x) * 3; return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; };
const median = (v) => { if (!v.length) return NaN; const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
function boxMedian(img, x0, x1, y0, y1) {
    const out = [];
    for (let y = Math.max(0, Math.round(y0)); y <= Math.min(img.h - 1, Math.round(y1)); y++)
        for (let x = Math.max(0, Math.round(x0)); x <= Math.min(img.w - 1, Math.round(x1)); x++) out.push(luma(img.d, img.w, x, y));
    return median(out);
}

async function openAt(browser, port, tick, query) {
    const ctx = await browser.newContext({ viewport: { width: VIEW.W, height: VIEW.H }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${port}/?r3d=${R3D}${EXTRAS}&replay=deliver-${SCENE.toLowerCase()}.json&mute${query}`);
    await page.waitForFunction(() => !!window.__TACTICAL_ENGINE__?.commands?.replay, null, { timeout: 90000 });
    // 頁內裝一個函式：（可選）放 advanceMs 的真實時間，暫停、固定鏡頭幾幀，再從引擎狀態算格子的螢幕位置。
    // 每張截圖前都重算（放時間時加料的鏡頭會動）
    await page.evaluate(({ zoom }) => {
        window.__floorGeo = async (tick, advanceMs) => {
            const e = window.__TACTICAL_ENGINE__;
            const raf = () => new Promise((r) => requestAnimationFrame(r));
            const hold = () => { const c = e.renderer.camera; c.targetZoom = c.zoom = zoom; c.x = c.targetX = 0; c.y = c.targetY = 0; };
            const t = e.state.time;
            e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
            let n = 0;
            while (t.tick < tick && n++ < 20000) { await raf(); hold(); }
            if (advanceMs > 0) { t.timeScale = t.targetTimeScale = 1; const end = performance.now() + advanceMs; while (performance.now() < end) { await raf(); hold(); } }
            t.timeScale = 0; t.targetTimeScale = 0;
            for (let k = 0; k < 30; k++) { await raf(); hold(); }
            if (!document.getElementById('floor-geo-hide')) {
                const st = document.createElement('style'); st.id = 'floor-geo-hide';
                st.textContent = 'button,header,nav,[id*=hud],[id*=toolbar]{visibility:hidden!important}';
                document.head.appendChild(st); await raf(); await raf();
            }
            const cam = e.renderer.camera;
            const canvas = document.querySelector('canvas').getBoundingClientRect();
            const tiles = e.renderer.tactical.gridCache.tileList;
            const at = new Map(tiles.map((x) => [`${x.q},${x.r}`, x]));
            // 螢幕點＝(世界點 − 鏡頭) × 縮放 ＋ 畫布中心，世界 Y＝py − 高度（runtime-smoke 的對位公式，3D 對齊誤差約 0.1 px）
            const scr = (x) => ({ x: (x.px - cam.x) * cam.zoom + canvas.width / 2 + canvas.left, y: (x.py - e.getTerrainHeight(x.q, x.r) - cam.y) * cam.zoom + canvas.height / 2 + canvas.top });
            // (q, r+1) 在右下：每格正前方是一個角，左下、右下各一面；h＝格心到前面那條邊中點的螢幕高度
            const pair = tiles.find((x) => at.has(`${x.q},${x.r + 1}`));
            const se = at.get(`${pair.q},${pair.r + 1}`);
            const dxW = se.px - pair.px, dyW = se.py - pair.py;
            const h = (dyW / 2) * cam.zoom, pairDx = dxW * cam.zoom;
            const byPos = new Map(tiles.map((x) => [`${Math.round(x.px)},${Math.round(x.py)}`, x]));
            const nb = (x, sx) => byPos.get(`${Math.round(x.px + sx * dxW)},${Math.round(x.py + dyW)}`);
            const dropTo = (x, o) => (o ? (e.getTerrainHeight(x.q, x.r) - e.getTerrainHeight(o.q, o.r)) * cam.zoom : 1e9);
            const warn = (o) => !!o && e.map.warningTiles.has(`${o.q},${o.r}`);
            const blocked = (o) => !!o && (e.map.obstacles.has(`${o.q},${o.r}`) || e.agents.some((a) => a.hp > 0 && Math.hypot(a.px - o.px, a.py - o.py) < 30));
            const cells = tiles.map((x) => {
                const s = scr(x);
                const faces = [-1, 1].map((sx) => { const o = nb(x, sx); return { sx, drop: dropTo(x, o), quiet: !!o && !warn(o) && !blocked(o) }; });
                return { x: s.x, y: s.y, faces, warning: warn(x), quiet: !warn(x) && !blocked(x) };
            });
            return { h, pairDx, cells, tick: t.tick };
        };
    }, { zoom: VIEW.ZOOM });
    const geo = await page.evaluate((tick) => window.__floorGeo(tick, 0), tick);
    return { ctx, page, geo, errors };
}

async function shot(page) {
    const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return { d: data, w: info.width, h: info.height };
}

/** 每面的崖面框：面中心在格心左右 pairDx/2、前緣下方；寬 ±FACE_HALF_W × |pairDx| */
const FACE_HALF_W = 0.25;
function redContrast(img, geo) {
    const { h, pairDx } = geo;
    const side = { '-1': [], '1': [] }, cells = [], cliffs = { '-1': [], '1': [] };
    for (const c of geo.cells) {
        if (!c.warning) continue;
        const cell = boxMedian(img, c.x - BOX.CELL_X * h, c.x + BOX.CELL_X * h, c.y - BOX.CELL_Y * h, c.y + BOX.CELL_Y * h);
        for (const f of c.faces) {
            if (f.drop !== null && f.drop < DROP_MIN * h) continue;
            const fx = c.x + (f.sx * Math.abs(pairDx)) / 2, w = FACE_HALF_W * Math.abs(pairDx);
            const cliff = boxMedian(img, fx - w, fx + w, c.y + h + BOX.DEEP[0] * h, c.y + h + BOX.DEEP[1] * h);
            if (Number.isFinite(cell) && Number.isFinite(cliff)) { side[String(f.sx)].push(cell - cliff); cells.push(cell); cliffs[String(f.sx)].push(cliff); }
        }
    }
    const left = median(side['-1']), right = median(side['1']);
    return { n: side['-1'].length + side['1'].length, left, right, delta: Math.min(left, right), cell: median(cells), cliffL: median(cliffs['-1']), cliffR: median(cliffs['1']) };
}

/** 格線：沿格心到鄰格格心的方向取剖面，邊在正中間。線帶取中點 ±LINE.HALF px，兩側取 LINE.SIDE_FROM～SIDE_TO px；沿邊方向平均 ±LINE.ALONG px */
function gridContrast(img, geo) {
    const { h, pairDx } = geo;
    const rows = [], ls = [], ss = [];
    const at = (x, y) => { const xi = Math.round(x), yi = Math.round(y); return xi >= 0 && yi >= 0 && xi < img.w && yi < img.h ? luma(img.d, img.w, xi, yi) : NaN; };
    for (const c of geo.cells) {
        if (!c.quiet) continue;
        for (const f of c.faces) {
            if (!f.quiet || Math.abs(f.drop) > 0.5) continue;
            const vx = f.sx * Math.abs(pairDx), vy = 2 * h, vl = Math.hypot(vx, vy);
            const u = [vx / vl, vy / vl];
            // 鄰格方向的垂直方向：在等距壓縮前的世界平面轉 90°，再壓回螢幕（ISO 0.5：世界 y＝螢幕 y × 2）
            const ex = 2 * vy, ey = -vx / 2, el = Math.hypot(ex, ey), e = [ex / el, ey / el];
            const mx = c.x + vx / 2, my = c.y + h;
            const line = [], side = [];
            for (let s = -LINE.ALONG; s <= LINE.ALONG; s++) {
                for (let d = -LINE.HALF; d <= LINE.HALF; d++) line.push(at(mx + e[0] * s + u[0] * d, my + e[1] * s + u[1] * d));
                for (let d = LINE.SIDE_FROM; d <= LINE.SIDE_TO; d++) for (const g of [-1, 1]) side.push(at(mx + e[0] * s + u[0] * d * g, my + e[1] * s + u[1] * d * g));
            }
            const L = median(line.filter(Number.isFinite)), S = median(side.filter(Number.isFinite));
            if (Number.isFinite(L) && Number.isFinite(S)) { rows.push(Math.abs(L - S)); ls.push(L); ss.push(S); }
        }
    }
    return { n: rows.length, delta: median(rows), line: median(ls), side: median(ss) };
}

const { server, port } = await startServer(3460 + Math.floor(Math.random() * 30));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
const failures = [];
try {
    // 1. 紅格：整個脈動週期取最暗
    if (ONLY !== 'grid') {
    const red = await openAt(browser, port, RED_TICK, EXTRA);
    const reds = [];
    // 脈動的時鐘跟著戰鬥時間走（暫停就停）：每兩張之間放 PULSE_STEP_MS 的真實時間再停，相位才會變
    for (let k = 0; k < PULSE_SHOTS; k++) {
        const geo = k === 0 ? red.geo : await red.page.evaluate((ms) => window.__floorGeo(0, ms), PULSE_STEP_MS);
        reds.push(redContrast(await shot(red.page), geo));
    }
    const worst = reds.reduce((a, b) => (b.delta < a.delta ? b : a));
    console.log(`[floor-readability] ${SCENE} r3d=${R3D} tick ${red.geo.tick}: red vs cliff face below (left/right), darkest of ${PULSE_SHOTS} = ${worst.left.toFixed(1)} / ${worst.right.toFixed(1)} (${worst.n} faces; min per shot ${reds.map((r) => r.delta.toFixed(1)).join(' ')}; darkest shot: cell ${worst.cell.toFixed(1)}, cliff ${worst.cliffL.toFixed(1)} / ${worst.cliffR.toFixed(1)}) min ${RED_MIN_DELTA}`);
    if (!(worst.n > 0)) failures.push('PREMISE: no warning cell with an open cliff below in view');
    else if (!(worst.delta >= RED_MIN_DELTA)) failures.push(`red warning vs cliff ${worst.delta.toFixed(1)} < ${RED_MIN_DELTA}`);
    if (red.errors.length) failures.push(`page errors: ${red.errors[0]}`);
    await red.ctx.close();
    }
    // 2. 格線
    if (ONLY !== 'red') {
    const g = await openAt(browser, port, GRID_TICK, EXTRA);
    const grid = gridContrast(await shot(g.page), g.geo);
    await g.ctx.close();
    console.log(`[floor-readability] ${SCENE} r3d=${R3D} tick ${GRID_TICK}: grid line vs top ${grid.delta.toFixed(1)} (${grid.n} edges; line ${grid.line.toFixed(1)}, top ${grid.side.toFixed(1)}) min ${GRID_MIN_DELTA.toFixed(1)}`);
    if (!(grid.n > 0)) failures.push('PREMISE: no quiet flat edge in view');
    else if (!(grid.delta >= GRID_MIN_DELTA)) failures.push(`grid line contrast ${grid.delta.toFixed(1)} < ${GRID_MIN_DELTA.toFixed(1)}`);
    }
} finally {
    await browser.close();
    await server.close();
}
if (failures.length) { console.log('FAIL'); for (const f of failures) console.log(' - ' + f); process.exitCode = 1; } else console.log('PASS: r3d floor readability');
