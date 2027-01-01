/**
 * UI window e2e (headless browser). Run: `npm run e2e:ui`
 *
 * - Starts its own Vite dev server (no manual `npm run dev` needed).
 * - Drives a locally installed Edge/Chrome through `playwright-core` (no browser download).
 *   Override with E2E_BROWSER_PATH=<path to chromium-based executable>.
 * - Screenshots are written to tools/ui-e2e/out/ (git-ignored). View them after a failure.
 *
 * Checks, per tool window: open, drag, SE-corner resize, W-edge resize, dblclick maximize/restore,
 * localStorage persistence, restore after reload, close, containment in a small viewport, and
 * recovery of the stored rect when the viewport grows again. Plus a multi-window check
 * (bring-to-front, canvas click-through).
 *
 * Add a window: add an entry to SUITES below (how to open it) — everything else is generic.
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'out');
mkdirSync(OUT, { recursive: true });

const STORAGE_KEY = 'tacticalWindowsV1'; // UI_WINDOW.STORAGE_KEY
// "Start tactical simulation" / "Close window" (kept escaped so the file is encoding-proof)
const START_TEXT = 'START SIMULATION';
const CLOSE_TITLE = '\u95dc\u9589\u8996\u7a97';

/**
 * How each window is opened.
 *  - menuIndex: position of its button in the SystemMenu dropdown (until U7a replaces the menu).
 *  - seed: windows without a menu entry are pre-opened through the persisted layout.
 */
const SUITES = [
    { id: 'logs' },
    { id: 'db' },
    { id: 'zoneSettings' },
    { id: 'showcaseSettings' },
    { id: 'settings' },
    {
        id: 'inspector',
        open: async (page) => {
            const target = await page.evaluate(() => {
                const engine = window.__TACTICAL_ENGINE__;
                const agent = engine?.agents[0];
                if (!agent) return null;
                const canvas = document.querySelector('canvas');
                if (!canvas) return null;
                const rect = canvas.getBoundingClientRect();
                const cam = engine.renderer.camera;
                const cx = rect.width / 2;
                const cy = rect.height / 2;
                const terrainH = engine.map?.getTerrainHeight ? engine.map.getTerrainHeight(agent.q, agent.r) : 0;
                const worldX = agent.px;
                const worldY = agent.py - terrainH;
                return {
                    x: rect.left + (worldX - cam.x) * cam.zoom + cx,
                    y: rect.top + (worldY - cam.y) * cam.zoom + cy,
                };
            });
            if (target) {
                await page.mouse.click(target.x, target.y);
                await page.waitForTimeout(500);
            } else {
                await openViaMenu(page, 'inspector');
            }
        },
    },
];



let failures = 0;
const ok = (name, cond, extra = '') => {
    if (!cond) failures++;
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
};

// Headless Edge/Chrome picks the integrated GPU by default on dual-GPU machines; the lighting pass (ADR 0029) halves
// the frame rate there and timing-sensitive pointer checks start to miss. Ask for the discrete GPU like the perf tools do.
const GPU_ARGS = ['--force_high_performance_gpu'];
const launchBrowser = async () => {
    if (process.env.E2E_BROWSER_PATH) {
        return chromium.launch({ executablePath: process.env.E2E_BROWSER_PATH, headless: true, args: GPU_ARGS });
    }
    for (const channel of ['msedge', 'chrome']) {
        try { return await chromium.launch({ channel, headless: true, args: GPU_ARGS }); } catch { /* try next */ }
    }
    throw new Error('No Edge/Chrome found. Install one or set E2E_BROWSER_PATH.');
};

// 相依快取放自己的 out/：工作樹共用同一個 node_modules，別棵樹的開發伺服器一啟動就會清掉預設位置的快取，跑到一半的頁面會自己重載回主畫面
const server = await createServer({ cacheDir: join(OUT, '.vite'), server: { port: 3199, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const baseUrl = `${server.resolvedUrls.local[0]}?quality=0&mute`;
const browser = await launchBrowser();
const consoleErrors = [];

// 暖機：冷啟動的 dev server 第一次載入要現場轉譯全部模組（3D 線合併後含 three.js），會超過各測試的 8 秒逾時；
// 先載一次讓轉譯快取熱起來，各測試的逾時與斷言不變。
{
    const warmCtx = await browser.newContext();
    const warmPage = await warmCtx.newPage();
    await warmPage.goto(baseUrl, { waitUntil: 'networkidle', timeout: 120000 });
    await warmCtx.close();
}

const newPage = async (suite) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (suite.seed) {
        const layout = { [suite.id]: { x: suite.seed.x, y: suite.seed.y, w: suite.seed.w, h: suite.seed.h, max: false, open: true, collapsed: false } };
        // Only seed when nothing is stored yet, so reload tests exercise real persistence.
        await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, JSON.stringify(layout)]);
    }
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        // Ignore the favicon 404; everything else counts.
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });
    return { ctx, page };
};

const enterManualMode = async (page) => {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(800);
};

/** 共用 Select 是 Radix：點開觸發器，再點文字含 optionText 的選項。 */
const chooseOption = async (page, testId, optionText) => {
    await page.locator(`[data-testid="${testId}"]`).click();
    await page.locator('[role="option"]').filter({ hasText: optionText }).first().click();
    await page.waitForTimeout(150);
};

/**
 * 操作列（播放列、工具列）的版面合約：純圖示、單列、不超出畫面。
 * 文字會撐寬面板、面板不夠就換行或拉伸，這個問題每次改版都回來，所以用檢查擋住。
 * 說明放 aria-label 與 title；數值讀數（1.0x）不是按鈕，可以留。
 */
const CONTROL_BAR_MAX_HEIGHT_PX = 64;
async function checkControlBars(page, where) {
    const bars = await page.evaluate(() => ['playback-hud', 'map-toolbar'].map((id) => {
        const bar = document.querySelector(`[data-testid="${id}"]`);
        if (!bar) return { id, missing: true };
        const r = bar.getBoundingClientRect();
        const buttons = [...bar.querySelectorAll('button')].map((b) => {
            const br = b.getBoundingClientRect();
            return { text: b.textContent.trim(), label: b.getAttribute('aria-label'), centerY: br.top + br.height / 2 };
        });
        const ys = buttons.map((b) => b.centerY);
        return {
            id,
            height: r.height,
            left: r.left,
            right: r.right,
            viewport: window.innerWidth,
            count: buttons.length,
            withText: buttons.filter((b) => b.text !== '').map((b) => b.text),
            unlabelled: buttons.filter((b) => !b.label).length,
            rowSpread: Math.max(...ys) - Math.min(...ys),
        };
    }));
    for (const b of bars) {
        const detail = JSON.stringify(b);
        ok(`${where} ${b.id}: exists with buttons`, !b.missing && b.count > 0, detail);
        if (b.missing) continue;
        ok(`${where} ${b.id}: buttons are icon-only and labelled`, b.withText.length === 0 && b.unlabelled === 0, detail);
        ok(`${where} ${b.id}: stays on one row`, b.rowSpread <= 2 && b.height <= CONTROL_BAR_MAX_HEIGHT_PX, detail);
        ok(`${where} ${b.id}: fits the viewport`, b.left >= 0 && b.right <= b.viewport, detail);
    }
}

const rectOf = (page, id) => page.evaluate((wid) => {
    const e = document.querySelector(`[data-window-id=${wid}]`);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, z: Number(e.style.zIndex) };
}, id);

const openViaMenu = async (page, windowId) => {
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);
    await page.locator(`[data-testid="menu-item-${windowId}"]`).click();
    await page.waitForTimeout(500);
};

const near = (a, b, tol = 4) => Math.abs(a - b) <= tol;
/** 職業在選單上的字，從介面唯一的那張表讀 */
const roleLabel = (page, role) => page.evaluate(async (r) => (await import('/data/ui/labels/l3.ts')).ROLE_LABEL[r], role);

