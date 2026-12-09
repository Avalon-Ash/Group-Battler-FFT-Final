/**
 * 自動量測頁（?bench=auto，docs/plans/render-arch/MEASUREMENT.md §2.1）的實跑驗收。
 *
 * 用很短的暖機與量測秒數把整個劇本跑完一次，檢查：
 *   1. 每一組照順序跑（中間重新載入、進度接得上），播的是劇本指定的回放、單位數對。
 *   2. 跑的時候畫面上有進度（[data-bench-progress]）；跑完有回報文字與複製鈕（[data-bench-copy]）。
 *   3. 每組的統計有數字（幀數、中位 FPS…）；新渲染器下 draw call、上傳、context 不是 n/a。
 *   4. 回報文字和 window.__BENCH__.report 一樣，第一行是 'TACTICAL.OS bench auto'。
 *   5. 沒帶 bench 參數時不載入量測的程式、沒有 window.__BENCH__。
 *   6. 舊管線（不帶 r3d）也跑得完，回報裡渲染器是 canvas2d。
 *   7. --dist：同一套檢查改在正式建置（dist/，要先 npm run build）上跑新渲染器那一趟：
 *      量測是在正式建置上給手機跑的，開發模式才有的東西（例如 window.__TACTICAL_ENGINE__）不能依賴。
 * 不過就退出碼 1。
 *
 * 用法：node tools/ui-e2e/bench-check.mjs [--only r3d|old|off] [--dist] [--plan=auto|bridge|pixels|split|split-old|knobs]
 * window.__BENCH__（engine/bench/AutoBench 設）：{ phase: 'running' | 'report', state: BenchState, report: string | null }
 */
import { preview } from 'vite';
import { launchBrowser } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { pinRenderer } from './lib/renderer-pin.mjs';

const argv = process.argv.slice(2);
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
const WARM_S = 1;
const MEASURE_S = 3;
/** 每組：載入＋暖機＋量測＋重新載入的上限（毫秒） */
const GROUP_TIMEOUT_MS = 60000;
/** --plan=bridge：關橋對照劇本（?bench=bridge；只跑新渲染器，另外查關橋那一組 quads 是 0） */
const planArg = argv.find((a) => a.startsWith('--plan='));
const PLAN = planArg ? planArg.slice('--plan='.length) : 'auto';
/** 劇本（和 data/bench/benchPlans.ts 的 BENCH_PLANS.auto 對照；頁面裡再讀一次正本比對） */
const DIST = argv.includes('--dist');
/** --plan=pixels：降解析度那一組的緩衝像素數要小於原解析度的這個比例（劇本倍率 0.6 → 0.36） */
const PIXELS_MAX_RATIO = 0.5;
/** --plan=pixels：繪製次數與四邊形數的中位數，降解析度組和原解析度組相差在這個比例內才算同量級 */
const SAME_SCALE_TOLERANCE = 0.3;
const failures = [];
// 開發伺服器一律開：劇本從 TS 正本讀（ssrLoadModule）；--dist 時頁面改開正式建置的預覽伺服器
const { server, port: devPort } = await startServer(3251);
const { BENCH_PLANS } = await server.ssrLoadModule('/data/bench/benchPlans.ts');
const distServer = DIST ? await preview({ preview: { port: 5194, strictPort: false }, logLevel: 'error' }) : null;
const port = distServer ? distServer.config.preview.port : devPort;
const browser = await launchBrowser({ headed: false, unthrottled: false });

async function openPage(query) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(pinRenderer(`http://localhost:${port}/?${query}`), { waitUntil: 'domcontentloaded' });
    return { ctx, page, errors, requests };
}

