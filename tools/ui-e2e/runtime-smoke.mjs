/**
 * runtime-smoke.mjs — 渲染／生命週期變更的最小實跑驗證（CLAUDE.md 鐵律；render-verify skill）
 * lint／test／build 全綠曾經交出凍結的畫面，所以這裡用「真的 rAF」跑一場戰鬥，檢查：
 *   1. 0 個頁面錯誤（pageerror）
 *   2. 開戰後有單位（window.__TACTICAL_ENGINE__.agents）
 *   3. 引擎在走：state.time.battleTime 有前進
 *   4. 畫面沒凍結：相隔一段時間的兩張畫布截圖不相同
 * 新渲染器（--query=r3d=1，ADR 0037）另外檢查（不然只會抓到疊在上面的 2D 畫布，GL 壞了也綠）：
 *   8. 單位（開案書 §5.1 第 3 步）：模型都載好（pending 0、failed 0）、場景裡有單位、每隻一個網格（沒併的零件 0）、
 *      op 數＝畫的＋沒載好的＋不畫的；模型的圖集在載入窗裡上傳（第 5 項的穩態上傳仍是 0）；
 *      每隻活著的單位的腳底（探針 unitPoints）和 Canvas 2D 公式 (footX, drawY − physics.z) 差 < 對位容許值。
 *   9. 受限裝置（觸控、DPR 3）再開一頁：世界的緩衝＝主畫布 × worldScale（< 1），標記與單位的對位仍在容許值內。
 *   5. window.__R3D__ 是 active（印出顯示卡字串）、GL 幀數在走、context 沒有遺失、
 *      穩態沒有以畫布為來源的貼圖上傳、GL 緩衝與 CSS 尺寸和主畫布相同
 *   6. 模擬 context 遺失後能復原並繼續畫
 *   7. 兩張畫布對位（契約 K2）：裝置像素比 2、鏡頭有平移與縮放時，GL 畫的標記球中心
 *      和 Canvas 2D 公式算的同一個世界點在合成截圖上重合（差 < R3D_ALIGN_TOLERANCE_PX 個邏輯像素）；
 *      視窗縮小、放大、context 遺失還原之後各再驗一次
 * Run:
 *   node tools/ui-e2e/runtime-smoke.mjs [--seconds=4] [--query=glow=1] [--shot]
 *   --shot 會把最後一張畫面存到 tools/ui-e2e/out/runtime-smoke.png
 *   找不到 Edge／Chrome 時設 E2E_BROWSER_PATH（雲端容器：/opt/pw-browsers/chromium-1194/chrome-linux/chrome）
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinRenderer } from './lib/renderer-pin.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : fallback;
};
const SECONDS = Number(arg('seconds', '4'));
const EXTRA_QUERY = arg('query', '');
const SAVE_SHOT = process.argv.includes('--shot');
/** 這次跑的是不是新渲染器 */
const R3D = /(^|&)r3d=1(&|$)/.test(EXTRA_QUERY);
/** 對位容許值（邏輯像素）：和 constants/render3d.ts 的 R3D_SPACE.K2_TOLERANCE_PX 同值 */
const R3D_ALIGN_TOLERANCE_PX = 0.5;
/** 對位檢查的頁面：寬高取奇數（主畫布的實體尺寸要取整）、裝置像素比 2、鏡頭縮放不是 1；gapOfSearch＝兩顆標記在畫面上至少隔幾個搜尋框半邊長（實體像素） */
/** markerMinDiff：有球與沒球兩張截圖同一像素的 RGB 差總和超過這個才算球（場景本來的洋紅像素兩張都有） */
const R3D_ALIGN = { markerMinDiff: 60, width: 901, height: 633, dpr: 2, touchDpr: 3, zoom: 1.37, panX: 37.5, panY: -21.25, marks: 7, stride: 3, searchPx: 40, gapOfSearch: 1.6, shrinkW: 641, shrinkH: 455, growW: 1103, growH: 771 };
/** 改視窗尺寸後等版面與主畫布重設完成（毫秒；遊戲迴圈每秒才檢查一次解析度） */
const R3D_RESIZE_WAIT_MS = 1500;
/** 模擬 context 遺失後等多久再看（毫秒）；還原延遲是 R3D_STATS.LOSS_RESTORE_DELAY_MS（1000） */
const R3D_LOSS_WAIT_MS = 2500;
/** 等單位模型載完最多等多久（毫秒）；十個皮膚檔共約 21 MB，本機開發伺服器 */
const R3D_UNITS_READY_MS = 20000;
/** 頁面裡用：模型都載好而且場景裡有單位 */
const unitsReady = () => {
    const u = window.__R3D__?.info?.().units;
    return !!u && u.pending === 0 && u.drawn > 0;
};
const START_TEXT = 'START SIMULATION';
const DICE_TITLE = '隨機生成戰場與陣容'; // 隨機生成戰場與陣容

