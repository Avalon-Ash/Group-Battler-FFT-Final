// 新渲染器的讀取頁、換頁釋放與單位圖集驗收（開案書 render-arch 的 loading §11；npm run r3d:boot-check）。任一條不成立就紅：
//   H 讀取頁（#boot-loading）：開門前蓋滿畫面、有進度數字；開門後看不到、不擋點擊；換場不再出現；舊管線全程看不到。
//     讀取中（還沒開打）畫普通施法的環，不會烘出奧義的環。
//   I 換頁釋放：pagehide（persisted 為 true）什麼都不動、畫面照跑；真的重新載入時，我們的 pagehide 之後全部 2D 畫布
//     剩 ≤ LEFTOVER_MAX_BYTES、GL context 已遺失；重新載入後照常開門。
//   J 單位圖集不留 CPU 副本：開門後活著的 ImageBitmap 是 0；context 遺失還原後，凍結的地塊加單位畫面和之前一樣。
import sharp from 'sharp';
import { launchBrowser } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';

/** 和 r3d-load-check 同一組條件（橫向、DPR 3、觸控：isMemoryConstrainedDevice 成立） */
const TOUCH_CONTEXT = { viewport: { width: 901, height: 633 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const QUERY = '?r3d=1&mute&quality=0';
const OLD_QUERY = '?mute&quality=0&lit=0';
const OPEN_WAIT_MS = 60000;
/** 不回的那一個模型檔：讓閘門停在讀取中 */
const VICTIM = 'skin_red_mage_male.glb';
/** 讀取頁的元素與收掉的動畫時間 */
const LOADING_ID = 'boot-loading';
const LOADING_FADE_MS = 1500;
const SCENE_WATCH_MS = 5000;
const OLD_WATCH_MS = 4000;
const SETTLE_MS = 3000;
/** 換頁釋放之後剩下的 2D 畫布位元組上限 */
const LEFTOVER_MAX_BYTES = 1024 * 1024;
/** 凍結前先打多久、context 還原後等多久再拍 */
const UNITS_SETTLE_MS = 6000;
const RESTORE_SETTLE_MS = 8000;
/** 逐像素比：任一通道差超過 DIFF_CHANNEL 才算，佔全圖的比例上限 */
const DIFF_CHANNEL = 8;
const DIFF_MAX_PCT = 0.1;
/** 釋放後再等多久看有沒有例外 */
const AFTER_RELEASE_MS = 3000;
/** 還原時每個檔最多抓幾次（R3D_LOAD.ATLAS_RESTORE_TRIES） */
const RESTORE_TRIES_MAX = 3;

const failures = [];
const { server, port } = await startServer(3249);
/** 單位模型檔數：型錄的清單（載入流程的必備清單也是它） */
const MODEL_FILES = (await server.ssrLoadModule('/data/units/appearance/unitModels.ts')).unitModelManifest().length;
const browser = await launchBrowser({ headed: false, unthrottled: false });
const open = (page) => page.waitForFunction(() => window.__R3D__?.load?.()?.state === 'open', null, { timeout: OPEN_WAIT_MS, polling: 100 }).then(() => true).catch(() => false);
/** 只留 GL 畫布再截（主畫布和它在同一個容器；小工具圖示也有 canvas，所以找容器裡有兩張以上的那一組） */
async function shotGlOnly(page) {
    await page.evaluate(() => {
        const main = [...document.querySelectorAll('canvas')].find((c) => c.parentElement.querySelectorAll(':scope > canvas').length >= 2 || c.nextElementSibling?.querySelector?.('canvas'));
        const group = main ? [...main.parentElement.querySelectorAll('canvas')] : [...document.querySelectorAll('canvas')];
        const gl = group.find((c) => { try { return c !== main && c.getContext('webgl2'); } catch { return false; } });
        if (!gl) throw new Error('GL canvas not found');
        gl.setAttribute('data-r3d-probe', '');
        const hide = document.createElement('style');
        hide.id = 'r3d-probe-hide';
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-r3d-probe] { visibility: visible !important; }';
        document.head.appendChild(hide);
    });
    await page.waitForTimeout(80);
    const buf = await page.screenshot();
    await page.evaluate(() => document.getElementById('r3d-probe-hide')?.remove());
    await page.waitForTimeout(80);
    return buf;
}
const url = (q) => `http://localhost:${port}/${q}`;

// H 讀取頁
{
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    const shown = () => page.evaluate((id) => {
        const el = document.getElementById(id);
        if (!el) return { exists: false, visible: false, blocks: false, full: false, text: '' };
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const visible = s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0;
        const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        return { exists: true, visible, blocks: Boolean(top && el.contains(top)), full: r.width >= innerWidth && r.height >= innerHeight, text: el.textContent ?? '' };
    }, LOADING_ID);
    await page.route(`**/${VICTIM}`, () => {});
    await page.goto(url(QUERY), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__R3D__?.load?.()?.ready >= 5, null, { timeout: 30000, polling: 50 }).catch(() => {});
    const during = await shown();
    const aura = await page.evaluate(async () => {
        const { UnitAuraPainter } = await import('/engine/renderers/units/painters/UnitAuraPainter.ts');
        const { vfxPartStore } = await import('/engine/renderers/vfxparts/VFXPartStore.ts');
        const keys = () => new Set(vfxPartStore.dump().map((e) => e.key));
        const before = keys();
        const ctx2d = document.createElement('canvas').getContext('2d');
        const agent = (tag) => ({ team: 0, castingSkillIdx: 0, castTimer: 0.5, skills: [{ tag, element: 'HOLY', cast: 1, type: 'SINGLE' }] });
        UnitAuraPainter.drawRings(ctx2d, agent('ACTIVE'), 1, 'FLAT');
        const basic = [...keys()].filter((k) => !before.has(k));
        UnitAuraPainter.drawRings(ctx2d, agent('ULT'), 1, 'FLAT');
        const ult = [...keys()].filter((k) => !before.has(k) && !basic.includes(k));
        return { basic, ult };
    });
    await page.waitForTimeout(0);
    await open(page); // 到逾時就開門
    await page.waitForTimeout(LOADING_FADE_MS);
    const after = await shown();
    await page.evaluate(({ id, ms }) => {
        window.__LOADING_SEEN__ = 0;
        const t0 = performance.now();
        const watch = () => {
            const el = document.getElementById(id);
            if (el) {
                const s = getComputedStyle(el);
                if (s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0) window.__LOADING_SEEN__++;
            }
            if (performance.now() - t0 < ms) requestAnimationFrame(watch);
        };
        watch();
        const e = window.__TACTICAL_ENGINE__;
        const next = ['VOID', 'FOREST', 'ICE'].find((t) => t !== e.currentScene?.textureType);
        e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: 12, h: 10, layout: 'FLAT', sceneId: next, randomizeScene: false });
    }, { id: LOADING_ID, ms: SCENE_WATCH_MS });
    await page.waitForTimeout(SCENE_WATCH_MS + 500);
    const seenOnScene = await page.evaluate(() => window.__LOADING_SEEN__);
    await ctx.close();

    const ctx2 = await browser.newContext(TOUCH_CONTEXT);
    const old = await ctx2.newPage();
    await old.addInitScript((id) => {
        window.__OLD_SEEN__ = 0;
        const watch = () => {
            const el = document.getElementById(id);
            if (el) {
                const s = getComputedStyle(el);
                if (s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0) window.__OLD_SEEN__++;
            }
            requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
    }, LOADING_ID);
    await old.goto(url(OLD_QUERY), { waitUntil: 'domcontentloaded' });
    await old.waitForTimeout(OLD_WATCH_MS);
    const oldSeen = await old.evaluate(() => window.__OLD_SEEN__);
    await ctx2.close();

    console.log(`[boot-check] H: during ${JSON.stringify(during)} after ${JSON.stringify(after)} scene ${seenOnScene} old ${oldSeen} aura basic ${aura.basic.length} ult ${aura.ult.length}`);
    if (!during.visible || !during.full) failures.push('H: the loading page is not covering the screen while the gate is closed');
    if (!/\d/.test(during.text)) failures.push('H: the loading page shows no progress number');
    if (after.visible || after.blocks) failures.push('H: the loading page is still there after the gate opened');
    if (seenOnScene > 0) failures.push(`H: the loading page came back on a scene change (${seenOnScene} frames)`);
    if (oldSeen > 0) failures.push(`H: the old pipeline showed the loading page (${oldSeen} frames)`);
    if (aura.basic.length < 1) failures.push('H: the basic cast ring baked nothing (the check proves nothing)');
    if (aura.ult.length < 3) failures.push(`H: a basic cast already baked the ultimate rings (only ${aura.ult.length} new parts when the ultimate is drawn)`);
}