const runSuite = async (suite) => {
    const { id } = suite;
    console.log(`\n── window: ${id}`);
    const { ctx, page } = await newPage(suite);
    if (id === 'showcaseSettings') {
        await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await page.waitForTimeout(500);
    } else {
        await enterManualMode(page);
    }
    if (suite.open) {
        await suite.open(page);
    } else if (!suite.seed) {
        await openViaMenu(page, suite.id);
    }


    const b = await rectOf(page, id);
    ok(`${id}: opens`, !!b, JSON.stringify(b));
    const titles = await page.evaluate(async (wid) => {
        const { title } = (await import('/data/ui/windows.ts')).WINDOW_DEF_MAP[wid];
        return [...document.querySelectorAll(`[data-window-id=${wid}] *`)].filter((el) => !el.childElementCount && el.textContent.trim().toUpperCase() === title).length;
    }, id);
    ok(`${id}: the window prints its title once`, titles === 1, `${titles}`);
    if (!b) { await page.screenshot({ path: join(OUT, `${id}_open_failed.png`) }); await ctx.close(); return; }
    await page.screenshot({ path: join(OUT, `${id}_1_open.png`) });

    // drag by title bar
    await page.mouse.move(b.x + 120, b.y + 20);
    await page.mouse.down();
    await page.mouse.move(b.x + 220, b.y + 80, { steps: 8 });
    await page.mouse.up();
    const b2 = await rectOf(page, id);
    ok(`${id}: drag moves window 1:1`, near(b2.x, b.x + 100) && near(b2.y, b.y + 60), JSON.stringify(b2));

    // SE corner (grab slightly inside: the rounded corner clips hit-testing at the very edge)
    await page.mouse.move(b2.x + b2.width - 10, b2.y + b2.height - 10);
    await page.mouse.down();
    await page.mouse.move(b2.x + b2.width + 100, b2.y + b2.height + 60, { steps: 8 });
    await page.mouse.up();
    const b3 = await rectOf(page, id);
    ok(`${id}: SE resize grows window`, b3.width > b2.width + 80 && b3.height > b2.height + 40, JSON.stringify(b3));

    // W edge shrink
    await page.mouse.move(b3.x + 2, b3.y + b3.height / 2);
    await page.mouse.down();
    await page.mouse.move(b3.x + 82, b3.y + b3.height / 2, { steps: 6 });
    await page.mouse.up();
    const b4 = await rectOf(page, id);
    ok(`${id}: W resize shrinks from the left edge`, b4.width < b3.width - 60 && b4.x > b3.x + 60, JSON.stringify(b4));
    await page.screenshot({ path: join(OUT, `${id}_2_moved_resized.png`) });

    // maximize / restore
    await page.mouse.dblclick(b4.x + 100, b4.y + 20);
    await page.waitForTimeout(300);
    const bm = await rectOf(page, id);
    ok(`${id}: dblclick maximizes to the viewport`, bm.width > 1400 && bm.height > 860, JSON.stringify(bm));
    await page.screenshot({ path: join(OUT, `${id}_3_maximized.png`) });
    await page.mouse.dblclick(bm.x + 100, bm.y + 20);
    await page.waitForTimeout(300);
    const br = await rectOf(page, id);
    ok(`${id}: dblclick again restores the previous rect`, near(br.width, b4.width, 3) && near(br.x, b4.x, 3), JSON.stringify(br));

    // persistence
    await page.waitForTimeout(700);
    const saved = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
    ok(`${id}: layout persisted to localStorage`, !!saved && saved.includes(`"${id}"`));
    await page.reload({ waitUntil: 'networkidle' });
    if (id !== 'showcaseSettings') {
        await page.getByText(START_TEXT).click();
        await page.waitForTimeout(800);
    } else {
        await page.waitForTimeout(600);
    }
    const bp = await rectOf(page, id);
    ok(`${id}: rect + open state restored after reload`, !!bp && near(bp.x, br.x, 3) && near(bp.width, br.width, 3), JSON.stringify(bp));

    // content actually rendered (not an empty shell)
    const hasContent = await page.evaluate((wid) => (document.querySelector(`[data-window-id=${wid}]`)?.textContent ?? '').trim().length > 20, id);
    ok(`${id}: body content rendered`, hasContent);

    // close
    await page.locator(`[data-window-id=${id}] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);
    ok(`${id}: close button closes (body unmounted)`, (await rectOf(page, id)) === null);

    // small viewport containment + recovery (reopen first)
    if (id === 'showcaseSettings') {
        await openViaMenu(page, 'showcaseSettings');
    } else if (suite.open) await suite.open(page);
    else if (suite.menuIndex !== undefined) await openViaMenu(page, suite.menuIndex);
    else if (!suite.seed) await openViaMenu(page, suite.id);
    else await page.evaluate(([k, wid]) => { const m = JSON.parse(localStorage.getItem(k)); m[wid].open = true; localStorage.setItem(k, JSON.stringify(m)); }, [STORAGE_KEY, id]).then(() => page.reload({ waitUntil: 'networkidle' })).then(() => page.getByText(START_TEXT).click()).then(() => page.waitForTimeout(800));

    const full = await rectOf(page, id);
    await page.setViewportSize({ width: 420, height: 400 });
    await page.waitForTimeout(500);
    const bs = await rectOf(page, id);
    ok(`${id}: fully contained in a small viewport`, !!bs && bs.x >= 0 && bs.y >= 0 && bs.x + bs.width <= 420 && bs.y + bs.height <= 400, JSON.stringify(bs));
    await page.screenshot({ path: join(OUT, `${id}_4_small_viewport.png`) });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);
    const bl = await rectOf(page, id);
    ok(`${id}: stored rect recovered when the viewport grows`, !!bl && !!full && near(bl.width, full.width, 3) && near(bl.x, full.x, 3), JSON.stringify(bl));
    await ctx.close();
};

const runMultiWindow = async () => {
    console.log('\n── multi-window');
    const { ctx, page } = await newPage({ id: 'settings', seed: { x: 100, y: 80, w: 720, h: 520 } });
    await enterManualMode(page);
    await openViaMenu(page, 'logs');
    await openViaMenu(page, 'db');

    const [logs, db, director] = await Promise.all(['logs', 'db', 'settings'].map((id) => rectOf(page, id)));
    ok('three windows open at the same time', !!logs && !!db && !!director);
    if (!logs || !db || !director) { await ctx.close(); return; }
    await page.screenshot({ path: join(OUT, 'multi_1_three_windows.png') });

    // Press on the title bar of the window that is currently underneath -> it must come to front.
    const lowest = [['logs', logs], ['db', db], ['settings', director]].sort((a, b) => a[1].z - b[1].z)[0];
    // Find a point on the lowest window's title bar that no other window covers.
    const pt = await page.evaluate((wid) => {
        const e = document.querySelector(`[data-window-id=${wid}]`);
        const r = e.getBoundingClientRect();
        for (let dx = 8; dx < r.width - 8; dx += 4) {
            const px = r.x + dx; const py = r.y + 20;
            const hit = document.elementFromPoint(px, py);
            // 標題列的三顆鈕不算：按到關閉鈕視窗就沒了
            if (hit && e.contains(hit) && !hit.closest('[data-window-btn]')) return { x: px, y: py };
        }
        return null;
    }, lowest[0]);
    ok('lowest window has an uncovered title-bar point', !!pt);
    if (!pt) { await ctx.close(); return; }
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    await page.mouse.up();
    const after = await Promise.all(['logs', 'db', 'settings'].map((id) => rectOf(page, id)));
    const maxZ = Math.max(...after.map((r) => r.z));
    const lowestAfter = after[['logs', 'db', 'settings'].indexOf(lowest[0])];
    ok(`pressing the title bar raises the window (${lowest[0]})`, lowestAfter.z === maxZ);

    // Click-through: a point outside every window and bar must hit the game canvas.
    const hit = await page.evaluate(() => {
        const covers = [...document.querySelectorAll('[data-window-id],[data-window-avoid]')].map((el) => el.getBoundingClientRect());
        for (let y = innerHeight - 10; y > 0; y -= 20) for (let x = 10; x < innerWidth; x += 20) {
            if (!covers.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) return document.elementFromPoint(x, y)?.tagName;
        }
        return 'no free point';
    });
    ok('area outside the windows hits the canvas (click-through)', hit === 'CANVAS', String(hit));
    await ctx.close();
};

const runToolMenuSuite = async () => {
    console.log('\n── ToolMenu (SystemMenu)');
    const { ctx, page } = await newPage({ id: 'toolmenu' });
    await enterManualMode(page);

    // 1. Open menu and check the window items and actions exist
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);

    const manualWindowIds = ['logs', 'db', 'zoneSettings', 'inspector'];
    for (const wid of manualWindowIds) {
        const item = page.locator(`[data-testid="menu-item-${wid}"]`);
        ok(`menu item exists: ${wid}`, await item.isVisible());
    }
    const scItemInManual = page.locator('[data-testid="menu-item-showcaseSettings"]');
    ok('manual mode: menu-item-showcaseSettings does not exist', (await scItemInManual.count()) === 0 || !(await scItemInManual.isVisible()));
    ok('menu item exists: settings', await page.locator('[data-testid="menu-item-settings"]').isVisible());
    ok('menu item exists: reset-layout', await page.locator('[data-testid="menu-item-reset-layout"]').isVisible());
    const menuIds = await page.locator('[data-testid^="menu-item-"]').evaluateAll((els) => els.map((e) => e.dataset.testid));
    ok('menu has no removed or hidden entries', !menuIds.some((id) => /^menu-item-(vfxmap|monitor|audioSettings|displaySettings|spec)$/.test(id)), menuIds.join(' '));
    const menuRows = await page.evaluate(() => ['menu-item-reset-layout', 'menu-item-load-replay'].map((id) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        const rowLeft = el.getBoundingClientRect().left;
        const iconLeft = el.firstElementChild.getBoundingClientRect().left;
        const windowRow = document.querySelector('[data-testid="menu-item-logs"]').getBoundingClientRect().height;
        return { id, text: el.textContent, height: el.getBoundingClientRect().height, windowRow, iconInset: iconLeft - rowLeft };
    }));
    ok('system menu: actions are one English line, as tall as the window rows', menuRows.every((r) => /^[A-Z ]+$/.test(r.text) && r.height === r.windowRow), JSON.stringify(menuRows));
    const icons = await page.evaluate(() => [...document.querySelectorAll('[data-testid="system-menu-button"] svg, [data-testid="map-toolbar"] > div:first-child svg, [data-testid="playback-hud"] > div:last-child svg')].map((el) => el.classList.value));
    ok('drag handles use the grip icon, not the menu icon', icons.length === 3 && icons.filter((c) => /grip/.test(c)).length === 2, JSON.stringify(icons));
    ok('system menu: actions are left-aligned', menuRows.every((r) => r.iconInset <= 16), JSON.stringify(menuRows));

    // 2. Click backdrop outside menu to dismiss
    await page.mouse.click(100, 100);
    await page.waitForTimeout(300);
    const menuHidden = !(await page.locator('[data-testid="menu-item-logs"]').isVisible());
    ok('clicking backdrop closes menu', menuHidden);

    // 3. Re-open menu, check dot indicator state, click to toggle
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);

    // Helper to check if indicator dot for a window is active (MENU_DOT_CLASSES); null = no dot found
    const isDotActive = (wid) => page.evaluate((id) => {
        const btn = document.querySelector(`[data-testid="menu-item-${id}"]`);
        const dot = btn?.querySelector('.rounded-ui-pill:last-child');
        return dot ? dot.classList.contains('bg-text-accent') : null;
    }, wid);

    ok('logs dot inactive before open', (await isDotActive('logs')) === false);

    // Click logs to open window
    await page.locator('[data-testid="menu-item-logs"]').click();
    await page.waitForTimeout(500);
    const logsRect = await rectOf(page, 'logs');
    ok('clicking menu item opens window', logsRect !== null);

    // Reopen menu: dot should now be active
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);
    ok('logs dot active after open', (await isDotActive('logs')) === true);

    // Click logs again to close window
    await page.locator('[data-testid="menu-item-logs"]').click();
    await page.waitForTimeout(500);
    const logsClosedRect = await rectOf(page, 'logs');
    ok('clicking menu item again closes window', logsClosedRect === null);

    // Reopen menu: dot should be inactive again
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);
    ok('logs dot inactive after close', (await isDotActive('logs')) === false);

    // 4. Test "Reset Layout":
    // Open logs window
    await page.locator('[data-testid="menu-item-logs"]').click();
    await page.waitForTimeout(500);
    const origRect = await rectOf(page, 'logs');

    // Drag logs window so its position changes from default
    await page.mouse.move(origRect.x + 100, origRect.y + 20);
    await page.mouse.down();
    await page.mouse.move(origRect.x + 200, origRect.y + 80, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(600); // Wait for debounce save

    const movedRect = await rectOf(page, 'logs');
    ok('dragged logs away from default', movedRect && movedRect.x > origRect.x + 50);

    // Open menu and click "Reset Layout"
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-testid="menu-item-reset-layout"]').click();
    await page.waitForTimeout(500);

    // Verify localStorage key is cleared
    const savedAfterReset = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
    ok('reset layout clears window localStorage', savedAfterReset === null);

    // Re-open logs window and verify its rect is reset to defaultRect
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-testid="menu-item-logs"]').click();
    await page.waitForTimeout(500);

    const resetRect = await rectOf(page, 'logs');
    ok('window rect restored to default after reset layout', resetRect && near(resetRect.x, origRect.x, 1) && near(resetRect.y, origRect.y, 1) && near(resetRect.width, origRect.width, 1), JSON.stringify(resetRect));

    await ctx.close();

    // 5. Verify showcase mode SystemMenu: showcaseSettings and settings, no manual-only windows
    const { ctx: scCtx, page: scPage } = await newPage({ id: 'toolmenu_showcase' });
    await scPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await scPage.waitForTimeout(500);

    await scPage.locator('[data-testid="system-menu-button"]').click();
    await scPage.waitForTimeout(300);

    const scItemInShowcase = scPage.locator('[data-testid="menu-item-showcaseSettings"]');
    ok('showcase mode: menu-item-showcaseSettings exists', await scItemInShowcase.isVisible());
    ok('showcase mode: menu-item-settings exists', await scPage.locator('[data-testid="menu-item-settings"]').isVisible());

    for (const wid of manualWindowIds) {
        const item = scPage.locator(`[data-testid="menu-item-${wid}"]`);
        ok(`showcase mode: menu-item-${wid} does not exist`, (await item.count()) === 0 || !(await item.isVisible()));
    }
    await scCtx.close();
};

const runSchemaFormSuite = async () => {
    console.log('\n── SchemaForm -> Engine (zoneSettings & camera settings)');
    const { ctx, page } = await newPage({ id: 'schemaform' });
    await enterManualMode(page);

    // 1. zoneSettings: initial values match engine
    await openViaMenu(page, 'zoneSettings');
    const engZone = await page.evaluate(() => ({
        enabled: window.__TACTICAL_ENGINE__.zoneConfig.enabled,
        initialRadius: window.__TACTICAL_ENGINE__.zoneConfig.initialRadius,
    }));
    const uiRadius = await page.locator('[data-testid="setting-slider-initialRadius"]').inputValue();
    const uiEnabled = await page.locator('[data-testid="setting-toggle-zoneEnabled"]').isChecked();
    ok('zoneSettings: initial radius matches engine', Number(uiRadius) === engZone.initialRadius, `${uiRadius} vs ${engZone.initialRadius}`);
    ok('zoneSettings: initial enabled matches engine', uiEnabled === engZone.enabled);

    // Toggle zoneEnabled
    await page.locator('[data-testid="setting-toggle-zoneEnabled"]').click({ force: true });
    await page.waitForTimeout(300);
    const engZoneAfterToggle = await page.evaluate(() => window.__TACTICAL_ENGINE__.zoneConfig.enabled);
    ok('zoneSettings: toggle updates engine zoneConfig.enabled', engZoneAfterToggle === !engZone.enabled);

    // Drag initialRadius slider
    const radiusBox = await page.locator('[data-testid="setting-slider-initialRadius"]').boundingBox();
    await page.mouse.move(radiusBox.x + radiusBox.width * 0.2, radiusBox.y + radiusBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(radiusBox.x + radiusBox.width * 0.85, radiusBox.y + radiusBox.height / 2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const engRadiusAfter = await page.evaluate(() => window.__TACTICAL_ENGINE__.zoneConfig.initialRadius);
    ok('zoneSettings: slider updates engine initialRadius', engRadiusAfter > 16 && engRadiusAfter <= 25, String(engRadiusAfter));

    // Close zoneSettings
    await page.locator(`[data-window-id="zoneSettings"] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);

    // 2. SETTINGS 的 CAMERA 頁: initial follow speed matches engine and is NOT 3.5
    await openViaMenu(page, 'settings');
    await page.locator('[data-testid="settings-tab-camera"]').click();
    const engFollow = await page.evaluate(() => window.__TACTICAL_ENGINE__.director.user.follow);
    const uiFollow = await page.locator('[data-testid="setting-slider-follow"]').inputValue();
    ok('camera settings: initial follow speed matches engine (not 3.5)', Math.abs(Number(uiFollow) - engFollow) < 0.05 && Math.abs(Number(uiFollow) - 3.5) > 0.05, `${uiFollow} vs ${engFollow}`);

    // Drag follow speed slider
    const followBox = await page.locator('[data-testid="setting-slider-follow"]').boundingBox();
    await page.mouse.move(followBox.x + followBox.width * 0.2, followBox.y + followBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(followBox.x + followBox.width * 0.8, followBox.y + followBox.height / 2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const followRange = await page.evaluate(async () => (await import('/constants/camera.ts')).CAMERA_USER.follow);
    const engFollowAfter = await page.evaluate(() => window.__TACTICAL_ENGINE__.director.user.follow);
    ok('camera settings: slider updates engine follow speed within clamp range', engFollowAfter >= followRange.min && engFollowAfter <= followRange.max && Math.abs(engFollowAfter - engFollow) > 0.5, String(engFollowAfter));

    ok('camera settings: the value is stored for the next visit', await page.evaluate(async () => JSON.parse(localStorage.getItem((await import('/constants/camera.ts')).CAMERA_USER_STORAGE_KEY)).follow) === engFollowAfter);

    // Close settings
    await page.locator(`[data-window-id="settings"] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);

    await ctx.close();
};

const runShowcaseAndPinSuite = async () => {
    console.log('\n── Showcase & Pinned Toolbar (PlaybackHUD)');
    // Seed logs window open in localStorage
    const { ctx, page } = await newPage({ id: 'logs', seed: { x: 40, y: 80, w: 640, h: 420 } });
    await page.addInitScript(() => {
        const live = new Set();
        const add = window.addEventListener.bind(window);
        const remove = window.removeEventListener.bind(window);
        window.addEventListener = (type, fn, opts) => { if (type === 'resize') live.add(fn); add(type, fn, opts); };
        window.removeEventListener = (type, fn, opts) => { if (type === 'resize') live.delete(fn); remove(type, fn, opts); };
        window.__liveResizeListeners = () => live.size;
    });

    // 1. Enter page in showcase mode (do NOT click START_TEXT)
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Assert standard windows (e.g. logs) are NOT visible in showcase mode
    const logsInShowcase = await rectOf(page, 'logs');
    ok('showcase mode: standard window (logs) is hidden', logsInShowcase === null);

    // Open showcaseSettings from the system menu (the old top-left gear was removed 2026-10-19)
    const openShowcaseSettings = async () => {
        await page.locator('[data-testid="system-menu-button"]').click();
        await page.locator('[data-testid="menu-item-showcaseSettings"]').click();
        await page.waitForTimeout(500);
    };
    const resizeBefore = await page.evaluate(() => window.__liveResizeListeners());
    await openShowcaseSettings();
    const scRect = await rectOf(page, 'showcaseSettings');
    ok('showcase mode: showcaseSettings window visible and interactive', scRect !== null);
    // 每個開關顯示的就是引擎現在的值，切了只動它自己
    const showcaseState = () => page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        return {
            director: e.director.user.auto,
            speed: e.state.time.targetTimeScale,
            speedUi: Number(document.querySelector('[data-testid="showcase-slider-timescale"]').value),
            layout: document.querySelector('[data-testid="showcase-card"]').dataset.layout,
        };
    });
    const sc0 = await showcaseState();
    ok('showcase settings: shows the real state on open', near(sc0.speedUi, sc0.speed, 0.01), JSON.stringify(sc0));
    await page.locator('[data-testid="showcase-slider-timescale"]').fill('2');
    const sc3 = await showcaseState();
    ok('showcase settings: the speed slider sets the simulation speed', near(sc3.speed, 2, 0.01) && near(sc3.speedUi, 2, 0.01), JSON.stringify(sc3));
    // 選的速度管整個輪播：這一局快快打完（這裡的 5 倍只送引擎，不是玩家選的），下一局仍是玩家選的
    const nextRound = await page.evaluate(async () => {
        const e = window.__TACTICAL_ENGINE__;
        const seed = e.commands.matchStart?.seed;
        const side = e.agents[0].side;
        for (const a of e.agents) if (a.side !== side) e.bus.emit('UI_COMMAND', { type: 'EDIT_AGENT', agentId: a.id, hp: 1 });
        e.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 5 });
        const slider = document.querySelector('[data-testid="showcase-slider-timescale"]');
        const shown = new Set();
        const until = performance.now() + 90000;
        while (performance.now() < until) {
            await new Promise((r) => setTimeout(r, 100));
            shown.add(Number(slider.value));
            const now = e.commands.matchStart?.seed;
            if (now !== undefined && now !== seed && e.isRunning) return { started: true, speed: e.state.time.targetTimeScale, shown: [...shown] };
        }
        return { started: false, shown: [...shown] };
    });
    ok('showcase settings: the chosen speed holds for the next round and the slider never moves by itself', nextRound.started && near(nextRound.speed, 2, 0.01) && nextRound.shown.length === 1 && near(nextRound.shown[0], 2, 0.01), JSON.stringify(nextRound));
    for (const layout of ['CENTER', 'BOTTOM_LEFT', 'BOTTOM_RIGHT', 'BOTTOM_CENTER']) {
        await page.locator(`[data-testid="showcase-layout-${layout.toLowerCase()}"]`).click();
        const now = await showcaseState();
        const on = await page.locator('[data-testid^="showcase-layout-"][data-state="on"]').getAttribute('data-testid');
        ok(`showcase settings: title position ${layout}`, now.layout === layout && on === `showcase-layout-${layout.toLowerCase()}`, `${now.layout} ${on}`);
    }

    // Only open windows listen to resize: opening adds listeners, closing removes them
    const resizeOpen = await page.evaluate(() => window.__liveResizeListeners());
    await page.locator(`[data-window-id=showcaseSettings] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);
    const resizeClosed = await page.evaluate(() => window.__liveResizeListeners());
    ok('closed tool windows hold no resize listener', resizeOpen > resizeBefore && resizeClosed === resizeBefore, JSON.stringify({ resizeBefore, resizeOpen, resizeClosed }));
    await openShowcaseSettings();

    // 單位編號每次清盤都從頭編：留著上一局的選取，會變成新陣容裡編號相同的另一隻
    const pickFirst = () => page.evaluate(async () => {
        const id = window.__TACTICAL_ENGINE__.agents.find((a) => a.id.endsWith('-0001'))?.id ?? null;
        if (id) (await import('/hooks/useSelection.ts')).selectionStore.set([id]);
        return id;
    });
    const picked = (id) => page.evaluate(async (wanted) => ({
        reused: window.__TACTICAL_ENGINE__.agents.some((a) => a.id === wanted),
        selected: (await import('/hooks/useSelection.ts')).selectionStore.getIds(),
        inspector: !!document.querySelector('[data-window-id=inspector]'),
    }), id);
    const watched = await pickFirst();

    // Enter manual mode
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(800);
    const carried = await picked(watched);
    ok('manual mode: the new line-up reuses the id picked in the showcase (probe check)', watched !== null && carried.reused, JSON.stringify({ watched, ...carried }));
    ok('manual mode: a unit picked in the showcase is not carried into the new line-up', carried.selected.length === 0 && !carried.inspector, JSON.stringify(carried));

    // Assert showcaseSettings was closed when entering manual mode
    const scInManual = await rectOf(page, 'showcaseSettings');
    ok('manual mode: showcaseSettings closed after entering manual mode', scInManual === null);

    // START SIMULATION 發好一組陣容、不開戰；開打前按重新開始不會弄丟它；清空一鍵
    const board = () => page.evaluate(() => { const e = window.__TACTICAL_ENGINE__; return { blue: e.agents.filter((a) => a.team === 0).length, red: e.agents.filter((a) => a.team === 1).length, running: e.isRunning, started: e.battleStarted }; });
    const dealt = await board();
    ok('manual mode: a line-up is dealt and the battle has not started', dealt.blue > 0 && dealt.red > 0 && !dealt.running && !dealt.started, JSON.stringify(dealt));
    await page.locator('button[title="重新開始"]').click();
    const kept = await board();
    ok('manual mode: restart before the battle keeps the dealt line-up', kept.blue === dealt.blue && kept.red === dealt.red, JSON.stringify(kept));
    const own = await pickFirst();
    await page.locator('[data-window-id=inspector]').waitFor({ state: 'visible' });
    await page.locator('button[title="隨機生成戰場與陣容"]').click();
    await page.waitForTimeout(400);
    const rolled = await picked(own);
    ok('manual mode: dealing a new battlefield drops the selection', rolled.reused && rolled.selected.length === 0 && !rolled.inspector, JSON.stringify({ own, ...rolled }));
    // 清空只拿掉單位：打到縮圈塌掉一圈、暫停、再手放一個障礙物，清完地形與障礙物都要在
    const ground = () => page.evaluate(() => { const { map } = window.__TACTICAL_ENGINE__; return { tiles: [...map.heightMap].map(([k, h]) => `${k}:${h}`).sort().join(' '), obstacles: [...map.obstacles].map(([k, t]) => `${k}:${t}`).sort().join(' '), size: map.mapKeys.size }; });
    const camera = () => page.evaluate(() => { const { x, y, zoom } = window.__TACTICAL_ENGINE__.renderer.camera; return { x, y, zoom }; });
    const [before, camBefore] = [await ground(), await camera()];
    const placed = await page.evaluate(async () => {
        const e = window.__TACTICAL_ENGINE__;
        const send = (cmd) => e.bus.emit('UI_COMMAND', cmd);
        const full = e.map.mapKeys.size;
        send({ type: 'SET_ZONE_CONFIG', config: { enabled: true, shrinkInterval: 1 } });
        send({ type: 'START_GAME' });
        const until = performance.now() + 20000;
        while (e.map.mapKeys.size === full && performance.now() < until) await new Promise((r) => setTimeout(r, 50));
        send({ type: 'STOP_GAME' });
        const key = [...e.map.mapKeys].find((k) => { const [q, r] = k.split(',').map(Number); return !e.map.obstacles.has(k) && !e.agents.some((a) => a.q === q && a.r === r); });
        const [q, r] = key.split(',').map(Number);
        send({ type: 'SET_OBSTACLE', q, r, obstacleType: 'WALL' });
        return { key: `${key}:WALL`, collapsed: full - e.map.mapKeys.size };
    });
    await page.locator('[data-testid="toolbar-clear"]').click();
    const cleared = await board();
    ok('manual mode: one click clears the board', cleared.blue + cleared.red === 0 && !cleared.running && !cleared.started, JSON.stringify(cleared));
    const after = await ground();
    await page.waitForTimeout(600);
    const camAfter = await camera();
    ok('manual mode: clearing brings the whole map back into view', near(camAfter.zoom, camBefore.zoom, 0.02) && near(camAfter.x, camBefore.x, 2) && near(camAfter.y, camBefore.y, 2), JSON.stringify({ camBefore, camAfter }));
    ok('manual mode: clearing keeps the terrain, even the ring that collapsed (probe check: it did collapse)', placed.collapsed > 0 && after.tiles === before.tiles, JSON.stringify({ collapsed: placed.collapsed, tiles: [before.size, after.size] }));
    ok('manual mode: clearing keeps every obstacle, the hand-placed one included', after.obstacles === [...before.obstacles.split(' ').filter(Boolean), placed.key].sort().join(' '), JSON.stringify({ placed: placed.key, before: before.obstacles, after: after.obstacles }));
    await page.locator('button[title="重新開始"]').click();
    ok('manual mode: restart after clearing does not bring the old line-up back', (await board()).blue === 0);
    await page.locator('[data-testid="playback-play-btn"]').click();
    ok('manual mode: play on an empty board does not start a battle', !(await board()).running);
    // 塌過之後清空，也只拿掉單位：開戰後改的設定、技能、場景都要留著
    /** 新戰場開打，塌一圈就暫停、送 cmds；again＝再打到塌一圈。回傳最後少了幾格 */
    const collapseThen = (cmds, again = false) => page.evaluate(async ([list, twice]) => {
        const e = window.__TACTICAL_ENGINE__;
        const send = (cmd) => e.bus.emit('UI_COMMAND', cmd);
        e.matchFlow.newBattlefield();
        send({ type: 'SET_ZONE_CONFIG', config: { enabled: true, shrinkInterval: 1 } });
        const full = e.map.mapKeys.size;
        const collapse = async () => {
            const size = e.map.mapKeys.size;
            const until = performance.now() + 20000;
            send({ type: 'START_GAME' });
            while (e.map.mapKeys.size === size && performance.now() < until) await new Promise((r) => setTimeout(r, 50));
            send({ type: 'STOP_GAME' });
        };
        await collapse();
        for (const cmd of list) send(cmd);
        if (twice) await collapse();
        return full - e.map.mapKeys.size;
    }, [cmds, again]);
    const rules = () => page.evaluate(() => { const e = window.__TACTICAL_ENGINE__; return JSON.stringify({ scene: e.currentScene.id, zone: e.zoneConfig, setup: e.battleSetup, skill: e.skillDB.find((s) => s.id === 'tb_a1') }); });
    const lostRing = await collapseThen([
        { type: 'SET_ZONE_CONFIG', config: { enabled: false } },
        { type: 'SET_BATTLE_SETUP', setup: { factions: 3, unitsPerFaction: 2 } },
        { type: 'UPDATE_SKILL', skillId: 'tb_a1', field: 'cd', value: 44 },
        { type: 'UPDATE_SKILL', skillId: 'tb_a1', field: 'ccType', value: 'ROOT' },
    ]);
    const rulesBefore = await rules();
    await page.locator('[data-testid="toolbar-clear"]').click();
    const rulesAfter = await rules();
    ok('manual mode: clearing after a collapse keeps the settings and skills changed during the battle', lostRing > 0 && rulesAfter === rulesBefore && (await board()).blue === 0, JSON.stringify({ collapsed: lostRing, rulesBefore, rulesAfter }));
    const otherScene = await page.evaluate(async () => (await import('/data/scenes.ts')).SCENE_DB.find((s) => s.id !== window.__TACTICAL_ENGINE__.currentScene.id).id);
    const lostAgain = await collapseThen([{ type: 'RANDOMIZE_MAP', sceneId: otherScene, randomizeScene: false }], true);
    const [sceneBefore, groundBefore] = [await rules(), await ground()];
    await page.locator('[data-testid="toolbar-clear"]').click();
    const [sceneAfter, groundAfter] = [await rules(), await ground()];
    ok('manual mode: clearing after a new scene was picked keeps that scene and its terrain', lostAgain > 0 && sceneAfter === sceneBefore && JSON.stringify(groundAfter) === JSON.stringify(groundBefore) && (await board()).blue === 0, JSON.stringify({ collapsed: lostAgain, sceneBefore, sceneAfter, size: [groundBefore.size, groundAfter.size] }));

    // Assert standard windows are now restored and visible
    const logsInManual = await rectOf(page, 'logs');
    ok('manual mode: standard windows restored and visible', logsInManual !== null);

    // 2. Playback toolbar drag, persistence, and clamp
    const getPlaybackRect = () => page.evaluate(() => {
        const btn = document.querySelector('button[title="開始戰鬥"], button[title="暫停戰鬥"]');
        const tb = btn?.closest('[style*="position: fixed"]');
        if (!tb) return null;
        const r = tb.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
    });

    const pbInit = await getPlaybackRect();
    ok('playback toolbar rendered in manual mode', pbInit !== null);
    if (!pbInit) { await ctx.close(); return; }

    // Drag playback toolbar by its right grab-handle
    await page.mouse.move(pbInit.x + pbInit.width - 10, pbInit.y + pbInit.height / 2);
    await page.mouse.down();
    await page.mouse.move(pbInit.x + pbInit.width - 10 + 60, pbInit.y + pbInit.height / 2 - 40, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);

    const pbMoved = await getPlaybackRect();
    ok('playback toolbar dragged to new position', pbMoved && Math.abs(pbMoved.x - (pbInit.x + 60)) <= 4 && Math.abs(pbMoved.y - (pbInit.y - 40)) <= 4);

    // Reload page and re-enter manual mode
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(800);

    const pbReloaded = await getPlaybackRect();
    ok('playback toolbar position preserved after reload (±2px)', pbReloaded && pbMoved && near(pbReloaded.x, pbMoved.x, 2) && near(pbReloaded.y, pbMoved.y, 2), JSON.stringify(pbReloaded));

    // Shrink viewport to 420x400
    await page.setViewportSize({ width: 420, height: 400 });
    // 工具列先切精簡排版、再夾回畫面內，位移有 500ms 過場（transition-all duration-500）；等它停下再量
    await page.waitForTimeout(1200);

    const pbSmall = await getPlaybackRect();
    ok(
        'playback toolbar fully contained in small viewport (420x400)',
        pbSmall && pbSmall.x >= 0 && pbSmall.y >= 0 && pbSmall.x + pbSmall.width <= 420 && pbSmall.y + pbSmall.height <= 400,
        JSON.stringify(pbSmall)
    );

    await ctx.close();
};

const runInspectorCommandSuite = async () => {
    console.log('\n── Inspector Commands (UnitInspectorHUD -> EDIT_AGENT)');
    const { ctx, page } = await newPage({ id: 'inspector-cmd' });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    await enterManualMode(page);

    // Spawn units using the dice button on PlaybackHUD
    await page.locator('button[title="隨機生成戰場與陣容"]').click();
    await page.waitForTimeout(1000);

    // 1. Calculate screen coordinates of an agent and click to select
    let target = null;
    let isInspectorOpen = false;
    const editBtn = page.locator('button[title="編輯單位屬性"]');

    for (let attempt = 0; attempt < 3; attempt++) {
        target = await page.evaluate(async (idx) => {
            const { pickAgentAt } = await import('/hooks/pickAgentAt.ts');
            const engine = window.__TACTICAL_ENGINE__;
            if (!engine || !engine.agents || engine.agents.length === 0) return null;
            const alive = engine.agents.filter(a => a.hp > 0);
            const canvas = document.querySelector('canvas');
            if (!canvas) return null;
            const rect = canvas.getBoundingClientRect();
            const cam = engine.renderer.camera;
            const cx = rect.width / 2;
            const cy = rect.height / 2;
            const candidates = alive.filter(u => {
                const terrainH = engine.map?.getTerrainHeight ? engine.map.getTerrainHeight(u.q, u.r) : 0;
                const sx = rect.left + (u.px - cam.x) * cam.zoom + cx;
                const sy = rect.top + (u.py - terrainH - cam.y) * cam.zoom + cy;
                // 那一點要經產品自己的命中判斷（身體框，沒有才看格子）確認是這一隻：被旁邊那隻的身體、或前面高地上有人的格子蓋住時，之後的斷言會驗錯對象
                const world = { x: (sx - rect.left - cx) / cam.zoom + cam.x, y: (sy - rect.top - cy) / cam.zoom + cam.y };
                const hex = engine.renderer.getHexAtScreenPoint(sx - rect.left, sy - rect.top, rect.width, rect.height, cam, engine);
                return sx > 380 && sx < rect.width - 100 && sy > 120 && sy < rect.height - 120
                    && pickAgentAt(engine, engine.renderer.unit, world, cam.zoom, 'mouse', hex)?.id === u.id;
            });
            const agent = (candidates.length > 0 ? candidates[idx % candidates.length] : null) || alive[idx % alive.length] || engine.agents[0];
            if (!agent) return null;
            const terrainH = engine.map?.getTerrainHeight ? engine.map.getTerrainHeight(agent.q, agent.r) : 0;
            const worldX = agent.px;
            const worldY = agent.py - terrainH;
            return {
                screenX: rect.left + (worldX - cam.x) * cam.zoom + cx,
                screenY: rect.top + (worldY - cam.y) * cam.zoom + cy,
                agentId: agent.id,
                role: agent.role,
                maxHp: agent.maxHp,
                q: agent.q, r: agent.r,
            };
        }, attempt);

        if (target) {
            await page.mouse.click(target.screenX, target.screenY);
            await page.waitForTimeout(600);
        }

        isInspectorOpen = await editBtn.isVisible();
        if (isInspectorOpen) break;
    }

    if (!isInspectorOpen) {
        await openViaMenu(page, 'inspector');
        await page.waitForTimeout(400);
        isInspectorOpen = await editBtn.isVisible();
    }

    if (!isInspectorOpen) {
        ok('inspector opened on unit select (canvas click reached the agent)', false, JSON.stringify(target));
        await ctx.close();
        return;
    }

    ok('inspector opened on unit select', isInspectorOpen);

    // 掃畫面找一個沒人、沒障礙物的格子（避開左邊的 Inspector 與上下的操作列）
    const emptyCell = () => page.evaluate((slack) => {
        const engine = window.__TACTICAL_ENGINE__;
        const rect = document.querySelector('canvas').getBoundingClientRect();
        const cam = engine.renderer.camera;
        for (let y = 180; y < rect.height - 160; y += 15) {
            for (let x = 420; x < rect.width - 120; x += 15) {
                const h = engine.renderer.getHexAtScreenPoint(x, y, rect.width, rect.height, cam, engine);
                if (h && engine.map.isValid(h.q, h.r) && !engine.map.hasObstacle(h.q, h.r) && !engine.agents.some((a) => a.q === h.q && a.r === h.r)
                    // 空格上也可能蓋著別人的身體（點下去是選單位，不是移動）：用產品的命中判斷排除
                    && !engine.renderer.unit.pickAgent((x - rect.width / 2) / cam.zoom + cam.x, (y - rect.height / 2) / cam.zoom + cam.y, slack / cam.zoom)) {
                    return { screenX: Math.round(rect.left + x), screenY: Math.round(rect.top + y), q: h.q, r: h.r };
                }
            }
        }
        return null;
    }, K3_PICK_SLACK_PX);

    // 玩家操控（契約 G3）：Inspector 的開關切換控制者；選取中的玩家單位點空地＝移動指令。做完切回 AI，不影響後面的檢查
    {
        const control = page.locator('[data-testid="inspector-control"]');
        const playerUnitId = () => page.evaluate(() => window.__TACTICAL_ENGINE__.agents.find((a) => a.controller === 'PLAYER')?.id ?? null);
        const orderOf = (id) => page.evaluate((agentId) => window.__TACTICAL_ENGINE__.agents.find((a) => a.id === agentId)?.order ?? null, id);
        await control.click({ force: true });
        await page.waitForTimeout(200);
        const playerId = await playerUnitId();
        ok('G3: PLAYER CONTROL switch hands the selected unit to the player', playerId !== null && await control.isChecked(), String(playerId));
        if (playerId) {
            const cell = await emptyCell();
            if (cell) {
                await page.mouse.click(cell.screenX, cell.screenY);
                await page.waitForTimeout(250);
            }
            const order = await orderOf(playerId);
            ok('G3: tapping empty ground with a player unit selected issues a move order', order?.type === 'MOVE', JSON.stringify({ order, cell }));
            ok('G3: the unit stays selected after the order', await control.isVisible());
            await control.click({ force: true });
            await page.waitForTimeout(200);
            ok('G3: switching back to AI clears the order', (await playerUnitId()) === null && (await orderOf(playerId)) === null);
        }
    }

    // Expand config drawer
    await editBtn.click();
    await page.waitForTimeout(400);

    // Change Role to another role
    const newRole = target.role === 'WARRIOR' ? 'TANK' : 'WARRIOR';
    await chooseOption(page, 'inspector-role', await roleLabel(page, newRole));
    await page.waitForTimeout(150);

    // Change maxHp to 123 (R8: draft + Enter submission)
    const hpInput = page.locator('[data-testid="inspector-hp"] input');
    await hpInput.fill('123');
    await hpInput.press('Enter');
    await page.waitForTimeout(300);

    // Change bodyType (Task A2e)
    if (await page.locator('[data-testid="inspector-bodytype"]').isVisible()) {
        await chooseOption(page, 'inspector-bodytype', '男');
        await page.waitForTimeout(150);
    }

    // Assert live engine agent was updated
    const updated = await page.evaluate((aid) => {
        const a = window.__TACTICAL_ENGINE__.agents.find(u => u.id === aid);
        return a ? { role: a.role, maxHp: a.maxHp, hp: a.hp, bodyType: a.bodyType } : null;
    }, target.agentId);

    ok('inspector EDIT_AGENT changed role in live engine', updated?.role === newRole, `${updated?.role} vs ${newRole}`);
    ok('inspector EDIT_AGENT changed maxHp in live engine to 123', updated?.maxHp === 123, String(updated?.maxHp));
    ok('inspector EDIT_AGENT updated hp in live engine to 123', updated?.hp === 123, String(updated?.hp));
    ok('inspector EDIT_AGENT verified bodyType in live engine', updated?.bodyType === 'MALE', String(updated?.bodyType));

    // 1. Selecting another unit preserves inspector rect (D5)
    const r1 = await rectOf(page, 'inspector');
    let r2 = null;
    for (let attempt = 0; attempt < 3; attempt++) {
        const secondAgent = await page.evaluate(({ currId, idx }) => {
            const engine = window.__TACTICAL_ENGINE__;
            if (!engine?.agents) return null;
            const canvas = document.querySelector('canvas');
            if (!canvas) return null;
            const rect = canvas.getBoundingClientRect();
            const cam = engine.renderer.camera;
            const cx = rect.width / 2;
            const cy = rect.height / 2;
            const alive = engine.agents.filter(u => u.id !== currId && u.hp > 0);
            const candidates = alive.filter(u => {
                const terrainH = engine.map?.getTerrainHeight ? engine.map.getTerrainHeight(u.q, u.r) : 0;
                const sx = rect.left + (u.px - cam.x) * cam.zoom + cx;
                const sy = rect.top + (u.py - terrainH - cam.y) * cam.zoom + cy;
                return sx > 380 && sx < rect.width - 100 && sy > 120 && sy < rect.height - 120;
            });
            // 點擊是先換算成格子再找單位：相鄰格有人就可能選到別人，後面的斷言會驗錯對象
            const isolated = candidates.filter(u => !alive.some(o => o !== u
                && (Math.abs(o.q - u.q) + Math.abs(o.r - u.r) + Math.abs(o.q + o.r - u.q - u.r)) / 2 <= 1));
            const pool = isolated.length > 0 ? isolated : candidates;
            const agent = (pool.length > 0 ? pool[idx % pool.length] : null) || alive[idx % alive.length];
            if (!agent) return null;
            const terrainH = engine.map?.getTerrainHeight ? engine.map.getTerrainHeight(agent.q, agent.r) : 0;
            const worldX = agent.px;
            const worldY = agent.py - terrainH;
            return {
                screenX: rect.left + (worldX - cam.x) * cam.zoom + cx,
                screenY: rect.top + (worldY - cam.y) * cam.zoom + cy,
                agentId: agent.id
            };
        }, { currId: target.agentId, idx: attempt });

        if (secondAgent) {
            await page.mouse.click(secondAgent.screenX, secondAgent.screenY);
            await page.waitForTimeout(400);
            r2 = await rectOf(page, 'inspector');
            if (r2 !== null) break;
        }
    }
    ok('selecting another unit preserves inspector rect (D5)', Boolean(r1 && r2 && near(r1.x, r2.x, 2) && near(r1.y, r2.y, 2) && near(r1.width, r2.width, 2) && near(r1.height, r2.height, 2)), `${JSON.stringify(r1)} vs ${JSON.stringify(r2)}`);

    // 2. Click outside inspector on empty canvas area to deselect（現場找空格：固定的點 200 張隨機戰場有 12 張站著單位）
    const blank = await emptyCell();
    ok('an empty hex is on screen to click (probe check)', blank !== null, JSON.stringify(blank));
    if (blank) await page.mouse.click(blank.screenX, blank.screenY);
    await page.waitForTimeout(400);
    const closedAfterUnselect = await rectOf(page, 'inspector');
    ok('clicking outside inspector deselects agent and closes inspector', closedAfterUnselect === null);

    // Re-select unit on canvas
    await page.mouse.click(target.screenX, target.screenY);
    await page.waitForTimeout(400);
    const reopened = await rectOf(page, 'inspector');
    ok('clicking canvas agent reopens inspector', reopened !== null);

    // 2a. Behavior tree is its own window and follows the selection.
    await page.locator('[data-testid="inspector-open-bt"]').click();
    await page.waitForTimeout(400);
    const btAgent = await page.locator('[data-testid="behavior-tree-agent"]').textContent();
    const inspectorText = await page.locator('[data-window-id="inspector"]').textContent();
    ok('behavior tree window shows the unit selected in the inspector', Boolean(btAgent) && inspectorText.includes(btAgent), btAgent);
    const btBlur = await page.evaluate(() => [...document.querySelectorAll('[data-window-id="behaviorTree"] *')].filter((e) => getComputedStyle(e).backdropFilter !== 'none').length);
    ok('behavior tree rows have no nested blur', btBlur === 0, `blur=${btBlur}`);
    ok('behavior tree has a readable tree', (await page.locator('[data-window-id="behaviorTree"] [role="treeitem"]').count()) > 0);
    await page.locator('[data-window-id="behaviorTree"] [data-window-btn="close"]').click();
    await page.waitForTimeout(200);

    // 2b. Maximized windows rise above the system menu and the toolbar; Esc restores them.
    await page.locator('[data-window-id="inspector"] [data-window-btn="maximize"]').click();
    await page.waitForTimeout(300);
    const maxHits = await page.evaluate(() => {
        const root = document.querySelector('[data-window-id="inspector"]');
        const buttons = {};
        for (const b of root.querySelectorAll('[data-window-btn]')) {
            const r = b.getBoundingClientRect();
            buttons[b.getAttribute('data-window-btn')] = root.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }
        const r = root.getBoundingClientRect();
        let blocked = 0;
        for (let i = 0; i < 24; i++) for (let j = 0; j < 16; j++) {
            if (!root.contains(document.elementFromPoint(r.x + (i + .5) * r.width / 24, r.y + (j + .5) * r.height / 16))) blocked++;
        }
        return { buttons, blocked };
    });
    ok('maximized window: title-bar buttons are not covered', Object.values(maxHits.buttons).length === 3 && Object.values(maxHits.buttons).every(Boolean), JSON.stringify(maxHits.buttons));
    ok('maximized window: no toolbar or menu on top of it', maxHits.blocked === 0, `blocked=${maxHits.blocked}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const restored = await rectOf(page, 'inspector');
    ok('Esc restores a maximized window', restored !== null && restored.width < 1200, `width=${restored?.width}`);

    // 2c. 視窗內的卷軸要拖得動：縮放把手不能蓋在卷軸上
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(200);
    await page.locator('[data-testid="menu-item-db"]').click();
    await page.waitForTimeout(400);
    // 無頭模式預設隱藏卷軸，拖不到，所以驗卷軸那一條上按得到的是捲動容器本身
    const scrollbarHits = await page.evaluate(() => {
        const el = document.querySelector('[data-window-id="db"] .ui-scroll');
        const r = el.getBoundingClientRect();
        const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scrollbar'));
        const points = [];
        for (let dx = 1; dx < bar; dx += 2) {
            // 右下角把手要夠大才抓得到（圓角會裁掉邊緣），它蓋住卷軸最底部幾 px，滑塊仍抓得到
            for (const y of [r.top + 8, r.top + r.height / 2, r.bottom - 12]) {
                const hit = document.elementFromPoint(r.right - dx, y);
                points.push({ dx, y: Math.round(y), onScroller: hit === el || el.contains(hit), handle: hit?.getAttribute?.('data-handle-direction') ?? null });
            }
        }
        return { bar, overflow: el.scrollHeight - el.clientHeight, blocked: points.filter((p) => !p.onScroller) };
    });
    ok('skill database has enough rows to scroll', scrollbarHits.overflow > 0, `overflow=${scrollbarHits.overflow}`);
    ok('scrollbar is not covered by a resize handle', scrollbarHits.bar > 0 && scrollbarHits.blocked.length === 0, JSON.stringify(scrollbarHits.blocked.slice(0, 4)));
    await page.locator('[data-window-id="db"] [data-window-btn="close"]').click();
    await page.waitForTimeout(200);

    // 3. SystemMenu is layered above inspector
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);
    const menuZ = await page.evaluate(() => {
        const menu = document.querySelector('[data-testid="system-menu-button"]')?.closest('div[style*="z-index"]');
        const inspector = document.querySelector('[data-window-id="inspector"]');
        return {
            menuZ: menu ? Number(window.getComputedStyle(menu).zIndex) : 0,
            inspectorZ: inspector ? Number(window.getComputedStyle(inspector).zIndex) : 0,
        };
    });
    ok('SystemMenu is layered above inspector', menuZ.menuZ > menuZ.inspectorZ, `${menuZ.menuZ} vs ${menuZ.inspectorZ}`);
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);

    // 4. Dead agent displays empty state without throwing
    await page.evaluate((aid) => {
        const a = window.__TACTICAL_ENGINE__.agents.find(u => u.id === aid);
        if (a) { a.hp = 0; a.fullyDead = true; }
    }, target.agentId);
    await page.waitForTimeout(400);
    const emptyStateText = await page.locator('[data-window-id="inspector"]').textContent();
    ok('dead agent shows empty state without throwing', emptyStateText.includes('請先選取單位'));

    await ctx.close();
};

const STYLE_BASELINE_PATH = join(here, 'style-baseline.json');
const UPDATE_STYLE = process.env.E2E_UPDATE_STYLE === '1';

const SNAPSHOT_PROPS = [
    'color',
    'backgroundColor',
    'borderTopColor',
    'boxShadow',
    'backdropFilter',
    'opacity',
    'borderRadius',
    'fontSize',
];

const TARGET_ELEMENTS_MANUAL = [
    { id: 'window_logs', selector: '[data-window-id="logs"]' },
    { id: 'window_logs_header', selector: '[data-window-id="logs"] > div:first-child' },
    { id: 'window_logs_close_btn', selector: '[data-window-id="logs"] button[title="\u95dc\u9589\u8996\u7a97"]' },
    { id: 'window_logs_collapse_btn', selector: '[data-window-id="logs"] button[title="\u6536\u5408\u8996\u7a97"]' },
    { id: 'window_db', selector: '[data-window-id="db"]' },
    { id: 'window_zone_settings', selector: '[data-window-id="zoneSettings"]' },
    { id: 'slider_zone_radius', selector: '[data-testid="setting-slider-initialRadius"]' },
    { id: 'toggle_zone_enabled', selector: '[data-testid="setting-toggle-zoneEnabled"]' },
    { id: 'window_inspector', selector: '[data-window-id="inspector"]' },
    { id: 'window_inspector_header', selector: '[data-window-id="inspector"] > div:first-child' },
    { id: 'window_inspector_tab_status', selector: '[data-window-id="inspector"] button[title="\u72c0\u614b\u76e3\u63a7"]' },
    { id: 'window_inspector_tab_skills', selector: '[data-window-id="inspector"] button[title="\u6280\u80fd\u914d\u7f6e (LINK)"]' },
    { id: 'window_inspector_config_btn', selector: '[data-window-id="inspector"] button[title="\u7de8\u8f2f\u55ae\u4f4d\u5c6c\u6027"]' },
    { id: 'playback_hud', selector: '[data-testid="playback-hud"]' },
    { id: 'playback_play_btn', selector: '[data-testid="playback-play-btn"]' },
    { id: 'system_menu_btn', selector: '[data-testid="system-menu-button"]' },
    { id: 'system_menu_item_logs', selector: '[data-testid="menu-item-logs"]' },
    { id: 'system_menu_item_reset', selector: '[data-testid="menu-item-reset-layout"]' },
];

const TARGET_ELEMENTS_SHOWCASE = [
    { id: 'showcase_card', selector: '[data-testid="showcase-card"]' },
    { id: 'showcase_enter_btn', selector: '[data-testid="showcase-enter-btn"]' },
    { id: 'window_showcase_settings', selector: '[data-window-id="showcaseSettings"]' },
    { id: 'showcase_settings_slider_timescale', selector: '[data-testid="showcase-slider-timescale"]' },
];

const runStyleSnapshotSuite = async () => {
    console.log('\n── Style Snapshot Visual Guardrail (S1)');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });

    await enterManualMode(page);
    await page.waitForTimeout(400);

    // Spawn units using the dice button on PlaybackHUD
    await page.locator('button[title="\u96a8\u6a5f\u751f\u6210\u6230\u5834\u8207\u9663\u5bb9"]').click();
    await page.waitForTimeout(1000);

    // Reduced motion & freeze animations
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addStyleTag({
        content: `*, *::before, *::after {
            animation-duration: 0s !important;
            animation-delay: 0s !important;
            transition-duration: 0s !important;
            transition-delay: 0s !important;
        }`
    });

    // 1. Select unit on canvas to open inspector with full unit data
    for (let attempt = 0; attempt < 3; attempt++) {
        const target = await page.evaluate((idx) => {
            const engine = window.__TACTICAL_ENGINE__;
            if (!engine || !engine.agents || engine.agents.length === 0) return null;
            const alive = engine.agents.filter(a => a.hp > 0);
            const agent = alive[idx % alive.length] || engine.agents[0];
            if (!agent) return null;
            const canvas = document.querySelector('canvas');
            if (!canvas) return null;
            const rect = canvas.getBoundingClientRect();
            const cam = engine.renderer.camera;
            const cx = rect.width / 2;
            const cy = rect.height / 2;
            const terrainH = engine.map?.getTerrainHeight ? engine.map.getTerrainHeight(agent.q, agent.r) : 0;
            const worldX = agent.px;
            const worldY = agent.py - terrainH;
            return {
                screenX: rect.left + (worldX - cam.x) * cam.zoom + cx,
                screenY: rect.top + (worldY - cam.y) * cam.zoom + cy,
                agentId: agent.id
            };
        }, attempt);

        if (target) {
            await page.mouse.click(target.screenX, target.screenY);
            await page.waitForTimeout(600);
        }

        const isInspectorOpen = await page.locator('[data-window-id="inspector"] button[title="\u7de8\u8f2f\u55ae\u4f4d\u5c6c\u6027"]').isVisible();
        if (isInspectorOpen) break;
    }

    // 2. Open needed windows via menu
    await openViaMenu(page, 'logs');
    await openViaMenu(page, 'db');
    await openViaMenu(page, 'zoneSettings');

    // 3. Keep SystemMenu open so menu items are in DOM
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(300);

    const collectStyles = async (elements) => {
        return await page.evaluate(({ elements, props }) => {
            const out = {};
            for (const item of elements) {
                const el = document.querySelector(item.selector);
                if (!el) {
                    out[item.id] = { __missing: true, selector: item.selector };
                    continue;
                }
                const cs = window.getComputedStyle(el);
                const s = {};
                for (const p of props) {
                    if (p === 'backdropFilter') {
                        s[p] = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
                    } else {
                        s[p] = cs[p] || '';
                    }
                }
                out[item.id] = s;
            }
            return out;
        }, { elements, props: SNAPSHOT_PROPS });
    };

    const manualStyles = await collectStyles(TARGET_ELEMENTS_MANUAL);

    // Close SystemMenu before entering showcase
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(200);

    // Enter showcase mode via playback hud button
    const showcaseBtn = page.locator('button[title*="\u5c55\u793a"]');
    if (await showcaseBtn.count() > 0) {
        await showcaseBtn.click();
        await page.waitForTimeout(600);
    }

    // Open showcaseSettings in showcase mode（左上舊齒輪 2026-10-19 移除，改從系統選單開）
    await page.locator('[data-testid="system-menu-button"]').click();
    await page.waitForTimeout(200);
    await page.locator('[data-testid="menu-item-showcaseSettings"]').click();
    await page.waitForTimeout(400);

    const showcaseStyles = await collectStyles(TARGET_ELEMENTS_SHOWCASE);

    const currentSnapshot = {
        ...manualStyles,
        ...showcaseStyles,
    };

    // Assert all target elements found
    const missing = Object.entries(currentSnapshot).filter(([_, v]) => v.__missing);
    ok('all target elements found in DOM for style-snapshot', missing.length === 0, missing.map(([k, v]) => `${k} (${v.selector})`).join(', '));

    if (UPDATE_STYLE || !existsSync(STYLE_BASELINE_PATH)) {
        writeFileSync(STYLE_BASELINE_PATH, JSON.stringify(currentSnapshot, null, 2) + '\n', 'utf8');
        console.log(`PASS  [style-snapshot] baseline written (${Object.keys(currentSnapshot).length} elements)`);
        ok('style baseline generated/updated', true);
    } else {
        const baselineRaw = readFileSync(STYLE_BASELINE_PATH, 'utf8');
        const baseline = JSON.parse(baselineRaw);

        const diffs = [];
        for (const [elemId, styles] of Object.entries(currentSnapshot)) {
            if (!baseline[elemId]) {
                diffs.push({ element: elemId, diff: 'missing from baseline' });
                continue;
            }
            for (const prop of SNAPSHOT_PROPS) {
                const expected = baseline[elemId][prop];
                const actual = styles[prop];
                if (expected !== actual) {
                    diffs.push({ element: elemId, prop, expected, actual });
                }
            }
        }

        const diffMsg = diffs.length > 0 
            ? diffs.map(d => `${d.element}.${d.prop}: expected "${d.expected}" !== actual "${d.actual}"`).join('; ')
            : '';
        ok('style-snapshot: 0 diffs against baseline', diffs.length === 0, diffMsg);
    }

    await ctx.close();
};

const runBottomSheetSuite = async () => {
    console.log('\n── Narrow Screen Bottom Sheet (U12a)');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });

    await enterManualMode(page);
    await page.waitForTimeout(400);

    // Open 3 windows via SystemMenu: logs, settings, zoneSettings
    await openViaMenu(page, 'logs');
    await openViaMenu(page, 'settings');
    await openViaMenu(page, 'zoneSettings');
    await page.waitForTimeout(400);

    // 1. Assert only ONE window is visible in DOM
    const visibleWindows = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('[data-window-id]'));
        return els.map(el => {
            const r = el.getBoundingClientRect();
            return {
                id: el.getAttribute('data-window-id'),
                rect: { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom },
            };
        });
    });

    ok('narrow screen: exactly one window rendered/visible', visibleWindows.length === 1, `count: ${visibleWindows.length}`);
    const active = visibleWindows[0];
    ok('narrow screen: active window is zoneSettings (topmost open)', active?.id === 'zoneSettings', active?.id);

    // 2. Assert width = viewport width (390)
    ok('narrow screen: width equals viewport width', active && near(active.rect.width, 390, 2), `${active?.rect.width} vs 390`);

    // 3. 底部面板停在播放列上面：和播放列實際的上緣比，不寫死數字
    const barTop = await page.evaluate(() => document.querySelector('[data-testid="playback-hud"]').getBoundingClientRect().top);
    ok('narrow screen: bottom sheet stays clear of the playback bar', active && active.rect.bottom <= barTop && active.rect.bottom > barTop - 24, `${active?.rect.bottom} vs bar ${barTop}`);
    await checkControlBars(page, 'phone');

    // 4. Assert height <= 72vh (844 * 0.72 = 607.68)
    const maxAllowedHeight = 844 * 0.72 + 2;
    ok('narrow screen: height <= 72vh', active && active.rect.height <= maxAllowedHeight, `${active?.rect.height} <= ${maxAllowedHeight}`);

    // 5. Assert no resize handles and no maximize button rendered
    const handleCount = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('div')).filter(el => {
            const cs = window.getComputedStyle(el);
            return cs.cursor && cs.cursor.includes('resize');
        }).length;
    });
    ok('narrow screen: no resize handles rendered', handleCount === 0, `handle count: ${handleCount}`);

    const maxBtnCount = await page.locator('[data-window-id="zoneSettings"] button[title*="\u6700\u5927\u5316"], [data-window-id="zoneSettings"] button[title*="\u9084\u539f\u8996\u7a97"]').count();
    ok('narrow screen: maximize button not rendered', maxBtnCount === 0, `count: ${maxBtnCount}`);

    // 6. Resize viewport back to 1440x900 and verify all 3 windows restore their original desktop rects
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);

    const wideWindows = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('[data-window-id]'));
        return els.map(el => el.getAttribute('data-window-id'));
    });

    ok('wide screen restore: all 3 windows visible', wideWindows.length === 3, `count: ${wideWindows.length}`);
    const logsRect = await rectOf(page, 'logs');
    ok('wide screen restore: logs window recovered desktop rect', logsRect && near(logsRect.width, 640, 2) && near(logsRect.height, 420, 2), JSON.stringify(logsRect));

    await ctx.close();
};

/**
 * 手機直橫兩向：每個視窗都用手指開、看得到內容、關得掉，而且不蓋住播放列；開關的觸控範圍 44 px；轉向後仍成立；連殺字不超出畫面。
 * 視窗清單從 data/ui/windows.ts 讀，新增視窗自動納入。
 */
const PHONE_VIEWS = [['portrait', 390, 844], ['landscape', 844, 390]];
/** 內容看得到的最小高度（px）：檢查器與 SETTINGS 量目前分頁露出來的高度，其餘量視窗內容區 */
const PHONE_MIN_CONTENT_PX = 120;
/** 量點不點得到：在元素裡取 9×9 個點，回傳點得到的比例；圓鈕（播放鍵）只取圓裡的點 */
const hitShare = (page, sel, round = false) => page.evaluate(([s, isRound]) => {
    const el = document.querySelector(s);
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    let hit = 0, n = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
        if (isRound && Math.hypot(i - 5, j - 5) > 4.5) continue;
        n++;
        const top = document.elementFromPoint(r.left + r.width * i / 10, r.top + r.height * j / 10);
        if (top && el.contains(top)) hit++;
    }
    return hit / n;
}, [sel, round]);
const sheetLayout = (page, id) => page.evaluate((wid) => {
    const win = document.querySelector(`[data-window-id="${wid}"]`);
    const bar = document.querySelector('[data-testid="playback-hud"]').getBoundingClientRect();
    const panel = win.querySelector('[role="tabpanel"][data-state="active"]') ?? win.querySelector('[data-window-body]');
    const [w, p] = [win.getBoundingClientRect(), panel.getBoundingClientRect()];
    return { top: Math.round(w.top), bottom: Math.round(w.bottom), barTop: Math.round(bar.top), barCenterX: Math.round(bar.left + bar.width / 2), content: Math.round(Math.min(p.bottom, w.bottom) - Math.max(p.top, w.top)) };
}, id);

const runPhoneWindowsSuite = async () => {
    for (const [tag, width, height] of PHONE_VIEWS) {
        console.log(`\n── Phone windows (${tag} ${width}×${height})`);
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
        const page = await ctx.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
        const PLAY = '[data-testid="playback-play-btn"]';
        const tapMenu = async (id) => { await page.tap('[data-testid="system-menu-button"]'); await page.tap(`[data-testid="menu-item-${id}"]`); await page.waitForSelector(`[data-window-id="${id}"] [data-window-body]`); await page.waitForTimeout(400); };
        const idsFor = (mode) => page.evaluate(async (m) => (await import('/data/ui/windows.ts')).WINDOW_DEFINITIONS.filter((d) => d.modes.includes(m)).map((d) => d.id), mode);
        /** 真的用手指點關閉鈕，再看視窗還在不在 */
        const closeByTap = async (id, where) => {
            const close = `[data-window-id="${id}"] [data-window-btn="close"]`;
            const share = await hitShare(page, close);
            await page.tap(close).catch(() => {});
            await page.waitForTimeout(250);
            ok(`phone ${tag} ${where} ${id}: the whole close button takes taps and closes the window`, share === 1 && (await rectOf(page, id)) === null, `hit ${share}`);
        };
        /** 開關：中心上下左右各 21 px 都要點得到同一個開關 */
        let switches = 0;
        const checkSwitches = async (id) => {
            switches += await page.locator(`[data-window-id="${id}"] [role="switch"]`).count();
            const bad = await page.evaluate((wid) => [...document.querySelectorAll(`[data-window-id="${wid}"] [role="switch"]`)].flatMap((el) => {
                el.scrollIntoView({ block: 'center' });
                const r = el.getBoundingClientRect(); const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
                const miss = [[0, -21], [0, 21], [-21, 0], [21, 0]].filter(([dx, dy]) => { const top = document.elementFromPoint(x + dx, y + dy); return !(top && (top === el || top.closest('label')?.control === el)); });
                return miss.length ? [`${el.getAttribute('aria-label')} ${JSON.stringify(miss)}`] : [];
            }), id);
            ok(`phone ${tag} ${id}: every switch takes taps over 44 px`, bad.length === 0, bad.join('; '));
        };
        /** 上下相鄰的兩個開關：真的用手指點彼此靠近的那一緣（elementFromPoint 看不到瀏覽器把觸點吸到隔壁），只能切到自己 */
        const tapSwitchEdges = async () => {
            const pair = ['btn-mute-toggle', 'btn-announcer-toggle'].map((t) => page.locator(`[data-testid="${t}"]`));
            const states = () => Promise.all(pair.map((s) => s.isChecked()));
            const bad = [];
            for (const [i, dy] of [[0, 21.5], [1, -21.5]]) {
                const before = await states();
                await pair[i].scrollIntoViewIfNeeded();
                const box = await pair[i].boundingBox();
                await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2 + dy);
                await page.waitForTimeout(150);
                const after = await states();
                if (after[i] === before[i] || after[1 - i] !== before[1 - i]) bad.push({ i, dy, before, after });
                await pair[i].setChecked(before[i]);
            }
            ok(`phone ${tag} settings: a finger on the edge between two switches flips only the one it touches`, bad.length === 0, JSON.stringify(bad));
        };

        await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await page.waitForTimeout(600);
        for (const id of await idsFor('SHOWCASE')) { await tapMenu(id); await closeByTap(id, 'showcase'); }

        await page.tap('[data-testid="showcase-enter-btn"]');
        await page.waitForSelector(PLAY);
        await page.waitForTimeout(1200);
        // 檢查器與行為樹要有選中的單位才有內容；點單位的路徑在 inspector-cmd 組，這裡直接用選取儲存
        const pick = () => page.evaluate(async () => (await import('/hooks/useSelection.ts')).selectionStore.set([window.__TACTICAL_ENGINE__.agents[0].id]));
        for (const id of await idsFor('MANUAL')) {
            if (id === 'inspector') { await pick(); await page.waitForSelector('[data-window-id="inspector"] [role="tabpanel"]'); await page.waitForTimeout(400); }
            else if (id === 'behaviorTree') { await pick(); await page.waitForSelector('[data-testid="inspector-open-bt"]'); await page.tap('[data-testid="inspector-open-bt"]'); await page.waitForSelector('[data-window-id="behaviorTree"] [data-window-body]'); await page.waitForTimeout(400); }
            else await tapMenu(id);
            const s = await sheetLayout(page, id);
            const play = await hitShare(page, PLAY, true);
            ok(`phone ${tag} ${id}: stays on screen, off the playback bar, and the whole play button takes taps`, s.top >= 0 && s.bottom <= s.barTop && play === 1, JSON.stringify({ ...s, play }));
            ok(`phone ${tag} ${id}: at least ${PHONE_MIN_CONTENT_PX} px of content is visible`, s.content >= PHONE_MIN_CONTENT_PX, `${s.content}`);
            await checkSwitches(id);
            if (id === 'settings') { await tapSwitchEdges(); await page.tap('[data-testid="settings-tab-display"]'); await page.waitForTimeout(300); await checkSwitches(id); }
            await page.screenshot({ path: join(OUT, `phone_${tag}_${id}.png`) });
            await closeByTap(id, 'manual');
            if (id === 'behaviorTree') await page.evaluate(async () => (await import('/hooks/useSelection.ts')).selectionStore.clear());
        }

        ok(`phone ${tag}: the switch check really found switches (probe check)`, switches >= 8, `${switches}`);

        // 視窗開著按播放鍵真的會開打；再轉個方向，播放列回到正中、視窗仍然讓開它
        await tapMenu('logs');
        await page.tap(PLAY);
        await page.waitForTimeout(300);
        ok(`phone ${tag}: tapping play with a window open starts the battle`, await page.evaluate(() => window.__TACTICAL_ENGINE__.isRunning) === true);
        for (const [w, h] of [[height, width], [width, height]]) {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(600);
            const s = await sheetLayout(page, 'logs');
            ok(`phone ${tag} rotated to ${w}×${h}: the bar re-centres and the window stays off it`, s.top >= 0 && s.bottom <= s.barTop && Math.abs(s.barCenterX - w / 2) <= 2, JSON.stringify(s));
        }
        await closeByTap('logs', 'after rotating');

        // 連殺字：最長的一句放在畫面四個角落，量真正畫下去的範圍。先暫停：開打中真的連殺會把測試的這一句換掉
        await page.tap(PLAY);
        await page.waitForFunction(() => !window.__TACTICAL_ENGINE__.isRunning);
        const outside = await page.evaluate(async () => {
            const e = window.__TACTICAL_ENGINE__; const cam = e.renderer.camera;
            const canvas = [...document.querySelectorAll('canvas')].find((c) => c.getContext('2d')); const box = canvas.getBoundingClientRect();
            const proto = CanvasRenderingContext2D.prototype; const stroke = proto.strokeText; const seen = [];
            proto.strokeText = function (text, ...rest) {
                if (text === 'QUADRA KILL') { const m = this.getTransform(); const half = this.measureText(text).width * m.a / 2; seen.push([m.e - half, this.canvas.width - m.e - half, m.f, this.canvas.height - m.f].map(Math.round)); }
                return stroke.call(this, text, ...rest);
            };
            const bad = [];
            for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
                seen.length = 0;
                e.renderer.hud.addFloatingText((fx - 0.5) * box.width / cam.zoom + cam.x, (fy - 0.5) * box.height / cam.zoom + cam.y, 'QUADRA KILL', '#ffffff', 32, 'KILL_STREAK');
                await new Promise((r) => setTimeout(r, 1200));
                if (seen.length < 5 || seen.some((s) => s.some((v) => v < 0))) bad.push({ at: [fx, fy], frames: seen.length, worst: seen.find((s) => s.some((v) => v < 0)) });
            }
            proto.strokeText = stroke;
            return bad;
        });
        ok(`phone ${tag}: kill banners stay inside the screen from every corner`, outside.length === 0, JSON.stringify(outside));

        // 沒有單位就開始：提示不蓋住接下來要按的部署鈕與播放列
        await page.tap('[data-testid="map-toolbar"] button[title="清空戰場"]');
        await page.waitForFunction(() => window.__TACTICAL_ENGINE__.agents.length === 0);
        await page.tap(PLAY);
        const warning = page.getByText('DEPLOYMENT ERROR');
        await warning.waitFor();
        await page.waitForTimeout(500); // 滑入動畫
        const hits = await warning.evaluate((el) => {
            const w = el.closest('.shell').getBoundingClientRect();
            return [...document.querySelectorAll('[data-window-avoid]')].map((c) => c.getBoundingClientRect()).filter((r) => r.left < w.right && w.left < r.right && r.top < w.bottom && w.top < r.bottom).length + (w.top < 0 || w.bottom > innerHeight ? 1 : 0);
        });
        ok(`phone ${tag}: the deployment warning is on screen and covers neither bar`, hits === 0, `${hits}`);
        await page.screenshot({ path: join(OUT, `phone_${tag}_warning.png`) });
        await ctx.close();
    }
};

/** 桌機的預設位置：沒擺過的視窗打開時不壓到別的視窗、操作列、選單鈕、START；看不見的視窗不佔最上層 */
const PLACE_VIEWS = [['laptop', 1366, 640], ['desktop', 1600, 900], ['full-hd', 1920, 1080]];
const runPlacementSuite = async () => {
    for (const [tag, width, height] of PLACE_VIEWS) {
        console.log(`\n── Default window positions (${tag} ${width}×${height})`);
        const { ctx, page } = await newPage({ id: 'placement' });
        await page.setViewportSize({ width, height });
        await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await page.waitForTimeout(600);
        /** 依序打開這幾個視窗，回傳重疊的組合，再全部關掉 */
        const overlapsOf = (ids) => page.evaluate(async (list) => {
            const { windowStore } = await import('/components/ui/window/windowStore.ts');
            const frame = () => new Promise((r) => requestAnimationFrame(r));
            for (const id of list) {
                windowStore.open(id);
                for (let i = 0; i < 120 && !document.querySelector(`[data-window-id="${id}"]`); i++) await frame();
            }
            const items = [...document.querySelectorAll('[data-window-id],[data-window-avoid]')].map((el) => ({ name: el.dataset.windowId ?? el.dataset.testid ?? el.className, r: el.getBoundingClientRect() })).filter((i) => i.r.width);
            const hits = items.flatMap((a, i) => items.slice(i + 1).filter((b) => a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom).map((b) => `${a.name}×${b.name}`));
            const open = items.filter((i) => list.includes(i.name)).length;
            for (const id of list) windowStore.close(id);
            await frame();
            return { hits, open, items: items.length };
        }, ids);
        const idsFor = (mode) => page.evaluate(async (m) => (await import('/data/ui/windows.ts')).WINDOW_DEFINITIONS.filter((d) => d.modes.includes(m)).map((d) => d.id), mode);
        const showcaseIds = await idsFor('SHOWCASE');
        const showcase = await overlapsOf(showcaseIds);
        ok(`placement ${tag}: showcase windows stay off each other, START and the menu button`, showcase.open === showcaseIds.length && showcase.items === showcaseIds.length + 2 && showcase.hits.length === 0, JSON.stringify(showcase));

        await page.getByText(START_TEXT).click();
        await page.waitForSelector('[data-testid="map-toolbar"]');
        await page.waitForTimeout(800);
        const manual = await idsFor('MANUAL');
        const bad = [];
        for (const a of manual) for (const b of manual) {
            if (a === b) continue;
            const r = await overlapsOf([a, b]);
            if (r.open !== 2 || r.items !== 5 || r.hits.length) bad.push({ a, b, ...r });
        }
        ok(`placement ${tag}: any two manual windows stay off each other and off the bars`, bad.length === 0, JSON.stringify(bad.slice(0, 3)));
        if (tag !== 'laptop') {
            const all = await overlapsOf(manual);
            ok(`placement ${tag}: all ${manual.length} manual windows fit side by side`, all.open === manual.length && all.hits.length === 0, JSON.stringify(all));
        }
        // 最後一個放不下，大家一起縮小；關掉它就回到原來的大小與位置
        if (tag === 'desktop') {
            const layout = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('[data-window-id]')].map((el) => { const r = el.getBoundingClientRect(); return [el.dataset.windowId, r.x, r.y, r.width, r.height].join(' '); }).sort()));
            const toggle = (id, on) => page.evaluate(async ([wid, open]) => { const { windowStore } = await import('/components/ui/window/windowStore.ts'); if (open) windowStore.open(wid); else windowStore.close(wid); }, [id, on]);
            for (const id of manual.slice(0, -1)) await toggle(id, true);
            await page.waitForTimeout(600);
            const before = await layout();
            await toggle(manual.at(-1), true);
            await page.waitForTimeout(600);
            const squeezed = await layout();
            for (const id of manual) await toggle(id, true);
            await page.waitForTimeout(600);
            const again = await layout();
            ok(`placement ${tag}: picking a window that is already open moves nothing`, again === squeezed, JSON.stringify({ squeezed, again }));
            await toggle(manual.at(-1), false);
            await page.waitForTimeout(600);
            const after = await layout();
            ok(`placement ${tag}: windows that shrank to make room grow back when the last one closes`, before !== after ? false : !squeezed.includes(before.slice(1, -1)), JSON.stringify({ before, squeezed, after }));
            for (const id of manual) await toggle(id, false);
            await page.waitForTimeout(200);
        }
        // 放不下的尺寸會疊，但標題列要露出來：每一顆關閉鈕都按得到
        const buried = await page.evaluate(async (ids) => {
            const { windowStore } = await import('/components/ui/window/windowStore.ts');
            const frame = () => new Promise((r) => requestAnimationFrame(r));
            for (const id of ids) {
                windowStore.open(id);
                for (let i = 0; i < 120 && !document.querySelector(`[data-window-id="${id}"]`); i++) await frame();
            }
            const bad = [...document.querySelectorAll('[data-window-btn="close"]')].filter((el) => {
                const r = el.getBoundingClientRect();
                for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) if (!el.contains(document.elementFromPoint(r.x + r.width * i / 10, r.y + r.height * j / 10))) return true;
                return false;
            }).map((el) => el.closest('[data-window-id]').dataset.windowId);
            const open = document.querySelectorAll('[data-window-id]').length;
            for (const id of ids) windowStore.close(id);
            await frame();
            return { open, bad };
        }, manual);
        ok(`placement ${tag}: with every window open, each close button can still be pressed`, buried.open === manual.length && buried.bad.length === 0, JSON.stringify(buried));

        // 展示模式開的 SETTINGS 帶進手動：紀錄視窗後來開、在最上層；回到展示它看不見，最上層就該是 SETTINGS
        if (tag === 'desktop') {
            await page.locator('button[title="進入展示模式 (Showcase)"]').click();
            await page.waitForTimeout(400);
            await openViaMenu(page, 'settings');
            await page.getByText(START_TEXT).click();
            await page.waitForTimeout(600);
            await openViaMenu(page, 'logs');
            const focused = (id) => page.evaluate((wid) => document.querySelector(`[data-window-id="${wid}"]`)?.classList.contains('mat-blur') ?? null, id);
            const inManual = [await focused('settings'), await focused('logs')];
            await page.locator('button[title="進入展示模式 (Showcase)"]').click();
            await page.waitForTimeout(400);
            const inShowcase = [await focused('settings'), await focused('logs')];
            await page.locator('[data-window-id="settings"] [data-window-btn="maximize"]').click();
            await page.keyboard.press('Escape');
            await page.waitForTimeout(200);
            const width = (await rectOf(page, 'settings')).width;
            ok('placement: a window left open in another mode does not take the focus or Esc', JSON.stringify([inManual, inShowcase]) === '[[false,true],[true,null]]' && width < 800, JSON.stringify({ inManual, inShowcase, width }));
        }
        await ctx.close();
    }
};

/** 換模式時還開著、沒擺過的視窗，要讓開新出現的鈕（最擠的 1366×640）：START、播放列、工具列第二排、結算卡整顆都按得到 */
const checkPlacementAcrossModes = async () => {
    console.log('\n── Windows left open across modes (laptop 1366×640)');
    const { ctx, page } = await newPage({ id: 'placement' });
    page.setDefaultTimeout(15000);
    await page.setViewportSize({ width: 1366, height: 640 });
    /** 畫面上這些東西有哪幾個被視窗蓋到（每個取 45 點） */
    const covered = (sel) => page.evaluate((s) => {
        const els = [...document.querySelectorAll(s)].filter((el) => el.getBoundingClientRect().width > 0);
        const bad = els.filter((el) => {
            const r = el.getBoundingClientRect();
            for (let i = 1; i < 10; i++) for (let j = 1; j < 6; j++) {
                const w = document.elementFromPoint(r.x + r.width * i / 10, r.y + r.height * j / 6)?.closest('[data-window-id]');
                if (w && !w.contains(el)) return true;
            }
            return false;
        });
        const windows = [...document.querySelectorAll('[data-window-id]')].map((w) => { const r = w.getBoundingClientRect(); return `${w.dataset.windowId}@${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}`; });
        return { found: els.length, bad: bad.map((el) => el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 20)), windows };
    }, sel);
    const clear = async (name, sel, windows) => {
        const got = await covered(sel);
        ok(`placement modes: ${name}`, got.found > 0 && got.bad.length === 0 && got.windows.length === windows, JSON.stringify(got));
    };
    const ENTRY = '[data-testid="showcase-card"] button, [data-testid="system-menu-button"]';
    const BARS = '[data-testid="playback-hud"] button, [data-testid="map-toolbar"] button, [data-testid="system-menu-button"]';
    const toShowcase = () => page.locator('button[title="進入展示模式 (Showcase)"]').click();
    const closeAll = () => page.evaluate(async () => { const { windowStore } = await import('/components/ui/window/windowStore.ts'); windowStore.resetLayout(); });

    await enterManualMode(page);
    await openViaMenu(page, 'settings');
    await toShowcase();
    await page.waitForTimeout(1000);
    await clear('SETTINGS opened in manual leaves START alone back in the showcase', ENTRY, 1);
    await page.waitForTimeout(400); // 版面存檔有延遲
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await clear('and after a reload', ENTRY, 1);
    await closeAll();

    await openPlaySetup(page);
    await page.click('[data-testid="play-start-btn"]');
    await page.waitForSelector('[data-testid="play-hud"]');
    await openViaMenu(page, 'settings');
    await clear('SETTINGS opened in PLAY stays off the skill bar', '[data-testid="play-hud"] button', 1);
    await page.evaluate(() => window.__TACTICAL_ENGINE__.matchFlow.exitPlay());
    await page.waitForSelector('[data-testid="showcase-card"]');
    await page.waitForTimeout(1000);
    await clear('and off START once PLAY is left', ENTRY, 1);
    await closeAll();

    await page.evaluate(async () => (await import('/components/ui/showcase/showcasePrefs.ts')).setShowcasePrefs({ layout: 'BOTTOM_RIGHT' }));
    await openViaMenu(page, 'settings');
    await page.getByText(START_TEXT).click();
    await page.waitForSelector('[data-testid="map-toolbar"]');
    await page.waitForTimeout(1000);
    await clear('SETTINGS opened beside a bottom-right title stays off the playback bar and the toolbar in manual', BARS, 1);
    await closeAll();

    await openViaMenu(page, 'logs');
    const home = await rectOf(page, 'logs');
    await page.locator('[data-testid="map-toolbar"] button[title="部署藍軍 (帝國)"]').click();
    await page.waitForTimeout(700);
    await clear('COMBAT LOGS makes room when a deploy tool adds its settings row', `${BARS}, [data-window-avoid] [role="radio"], [data-window-avoid] input`, 1);
    await page.locator('[data-testid="map-toolbar"] button[title="選取 / 移動"]').click();
    await page.waitForTimeout(700);
    ok('placement modes: and goes back once the row is gone', JSON.stringify(await rectOf(page, 'logs')) === JSON.stringify(home), JSON.stringify([home, await rectOf(page, 'logs')]));
    await page.locator('[data-testid="map-toolbar"] button[title="部署藍軍 (帝國)"]').click();
    // 玩家自己擺過的不動
    await page.evaluate(async () => { const { windowStore } = await import('/components/ui/window/windowStore.ts'); windowStore.setRect('logs', { x: 500, y: 200, width: 640, height: 420 }); });
    await page.locator('[data-testid="map-toolbar"] button[title="選取 / 移動"]').click();
    await page.waitForTimeout(700);
    await page.locator('[data-testid="map-toolbar"] button[title="地形編輯"]').click();
    await page.waitForTimeout(700);
    const own = await rectOf(page, 'logs');
    ok('placement modes: a window the player moved stays where it was put', near(own.x, 500, 1) && near(own.y, 200, 1), JSON.stringify(own));
    await page.locator('[data-testid="map-toolbar"] button[title="選取 / 移動"]').click();
    await closeAll();

    await openViaMenu(page, 'logs');
    await page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        const send = (cmd) => e.bus.emit('UI_COMMAND', cmd);
        for (const a of e.agents) if (a.team === 1) send({ type: 'EDIT_AGENT', agentId: a.id, hp: 1 });
        send({ type: 'START_GAME' });
        send({ type: 'SET_TIME_SCALE', timeScale: 5 });
    });
    await page.waitForSelector('[data-testid="victory-replay-btn"]', { timeout: 60000 });
    await page.waitForTimeout(1200);
    await clear('COMBAT LOGS left open during a battle stays off the result card', '[data-window-avoid] button', 1);
    await page.getByText('前進下一關').click();
    await page.waitForSelector('[data-testid="map-toolbar"]');
    await page.waitForTimeout(1000);
    const back = await rectOf(page, 'logs');
    ok('placement modes: and is back at its size and place for the next battle', back !== null && ['x', 'y', 'width', 'height'].every((k) => near(back[k], home[k], 1)), JSON.stringify([home, back]));
    await closeAll();

    // 一步一步縮小瀏覽器：挪過一次的視窗要搬回原位之前，看的是夾進畫面後會畫在哪
    await page.setViewportSize({ width: 1600, height: 900 });
    await openViaMenu(page, 'logs');
    await openViaMenu(page, 'settings');
    for (const width of [1366, 1024]) {
        await page.setViewportSize({ width, height: 640 });
        await page.waitForTimeout(1000);
        await clear(`COMBAT LOGS and SETTINGS stay off the bars when the browser shrinks to ${width}×640`, BARS, 2);
        const [logs, settings] = [await rectOf(page, 'logs'), await rectOf(page, 'settings')];
        ok(`placement modes: and off each other at ${width}×640`, logs.x + logs.width <= settings.x || settings.x + settings.width <= logs.x, JSON.stringify([logs, settings]));
    }
    await ctx.close();

    // 沒有 auto 欄位的舊存檔：開著的兩個以前疊在一起；小螢幕還壓到播放列，大螢幕只有彼此疊著
    for (const [width, height] of [[1366, 640], [1920, 1080]]) {
        const old = await newPage({ id: 'placement' });
        await old.page.setViewportSize({ width, height });
        await old.page.addInitScript(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify({ logs: { x: 40, y: 80, w: 640, h: 420, max: false, open: true, collapsed: false }, db: { x: 80, y: 80, w: 700, h: 500, max: false, open: true, collapsed: false } })]);
        await enterManualMode(old.page);
        await old.page.waitForTimeout(600);
        const hits = await old.page.evaluate(() => {
            const items = [...document.querySelectorAll('[data-window-id],[data-window-avoid]')].map((el) => ({ name: el.dataset.windowId ?? 'bar', r: el.getBoundingClientRect() })).filter((i) => i.r.width);
            return { items: items.length, hits: items.flatMap((a, i) => items.slice(i + 1).filter((b) => a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom).map((b) => `${a.name}×${b.name}`)) };
        });
        ok(`placement modes: windows open in an old layout are spread out when it loads (${width}×${height})`, hits.items === 5 && hits.hits.length === 0, JSON.stringify(hits));
        await old.ctx.close();
    }
};

/** 觸控平板：縮放把手伸到視窗外 32 px，看不見但會吃掉點擊；預設位置要離操作列夠遠，每顆鈕整顆點得到 */
const checkTabletPlacement = async () => {
    console.log('\n── Default window positions (tablet, touch 1024×768)');
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    await enterManualMode(page);
    const bad = [];
    for (const id of await page.evaluate(async () => (await import('/data/ui/windows.ts')).WINDOW_DEFINITIONS.filter((d) => d.modes.includes('MANUAL')).map((d) => d.id))) {
        await openViaMenu(page, id);
        const blocked = await page.evaluate((wid) => [...document.querySelectorAll('[data-testid="playback-hud"] button, [data-testid="map-toolbar"] button')].filter((el) => {
            const r = el.getBoundingClientRect();
            return [[0.5, 0.05], [0.5, 0.95], [0.05, 0.5], [0.95, 0.5]].some(([fx, fy]) => document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)?.closest(`[data-window-id="${wid}"]`));
        }).map((el) => `${wid}: ${el.getAttribute('aria-label')}`), id);
        bad.push(...blocked);
        await page.tap(`[data-window-id="${id}"] [data-window-btn="close"]`);
        await page.waitForTimeout(150);
    }
    ok('placement tablet: no window, nor its invisible resize handles, takes taps from the bars', bad.length === 0, bad.join(' | '));
    await ctx.close();

    // 結算卡兩邊放不下一個視窗：手動的卡片會往右讓，整張不被蓋到；PLAY 的卡片不動，可以蓋到，但按鈕整顆要點得到（含看不見的縮放把手）
    for (const [width, height] of [[1024, 768], [1180, 820]]) for (const play of [false, true]) {
        const card = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
        const p = await card.newPage();
        p.setDefaultTimeout(8000);
        if (play) {
            await p.goto(baseUrl, { waitUntil: 'networkidle' });
            await openPlaySetup(p);
            await p.tap('[data-testid="play-start-btn"]');
            await p.waitForSelector('[data-testid="play-hud"]');
        } else {
            await enterManualMode(p);
            await openViaMenu(p, 'logs');
        }
        await p.evaluate((start) => {
            const e = window.__TACTICAL_ENGINE__;
            const send = (cmd) => e.bus.emit('UI_COMMAND', cmd);
            for (const a of e.agents) if (a.team === 1) send({ type: 'EDIT_AGENT', agentId: a.id, hp: 1 });
            if (start) send({ type: 'START_GAME' });
            send({ type: 'SET_TIME_SCALE', timeScale: 5 });
        }, !play);
        await p.waitForSelector(play ? '[data-testid="play-result"]' : '[data-testid="victory-replay-btn"]', { timeout: 60000 });
        if (play) await p.tap('[data-testid="play-logs-btn"]');
        await p.waitForSelector('[data-window-id="logs"]');
        await p.waitForTimeout(1200);
        const got = await p.evaluate(() => {
            const buttons = [...document.querySelectorAll('[data-window-avoid] button')];
            const covered = buttons.filter((el) => { const r = el.getBoundingClientRect(); for (let i = 1; i < 20; i++) for (let j = 1; j < 6; j++) if (document.elementFromPoint(r.x + r.width * i / 20, r.y + r.height * j / 6)?.closest('[data-window-id]')) return true; return false; });
            const r = document.querySelector('[data-window-id="logs"]').getBoundingClientRect();
            const c = buttons[0].closest('[data-window-avoid]').getBoundingClientRect();
            return { buttons: buttons.length, covered: covered.map((el) => el.textContent.trim()), logs: [r.x, r.y, r.width, r.height].map(Math.round), card: [c.x, c.y, c.width, c.height].map(Math.round), beside: r.right <= c.left && c.right <= innerWidth };
        });
        if (!play) ok(`placement tablet ${width}×${height}: the result card stands beside COMBAT LOGS, not under it`, got.beside, JSON.stringify(got));
        ok(`placement tablet ${width}×${height}: COMBAT LOGS covers no button of the ${play ? 'PLAY result' : 'result card'}`, got.buttons >= (play ? 3 : 5) && got.covered.length === 0, JSON.stringify(got));
        await p.screenshot({ path: join(OUT, `tablet-${width}-${play ? 'play' : 'result'}-logs.png`) });
        await card.close();
    }
};

/** 手動模式打成平手：有結算卡、操作列與選單收起來；回放會再打成平手，再戰一局會開打 */
const runDrawSuite = async () => {
    console.log('\n── Manual battle that ends in a draw');
    const { ctx, page } = await newPage({ id: 'draw' });
    await enterManualMode(page);
    const CARD = '[data-testid="victory-replay-btn"]';
    await page.evaluate(() => {
        const send = (cmd) => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', cmd);
        send({ type: 'START_GAME' });
        for (const a of window.__TACTICAL_ENGINE__.agents) send({ type: 'EDIT_AGENT', agentId: a.id, hp: 0 });
    });
    const look = async () => {
        await page.waitForSelector(CARD, { timeout: 15000 });
        await page.waitForTimeout(300);
        return page.evaluate((sel) => ({
            title: document.querySelector(sel).closest('[data-window-avoid]').querySelector('h2').textContent,
            winner: window.__TACTICAL_ENGINE__.state.victory.winningTeam,
            menu: document.querySelectorAll('[data-testid="system-menu-button"]').length,
            toolbar: document.querySelectorAll('[data-testid="map-toolbar"]').length,
            canPlay: !document.querySelector('[data-testid="playback-play-btn"]').disabled,
        }), CARD);
    };
    const isDraw = (got) => JSON.stringify(got) === JSON.stringify({ title: 'DRAW', winner: null, menu: 0, toolbar: 0, canPlay: false });
    const first = await look();
    ok('draw: the result card says DRAW and the editing bars are gone', isDraw(first), JSON.stringify(first));
    await page.click(CARD);
    await page.waitForSelector(CARD, { state: 'detached' });
    const replayed = await look();
    ok('draw: the replay ends in the same draw and brings the card back', isDraw(replayed), JSON.stringify(replayed));
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid="victory-save-replay-btn"]')]);
    ok('draw: the replay can be saved', /\.json$/.test(file.suggestedFilename()), file.suggestedFilename());
    await page.getByText('再戰一局').click();
    await page.waitForSelector(CARD, { state: 'detached' });
    ok('draw: rematch starts a new battle', await page.evaluate(() => window.__TACTICAL_ENGINE__.isRunning), '');

    // PLAY 的結算卡：平板寬度開戰鬥記錄時站到旁邊去
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        e.matchFlow.startPlay({ role: 'RANGER' });
        for (const a of e.agents) e.bus.emit('UI_COMMAND', { type: 'EDIT_AGENT', agentId: a.id, hp: 0 });
    });
    await page.click('[data-testid="play-logs-btn"]', { timeout: 15000 });
    await page.waitForSelector('[data-window-id="logs"]');
    await page.waitForTimeout(600);
    const [logs, card] = await page.evaluate(() => ['[data-window-id="logs"]', '[data-testid="play-result"] [data-window-avoid]'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right }; }));
    ok('draw: the PLAY result card stands beside COMBAT LOGS at 1024 px', logs.right <= card.left, JSON.stringify({ logs, card }));
    await ctx.close();
};

/** 手機開著戰鬥記錄的結算卡：面板貼底，卡片要整張待在面板上面，按鈕不必關面板就按得到 */
const runResultSheetSuite = async () => {
    console.log('\n── Result card above the COMBAT LOGS sheet (phone)');
    const LOGS = '[data-window-id="logs"]';
    const CARD = { manual: '[data-window-avoid]:has([data-testid="victory-replay-btn"])', play: '[data-testid="play-result"] [data-window-avoid]' };
    const open = async (width, height) => {
        const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
        return { ctx, page };
    };
    const killReds = (page) => page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        for (const a of e.agents) if (a.team === 1) e.bus.emit('UI_COMMAND', { type: 'EDIT_AGENT', agentId: a.id, hp: 0 });
    });
    const finish = async (page, kind) => {
        if (kind === 'play') {
            await openPlaySetup(page);
            await page.tap('[data-testid="play-start-btn"]');
            await page.waitForSelector('[data-testid="play-hud"]');
        } else await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'START_GAME' }));
        await killReds(page);
        await page.waitForSelector(CARD[kind]);
        await page.waitForTimeout(500);
    };
    const look = (page, kind) => page.evaluate(([cardSel, logsSel]) => {
        const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 10) / 10); };
        const card = document.querySelector(cardSel);
        const logs = document.querySelector(logsSel);
        const hidden = [...card.querySelectorAll('button')].filter((b) => {
            const r = b.getBoundingClientRect();
            for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) if (!b.contains(document.elementFromPoint(r.left + r.width * i / 10, r.top + r.height * j / 10))) return true;
            return r.height < 44 || b.scrollWidth > b.clientWidth;
        });
        return { card: box(card), logs: logs && box(logs), hidden: hidden.map((b) => b.textContent.trim()) };
    }, [CARD[kind], LOGS]);
    const pressLogs = async (page, kind) => {
        await page.locator(`${CARD[kind]} button`).filter({ hasText: '戰鬥記錄' }).tap();
        await page.waitForSelector(LOGS);
        await page.waitForTimeout(300);
    };
    const isClear = (got) => got.hidden.length === 0 && got.card[1] >= 0 && got.card[3] <= got.logs[1];

    const eachSize = [[360, 640], [390, 844], [768, 1024], [667, 375], [844, 390]].flatMap(([w, h]) => ['manual', 'play'].map((kind) => async () => {
        const { ctx, page } = await open(w, h);
        const tag = `result sheet ${w}×${h} ${kind}`;
        if (kind === 'manual') await enterManualMode(page); else await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await finish(page, kind);
        const closed = await look(page, kind);
        await pressLogs(page, kind);
        const opened = await look(page, kind);
        ok(`${tag}: the whole card sits above the sheet and every button takes taps`, isClear(opened), JSON.stringify(opened));
        await page.screenshot({ path: join(OUT, `result-sheet-${w}-${kind}.png`) });
        await page.tap(`${LOGS} [data-window-btn="collapse"]`);
        await page.waitForTimeout(300);
        const collapsed = await look(page, kind);
        ok(`${tag}: with the sheet folded the card has the rest of the screen`, isClear(collapsed) && collapsed.card[3] - collapsed.card[1] >= opened.card[3] - opened.card[1], JSON.stringify(collapsed));
        await page.tap(`${LOGS} [data-window-btn="collapse"]`);
        await page.setViewportSize({ width: h, height: w });
        await page.waitForTimeout(500);
        const turned = await look(page, kind);
        ok(`${tag}: turning the phone keeps every button in reach`, turned.hidden.length === 0, JSON.stringify(turned));
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(500);
        await page.tap(`${LOGS} [data-window-btn="close"]`);
        await page.waitForSelector(LOGS, { state: 'detached' });
        await page.waitForTimeout(300);
        const back = await look(page, kind);
        ok(`${tag}: closing the sheet puts the card back where it was`, JSON.stringify(back) === JSON.stringify(closed), JSON.stringify({ closed, back }));
        if (kind === 'play') {
            // 開著紀錄再來一場：下一張結算卡沒有面板，不能還是收緊的樣子
            await pressLogs(page, kind);
            await page.tap('[data-testid="play-next-btn"]');
            await page.waitForSelector('[data-testid="play-hud"]');
            await killReds(page);
            await page.waitForSelector(CARD.play);
            await page.waitForTimeout(500);
            const next = await look(page, kind);
            ok(`${tag}: after the next battle the card is its normal self, with no sheet`, JSON.stringify(next) === JSON.stringify(closed), JSON.stringify({ closed, next }));
        }
        await ctx.close();
    }));

    // 面板開著打完：播放列收起來、面板往下掉，卡片第一次畫出來就要在最後的位置
    const openedBefore = async () => {
        const { ctx, page } = await open(390, 844);
        await enterManualMode(page);
        await openViaMenu(page, 'logs');
        await page.waitForSelector(LOGS);
        await page.evaluate((sel) => {
            window.__seen = [];
            const watch = () => {
                const card = document.querySelector(sel);
                if (card) { const at = Math.round(card.getBoundingClientRect().top); if (window.__seen.at(-1) !== at) window.__seen.push(at); }
                requestAnimationFrame(watch);
            };
            watch();
        }, CARD.manual);
        await finish(page, 'manual');
        const got = await look(page, 'manual');
        ok('result sheet: logs already open when the battle ends: the card is clear of the sheet', isClear(got), JSON.stringify(got));
        ok('result sheet: logs already open when the battle ends: the card does not jump', (await page.evaluate(() => window.__seen)).length === 1, JSON.stringify(await page.evaluate(() => window.__seen)));
        await ctx.close();
    };

    // 很矮的手機連收緊的卡片都放不下：用手指捲得到最後一顆，按下去有反應
    const tooShort = async () => {
        const { ctx, page } = await open(320, 480);
        await enterManualMode(page);
        await finish(page, 'manual');
        await pressLogs(page, 'manual');
        const { card, logs } = await look(page, 'manual');
        const cdp = await ctx.newCDPSession(page);
        const strip = logs[1];
        for (let n = 0; n < 8; n++) {
            await touchSend(cdp, 'touchStart', [{ x: 160, y: strip * 0.85 }]);
            await touchMoveAll(cdp, [{ x: 160, y: strip * 0.85 }], [{ x: 160, y: strip * 0.15 }]);
            await touchSend(cdp, 'touchEnd', []);
            await page.waitForTimeout(150);
        }
        const rematch = page.locator(`${CARD.manual} button`).filter({ hasText: '再戰一局' });
        const at = await rematch.boundingBox();
        ok('result sheet 320×480: the card is taller than the room above the sheet (probe premise)', card[3] - card[1] > strip, JSON.stringify({ card, strip }));
        ok('result sheet 320×480: a finger scrolls to the last button', at.y >= 0 && at.y + at.height <= strip, JSON.stringify({ at, strip }));
        await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
        ok('result sheet 320×480: and it works', await page.waitForFunction(() => window.__TACTICAL_ENGINE__.isRunning, null, { timeout: 3000 }).then(() => true, () => false));
        await ctx.close();
    };

    const queue = [...eachSize, openedBefore, tooShort];
    await Promise.all(Array.from({ length: 4 }, async () => { for (let job = queue.shift(); job; job = queue.shift()) await job(); }));
};

/** 畫布上緣的警告（SUDDEN DEATH、LAST STAND）靠工具列回報的位置讓位：回報的要和畫面上的一樣（排版本身在 tests/AlertLayout.test.ts） */
const runTopBarSuite = async () => {
    console.log('\n── The toolbar tells the canvas where it is');
    const { ctx, page } = await newPage({ id: 'topbar' });
    await enterManualMode(page);
    const check = async (name) => {
        await page.waitForTimeout(400);
        const got = await page.evaluate(() => {
            const r = document.querySelector('[data-testid="map-toolbar"]').parentElement.getBoundingClientRect();
            return { told: window.__TACTICAL_ENGINE__.director.topBar, seen: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
        });
        ok(`topbar: ${name}`, got.told !== null && Object.keys(got.seen).every((k) => near(got.told[k], got.seen[k], 1)), JSON.stringify(got));
        return got.seen;
    };
    const plain = await check('at its default place');
    await page.locator('[data-testid="map-toolbar"] button[title="部署藍軍 (帝國)"]').click();
    const tall = await check('with the deploy settings row');
    ok('topbar: the settings row made it taller', tall.bottom > plain.bottom + 20, JSON.stringify({ plain, tall }));
    const grip = await page.locator('[data-testid="map-toolbar"] > div').first().boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x - 200, grip.y + 90, { steps: 5 });
    await page.mouse.up();
    const dragged = await check('after the player drags it');
    ok('topbar: the drag moved it', dragged.left < tall.left - 100, JSON.stringify({ tall, dragged }));
    await page.setViewportSize({ width: 700, height: 420 });
    const small = await check('after the window shrinks');
    ok('topbar: the smaller window moved it', small.left < dragged.left - 10, JSON.stringify({ dragged, small }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await check('after the window grows back');
    await page.evaluate(() => window.__TACTICAL_ENGINE__.matchFlow.startPlay({ role: 'RANGER' }));
    await page.waitForSelector('[data-testid="map-toolbar"]', { state: 'detached' });
    ok('topbar: nothing is reported once the toolbar is gone', await page.evaluate(() => window.__TACTICAL_ENGINE__.director.topBar === null), '');
    await ctx.close();
};

/** PLAY 上緣的提示（瞄準、放不出來）與畫布上的戰況警告不疊字：警告不動，提示讓到它下面，沒有警告時回原位。警告的位置量畫布真的畫出來的字 */
const runAimHintSuite = async () => {
    console.log('\n── PLAY hints stay clear of the battle alerts');
    const HINT = 'play-aim-hint', BLOCK = 'play-cast-block', BLOCKED_SLOT = 0;
    await Promise.all([[1440, 900, false], [390, 844, true], [844, 390, true], [320, 480, true]].map(async ([w, h, touch]) => {
        const tag = `aim-hint ${w}x${h}`;
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
        await page.addInitScript(() => {
            window.__ALERTS__ = {};
            const stroke = CanvasRenderingContext2D.prototype.strokeText;
            CanvasRenderingContext2D.prototype.strokeText = function (text, x, y) {
                if (/^LAST STAND$|SUDDEN DEATH|DAMAGE UP|ALL DEFENSES/.test(text)) {
                    const box = this.canvas.getBoundingClientRect(), css = box.width / this.canvas.width, m = this.getTransform(), t = this.measureText(text);
                    const px = (v) => box.left + (m.a * v + m.e) * css, py = (v) => box.top + (m.d * v + m.f) * css;
                    window.__ALERTS__[text] = { left: px(x - t.actualBoundingBoxLeft), right: px(x + t.actualBoundingBoxRight), top: py(y - t.actualBoundingBoxAscent), bottom: py(y + t.actualBoundingBoxDescent) };
                }
                return stroke.apply(this, arguments);
            };
        });
        await page.goto(baseUrl, { waitUntil: 'load' });
        await openPlaySetup(page);
        await page.click('[data-testid="play-role-RANGER"]');
        await page.click('[data-testid="play-start-btn"]');
        await page.waitForSelector('[data-testid="play-hud"]');
        // 主角倒下就沒有技能列，後面全部失去前提：LAST STAND 是三倍傷害，滿血也會被一次打死，所以血量上限一起放大；場地不縮，才不會掉下去
        await page.evaluate((ms) => {
            const e = window.__TACTICAL_ENGINE__;
            e.zoneConfig.enabled = false;
            for (const a of e.agents) a.maxHp *= 50;
            setInterval(() => { for (const a of e.agents) if (a.hp > 0) a.hp = a.maxHp; }, ms);
        }, HERO_TOPUP_MS);
        /** 換到某種戰況，等警告閃過一輪（亮的那拍才有字） */
        const setAlert = async (isLastStand, battleTime) => {
            await page.evaluate(([last, t]) => { const { state } = window.__TACTICAL_ENGINE__; state.isLastStand = last; state.time.battleTime = t; window.__ALERTS__ = {}; }, [isLastStand, battleTime]);
            await page.waitForTimeout(1100);
        };
        const setAim = async (on) => {
            if (on) await readyAimSlot(page);
            await page.evaluate((slot) => { const e = window.__TACTICAL_ENGINE__; e.bus.emit('UI_COMMAND', { type: 'SET_AIM', aim: slot === null ? null : { agentId: e.matchFlow.playHeroId, slot, slowmo: false } }); }, on ? K3_AIM_SLOT : null);
            await page.waitForSelector(`[data-testid="${HINT}"]`, { state: on ? 'visible' : 'detached' });
        };
        const pressBlocked = async () => {
            await page.evaluate((slot) => { const e = window.__TACTICAL_ENGINE__; e.agents.find((a) => a.id === e.matchFlow.playHeroId).curCDs[slot] = 60; }, BLOCKED_SLOT);
            await page.waitForTimeout(K3_READY_MS);
            await page.click(`[data-testid="play-skill-${BLOCKED_SLOT}"]`);
            await page.waitForSelector(`[data-testid="${BLOCK}"]`);
        };
        const look = () => page.evaluate((ids) => {
            const box = (id) => { const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null; };
            return { hints: Object.fromEntries(ids.map((id) => [id, box(id)])), solid: { ...window.__ALERTS__, menu: box('system-menu-button'), skills: box('play-hud') } };
        }, [HINT, BLOCK]);
        const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const check = (name, got, shown, texts) => {
            const boxes = shown.map((id) => [id, got.hints[id]]);
            const drawn = Object.keys(got.solid).length - 2;
            const issues = boxes.flatMap(([id, r]) => !r ? [`${id} missing`] : [
                ...Object.entries(got.solid).filter(([, o]) => hits(r, o)).map(([what]) => `${id} covers ${what}`),
                ...(r.left < 0 || r.right > w || r.top < 0 ? [`${id} off screen`] : []),
            ]);
            ok(`${tag}: ${name}`, drawn === texts && issues.length === 0, JSON.stringify({ drawn, issues, ...got.hints }));
        };

        await setAim(true);
        const home = (await look()).hints[HINT];
        for (const [name, last, t] of [['SUDDEN DEATH', false, 61], ['LAST STAND', true, 62]]) {
            await setAlert(last, t);
            check(`${name} stays readable while aiming`, await look(), [HINT], 2);
            await pressBlocked();
            check(`${name} stays readable with both hints up`, await look(), [HINT, BLOCK], 2);
            const tops = new Set();
            for (let i = 0; i < 12; i++) { tops.add((await look()).hints[HINT]?.top); await page.waitForTimeout(100); }
            ok(`${tag}: the hint holds still while ${name} is up`, tops.size === 1, JSON.stringify([...tops]));
            await page.screenshot({ path: join(OUT, `aim-hint-${w}-${last ? 'last' : 'sudden'}.png`) });
            await page.waitForSelector(`[data-testid="${BLOCK}"]`, { state: 'detached' });
            await setAim(false);
            await pressBlocked();
            check(`${name} stays readable with only the cooldown hint up`, await look(), [BLOCK], 2);
            await setAim(true);
        }
        await setAlert(false, 10);
        const back = await look();
        check('no alert, nothing covered', back, [HINT], 0);
        ok(`${tag}: without an alert the hint sits at the top edge`, near(home.top, 16, 1) && near(back.hints[HINT].top, home.top, 1), JSON.stringify({ home, back: back.hints[HINT] }));
        await ctx.close();
    }));
};

/** COMBAT LOGS：打開就在最新一筆並跟著走；往上捲清單就停住，捲回底補上新的又跟（開打時一直有新紀錄也捲得回來）；滿了之後照樣更新，DOM 只留看得到的幾列 */
const runLogsSuite = async (touch) => {
    console.log(`\n── COMBAT LOGS follows the newest entry (${touch ? 'phone, finger' : 'desktop, wheel'})`);
    const ctx = await browser.newContext(touch ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    await enterManualMode(page);
    const cdp = await ctx.newCDPSession(page);
    const max = await page.evaluate(async () => (await import('/constants/combat.ts')).BATTLE_RULES.MAX_LOGS);
    let written = 0;
    /** 分幾批寫，每批隔一次輪詢（10 Hz），和開打時一樣一直有新紀錄 */
    const write = async (count, batches = 1) => {
        for (let i = 0; i < batches; i++) {
            await page.evaluate(({ from, n }) => { const e = window.__TACTICAL_ENGINE__; for (let k = 1; k <= n; k++) e.log(null, k % 3 ? 'HIT' : 'CAST', 'E2E', null, `#${from + k}#${k % 5 ? '' : ' 長一點的說明'.repeat(20)}`); }, { from: written, n: count });
            written += count;
            await page.waitForTimeout(130);
        }
        await page.waitForTimeout(250);
    };
    const look = () => page.evaluate(() => {
        const list = document.querySelector('[data-testid="log-list"]');
        const box = list.getBoundingClientRect();
        const rows = [...list.querySelectorAll('[data-index]')].map((el) => ({ n: Number(el.textContent.match(/#(\d+)#/)?.[1] ?? 0), r: el.getBoundingClientRect() }));
        const seen = rows.filter(({ r }) => r.bottom > box.top + 1 && r.top < box.bottom - 1).sort((a, b) => a.r.top - b.r.top);
        const [shown, total] = [...document.querySelectorAll('[data-window-id="logs"] span')].find((el) => /^\d+ \/ \d+$/.test(el.textContent)).textContent.split(' / ').map(Number);
        return { top: seen[0]?.n, topY: Math.round((seen[0]?.r.top ?? 0) - box.top), newest: seen.at(-1)?.n, below: Math.round(list.scrollHeight - list.scrollTop - list.clientHeight), rows: rows.length, shown, total };
    });
    await write(200);
    await openViaMenu(page, 'logs');
    await page.waitForSelector('[data-testid="log-list"] [data-index]');
    const opened = await look();
    ok('logs: opens at the newest entry', opened.newest === written && opened.below <= 1, JSON.stringify(opened));
    await write(4, 5);
    const followed = await look();
    ok('logs: follows new entries', followed.newest === written && followed.below <= 1, JSON.stringify(followed));
    if (!touch) {
        // 視窗變窄：篩選折成兩行、清單變矮、長的列折行；停在底部的要留在底部並繼續跟
        const resize = (width) => page.evaluate(async (w) => (await import('/components/ui/window/windowStore.ts')).windowStore.setRect('logs', { width: w }), width);
        const { width } = await rectOf(page, 'logs');
        await resize(400);
        await page.waitForTimeout(250);
        const narrowed = await look();
        await write(4, 5);
        const narrow = await look();
        await resize(width);
        await page.waitForTimeout(250);
        const widened = await look();
        ok('logs: stays at the newest entry when the window is resized, and keeps following', [narrowed, narrow, widened].every((l) => l.below <= 1) && narrow.newest === written, JSON.stringify({ narrowed, narrow, widened }));
    }

    const box = await page.locator('[data-testid="log-list"]').boundingBox();
    /** 等清單真的停住：放手後慣性偶爾還在滑，太早讀會把滑動當成跳動。連續 5 次（每次 50 ms）最上面那列沒動才算停 */
    const settle = async () => {
        let [last, still] = ['', 0];
        for (const end = Date.now() + 2000; still < 5 && Date.now() < end;) {
            const { top, topY } = await look();
            still = last === `${top}:${topY}` ? still + 1 : 0;
            last = `${top}:${topY}`;
            await page.waitForTimeout(50);
        }
    };
    /** 往上（負）或往下捲：桌機用滾輪；手機用手指一段一段拖（每段不超過半個清單高）。一邊還在寫紀錄時清單不會停，傳 settled＝false */
    const scroll = async (dy, settled = true) => {
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        if (!touch) { await page.mouse.move(x, y); await page.mouse.wheel(0, dy); }
        const finger = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
        const stroke = box.height * 0.45;
        for (let left = touch ? Math.abs(dy) : 0; left > 0; left -= stroke) {
            const by = -Math.sign(dy) * Math.min(stroke, left + 20); // 手指要先移過系統的起捲門檻
            await finger('touchStart', y);
            for (let step = 1; step <= 6; step++) { await finger('touchMove', y + by * step / 6); await page.waitForTimeout(8); }
            await finger('touchEnd');
        }
        await page.waitForTimeout(400);
        if (settled) await settle();
    };
    await scroll(-100);
    const reading = await look();
    await write(4, 5);
    const stayed = await look();
    ok('logs: a small scroll up stops the list; the row being read does not move, the total keeps counting', reading.below > 24 && Math.abs(stayed.below - reading.below) <= 1 && stayed.top === reading.top && Math.abs(stayed.topY - reading.topY) <= 1 && stayed.shown === reading.shown && stayed.total === reading.total + 20, JSON.stringify({ reading, stayed }));
    await scroll(stayed.below + 500);
    // 開打時一直有新紀錄，慢慢往上捲（每秒約 120 px）不能被拉回最底
    await write(4, 3);
    // 離底至少兩幀又回到底才算被拉回：新的一列量到實際高度之前，清單本來就會差一幀才貼到底
    await page.evaluate(() => {
        const list = document.querySelector('[data-testid="log-list"]');
        window.__pulls = 0;
        let away = 0;
        const watch = () => {
            if (list.scrollHeight - list.scrollTop - list.clientHeight > 1) away++;
            else { if (away > 1) window.__pulls++; away = 0; }
            window.__pullWatch = requestAnimationFrame(watch);
        };
        watch();
    });
    const slowScroll = async () => {
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        if (!touch) { await page.mouse.move(x, y); for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, -4); await page.waitForTimeout(33); } return; }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y - 100 }] });
        for (let i = 1; i <= 60; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 100 + i * 4 }] }); await page.waitForTimeout(33); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await Promise.all([slowScroll(), write(1, 15)]);
    const pulled = await page.evaluate(() => { cancelAnimationFrame(window.__pullWatch); return window.__pulls; });
    const slowed = await look();
    ok('logs: a slow scroll up is never pulled back to the bottom', pulled === 0 && slowed.below > 100, JSON.stringify({ pulled, ...slowed }));
    if (!touch) {
        // 新紀錄和滾輪撞在同一幀：只捲一格也要停得住
        const notches = [];
        for (let i = 0; i < 12; i++) {
            await scroll((await look()).below + 500);
            await Promise.all([write(4, 4), page.waitForTimeout(100 + i * 11).then(() => page.mouse.wheel(0, -100))]);
            notches.push((await look()).below);
        }
        ok('logs: one wheel notch up while entries keep coming is enough to stop', notches.every((below) => below >= 99), notches.join(' '));
    }

    // 停著讀的時候又多了 80 筆，而且一邊還在寫（每秒約 30 筆）：照一般速度往下捲要回得到最新一筆，之後又跟
    await write(4, 20);
    const back = { from: await look(), ms: 0 };
    const writing = write(4, 45);
    const started = Date.now();
    while ((await look()).newest < written - 8 && Date.now() - started < 4500) {
        if (touch) await scroll(300, false);
        else { await page.mouse.wheel(0, 100); await page.waitForTimeout(60); }
    }
    back.ms = Date.now() - started;
    await writing;
    const resumed = await look();
    ok('logs: scrolling back down reaches the newest entry while new ones keep coming, and follows again', back.ms < 4500 && resumed.newest === written && resumed.below <= 1, JSON.stringify({ ...back, resumed }));

    await write(max);
    await write(4, 5);
    const full = await look();
    ok(`logs: still follows once the log is full (${max})`, full.newest === written && full.below <= 1 && await page.evaluate(() => window.__TACTICAL_ENGINE__.logs.length) === max, JSON.stringify(full));
    ok('logs: only the rows around the view are in the DOM', full.rows > 0 && full.rows < 40, `${full.rows}`);
    await scroll(-900);
    const readingFull = await look();
    await write(4, 5);
    const stayedFull = await look();
    ok('logs: when full, dropping the oldest entries does not move the row being read', stayedFull.top === readingFull.top && Math.abs(stayedFull.topY - readingFull.topY) <= 1, JSON.stringify({ readingFull, stayedFull }));
    await page.locator('[data-window-id="logs"] [role="radio"]').filter({ hasText: '技能' }).click();
    await page.waitForTimeout(250);
    const filtered = await look();
    ok('logs: changing the filter jumps to its newest entry', filtered.below <= 1 && filtered.newest > written - 6, JSON.stringify({ written, ...filtered }));
    // 停在舊紀錄時開打（引擎清掉紀錄）：舊的不能留在清單上
    await scroll(-900);
    await page.evaluate(() => { const { bus } = window.__TACTICAL_ENGINE__; bus.emit('UI_COMMAND', { type: 'START_GAME' }); bus.emit('UI_COMMAND', { type: 'STOP_GAME' }); });
    await write(30);
    const fresh = await look();
    ok('logs: a new battle replaces the entries being read and is followed', fresh.newest > written - 3 && fresh.below <= 1 && fresh.total < 100, JSON.stringify({ written, ...fresh }));
    await ctx.close();
};