const launchBrowser = async () => {
    // 固定用高效能顯示卡：這台無頭瀏覽器的預設顯示卡不固定，對位的逐像素比對與繪製數字會跟著變（顯示卡字串印在 r3d active 那一行）
    const args = ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu'];
    if (process.env.E2E_BROWSER_PATH) {
        return chromium.launch({ executablePath: process.env.E2E_BROWSER_PATH, headless: true, args });
    }
    for (const channel of ['msedge', 'chrome']) {
        try { return await chromium.launch({ channel, headless: true, args }); } catch { /* next */ }
    }
    throw new Error('No Edge/Chrome found. Install one or set E2E_BROWSER_PATH.');
};

const server = await createServer({
    server: { port: 3198, strictPort: false, host: '127.0.0.1' },
    logLevel: 'error',
});
await server.listen();
const baseUrl = server.resolvedUrls.local[0];
const browser = await launchBrowser();

const failures = [];
const pageErrors = [];
// 新渲染器的世界在另一張 GL 畫布上（沒開 preserveDrawingBuffer，toDataURL 是空的），所以改截合成後的畫面
const grab = (page) => R3D
    ? page.screenshot().then((buf) => `data:image/png;base64,${buf.toString('base64')}`)
    : page.evaluate(() => document.querySelector('canvas')?.toDataURL('image/png') ?? '');
const r3dInfo = (page) => page.evaluate(() => {
    const p = window.__R3D__;
    const main = document.querySelector('canvas');
    const rect = main?.getBoundingClientRect();
    return { state: String(p?.state ?? 'missing'), frames: p?.frames ?? 0, info: p?.info?.() ?? null, mainW: main?.width ?? 0, mainH: main?.height ?? 0, mainCssW: rect?.width ?? 0, mainCssH: rect?.height ?? 0 };
});

/** 進手動模式並擲一次骰（隨機戰場與陣容） */
async function enterBattlefield(page) {
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(400);
    const clicked = await page.evaluate((title) => {
        const btns = Array.from(document.querySelectorAll('button')).filter((b) => b.title === title);
        btns.forEach((b) => b.click());
        return btns.length;
    }, DICE_TITLE);
    if (clicked !== 1) failures.push(`dice button matched ${clicked} elements`);
    await page.waitForTimeout(500);
}

/**
 * 第 7 項：兩張畫布對位。在還沒開打的戰場上放標記球，只留 GL 畫布可見，截合成畫面找球心。
 * 同一頁連驗四次：一開始、視窗縮小後、視窗放大後、模擬 context 遺失並還原後（還原後畫得出標記＝畫面不是黑的）。
 */
