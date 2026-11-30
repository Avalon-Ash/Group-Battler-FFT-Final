/**
 * 新渲染器（?r3d=1，ADR 0037）的地形截圖：五個地形各一張、轉場中、崩塌中，外加兩個實跑檢查。
 *
 * 每個地形：固定種子重抽同尺寸的地圖、清空單位、鏡頭對到整個戰場，拍「合成畫面」與「只有 GL 畫布」各一張；
 * 在 GL 那張上取每格頂面中心的小塊量亮度（Rec.709，0～255；只取看得到整個頂面的格）。
 * 檢查（不過就退出碼 1）：
 *   1. 漂浮：戰鬥時間往前 FLOAT_STEP_S 秒再拍一張 GL，漂浮地形（VisualMath.isFloatingBiome）要有像素變動、其他地形要完全相同。
 *   2. 頁面沒有錯誤、新渲染器 active、穩態以畫布為來源的貼圖上傳 0 次。
 * 轉場與崩塌只拍圖給人看（最後一個地形上）：
 *   transition_in_<n>.png、transition_out_<n>.png：把 matchFlow.transition 暫時換成 IN／OUT，隔一段拍一張，當下的進度 T 記在 json。
 *   collapse.png：前排幾格放進 zones.collapsingTiles（不同的掉落深度）並從地圖移除。
 * 單位（最後做，在 UNIT_BIOME 上）：
 *   units_lineup.png、units_lineup_gl.png：兩個陣營各五個職業排兩排。檢查：十隻都畫了、每隻一個網格、
 *     戰鬥時間不動時連拍兩張完全相同、時間往前後畫面有變（動作由戰鬥時間導出）、穩態貼圖上傳 0（圖集在載入窗裡上傳）。
 *   units_battle.png：開打幾秒後的一張（只給人看）。
 *
 * 用法：node tools/ui-e2e/r3d-shots.mjs [--biome VOID ...] [--out r3d-shots] [--query '&k=v']
 * 輸出：tools/ui-e2e/out/<out>/<BIOME>.png、<BIOME>_gl.png、transition_*.png、collapse.png、r3d-shots.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchBrowser, START_TEXT } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const argv = process.argv.slice(2);
const argList = (name) => argv.flatMap((a, i) => (a === name && argv[i + 1] ? [argv[i + 1]] : []));
const out = join(here, 'out', argList('--out')[0] ?? 'r3d-shots');
mkdirSync(out, { recursive: true });
const extraQuery = argList('--query')[0] ?? '';

const ALL_BIOMES = ['VOID', 'FOREST', 'ICE', 'MAGMA', 'DESERT'];
const biomes = argList('--biome').length ? argList('--biome') : ALL_BIOMES;
const VIEWPORT = { width: 1600, height: 900 };
const MAP = { w: 12, h: 8 };
const SEED = 42;
/** 鏡頭把戰場放進畫面時四周留的比例 */
const FIT_MARGIN = 0.88;
/** 頂面亮度取樣：格心周圍的半邊長（像素） */
const LUMA_PATCH = 3;
const FLOAT_STEP_S = 1.0;
/** 轉場拍幾張、隔多久（毫秒） */
const TRANSITION_SHOTS = 3;
const TRANSITION_GAP_MS = 180;
/** 崩塌示意：這幾格的掉落深度（op.z，世界像素；−800 淡到 0） */
const COLLAPSE_Z = [-30, -120, -240, -400, -560, -700];
/** 單位：在哪個地形拍、每個陣營排哪幾個職業、等模型載完最多多久、鏡頭縮放、動作檢查往前幾秒、開打後多久拍 */
const UNIT_BIOME = 'FOREST';
const UNIT_ROLES = ['TANK', 'WARRIOR', 'RANGER', 'MAGE', 'SUPPORT'];
const UNITS_READY_MS = 20000;
const LINEUP_ZOOM = 2.4;
/** 排排站的鏡頭中心比腳底的平均位置高多少（世界像素；把人放在畫面中間，不是腳） */
const LINEUP_LIFT_PX = 20;
const UNIT_ANIM_STEP_S = 0.37;
const UNIT_BATTLE_MS = 3500;