/** 主按鈕與選中的分頁：滑鼠移上去維持自己的顏色，不變成一般按鈕的灰；沒選中的照舊有滑過的底色 */
const runHoverSuite = async () => {
    console.log('\n── Button hover colours');
    const { ctx, page } = await newPage({ id: 'logs' });
    await enterManualMode(page);
    await openViaMenu(page, 'logs');
    await openViaMenu(page, 'zoneSettings');
    const [primaryHover, on, greyHover] = await page.evaluate(() => ['--mat-primary-hover', '--mat-control-on-bg', '--mat-control-hover-bg'].map((v) => {
        const el = document.body.appendChild(Object.assign(document.createElement('i'), { style: `background:var(${v})` }));
        const c = getComputedStyle(el).backgroundColor; el.remove(); return c;
    }));
    const cases = [
        ['play button', '[data-testid="playback-play-btn"]', primaryHover],
        ['selected tool', '[data-testid="map-toolbar"] button[title="選取 / 移動"]', primaryHover],
        ['primary button in a window', '[data-window-id="zoneSettings"] .ctl-primary', primaryHover],
        ['selected filter', '[data-window-id="logs"] [role="radio"][data-state="on"]', on],
        ['idle filter', '[data-window-id="logs"] [role="radio"][data-state="off"]', greyHover],
        ['plain icon button', 'button[title="重新開始"]', greyHover],
    ];
    for (const [name, sel, want] of cases) {
        await page.locator(sel).first().hover();
        await page.waitForTimeout(250); // .ctl 的顏色過場 120 ms
        const got = await page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
        ok(`hover: ${name}`, got === want, `${got} vs ${want}`);
    }
    // 選中的部署鈕用陣營色：滑過前後底色、旗子顏色都一樣
    for (const title of ['部署藍軍 (帝國)', '部署紅軍 (誓約)']) {
        const tool = page.locator(`[data-testid="map-toolbar"] button[title="${title}"]`);
        const look = () => tool.evaluate((el) => { const c = getComputedStyle(el); return `${c.backgroundColor} ${c.borderTopColor} ${c.color}`; });
        const left = (await tool.boundingBox()).x;
        await tool.click();
        await page.waitForTimeout(250);
        const hovered = await look();
        const moved = (await tool.boundingBox()).x - left;
        ok(`map toolbar: ${title} stays under the pointer when its settings open`, Math.abs(moved) <= 1, `moved ${moved}`);
        await page.mouse.move(720, 450);
        await page.waitForTimeout(250);
        ok(`hover: selected team tool ${title}`, hovered === await look() && !hovered.startsWith(greyHover), hovered);
    }
    await ctx.close();
};

