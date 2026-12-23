/**
 * tools/ui-e2e/coord-guard.mjs
 * Runtime guards for the render coordinate protocol (engine/renderers/RenderSpec.ts). The fidelity baselines are single
 * frozen frames, so misalignment that only shows while things move is invisible to them; this covers that gap.
 *
 *   --float     VOID/MAGMA: unit draw Y minus its tile's draw Y must stay constant while the tiles bob
 *   --sink      seeded battle royale: no unit's feet may sit below the top of the tile under them
 * With no check flag both run. Evidence only: nothing in engine/ is edited; the page is monkey-patched.
 *
 * Usage: node tools/ui-e2e/coord-guard.mjs [--float] [--sink] [--assert]
 *          [--seeds=3] [--seedStart=1] [--seconds=20] [--biomes=FOREST,VOID] [--floatFrames=90] [--injectSink=N]
 * Output: tools/ui-e2e/out/coord_guard.json + a summary on stdout. Exit 1 with --assert on any violation.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, START_TEXT } from './lib/perf-common.mjs';
import { startServer, seededHarnessInit, runFloatAlign, installSinkRecorder, setupBattle, stepFrames } from './lib/coord-probes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const val = (n, d) => { const h = argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const any = flag('float') || flag('sink');
const DO_FLOAT = !any || flag('float');
const DO_SINK = !any || flag('sink');
const ASSERT = flag('assert');
const SEEDS = Number(val('seeds', 3));
const SEED_START = Number(val('seedStart', 1));
const SECONDS = Number(val('seconds', 20));
const BIOMES = val('biomes', 'FOREST,VOID').split(',');
const FLOAT_FRAMES = Number(val('floatFrames', 90));
const INJECT_SINK = Number(val('injectSink', 0)); // negative control: shift unit ops down N px before the sink check

const { server, port } = await startServer(3213);
const browser = await launchBrowser({ headed: false, unthrottled: false });
const result = { timestamp: new Date().toISOString(), config: { DO_FLOAT, DO_SINK, SEEDS, SEED_START, SECONDS, BIOMES }, float: [], sinkRuns: [] };
const failures = [];

async function openApp(seeded) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.warn('[pageerror]', String(e).slice(0, 200)));
    if (seeded) await page.addInitScript(seededHarnessInit);
    await page.goto(`http://localhost:${port}/?mute&quality=0`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
    if (seeded) await page.waitForFunction(() => window.__R3D__?.load?.()?.state === 'open', null, { polling: 100, timeout: 90000 });
    if (seeded) await page.evaluate(() => window.__stepFrames(10));
    await page.getByText(START_TEXT).click();
    if (seeded) { await page.waitForTimeout(400); await page.evaluate(() => window.__stepFrames(10)); } else await page.waitForTimeout(800);
    return { ctx, page };
}

/* ---------------------------------------------------------------- 1. FLOAT */
if (DO_FLOAT) {
    console.log('== float ==');
    for (const biome of ['VOID', 'MAGMA']) {
        const { ctx, page } = await openApp(false);
        const out = await runFloatAlign(page, biome, FLOAT_FRAMES);
        await ctx.close();
        const pass = out.ok && out.bobbing;
        console.log(`  ${biome}: units=${out.summary.length} frames=${out.frames} bobbing=${out.bobbing} constantGap=${out.ok} -> ${pass ? 'PASS' : 'FAIL'}`);
        for (const s of out.summary) if (s.distinctGaps.length !== 1) console.log(`    unit ${s.id}: gaps=${JSON.stringify(s.distinctGaps)} tileY=${JSON.stringify(s.tileYRange)}`);
        if (!pass) failures.push(`float ${biome}`);
        result.float.push({ ...out, pass });
    }
}

