// 讀取頁、換頁釋放與單位圖集驗收（開案書 render-arch 的 loading §11；npm run r3d:boot-check）。任一條不成立就紅：
//   H 讀取頁（#boot-loading）：開門前蓋滿畫面、有進度數字；開門後看不到、不擋點擊；換場不再出現。
//     讀取中（還沒開打）畫普通施法的環，不會烘出奧義的環。暖機途中遺失 context，讀取頁蓋到還原為止。
//   I 換頁釋放：pagehide（persisted 為 true）什麼都不動、畫面照跑；真的重新載入時，我們的 pagehide 之後全部 2D 畫布
//     剩 ≤ LEFTOVER_MAX_BYTES、GL context 已遺失；重新載入後照常開門。
//   J 單位圖集不留 CPU 副本：開門後活著的 ImageBitmap 是 0；context 遺失還原後，凍結的地塊加單位畫面和之前一樣。
//   K 3D 開不起來（constants/displayOptions 的 R3D_FAILURE）：沒有 WebGL2 直接顯示失敗畫面；./Render3D 載不到、context
//     遺失不還原，先自動重載一次、再失敗才顯示。顯示時沒有在打。故障排除後按 RELOAD 開得起來。截圖在 out/boot-check/。
//   L 以前切到 2.5D 的網址與已存設定照樣開 3D。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchBrowser } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