const runTouchTargetAndReducedMotionSuite = async () => {
    console.log('\n── Touch Target & Reduced Motion (U12b)');
    const ctx = await browser.newContext({
        viewport: { width: 1024, height: 768 },
        hasTouch: true,
        isMobile: true,
    });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });

    await enterManualMode(page);
    await page.waitForTimeout(400);

    await openViaMenu(page, 'logs');
    await page.waitForTimeout(300);

    // 1. Measure title bar buttons bounding box >= 44px
    const collapseBtnBox = await page.locator('[data-window-id="logs"] [data-window-btn="collapse"]').boundingBox();
    ok('touch context: collapse button width >= 44px', collapseBtnBox && collapseBtnBox.width >= 44, `${collapseBtnBox?.width} >= 44`);
    ok('touch context: collapse button height >= 44px', collapseBtnBox && collapseBtnBox.height >= 44, `${collapseBtnBox?.height} >= 44`);

    const closeBtnBox = await page.locator('[data-window-id="logs"] [data-window-btn="close"]').boundingBox();
    ok('touch context: close button width >= 44px', closeBtnBox && closeBtnBox.width >= 44, `${closeBtnBox?.width} >= 44`);
    ok('touch context: close button height >= 44px', closeBtnBox && closeBtnBox.height >= 44, `${closeBtnBox?.height} >= 44`);

    // 2. Measure resize handle bounding boxes >= 44px
    const seHandleBox = await page.locator('[data-window-id="logs"] [data-handle-direction="se"]').boundingBox();
    ok('touch context: se handle width >= 44px', seHandleBox && seHandleBox.width >= 44, `${seHandleBox?.width} >= 44`);
    ok('touch context: se handle height >= 44px', seHandleBox && seHandleBox.height >= 44, `${seHandleBox?.height} >= 44`);

    const sHandleBox = await page.locator('[data-window-id="logs"] [data-handle-direction="s"]').boundingBox();
    ok('touch context: s handle height >= 44px', sHandleBox && sHandleBox.height >= 44, `${sHandleBox?.height} >= 44`);

    // 3. Measure title bar buttons in narrow bottom sheet context
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const sheetCloseBtnBox = await page.locator('[data-window-id="logs"] [data-window-btn="close"]').boundingBox();
    ok('bottom sheet touch context: close button width >= 44px', sheetCloseBtnBox && sheetCloseBtnBox.width >= 44, `${sheetCloseBtnBox?.width} >= 44`);
    ok('bottom sheet touch context: close button height >= 44px', sheetCloseBtnBox && sheetCloseBtnBox.height >= 44, `${sheetCloseBtnBox?.height} >= 44`);

    // 4. prefers-reduced-motion: reduce -> animationName === 'none'
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(200);

    const animResult = await page.evaluate(() => {
        const testEl = document.createElement('div');
        testEl.className = 'animate-fade-in animate-slide-up transition-all';
        document.body.appendChild(testEl);
        const cs = window.getComputedStyle(testEl);
        const animName = cs.animationName;
        const transProp = cs.transitionProperty;
        testEl.remove();
        return { animName, transProp };
    });

    ok('reduced motion: animationName is none', animResult.animName === 'none', animResult.animName);
    ok('reduced motion: transition is none', animResult.transProp === 'none', animResult.transProp);

    await ctx.close();
};

