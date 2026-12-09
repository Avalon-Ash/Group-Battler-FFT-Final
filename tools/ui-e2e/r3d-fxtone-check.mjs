/**
 * 新渲染器（?r3d=1）特效亮部保色相的驗收（開案書 fx-tone §6 第 1～3 項，在文件分支的 render-arch 計畫底下；npm run r3d:fxtone-check）。
 *
 * 情境：手機條件（PHONE_CONTEXT_OPTIONS）、回放 REPLAY、地形 SCENE、走到 TICK 後暫停（timeScale 0）、鏡頭固定在原點 ZOOM。
 * 開與關都在同一頁、暫停後的同一幀用 window.__R3D__.setFxTone 切換再截圖，不重新載入。
 *
 * 前提（任何一條不成立＝這支檢查本身無效，獨立報紅，不算在保色相頭上）：
 *   P1 探針 setFxTone／fxTone／fxBlendRuns 存在，fxTone 讀得回設定的值，預設值＝畫面選項正本表 DISPLAY_OPTIONS.fxTone.default；
 *      網址帶 FXTONE_OFF_QUERY 的那一頁（最重回放）一開始讀到 false。
 *   P2 凍結幀同狀態連拍兩張（只拍 GL 畫布）：不藏橋的差異像素 ≤ STABLE.MAX_PX 且最大通道差 ≤ STABLE.MAX_DELTA
 *      （GL 畫布偶爾在兩個畫面間來回，量到 26 px、最大差 1；第 2 項比的是平均值，主席 2026-12-04 定這個容許量）；
 *      藏橋的必須逐像素差 0（第 1 項不放寬）。
 *   P3 藏橋 ≠ 不藏橋（差異像素 > 0）；橋藏了再開、開關切回原狀後，和最初那張的差也在 P2 的容許量內。
 *   P4 凍結幀的中央框裡有單位；當幀含加法或 screen 的段數 ≥ 1；光暈遮罩不是空的。
 *   P5 2D 兩趟與 3D 停在同一個 tick；2D 的打光通道真的在跑（window.__LIGHTING__ 以 active 開頭）。
 *   P6 顯示卡字串讀得到，而且不是內顯。
 *
 * 第 1 項 沒有特效的像素位元相同：藏掉橋（setBridgeVisible(false)），只拍 GL 畫布，開對關逐像素差 0。
 * 第 2 項 沙漠中央框（3D 的開與關只拍 GL 畫布：疊層吃真實時間、和這一包無關；2D 參考拍它自己的合成畫面）：
 *   中央框＝畫面中心左右各 CENTER.HALF_W × 寬、上下各 CENTER.HALF_H × 高（舊探針 board6 選「中央單位」用的同一個範圍）。
 *   光暈像素＝中央框裡，同一幀「不藏橋（關）」比「藏橋（關）」亮度多 HALO.MIN_LUMA_GAIN 以上、而且最大通道 ≥ HALO.MIN_VALUE × 255 的像素；
 *     這個遮罩固定套在 3D 開、3D 關、2D 三張上。彩度＝HSV 的 S（(max − min) ÷ max）在遮罩上的平均。
 *   過關：光暈彩度 開 > 關；彩度對 2D 的距離縮短量（|關 − 2D| − |開 − 2D|）≥ SAT_GAIN_MIN。
 *   近白比例（中央框裡三通道都 > NEAR_WHITE × 255）只印不判：等載入開門後 3D 的近白本來就比 2D 少。
 *   2D 參考：網址明寫 lit=1，同回放同刻同鏡頭，載入兩次取平均（兩次的差只印）。
 * 第 3 項 多出的繪製有結構上限：同一幀 calls(開) − calls(關) ≤ fxBlendRuns()；GL 的 framebuffer、renderbuffer
 *   存活數開＝關（暫存張數不變；貼圖存活數含橋的來源圖快取，會隨時間變，只印不判）。另跑最重回放 HEAVY.REPLAY：每幀記 fxBlendRuns，每 HEAVY.PAUSE_EVERY_MS 暫停一次量開對關的
 *   繪製差，印出最大值與平均；任何一個暫停點超過上限就紅。
 *
 * 任何一項或前提不過＝退出碼 1；數字表一定印。輸出圖與 JSON：tools/ui-e2e/out/r3d-fxtone/。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { startServer } from './lib/coord-probes.mjs';
import { getEnvInfo } from './lib/perf-common.mjs';
import { PHONE_CONTEXT_OPTIONS, phoneGpuLaunchArgs } from './lib/phone-device.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, 'out', 'r3d-fxtone');
mkdirSync(out, { recursive: true });

const PORT = 3253;
const REPLAY = 'bench-20.json';
const SCENE = 'DESERT';
const TICK = 420;
const ZOOM = 0.62;
/** 3D 釘 light=0、2D 釘 r3d=0：這支檢查定在階段 3（預設 3D＋低環境光，ADR 0049）之前的條件 */
const QUERY_3D = `?r3d=1&light=0&tonecurve=0&${R3D_EXTRAS_OFF}&quality=0&mute`;
const QUERY_2D = '?r3d=0&quality=0&mute&lit=1';
/** 關保色相的網址旗標；頁面裡會和 DISPLAY_OPTIONS.fxTone 的 query／off 對一次，不一致就紅 */
const FXTONE_OFF_QUERY = 'fxtone=0';
const READY_MS = 60000;
/** 走到 TICK 最多等幾幀；暫停後再等幾幀讓鏡頭與外觀內插停住 */
const RUN_FRAMES_MAX = 4000;
const SETTLE_FRAMES = 90;
/** 切換開關後等幾幀再拍 */
const TOGGLE_FRAMES = 4;
/** 同狀態連拍兩張的間隔，以及不藏橋時容許的差（主席 2026-12-04：量到 GL 畫布偶發 26 px、最大差 1 的來回） */
const STABLE = { GAP_MS: 150, MAX_PX: 100, MAX_DELTA: 1 };
const CENTER = { HALF_W: 0.22, HALF_H: 0.18 };
const NEAR_WHITE = 0.9;
/**
 * 彩度對 2D 的距離至少要縮短這麼多（主席 2026-12-04）：＝同刻不同載入的 3D 光暈彩度全距
 * （P0 四趟量到 0.3305～0.3618，差 0.0313），取代原本的 2D 重拍差（0.0001～0.0023，比 3D 自己的載入差小）。
 */