const failures = [];
const { server, port } = await startServer(3231);
const browser = await launchBrowser({ headed: false, unthrottled: false });
const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) pageErrors.push(m.text()); });
/** 載入失敗的資源只記進報告（網址），不當錯誤：和 runtime-smoke 一樣只看 pageerror 與 console.error */
const badResponses = [];
page.on('response', (r) => { if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`); });

await page.goto(`http://localhost:${port}/?r3d=1&mute&quality=0${extraQuery}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 20000 }).catch(() => {});
await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
await page.getByText(START_TEXT).click();
await page.waitForTimeout(800);
const state = await page.evaluate(() => String(window.__R3D__?.state ?? 'missing'));
if (!state.startsWith('active')) failures.push(`r3d not active: ${state}`);

/** 換成指定地形的空戰場、鏡頭對到整個戰場；回傳每格頂面中心在畫面上的點 */
async function setBiome(biome) {
    return page.evaluate(async ({ biome, MAP, SEED, FIT_MARGIN }) => {
        const e = window.__TACTICAL_ENGINE__;
        (await import('/engine/math/rng.ts')).seedSetupStream(SEED);
        e.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
        e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: MAP.w, h: MAP.h, layout: 'FLAT', sceneId: biome, randomizeScene: false });
        e.bus.emit('UI_COMMAND', { type: 'CLEAR_BOARD', keepScene: true });
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        e.battleTime = 0;
        const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
        await frame(); await frame();
        const cache = e.renderer.tactical.gridCache;
        cache.ensure(e);
        const tiles = cache.tileList;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const t of tiles) {
            minX = Math.min(minX, t.px); maxX = Math.max(maxX, t.px);
            minY = Math.min(minY, t.py - t.h); maxY = Math.max(maxY, t.py);
        }
        const main = document.querySelector('canvas');
        const rect = main.getBoundingClientRect();
        const pad = 96;
        const zoom = Math.min(rect.width / (maxX - minX + pad * 2), rect.height / (maxY - minY + pad * 3)) * FIT_MARGIN;
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: (minX + maxX) / 2, y: (minY + maxY) / 2 + pad / 2, zoom });
        await frame(); await frame(); await frame();
        const cam = e.renderer.camera;
        const tops = tiles.map((t) => ({
            q: t.q, r: t.r, h: t.h,
            x: rect.left + (t.px - cam.x) * cam.zoom + rect.width / 2,
            y: rect.top + (t.py - t.h - cam.y) * cam.zoom + rect.height / 2,
        }));
        // 這個地形會不會漂浮問 SSOT，不在工具裡另列一份
        const floating = (await import('/engine/math/VisualMath.ts')).VisualMath.isFloatingBiome(e.currentScene.textureType);
        return { scene: e.currentScene.id, texture: e.currentScene.textureType, tiles: tiles.length, zoom: cam.zoom, tops, floating };
    }, { biome, MAP, SEED, FIT_MARGIN });
}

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

/** 每格頂面中心的小塊平均亮度；只算整塊都在畫面裡的 */
async function topLuma(buf, tops) {
    const { data, info } = await raw(buf);
    const values = [];
    for (const t of tops) {
        const cx = Math.round(t.x), cy = Math.round(t.y);
        if (cx - LUMA_PATCH < 0 || cy - LUMA_PATCH < 0 || cx + LUMA_PATCH >= info.width || cy + LUMA_PATCH >= info.height) continue;
        let sum = 0, n = 0;
        for (let y = cy - LUMA_PATCH; y <= cy + LUMA_PATCH; y++) for (let x = cx - LUMA_PATCH; x <= cx + LUMA_PATCH; x++) {
            const i = (y * info.width + x) * 3;
            sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            n++;
        }
        values.push(sum / n);
    }
    values.sort((a, b) => a - b);
    const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const round = (v) => Math.round(v * 10) / 10;
    return { tiles: values.length, mean: round(mean), min: round(values[0] ?? 0), max: round(values[values.length - 1] ?? 0) };
}

async function changedPixels(a, b) {
    const [ra, rb] = await Promise.all([raw(a), raw(b)]);
    let n = 0;
    for (let i = 0; i < ra.data.length; i += 3) {
        if (ra.data[i] !== rb.data[i] || ra.data[i + 1] !== rb.data[i + 1] || ra.data[i + 2] !== rb.data[i + 2]) n++;
    }
    return n;
}