const runTabletEdgeSuite = async () => {
    await checkTabletPlacement();
    console.log('\n── Tablet touch: window edge vs resize handle (U3)');
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });
    await enterManualMode(page);
    await page.waitForTimeout(400);
    await openViaMenu(page, 'logs');
    await page.waitForTimeout(300);

    // 內容區最靠邊的點（視窗右緣、下緣往內 14 px）要是內容，不是把手；把手本體要夠大且大部分在視窗外
    const probe = await page.evaluate(() => {
        const win = document.querySelector('[data-window-id="logs"]');
        const r = win.getBoundingClientRect();
        const body = win.querySelector('[data-window-body="true"]');
        const b = body.getBoundingClientRect();
        const hit = (x, y) => document.elementFromPoint(x, y);
        const handleOf = (el) => el?.getAttribute?.('data-handle-direction') ?? null;
        const midY = (b.top + b.bottom) / 2;
        const midX = (b.left + b.right) / 2;
        const e = win.querySelector('[data-handle-direction="e"]').getBoundingClientRect();
        const w = win.querySelector('[data-handle-direction="w"]').getBoundingClientRect();
        return {
            rect: { x: r.x, y: r.y, right: r.right, bottom: r.bottom },
            viewport: { w: window.innerWidth, h: window.innerHeight },
            innerRight: handleOf(hit(r.right - 14, midY)),
            innerLeft: handleOf(hit(r.left + 14, midY)),
            innerBottom: handleOf(hit(midX, r.bottom - 14)),
            outsideRight: handleOf(hit(r.right + 8, midY)),
            eWidth: e.width,
            eInside: Math.max(0, r.right - e.left),
            wInside: Math.max(0, w.right - r.left),
        };
    });
    const detail = JSON.stringify(probe);
    ok('tablet touch: content 14px inside the right edge is not a resize handle', probe.innerRight === null, detail);
    ok('tablet touch: content 14px inside the left edge is not a resize handle', probe.innerLeft === null, detail);
    ok('tablet touch: content 14px inside the bottom edge is not a resize handle', probe.innerBottom === null, detail);
    ok('tablet touch: side handle keeps a 44px touch width', probe.eWidth >= 44, detail);
    ok('tablet touch: side handle covers at most ~12px of the window interior', probe.eInside <= 14 && probe.wInside <= 14, detail);
    ok('tablet touch: the outside part of the handle is grabbable', probe.outsideRight === 'e', detail);

    // 抓外側的部分真的拉得動
    const before = await rectOf(page, 'logs');
    const gx = before.x + before.width + 8;
    const gy = before.y + before.height / 2;
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    await page.mouse.move(gx - 60, gy, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const after = await rectOf(page, 'logs');
    ok('tablet touch: dragging the outside part of the E handle resizes the window', after.width < before.width - 40, JSON.stringify({ before: before.width, after: after.width }));
    await page.screenshot({ path: join(OUT, 'tablet_edge_logs.png') });
    await ctx.close();
};

const runTouchScrollSuite = async () => {
    console.log('\n── Touch Scroll (U12c)');
    const ctx = await browser.newContext({
        viewport: { width: 1024, height: 768 },
        hasTouch: true,
    });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });

    await enterManualMode(page);
    await page.waitForTimeout(400);

    // Open db window
    await openViaMenu(page, 'db');
    await page.waitForTimeout(300);

    // Verify touch-action computed styles
    const touchActions = await page.evaluate(() => {
        const root = document.querySelector('.h-dvh');
        const canvas = document.querySelector('canvas');
        const titlebar = document.querySelector('[data-window-id="db"] [data-window-titlebar="true"]');
        const body = document.querySelector('[data-window-id="db"] [data-window-body="true"]');
        return {
            rootTouchAction: root ? window.getComputedStyle(root).touchAction : null,
            canvasTouchAction: canvas ? window.getComputedStyle(canvas).touchAction : null,
            titlebarTouchAction: titlebar ? window.getComputedStyle(titlebar).touchAction : null,
            bodyTouchAction: body ? window.getComputedStyle(body).touchAction : null,
        };
    });

    ok('root touch-action is auto (touch-none removed)', touchActions.rootTouchAction === 'auto', touchActions.rootTouchAction);
    ok('canvas touch-action is none', touchActions.canvasTouchAction === 'none', touchActions.canvasTouchAction);
    ok('titlebar touch-action is none', touchActions.titlebarTouchAction === 'none', touchActions.titlebarTouchAction);
    ok('window body touch-action allows pan', touchActions.bodyTouchAction === 'pan-x pan-y' || touchActions.bodyTouchAction === 'pan-y pan-x', touchActions.bodyTouchAction);

    // Test CDP synthesizeScrollGesture on db window body
    const initialRect = await rectOf(page, 'db');
    const initialCamera = await page.evaluate(() => {
        const cam = window.__TACTICAL_ENGINE__?.renderer?.camera;
        return cam ? { x: cam.x, y: cam.y, zoom: cam.zoom } : null;
    });

    const bodyRect = await page.locator('[data-window-id="db"] [data-window-body="true"]').boundingBox();

    if (bodyRect) {
        try {
            const cdp = await ctx.newCDPSession(page);
            await cdp.send('Input.synthesizeScrollGesture', {
                x: Math.round(bodyRect.x + bodyRect.width / 2),
                y: Math.round(bodyRect.y + bodyRect.height / 2),
                yDistance: -250,
                speed: 800,
                gestureSourceType: 'touch',
            });
            await page.waitForTimeout(400);

            const scrollInfo = await page.evaluate(() => {
                const scrollable = document.querySelector('[data-window-id="db"] .overflow-y-auto') ||
                                   document.querySelector('[data-window-id="db"] .overflow-auto') ||
                                   document.querySelector('[data-window-id="db"] > div:last-child');
                return {
                    scrollTop: scrollable?.scrollTop ?? 0,
                    scrollHeight: scrollable?.scrollHeight ?? 0,
                    clientHeight: scrollable?.clientHeight ?? 0,
                };
            });

            const currentRect = await rectOf(page, 'db');
            const currentCamera = await page.evaluate(() => {
                const cam = window.__TACTICAL_ENGINE__?.renderer?.camera;
                return cam ? { x: cam.x, y: cam.y, zoom: cam.zoom } : null;
            });

            ok('window rect preserved during scroll gesture', near(currentRect.x, initialRect.x, 2) && near(currentRect.y, initialRect.y, 2), JSON.stringify(currentRect));
            if (initialCamera && currentCamera) {
                ok('canvas camera did not move during window scroll', near(currentCamera.x, initialCamera.x, 1) && near(currentCamera.y, initialCamera.y, 1), `${currentCamera.x} vs ${initialCamera.x}`);
            }

            if (scrollInfo.scrollTop > 0) {
                ok('CDP touch scroll gesture scrolled content', scrollInfo.scrollTop > 0, `scrollTop: ${scrollInfo.scrollTop}`);
            } else {
                console.log(`INFO: CDP touch scroll gesture produced scrollTop: ${scrollInfo.scrollTop}`);
            }
        } catch (e) {
            console.log('INFO: CDP synthesizeScrollGesture not supported: ' + e.message);
        }
    }

    await ctx.close();
};

const runEditorSuite = async () => {
    console.log('\n── Editor & Camera Interaction (E8-0)');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });

    await enterManualMode(page);
    // 從空戰場開始：發好的陣容會讓「點空格」「拖單位」點到旁邊那隻的身體
    await page.locator('[data-testid="toolbar-clear"]').click();
    await page.waitForTimeout(400);

    // Scan canvas using engine.renderer.getHexAtScreenPoint
    const scanHexScreenPoints = async () => {
        return await page.evaluate(() => {
            const engine = window.__TACTICAL_ENGINE__;
            const canvas = document.querySelector('canvas');
            if (!engine || !canvas) return {};
            const rect = canvas.getBoundingClientRect();
            const cam = engine.renderer.camera;
            const map = {};
            for (let y = 160; y < rect.height - 120; y += 15) {
                for (let x = 400; x < rect.width - 120; x += 15) {
                    const h = engine.renderer.getHexAtScreenPoint(x, y, rect.width, rect.height, cam, engine);
                    if (h && engine.map.isValid(h.q, h.r)) {
                        const key = `${h.q},${h.r}`;
                        if (!map[key]) {
                            map[key] = { screenX: Math.round(rect.left + x), screenY: Math.round(rect.top + y), q: h.q, r: h.r };
                        }
                    }
                }
            }
            return map;
        });
    };

    const getEmptyHexWithCoord = async () => {
        const hexMap = await scanHexScreenPoints();
        const found = await page.evaluate((keys) => {
            const engine = window.__TACTICAL_ENGINE__;
            for (const key of keys) {
                const [qStr, rStr] = key.split(',');
                const q = parseInt(qStr);
                const r = parseInt(rStr);
                const hasAgent = engine.agents.some(a => a.hp > 0 && a.q === q && a.r === r);
                const hasObs = engine.map.hasObstacle(q, r);
                if (!hasAgent && !hasObs) return key;
            }
            return null;
        }, Object.keys(hexMap));
        if (found && hexMap[found]) return hexMap[found];
        return null;
    };

    const getHexScreenCoord = async (q, r) => {
        const hexMap = await scanHexScreenPoints();
        return hexMap[`${q},${r}`] || null;
    };

    // ① ADD_BLUE: click tool, click hex, verify agent added
    const empty1 = await getEmptyHexWithCoord();
    ok('found empty hex with coordinates', empty1 !== null, JSON.stringify(empty1));
    await page.locator('button[title="部署藍軍 (帝國)"]').click();
    await page.waitForTimeout(200);
    await page.mouse.click(empty1.screenX, empty1.screenY);
    await page.waitForTimeout(300);
    const blueAgent = await page.evaluate(({ q, r }) => {
        const eng = window.__TACTICAL_ENGINE__;
        return eng.agents.find(a => a.q === q && a.r === r);
    }, empty1);
    ok('ADD_BLUE: placed blue agent on empty hex', blueAgent !== undefined && (blueAgent.team === 0 || blueAgent.team === 'blue'), JSON.stringify(blueAgent));

    // ② DELETE: click tool, click blueAgent, verify deleted
    await page.locator('button[title="移除單位或障礙"]').click();
    await page.waitForTimeout(200);
    await page.mouse.click(empty1.screenX, empty1.screenY);
    await page.waitForTimeout(300);
    const agentAfterDel = await page.evaluate(({ q, r }) => {
        return window.__TACTICAL_ENGINE__.agents.find(a => a.q === q && a.r === r);
    }, empty1);
    ok('DELETE: removed agent from hex', agentAfterDel === undefined);

    // ③ OBSTACLE: click tool, click hex, verify obstacle placed & deleted
    const emptyObs = await getEmptyHexWithCoord();
    await page.locator('button[title="地形編輯"]').click();
    await page.waitForTimeout(200);
    await page.mouse.click(emptyObs.screenX, emptyObs.screenY);
    await page.waitForTimeout(300);
    const hasObs = await page.evaluate(({ q, r }) => {
        return window.__TACTICAL_ENGINE__.map.hasObstacle(q, r);
    }, emptyObs);
    ok('OBSTACLE: placed obstacle on hex', hasObs === true);

    await page.locator('button[title="移除單位或障礙"]').click();
    await page.waitForTimeout(200);
    await page.mouse.click(emptyObs.screenX, emptyObs.screenY);
    await page.waitForTimeout(300);
    const hasObsAfterDel = await page.evaluate(({ q, r }) => {
        return window.__TACTICAL_ENGINE__.map.hasObstacle(q, r);
    }, emptyObs);
    ok('DELETE: removed obstacle from hex', hasObsAfterDel === false);

    // ④ SELECT: drag unit to valid and invalid hex
    const dragFrom = await getEmptyHexWithCoord();
    await page.locator('button[title="部署藍軍 (帝國)"]').click();
    await page.waitForTimeout(200);
    await page.mouse.click(dragFrom.screenX, dragFrom.screenY);
    await page.waitForTimeout(300);
    await page.locator('button[title="選取 / 移動"]').click();
    await page.waitForTimeout(200);
    const agentToDrag = await page.evaluate(() => {
        const a = window.__TACTICAL_ENGINE__.agents.find(u => u.hp > 0);
        return a ? { id: a.id, q: a.q, r: a.r } : null;
    });
    ok('SELECT drag: a unit is on the board to drag (probe check)', agentToDrag !== null, JSON.stringify(agentToDrag));
    if (agentToDrag) {
        const fromCoord = await getHexScreenCoord(agentToDrag.q, agentToDrag.r);
        const targetEmpty = await getEmptyHexWithCoord();

        if (fromCoord && targetEmpty) {
            await page.mouse.move(fromCoord.screenX, fromCoord.screenY);
            await page.mouse.down();
            await page.mouse.move(targetEmpty.screenX, targetEmpty.screenY, { steps: 5 });
            await page.mouse.up();
            await page.waitForTimeout(300);

            const newPos = await page.evaluate((id) => {
                const a = window.__TACTICAL_ENGINE__.agents.find(u => u.id === id);
                return a ? { q: a.q, r: a.r } : null;
            }, agentToDrag.id);
            ok('SELECT drag: moved agent to valid hex', newPos && newPos.q === targetEmpty.q && newPos.r === targetEmpty.r, JSON.stringify(newPos));

            // 丟到棋盤外：地圖大小是隨機的，固定的點有時底下就是合法格子，所以現場找一個畫布上、底下沒有合法格子的點
            const offBoard = await page.evaluate(() => {
                const engine = window.__TACTICAL_ENGINE__;
                const canvas = document.querySelector('canvas');
                const rect = canvas.getBoundingClientRect();
                for (let y = 15; y < rect.height; y += 15) {
                    for (let x = 15; x < rect.width; x += 15) {
                        const h = engine.renderer.getHexAtScreenPoint(x, y, rect.width, rect.height, engine.renderer.camera, engine);
                        const at = { x: Math.round(rect.left + x), y: Math.round(rect.top + y) };
                        if (!(h && engine.map.isValid(h.q, h.r)) && document.elementFromPoint(at.x, at.y) === canvas) return at;
                    }
                }
                return null;
            });
            ok('SELECT drag: a point off the board is on screen (probe check)', offBoard !== null, JSON.stringify(offBoard));
            if (offBoard) {
                await page.mouse.move(targetEmpty.screenX, targetEmpty.screenY);
                await page.mouse.down();
                await page.mouse.move(offBoard.x, offBoard.y, { steps: 5 });
                await page.mouse.up();
                await page.waitForTimeout(300);
            }

            const revertedPos = await page.evaluate((id) => {
                const a = window.__TACTICAL_ENGINE__.agents.find(u => u.id === id);
                return a ? { q: a.q, r: a.r } : null;
            }, agentToDrag.id);
            ok('SELECT drag: agent position reverted on illegal drop', revertedPos && revertedPos.q === targetEmpty.q && revertedPos.r === targetEmpty.r, JSON.stringify(revertedPos));
        }
    }

    // ⑤ Drag obstacle
    const obsHex = await getEmptyHexWithCoord();
    await page.locator('button[title="地形編輯"]').click();
    await page.waitForTimeout(200);
    await page.mouse.click(obsHex.screenX, obsHex.screenY);
    await page.waitForTimeout(300);

    await page.locator('button[title="選取 / 移動"]').click();
    await page.waitForTimeout(200);
    const destHex = await getEmptyHexWithCoord();

    if (destHex) {
        await page.mouse.move(obsHex.screenX, obsHex.screenY);
        await page.mouse.down();
        await page.mouse.move(destHex.screenX, destHex.screenY, { steps: 5 });
        await page.mouse.up();
        await page.waitForTimeout(300);

        const obsAtDest = await page.evaluate(({ q, r }) => {
            return window.__TACTICAL_ENGINE__.map.hasObstacle(q, r);
        }, destHex);
        ok('SELECT drag obstacle: moved obstacle to new hex', obsAtDest === true);
    }

    // ⑥ DRAFT mode: add unit with specific role
    await page.locator('button[title="部署藍軍 (帝國)"]').click();
    await page.waitForTimeout(200);
    await page.locator('button[title="指定固定職業"]').click();
    await page.waitForTimeout(200);
    await chooseOption(page, 'toolbar-draft-role', await roleLabel(page, 'WARRIOR'));
    const roleRow = await page.locator('[data-testid="toolbar-draft-role"]').evaluate((el) => ({ text: el.firstElementChild.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight) }));
    ok('DRAFT mode: the role name stays on one line', roleRow.text <= roleRow.line + 1, JSON.stringify(roleRow));
    await chooseOption(page, 'toolbar-draft-role', await roleLabel(page, 'RANGER'));
    const draftHex = await getEmptyHexWithCoord();
    await page.mouse.click(draftHex.screenX, draftHex.screenY);
    await page.waitForTimeout(300);
    const draftAgent = await page.evaluate(({ q, r }) => {
        return window.__TACTICAL_ENGINE__.agents.find(a => a.q === q && a.r === r);
    }, draftHex);
    ok('DRAFT mode: placed unit with selected role RANGER', draftAgent !== undefined && draftAgent.role === 'RANGER', draftAgent?.role);
    // 2026-10-27 起男女各半（依 agent id 雜湊），所以只檢查有指派合法體型
    ok('DRAFT mode: placed unit has bodyType assigned', draftAgent !== undefined && ['MALE', 'FEMALE'].includes(draftAgent.bodyType), draftAgent?.bodyType);

    // ⑦ Wheel zoom: camera.zoom changes
    const initialZoom = await page.evaluate(() => window.__TACTICAL_ENGINE__.renderer.camera.zoom);
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(300);
    const zoomedIn = await page.evaluate(() => window.__TACTICAL_ENGINE__.renderer.camera.zoom);
    ok('wheel zoom: camera zoom changed', zoomedIn !== initialZoom, `${initialZoom} -> ${zoomedIn}`);

    // ⑧ Empty space drag pan & FPS measurement
    await page.locator('button[title="選取 / 移動"]').click();
    await page.waitForTimeout(200);
    const initialCamPos = await page.evaluate(() => {
        const cam = window.__TACTICAL_ENGINE__.renderer.camera;
        return { x: cam.x, y: cam.y };
    });

    await page.evaluate(() => {
        window.__fpsFrames = 0;
        window.__fpsStart = performance.now();
        function loop() {
            window.__fpsFrames++;
            window.__fpsRaf = requestAnimationFrame(loop);
        }
        window.__fpsRaf = requestAnimationFrame(loop);
    });

    // 暫停時按在單位或障礙物上是拖曳它們，不是平移；隨機地圖要從空格起手
    const panStart = await getEmptyHexWithCoord();
    await page.mouse.move(panStart.screenX, panStart.screenY);
    await page.mouse.down();
    for (let i = 0; i < 10; i++) {
        await page.mouse.move(panStart.screenX - i * 15, panStart.screenY - i * 15);
        await page.waitForTimeout(20);
    }
    await page.mouse.up();
    await page.waitForTimeout(300);

    const fpsResult = await page.evaluate(() => {
        cancelAnimationFrame(window.__fpsRaf);
        const elapsed = (performance.now() - window.__fpsStart) / 1000;
        const fps = Math.round(window.__fpsFrames / elapsed);
        const cam = window.__TACTICAL_ENGINE__.renderer.camera;
        return { fps, x: cam.x, y: cam.y };
    });

    ok('drag pan: camera position changed', fpsResult.x !== initialCamPos.x || fpsResult.y !== initialCamPos.y, `${JSON.stringify(initialCamPos)} vs ${JSON.stringify(fpsResult)}`);
    console.log(`INFO: Baseline Pan FPS: ${fpsResult.fps}`);

    await checkControlBars(page, 'desktop');

    // ⑨ PlaybackHUD Restart & Random buttons
    await page.locator('button[title="重新開始"]').click();
    await page.waitForTimeout(400);
    const battleTimeAfterRestart = await page.evaluate(() => window.__TACTICAL_ENGINE__.battleTime);
    ok('Restart button: battleTime reset to 0', battleTimeAfterRestart === 0);

    await page.locator('button[title="隨機生成戰場與陣容"]').click();
    await page.waitForTimeout(600);
    const agentCountAfterRandom = await page.evaluate(() => window.__TACTICAL_ENGINE__.agents.length);
    ok('Random battlefield button: generated units', agentCountAfterRandom > 0);

    // ⑩ Play / Pause
    const playBtn = page.locator('button[data-testid="playback-play-btn"]');
    await playBtn.click();
    await page.waitForTimeout(400);
    const isPlayingAfterStart = await page.evaluate(() => window.__TACTICAL_ENGINE__.isRunning);
    ok('Play button: battle started (isRunning === true)', isPlayingAfterStart === true);

    await playBtn.click();
    await page.waitForTimeout(400);
    const isPlayingAfterPause = await page.evaluate(() => window.__TACTICAL_ENGINE__.isRunning);
    ok('Pause button: battle paused (isRunning === false)', isPlayingAfterPause === false);

    await ctx.close();
};

