// 新渲染器的載入閘門驗收（ADR 0041 第 7 條，L2；npm run r3d:load-check）。
// 受限裝置條件（觸控、DPR 3）跑四種情況，任一條不成立就紅：
//   A 正常：必備清單（全部單位模型）載完才開門、開門時戰鬥時間 0、帳本峰值減常駐 ≤ 一件模型的暫存；
//     開門後展示局自己開打（不按 START：那是進手動佈陣），BATTLE_MS 後戰鬥時間有走、three 的 program 數和開門時一樣
//     （著色器暖機做完）、必備資產沒有再上傳、沒有頁面錯誤。
//   B 一個模型 404：照樣開門（不逾時）、failed 1。
//   C 一個模型永遠不回：到 GATE_TIMEOUT_MS 左右逾時開門。
//   D 量測頁（?bench=auto）：開機不開展示局（window.__BOOT_SHOWCASE__ 不是 true），直接進回放。
//   G 最重回放 CHURN_MS：沒有 0×0 的畫布上傳警告、零件淘汰數 ≤ 烘焙數 × CHURN_MAX_RATIO。
//   E 新渲染器不抓舊管線的單位精靈圖集（UNIT_ATLAS_PATH 底下的圖；L3）：開門後展示局跑 BATTLE_MS 都是 0 次；
//     同樣條件的舊管線至少 1 次（證明篩選真的抓得到）。
//   F 換場先放後載（L3）：開門後強制換一個地形，SCENE_SETTLE_MS 後帳本的歷史峰值不得超過
//     「換場前的歷史峰值」與「換場後常駐＋一件模型的暫存」兩者的較大值。
// 探針：window.__R3D__.load()（WorldGateReport，engine/render3d/loading/WorldGate.ts）。
import { launchBrowser } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { pinRenderer, R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

/** 和 runtime-smoke 的觸控頁同一組條件（橫向、DPR 3、觸控：isMemoryConstrainedDevice 成立） */
const TOUCH_CONTEXT = { viewport: { width: 901, height: 633 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const QUERY = `?r3d=1&${R3D_EXTRAS_OFF}&mute&quality=0`;
/** 等開門的上限：閘門自己的逾時再多給一段（頁面載入、three 延後載入） */
const OPEN_WAIT_EXTRA_MS = 25000;
/** 開打後觀察多久（毫秒）：涵蓋開局出生淡入、第一批技能與衝刺 */
const BATTLE_MS = 15000;
/** 逾時開門的容許範圍：比 GATE_TIMEOUT_MS 早不得超過 EARLY、晚不得超過 LATE */
const TIMEOUT_EARLY_MS = 500;
const TIMEOUT_LATE_MS = 4000;
/** 404 與永遠不回都拿這一個檔（型錄裡的檔名之一） */
const VICTIM = 'skin_red_mage_male.glb';
/** 量測頁開門後多等多久再看有沒有開過展示局 */
const BENCH_SETTLE_MS = 3000;
/** 最重回放看多久；淘汰數最多佔烘焙數的比例（12-02 壞掉時 0.88，修好後 0） */
const CHURN_MS = 30000;
const CHURN_MAX_RATIO = 0.1;
/** 舊管線的單位精靈圖集放在哪（engine/renderers/units/SpriteAtlasStore 的 assets/units/<檔>） */
const UNIT_ATLAS_PATH = '/assets/units/';
/** 換場後等多久再看帳本（毫秒）：轉場動畫與新地形的第一批繪製 */
const SCENE_SETTLE_MS = 4000;

const failures = [];
const { server, port } = await startServer(3247);
const browser = await launchBrowser({ headed: false, unthrottled: false });

async function openPage(label, { query = QUERY, route = null } = {}) {
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const t = m.text();
        if (t.startsWith('Failed to load resource')) return;
        errors.push(t);
    });
    if (route) await page.route(`**/${VICTIM}`, route);
    await page.goto(pinRenderer(`http://localhost:${port}/${query}`), { waitUntil: 'domcontentloaded' });
    const consts = await page.evaluate(async () => {
        const m = await import('/constants/render3d.ts');
        return { gateTimeout: m.R3D_LOAD.GATE_TIMEOUT_MS, transient: m.R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES };
    });
    const opened = await page.waitForFunction(() => {
        const r = window.__R3D__?.load?.();
        return r && r.state === 'open' ? r : null;
    }, null, { timeout: consts.gateTimeout + OPEN_WAIT_EXTRA_MS, polling: 100 }).then((h) => h.jsonValue()).catch(() => null);
    if (!opened) failures.push(`${label}: gate never opened (load() = ${JSON.stringify(await page.evaluate(() => window.__R3D__?.load?.() ?? null))})`);
    return { ctx, page, errors, consts, report: opened };
}

// A 正常
{
    const { ctx, page, errors, consts, report } = await openPage('A normal');
    if (report) {
        console.log(`[load-check] A open: ${JSON.stringify(report)}`);
        if (report.required < 1) failures.push(`A: required ${report.required} (manifest empty?)`);
        if (report.ready !== report.required || report.failed !== 0 || report.timedOut) failures.push(`A: expected all ${report.required} ready, got ready ${report.ready} failed ${report.failed} timedOut ${report.timedOut}`);
        if (report.battleTimeAtOpen !== 0) failures.push(`A: battle clock ran before the gate opened (${report.battleTimeAtOpen})`);
        const overshoot = report.ledgerPeakAtOpen - report.ledgerResidentAtOpen;
        if (overshoot > consts.transient) failures.push(`A: loading peak − resident ${overshoot} B > one asset's transient ${consts.transient} B`);
        await page.waitForTimeout(BATTLE_MS);
        const after = await page.evaluate(() => ({ r: window.__R3D__.load(), late: window.__R3D__.lateProgramNames(), t: window.__TACTICAL_ENGINE__?.battleTime ?? -1 }));
        console.log(`[load-check] A after ${BATTLE_MS} ms: battleTime ${after.t.toFixed(1)} ${JSON.stringify(after.r)}`);
        if (!(after.t > 0)) failures.push(`A: the showcase battle did not advance after the gate opened (battleTime ${after.t})`);
        if (after.r.programsNow !== after.r.programsAtOpen) failures.push(`A: ${after.r.programsNow - after.r.programsAtOpen} shader program(s) compiled after the gate opened (warm-up missed them): ${after.late.join(', ')}`);
        if (after.r.requiredUploadsAfterOpen !== 0) failures.push(`A: ${after.r.requiredUploadsAfterOpen} required-asset upload(s) after the gate opened`);
    }
    if (errors.length) failures.push(`A: page errors: ${errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
}

// B 一個模型 404
{
    const { ctx, consts, report } = await openPage('B 404', { route: (r) => r.fulfill({ status: 404, body: '' }) });
    if (report) {
        console.log(`[load-check] B open: ${JSON.stringify(report)}`);
        if (report.failed !== 1 || report.timedOut) failures.push(`B: expected failed 1 without timeout, got failed ${report.failed} timedOut ${report.timedOut}`);
        if (report.waitedMs >= consts.gateTimeout) failures.push(`B: waited ${report.waitedMs} ms (a failed load should not hold the gate until the timeout)`);
    }
    await ctx.close();
}

// C 一個模型永遠不回
{
    const { ctx, consts, report } = await openPage('C hang', { route: () => {} });
    if (report) {
        console.log(`[load-check] C open: ${JSON.stringify(report)}`);
        if (!report.timedOut) failures.push('C: expected a timed-out open');
        if (report.waitedMs < consts.gateTimeout - TIMEOUT_EARLY_MS || report.waitedMs > consts.gateTimeout + TIMEOUT_LATE_MS) failures.push(`C: opened after ${report.waitedMs} ms (timeout ${consts.gateTimeout})`);
    }
    await ctx.close();
}

// E 新渲染器不抓單位精靈圖集（舊管線對照）
{
    const countAtlas = async (query) => {
        const ctx = await browser.newContext(TOUCH_CONTEXT);
        const page = await ctx.newPage();
        let n = 0;
        page.on('request', (r) => { if (new URL(r.url()).pathname.includes(UNIT_ATLAS_PATH)) n++; });
        await page.goto(pinRenderer(`http://localhost:${port}/${query}`), { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.__ASSETS_READY__ === true || window.__R3D__?.load?.()?.state === 'open', null, { timeout: 60000, polling: 100 }).catch(() => {});
        await page.waitForTimeout(BATTLE_MS);
        await ctx.close();
        return n;
    };
    const r3d = await countAtlas(QUERY);
    const old = await countAtlas('?mute&quality=0&lit=0');
    console.log(`[load-check] E: unit sprite atlas requests r3d ${r3d}, old pipeline ${old}`);
    if (old < 1) failures.push(`E: the old pipeline made no ${UNIT_ATLAS_PATH} requests (the filter would prove nothing)`);
    if (r3d !== 0) failures.push(`E: the new renderer fetched ${r3d} old unit sprite atlas file(s) it never draws`);
}

// F 換場先放後載
{
    const { ctx, page, consts, report } = await openPage('F scene change');
    if (report) {
        const res = await page.evaluate(async ({ SCENE_SETTLE_MS }) => {
            const e = window.__TACTICAL_ENGINE__;
            const before = window.__R3D__.ledger();
            const current = e.currentScene?.textureType;
            const next = ['VOID', 'FOREST', 'ICE', 'MAGMA', 'DESERT'].find((t) => t !== current);
            e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: 12, h: 10, layout: 'FLAT', sceneId: next, randomizeScene: false });
            await new Promise((r) => setTimeout(r, SCENE_SETTLE_MS));
            return { before, after: window.__R3D__.ledger(), from: current, to: e.currentScene?.textureType };
        }, { SCENE_SETTLE_MS });
        console.log(`[load-check] F: ${res.from} -> ${res.to} peak ${res.before.peak} -> ${res.after.peak}, resident ${res.before.resident} -> ${res.after.resident}`);
        if (res.from === res.to) failures.push(`F: the scene did not change (${res.from})`);
        const allowed = Math.max(res.before.peak, res.after.resident + consts.transient);
        if (res.after.peak > allowed) failures.push(`F: scene change peak ${res.after.peak} B > max(previous peak, resident after + one transient) ${allowed} B (old scene not released before the new one loaded)`);
    }
    await ctx.close();
}