const SAT_GAIN_MIN = 0.03;
const HALO = { MIN_LUMA_GAIN: 16, MIN_VALUE: 0.6 };
/** 2D 與 3D 的顯示卡字串裡出現這些＝落在內顯 */
const IGPU_RE = /amd|radeon/i;
const HEAVY = { REPLAY: 'bench-40-ult.json', RUN_MS: 30000, PAUSE_EVERY_MS: 3000 };
const HIDE_DOM_CSS = 'button,header,nav,[id*=hud],[id*=toolbar]{visibility:hidden!important}';

const failures = [];
const premise = (msg) => failures.push(`PREMISE: ${msg}`);
const round = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

const { server, port } = await startServer(PORT);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: phoneGpuLaunchArgs('high') });
console.log(`[fxtone] started: node pid ${process.pid} (vite server and browser are its children; both closed at the end)`);

/** 開一頁；GL 資源存活數由 init script 記在 window.__GL_LIVE__ */
async function openPage(label, query) {
    const ctx = await browser.newContext(PHONE_CONTEXT_OPTIONS);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
    await page.addInitScript(() => {
        const live = { texture: 0, framebuffer: 0, renderbuffer: 0 };
        window.__GL_LIVE__ = live;
        const proto = WebGL2RenderingContext.prototype;
        for (const [kind, name] of [['texture', 'Texture'], ['framebuffer', 'Framebuffer'], ['renderbuffer', 'Renderbuffer']]) {
            const create = proto[`create${name}`];
            const del = proto[`delete${name}`];
            proto[`create${name}`] = function () { live[kind]++; return create.call(this); };
            proto[`delete${name}`] = function (obj) { if (obj) live[kind]--; return del.call(this, obj); };
        }
    });
    await page.goto(`http://127.0.0.1:${port}/${query}`);
    const is3d = query.includes('r3d=1');
    // 3D 要等世界閘門開了（展示局這時才開打）再換成回放，否則回放的開局會被晚到的展示局動到
    await page.waitForFunction((r3d) => !!window.__TACTICAL_ENGINE__ && window.__ASSETS_READY__ === true
        && (!r3d || (String(window.__R3D__?.state ?? '').startsWith('active') && window.__R3D__.load?.()?.state === 'open')), is3d, { timeout: READY_MS });
    await page.addStyleTag({ content: HIDE_DOM_CSS });
    return { ctx, page, errors, label, is3d };
}