async function checkAlignment(touch = false) {
    const ctx = await browser.newContext(touch
        ? { viewport: { width: R3D_ALIGN.width, height: R3D_ALIGN.height }, deviceScaleFactor: R3D_ALIGN.touchDpr, hasTouch: true, isMobile: true }
        : { viewport: { width: R3D_ALIGN.width, height: R3D_ALIGN.height }, deviceScaleFactor: R3D_ALIGN.dpr });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.goto(pinRenderer(`${baseUrl}?quality=0&mute&${EXTRA_QUERY}`), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 15000 }).catch(() => {});
    await enterBattlefield(page);
    // 等換地圖後的自動置中做完，再把鏡頭移到有平移、有縮放的位置
    await page.waitForTimeout(600);

    const measure = async (label) => {
        const expected = await page.evaluate(async (cfg) => {
            const e = window.__TACTICAL_ENGINE__;
            const tiles = e.renderer.tactical.gridCache.tileList;
            const mid = tiles[Math.floor(tiles.length / 2)];
            e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: mid.px + cfg.panX, y: mid.py + cfg.panY, zoom: cfg.zoom });
            const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
            await frame(); await frame();
            // 取離鏡頭中心最近的幾圈格子、每隔幾格放一顆：都在畫面裡，而且彼此隔得夠遠不會認錯
            const near = [...tiles].sort((a, b) => Math.hypot(a.px - mid.px, (a.py - mid.py) * 2) - Math.hypot(b.px - mid.px, (b.py - mid.py) * 2));
            // 高低差會讓隔了幾格的兩顆在畫面上疊在一起（一顆落進另一顆的搜尋框，重心就偏了）：
            // 所以再要求畫面上的點（px, py − 高度）彼此至少隔一個搜尋框加一顆球
            const minGap = (cfg.searchPx * cfg.gapOfSearch) / (cfg.zoom * window.devicePixelRatio);
            const points = [];
            for (const t of near.filter((_, i) => i % cfg.stride === 0)) {
                const p = { px: t.px, py: t.py, h: e.getTerrainHeight(t.q, t.r) };
                if (points.every((o) => Math.hypot(o.px - p.px, (o.py - o.h) - (p.py - p.h)) >= minGap)) points.push(p);
                if (points.length === cfg.marks) break;
            }
            window.__R3D__.setMarkers(points);
            window.__smokeMarkers = points;
            const main = document.querySelector('canvas');
            // 截圖時只留 GL 畫布：2D 疊層與浮在畫面上的工具列都會蓋住標記
            const gl = main.parentElement.querySelectorAll('canvas')[1];
            gl.setAttribute('data-r3d-probe', '');
            const hide = document.createElement('style');
            hide.id = 'r3d-probe-hide';
            hide.textContent = 'body * { visibility: hidden !important; } canvas[data-r3d-probe] { visibility: visible !important; }';
            document.head.appendChild(hide);
            await frame(); await frame();
            const cam = e.renderer.camera;
            const rect = main.getBoundingClientRect();
            const info = window.__R3D__.info();
            // 截圖的像素 ÷ 邏輯像素（主畫布的 DPR 有上限，不能拿主畫布的寬來算）；
            // Canvas 2D 的公式：螢幕點＝(世界點 − 鏡頭) × 縮放 ＋ 畫布中心，世界 Y＝py − 高度
            const scale = window.devicePixelRatio;
            return {
                zoom: cam.zoom,
                scale,
                size: { bufferW: info.bufferW, bufferH: info.bufferH, worldScale: info.worldScale, msaa: info.msaa, cssW: info.cssW, cssH: info.cssH, mainW: main.width, mainH: main.height, mainCssW: rect.width, mainCssH: rect.height },
                points: points.map((p) => ({
                    x: (rect.left + (p.px - cam.x) * cam.zoom + rect.width / 2) * scale,
                    y: (rect.top + (p.py - p.h - cam.y) * cam.zoom + rect.height / 2) * scale,
                })),
            };
        }, R3D_ALIGN);
        const shot = await page.screenshot();
        // 再截一張沒有標記球的：場景裡本來就偏洋紅的像素（虛空的發光菌、紫色符文、脈動的障礙物光）兩張都有，
        // 只算「有球那張是洋紅、而且和沒球那張不同」的像素，重心才不會被場景拉偏（12-09 偶發 0.8～3 px 的根因）
        const markerPoints = await page.evaluate(async () => {
            const kept = window.__smokeMarkers ?? null;
            window.__R3D__.setMarkers([]);
            const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
            await frame(); await frame();
            return kept;
        });
        const shotBare = await page.screenshot();
        if (markerPoints) await page.evaluate((pts) => window.__R3D__.setMarkers(pts), markerPoints);
        if (SAVE_SHOT) {
            mkdirSync(join(here, 'out'), { recursive: true });
            writeFileSync(join(here, 'out', `runtime-smoke-r3d-align-${label}.png`), shot);
        }
        // 在頁面裡解 PNG：每個預期點附近找洋紅像素（標記球）的重心
        const found = await page.evaluate(async ({ b64, b64Bare, points, search, minDiff }) => {
            const decode = async (data) => {
                const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
                const c = document.createElement('canvas');
                c.width = bmp.width; c.height = bmp.height;
                const g = c.getContext('2d');
                g.drawImage(bmp, 0, 0);
                return { c, g };
            };
            const { c, g } = await decode(b64);
            const bare = (await decode(b64Bare)).g;
            return points.map((p) => {
                const x0 = Math.round(p.x) - search, y0 = Math.round(p.y) - search, size = search * 2 + 1;
                if (x0 < 0 || y0 < 0 || x0 + size > c.width || y0 + size > c.height) return { skipped: true };
                const d = g.getImageData(x0, y0, size, size).data;
                const o = bare.getImageData(x0, y0, size, size).data;
                const hits = [];
                for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
                    const i = (y * size + x) * 4;
                    // 洋紅經色調映射後偏粉紫：紅、藍都明顯高於綠（地塊是綠的、影子是暗青的，都不符合）
                    const changed = Math.abs(d[i] - o[i]) + Math.abs(d[i + 1] - o[i + 1]) + Math.abs(d[i + 2] - o[i + 2]) > minDiff;
                    if (changed && d[i] > 150 && d[i] - d[i + 1] > 50 && d[i + 2] - d[i + 1] > 50) hits.push([x + 0.5, y + 0.5]);
                }
                // 場景自己在變的洋紅（虛空的粉色草、脈動的符文）會混進搜尋框：先算一次重心，再只留球那麼大的一圈重算，直到不動
                let sx = 0, sy = 0, n = 0, keep = hits;
                for (let pass = 0; pass < 6 && keep.length; pass++) {
                    n = keep.length; sx = 0; sy = 0;
                    for (const [x, y] of keep) { sx += x; sy += y; }
                    const cx = sx / n, cy = sy / n, reach = Math.sqrt(n / Math.PI) * 1.1;
                    keep = hits.filter(([x, y]) => Math.hypot(x - cx, y - cy) <= reach);
                }
                return n ? { err: Math.hypot(x0 + sx / n - p.x, y0 + sy / n - p.y), n } : { err: Infinity, n: 0 };
            });
        }, { b64: shot.toString('base64'), b64Bare: shotBare.toString('base64'), points: expected.points, search: R3D_ALIGN.searchPx, minDiff: R3D_ALIGN.markerMinDiff });
        await page.evaluate(() => { document.getElementById('r3d-probe-hide')?.remove(); });
        const measured = found.filter((f) => !f.skipped);
        const worst = Math.max(...measured.map((f) => f.err / expected.scale));
        const z = expected.size;
        console.log(`[smoke] r3d alignment (${label}): ${measured.length}/${found.length} markers in view, buffer ${z.bufferW}x${z.bufferH} (worldScale ${z.worldScale}, msaa ${z.msaa}) css ${z.cssW}x${z.cssH}, dpr ${expected.scale}, zoom ${expected.zoom.toFixed(2)}, worst offset ${worst.toFixed(3)} px (tolerance ${R3D_ALIGN_TOLERANCE_PX})`);
        if (z.bufferW !== Math.round(z.mainW * z.worldScale) || z.bufferH !== Math.round(z.mainH * z.worldScale)) failures.push(`r3d alignment (${label}): buffer ${z.bufferW}x${z.bufferH} != main canvas ${z.mainW}x${z.mainH} x worldScale ${z.worldScale}`);
        if (touch ? !(z.worldScale < 1) : z.worldScale !== 1) failures.push(`r3d alignment (${label}): worldScale ${z.worldScale} (${touch ? 'touch device: the world should render below the main canvas resolution' : 'desktop: expected 1'})`);
        if (z.cssW !== z.mainCssW || z.cssH !== z.mainCssH) failures.push(`r3d alignment (${label}): css size ${z.cssW}x${z.cssH} != main canvas ${z.mainCssW}x${z.mainCssH}`);
        if (measured.length < 3) failures.push(`r3d alignment (${label}): only ${measured.length} markers in view`);
        else if (!(worst < R3D_ALIGN_TOLERANCE_PX)) {
            failures.push(`r3d alignment (${label}): GL marker is ${worst.toFixed(3)} px away from the Canvas 2D position (tolerance ${R3D_ALIGN_TOLERANCE_PX})`);
            console.log(`[smoke] r3d alignment (${label}) per marker: ${measured.map((f, i) => `#${i} ${(f.err / expected.scale).toFixed(2)}px n=${f.n} at ${Math.round(expected.points[i].x)},${Math.round(expected.points[i].y)}`).join(' | ')}`);
        }
    };

    if (touch) {
        // 受限裝置：世界的解析度低於主畫布（R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED），只驗這一次的對位與單位
        await measure('touch');
        await checkUnits('touch');
        await ctx.close();
        return;
    }
    await measure('initial');
    await checkUnits('initial');
    // 視窗縮小再放大：主畫布會重新取整，GL 的緩衝與 CSS 尺寸要跟著（grid 版面不能把畫布撐住縮不回去）
    for (const [label, w, h] of [['shrunk', R3D_ALIGN.shrinkW, R3D_ALIGN.shrinkH], ['grown', R3D_ALIGN.growW, R3D_ALIGN.growH]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(R3D_RESIZE_WAIT_MS);
        const fits = await page.evaluate(() => {
            const main = document.querySelector('canvas');
            const box = main.parentElement.getBoundingClientRect();
            const rect = main.getBoundingClientRect();
            return { boxW: box.width, boxH: box.height, cssW: rect.width, cssH: rect.height };
        });
        if (fits.cssW > fits.boxW || fits.cssH > fits.boxH) failures.push(`r3d resize (${label}): main canvas ${fits.cssW}x${fits.cssH} is larger than its wrapper ${fits.boxW}x${fits.boxH}`);
        await measure(label);
    }
    // context 遺失並還原後，標記還畫得出來、位置還對
    await page.evaluate(() => window.__R3D__.simulateLoss());
    await page.waitForTimeout(R3D_LOSS_WAIT_MS);
    await measure('after-restore');
    // 還原後單位還在、位置還對；圖集重新上傳算還原時重傳（restore），不算穩態
    await checkUnits('after-restore');
    const uploads = await page.evaluate(() => window.__R3D__.info().uploads);
    console.log(`[smoke] r3d uploads after context restore: ${JSON.stringify(uploads)}`);
    if (uploads.steady !== 0) failures.push(`r3d uploads after context restore: ${uploads.steady} counted as steady-state (unit atlases re-uploaded outside the restore window?)`);
    if (!(uploads.restore > 0)) failures.push('r3d uploads after context restore: no re-upload counted (unit atlases not restored, or the counter missed them)');
    await ctx.close();

    /** 第 8 項的對位：場景裡每隻活著的單位的腳底投到主畫布的點，和 Canvas 2D 公式算的同一點比 */
    async function checkUnits(label) {
        const ready = await page.waitForFunction(unitsReady, null, { timeout: R3D_UNITS_READY_MS }).then(() => true).catch(() => false);
        if (!ready) {
            const u = await page.evaluate(() => window.__R3D__?.info?.().units ?? null);
            failures.push(`r3d units (${label}): not ready after ${R3D_UNITS_READY_MS} ms: ${JSON.stringify(u)}`);
            return;
        }
        const got = await page.evaluate(async () => {
            const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
            await frame(); await frame();
            const e = window.__TACTICAL_ENGINE__;
            const cam = e.renderer.camera;
            const rect = document.querySelector('canvas').getBoundingClientRect();
            const points = typeof window.__R3D__.unitPoints === 'function' ? window.__R3D__.unitPoints() : null;
            if (!points) return { missing: true };
            // 同一次 evaluate 裡讀：探針的點與 UnitFrame 都是最後畫的那一幀
            const errors = [];
            for (const f of e.renderer.pipeline.frames.list) {
                if (!f.visible || f.agent.hp <= 0 || f.agent.banished) continue;
                const p = points.find((o) => o.id === f.agent.id);
                const x = (f.footX - cam.x) * cam.zoom + rect.width / 2;
                const y = (f.drawY - (f.agent.physics.z || 0) - cam.y) * cam.zoom + rect.height / 2;
                errors.push({ id: f.agent.id, err: p ? Math.hypot(p.x - x, p.y - y) : null });
            }
            return { units: window.__R3D__.info().units, errors };
        });
        if (got.missing) { failures.push(`r3d units (${label}): probe has no unitPoints()`); return; }
        const lost = got.errors.filter((o) => o.err === null);
        const worst = Math.max(0, ...got.errors.filter((o) => o.err !== null).map((o) => o.err));
        console.log(`[smoke] r3d units (${label}): ${JSON.stringify(got.units)} | ${got.errors.length} living units compared, worst foot offset ${worst.toFixed(3)} px (tolerance ${R3D_ALIGN_TOLERANCE_PX})`);
        if (got.errors.length === 0) failures.push(`r3d units (${label}): no living unit to compare`);
        if (lost.length) failures.push(`r3d units (${label}): ${lost.length} living units have no model in the scene (${lost.slice(0, 5).map((o) => o.id).join(', ')})`);
        if (!(worst < R3D_ALIGN_TOLERANCE_PX)) failures.push(`r3d units (${label}): a unit's foot is ${worst.toFixed(3)} px away from the Canvas 2D position (tolerance ${R3D_ALIGN_TOLERANCE_PX})`);
    }
}
const engineState = (page) => page.evaluate(() => {
    const e = window.__TACTICAL_ENGINE__;
    return { agents: e?.agents?.length ?? 0, battleTime: e?.state?.time?.battleTime ?? 0, running: !!e?.isRunning };
});