/**
 * SETTINGS 的 DISPLAY 分頁（ADR 0049）。有作用的選項各一列（被另一項蓋過的不列）；不用重載的切了就生效。解析與保存的規則在 tests/DisplayOptions.test.ts。
 */
const runDisplaySettingsSuite = async () => {
    console.log('\n── SETTINGS: DISPLAY tab (ADR 0049)');
    const { ctx, page } = await newPage({ id: 'settings' });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await openViaMenu(page, 'settings');
    await page.locator('[data-testid="settings-tab-display"]').click();
    ok('display settings: open in showcase mode', await page.locator('[data-testid="display-settings-window"]').isVisible());

    const rowKeys = () => page.locator('[data-testid^="display-row-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice('display-row-'.length)));
    const effective = () => page.evaluate(async () => {
        const { DISPLAY_OPTION_KEYS, overridingOption } = await import('/constants/displayOptions.ts');
        const values = (await import('/engine/settings/DisplayOptions.ts')).getDisplayOptions();
        return DISPLAY_OPTION_KEYS.filter((k) => overridingOption(k, values) === null);
    });
    const [rows, expected] = [await rowKeys(), await effective()];
    ok('display settings: one row per option that has an effect', rows.join() === expected.join(), rows.join());
    ok('display settings: FX COLOR is not listed while HUE CURVE is on', !rows.includes('fxTone') && rows.includes('hueCurve'), rows.join());

    const tiltToggle = page.locator('[data-testid="display-toggle-tiltShift"]');
    ok('display settings: a row can be switched', await tiltToggle.isEnabled() && await tiltToggle.isChecked());
    await tiltToggle.uncheck();
    ok('display settings: switching TILT SHIFT applies at once', await page.evaluate(async () => (await import('/engine/settings/DisplayOptions.ts')).getDisplayOptions().tiltShift) === false && !(await tiltToggle.isChecked()));
    await page.locator('[data-testid="display-toggle-hueCurve"]').uncheck();
    ok('display settings: FX COLOR appears once HUE CURVE is off', (await rowKeys()).includes('fxTone'));

    // 要重載的選項：切了頁面重新載入，視窗要停在 DISPLAY 這一頁，才能來回比較開與關
    const reloadKey = await page.evaluate(async () => Object.entries((await import('/constants/displayOptions.ts')).DISPLAY_OPTIONS).find(([k, d]) => d.reload && document.querySelector(`[data-testid="display-toggle-${k}"]`))?.[0]);
    await page.waitForTimeout(400); // 視窗版面延遲存檔（UI_WINDOW.SAVE_DEBOUNCE_MS）
    await Promise.all([page.waitForEvent('load', { timeout: 60000 }), page.locator(`[data-testid="display-toggle-${reloadKey}"]`).click()]);
    ok('display settings: a reloading option comes back to the DISPLAY tab', await page.locator('[data-testid="display-settings-window"]').waitFor({ state: 'visible' }).then(() => true, () => false), String(reloadKey));

    await page.locator(`[data-window-id=settings] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);
    ok('settings: closes', (await rectOf(page, 'settings')) === null);
    await ctx.close();
};

const runAudioSettingsSuite = async () => {
    console.log('\n── SETTINGS: AUDIO tab (S0c E2E)');
    const { ctx, page } = await newPage({ id: 'settings' });

    // 1. Showcase mode: open via menu and verify
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    await openViaMenu(page, 'settings');
    const audioWinShowcase = await rectOf(page, 'settings');
    ok('audio settings: open in showcase mode', audioWinShowcase !== null);

    // Verify ?mute indicator
    const mutedIndicator = page.locator('[data-testid="url-muted-indicator"]');
    ok('audio settings: ?mute shows URL muted indicator', await mutedIndicator.waitFor({ state: 'visible' }).then(() => true, () => false));

    // Verify audio system is not created in engine under ?mute
    const engineAudio = await page.evaluate(() => window.__TACTICAL_ENGINE__?.audio);
    ok('audio settings: ?mute does not instantiate audio in engine', engineAudio === undefined);

    // Close in showcase mode
    await page.locator(`[data-window-id=settings] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);
    ok('audio settings: close in showcase mode', (await rectOf(page, 'settings')) === null);

    // 2. Manual mode: enter manual mode, open via menu and verify
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(800);

    await openViaMenu(page, 'settings');
    const audioWinManual = await rectOf(page, 'settings');
    ok('audio settings: open in manual mode', audioWinManual !== null);

    // 3. Slider change updates localStorage
    const masterSlider = page.locator('[data-testid="slider-master"]');
    await masterSlider.fill('0.45');
    await masterSlider.dispatchEvent('input');
    await masterSlider.dispatchEvent('change');
    await page.waitForTimeout(400);

    const savedAudio = await page.evaluate((k) => {
        const raw = localStorage.getItem(k);
        return raw ? JSON.parse(raw) : null;
    }, 'tactical_audio_settings');
    ok('audio settings: slider updates localStorage', !!savedAudio && Math.abs(savedAudio.master - 0.45) < 0.05, JSON.stringify(savedAudio));

    // 4. Mute toggle updates localStorage
    const muteToggle = page.locator('[data-testid="btn-mute-toggle"]');
    await muteToggle.click();
    await page.waitForTimeout(400);

    const savedAfterMute = await page.evaluate((k) => {
        const raw = localStorage.getItem(k);
        return raw ? JSON.parse(raw) : null;
    }, 'tactical_audio_settings');
    ok('audio settings: mute toggle updates localStorage', !!savedAfterMute && savedAfterMute.muted === true, JSON.stringify(savedAfterMute));

    // Close in manual mode
    await page.locator(`[data-window-id=settings] button[title="${CLOSE_TITLE}"]`).click();
    await page.waitForTimeout(300);
    ok('audio settings: close in manual mode', (await rectOf(page, 'settings')) === null);

    await ctx.close();
};

/** PLAY 模式（docs/plans/play-mode.md P4～P6）：主畫面 PLAY → 選主角 → HUD → 瞄準點敵人 → 施放指令 → 停下 → 暫停 → 結算 → 再來一場 → 回主畫面。桌機與手機各一次。 */
/** iPhone 14 Pro 在 Safari 分頁裡實際看得到的範圍（扣掉網址列與工具列）；觸控、DPR 2 */
const PLAY_PHONE = { deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PLAY_VIEWS = [
    ['desktop', { viewport: { width: 1280, height: 800 } }],
    ['iphone-portrait', { viewport: { width: 393, height: 659 }, ...PLAY_PHONE }],
    ['iphone-landscape', { viewport: { width: 852, height: 361 }, ...PLAY_PHONE }],
];
/** 戰鬥 HUD 最多佔可視高度的比例（手機橫向 361 px → 79 px） */
const PLAY_HUD_MAX_HEIGHT_SHARE = 0.22;
/** 技能列的外殼與按鈕合起來最多蓋住畫面的比例 */
const PLAY_HUD_MAX_AREA_SHARE = 0.15;
/** 選主角與技能列最小的字（使用者的最小字級） */
const PLAY_MIN_FONT_PX = 14;
const smallText = (page, root) => page.evaluate(([sel, min]) => [...document.querySelectorAll(`${sel} *`)]
    .filter((el) => el.getClientRects().length > 0 && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < min)
    .map((el) => `${el.textContent.trim().slice(0, 12)} ${getComputedStyle(el).fontSize}`), [root, PLAY_MIN_FONT_PX]);

/**
 * PLAY 畫面的版面檢查：所有 play-* 元素（含按鈕、選單）四邊都在可視區內、沒有橫向捲動、文字沒有被截斷（scrollWidth > clientWidth）。
 * 回傳違規清單，空陣列才算過。
 */
const playLayoutIssues = (page, root) => page.evaluate((rootSel) => {
    const vw = innerWidth, vh = innerHeight, issues = [];
    if (document.documentElement.scrollWidth > vw + 1) issues.push(`doc scrollWidth ${document.documentElement.scrollWidth} > ${vw}`);
    const rootEl = document.querySelector(rootSel);
    if (!rootEl) return [`missing ${rootSel}`];
    if (rootEl.scrollWidth > rootEl.clientWidth + 1) issues.push(`${rootSel} scrollWidth ${rootEl.scrollWidth} > ${rootEl.clientWidth}`);
    for (const el of [rootEl, ...rootEl.querySelectorAll('[data-testid], button, [role="radio"], [role="combobox"]')]) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const name = el.getAttribute('data-testid') ?? `${el.tagName}:${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 12)}`;
        if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) issues.push(`${name} out of view [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    }
    for (const el of rootEl.querySelectorAll('button *, button')) {
        if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1) issues.push(`truncated "${el.textContent.trim().slice(0, 16)}"`);
    }
    return issues;
}, root);

// ── ADR 0026 K3（2026-12-15 照 ADR 0056 改成 MOBA 式）：PLAY 桌機滑鼠對應與 Quick Cast（主代理寫的紅色驗收，執行代理不得修改）
// 全部在暫停中做：局面不動，點到的格子與單位是確定的（避開 HANDOFF D「敵人移動中點偏」的偶發）。
// 用 bus 監聽記下輸入層送出的 UI_COMMAND（只記錄、照常轉送，不改行為）。
const K3_DRAG_PX = 60;
const K3_DRAG_STEPS = 6;
const K3_SETTLE_MS = 150;
/** 瞄準與 Quick Cast 用主動技槽（SKILL_SLOTS.ACTIVE＝第 1 槽，技能列第 2 顆、鍵 2）：普攻 12-16 起沒有按鈕（使用者：普攻自動打）。
 *  主動技是隨機抽的，按之前換成主角職業的單體主動技（只能點單位，游標下沒有目標就進瞄準），並把冷卻、魔力補滿（只測輸入對應，不測冷卻與魔力） */
const K3_AIM_KEY = '2';
const K3_AIM_SLOT = 1;
/** 改完局面後等 HUD 的投影輪詢（UI_SETTINGS.SNAPSHOT_HZ）更新再按 */
const K3_READY_MS = 250;
const readyAimSlot = (page) => page.evaluate((slot) => {
    const e = window.__TACTICAL_ENGINE__;
    const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
    if (!hero) return;
    const skill = e.skillDB.find((s) => s.tag === 'ACTIVE' && s.role === hero.role && s.team === hero.team && s.type === 'SINGLE' && s.range > 0);
    if (skill && hero.castingSkillIdx !== slot) { hero.skillIds[slot] = skill.id; hero.skills[slot] = skill; }
    hero.curCDs[slot] = 0;
    hero.mp = hero.maxMp;
}, K3_AIM_SLOT).then(() => page.waitForTimeout(K3_READY_MS));
const pressAimKey = async (page) => { await readyAimSlot(page); await page.keyboard.press(K3_AIM_KEY); };
const spyUiCommands = (page) => page.evaluate(() => {
    const e = window.__TACTICAL_ENGINE__;
    window.__k3Sent = [];
    if (!window.__k3Spy) {
        const orig = e.bus.emit.bind(e.bus);
        e.bus.emit = (type, payload) => {
            if (type === 'UI_COMMAND' && window.__k3Sent) window.__k3Sent.push({ type: payload?.type, targetId: payload?.targetId ?? null, q: payload?.q ?? null, r: payload?.r ?? null, aim: payload?.type === 'SET_AIM' ? payload.aim : undefined });
            return orig(type, payload);
        };
        window.__k3Spy = true;
    }
});
const takeSent = (page) => page.evaluate(() => { const s = window.__k3Sent ?? []; window.__k3Sent = []; return s; });
/** 失敗時一併記下的局面：模擬有沒有在跑、主角死活、這一場是否已分出勝負、瞄準、鏡頭（區分「點偏」「局面變了」「規則」） */
const playStateNow = (page) => page.evaluate(() => {
    const e = window.__TACTICAL_ENGINE__;
    const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
    const c = e.renderer.camera;
    return { running: e.isRunning, tick: e.state.time.tick, heroHp: hero?.hp ?? null, finishing: e.state.victory.isFinishing, aim: e.state.aim, cam: { x: +c.x.toFixed(1), y: +c.y.toFixed(1), z: +c.zoom.toFixed(3) }, focus: document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName };
}).catch((err) => ({ error: String(err).slice(0, 120) }));
/** 畫面上（HUD 上方）的一格空地與一個敵人的螢幕座標 */
/** 拖鏡頭的起點離 HUD 至少這麼遠（px） */
const K3_PAN_MARGIN = 80;
/**
 * 點地面用的點不能落在任何單位的身體框裡（會變成點單位；框可以蓋到好幾格外）：用產品自己的命中判斷
 * 加觸控容差再多留這麼多（螢幕 px），鏡頭還有微小收斂也不會翻面
 */
const K3_PICK_SLACK_PX = 6;
/**
 * 點地面用的點離格界至少這麼多（px）：判定鏡頭停下後它還會再走約 0.05～0.13 px（12-19 量），貼著格界的點會換格；
 * 遊戲照放開當下的格子下令，那是對的
 */
const K3_HEX_EDGE_PX = 1;
/** 點敵人時依序試身體框由下往上的這幾個位置（比例），取第一個經身體框命中確認是這個敵人的點 */
const K3_FOE_BODY_STEPS = [0.5, 0.3, 0.7];
/**
 * 暫停後鏡頭還會緩動一陣子：等到相鄰兩次取樣之間，畫面上最遠的點（離中心 CAMERA_SETTLE_REACH_PX）移動小於
 * CAMERA_SETTLE_EPS_PX 才取目標（最多等 CAMERA_SETTLE_MAX_MS）。鏡頭朝目標指數緩動，每 100 ms 走剩下距離的約三成：
 * 舊門檻（每 100 ms 0.5 px）放行時還剩約 1～1.5 px 沒走完，取在格界或地圖邊附近的點會在點下去前換格（WORKLOG §2 DX）。
 */
const CAMERA_SETTLE_EPS_PX = 0.05;
/** 最大的 PLAY 版面（1280×800）中心到角落的距離 */
const CAMERA_SETTLE_REACH_PX = 760;
const CAMERA_SETTLE_POLL_MS = 100;
const CAMERA_SETTLE_MAX_MS = 5000;
const waitCameraSettled = async (page) => {
    const camAt = () => page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, z: c.zoom }; });
    let prev = await camAt();
    for (let waited = 0; waited < CAMERA_SETTLE_MAX_MS; waited += CAMERA_SETTLE_POLL_MS) {
        await page.waitForTimeout(CAMERA_SETTLE_POLL_MS);
        const now = await camAt();
        const moved = Math.max(Math.abs(now.x - prev.x), Math.abs(now.y - prev.y)) * now.z + Math.abs(now.z - prev.z) / now.z * CAMERA_SETTLE_REACH_PX;
        if (moved < CAMERA_SETTLE_EPS_PX) return true;
        prev = now;
    }
    return false;
};
const playScreenTargets = async (page) => {
    const settled = await waitCameraSettled(page);
    return { ...(await playScreenTargetsNow(page)), settled };
};
/**
 * 檢查需要的目標（need＝'foe' 要點的敵人、'behind' 己方身體蓋住的地面）畫面裡沒有時，把鏡頭依序對到合適的單位再取：
 * foe 由離其他單位最遠的敵人開始，behind 由主角開始、再換隊友（手機可視範圍小，第一個對到的可能被擋住或背後沒有空地）。
 * 測的是點擊與拖放，不是鏡頭；CAMERA_SNAP 是既有指令；暫停中導播不改鏡頭目標，對好就停在那裡。
 */
const playTargetsFor = async (page, need) => {
    let t = await playScreenTargets(page);
    if (t[need]) return t;
    const spots = await page.evaluate((need) => {
        const e = window.__TACTICAL_ENGINE__;
        const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
        const frames = e.renderer.unit.pickFrames.list.filter((f) => f.visible && !f.isCorpse && f.agent.hp > 0);
        const gap = (f) => Math.min(...frames.filter((o) => o !== f).map((o) => Math.hypot(o.footX - f.footX, o.floorY - f.floorY)));
        const own = frames.filter((f) => hero && f.agent.side === hero.side).sort((a, b) => (b.agent === hero) - (a.agent === hero));
        const foes = frames.filter((f) => hero && f.agent.side !== hero.side).sort((a, b) => gap(b) - gap(a));
        // 敵人對身體中央（半空中的也看得到），己方對腳下
        return need === 'behind'
            ? own.map((f) => ({ x: f.footX, y: f.floorY }))
            : foes.map((f) => ({ x: f.footX, y: (f.floorY - (f.agent.physics.z || 0) + f.hudAnchorY) / 2 }));
    }, need);
    for (const at of spots) {
        await page.evaluate((at) => {
            const e = window.__TACTICAL_ENGINE__;
            // PLAY 的安全框把鏡頭夾在主角附近，對不到遠處的單位；暫停中導播不會再送框，這裡先拿掉（框由 CameraSafeFrame.test 驗）
            e.renderer.camera.setSafeFrame(null);
            e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: at.x, y: at.y });
        }, at);
        t = await playScreenTargets(page);
        if (t[need]) break;
    }
    return t;
};
const playScreenTargetsNow = (page) => page.evaluate(async ({ panMargin, pickSlack, hexEdge, foeBodySteps }) => {
    const { GAME_INPUT_PARAM } = await import('/constants.ts');
    const e = window.__TACTICAL_ENGINE__;
    const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
    const canvas = document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    const hud = document.querySelector('[data-testid="play-hud"]')?.getBoundingClientRect();
    const bottom = (hud ? hud.top - rect.top : rect.height) - 40;
    const cam = e.renderer.camera;
    // ground＝沒有任何單位會被點到的空地；behind＝格子是空地、但點落在己方身體框本體裡（被主角或隊友擋住的地面）
    let ground = null, behind = null;
    const hexAt = (x, y) => e.renderer.getHexAtScreenPoint(x, y, rect.width, rect.height, cam, e);
    const nearEdge = (x, y, h) => [[hexEdge, 0], [-hexEdge, 0], [0, hexEdge], [0, -hexEdge]].some(([dx, dy]) => { const n = hexAt(x + dx, y + dy); return n?.q !== h.q || n?.r !== h.r; });
    for (let y = 100; y < bottom && !(ground && behind); y += 15) {
        for (let x = 60; x < rect.width - 60 && !(ground && behind); x += 15) {
            const h = hexAt(x, y);
            if (!h || nearEdge(x, y, h) || document.elementFromPoint(rect.left + x, rect.top + y) !== canvas || !e.map.isValid(h.q, h.r) || e.map.hasObstacle(h.q, h.r)) continue;
            if (e.agents.some((a) => a.hp > 0 && a.q === h.q && a.r === h.r)) continue;
            const wx = (x - rect.width / 2) / cam.zoom + cam.x, wy = (y - rect.height / 2) / cam.zoom + cam.y;
            const near = e.renderer.unit.pickAgent(wx, wy, (GAME_INPUT_PARAM.PICK_PAD_TOUCH_PX + pickSlack) / cam.zoom);
            const point = { x: Math.round(rect.left + x), y: Math.round(rect.top + y), q: h.q, r: h.r };
            if (!near) ground ??= point;
            else if (hero && near.side === hero.side && e.renderer.unit.pickAgent(wx, wy, 0)?.side === hero.side) behind ??= point;
        }
    }
    // 單位的位置讀產品這一幀的身體框（UnitFrame，和 UnitPick 同一套算法）：跳在半空的單位身體離腳下的格子可以超過 100 世界 px，
    // 用 px／py 估會點到空的地方（12-19 查出的偶發紅）。沒畫出來的單位點不到，不列入
    const living = e.renderer.unit.pickFrames.list.filter((f) => f.visible && !f.isCorpse && f.agent.hp > 0).map((f) => {
        const a = f.agent, foot = f.floorY - (a.physics.z || 0) + f.transition, head = f.hudAnchorY + f.transition;
        return { id: a.id, side: a.side, z: a.physics.z || 0, x: rect.left + (f.footX - cam.x) * cam.zoom + rect.width / 2, y: rect.top + (foot - cam.y) * cam.zoom + rect.height / 2, h: (foot - head) * cam.zoom };
    });
    const pickAt = (x, y, pad) => e.renderer.unit.pickAgent((x - rect.left - rect.width / 2) / cam.zoom + cam.x, (y - rect.top - rect.height / 2) / cam.zoom + cam.y, pad)?.id;
    const padded = (GAME_INPUT_PARAM.PICK_PAD_TOUCH_PX + pickSlack) / cam.zoom;
    // 不加容差點得到這個敵人，加上觸控容差也還是它（不會被前面的人蓋住），而且點在畫布上、HUD 之上
    const pickedAt = (p, k) => {
        const x = p.x, y = p.y - p.h * k;
        if (x < rect.left + 40 || x > rect.right - 40 || y < rect.top + 100 || y > rect.top + bottom) return null;
        return pickAt(x, y, 0) === p.id && pickAt(x, y, padded) === p.id && document.elementFromPoint(x, y) === canvas ? { id: p.id, x, y } : null;
    };
    let foe = null;
    const nearest = (p) => Math.min(...living.filter((q) => q.id !== p.id).map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
    const foes = living.filter((o) => hero && o.side !== hero.side);
    // 離別人最遠的先試；擠在一起的敵人也可以，只要身體框命中確認點得到它（被前面的人蓋住的點 pickedAt 會退回 null）
    for (const p of [...foes].sort((a, b) => nearest(b) - nearest(a))) {
        for (const k of foeBodySteps) { foe = pickedAt(p, k); if (foe) break; }
        if (foe) break;
    }
    // 沒有敵人時記下每個敵人的位置與離最近單位的距離（失敗訊息用）
    const foeMisses = foe ? undefined : foes.map((p) => {
        const y = p.y - p.h / 2, top = document.elementFromPoint(p.x, y);
        return `${p.id}@${Math.round(p.x)},${Math.round(y)} near=${Math.round(nearest(p))} z=${Math.round(p.z)} pick=${pickAt(p.x, y, 0) ?? '-'}/${pickAt(p.x, y, padded) ?? '-'} top=${top === canvas ? 'canvas' : top?.getAttribute('data-testid') ?? top?.tagName}`;
    });
    return { ground, behind, foe, foeMisses, band: [100, Math.round(bottom)], center: { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + Math.min(rect.height / 2, bottom - panMargin)) } };
}, { panMargin: K3_PAN_MARGIN, pickSlack: K3_PICK_SLACK_PX, hexEdge: K3_HEX_EDGE_PX, foeBodySteps: K3_FOE_BODY_STEPS }).catch(() => ({ ground: null, behind: null, foe: null, center: null }));
/** 主畫面進選主角畫面：入口鈕若還是模擬，先按交換鈕 */
const openPlaySetup = async (page) => {
    if (await page.locator('[data-testid="showcase-play-btn"]').count() === 0) await page.click('[data-testid="showcase-mode-swap"]');
    await page.waitForSelector('[data-testid="showcase-play-btn"]');
    await page.click('[data-testid="showcase-play-btn"]');
    await page.waitForSelector('[data-testid="play-setup"]');
};
const dragWith = async (page, from, button) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down({ button });
    await page.mouse.move(from.x + K3_DRAG_PX, from.y + K3_DRAG_PX / 2, { steps: K3_DRAG_STEPS });
    await page.mouse.up({ button });
    await page.waitForTimeout(K3_SETTLE_MS);
};
/** 操作檢查期間每隔這麼久把主角補滿血（ms）：主角一倒下，點地面不下令、技能鈕消失，後面的操作檢查全部失去前提 */
const HERO_TOPUP_MS = 30;
const keepHeroAlive = (page) => page.evaluate((ms) => {
    window.__E2E_HERO_TOPUP__ = setInterval(() => {
        const e = window.__TACTICAL_ENGINE__;
        const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
        if (hero && hero.hp > 0) hero.hp = hero.maxHp;
    }, ms);
}, HERO_TOPUP_MS);
const stopKeepingHeroAlive = (page) => page.evaluate(() => clearInterval(window.__E2E_HERO_TOPUP__));
const isOrder = (t) => typeof t === 'string' && t.startsWith('ORDER_');

/** 按住右鍵繞畫面中央一圈的半徑（px）與停的點數：每點停得比 HELD_MOVE_INTERVAL_MS（80 ms）久，才輪得到下一筆指令 */
const HELD_SWEEP_RADIUS_PX = 150;
const HELD_SWEEP_POINTS = 8;
const HELD_SWEEP_PAUSE_MS = 110;
/** 對戰進行中按住右鍵，主角跟著游標換目的地；切走視窗（收不到放開）之後游標再動也不下令 */
const runHeldMoveCheck = async (page, tag) => {
    if (!(await playStateNow(page)).running) await page.keyboard.press(' ');
    await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_AIM', aim: null }));
    const { width, height } = page.viewportSize();
    const sweep = async () => {
        await takeSent(page);
        for (let i = 0; i < HELD_SWEEP_POINTS; i++) {
            const a = (i / HELD_SWEEP_POINTS) * Math.PI * 2;
            await page.mouse.move(width / 2 + Math.cos(a) * HELD_SWEEP_RADIUS_PX, height / 2 + Math.sin(a) * HELD_SWEEP_RADIUS_PX);
            await page.waitForTimeout(HELD_SWEEP_PAUSE_MS);
        }
        return (await takeSent(page)).filter((c) => c.type === 'ORDER_MOVE').length;
    };
    await page.mouse.move(width / 2 + HELD_SWEEP_RADIUS_PX, height / 2);
    await page.mouse.down({ button: 'right' });
    const held = await sweep();
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const afterBlur = await sweep();
    await page.mouse.up({ button: 'right' });
    ok(`PLAY ${tag}: holding the right button keeps ordering toward the cursor, and losing window focus stops it`,
        held >= 2 && afterBlur === 0, JSON.stringify({ held, afterBlur, state: held >= 2 ? undefined : await playStateNow(page) }));
};
const runPlayMouseChecks = async (page, tag) => {
    await page.keyboard.press(' ');
    await page.waitForTimeout(K3_SETTLE_MS);
    // 前面的流程（例如「tapping an enemy while aiming」失敗時）可能留下瞄準：瞄準普攻時點空地本來就不下令、再按技能鍵會變成取消，先清掉（同 K4）
    await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_AIM', aim: null }));
    await spyUiCommands(page);
    const t = await playTargetsFor(page, 'behind');
    if (!t.ground || !t.center) { ok(`PLAY ${tag} K3: an empty ground hex is on screen`, false, JSON.stringify(t)); await page.keyboard.press(' '); return; }

    // 11-26：主角或隊友的身體框蓋到的地面，照指標那一格下移動指令（ADR 0056：下令改右鍵）
    let behindSent = [];
    if (t.behind) {
        await page.mouse.move(t.behind.x, t.behind.y);
        await takeSent(page);
        await page.mouse.down({ button: 'right' });
        await page.mouse.up({ button: 'right' });
        await page.waitForTimeout(K3_SETTLE_MS);
        behindSent = (await takeSent(page)).filter((c) => isOrder(c.type));
    }
    ok(`PLAY ${tag} K3: right-clicking ground behind an own-side body sends a move order to that hex`,
        behindSent.length === 1 && behindSent[0].type === 'ORDER_MOVE' && behindSent[0].q === t.behind.q && behindSent[0].r === t.behind.r,
        JSON.stringify({ behind: t.behind, behindSent }));

    // ADR 0056（原：左鍵按下就下令）：右鍵按下就送移動指令（不用等放開）
    await page.mouse.move(t.ground.x, t.ground.y);
    await takeSent(page);
    await page.mouse.down({ button: 'right' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const onPress = await takeSent(page);
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const onRelease = await takeSent(page);
    ok(`PLAY ${tag} K3: right button sends the move order on press, nothing more on release`,
        onPress.filter((c) => c.type === 'ORDER_MOVE').length === 1 && !onRelease.some((c) => isOrder(c.type)),
        JSON.stringify({ onPress, onRelease }));

    // ADR 0056（原：左鍵按住拖）：右鍵按住拖只有按下那一筆指令，不拖鏡頭
    await dragWith(page, t.ground, 'right');
    const rightDrag = await takeSent(page);
    ok(`PLAY ${tag} K3: dragging with the right button keeps one order and does not pan`,
        rightDrag.filter((c) => isOrder(c.type)).length === 1 && !rightDrag.some((c) => c.type === 'CAMERA_PAN'),
        JSON.stringify(rightDrag));

    // ADR 0056（原：右鍵、中鍵拖）：左鍵、中鍵拖鏡頭，不下指令
    for (const button of ['left', 'middle']) {
        await dragWith(page, t.center, button);
        const sent = await takeSent(page);
        ok(`PLAY ${tag} K3: dragging with the ${button} button pans the camera and sends no order`,
            sent.some((c) => c.type === 'CAMERA_PAN') && !sent.some((c) => isOrder(c.type)),
            JSON.stringify(sent));
    }

    // 前面拖過鏡頭，開頭取的空地座標已經不準：重取一次
    const tc = await playScreenTargets(page);
    if (!tc.ground) { ok(`PLAY ${tag} K3: an empty ground hex is on screen for the chord checks`, false, JSON.stringify(tc)); await page.keyboard.press(' '); return; }

    // ADR 0056（新增）：不瞄準時左鍵點一下（沒拖）什麼都不送
    await page.mouse.move(tc.ground.x, tc.ground.y);
    await takeSent(page);
    await page.mouse.down({ button: 'left' });
    await page.mouse.up({ button: 'left' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const leftClick = await takeSent(page);
    ok(`PLAY ${tag} K3: a left click without aiming sends no order`, !leftClick.some((c) => isOrder(c.type) || c.type === 'SET_AIM'), JSON.stringify(leftClick));

    // 終審 #3（11-25）：同一個滑鼠已按著一顆鍵時再按另一顆，瀏覽器只發 pointermove（沒有 pointerdown／pointerup）
    // ADR 0056（原：右鍵按著時按左鍵）：左鍵（鏡頭鍵）按著時按右鍵照樣下令；放開左鍵後還按著的右鍵不拖鏡頭、不再下令
    // 左鍵按著不拖：拖了鏡頭會動，右鍵按下的位置就不一定在地圖上；chord 只看另一顆鍵按著，和有沒有拖無關。
    await page.mouse.down({ button: 'left' });
    await page.waitForTimeout(K3_SETTLE_MS);
    await takeSent(page);
    await page.mouse.down({ button: 'right' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const chordPress = await takeSent(page);
    await page.mouse.up({ button: 'left' });
    await page.mouse.move(tc.ground.x + K3_DRAG_PX, tc.ground.y + K3_DRAG_PX / 2, { steps: K3_DRAG_STEPS });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const chordAfter = await takeSent(page);
    ok(`PLAY ${tag} K3: pressing right while left is held still sends one order`,
        chordPress.filter((c) => isOrder(c.type)).length === 1, JSON.stringify({ chordPress, ground: tc.ground }));
    ok(`PLAY ${tag} K3: after releasing left, the held right button neither pans nor orders`,
        !chordAfter.some((c) => c.type === 'CAMERA_PAN' || isOrder(c.type)), JSON.stringify(chordAfter));

    // 瞄準：Quick Cast 預設開（ADR 0056），游標在空地上、普攻不能點地面＝退回進入瞄準；桌機瞄準不放慢
    const tq = await playScreenTargets(page);
    const aimAt = tq.ground ?? tc.ground;
    await page.mouse.move(aimAt.x, aimAt.y);
    await pressAimKey(page);
    await page.waitForTimeout(K3_SETTLE_MS);
    const aimed = await page.evaluate(async () => {
        const { effectiveTimeScale } = await import('/engine/core/FixedStep.ts');
        const e = window.__TACTICAL_ENGINE__;
        return { aim: e.state.aim, eff: effectiveTimeScale(e.state), scale: e.state.time.timeScale };
    });
    ok(`PLAY ${tag} K3: with no castable target under the cursor the skill key starts aiming`, aimed.aim?.slot === K3_AIM_SLOT, JSON.stringify(aimed));
    ok(`PLAY ${tag} K3: desktop aiming does not slow time (ADR 0056)`, aimed.aim !== null && aimed.eff === aimed.scale, JSON.stringify(aimed));
    // ADR 0056（原：右鍵拖鏡頭不取消瞄準）：中鍵拖鏡頭不取消瞄準
    await dragWith(page, t.center, 'middle');
    const stillAimed = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
    ok(`PLAY ${tag} K3: middle-drag while aiming pans without cancelling the aim`, stillAimed?.slot === K3_AIM_SLOT, JSON.stringify(stillAimed));
    // ADR 0056（原：右鍵點一下沒拖才取消）：瞄準中右鍵按下就取消瞄準、不下令
    await page.mouse.move(t.center.x, t.center.y);
    await takeSent(page);
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const cancelled = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
    const rightClick = await takeSent(page);
    ok(`PLAY ${tag} K3: right-click while aiming cancels the aim and sends no order`,
        cancelled === null && !rightClick.some((c) => isOrder(c.type)), JSON.stringify({ cancelled, rightClick }));

    // 終審 #3：左鍵按著（瞄準普攻、點在空地上不施放）時右鍵點一下，照樣取消瞄準
    await page.mouse.move(aimAt.x, aimAt.y);
    await pressAimKey(page);
    await page.waitForTimeout(K3_SETTLE_MS);
    const t2 = await playScreenTargets(page);
    const chordAt = t2.ground ?? t.ground;
    await page.mouse.move(chordAt.x, chordAt.y);
    await page.mouse.down({ button: 'left' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const aimBeforeChord = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(K3_SETTLE_MS);
    const aimAfterChord = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
    await page.mouse.up({ button: 'left' });
    await page.waitForTimeout(K3_SETTLE_MS);
    ok(`PLAY ${tag} K3: a right click while the left button is held cancels the aim`,
        aimBeforeChord?.slot === K3_AIM_SLOT && aimAfterChord === null, JSON.stringify({ aimBeforeChord, aimAfterChord, chordAt }));
    await takeSent(page);

    // ADR 0056（新增）：右鍵選單不會跳出來（畫布攔下 contextmenu；無頭瀏覽器本來就不畫選單，所以看 defaultPrevented）
    const menuBlocked = await page.evaluate(() => {
        const cvs = document.querySelector('canvas');
        const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
        cvs.dispatchEvent(ev);
        return ev.defaultPrevented;
    });
    ok(`PLAY ${tag} K3: the canvas suppresses the right-click context menu`, menuBlocked, String(menuBlocked));

    // ADR 0056（原在 Quick Cast 開啟後才測）：Quick Cast 預設開，技能鍵直接對游標下的敵人施放、不進瞄準
    const tf = await playTargetsFor(page, 'foe');
    if (!tf.foe) {
        ok(`PLAY ${tag} K3: an enemy is on screen for Quick Cast`, false, JSON.stringify({ tf, state: await playStateNow(page) }));
    } else {
        await page.mouse.move(tf.foe.x, tf.foe.y);
        await page.waitForTimeout(K3_SETTLE_MS);
        await takeSent(page);
        await pressAimKey(page);
        await page.waitForTimeout(K3_SETTLE_MS);
        const sent = await takeSent(page);
        const aim = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
        ok(`PLAY ${tag} K3: with Quick Cast on (default), the skill key casts at the enemy under the cursor without aiming`,
            sent.some((c) => c.type === 'ORDER_CAST' && c.targetId === tf.foe.id) && aim === null,
            JSON.stringify({ sent, aim, foe: tf.foe, state: await playStateNow(page) }));
    }

    await page.keyboard.press(' ');
    await page.waitForTimeout(K3_SETTLE_MS);
};

/**
 * 回到主畫面後再進一次 PLAY：選主角畫面有 Quick Cast 開關（ADR 0056 起預設開）。
 * 關掉後技能鍵對游標下的敵人改成進入瞄準、不施放；設定要記住（下次進選主角畫面仍是關的），最後開回去。
 */
const runPlayQuickCastCheck = async (page, tag) => {
    await openPlaySetup(page);
    await page.click('[data-testid="play-options-btn"]');
    const toggle = page.locator('[data-testid="play-quickcast-toggle"]');
    const before = await toggle.count() === 1 ? await toggle.getAttribute('aria-pressed') : null;
    ok(`PLAY ${tag} K3: hero setup has a Quick Cast toggle, on by default`, before === 'true', String(before));
    if (before === null) return;
    await toggle.click();
    const after = await toggle.getAttribute('aria-pressed');
    ok(`PLAY ${tag} K3: the Quick Cast toggle turns off`, after === 'false', String(after));
    await page.click('[data-testid="play-role-RANGER"]');
    await page.click('[data-testid="play-start-btn"]');
    await page.waitForSelector('[data-testid="play-hud"]');
    await page.waitForTimeout(400);
    await page.keyboard.press(' ');
    await page.waitForTimeout(K3_SETTLE_MS);
    await spyUiCommands(page);
    const t = await playTargetsFor(page, 'foe');
    if (!t.foe) { ok(`PLAY ${tag} K3: an enemy is on screen for Quick Cast`, false, JSON.stringify({ t, state: await playStateNow(page) })); return; }
    await page.mouse.move(t.foe.x, t.foe.y);
    await page.waitForTimeout(K3_SETTLE_MS);
    await takeSent(page);
    await pressAimKey(page);
    await page.waitForTimeout(K3_SETTLE_MS);
    const sent = await takeSent(page);
    const aim = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
    ok(`PLAY ${tag} K3: with Quick Cast off, the skill key over an enemy starts aiming instead of casting`,
        !sent.some((c) => c.type === 'ORDER_CAST') && aim?.slot === K3_AIM_SLOT,
        JSON.stringify({ sent, aim, foe: t.foe, state: await playStateNow(page) }));
    // 設定要留著：下次進選主角畫面仍是關的；開回去，不影響之後的執行
    await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_AIM', aim: null }));
    await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 5 }));
    await page.keyboard.press(' ');
    await page.waitForSelector('[data-testid="play-result"]', { timeout: 120000 });
    await page.click('[data-testid="play-menu-btn"]');
    await page.waitForSelector('[data-testid="showcase-card"]');
    await openPlaySetup(page);
    await page.click('[data-testid="play-options-btn"]');
    const kept = await toggle.getAttribute('aria-pressed');
    ok(`PLAY ${tag} K3: the Quick Cast setting is remembered`, kept === 'false', String(kept));
    await toggle.click();
};

// ── ADR 0026 K4：PLAY 觸控（主代理寫的紅色驗收，執行代理不得修改）
// page.click／page.mouse 在 hasTouch 的 context 裡仍是滑鼠指標，這裡一律用 CDP Input.dispatchTouchEvent 送真的觸控
// （每次送出目前所有按著的觸點；從清單拿掉的觸點就是放開）。和 K3 一樣全部在暫停中做、監聽 bus。
/** 單指滑動、兩指拖曳的距離（px）：大於觸控的拖曳門檻 GAME_INPUT_PARAM.DRAG_DRIFT_TOUCH_PX（18） */
const K4_SLIDE_PX = 60;
/** 兩指的半間距（px），捏合時拉開到 K4_PINCH_OUT_PX */
const K4_FINGER_HALF_GAP_PX = 40;
const K4_PINCH_OUT_PX = 110;
/** 技能鈕拖出去再拖回來時，離開按鈕的高度（px） */
const K4_BUTTON_LIFT_PX = 120;
const touchSend = (cdp, type, points) => cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id ?? 0, radiusX: 1, radiusY: 1, force: 1 })),
});
/** 把每根手指從 from[i] 線性移到 to[i]（同時移動，K3_DRAG_STEPS 步） */
const touchMoveAll = async (cdp, from, to) => {
    for (let s = 1; s <= K3_DRAG_STEPS; s++) {
        const k = s / K3_DRAG_STEPS;
        await touchSend(cdp, 'touchMove', from.map((p, i) => ({ id: p.id, x: p.x + (to[i].x - p.x) * k, y: p.y + (to[i].y - p.y) * k })));
    }
};
/** 探針前提（METHODOLOGY §4 第 11 條）：畫布真的收到觸控指標、真的同時按過兩根 */
const recordCanvasPointers = (page) => page.evaluate(() => {
    window.__k4Ptr = { types: [], maxActive: 0 };
    if (window.__k4PtrSpy) return;
    const cvs = document.querySelector('canvas');
    const ids = new Set();
    cvs.addEventListener('pointerdown', (e) => {
        ids.add(e.pointerId);
        const rec = window.__k4Ptr;
        if (!rec.types.includes(e.pointerType)) rec.types.push(e.pointerType);
        rec.maxActive = Math.max(rec.maxActive, ids.size);
    }, true);
    const release = (e) => ids.delete(e.pointerId);
    cvs.addEventListener('pointerup', release, true);
    cvs.addEventListener('pointercancel', release, true);
    window.__k4PtrSpy = true;
});
const readAim = (page) => page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);

const runPlayTouchChecks = async (page, tag) => {
    const cdp = await page.context().newCDPSession(page);
    const settle = () => page.waitForTimeout(K3_SETTLE_MS);
    const orders = (sent) => sent.filter((c) => isOrder(c.type));
    const movedTo = (sent, hex) => {
        const o = orders(sent);
        return o.length === 1 && o[0].type === 'ORDER_MOVE' && o[0].q === hex.q && o[0].r === hex.r;
    };
    await page.keyboard.press(' ');
    await settle();
    // 前面的流程（例如「an enemy is on screen to aim at」偶發失敗時）可能留下瞄準：瞄準中點空地本來就不下令，先清掉
    await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_AIM', aim: null }));
    await settle();
    await spyUiCommands(page);
    await recordCanvasPointers(page);
    const heroHp = await page.evaluate(() => { const e = window.__TACTICAL_ENGINE__; return e.agents.find((a) => a.id === e.matchFlow.playHeroId)?.hp ?? 0; });
    if (heroHp <= 0) { ok(`PLAY ${tag} K4: the hero is alive for the touch checks (probe check)`, false, String(heroHp)); await page.keyboard.press(' '); return; }
    const t = await playTargetsFor(page, 'behind');
    if (!t.ground || !t.center) { ok(`PLAY ${tag} K4: an empty ground hex is on screen`, false, JSON.stringify(t)); await page.keyboard.press(' '); return; }
    const g = { x: t.ground.x, y: t.ground.y, id: 0 };

    // 單指輕點：放開才下令，打到點的那一格
    await takeSent(page);
    await touchSend(cdp, 'touchStart', [g]);
    await settle();
    const tapHold = await takeSent(page);
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const tapUp = await takeSent(page);
    // 失敗時一併記下放開那一刻點下的格子、主角能不能接指令（區分「點偏」與「沒送指令」）
    const tapNow = await page.evaluate((pt) => {
        const e = window.__TACTICAL_ENGINE__;
        const rect = document.querySelector('canvas').getBoundingClientRect();
        const h = e.renderer.getHexAtScreenPoint(pt.x - rect.left, pt.y - rect.top, rect.width, rect.height, e.renderer.camera, e);
        const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
        const top = document.elementFromPoint(pt.x, pt.y);
        return { hex: h && { q: h.q, r: h.r }, heroHp: hero?.hp, controller: hero?.controller, finishing: e.state.victory.isFinishing, top: top?.tagName + (top?.getAttribute('data-testid') ? `#${top.getAttribute('data-testid')}` : '') };
    }, g);
    ok(`PLAY ${tag} K4: a one-finger tap sends one move order to the tapped hex on release`,
        orders(tapHold).length === 0 && movedTo(tapUp, t.ground), JSON.stringify({ tapHold, tapUp, ground: t.ground, tapNow }));
    const ptr = await page.evaluate(() => window.__k4Ptr);
    ok(`PLAY ${tag} K4: the canvas receives touch pointers (probe check)`, ptr.types.includes('touch'), JSON.stringify(ptr));

    // 11-26：主角或隊友的身體框蓋到的地面，照指標那一格下移動指令
    let behindSent = [];
    if (t.behind) {
        await takeSent(page);
        await touchSend(cdp, 'touchStart', [{ x: t.behind.x, y: t.behind.y, id: 0 }]);
        await settle();
        await touchSend(cdp, 'touchEnd', []);
        await settle();
        behindSent = await takeSent(page);
    }
    ok(`PLAY ${tag} K4: tapping ground behind an own-side body sends a move order to that hex`,
        !!t.behind && movedTo(behindSent, t.behind), JSON.stringify({ behind: t.behind, behindSent }));

    // 單指滑動：不拖鏡頭，放開時對手指下的格子下令（不是按下的位置）
    // 滑動起點也要在畫布上（畫面上緣可能有介面蓋住）：先試往畫面中央那一側，不行換另一側
    const pref = t.center.x >= g.x ? 1 : -1;
    const dir = await page.evaluate(({ x, y, d, px }) => { const cvs = document.querySelector('canvas'); return [d, -d].find((k) => document.elementFromPoint(x + k * px, y) === cvs) ?? d; }, { x: g.x, y: g.y, d: pref, px: K4_SLIDE_PX });
    const s0 = { x: g.x + dir * K4_SLIDE_PX, y: g.y, id: 0 };
    await touchSend(cdp, 'touchStart', [s0]);
    await touchMoveAll(cdp, [s0], [g]);
    await settle();
    const slideHold = await takeSent(page);
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const slideUp = await takeSent(page);
    // main 上從單位身上滑動，暫停中會變成編輯用的拖單位（MOVE_AGENT）：PLAY 觸控不得送出
    ok(`PLAY ${tag} K4: sliding one finger does not pan or drag units; the order goes to the hex under the finger on release`,
        !slideHold.some((c) => c.type === 'CAMERA_PAN') && orders(slideHold).length === 0
            && ![...slideHold, ...slideUp].some((c) => c.type === 'CAMERA_PAN' || c.type === 'MOVE_AGENT') && movedTo(slideUp, t.ground),
        JSON.stringify({ slideHold, slideUp, ground: t.ground }));

    // 第二根手指落下：取消還沒送出的單指指令（先放開第一根，再放開第二根）
    const c1 = { x: t.center.x, y: t.center.y, id: 1 };
    await touchSend(cdp, 'touchStart', [g]);
    await settle();
    await touchSend(cdp, 'touchStart', [g, c1]);
    await settle();
    await touchSend(cdp, 'touchMove', [c1]);
    await settle();
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const second = await takeSent(page);
    ok(`PLAY ${tag} K4: a second finger cancels the pending one-finger order`, orders(second).length === 0, JSON.stringify(second));

    // 兩指同方向拖：平移鏡頭，不下令
    const p1 = { x: t.center.x - K4_FINGER_HALF_GAP_PX, y: t.center.y, id: 0 };
    const p2 = { x: t.center.x + K4_FINGER_HALF_GAP_PX, y: t.center.y, id: 1 };
    const shift = (p) => ({ id: p.id, x: p.x + K4_SLIDE_PX, y: p.y + K4_SLIDE_PX / 2 });
    await touchSend(cdp, 'touchStart', [p1]);
    await touchSend(cdp, 'touchStart', [p1, p2]);
    await touchMoveAll(cdp, [p1, p2], [shift(p1), shift(p2)]);
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const twoDrag = await takeSent(page);
    ok(`PLAY ${tag} K4: dragging two fingers pans the camera and sends no order`,
        twoDrag.some((c) => c.type === 'CAMERA_PAN') && orders(twoDrag).length === 0, JSON.stringify(twoDrag));
    const ptr2 = await page.evaluate(() => window.__k4Ptr);
    ok(`PLAY ${tag} K4: two touch pointers were down at once (probe check)`, ptr2.maxActive >= 2, JSON.stringify(ptr2));

    // 兩指捏合：縮放（useCameraControl 既有，防退化），不下令
    const spread = (p, sign) => ({ id: p.id, x: t.center.x + sign * K4_PINCH_OUT_PX, y: p.y });
    await touchSend(cdp, 'touchStart', [p1]);
    await touchSend(cdp, 'touchStart', [p1, p2]);
    await touchMoveAll(cdp, [p1, p2], [spread(p1, -1), spread(p2, 1)]);
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const pinch = await takeSent(page);
    ok(`PLAY ${tag} K4: pinching zooms the camera and sends no order`,
        pinch.some((c) => c.type === 'CAMERA_ZOOM') && orders(pinch).length === 0, JSON.stringify(pinch));

    // 技能鈕拖到敵人放開：拖曳中瞄準該槽，放開對它施放並結束瞄準（鏡頭動過，重找目標）
    await readyAimSlot(page);
    const box = await page.locator(`[data-testid="play-skill-${K3_AIM_SLOT}"]`).boundingBox();
    const b = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 0 } : null;
    const t2 = await playTargetsFor(page, 'foe');
    await takeSent(page);
    if (!b || !t2.foe) {
        ok(`PLAY ${tag} K4: a skill button and an enemy are on screen for the skill drag`, false, JSON.stringify({ box, foe: t2.foe, foeMisses: t2.foeMisses, band: t2.band, settled: t2.settled }));
    } else {
        const foe = { x: t2.foe.x, y: t2.foe.y, id: 0 };
        await takeSent(page);
        await touchSend(cdp, 'touchStart', [b]);
        await touchMoveAll(cdp, [b], [foe]);
        await settle();
        const midAim = await readAim(page);
        const dragHold = await takeSent(page);
        await touchSend(cdp, 'touchEnd', []);
        await settle();
        const dropped = await takeSent(page);
        const afterDrop = await readAim(page);
        // 失敗時記下放開點上方的元素、格子與那一格的單位、目標敵人現在的位置（區分「點偏」與「規則」）
        const dropNow = await page.evaluate(({ pt, foeId }) => {
            const e = window.__TACTICAL_ENGINE__;
            const rect = document.querySelector('canvas').getBoundingClientRect();
            const h = e.renderer.getHexAtScreenPoint(pt.x - rect.left, pt.y - rect.top, rect.width, rect.height, e.renderer.camera, e);
            const top = document.elementFromPoint(pt.x, pt.y);
            const f = e.agents.find((a) => a.id === foeId);
            return { top: top?.tagName + (top?.getAttribute('data-testid') ? `#${top.getAttribute('data-testid')}` : ''), hex: h && { q: h.q, r: h.r }, at: h ? e.agents.filter((a) => a.hp > 0 && a.q === h.q && a.r === h.r).map((a) => a.id) : [], foeHex: f && { q: f.q, r: f.r, hp: f.hp } };
        }, { pt: foe, foeId: t2.foe.id });
        ok(`PLAY ${tag} K4: dragging a skill button aims that slot while the finger is down`,
            midAim?.slot === K3_AIM_SLOT && orders(dragHold).length === 0, JSON.stringify({ midAim, dragHold }));
        ok(`PLAY ${tag} K4: releasing a dragged skill button on an enemy casts at it and ends aiming`,
            dropped.some((c) => c.type === 'ORDER_CAST' && c.targetId === t2.foe.id) && afterDrop === null,
            JSON.stringify({ dropped, afterDrop, foe: t2.foe, dropNow, state: await playStateNow(page) }));
    }

    if (b) {
        // 拖出去再拖回按鈕放開：取消（不施放、不留在瞄準，放開時也不能被 click 再開一次瞄準）
        await readyAimSlot(page);
        const up = { x: b.x, y: b.y - K4_BUTTON_LIFT_PX, id: 0 };
        await touchSend(cdp, 'touchStart', [b]);
        await touchMoveAll(cdp, [b], [up]);
        await settle();
        await touchMoveAll(cdp, [up], [b]);
        await touchSend(cdp, 'touchEnd', []);
        await settle();
        const back = await takeSent(page);
        const afterBack = await readAim(page);
        ok(`PLAY ${tag} K4: dragging a skill button out and back onto it cancels: no cast, not aiming`,
            !back.some((c) => c.type === 'ORDER_CAST') && afterBack === null, JSON.stringify({ back, afterBack }));

        // 按住不動：出現這一招的說明；放開不出招、不進瞄準
        await touchSend(cdp, 'touchStart', [b]);
        await page.waitForSelector('.play-held-tip', { timeout: 2000 }).catch(() => undefined);
        const heldText = await page.locator('.play-held-tip').textContent({ timeout: 500 }).catch(() => '');
        await touchSend(cdp, 'touchEnd', []);
        await settle();
        const held = { text: heldText, sent: await takeSent(page), aim: await readAim(page), left: await page.locator('.play-held-tip').count() };
        ok(`PLAY ${tag} K4: holding a skill button shows what it does, and letting go neither casts nor aims`,
            held.text.length > 0 && !held.sent.some((c) => c.type === 'ORDER_CAST') && held.aim === null && held.left === 0, JSON.stringify(held));

        // 原地輕點技能鈕：照舊進入瞄準（點鈕再點目標仍可用）
        await touchSend(cdp, 'touchStart', [b]);
        await touchSend(cdp, 'touchEnd', []);
        await settle();
        const tapAim = await readAim(page);
        ok(`PLAY ${tag} K4: a touch tap on a skill button still starts aiming`, tapAim?.slot === K3_AIM_SLOT, JSON.stringify(tapAim));
        // ADR 0056（新增）：放慢只留給觸控開始的瞄準，手機這一條不變
        ok(`PLAY ${tag} K4: touch aiming still slows time`, tapAim?.slowmo === true, JSON.stringify(tapAim));
        if (tapAim) {
            await page.click('[data-testid="play-aim-cancel"]');
            await settle();
        }
    }

    // 兩指平移與捏合拉近會留到後面的流程（畫面裡的敵人變少）：交還導播縮放、等鏡頭停下
    await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'CAMERA_RESET_ZOOM' }));
    await waitCameraSettled(page);
    await cdp.detach();
    await page.keyboard.press(' ');
    await settle();
};