/** 開始回放（關導播、固定地形與鏡頭）；不等 */
async function startReplayAt(page, replay, scene) {
    await page.evaluate(async ({ replay, scene, ZOOM }) => {
        const e = window.__TACTICAL_ENGINE__;
        const { fetchPublicReplay } = await import('/engine/presentation/ReplayIO.ts');
        const { startReplay } = await import('/engine/core/Replay.ts');
        const { SCENE_DB } = await import('/data/scenes.ts');
        const f = await fetchPublicReplay(replay);
        e.matchFlow?.setShowcase(false);
        e.state.time.timeScale = 1; e.state.time.targetTimeScale = 1;
        startReplay(e, f.file);
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        const want = SCENE_DB.find((x) => x.textureType === scene);
        if (!want) throw new Error(`scene ${scene} not in SCENE_DB`);
        e.currentScene = want;
        window.__fxtoneHoldCamera = () => { const c = e.renderer.camera; c.targetZoom = c.zoom = ZOOM; c.x = c.targetX = 0; c.y = c.targetY = 0; };
    }, { replay, scene, ZOOM });
}

/** 走到 TICK 後暫停，等畫面停住；回傳當下的狀態 */
async function freeze(page) {
    return page.evaluate(async ({ TICK, RUN_FRAMES_MAX, SETTLE_FRAMES }) => {
        const e = window.__TACTICAL_ENGINE__;
        const raf = () => new Promise((r) => requestAnimationFrame(r));
        let n = 0;
        while (e.state.time.tick < TICK && n++ < RUN_FRAMES_MAX) { await raf(); window.__fxtoneHoldCamera(); }
        e.state.time.timeScale = 0; e.state.time.targetTimeScale = 0;
        for (let k = 0; k < SETTLE_FRAMES; k++) { await raf(); window.__fxtoneHoldCamera(); }
        const r3d = window.__R3D__;
        const info = r3d?.info?.() ?? null;
        return {
            tick: e.state.time.tick, scene: e.currentScene.textureType, agents: e.agents.filter((a) => a.hp > 0).length,
            sw: e.screenW, sh: e.screenH,
            lighting: String(window.__LIGHTING__ ?? ''),
            r3d: info ? { state: String(r3d.state), lookBlend: info.lookBlend, pending: info.units.pending, drawn: info.units.drawn, unitPoints: r3d.unitPoints() } : null,
        };
    }, { TICK, RUN_FRAMES_MAX, SETTLE_FRAMES });
}

const frames = (page, n) => page.evaluate(async (n) => { for (let k = 0; k < n; k++) await new Promise((r) => requestAnimationFrame(r)); }, n);
const raw = async (buf) => { const r = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: r.data, w: r.info.width, h: r.info.height }; };

/** 只留 GL 畫布再截圖 */
async function shotGl(page) {
    await page.evaluate(() => {
        // 主畫布已經有 2D context，對它要 webgl2 會回 null；有 webgl2 的那一張就是新渲染器的畫布
        const gl = [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2'));
        if (!gl) throw new Error('GL canvas not found');
        gl.setAttribute('data-fxtone-gl', '');
        const hide = document.createElement('style');
        hide.id = 'fxtone-gl-only';
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-fxtone-gl] { visibility: visible !important; }';
        document.head.appendChild(hide);
    });
    await frames(page, 2);
    const buf = await page.screenshot();
    await page.evaluate(() => document.getElementById('fxtone-gl-only')?.remove());
    return buf;
}

/** 差異像素數（任一通道不同就算）與最大通道差 */
function diffStats(a, b) {
    if (a.w !== b.w || a.h !== b.h) return { px: a.w * a.h, max: 255 };
    let px = 0, max = 0;
    for (let i = 0; i < a.data.length; i += 3) {
        const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
        if (d === 0) continue;
        px++;
        if (d > max) max = d;
    }
    return { px, max };
}