/* ----------------------------------------------------------------- 2. SINK */
if (DO_SINK) {
    const { ctx, page } = await openApp(true);
    await installSinkRecorder(page);
    for (const biome of BIOMES) for (let i = 0; i < SEEDS; i++) {
        const seed = 1000 + SEED_START + i;
        const t0 = Date.now();
        const info = await setupBattle(page, { biome, seed });
        await stepFrames(page, 6); // let the board settle before recording
        await page.evaluate((inject) => window.__CG__.begin(inject), INJECT_SINK);
        await stepFrames(page, Math.round(SECONDS * 60));
        const rec = await page.evaluate(() => window.__CG__.end());
        console.log(`  battle ${biome} seed=${seed}: ${((Date.now() - t0) / 1000).toFixed(1)}s frames=${rec.frames} battleFrames=${rec.battleFrames} ops<=${rec.opsMax} sinkViol=${rec.violations} void=${rec.voidSamples} heights=${JSON.stringify(info.heightRange)} agents=${info.agents}`);
        result.sinkRuns.push({ biome, seed, setup: info, ...rec });
    }
    await ctx.close();
}

await browser.close();
await server.close();

/* ---------------------------------------------------------------- SUMMARY */
const sum = (k) => result.sinkRuns.reduce((s, r) => s + r[k], 0);
const worstOf = (k) => result.sinkRuns.flatMap((r) => r[k].map((w) => ({ ...w, biome: r.biome, seed: r.seed })));

writeFileSync(join(outDir, 'coord_guard.json'), JSON.stringify(result, null, 2));

console.log('\n================ coord-guard summary ================');
if (DO_FLOAT) for (const f of result.float) console.log(`FLOAT ${f.biome.padEnd(6)} ${f.pass ? 'PASS' : 'FAIL'}  units=${f.summary.length} bobbing=${f.bobbing} constantGap=${f.ok}`);
if (DO_SINK) {
    console.log(`SINK  battles=${result.sinkRuns.length} grounded unit-samples=${sum('groundedSamples')} (of ${sum('samples')} alive-unit samples; ${sum('fallingSamples')} falling skipped, ${sum('nonIdleFrames')} non-idle frames skipped)`);
    console.log(`      violations(feet sunk >1px)=${sum('violations')} in ${sum('episodes')} episodes, ${sum('agentsAffected')} unit-runs affected; moving=${sum('movingViolations')} stationary=${sum('stationaryViolations')} footHex!=logicalHex=${sum('footHexNotLogical')}`);
    console.log(`      over-void samples (alive, grounded, no TERRAIN op under foot)=${sum('voidSamples')} (${sum('voidAgents')} unit-runs)`);
    for (const w of worstOf('voidWorst').slice(0, 5)) console.log(`      void: ${w.biome}/${w.seed} agent=${w.agent} f=${w.frame} hex=${w.hex} logical=${w.logical} z=${w.physicsZ} moving=${w.isMoving} mapValid=${w.mapValid} logicalValid=${w.logicalValid} collapsing=${w.collapsing} hp=${w.hp} deathTimer=${w.deathTimer}`);
    for (const w of worstOf('worst').sort((a, b) => b.delta - a.delta).slice(0, 10)) console.log(`      worst: ${w.biome}/${w.seed} agent=${w.agent} f=${w.frame} hex=${w.q},${w.r} (logical ${w.logicalQ},${w.logicalR}) unitTy=${w.unitTy} tileTop=${w.tileTopY} delta=${w.delta} moving=${w.isMoving} progress=${w.moveProgress} tileTh=${w.tileTh} unitTh=${w.unitTh}`);
    if (sum('violations') > 0) failures.push(`sink ${sum('violations')} violations`);
    if (sum('voidSamples') > 0) failures.push(`sink ${sum('voidSamples')} over-void samples`);
}
console.log(`\nSaved ${join(outDir, 'coord_guard.json')}`);

if (ASSERT && failures.length) {
    console.error(`[ASSERTION FAILED] ${failures.join('; ')}`);
    process.exit(1);
}
if (ASSERT) console.log('[ASSERTION PASSED]');
process.exit(0);