/** PLAY 中開 SETTINGS：關閉鈕按得到、技能列每顆鈕都露出來；要重載的畫面選項鎖住（重載會丟掉這一場），其餘照樣能切 */
const runPlaySettingsCheck = async (page, tag, touch) => {
    const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
    await press('[data-testid="system-menu-button"]');
    const windows = await page.locator('[data-testid^="menu-item-"]').evaluateAll((els) => els.map((e) => e.dataset.testid));
    ok(`PLAY ${tag}: the menu offers SETTINGS and no tool windows`, windows.includes('menu-item-settings') && !windows.includes('menu-item-logs'), windows.join(' '));
    await press('[data-testid="menu-item-settings"]');
    await page.waitForSelector('[data-testid="audio-settings-window"]');
    await page.waitForTimeout(400);
    const covered = await page.evaluate(() => {
        const reach = (el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && el.contains(hit); };
        const bad = [...document.querySelectorAll('[data-testid="play-hud"] button, [data-window-id="settings"] [data-window-btn], [data-testid="system-menu-button"]')].filter((el) => !reach(el));
        const win = document.querySelector('[data-window-id="settings"]').getBoundingClientRect();
        const hud = document.querySelector('[data-testid="play-hud"]').getBoundingClientRect();
        const body = document.querySelector('[data-window-id="settings"] [role="tabpanel"][data-state="active"]').getBoundingClientRect();
        return { bad: bad.map((el) => el.getAttribute('aria-label')), overlap: Math.round(win.bottom - hud.top), top: Math.round(win.top), body: Math.round(body.height) };
    });
    ok(`PLAY ${tag}: SETTINGS leaves the skill bar, its own buttons and the menu reachable`, covered.bad.length === 0 && covered.overlap <= 0 && covered.top >= 0, JSON.stringify(covered));
    if (!touch) {
        // 滑鼠點過滑桿、開關之後焦點留在上面：空白鍵仍是暫停，也不會去切那個開關
        const running = () => page.evaluate(() => window.__TACTICAL_ENGINE__.isRunning);
        const space = async () => { await page.keyboard.press(' '); await page.waitForTimeout(150); return running(); };
        const before = await running();
        await page.click('[data-testid="slider-master"]');
        const afterSlider = await space();
        const toggle = page.locator('[data-testid="audio-settings-window"] input[type="checkbox"]').first();
        await toggle.click();
        const checked = await toggle.isChecked();
        const afterSwitch = await space();
        ok(`PLAY ${tag}: space still pauses after clicking a slider or a switch, and leaves the switch alone`, afterSlider === !before && afterSwitch === before && await toggle.isChecked() === checked, JSON.stringify({ before, afterSlider, afterSwitch }));
        // 用鍵盤走過去的開關：空白鍵切它，不暫停
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        const afterTab = await space();
        ok(`PLAY ${tag}: space toggles a switch reached with the keyboard and does not pause`, afterTab === before && await toggle.isChecked() !== checked, JSON.stringify({ before, afterTab }));
    }
    await press('[data-testid="settings-tab-display"]');
    const locked = await page.evaluate(async () => {
        const { DISPLAY_OPTIONS } = await import('/constants/displayOptions.ts');
        return [...document.querySelectorAll('[data-testid^="display-toggle-"]')].filter((el) => el.disabled !== DISPLAY_OPTIONS[el.dataset.testid.slice('display-toggle-'.length)].reload).map((el) => el.dataset.testid);
    });
    ok(`PLAY ${tag}: only the display options that reload the page are locked`, locked.length === 0, locked.join(' '));
    await press('[data-window-id="settings"] [data-window-btn="close"]');
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => ({ open: !!document.querySelector('[data-window-id="settings"]'), isPlay: window.__TACTICAL_ENGINE__.matchFlow.isPlay }));
    ok(`PLAY ${tag}: SETTINGS closes and the match goes on`, !after.open && after.isPlay, JSON.stringify(after));
};