try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(pinRenderer(`${baseUrl}?quality=0&mute${EXTRA_QUERY ? `&${EXTRA_QUERY}` : ''}`), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 10000 }).catch(() => {});
    await enterBattlefield(page);
    await page.evaluate(() => window.__TACTICAL_ENGINE__?.play());
    await page.waitForTimeout(500);

    // 單位模型載完才開始算穩態（載入窗裡的上傳不算，但沒載完時畫面上沒有單位，後面的檢查沒有意義）
    if (R3D) await page.waitForFunction(unitsReady, null, { timeout: R3D_UNITS_READY_MS }).catch(() => {});
    const before = await engineState(page);
    const r3dBefore = R3D ? await r3dInfo(page) : null;
    const shotA = await grab(page);
    await page.waitForTimeout(SECONDS * 1000);
    const after = await engineState(page);
    const shotB = await grab(page);

    if (R3D && r3dBefore) {
        const now = await r3dInfo(page);
        const i = now.info;
        console.log(`[smoke] r3d ${now.state} | frames ${r3dBefore.frames} -> ${now.frames} | draw calls ${i?.calls} tris ${i?.triangles} | buffer ${i?.bufferW}x${i?.bufferH} hdr=${i?.hdr} | uploads ${JSON.stringify(i?.uploads)}`);
        if (!now.state.startsWith('active')) failures.push(`r3d not active: ${now.state} (fell back to the old pipeline?)`);
        else {
            if (!(now.frames > r3dBefore.frames)) failures.push('r3d frame counter did not advance (GL not drawing)');
            if (i.contextLost !== 0) failures.push(`r3d context lost ${i.contextLost} times`);
            if (i.uploads.steady !== 0) failures.push(`r3d steady-state texture uploads from canvas/ImageBitmap: ${i.uploads.steady}`);
            if (i.bufferW !== Math.round(now.mainW * i.worldScale) || i.bufferH !== Math.round(now.mainH * i.worldScale)) failures.push(`r3d buffer ${i.bufferW}x${i.bufferH} != main canvas ${now.mainW}x${now.mainH} x worldScale ${i.worldScale}`);
            if (i.cssW !== now.mainCssW || i.cssH !== now.mainCssH) failures.push(`r3d css size ${i.cssW}x${i.cssH} != main canvas ${now.mainCssW}x${now.mainCssH}`);
            if (!(i.calls > 0 && i.triangles > 0)) failures.push('r3d drew nothing (0 draw calls or 0 triangles)');
            // 第 8 項：單位
            const u = i.units;
            console.log(`[smoke] r3d units: ${JSON.stringify(u ?? null)}`);
            if (!u) failures.push('r3d info() has no units block (unit layer not wired)');
            else {
                if (!(u.drawn > 0)) failures.push('r3d drew no units');
                if (u.pending !== 0) failures.push(`r3d units: ${u.pending} still waiting for their model after ${SECONDS}s of battle`);
                if (u.failed !== 0) failures.push(`r3d units: ${u.failed} model files failed to load`);
                if (u.ops !== u.drawn + u.pending + u.hidden) failures.push(`r3d units: ops ${u.ops} != drawn ${u.drawn} + pending ${u.pending} + hidden ${u.hidden}`);
                if (u.drawn > 0 && (u.meshesPerUnit !== 1 || u.keptParts !== 0)) failures.push(`r3d units: not merged to one mesh each (meshesPerUnit ${u.meshesPerUnit}, keptParts ${u.keptParts})`);
            }
            // 第 10 項：畫家橋（ADR 0039）：有在畫、沒有記不下來的、貼圖數＝上傳數 − 釋放數
            const b = i.bridge;
            console.log(`[smoke] r3d bridge: ${JSON.stringify(b ?? null)}`);
            if (!b) failures.push('r3d info() has no bridge block (painter bridge not wired)');
            else {
                if (!(b.quads > 0 && b.runs > 0)) failures.push(`r3d bridge drew nothing (quads ${b.quads}, runs ${b.runs})`);
                const lost = b.nonBlit + b.badClip + b.badBlend + b.badState;
                if (lost !== 0) failures.push(`r3d bridge: ${lost} draws could not be recorded (nonBlit ${b.nonBlit}, badClip ${b.badClip}, badBlend ${b.badBlend}, badState ${b.badState})`);
                if (b.textures !== b.uploads - b.evictions) failures.push(`r3d bridge: ${b.textures} textures cached != uploads ${b.uploads} - evictions ${b.evictions}`);
            }
            // 第 6 項：模擬 context 遺失，還原後要繼續畫
            const canLose = await page.evaluate(() => window.__R3D__.simulateLoss());
            await page.waitForTimeout(R3D_LOSS_WAIT_MS);
            const restored = await r3dInfo(page);
            await page.waitForTimeout(500);
            const later = await r3dInfo(page);
            console.log(`[smoke] r3d context loss: simulated=${canLose} lost ${restored.info?.contextLost} restored ${restored.info?.contextRestored} | frames ${restored.frames} -> ${later.frames} | draw calls ${later.info?.calls}`);
            if (!canLose) failures.push('r3d context loss could not be simulated');
            else if (restored.info.contextRestored !== 1) failures.push(`r3d context not restored (restored=${restored.info.contextRestored})`);
            else if (!(later.frames > restored.frames) || !(later.info.calls > 0)) failures.push('r3d stopped drawing after context restore');
        }
    }

    console.log(`[smoke] agents=${after.agents} running=${after.running} battleTime ${before.battleTime.toFixed(2)} -> ${after.battleTime.toFixed(2)} s`);
    if (after.agents === 0) failures.push('no agents spawned');
    if (!(after.battleTime > before.battleTime)) failures.push('battleTime did not advance (engine stopped?)');
    if (!shotA || shotA === shotB) failures.push(`canvas identical across ${SECONDS}s (frozen screen?)`);
    if (pageErrors.length) failures.push(`page errors: ${pageErrors.join(' | ')}`);

    if (SAVE_SHOT && shotB) {
        const out = join(here, 'out');
        mkdirSync(out, { recursive: true });
        const dest = join(out, 'runtime-smoke.png');
        writeFileSync(dest, Buffer.from(shotB.replace(/^data:image\/png;base64,/, ''), 'base64'));
        console.log(`[smoke] screenshot ${dest}`);
    }
    await ctx.close();
    if (R3D) await checkAlignment();
    if (R3D) await checkAlignment(true);
} finally {
    await browser.close();
    await server.close();
}

if (failures.length) {
    console.error(`FAIL:\n- ${failures.join('\n- ')}`);
    process.exit(1);
}
console.log(`PASS: runtime smoke (0 page errors, engine advancing, canvas changing${R3D ? ', r3d active + context restore + canvas alignment + units' : ''})`);