/** 切換後等幾幀，同狀態連拍兩張；回傳第二張與這一對的差 */
async function pairShot(page, kind, name) {
    await frames(page, TOGGLE_FRAMES);
    const take = () => (kind === 'gl' ? shotGl(page) : page.screenshot());
    const first = await raw(await take());
    await page.waitForTimeout(STABLE.GAP_MS);
    const buf = await take();
    const img = await raw(buf);
    writeFileSync(join(out, `${name}.png`), buf);
    return { img, aa: diffStats(first, img) };
}

function centerBox(img) {
    return {
        x0: Math.round(img.w * (0.5 - CENTER.HALF_W)), x1: Math.round(img.w * (0.5 + CENTER.HALF_W)),
        y0: Math.round(img.h * (0.5 - CENTER.HALF_H)), y1: Math.round(img.h * (0.5 + CENTER.HALF_H)),
    };
}
const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

/** 光暈遮罩：中央框裡 lit 比 base 亮 MIN_LUMA_GAIN 以上、而且 lit 的最大通道 ≥ MIN_VALUE */
function haloMask(lit, base) {
    const box = centerBox(lit);
    const idx = [];
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
        const i = (y * lit.w + x) * 3;
        if (luma(lit.data, i) - luma(base.data, i) < HALO.MIN_LUMA_GAIN) continue;
        if (Math.max(lit.data[i], lit.data[i + 1], lit.data[i + 2]) < HALO.MIN_VALUE * 255) continue;
        idx.push(i);
    }
    return idx;
}

/** 中央框的近白比例、平均亮度，與遮罩上的平均彩度 */
function measure(img, mask) {
    const box = centerBox(img);
    let white = 0, total = 0, lum = 0;
    const cut = NEAR_WHITE * 255;
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
        const i = (y * img.w + x) * 3;
        total++;
        lum += luma(img.data, i);
        if (img.data[i] > cut && img.data[i + 1] > cut && img.data[i + 2] > cut) white++;
    }
    let sat = 0;
    for (const i of mask) {
        const mx = Math.max(img.data[i], img.data[i + 1], img.data[i + 2]);
        const mn = Math.min(img.data[i], img.data[i + 1], img.data[i + 2]);
        sat += mx > 0 ? (mx - mn) / mx : 0;
    }
    return { nearWhitePx: white, nearWhite: white / total, haloSat: mask.length ? sat / mask.length : NaN, luma: lum / total };
}

const report = { replay: REPLAY, scene: SCENE, tick: TICK, zoom: ZOOM, center: CENTER, nearWhite: NEAR_WHITE, halo: HALO };