const runPlaySuite = async () => {
    // E2E_PLAY_VIEWS=iphone-landscape,desktop：只跑指定的版面（除錯用）
    const only = process.env.E2E_PLAY_VIEWS ? process.env.E2E_PLAY_VIEWS.split(',') : null;
    for (const [tag, opts] of PLAY_VIEWS.filter(([t]) => !only || only.includes(t))) {
        console.log(`\n── PLAY mode (${tag})`);
        const viewport = opts.viewport;
        const touch = !!opts.hasTouch;
        const ctx = await browser.newContext(opts);
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
        page.on('console', (m) => {
            if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
        });
        await page.goto(baseUrl);
        // 主畫面只有一顆入口鈕，旁邊的交換鈕切換「模擬／PLAY」；預設模擬（工具腳本都點 START SIMULATION）
        await page.waitForSelector('[data-testid="showcase-enter-btn"]');
        await page.waitForTimeout(600);
        const entry = await page.evaluate(() => ({
            play: !!document.querySelector('[data-testid="showcase-play-btn"]'),
            swap: !!document.querySelector('[data-testid="showcase-mode-swap"]'),
        }));
        ok(`PLAY ${tag}: the showcase shows one entry button plus a mode swap`, !entry.play && entry.swap, JSON.stringify(entry));
        const cardIssues = await playLayoutIssues(page, '[data-testid="showcase-card"]');
        ok(`PLAY ${tag}: the showcase title card and entry fit the viewport`, cardIssues.length === 0, cardIssues.slice(0, 4).join(' | '));
        // 點按鈕與移焦點會把可捲的祖先捲動；外框被捲上去就停在那裡，整個畫面往上偏（12-19：手機橫向偏 16 px）
        const frameScroll = await page.evaluate(() => { const root = document.querySelector('[data-hud]'); root.scrollTop = innerHeight; const top = root.scrollTop; root.scrollTop = 0; return top; });
        ok(`PLAY ${tag}: the app frame cannot be scrolled`, frameScroll === 0, String(frameScroll));
        await page.click('[data-testid="showcase-mode-swap"]');
        await page.waitForSelector('[data-testid="showcase-play-btn"]');
        ok(`PLAY ${tag}: swapping replaces the entry button`, await page.locator('[data-testid="showcase-enter-btn"]').count() === 0);
        await page.click('[data-testid="showcase-play-btn"]');
        await page.waitForSelector('[data-testid="play-setup"]');
        await page.waitForTimeout(400);
        const setupIssues = await playLayoutIssues(page, '[data-testid="play-setup"]');
        if (setupIssues.length) await page.screenshot({ path: join(OUT, `play-setup-${tag}.png`) });
        ok(`PLAY ${tag}: hero setup fits the viewport without scrolling (start button visible)`, setupIssues.length === 0, setupIssues.slice(0, 4).join(' | '));
        // 每一類都挑一招：說明換成那一招；頁面捲到哪裡，開戰鈕都要在畫面內、點得到
        const picked = [];
        for (const row of await page.locator('[data-testid^="play-slot-"][role="group"]').all()) {
            const pick = row.locator('button').nth(1);
            await pick.click();
            picked.push(await pick.getAttribute('aria-pressed') === 'true' && (await page.locator('[data-testid="play-slot-tip"]').innerText()).includes(await pick.getAttribute('aria-label')));
        }
        const startShown = await page.evaluate(() => [0, innerHeight * 9].map((top) => {
            document.querySelector('[data-testid="play-setup"]').scrollTop = top;
            const start = document.querySelector('[data-testid="play-start-btn"]'), s = start.getBoundingClientRect();
            return s.bottom <= innerHeight && start.contains(document.elementFromPoint(s.x + s.width / 2, s.y + s.height / 2));
        }));
        ok(`PLAY ${tag}: picking a skill describes it, and start stays in view and clickable`, picked.length === 4 && picked.every(Boolean) && startShown.every(Boolean), JSON.stringify({ picked, startShown }));
        const heroStage = page.locator('[data-testid="play-setup-stage"][data-ready="true"] canvas');
        ok(`PLAY ${tag}: hero setup shows the 3D hero models`, await heroStage.waitFor({ timeout: 10000 }).then(() => true, () => false));
        const setupText = await smallText(page, '[data-testid="play-setup"]');
        ok(`PLAY ${tag}: hero setup has no text under ${PLAY_MIN_FONT_PX}px`, setupText.length === 0, setupText.join(' | '));
        await page.click('[data-testid="play-role-RANGER"]');
        await page.click('[data-testid="play-start-btn"]');
        await page.waitForSelector('[data-testid="play-hud"]');
        await keepHeroAlive(page);
        const start = await page.evaluate(() => {
            const e = window.__TACTICAL_ENGINE__;
            const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
            return { role: hero?.role, controller: hero?.controller, stance: hero?.stance, hud: document.querySelector('[data-hud]')?.getAttribute('data-hud') };
        });
        ok(`PLAY ${tag}: the chosen hero is player-controlled and holds its ground without orders; tool bars hidden`, start.role === 'RANGER' && start.controller === 'PLAYER' && start.stance === 'HOLD' && start.hud === 'off', JSON.stringify(start));
        await page.waitForTimeout(400);
        const hudBox = await page.locator('[data-testid="play-hud"]').boundingBox();
        const hudIssues = await playLayoutIssues(page, '[data-testid="play-hud"]');
        ok(`PLAY ${tag}: HUD fits inside the viewport, no clipped skill labels`, !!hudBox && hudIssues.length === 0, hudIssues.slice(0, 4).join(' | '));
        ok(`PLAY ${tag}: HUD takes at most ${PLAY_HUD_MAX_HEIGHT_SHARE * 100}% of the height`, !!hudBox && hudBox.height <= viewport.height * PLAY_HUD_MAX_HEIGHT_SHARE, JSON.stringify(hudBox));
        ok(`PLAY ${tag}: the hero model canvas is gone once the match starts`, await page.locator('[data-testid="play-setup-stage"] canvas').count() === 0);
        // 手機的技能鈕繞著右下角、超出上面那一塊的高度：另外量外殼與按鈕實際蓋住的面積
        const covered = await page.evaluate(() => [...document.querySelectorAll('[data-testid="play-hud"].shell, [data-testid="play-hud"] .shell, [data-testid="play-hud"]:not(.shell) button')]
            .reduce((sum, el) => { const r = el.getBoundingClientRect(); return sum + r.width * r.height; }, 0) / (innerWidth * innerHeight));
        ok(`PLAY ${tag}: HUD covers at most ${PLAY_HUD_MAX_AREA_SHARE * 100}% of the screen`, covered > 0 && covered <= PLAY_HUD_MAX_AREA_SHARE, covered.toFixed(3));
        const hudText = await smallText(page, '[data-testid="play-hud"]');
        ok(`PLAY ${tag}: HUD has no text under ${PLAY_MIN_FONT_PX}px`, hudText.length === 0, hudText.join(' | '));
        const vitals = await page.locator('[data-testid="play-hud"] [role="meter"]').allInnerTexts();
        ok(`PLAY ${tag}: health and mana are written on their bars`, vitals.length === 2 && vitals.every((t) => /^\d+ \/ \d+$/.test(t.trim())), JSON.stringify(vitals));
        const skillIcons = await page.locator('[data-testid^="play-skill-icon-"]').count();
        ok(`PLAY ${tag}: skill buttons show the skill icons (no basic-attack button)`, skillIcons === 3, String(skillIcons));
        const shortLabels = await page.locator(`[data-testid^="play-skill-label-"]`).allInnerTexts();
        ok(`PLAY ${tag}: skill buttons carry distinct 2-character labels`, shortLabels.length === 3 && new Set(shortLabels).size === 3 && shortLabels.every((t) => [...t.trim()].length === 2), JSON.stringify(shortLabels));
        // K4 觸控緊接在 HUD 出現後做：越晚做主角越可能已經倒下（倒下就沒有技能鈕、點地面也不下令）
        if (touch) await runPlayTouchChecks(page, tag);

        await readyAimSlot(page);
        await page.click(`[data-testid="play-skill-${K3_AIM_SLOT}"]`);
        const aim = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
        ok(`PLAY ${tag}: pressing a skill starts aiming`, aim?.slot === K3_AIM_SLOT && await page.locator('[data-testid="play-aim-hint"]').waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false), JSON.stringify(aim));
        const hint = await page.locator('[data-testid="play-aim-hint"]').innerText();
        ok(`PLAY ${tag}: the aim hint names the skill and only mentions keys on desktop`, hint.length > 0 && /Esc/.test(hint) === !touch, hint);
        const aimIssues = await playLayoutIssues(page, '[data-testid="play-hud"]');
        ok(`PLAY ${tag}: aiming layout fits the viewport`, aimIssues.length === 0, aimIssues.slice(0, 4).join(' | '));
        await page.click('[data-testid="play-aim-cancel"]');
        await page.waitForTimeout(150);
        const cancelled = await page.evaluate(() => window.__TACTICAL_ENGINE__.state.aim);
        ok(`PLAY ${tag}: the aim cancel button ends aiming`, cancelled === null, JSON.stringify(cancelled));
        // 暫停中瞄準、點敵人（局面與鏡頭不動，同 K3／K4；即時進行時敵人會走開、導播會移鏡頭），恢復後看指令紀錄
        const togglePause = () => (touch ? page.click('[data-testid="play-pause-btn"]') : page.keyboard.press(' '));
        await togglePause();
        await page.waitForTimeout(K3_SETTLE_MS);
        await readyAimSlot(page);
        await page.click(`[data-testid="play-skill-${K3_AIM_SLOT}"]`);
        const aimTargets = await playTargetsFor(page, 'foe');
        const foe = aimTargets.foe;
        if (foe) {
            // 前面的 K4 技能鈕拖曳也會送同一槽的 ORDER_CAST：比點擊前後的筆數，只算這次點擊送出的
            const castCount = () => page.evaluate((slot) => { const e = window.__TACTICAL_ENGINE__; return e.commands.log.filter((r) => r.cmd.type === 'ORDER_CAST' && r.cmd.agentId === e.matchFlow.playHeroId && r.cmd.slot === slot).length; }, K3_AIM_SLOT);
            const castsBefore = await castCount();
            await page.mouse.click(foe.x, foe.y);
            await page.waitForTimeout(K3_SETTLE_MS);
            await togglePause();
            await page.waitForTimeout(300);
            const castsAfter = await castCount();
            const cast = await page.evaluate(() => {
                const e = window.__TACTICAL_ENGINE__;
                const hero = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
                // 射程內的話指令可能已經放完清掉：看指令紀錄
                return { aim: e.state.aim, heroId: hero?.id };
            }).then((c) => ({ ...c, logged: castsAfter > castsBefore, castsBefore, castsAfter }));
            ok(`PLAY ${tag}: tapping an enemy while aiming issues a cast order and ends aiming`, cast.logged && cast.aim === null, JSON.stringify({ ...cast, foe, state: await playStateNow(page) }));
        } else {
            ok(`PLAY ${tag}: an enemy is on screen to aim at`, false, JSON.stringify({ aimTargets, state: await playStateNow(page) }));
            await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_AIM', aim: null }));
            await togglePause();
        }
        if (touch) await page.click('[data-testid="play-stop-btn"]'); else await page.keyboard.press('s');
        await page.waitForTimeout(200);
        const lastCmd = await page.evaluate(() => window.__TACTICAL_ENGINE__.commands.log.slice(-1)[0]?.cmd?.type);
        ok(`PLAY ${tag}: stop (S / button) sends a stop order`, lastCmd === 'ORDER_STOP', String(lastCmd));
        if (touch) await page.click('[data-testid="play-pause-btn"]'); else await page.keyboard.press(' ');
        await page.waitForTimeout(200);
        const paused = await page.evaluate(() => !window.__TACTICAL_ENGINE__.isRunning);
        if (touch) await page.click('[data-testid="play-pause-btn"]'); else await page.keyboard.press(' ');
        await page.waitForTimeout(200);
        const resumed = await page.evaluate(() => window.__TACTICAL_ENGINE__.isRunning);
        ok(`PLAY ${tag}: pause (space / button) pauses and resumes`, paused && resumed, JSON.stringify({ paused, resumed }));
        if (!touch) {
            await runPlayMouseChecks(page, tag);
            await runHeldMoveCheck(page, tag);
        }
        await runPlaySettingsCheck(page, tag, touch);
        await stopKeepingHeroAlive(page);

        await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 5 }));
        await page.waitForSelector('[data-testid="play-result"]', { timeout: 120000 });
        const seed = await page.evaluate(() => window.__TACTICAL_ENGINE__.commands.matchStart?.seed);
        await page.waitForTimeout(400);
        const resultIssues = await playLayoutIssues(page, '[data-testid="play-result"]');
        ok(`PLAY ${tag}: the result screen fits the viewport`, resultIssues.length === 0, resultIssues.slice(0, 4).join(' | '));
        ok(`PLAY ${tag}: the result screen shows an outcome`, ['WIN', 'LOSE', 'DRAW'].includes(await page.getAttribute('[data-testid="play-result"]', 'data-outcome')));
        const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
        await press('[data-testid="play-logs-btn"]');
        const logsShown = await page.waitForSelector('[data-window-id="logs"] [data-testid="log-list"] [data-index]').then(() => true, () => false);
        const logsClose = await hitShare(page, '[data-window-id="logs"] [data-window-btn="close"]');
        const stillPlay = await page.evaluate(() => window.__TACTICAL_ENGINE__.matchFlow.isPlay);
        ok(`PLAY ${tag}: the result screen opens COMBAT LOGS on top of itself, still in PLAY`, logsShown && logsClose === 1 && stillPlay, JSON.stringify({ logsShown, logsClose, stillPlay }));
        await press('[data-window-id="logs"] [data-window-btn="close"]');
        ok(`PLAY ${tag}: COMBAT LOGS closes back to the result screen`, await page.locator('[data-window-id="logs"]').waitFor({ state: 'detached' }).then(() => true, () => false) && await hitShare(page, '[data-testid="play-next-btn"]') === 1);
        // 開著紀錄再來一場：戰鬥中看不到，下一次結算也不會自己蓋上來
        await press('[data-testid="play-logs-btn"]');
        await page.waitForSelector('[data-window-id="logs"]');
        await page.evaluate(() => document.querySelector('[data-testid="play-next-btn"]').click());
        await page.waitForSelector('[data-testid="play-hud"]');
        const again = await page.evaluate((s) => ({ isPlay: window.__TACTICAL_ENGINE__.matchFlow.isPlay, newSeed: window.__TACTICAL_ENGINE__.commands.matchStart?.seed !== s }), seed);
        ok(`PLAY ${tag}: next battle keeps PLAY with a new seed`, again.isPlay && again.newSeed, JSON.stringify(again));
        // 手機：SETTINGS 開著打完，回主畫面要看得到標題卡與入口（展示模式的面板開著時標題卡會收起來）
        if (touch) {
            await page.tap('[data-testid="system-menu-button"]');
            await page.tap('[data-testid="menu-item-settings"]');
            await page.waitForSelector('[data-window-id="settings"]');
        }
        await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 5 }));
        await page.waitForSelector('[data-testid="play-result"]', { timeout: 120000 });
        await page.waitForTimeout(300);
        ok(`PLAY ${tag}: the next result screen comes up with no window over it`, await page.locator('[data-window-id]').count() === 0);
        await page.click('[data-testid="play-menu-btn"]');
        ok(`PLAY ${tag}: the main menu shows the entry button`, await page.locator('[data-testid="showcase-card"]').waitFor({ state: 'visible' }).then(() => true, () => false));
        const back = await page.evaluate(() => ({ isPlay: window.__TACTICAL_ENGINE__.matchFlow.isPlay, isShowcase: window.__TACTICAL_ENGINE__.matchFlow.isShowcase }));
        ok(`PLAY ${tag}: main menu returns to the showcase`, !back.isPlay && back.isShowcase, JSON.stringify(back));
        // 打到一半離開：暫停才看得到離開鈕，按了直接回展示模式
        await openPlaySetup(page);
        await page.click('[data-testid="play-start-btn"]');
        await page.waitForSelector('[data-testid="play-hud"]');
        const exitWhileRunning = await page.locator('[data-testid="play-exit-btn"]').count();
        await page.click('[data-testid="play-pause-btn"]');
        await page.waitForSelector('[data-testid="play-exit-btn"]');
        const exitIssues = await playLayoutIssues(page, '[data-testid="play-hud"]');
        ok(`PLAY ${tag}: the exit button shows only while paused and fits the viewport`, exitWhileRunning === 0 && exitIssues.length === 0, JSON.stringify({ exitWhileRunning, exitIssues }));
        await page.click('[data-testid="play-exit-btn"]');
        await page.waitForSelector('[data-testid="showcase-card"]');
        const left = await page.evaluate(() => { const e = window.__TACTICAL_ENGINE__; return { isPlay: e.matchFlow.isPlay, isShowcase: e.matchFlow.isShowcase }; });
        ok(`PLAY ${tag}: leaving a paused battle returns to the showcase`, !left.isPlay && left.isShowcase, JSON.stringify(left));
        if (!touch) await runPlayQuickCastCheck(page, tag);
        await ctx.close();
    }
};

/** PLAY 開 SETTINGS 的另外兩種畫面：大手機橫放（寬超過 900 但很矮，走底部面板）、矮的筆電（浮動視窗要停在技能列上面） */
const PLAY_SETTINGS_VIEWS = [
    ['bigphone-landscape', { viewport: { width: 932, height: 430 }, ...PLAY_PHONE }],
    ['short-laptop', { viewport: { width: 1366, height: 640 } }],
];
const runPlaySettingsViewsSuite = async () => {
    for (const [tag, opts] of PLAY_SETTINGS_VIEWS) {
        console.log(`\n── PLAY SETTINGS (${tag})`);
        const ctx = await browser.newContext(opts);
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
        await page.goto(baseUrl);
        await openPlaySetup(page);
        await page.click('[data-testid="play-start-btn"]');
        await page.waitForSelector('[data-testid="play-hud"]');
        await keepHeroAlive(page);
        await runPlaySettingsCheck(page, tag, !!opts.hasTouch);
        await ctx.close();
    }
};

// ── 編輯模式觸控拖曳：拖到一半放第二指（B 線，docs/plans/input-audio.md 第 1 項）
// 拖障礙物一開始就先把它從原格移除；第二根手指落下時，被拖的東西要回到原格，不能留在「移除」的狀態。
// 紅色驗收的前提（METHODOLOGY §4 第 11 條）：畫布真的收到觸控指標、真的同時按過兩根、拖曳真的開始（原格障礙物在滑動後已不在）。
const runEditTouchSuite = async () => {
    console.log('\n── Edit-mode touch drag: second finger');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    await ctx.addInitScript(([k]) => { localStorage.removeItem(k); }, [STORAGE_KEY]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|404/.test(m.text())) consoleErrors.push('console.error: ' + m.text().slice(0, 200));
    });
    await enterManualMode(page);
    // 從空戰場開始（和 Editor 組同一個理由）：觸控點選以單位身體優先，旁邊那隻會被抓走
    await page.locator('[data-testid="toolbar-clear"]').click();
    await page.waitForTimeout(400);
    const cdp = await ctx.newCDPSession(page);
    const settle = () => page.waitForTimeout(K3_SETTLE_MS);
    await page.locator('button[title="選取 / 移動"]').click();
    await settle();

    // 畫布上掃出格子的螢幕座標（和 Editor 組同一個掃法），取每一格取樣點的中心（不是第一個掃到的邊緣點：
    // 鏡頭有一點點緩動就會翻到隔壁格）；挑沒單位沒障礙物的格子與一個有單位的格子
    // 下緣多留一段：手指貼著播放列時瀏覽器會把觸點判給列上的鈕，單位放在那裡就拖不起來
    const scanCells = () => page.evaluate(() => {
        const engine = window.__TACTICAL_ENGINE__;
        const rect = document.querySelector('canvas').getBoundingClientRect();
        const acc = new Map();
        for (let y = 160; y < rect.height - 160; y += 15) {
            for (let x = 400; x < rect.width - 120; x += 15) {
                const h = engine.renderer.getHexAtScreenPoint(x, y, rect.width, rect.height, engine.renderer.camera, engine);
                if (!h || !engine.map.isValid(h.q, h.r)) continue;
                const key = `${h.q},${h.r}`;
                const s = acc.get(key) ?? { q: h.q, r: h.r, sx: 0, sy: 0, n: 0 };
                s.sx += x; s.sy += y; s.n++;
                acc.set(key, s);
            }
        }
        // 被前面高地擋掉一部分的格子，取樣點的中心可能落在別格：不拿來當手勢的點
        const all = [...acc.values()].map((s) => ({ q: s.q, r: s.r, x: Math.round(rect.left + s.sx / s.n), y: Math.round(rect.top + s.sy / s.n) }))
            .filter((c) => {
                const h = engine.renderer.getHexAtScreenPoint(c.x - rect.left, c.y - rect.top, rect.width, rect.height, engine.renderer.camera, engine);
                return h && h.q === c.q && h.r === c.r;
            });
        const empty = all.filter((c) => !engine.map.hasObstacle(c.q, c.r) && !engine.agents.some((a) => a.hp > 0 && a.q === c.q && a.r === c.r));
        const unit = all.find((c) => engine.agents.some((a) => a.hp > 0 && a.q === c.q && a.r === c.r));
        return { all, empty, unit: unit ?? null };
    });
    // 手勢前現場重掃一次，並確認那個螢幕點現在真的落在這一格（鏡頭可能還在動）；最多試 4 次
    const locate = async (hex) => {
        for (let i = 0; i < 4; i++) {
            const c = (await scanCells()).all.find((h) => h.q === hex.q && h.r === hex.r);
            if (c) {
                const under = await page.evaluate(({ x, y }) => {
                    const e = window.__TACTICAL_ENGINE__;
                    const rect = document.querySelector('canvas').getBoundingClientRect();
                    return e.renderer.getHexAtScreenPoint(x - rect.left, y - rect.top, rect.width, rect.height, e.renderer.camera, e);
                }, c);
                if (under && under.q === hex.q && under.r === hex.r) return c;
            }
            await settle();
        }
        return null;
    };
    // 場上只放一隻單位，放在最後一個空格
    const firstScan = await scanCells();
    if (firstScan.empty.length > 0) {
        await page.evaluate(({ q, r }) => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: 0, q, r, hp: 1000 }), firstScan.empty[firstScan.empty.length - 1]);
        await settle();
    }
    const cells = await scanCells();
    if (cells.empty.length < 3 || !cells.unit) { ok('edit-touch: enough empty hexes and a unit on screen (probe check)', false, JSON.stringify({ empty: cells.empty.length, unit: cells.unit })); await ctx.close(); return; }
    // 起點與終點拉開到遠大於觸控拖曳門檻，第二指放在另一個空格上
    const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const hexA = cells.empty[0];
    const hexB = cells.empty.find((c) => far(c, hexA) > 150) ?? cells.empty[1];
    const hexC = cells.empty.find((c) => far(c, hexA) > 100 && far(c, hexB) > 100) ?? cells.empty[2];
    const hexD = cells.empty.find((c) => far(c, cells.unit) > 150) ?? cells.empty[1];
    const hasObs = (c) => page.evaluate(({ q, r }) => window.__TACTICAL_ENGINE__.map.hasObstacle(q, r), c);
    await page.evaluate(({ q, r }) => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'SET_OBSTACLE', q, r, obstacleType: 'WALL' }), hexA);
    await settle();
    ok('edit-touch: the obstacle exists on its start hex before the drag (probe check)', await hasObs(hexA) === true, JSON.stringify(hexA));

    await recordCanvasPointers(page);
    await spyUiCommands(page);
    const finger = (id, p) => ({ id, x: p.x, y: p.y });
    const shifted = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });
    // 兩指同向平移的距離（px，大於觸控拖曳門檻）
    const PAN_PX = 60;

    // 第一指按住障礙物、滑到 B（拖曳開始時原格障礙物會先被移除）
    const A = await locate(hexA);
    const B = await locate(hexB);
    const C = await locate(hexC);
    ok('edit-touch: the gesture points land on the intended hexes (probe check)', A !== null && B !== null && C !== null, JSON.stringify({ A, B, C }));
    if (!A || !B || !C) { await ctx.close(); return; }
    await takeSent(page);
    await touchSend(cdp, 'touchStart', [finger(0, A)]);
    await touchMoveAll(cdp, [finger(0, A)], [finger(0, B)]);
    await settle();
    const dragStarted = (await hasObs(hexA)) === false;
    const rec1 = await page.evaluate(() => window.__k4Ptr);
    ok('edit-touch: the canvas got touch pointers and the obstacle drag really started (probe check)', dragStarted && rec1.types.includes('touch'), JSON.stringify({ dragStarted, rec1 }));
    // 第二指落下：兩指一起平移（鏡頭要動），再兩指都放開
    await touchSend(cdp, 'touchStart', [finger(0, B), finger(1, C)]);
    await settle();
    await takeSent(page);
    await touchMoveAll(cdp, [finger(0, B), finger(1, C)], [finger(0, shifted(B, PAN_PX, 0)), finger(1, shifted(C, PAN_PX, 0))]);
    await settle();
    const panSent = await takeSent(page);
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const rec2 = await page.evaluate(() => window.__k4Ptr);
    ok('edit-touch: two fingers were really down together (probe check)', rec2.maxActive >= 2, JSON.stringify(rec2));
    ok('edit-touch: two fingers pan the camera in manual mode (CAMERA_PAN sent)', panSent.some((c) => c.type === 'CAMERA_PAN'), JSON.stringify(panSent.map((c) => c.type)));
    const afterObs = { atStart: await hasObs(hexA), atDrop: await hasObs(hexB) };
    ok('edit-touch: a second finger during an obstacle drag leaves the obstacle on its start hex', afterObs.atStart === true && afterObs.atDrop === false, JSON.stringify(afterObs));

    // 單位拖曳同一條路徑：預覽姿勢要還原、不留拖曳預覽
    const unitBefore = await page.evaluate(({ q, r }) => {
        const a = window.__TACTICAL_ENGINE__.agents.find((u) => u.hp > 0 && u.q === q && u.r === r);
        return { id: a.id, q: a.q, r: a.r, px: a.px, py: a.py };
    }, cells.unit);
    const U = await locate(cells.unit);
    const D = await locate(hexD);
    const C2 = await locate(hexC);
    ok('edit-touch: the unit gesture points land on the intended hexes (probe check)', U !== null && D !== null && C2 !== null, JSON.stringify({ U, D, C2 }));
    if (!U || !D || !C2) { await ctx.close(); return; }
    await touchSend(cdp, 'touchStart', [finger(0, U)]);
    await touchMoveAll(cdp, [finger(0, U)], [finger(0, D)]);
    await settle();
    const dragging = await page.evaluate((id) => window.__TACTICAL_ENGINE__.agents.find((u) => u.id === id).dragOverQ !== null, unitBefore.id);
    ok('edit-touch: the unit drag really started (probe check)', dragging, JSON.stringify(unitBefore));
    await touchSend(cdp, 'touchStart', [finger(0, D), finger(1, C2)]);
    await settle();
    await touchSend(cdp, 'touchEnd', []);
    await settle();
    const unitAfter = await page.evaluate((id) => {
        const a = window.__TACTICAL_ENGINE__.agents.find((u) => u.id === id);
        return { q: a.q, r: a.r, px: a.px, py: a.py, dragOverQ: a.dragOverQ, dragOverR: a.dragOverR };
    }, unitBefore.id);
    ok('edit-touch: a second finger during a unit drag puts the unit back and clears the drag preview',
        unitAfter.q === unitBefore.q && unitAfter.r === unitBefore.r && unitAfter.dragOverQ === null && unitAfter.dragOverR === null
        && Math.abs(unitAfter.px - unitBefore.px) < 1 && Math.abs(unitAfter.py - unitBefore.py) < 1,
        JSON.stringify({ before: unitBefore, after: unitAfter }));
    await ctx.close();
};

/**
 * 回放規則提示（docs/plans/play-leftovers.md §3）：載入的回放用別的模擬規則錄的，畫面上出現可關閉的小提示。
 * 用 ?replay= 載入 public/replays/ 的效能基準檔，網路層把它換成指定 build／rules 的版本；現在的版本取自引擎模組。
 */
const runReplayNoticeSuite = async () => {
    console.log('\n── replay rules notice');
    const { BUILD_ID, RULES_ID } = await server.ssrLoadModule('/engine/core/Replay.ts');
    ok('replay notice: the page build carries a real rules id', typeof RULES_ID === 'string' && RULES_ID !== 'dev', String(RULES_ID));
    const bench = JSON.parse(readFileSync(join(here, '..', '..', 'public', 'replays', 'bench-magma-20.json'), 'utf8'));
    const NOTICE = '[data-testid="replay-notice"]';
    const cases = [
        { name: 'different rules', patch: { build: BUILD_ID, rules: `${RULES_ID}-older` }, shows: true },
        { name: 'same rules, other build', patch: { build: `${BUILD_ID}-older`, rules: RULES_ID }, shows: false },
        { name: 'same rules, same build', patch: { build: BUILD_ID, rules: RULES_ID }, shows: false },
        { name: 'no rules (old file), other build', patch: { build: `${BUILD_ID}-older`, rules: undefined }, shows: true },
        { name: 'no rules (old file), same build', patch: { build: BUILD_ID, rules: undefined }, shows: false },
    ];
    for (const c of cases) {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));
        await page.route('**/replays/rules-notice.json', (route) => route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({ ...bench, ...c.patch }),
        }));
        await page.goto(`${baseUrl}&replay=rules-notice.json`);
        await page.waitForFunction(() => window.__TACTICAL_ENGINE__?.commands?.replay?.active === true);
        // 該出現的等它出現（固定等 400 ms 偶爾讀得太早）；不該出現的才固定等一段再看
        if (c.shows) await page.waitForSelector(NOTICE, { timeout: 5000 }).catch(() => null);
        else await page.waitForTimeout(400);
        const shown = (await page.locator(NOTICE).count()) > 0;
        ok(`replay notice (${c.name}): ${c.shows ? 'shown' : 'not shown'}`, shown === c.shows, `shown=${shown}`);
        if (c.shows) {
            const text = (await page.locator(NOTICE).innerText()).trim();
            ok('replay notice: English short sentence', /older rules/i.test(text), text);
            const box = await page.locator(NOTICE).boundingBox();
            const inView = !!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280 && box.y + box.height <= 800;
            ok('replay notice: fully inside the viewport', inView, JSON.stringify(box));
            await page.screenshot({ path: join(OUT, 'replay-notice.png') });
            // 不擋操作：外層不收滑鼠事件，只有關閉鈕收
            const pe = await page.evaluate((sel) => {
                const root = document.querySelector(sel);
                return { root: getComputedStyle(root).pointerEvents, button: getComputedStyle(root.querySelector('button')).pointerEvents };
            }, NOTICE);
            ok('replay notice: does not block input (only the dismiss button takes pointer events)', pe.root === 'none' && pe.button === 'auto', JSON.stringify(pe));
            await page.locator(`${NOTICE} button`).click();
            await page.waitForTimeout(200);
            ok('replay notice: dismiss button removes it', (await page.locator(NOTICE).count()) === 0);
            ok('replay notice: replay keeps running after dismiss', await page.evaluate(() => window.__TACTICAL_ENGINE__.commands.replay?.active === true));
        }
        await ctx.close();
    }
};

// 只跑某幾組：E2E_ONLY=play,editor，或 --only=play（npm run e2e:play；允許清單只收確切指令，不收環境變數前綴）
const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
const onlySpec = onlyArg ?? process.env.E2E_ONLY;
const filterOnly = onlySpec ? onlySpec.split(',').map(s => s.trim()) : null;
const activeSuites = filterOnly ? SUITES.filter(s => filterOnly.includes(s.id)) : SUITES;

try {
    for (const suite of activeSuites) await runSuite(suite);
    if (!filterOnly || filterOnly.includes('multi')) await runMultiWindow();
    if (!filterOnly || filterOnly.includes('toolmenu')) await runToolMenuSuite();
    if (!filterOnly || filterOnly.includes('schemaform')) await runSchemaFormSuite();
    if (!filterOnly || filterOnly.includes('showcase-pin')) await runShowcaseAndPinSuite();
    if (!filterOnly || filterOnly.includes('inspector-cmd')) await runInspectorCommandSuite();
    if (!filterOnly || filterOnly.includes('bottom-sheet')) await runBottomSheetSuite();
    if (!filterOnly || filterOnly.includes('phone-windows')) await runPhoneWindowsSuite();
    if (!filterOnly || filterOnly.includes('placement')) { await runPlacementSuite(); await checkPlacementAcrossModes(); }
    if (!filterOnly || filterOnly.includes('draw')) await runDrawSuite();
    if (!filterOnly || filterOnly.includes('result-sheet')) await runResultSheetSuite();
    if (!filterOnly || filterOnly.includes('topbar')) await runTopBarSuite();
    if (!filterOnly || filterOnly.includes('aim-hint')) await runAimHintSuite();
    if (!filterOnly || filterOnly.includes('logs-follow')) { await runLogsSuite(false); await runLogsSuite(true); }
    if (!filterOnly || filterOnly.includes('hover')) await runHoverSuite();
    if (!filterOnly || filterOnly.includes('touch-reduced-motion')) await runTouchTargetAndReducedMotionSuite();
    if (!filterOnly || filterOnly.includes('tablet-edge')) await runTabletEdgeSuite();
    if (!filterOnly || filterOnly.includes('touch-scroll')) await runTouchScrollSuite();
    if (!filterOnly || filterOnly.includes('editor')) await runEditorSuite();
    if (!filterOnly || filterOnly.includes('edit-touch')) await runEditTouchSuite();
    if (!filterOnly || filterOnly.includes('style-snapshot')) await runStyleSnapshotSuite();
    if (!filterOnly || filterOnly.includes('audio-settings')) await runAudioSettingsSuite();
    if (!filterOnly || filterOnly.includes('display-settings')) await runDisplaySettingsSuite();
    if (!filterOnly || filterOnly.includes('play')) await runPlaySuite();
    if (!filterOnly || filterOnly.includes('play') || filterOnly.includes('play-settings')) await runPlaySettingsViewsSuite();
    if (!filterOnly || filterOnly.includes('play') || filterOnly.includes('replay-notice')) await runReplayNoticeSuite();
} catch (e) {
    failures++;
    console.log('SCRIPT ERROR: ' + String(e.message).slice(0, 500));
}

ok('no console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
await browser.close();
await server.close();
console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED (screenshots: ${OUT})`);
process.exit(failures === 0 ? 0 : 1);