/** 和 r3d-load-check 同一組條件（橫向、DPR 3、觸控：isMemoryConstrainedDevice 成立） */
const TOUCH_CONTEXT = { viewport: { width: 901, height: 633 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const QUERY = '?mute&quality=0';
/** 以前 2.5D 的網址參數 */
const RETIRED_QUERY = '?mute&quality=0&r3d=0&align25=0&lit=0';
/** 先不回的那一個模型檔：讓閘門停在讀取中 */
const VICTIM = 'skin_red_mage_male.glb';
/** 暖機途中遺失 context 後多久還原：比開門慢，又在 R3D_FAILURE.RESTORE_WAIT_MS 之內 */
const LOADING_LOSS_MS = 4000;
/** 讀取頁的元素與收掉的動畫時間 */
const LOADING_ID = 'boot-loading';
const LOADING_FADE_MS = 1500;
const SCENE_WATCH_MS = 5000;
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
/** K：等失敗畫面出來最多多久（context 遺失要等 RESTORE_WAIT_MS，而且兩次）；按鈕最小高度 */
const FAILURE_WAIT_MS = 90000;
const BUTTON_MIN_PX = 44;
const FAILURE_SHOTS = join(fileURLToPath(new URL('.', import.meta.url)), 'out', 'boot-check');
mkdirSync(FAILURE_SHOTS, { recursive: true });

const failures = [];
const { server, port } = await startServer(3249);
/** 單位模型檔數：型錄的清單（載入流程的必備清單也是它） */
const MODEL_FILES = (await server.ssrLoadModule('/data/units/appearance/unitModels.ts')).unitModelManifest().length;
/** 等開門最多多久：單位模型的上限再多給一段 */
const OPEN_WAIT_MS = (await server.ssrLoadModule('/constants/render3d.ts')).R3D_LOAD.UNIT_GATE_TIMEOUT_MS + 25000;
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
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route(`**/${VICTIM}*`, async (r) => { await held; await r.continue(); });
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
    release();
    await open(page);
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

    console.log(`[boot-check] H: during ${JSON.stringify(during)} after ${JSON.stringify(after)} scene ${seenOnScene} aura basic ${aura.basic.length} ult ${aura.ult.length}`);
    if (!during.visible || !during.full) failures.push('H: the loading page is not covering the screen while the gate is closed');
    if (!/\d/.test(during.text)) failures.push('H: the loading page shows no progress number');
    if (after.visible || after.blocks) failures.push('H: the loading page is still there after the gate opened');
    if (seenOnScene > 0) failures.push(`H: the loading page came back on a scene change (${seenOnScene} frames)`);
    if (aura.basic.length < 1) failures.push('H: the basic cast ring baked nothing (the check proves nothing)');
    if (aura.ult.length < 3) failures.push(`H: a basic cast already baked the ultimate rings (only ${aura.ult.length} new parts when the ultimate is drawn)`);
}

// H 讀取頁：模型齊了、還在暖機時遺失 context
{
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    await page.addInitScript(({ id, ms }) => {
        const seen = window.__LOSS__ = { lostAt: 0, restoredAt: 0, openAt: 0, closedAt: 0 };
        let gl = null;
        const watch = () => {
            const r = window.__R3D__?.load?.();
            if (!gl && r?.state === 'loading' && r.ready === r.required) {
                gl = document.querySelector('canvas + div > canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
                gl.loseContext();
                seen.lostAt = performance.now();
                setTimeout(() => { seen.restoredAt = performance.now(); gl.restoreContext(); }, ms);
            }
            if (r?.state === 'open') seen.openAt ||= performance.now();
            const page = document.getElementById(id);
            if (gl && page && !page.hasAttribute('data-open')) { seen.closedAt = performance.now(); return; }
            requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
    }, { id: LOADING_ID, ms: LOADING_LOSS_MS });
    await page.goto(url(QUERY), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__LOSS__.closedAt > 0, null, { timeout: OPEN_WAIT_MS }).catch(() => {});
    const loss = await page.evaluate(() => window.__LOSS__);
    const booted = await page.waitForFunction(() => window.__BOOT_SHOWCASE__ === true && window.__R3D__.frames > 0, null, { timeout: LOADING_LOSS_MS }).then(() => true).catch(() => false);
    await ctx.close();
    console.log(`[boot-check] H loss: ${JSON.stringify(loss)} booted ${booted}`);
    if (!loss.lostAt || !(loss.openAt > 0 && loss.openAt < loss.restoredAt)) failures.push('H loss: the gate did not open while the context was lost (the check proves nothing)');
    if (loss.closedAt < loss.restoredAt) failures.push(`H loss: the loading page closed ${Math.round(loss.restoredAt - loss.closedAt)} ms before the context came back`);
    if (!booted) failures.push('H loss: the showcase did not start after the context came back');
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
    // 天空的雲、島緣的落瀑與落葉照畫面時間一直動，凍住的畫面要先關掉它們才比得準；地被的圖集刻意留一份給還原重傳（GroundCover 檔頭），這裡只驗單位的
    await page.goto(url(`${QUERY}&${R3D_EXTRAS_OFF}&setdress=0&backdrop=0&cover=0`), { waitUntil: 'domcontentloaded' });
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
    await page.route('**/*.glb*', (r) => { retries++; return r.abort(); });
    await page.evaluate(() => window.__R3D__.simulateLoss());
    await page.waitForTimeout(RESTORE_SETTLE_MS);
    console.log(`[boot-check] J: model requests while the network is down after a restore: ${retries}`);
    if (retries < 1) failures.push('J: no model was fetched again after the second loss (the check proves nothing)');
    if (retries > MODEL_FILES * RESTORE_TRIES_MAX) failures.push(`J: ${retries} model requests in ${RESTORE_SETTLE_MS} ms with the network down (retries are not bounded)`);
    await ctx.close();
}

// K 3D 開不起來
{
    const blockWebgl2 = () => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) { return type === 'webgl2' ? null : get.call(this, type, ...rest); };
    };
    /** 每次載入都把 3D 畫布的 context 弄丟、不還原；inBattle＝打起來之後才丟 */
    const loseContext = (inBattle) => {
        const timer = setInterval(() => {
            const gl = document.querySelector('canvas + div > canvas'); // 主畫布旁邊的宿主（components/GameCanvas）
            if (!window.__R3D__?.load || !gl || (inBattle && !(window.__TACTICAL_ENGINE__.battleTime > 1))) return;
            clearInterval(timer);
            gl.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
        }, 50);
    };
    const MODULE = '**/engine/render3d/Render3D.ts*';
    const CASES = [
        { name: 'no-webgl2', loads: 1, view: { width: 1280, height: 720 }, breakPage: (page) => page.addInitScript(blockWebgl2) },
        { name: 'init-failed', loads: 2, view: { width: 390, height: 844 }, breakPage: (page) => page.route(MODULE, (r) => r.abort()), repair: (page) => page.unroute(MODULE) },
        { name: 'context-lost', loads: 2, view: { width: 844, height: 390 }, breakPage: (page) => page.addInitScript(loseContext, false) },
        { name: 'context-lost', loads: 2, view: { width: 1280, height: 720 }, inBattle: true, breakPage: (page) => page.addInitScript(loseContext, true) },
    ];
    for (const c of CASES) {
        const label = `K ${c.name}${c.inBattle ? ' in battle' : ''}`;
        const ctx = await browser.newContext({ viewport: c.view });
        const page = await ctx.newPage();
        const thrown = [];
        let loads = 0;
        page.on('pageerror', (e) => thrown.push(String(e)));
        page.on('domcontentloaded', () => { loads++; });
        await c.breakPage(page);
        await page.goto(url(QUERY), { waitUntil: 'domcontentloaded' });
        const shown = await page.locator('#r3d-failure button').waitFor({ timeout: FAILURE_WAIT_MS }).then(() => true).catch(() => false);
        const loadsWhenShown = loads;
        const look = () => page.evaluate(() => {
            const text = (sel) => document.querySelector(`#r3d-failure ${sel}`).textContent;
            const box = document.querySelector('#r3d-failure button').getBoundingClientRect();
            const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
            const e = window.__TACTICAL_ENGINE__;
            return {
                reason: text('.rf-reason'), detail: text('.rf-detail'), button: Math.round(box.height), covers: Boolean(top?.closest('#r3d-failure')),
                focused: document.activeElement?.textContent, inView: box.bottom <= innerHeight, booted: window.__BOOT_SHOWCASE__ === true, units: e.agents.length, running: e.isRunning, battleTime: e.battleTime,
            };
        });
        const first = shown ? await look() : null;
        await page.waitForTimeout(AFTER_RELEASE_MS);
        const later = shown ? await look() : null;
        await page.screenshot({ path: join(FAILURE_SHOTS, `fail-${c.name}${c.inBattle ? '-in-battle' : ''}.png`) });
        console.log(`[boot-check] ${label}: loads ${loadsWhenShown} ${JSON.stringify(later)}`);
        if (!shown) failures.push(`${label}: the failure screen never showed`);
        else {
            if (later.reason !== c.name || !later.detail) failures.push(`${label}: the screen says "${later.reason}" / "${later.detail}"`);
            if (loadsWhenShown !== c.loads || loads !== c.loads) failures.push(`${label}: the page loaded ${loads} times, expected ${c.loads}`);
            if (later.button < BUTTON_MIN_PX || !later.inView || !later.covers || later.focused !== 'RELOAD') failures.push(`${label}: the screen does not cover the page with a usable RELOAD button`);
            if (later.running || later.battleTime !== first.battleTime) failures.push(`${label}: a battle runs behind the failure screen`);
            if (!c.inBattle && (later.booted || later.units > 0)) failures.push(`${label}: a battle was started without 3D`);
        }
        if (thrown.length) failures.push(`${label}: ${thrown.length} page errors, first: ${thrown[0]}`);
        if (shown && c.repair) {
            await c.repair(page);
            await page.locator('#r3d-failure button').click();
            if (!(await open(page))) failures.push(`${label}: RELOAD did not bring 3D back after the fault was gone`);
            const age = await page.evaluate(async () => Date.now() - Number(sessionStorage.getItem((await import('/constants/displayOptions.ts')).R3D_FAILURE.SESSION_KEY)));
            console.log(`[boot-check] ${label}: reloaded by itself ${age} ms ago`);
            if (age > FAILURE_WAIT_MS) failures.push(`${label}: the time of the automatic reload was not kept (${age} ms ago)`);
        }
        await ctx.close();
    }
}

// L 以前切到 2.5D 的網址與已存設定
{
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem('tactical.displayOptions.v1', JSON.stringify({ renderer3d: false, align25: false, halftone: false })));
    await page.goto(url(RETIRED_QUERY), { waitUntil: 'domcontentloaded' });
    const opened = await open(page);
    const state = await page.evaluate(async () => ({ r3d: window.__R3D__?.state, options: (await import('/engine/settings/DisplayOptions.ts')).getDisplayOptions() }));
    console.log(`[boot-check] L: ${JSON.stringify(state)}`);
    if (!opened || !String(state.r3d).startsWith('active')) failures.push(`L: an old 2.5D link did not open 3D (${state.r3d})`);
    if (state.options.halftone !== false || 'renderer3d' in state.options) failures.push(`L: the stored options were not read (${JSON.stringify(state.options)})`);
    await ctx.close();
}

await browser.close();
server.close();
if (failures.length) {
    for (const f of failures) console.log(`FAIL: ${f}`);
    process.exit(1);
}
console.log('PASS: r3d boot (loading page once, pagehide releases everything, no CPU copy of unit atlases, failure screen)');
process.exit(0);