// D 量測頁不先開展示局
{
    const { ctx, page, report } = await openPage('D bench', { query: '?r3d=1&mute&bench=auto' });
    if (report) {
        await page.waitForTimeout(BENCH_SETTLE_MS);
        const boot = await page.evaluate(() => ({ showcase: window.__BOOT_SHOWCASE__ === true, replay: Boolean(window.__TACTICAL_ENGINE__?.commands?.replay) }));
        console.log(`[load-check] D: ${JSON.stringify(boot)}`);
        if (boot.showcase) failures.push('D: the bench page started the showcase before the replay (two battles loaded)');
        if (!boot.replay) failures.push('D: the bench page is not playing its replay');
    }
    await ctx.close();
}

// G 最重回放：零件不反覆重烘、沒有 0×0 的圖上傳
{
    const ctx = await browser.newContext(TOUCH_CONTEXT);
    const page = await ctx.newPage();
    let emptyUploads = 0;
    page.on('console', (m) => { if (/no canvas|dimensions are not positive/.test(m.text())) emptyUploads++; });
    await page.goto(`http://localhost:${port}/?r3d=1&mute&bench=soak&benchSec=24`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(CHURN_MS);
    const s = await page.evaluate(async () => {
        const { vfxPartStore } = await import('/engine/renderers/vfxparts/VFXPartStore.ts');
        return { ...vfxPartStore.stats(), replay: Boolean(window.__TACTICAL_ENGINE__?.commands?.replay) };
    });
    console.log(`[load-check] G: ${JSON.stringify(s)} empty uploads ${emptyUploads}`);
    if (!s.replay || s.misses < 1) failures.push('G: the heaviest replay did not run');
    if (emptyUploads > 0) failures.push(`G: ${emptyUploads} zero-size canvas upload warning(s)`);
    if (s.evictions > s.misses * CHURN_MAX_RATIO) failures.push(`G: ${s.evictions} evictions for ${s.misses} bakes (parts push each other out)`);
    await ctx.close();
}

await browser.close();
server.close();
if (failures.length) {
    for (const f of failures) console.log(`FAIL: ${f}`);
    process.exit(1);
}
console.log('PASS: r3d load gate (manifest before battle, no shader compiles or required uploads after open, failed and hung loads still open, bench page loads once)');