const report = { state, viewport: VIEWPORT, biomes: {}, transition: {} };
// 地形的檢查只看地塊：畫家橋那一層（障礙物、格線標示，有些會隨時間動）先關掉，拍單位前再打開
await page.evaluate(() => window.__R3D__.setBridgeVisible(false));
for (const biome of biomes) {
    const info = await setBiome(biome);
    if (info.texture !== biome) failures.push(`${biome}: scene is ${info.texture}`);
    // 等外觀內插走完（BiomeLook），拍到的才是這個地形的樣子
    await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, biome, { timeout: 5000 })
        .catch(() => failures.push(`${biome}: look did not settle`));
    await page.waitForTimeout(100);
    await page.screenshot({ path: join(out, `${biome}.png`) });
    const gl = await shotGl(join(out, `${biome}_gl.png`));
    const luma = await topLuma(gl, info.tops);
    // 漂浮：只把戰鬥時間往前推（編輯模式下它不會自己走），其他都不動
    await page.evaluate((dt) => { window.__TACTICAL_ENGINE__.battleTime += dt; }, FLOAT_STEP_S);
    await page.waitForTimeout(120);
    const later = await shotGl(null);
    const moved = await changedPixels(gl, later);
    if (info.floating && moved === 0) failures.push(`${biome}: floating biome did not move in ${FLOAT_STEP_S}s`);
    if (!info.floating && moved !== 0) failures.push(`${biome}: static biome changed ${moved} px with nothing moving`);
    const r3d = await page.evaluate(() => window.__R3D__.info());
    if (r3d.tiles !== info.tiles) failures.push(`${biome}: drew ${r3d.tiles} tile columns, map has ${info.tiles}`);
    report.biomes[biome] = { tiles: info.tiles, zoom: Math.round(info.zoom * 1000) / 1000, topLuma: luma, floatChangedPx: moved, calls: r3d.calls, triangles: r3d.triangles };
    console.log(`[r3d-shots] ${biome}: tiles ${info.tiles} zoom ${info.zoom.toFixed(3)} top luma mean ${luma.mean} (min ${luma.min} max ${luma.max}, ${luma.tiles} tiles) float moved ${moved} px, calls ${r3d.calls}`);
}

// 轉場：暫時蓋掉 matchFlow.transition（渲染器每幀讀它），拍完還原
for (const phase of ['OUT', 'IN']) {
    await page.evaluate((phase) => {
        Object.defineProperty(window.__TACTICAL_ENGINE__.matchFlow, 'transition', { configurable: true, get: () => phase });
    }, phase);
    for (let i = 0; i < TRANSITION_SHOTS; i++) {
        await page.waitForTimeout(TRANSITION_GAP_MS);
        const t = await page.evaluate(() => window.__TACTICAL_ENGINE__.renderer.pipeline.transitionT);
        const name = `transition_${phase.toLowerCase()}_${i}.png`;
        await page.screenshot({ path: join(out, name) });
        report.transition[name] = Math.round(t * 100) / 100;
    }
}
await page.evaluate(() => { delete window.__TACTICAL_ENGINE__.matchFlow.transition; });
await page.waitForTimeout(1800);

// 崩塌：畫面最前排（py 最大）的幾格，各給一個掉落深度
const collapsed = await page.evaluate((zs) => {
    const e = window.__TACTICAL_ENGINE__;
    const tiles = [...e.renderer.tactical.gridCache.tileList].sort((a, b) => b.py - a.py || a.px - b.px).slice(0, zs.length);
    tiles.forEach((t, i) => {
        e.zones.collapsingTiles.set(t.key, { z: zs[i], speed: 0, q: t.q, r: t.r, h: t.h });
        e.map.removeTile(t.q, t.r);
    });
    e.mapVersion++;
    return tiles.length;
}, COLLAPSE_Z);
await page.waitForTimeout(200);
await page.screenshot({ path: join(out, 'collapse.png') });
report.collapse = { tiles: collapsed, z: COLLAPSE_Z };

await page.evaluate(() => window.__R3D__.setBridgeVisible(true));
// 單位（開案書 §5.1 第 3 步）：兩個陣營各五個職業排兩排拍一張；再開打幾秒拍一張
await page.evaluate(() => window.__TACTICAL_ENGINE__.zones.collapsingTiles.clear());
await setBiome(UNIT_BIOME);
const lineup = await page.evaluate(async ({ ROLES, UNITS_READY_MS, LINEUP_LIFT_PX }) => {
    const e = window.__TACTICAL_ENGINE__;
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const tiles = e.renderer.tactical.gridCache.tileList;
    const cx = tiles.reduce((s, t) => s + t.px, 0) / tiles.length;
    const cy = tiles.reduce((s, t) => s + t.py, 0) / tiles.length;
    // 離戰場中心最近、放得了單位的十格（有障礙物的格 PLACE_AGENT 會略過）：畫面上方的五格藍、下方的五格紅，各由左到右排職業
    const near = tiles.filter((t) => !e.hasObstacle(t.q, t.r))
        .sort((p, q) => Math.hypot(p.px - cx, (p.py - cy) * 2) - Math.hypot(q.px - cx, (q.py - cy) * 2))
        .slice(0, ROLES.length * 2)
        .sort((p, q) => p.py - q.py);
    const placed = [];
    [near.slice(0, ROLES.length), near.slice(ROLES.length)].forEach((cells, team) => {
        cells.sort((p, q) => p.px - q.px).forEach((t, i) => {
            e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team, q: t.q, r: t.r, role: ROLES[i], bodyType: 'MALE' });
            placed.push({ px: t.px, py: t.py - t.h });
        });
    });
    const t0 = performance.now();
    for (;;) {
        await frame();
        const u = window.__R3D__.info().units;
        if (u && u.pending === 0 && u.drawn === placed.length) break;
        if (performance.now() - t0 > UNITS_READY_MS) break;
    }
    const mx = placed.reduce((s, p) => s + p.px, 0) / placed.length;
    const my = placed.reduce((s, p) => s + p.py, 0) / placed.length;
    return { placed: placed.length, agents: e.agents.length, focus: { x: mx, y: my - LINEUP_LIFT_PX }, units: window.__R3D__.info().units ?? null, calls: window.__R3D__.info().calls };
}, { ROLES: UNIT_ROLES, UNITS_READY_MS, LINEUP_LIFT_PX });
// 換地形的外觀內插走完才拍（不然「時間不動畫面就不動」那一項量到的是外觀在變）
await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, UNIT_BIOME, { timeout: 5000 })
    .catch(() => failures.push('units: biome look did not settle'));