async function runPlan(label, query) {
    const { ctx, page, errors, requests } = await openPage(`${query}&mute&bench=${PLAN}&benchWarm=${WARM_S}&benchSec=${MEASURE_S}`);
    const groups = BENCH_PLANS[PLAN];
    let sawProgress = false;
    const seenIndex = new Set();
    const deadline = Date.now() + GROUP_TIMEOUT_MS * (groups.length + 1);
    let done = null;
    while (Date.now() < deadline) {
        // 重新載入的瞬間 evaluate 會失敗：當成這一輪沒讀到
        const s = await page.evaluate(() => {
            const b = window.__BENCH__;
            return b ? { phase: b.phase, index: b.state?.index ?? -1, report: b.report ?? null, progress: !!document.querySelector('[data-bench-progress]') } : null;
        }).catch(() => null);
        if (s) {
            seenIndex.add(s.index);
            if (s.progress) sawProgress = true;
            if (s.phase === 'report' && s.report) { done = s; break; }
        }
        await page.waitForTimeout(250);
    }
    if (!done) {
        failures.push(`${label}: the plan did not finish (seen group indexes ${[...seenIndex].join(',')}, page errors ${errors.slice(0, 2).join(' | ')})`);
        await ctx.close();
        return;
    }
    const final = await page.evaluate(() => {
        const b = window.__BENCH__;
        const copy = document.querySelector('[data-bench-copy]');
        const shown = document.querySelector('[data-bench-report]');
        return { state: b.state, report: b.report, hasCopy: !!copy, copyIsButton: copy?.tagName === 'BUTTON', hasRestart: document.querySelector('[data-bench-restart]')?.tagName === 'BUTTON', shownText: shown?.textContent ?? null };
    });
    const r3d = /(^|&)r3d=1(&|$)/.test(query);
    const lines = final.report.split('\n');
    console.log(`[bench-check] ${label}: ${final.state.results.length} groups | ${final.state.results.map((r) => `${r.id} units ${r.units} frames ${r.stats.frames} median ${r.stats.medianFps.toFixed(1)} fps p95 ${r.stats.p95FrameMs.toFixed(1)} ms restarts ${r.restarts}`).join(' | ')}`);
    console.log(`[bench-check] ${label}: report ${lines.length} lines, first "${lines[0]}"`);
    if (!sawProgress) failures.push(`${label}: never saw [data-bench-progress] while running`);
    for (let i = 0; i < groups.length; i++) if (!seenIndex.has(i)) failures.push(`${label}: never observed group index ${i} running (did it skip a group?)`);
    if (lines[0] !== `TACTICAL.OS bench ${PLAN}`) failures.push(`${label}: report first line is "${lines[0]}"`);
    if (PLAN === 'bridge') {
        const on1 = final.state.results[0];
        const off = final.state.results[1];
        const on2 = final.state.results[2];
        console.log(`[bench-check] ${label}: quads on1 ${on1?.quads?.median} off ${off?.quads?.median} on2 ${on2?.quads?.median} | drawCalls on1 ${on1?.drawCalls?.median} off ${off?.drawCalls?.median} on2 ${on2?.drawCalls?.median}`);
        if (!off?.quads || off.quads.median !== 0 || off.quads.max !== 0) failures.push(`${label}: bridge-off group still has quads ${JSON.stringify(off?.quads)}`);
        for (const on of [on1, on2]) if (!on?.quads || !(on.quads.median > 0)) failures.push(`${label}: bridge-on group has no quads ${JSON.stringify(on?.quads)}`);
        for (const res of final.state.results) {
            if (!res.detail) failures.push(`${label} ${res.id}: no detail (timing / loop / buffer) in the result`);
            else if (!(res.detail.loop.drawMs > 0) || !(res.detail.r3dTiming && res.detail.r3dTiming.renderMs > 0) || !res.detail.buffer) failures.push(`${label} ${res.id}: empty detail ${JSON.stringify(res.detail)}`);
        }
        if (off?.detail && (off.detail.r3dTiming.captureMs !== 0 || off.detail.r3dTiming.bridgeSyncMs !== 0)) failures.push(`${label}: bridge-off group still spends capture/sync time ${JSON.stringify(off.detail.r3dTiming)}`);
        if (!/Quality: tier 0/.test(final.report)) failures.push(`${label}: report has no "Quality: tier 0" line`);
        for (const key of ['mean fps', 'loop ms/frame', 'r3d ms/frame', 'buffer during measure']) if (!final.report.includes(key)) failures.push(`${label}: report lacks "${key}"`);
    }
    if (PLAN === 'pixels') {
        const [full1, low, full2] = final.state.results;
        const area = (r) => (r?.detail?.buffer ? r.detail.buffer.max.width * r.detail.buffer.max.height : NaN);
        console.log(`[bench-check] ${label}: buffer full1 ${area(full1)} low ${area(low)} full2 ${area(full2)} | drawCalls ${full1?.drawCalls?.median}/${low?.drawCalls?.median}/${full2?.drawCalls?.median} | quads ${full1?.quads?.median}/${low?.quads?.median}/${full2?.quads?.median}`);
        if (!(area(low) < PIXELS_MAX_RATIO * area(full1))) failures.push(`${label}: low-resolution group buffer is not smaller enough (${area(low)} vs ${area(full1)})`);
        if (area(full1) !== area(full2)) failures.push(`${label}: the two full-resolution groups differ in buffer size`);
        for (const key of ['drawCalls', 'quads']) {
            const base = full1?.[key]?.median;
            const mid = low?.[key]?.median;
            if (!(base > 0) || !(mid > 0) || Math.abs(mid - base) / base > SAME_SCALE_TOLERANCE) failures.push(`${label}: ${key} median differs between full and low groups (${base} vs ${mid})`);
        }
    }
    if (PLAN === 'split') {
        const [onLow, offLow, onFull] = final.state.results;
        const area = (r) => (r?.detail?.buffer ? r.detail.buffer.max.width * r.detail.buffer.max.height : NaN);
        console.log(`[bench-check] ${label}: buffer onLow ${area(onLow)} offLow ${area(offLow)} onFull ${area(onFull)} | quads ${onLow?.quads?.median}/${offLow?.quads?.median}/${onFull?.quads?.median} | alive ${final.state.results.map((r) => `${r.detail?.alive?.start}->${r.detail?.alive?.end}`).join(' ')}`);
        if (!(area(onLow) === area(offLow) && area(onLow) < PIXELS_MAX_RATIO * area(onFull))) failures.push(`${label}: first two groups must share the 0.6x buffer, smaller than the full one (${area(onLow)} / ${area(offLow)} / ${area(onFull)})`);
        if (!offLow?.quads || offLow.quads.median !== 0 || offLow.quads.max !== 0) failures.push(`${label}: bridge-off group still has quads ${JSON.stringify(offLow?.quads)}`);
        for (const on of [onLow, onFull]) if (!on?.quads || !(on.quads.median > 0)) failures.push(`${label}: bridge-on group has no quads ${JSON.stringify(on?.quads)}`);
        if (!/Quality: tier 0/.test(final.report)) failures.push(`${label}: report has no "Quality: tier 0" line`);
    }
    if (PLAN === 'knobs') {
        // 每段印出的場景緩衝設定要就是那一段要的值（建立時旋鈕經 sessionStorage＋重新載入生效）
        const [base1, msaaOff, rgba8, res, base2] = final.state.results;
        const gl = (r) => r?.detail?.gl;
        console.log(`[bench-check] ${label}: scene buffer ${final.state.results.map((r) => `${r.id}=${gl(r)?.sceneFormat}/MSAA${gl(r)?.msaa}/cap${gl(r)?.worldMaxDpr}`).join(' ')}`);
        const defaults = { msaa: groups[0].msaa ?? gl(base1)?.msaa, format: gl(base1)?.sceneFormat };
        for (const r of [base1, base2, res]) if (gl(r)?.msaa !== defaults.msaa || gl(r)?.sceneFormat !== defaults.format) failures.push(`${label}: ${r?.id} is not on the default MSAA/format (${JSON.stringify(gl(r))})`);
        if (!(gl(base1)?.msaa > 0)) failures.push(`${label}: baseline MSAA is not the default (> 0) ${JSON.stringify(gl(base1))}`);
        if (gl(msaaOff)?.msaa !== 0 || gl(msaaOff)?.sceneFormat !== defaults.format) failures.push(`${label}: MSAA-off group is not MSAA 0 with the default format ${JSON.stringify(gl(msaaOff))}`);
        if (!/UnsignedByte/.test(gl(rgba8)?.sceneFormat ?? '') || gl(rgba8)?.msaa !== defaults.msaa) failures.push(`${label}: RGBA8 group is not UnsignedByte with default MSAA ${JSON.stringify(gl(rgba8))}`);
        for (const r of [base1, msaaOff, rgba8, base2]) if (gl(r)?.worldMaxDpr !== gl(base1)?.worldMaxDpr) failures.push(`${label}: ${r.id} changed the world DPR cap ${JSON.stringify(gl(r))}`);
        if (!(Math.abs((gl(res)?.worldMaxDpr ?? 0) - 1.2) < 1e-9)) failures.push(`${label}: resolution group cap is not 1.2 ${JSON.stringify(gl(res))}`);
        if (!/Scene buffer [(]renderer default/.test(final.report) || !final.report.includes('scene buffer:')) failures.push(`${label}: report lacks the scene buffer lines`);
        const stored = await page.evaluate(() => window.sessionStorage.getItem('tactical.bench.knobs'));
        if (stored) failures.push(`${label}: knobs were not cleared after the last group (${stored})`);
    }
    if (PLAN === 'split-old') {
        const [old] = final.state.results;
        console.log(`[bench-check] ${label}: old pipeline tier ${old?.detail?.qualityTier} | bridge ${old?.detail?.bridge} | buffer ${JSON.stringify(old?.detail?.buffer)} | alive ${JSON.stringify(old?.detail?.alive)}`);
        if (old?.detail?.bridge !== null || old?.detail?.buffer !== null || old?.detail?.r3dTiming !== null) failures.push(`${label}: the old pipeline should report bridge / buffer / r3d timing as null (n/a) ${JSON.stringify(old?.detail)}`);
        if (old?.detail?.qualityTier !== 0 || !/Quality: tier 0 \| render DPR \S+ \| pinned by plan \(tier 0\)/.test(final.report)) failures.push(`${label}: tier was not pinned to 0 on the old pipeline`);
        if (!/bridge: n\/a/.test(final.report)) failures.push(`${label}: report does not say bridge n/a`);
    }
    if (!final.hasCopy || !final.copyIsButton) failures.push(`${label}: no copy button [data-bench-copy]`);
    if (!final.hasRestart) failures.push(`${label}: no run-again button [data-bench-restart]`);
    if (final.shownText === null || final.shownText.trim() !== final.report.trim()) failures.push(`${label}: the report shown on the page ([data-bench-report]) is not the same text as __BENCH__.report`);
    if (final.state.index !== groups.length || final.state.results.length !== groups.length) failures.push(`${label}: finished with index ${final.state.index}, ${final.state.results.length} results (expected ${groups.length})`);
    final.state.results.forEach((res, i) => {
        const g = groups[i];
        const where = `${label} group ${g?.id ?? i}`;
        if (!g || res.id !== g.id) { failures.push(`${where}: result id ${res.id}`); return; }
        if (res.replay !== g.replay) failures.push(`${where}: played ${res.replay}, plan says ${g.replay}`);
        if (res.units !== g.units) failures.push(`${where}: ${res.units} units on the field, plan says ${g.units}`);
        const s = res.stats;
        if (!(s.frames > 10) || !(s.medianFps > 0) || !(s.p95FrameMs > 0) || !(s.low1Fps > 0) || !(s.maxFrameMs > 0)) failures.push(`${where}: empty stats ${JSON.stringify(s)}`);
        // 量到的長度要接近要求的秒數（收滿就結束，最多多一幀）
        if (!(s.seconds >= MEASURE_S && s.seconds < MEASURE_S + 1)) failures.push(`${where}: measured ${s.seconds} s, asked for ${MEASURE_S}`);
        // 舊管線在最重回放上每隔一陣有 1 秒以上的停頓（HANDOFF 已知），量測會因此重來；split-old 只印出來不判紅
        if (res.restarts !== 0 && PLAN !== 'split-old') failures.push(`${where}: ${res.restarts} restarts in a foreground headless run`);
        if (r3d) {
            if (!res.drawCalls || !(res.drawCalls.median > 0) || !res.triangles || !(res.triangles.median > 0)) failures.push(`${where}: no draw call / triangle samples under r3d`);
            if (!res.uploads || !res.context) failures.push(`${where}: uploads / context are n/a under r3d`);
            else if (res.context.lost !== 0) failures.push(`${where}: context lost ${res.context.lost} times`);
        } else if (res.drawCalls !== null || res.uploads !== null || res.context !== null) failures.push(`${where}: the old pipeline has no GL probe, these should be null`);
        if (!final.report.includes(g.id) || !final.report.includes(g.replay)) failures.push(`${where}: missing from the report text`);
    });
    if (r3d ? !/WebGLRenderer/.test(final.report) : !/canvas2d/.test(final.report)) failures.push(`${label}: the report does not name the renderer`);
    if (!DIST && !requests.some((u) => /engine\/bench\/AutoBench/.test(u))) failures.push(`${label}: AutoBench was not loaded as its own module`);
    if (errors.length) failures.push(`${label}: page errors: ${errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
}

try {
    if (DIST) await runPlan(PLAN === 'split-old' ? 'old pipeline (dist)' : 'r3d (dist)', PLAN === 'split-old' ? 'lit=0' : 'r3d=1');
    if (!DIST && PLAN !== 'split-old' && (!only || only === 'r3d')) await runPlan('r3d', 'r3d=1');
    if (!DIST && (PLAN === 'auto' || PLAN === 'split-old') && (!only || only === 'old')) await runPlan('old pipeline', 'lit=0');
    if (!DIST && PLAN === 'auto' && (!only || only === 'off')) {
        const { ctx, page, errors, requests } = await openPage('r3d=1&mute');
        await page.waitForTimeout(4000);
        const has = await page.evaluate(() => typeof window.__BENCH__ !== 'undefined' || !!document.querySelector('[data-bench-progress], [data-bench-report]'));
        const loaded = requests.filter((u) => /engine\/bench\//.test(u));
        console.log(`[bench-check] no bench param: __BENCH__ present ${has}, bench modules requested ${loaded.length}`);
        if (has) failures.push('no bench param: window.__BENCH__ or the bench overlay exists');
        if (loaded.length) failures.push(`no bench param: bench modules were loaded (${loaded.slice(0, 2).join(', ')})`);
        if (errors.length) failures.push(`no bench param: page errors: ${errors.slice(0, 3).join(' | ')}`);
        await ctx.close();
    }
} finally {
    await browser.close();
    await server.close();
    if (distServer) await new Promise((resolve) => distServer.httpServer.close(() => resolve()));
}
console.log(failures.length ? `FAIL:\n- ${failures.join('\n- ')}` : `PASS: bench ${PLAN} (plan runs group by group, report + copy button, lazy-loaded)`);
process.exit(failures.length ? 1 : 0);
