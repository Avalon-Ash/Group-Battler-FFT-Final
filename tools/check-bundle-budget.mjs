// Bundle size budget (U2). Runs after `vite build` and fails (exit 1) when the JS needed to
// start the app grows past the budget, so lazy-loaded windows can't silently drift back into the entry.
//
// Depends on: `dist/index.html` (entry script + modulepreload links, written by vite),
// and the chunk split in `vite.config.ts` (`manualChunks`). Pass `--print` to show numbers only.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

/**
 * Measured right after the U2 split (WORKLOG §2 CF), gzip bytes of the entry chunk alone.
 * 2026-12-06: +4,000 (entry) / +3,500 (initial) for the map recipe generator (engine/systems/map/recipes, part of the
 * simulation core, cannot be lazy-loaded): entry measured 261,304 with it, 257.3 KB before.
 * 2026-12-07: +3,000 (entry) / +1,500 (initial) for the fragmented terrace (several plateaus, two exits per block,
 * per-wing balance checks in the same generator): entry measured 264,205, initial 388,190.
 * 2026-12-11: +100 (initial) for the decoupling pack: the entry now also exports FIELD_CENTER and the decor placement
 * functions (DecorPlacement) to the lazy Render3D chunk; initial measured 388,325 vs 388,301 before.
 * 2026-12-11: +100 (initial) for the 2.5D lava crust: TerrainRenderer (entry) now asks the aligned ambience for
 * a rock color and crack painter (the painter itself stays in the lazy alignRuntime); initial measured 388,417.
 * 2026-12-15: +500 (initial) for the PLAY feel line, pack 1: camera safe frame (CameraSystem clamp, DirectorSystem
 * frame payload) and nearest-target casting (castTargeting, tapIntent). All of it is camera and input core that the
 * entry already owns; the drawn frame and its toggle stay in the lazy PLAY chunk. Initial measured 388,874 vs 388,4xx before.
 * 2026-12-16: +400 (measured value, +412 on the limit) for the PLAY feel line, remaining packs: continuing from mid-step on a
 * re-route (MovementSystem, MotionEngine), nearest-body picking (UnitPick), attack ring on hover (tapIntent, tactical),
 * remembered zoom getter. Simulation, input and camera core the entry already owns. Initial measured 389,331 vs 388,874 before.
 * 2026-12-17: +100 (initial) for the SFX Kit swap (user approved): the cue table (data/audio/cues.ts, entry) now lists
 * longer kit file ids and a synthGain per cue, so the synth fallback keeps its old level while the kit files play louder.
 * Initial measured 389,489 vs 389,331 before.
 */
const MEASURED_ENTRY_GZIP = 257_000;
/** Same measurement: entry + the vendor chunks index.html preloads (what a first visit downloads before the game starts). */
const MEASURED_INITIAL_GZIP = 378_200;
/** Headroom over the measurement (open-case plan U2: measured value + 3%). Raising it needs a reason in WORKLOG. */
const HEADROOM = 1.03;
export const BUDGET = {
    ENTRY_GZIP: Math.round(MEASURED_ENTRY_GZIP * HEADROOM),
    INITIAL_GZIP: Math.round(MEASURED_INITIAL_GZIP * HEADROOM),
};

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const entry = /<script[^>]+type="module"[^>]+src="\.\/([^"]+\.js)"/.exec(html)?.[1];
if (!entry) {
    console.error('bundle-budget: no entry script in dist/index.html (run `npm run build` first)');
    process.exit(1);
}
const preloads = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\.\/([^"]+\.js)"/g)].map((m) => m[1]);
const gz = (file) => gzipSync(readFileSync(join(DIST, file))).length;

const entryGzip = gz(entry);
const initialGzip = [entry, ...preloads].reduce((sum, f) => sum + gz(f), 0);
const kb = (n) => `${(n / 1000).toFixed(1)} kB`;
console.log(`bundle-budget: entry ${entry} ${kb(entryGzip)} (budget ${kb(BUDGET.ENTRY_GZIP)})`);
console.log(`bundle-budget: initial (entry + ${preloads.length} preloads) ${kb(initialGzip)} (budget ${kb(BUDGET.INITIAL_GZIP)})`);

if (process.argv.includes('--print')) process.exit(0);
const failures = [];
if (entryGzip > BUDGET.ENTRY_GZIP) failures.push(`entry gzip ${entryGzip} > ${BUDGET.ENTRY_GZIP}`);
if (initialGzip > BUDGET.INITIAL_GZIP) failures.push(`initial gzip ${initialGzip} > ${BUDGET.INITIAL_GZIP}`);
if (failures.length) {
    console.error(`bundle-budget FAILED: ${failures.join('; ')}`);
    process.exit(1);
}