// I 換頁釋放
{
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    await page.addInitScript(() => {
        const list = [];
        window.__CANVASES__ = list;
        const make = Document.prototype.createElement;
        Document.prototype.createElement = function createElement(tag, ...rest) {
            const el = make.call(this, tag, ...rest);
            if (String(tag).toLowerCase() === 'canvas') list.push(el);
            return el;
        };
    });
    await page.goto(url(QUERY), { waitUntil: 'domcontentloaded' });
    await open(page);
    await page.waitForTimeout(SETTLE_MS);
    const kept = await page.evaluate(async () => {
        const live = () => window.__CANVASES__.reduce((n, c) => n + c.width * c.height * 4, 0);
        const bytes0 = live();
        const f0 = window.__R3D__.frames;
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        await new Promise((r) => setTimeout(r, 1500));
        return { bytes0, bytes1: live(), frames: window.__R3D__.frames - f0, lost: window.__R3D__.info().contextLost };
    });
    // 這個監聽比程式自己的晚掛，所以在它之後才跑
    await page.evaluate(() => {
        window.addEventListener('pagehide', () => {
            const bytes = window.__CANVASES__.reduce((n, c) => n + c.width * c.height * 4, 0);
            const gl = window.__CANVASES__.filter((c) => c.getAttribute('data-none') === null).map((c) => { try { return c.getContext('webgl2'); } catch { return null; } }).filter(Boolean);
            sessionStorage.setItem('bootcheck.leftover', JSON.stringify({ canvases: window.__CANVASES__.length, bytes, gl: gl.length, lost: gl.filter((g) => g.isContextLost()).length }));
        });
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const left = await page.evaluate(() => JSON.parse(sessionStorage.getItem('bootcheck.leftover') ?? 'null'));
    const reopened = await open(page);
    console.log(`[boot-check] I: persisted ${JSON.stringify(kept)} leftover ${JSON.stringify(left)} reopened ${reopened}`);
    if (kept.bytes1 < kept.bytes0 / 2 || kept.frames < 5 || kept.lost > 0) failures.push(`I: a pagehide that keeps the page (persisted) released things: ${JSON.stringify(kept)}`);
    if (!left) failures.push('I: pagehide was not observed');
    else {
        if (left.bytes > LEFTOVER_MAX_BYTES) failures.push(`I: ${left.bytes} B of 2D canvases left after pagehide (${left.canvases} canvases)`);
        if (left.gl < 1 || left.lost !== left.gl) failures.push(`I: GL contexts not lost after pagehide (${left.lost}/${left.gl})`);
    }
    if (!reopened) failures.push('I: the page did not open again after the reload');
    // 釋放之後還在跑的繪製與介面不得丟例外（畫布已是 0×0）
    const thrown = [];
    page.on('pageerror', (e) => thrown.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') thrown.push(m.text()); });
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
    await page.waitForTimeout(AFTER_RELEASE_MS);
    console.log(`[boot-check] I: errors after the release: ${thrown.length} ${thrown[0] ?? ''}`);
    if (thrown.length > 0) failures.push(`I: ${thrown.length} errors after the release, first: ${thrown[0]}`);
    await ctx.close();
}

// J 單位圖集不留 CPU 副本、還原後畫面一樣
{
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    await page.addInitScript(() => {
        window.__BITMAPS__ = [];
        const make = window.createImageBitmap;
        window.createImageBitmap = async (...a) => { const b = await make(...a); window.__BITMAPS__.push(b); return b; };
    });
    await page.goto(url(QUERY), { waitUntil: 'domcontentloaded' });
    await open(page);
    await page.waitForTimeout(UNITS_SETTLE_MS);
    await page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        e.isRunning = false;
        window.__R3D__.setBridgeVisible(false);
    });
    await page.waitForTimeout(SETTLE_MS);
    const bitmaps = await page.evaluate(() => ({ made: window.__BITMAPS__.length, alive: window.__BITMAPS__.filter((b) => b.width > 0).length, units: window.__R3D__.info().units.drawn }));
    const diffPct = async (a, b) => {
        const [x, y] = await Promise.all([a, b].map((s) => sharp(s).removeAlpha().raw().toBuffer()));
        let n = 0;
        for (let i = 0; i < x.length; i += 3) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > DIFF_CHANNEL) n++;
        return (100 * n * 3) / x.length;
    };
    const s0 = await shotGlOnly(page);
    const s1 = await shotGlOnly(page);
    const still = await diffPct(s0, s1);
    const lossOk = await page.evaluate(() => window.__R3D__.simulateLoss());
    await page.waitForFunction(() => window.__R3D__.info().contextRestored >= 1, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(RESTORE_SETTLE_MS);
    const s2 = await shotGlOnly(page);
    const restored = await diffPct(s1, s2);
    const aliveAfter = await page.evaluate(() => window.__BITMAPS__.filter((b) => b.width > 0).length);
    console.log(`[boot-check] J: bitmaps ${JSON.stringify(bitmaps)} alive after restore ${aliveAfter}; still ${still.toFixed(3)}% restored ${restored.toFixed(3)}%`);
    if (bitmaps.made < MODEL_FILES || bitmaps.units < 1) failures.push(`J: the check proves nothing (${JSON.stringify(bitmaps)})`);
    if (bitmaps.alive > 0 || aliveAfter > 0) failures.push(`J: ${bitmaps.alive} decoded unit atlas(es) kept on the CPU (${aliveAfter} after restore)`);
    if (!lossOk) failures.push('J: context loss could not be simulated');
    if (still > DIFF_MAX_PCT) failures.push(`J: the frozen picture moves by itself (${still.toFixed(3)}%)`);
    if (restored > DIFF_MAX_PCT) failures.push(`J: the picture differs after the context was restored (${restored.toFixed(3)}%)`);
    // 還原時抓不到圖：重試有限次，不會每一幀重抓
    let retries = 0;
    await page.route('**/*.glb', (r) => { retries++; return r.abort(); });
    await page.evaluate(() => window.__R3D__.simulateLoss());
    await page.waitForTimeout(RESTORE_SETTLE_MS);
    console.log(`[boot-check] J: model requests while the network is down after a restore: ${retries}`);
    if (retries < 1) failures.push('J: no model was fetched again after the second loss (the check proves nothing)');
    if (retries > MODEL_FILES * RESTORE_TRIES_MAX) failures.push(`J: ${retries} model requests in ${RESTORE_SETTLE_MS} ms with the network down (retries are not bounded)`);
    await ctx.close();
}

await browser.close();
server.close();
if (failures.length) {
    for (const f of failures) console.log(`FAIL: ${f}`);
    process.exit(1);
}
console.log('PASS: r3d boot (loading page once, pagehide releases everything, no CPU copy of unit atlases)');
process.exit(0);