const snapToLineup = () => page.evaluate(({ focus, zoom }) => {
    window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: focus.x, y: focus.y, zoom });
}, { focus: lineup.focus, zoom: LINEUP_ZOOM });
await page.waitForTimeout(600);
await snapToLineup();
await page.waitForTimeout(200);
await page.screenshot({ path: join(out, 'units_lineup.png') });
const stillA = await shotGl(join(out, 'units_lineup_gl.png'));
const stillB = await shotGl();
// 動作由戰鬥時間導出：時間不動畫面就不動，時間往前模型就換姿勢
const frozen = await changedPixels(stillA, stillB);
await page.evaluate((dt) => { window.__TACTICAL_ENGINE__.battleTime += dt; }, UNIT_ANIM_STEP_S);
await page.waitForTimeout(120);
const stepped = await changedPixels(stillA, await shotGl());
report.units = { lineup, frozenChangedPx: frozen, steppedChangedPx: stepped };
console.log(`[r3d-shots] units lineup: placed ${lineup.placed}, ${JSON.stringify(lineup.units)}, calls ${lineup.calls}, paused changed ${frozen} px, +${UNIT_ANIM_STEP_S}s changed ${stepped} px`);
const lu = lineup.units;
if (!lu) failures.push('units: probe has no units block');
else {
    if (lu.drawn !== lineup.placed || lu.pending !== 0 || lu.failed !== 0) failures.push(`units lineup: drawn ${lu.drawn}/${lineup.placed}, pending ${lu.pending}, failed ${lu.failed}`);
    if (lu.meshesPerUnit !== 1 || lu.keptParts !== 0) failures.push(`units lineup: meshesPerUnit ${lu.meshesPerUnit}, keptParts ${lu.keptParts}`);
}
if (frozen !== 0) failures.push(`units: ${frozen} px changed while battle time stood still (animation is not derived from battle time)`);
if (!(stepped > 0)) failures.push('units: nothing changed after battle time advanced (models are not animating)');

// 開打幾秒：走路、攻擊、受擊、倒下混在一起的一張
await page.evaluate(() => window.__TACTICAL_ENGINE__.play());
await page.waitForTimeout(UNIT_BATTLE_MS);
await snapToLineup();
await page.waitForTimeout(120);
await page.screenshot({ path: join(out, 'units_battle.png') });
report.units.battle = await page.evaluate(() => ({ units: window.__R3D__.info().units ?? null, battleTime: window.__TACTICAL_ENGINE__.battleTime }));
await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'STOP_GAME' }));

const end = await page.evaluate(() => window.__R3D__.info());
report.uploads = end.uploads;
if (end.uploads.steady !== 0) failures.push(`steady uploads ${end.uploads.steady} (unit atlases must upload inside a load window)`);
if (end.uploads.steadyCanvas !== 0) failures.push(`steady canvas uploads ${end.uploads.steadyCanvas}`);
if (pageErrors.length) failures.push(`page errors: ${pageErrors.slice(0, 3).join(' | ')}`);
report.badResponses = badResponses;
report.failures = failures;
writeFileSync(join(out, 'r3d-shots.json'), JSON.stringify(report, null, 2));
await browser.close();
await server.close();
console.log(failures.length ? `FAIL: ${failures.join('; ')}` : `PASS: r3d shots -> ${out}`);
process.exit(failures.length ? 1 : 0);