try {
    // ───── 3D：凍結幀 ─────
    const p3 = await openPage('3d', QUERY_3D);
    await startReplayAt(p3.page, REPLAY, SCENE);
    const st3 = await freeze(p3.page);
    const gpu3 = st3.r3d?.state ?? '';
    console.log(`[fxtone] 3D UNMASKED_RENDERER_WEBGL: ${gpu3}`);
    console.log(`[fxtone] 3D frozen: scene ${st3.scene} tick ${st3.tick} alive ${st3.agents} drawn ${st3.r3d?.drawn} pending ${st3.r3d?.pending} lookBlend ${st3.r3d?.lookBlend}`);
    if (!gpu3.startsWith('active') || !gpu3.includes('|')) premise(`3D GPU string missing (${gpu3})`);
    if (IGPU_RE.test(gpu3)) premise(`3D ran on the integrated GPU (${gpu3})`);
    if (st3.scene !== SCENE) premise(`3D scene is ${st3.scene}, wanted ${SCENE}`);
    if (st3.r3d?.lookBlend !== 1 || st3.r3d?.pending !== 0) premise(`3D frame not settled (lookBlend ${st3.r3d?.lookBlend}, pending ${st3.r3d?.pending})`);
    const centerUnits = (st3.r3d?.unitPoints ?? []).filter((u) => Math.abs(u.x - st3.sw / 2) < CENTER.HALF_W * st3.sw && Math.abs(u.y - st3.sh / 2) < CENTER.HALF_H * st3.sh).length;
    if (centerUnits < 1) premise(`no unit inside the centre box of the frozen frame (${centerUnits})`);

    const probe = await p3.page.evaluate(async () => {
        const r = window.__R3D__;
        const { DISPLAY_OPTIONS } = await import('/constants/displayOptions.ts');
        const opt = DISPLAY_OPTIONS.fxTone;
        const has = typeof r.setFxTone === 'function' && typeof r.fxBlendRuns === 'function';
        if (!has) return { has, defaultOn: opt.default };
        const initial = r.fxTone;
        r.setFxTone(false); const afterOff = r.fxTone;
        r.setFxTone(true); const afterOn = r.fxTone;
        return { has, defaultOn: opt.default, initial, afterOff, afterOn, queryKey: opt.query };
    });
    console.log(`[fxtone] probe: ${JSON.stringify(probe)}`);
    if (!probe.has) premise('probe setFxTone / fxBlendRuns missing on window.__R3D__');
    else if (probe.initial !== probe.defaultOn || probe.afterOff !== false || probe.afterOn !== true) premise(`probe fxTone does not read back (${JSON.stringify(probe)})`);

    if (probe.has) {
        const set = (on, bridge) => p3.page.evaluate(({ on, bridge }) => { window.__R3D__.setFxTone(on); window.__R3D__.setBridgeVisible(bridge); }, { on, bridge });
        const stats = () => p3.page.evaluate(() => ({ calls: window.__R3D__.info().calls, fxRuns: window.__R3D__.fxBlendRuns(), runs: window.__R3D__.info().bridge.runs, live: { ...window.__GL_LIVE__ } }));

        // P2／P3 與第 3 項（同一幀；全部只拍 GL 畫布）
        await set(true, true);
        const glOn = await pairShot(p3.page, 'gl', '3d_gl_on');
        const sOn = await stats();
        await set(false, true);
        const glOff = await pairShot(p3.page, 'gl', '3d_gl_off');
        const sOff = await stats();
        await set(true, false);
        const glHidOn = await pairShot(p3.page, 'gl', '3d_gl_nobridge_on');
        await set(false, false);
        const glHidOff = await pairShot(p3.page, 'gl', '3d_gl_nobridge_off');
        await set(true, true);
        const glBack = await pairShot(p3.page, 'gl', '3d_gl_on_again');

        const within = (d) => d.px <= STABLE.MAX_PX && d.max <= STABLE.MAX_DELTA;
        const shown = { glOn: glOn.aa, glOff: glOff.aa, glBack: glBack.aa, backVsFirst: diffStats(glOn.img, glBack.img) };
        const hidden = { glHidOn: glHidOn.aa, glHidOff: glHidOff.aa };
        const hiddenDiff = diffStats(glOn.img, glHidOn.img).px;
        console.log(`[fxtone] same-state pairs, bridge shown (want px <= ${STABLE.MAX_PX}, max <= ${STABLE.MAX_DELTA}): ${JSON.stringify(shown)}`);
        console.log(`[fxtone] same-state pairs, bridge hidden (want 0): ${JSON.stringify(hidden)}`);
        console.log(`[fxtone] bridge shown vs hidden: ${hiddenDiff} px differ`);
        for (const [k, v] of Object.entries(shown)) if (!within(v)) premise(`frozen frame is not stable with the bridge shown: ${k} differs by ${v.px} px, max ${v.max}`);
        for (const [k, v] of Object.entries(hidden)) if (v.px !== 0) premise(`frozen frame is not stable with the bridge hidden: ${k} differs by ${v.px} px, max ${v.max}`);
        if (!(hiddenDiff > 0)) premise('hiding the bridge changed no pixel (the hide or the pixel read does nothing)');
        if (!(sOn.fxRuns >= 1)) premise(`frozen frame has no additive or screen run (fxBlendRuns ${sOn.fxRuns} of ${sOn.runs} runs)`);

        // 第 1 項
        const item1 = diffStats(glHidOn.img, glHidOff.img).px;
        report.item1 = { diffPx: item1, total: glHidOn.img.w * glHidOn.img.h };
        if (item1 !== 0) failures.push(`ITEM 1: ${item1} px differ between fxtone on and off with the bridge hidden (0 wanted)`);

        // 第 3 項（同一幀）
        const extra = sOn.calls - sOff.calls;
        const sameLive = sOn.live.framebuffer === sOff.live.framebuffer && sOn.live.renderbuffer === sOff.live.renderbuffer;
        report.item3 = { callsOn: sOn.calls, callsOff: sOff.calls, extra, fxBlendRuns: sOn.fxRuns, runs: sOn.runs, liveOn: sOn.live, liveOff: sOff.live };
        if (extra > sOn.fxRuns) failures.push(`ITEM 3: ${extra} extra draw calls with fxtone on > ${sOn.fxRuns} additive/screen runs`);
        if (!sameLive) failures.push(`ITEM 3: live framebuffers / renderbuffers differ on ${JSON.stringify(sOn.live)} vs off ${JSON.stringify(sOff.live)}`);

        // 第 2 項：3D 的數字
        const mask = haloMask(glOff.img, glHidOff.img);
        if (mask.length < 1) premise('halo mask is empty (no pixel in the centre box is brightened by the bridge)');
        report.item2 = { maskPx: mask.length, centerUnits, on: measure(glOn.img, mask), off: measure(glOff.img, mask) };
        report.item2.mask = mask;
        report.item2.size = { w: glOff.img.w, h: glOff.img.h };
    }
    if (p3.errors.length) failures.push(`3D page errors: ${p3.errors.slice(0, 3).join(' | ')}`);
    await p3.ctx.close();

    // ───── 2D 參考（lit=1，兩次載入）─────
    const ref = [];
    for (const tag of ['a', 'b']) {
        const p2 = await openPage(`2d_${tag}`, QUERY_2D);
        const env = await getEnvInfo(p2.page, true);
        await startReplayAt(p2.page, REPLAY, SCENE);
        const st2 = await freeze(p2.page);
        console.log(`[fxtone] 2D ${tag} UNMASKED_RENDERER_WEBGL: ${env.gpu}; lighting: ${st2.lighting}; scene ${st2.scene} tick ${st2.tick} alive ${st2.agents}`);
        if (!env.gpu || !/\(/.test(env.gpu)) premise(`2D ${tag} GPU string missing (${env.gpu})`);
        if (IGPU_RE.test(env.gpu)) premise(`2D ${tag} ran on the integrated GPU (${env.gpu})`);
        if (!st2.lighting.startsWith('active')) premise(`2D ${tag}: lighting pass not active (${st2.lighting})`);
        if (st2.tick !== st3.tick) premise(`2D ${tag} froze at tick ${st2.tick}, 3D at ${st3.tick}`);
        if (st2.agents !== st3.agents) premise(`2D ${tag} has ${st2.agents} units alive, 3D ${st3.agents}`);
        const shot = await pairShot(p2.page, 'full', `2d_${tag}`);
        console.log(`[fxtone] 2D ${tag} same-state pair: ${shot.aa.px} px, max ${shot.aa.max} (reported only)`);
        const mask = report.item2?.mask ?? [];
        const size = report.item2?.size;
        if (size && (size.w !== shot.img.w || size.h !== shot.img.h)) premise(`2D ${tag} screenshot size ${shot.img.w}x${shot.img.h} differs from 3D ${size.w}x${size.h}`);
        else ref.push(measure(shot.img, mask));
        if (p2.errors.length) failures.push(`2D ${tag} page errors: ${p2.errors.slice(0, 3).join(' | ')}`);
        await p2.ctx.close();
    }

    // ───── 最重回放：段數與多出的繪製 ─────
    const ph = await openPage('heavy', `${QUERY_3D}&${FXTONE_OFF_QUERY}`);
    const flag = await ph.page.evaluate(async () => { const { DISPLAY_OPTIONS } = await import('/constants/displayOptions.ts'); const opt = DISPLAY_OPTIONS.fxTone; return { query: `${opt.query}=${opt.off[0]}`, initial: window.__R3D__.fxTone }; });
    console.log(`[fxtone] page with ${FXTONE_OFF_QUERY}: fxTone reads ${flag.initial} (constants say ${flag.query})`);
    if (flag.query !== FXTONE_OFF_QUERY || flag.initial !== false) premise(`the URL flag ${FXTONE_OFF_QUERY} did not turn fxtone off (constants ${flag.query}, fxTone ${flag.initial})`);
    await startReplayAt(ph.page, HEAVY.REPLAY, SCENE);
    const heavy = await ph.page.evaluate(async ({ HEAVY, TOGGLE_FRAMES }) => {
        const e = window.__TACTICAL_ENGINE__, r = window.__R3D__;
        const raf = () => new Promise((res) => requestAnimationFrame(res));
        const wait = async (n) => { for (let k = 0; k < n; k++) { await raf(); window.__fxtoneHoldCamera(); } };
        if (typeof r.fxBlendRuns !== 'function') return null;
        const runs = []; const pauses = [];
        const t0 = performance.now(); let nextPause = HEAVY.PAUSE_EVERY_MS;
        let maxTick = 0;
        while (performance.now() - t0 < HEAVY.RUN_MS) {
            await wait(1);
            // 回放播完（tick 歸零或不再是回放）就停，不把下一局算進來
            if (!e.commands?.replay || e.state.time.tick < maxTick) break;
            maxTick = e.state.time.tick;
            runs.push(r.fxBlendRuns());
            if (performance.now() - t0 < nextPause) continue;
            nextPause += HEAVY.PAUSE_EVERY_MS;
            e.state.time.timeScale = 0; e.state.time.targetTimeScale = 0;
            r.setFxTone(true); await wait(TOGGLE_FRAMES);
            const on = r.info().calls; const fx = r.fxBlendRuns();
            r.setFxTone(false); await wait(TOGGLE_FRAMES);
            const off = r.info().calls;
            r.setFxTone(true); await wait(TOGGLE_FRAMES);
            const onAgain = r.info().calls;
            pauses.push({ tick: e.state.time.tick, on, off, onAgain, fx });
            e.state.time.timeScale = 1; e.state.time.targetTimeScale = 1;
        }
        return { runs, pauses, maxTick };
    }, { HEAVY, TOGGLE_FRAMES });
    if (!heavy) premise('heaviest replay: probe missing');
    else {
        const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
        const extras = heavy.pauses.map((p) => p.on - p.off);
        report.heavy = {
            replay: HEAVY.REPLAY, frames: heavy.runs.length, maxTick: heavy.maxTick,
            fxRunsMax: Math.max(...heavy.runs), fxRunsMean: round(mean(heavy.runs), 2),
            pauses: heavy.pauses, extraMax: Math.max(...extras), extraMean: round(mean(extras), 2),
        };
        if (!(heavy.maxTick > 0) || heavy.pauses.length < 1 || !(report.heavy.fxRunsMax >= 1)) premise(`heaviest replay did not run, was never paused or never had an additive/screen run (last tick ${heavy.maxTick}, pauses ${heavy.pauses.length}, max runs ${report.heavy.fxRunsMax})`);
        for (const p of heavy.pauses) {
            if (p.on !== p.onAgain) premise(`heaviest replay tick ${p.tick}: draw calls not stable while paused (${p.on} then ${p.onAgain})`);
            if (p.on - p.off > p.fx) failures.push(`ITEM 3: heaviest replay tick ${p.tick}: ${p.on - p.off} extra draw calls > ${p.fx} additive/screen runs`);
        }
    }
    if (ph.errors.length) failures.push(`heaviest replay page errors: ${ph.errors.slice(0, 3).join(' | ')}`);
    await ph.ctx.close();

    // ───── 第 2 項的判定 ─────
    if (report.item2 && ref.length === 2) {
        const { on, off } = report.item2;
        const ref2d = { nearWhite: (ref[0].nearWhite + ref[1].nearWhite) / 2, haloSat: (ref[0].haloSat + ref[1].haloSat) / 2, luma: (ref[0].luma + ref[1].luma) / 2 };
        const noise = { nearWhite: Math.abs(ref[0].nearWhite - ref[1].nearWhite), haloSat: Math.abs(ref[0].haloSat - ref[1].haloSat) };
        const dist = (m, k) => Math.abs(m[k] - ref2d[k]);
        const gain = { nearWhite: dist(off, 'nearWhite') - dist(on, 'nearWhite'), haloSat: dist(off, 'haloSat') - dist(on, 'haloSat') };
        Object.assign(report.item2, { ref2d, refA: ref[0], refB: ref[1], noise, gain });
        if (!(on.haloSat > off.haloSat)) failures.push(`ITEM 2: halo saturation did not rise (on ${round(on.haloSat)} vs off ${round(off.haloSat)})`);
        if (!(gain.haloSat >= SAT_GAIN_MIN)) failures.push(`ITEM 2: halo saturation moved ${round(gain.haloSat)} toward 2D, less than ${SAT_GAIN_MIN}`);
    } else {
        premise('item 2 could not be measured (3D numbers or the two 2D references are missing)');
    }
} catch (err) {
    failures.push(`script error: ${String(err?.stack ?? err).slice(0, 400)}`);
} finally {
    await browser.close();
    await server.close();
}

// ───── 數字表 ─────
const i2 = report.item2;
if (i2) { delete i2.mask; }
const cell = (v, d = 4) => (typeof v === 'number' && Number.isFinite(v) ? round(v, d).toString() : 'n/a');
console.log('\n| item | measure | 2D a | 2D b | 3D on | 3D off | note |');
console.log('| :-- | :-- | --: | --: | --: | --: | :-- |');
console.log(`| 1 | px differing, bridge hidden | | | ${cell(report.item1?.diffPx, 0)} | (vs on) | of ${cell(report.item1?.total, 0)} px; want 0 |`);
console.log(`| 2 | near-white ratio (centre box) | ${cell(i2?.refA?.nearWhite, 5)} | ${cell(i2?.refB?.nearWhite, 5)} | ${cell(i2?.on?.nearWhite, 5)} | ${cell(i2?.off?.nearWhite, 5)} | reported only |`);
console.log(`| 2 | near-white px (centre box) | ${cell(i2?.refA?.nearWhitePx, 0)} | ${cell(i2?.refB?.nearWhitePx, 0)} | ${cell(i2?.on?.nearWhitePx, 0)} | ${cell(i2?.off?.nearWhitePx, 0)} | reported only |`);
console.log(`| 2 | halo saturation (mask ${cell(i2?.maskPx, 0)} px) | ${cell(i2?.refA?.haloSat)} | ${cell(i2?.refB?.haloSat)} | ${cell(i2?.on?.haloSat)} | ${cell(i2?.off?.haloSat)} | want on > off |`);
console.log(`| 2 | mean luma (centre box) | ${cell(i2?.refA?.luma, 2)} | ${cell(i2?.refB?.luma, 2)} | ${cell(i2?.on?.luma, 2)} | ${cell(i2?.off?.luma, 2)} | reported only |`);
console.log(`| 2 | saturation gain toward 2D | | | ${cell(i2?.gain?.haloSat)} | | want >= ${SAT_GAIN_MIN}; 2D retake difference ${cell(i2?.noise?.haloSat)} (reported only) |`);
console.log(`| 2 | near-white gain toward 2D | | | ${cell(i2?.gain?.nearWhite)} | | reported only; 2D retake difference ${cell(i2?.noise?.nearWhite)} |`);
console.log(`| 3 | draw calls, frozen frame | | | ${cell(report.item3?.callsOn, 0)} | ${cell(report.item3?.callsOff, 0)} | extra ${cell(report.item3?.extra, 0)}, want <= ${cell(report.item3?.fxBlendRuns, 0)} additive/screen runs (of ${cell(report.item3?.runs, 0)} runs) |`);
console.log(`| 3 | live GL textures / framebuffers / renderbuffers | | | ${report.item3 ? Object.values(report.item3.liveOn).join(' / ') : 'n/a'} | ${report.item3 ? Object.values(report.item3.liveOff).join(' / ') : 'n/a'} | framebuffers and renderbuffers must be equal; textures reported only |`);
console.log(`| 3 | ${HEAVY.REPLAY}: additive/screen runs per frame | | | max ${cell(report.heavy?.fxRunsMax, 0)} | mean ${cell(report.heavy?.fxRunsMean, 2)} | ${cell(report.heavy?.frames, 0)} frames, up to tick ${cell(report.heavy?.maxTick, 0)} |`);
console.log(`| 3 | ${HEAVY.REPLAY}: extra draw calls at ${cell(report.heavy?.pauses?.length, 0)} pauses | | | max ${cell(report.heavy?.extraMax, 0)} | mean ${cell(report.heavy?.extraMean, 2)} | each must be <= that frame's runs |`);

report.failures = failures;
writeFileSync(join(out, 'r3d-fxtone.json'), JSON.stringify(report, null, 2));
console.log('');
for (const f of failures) console.log(`FAIL: ${f}`);
console.log(failures.length ? `FAIL: r3d fxtone (${failures.length}) -> ${out}` : `PASS: r3d fxtone -> ${out}`);
process.exit(failures.length ? 1 : 0);
