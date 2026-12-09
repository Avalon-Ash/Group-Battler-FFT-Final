import { readFileSync } from 'node:fs';
import { START_TEXT } from './perf-common.mjs';
import { pinRenderer } from './renderer-pin.mjs';

// The fidelity suite owns these fixtures but does not export them.
export function probeFixture(file, pattern) {
    const value = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').match(pattern)?.[1];
    if (!value) throw new Error(`Probe fixture changed in ${file}: ${pattern}`);
    return value;
}

const fidelity = 'render-fidelity.mjs';
const initClock = probeFixture(fidelity, /await page\.addInitScript\((\(\) => \{[\s\S]*?)(?=\s*\/\/ Comparison helper)/);
const map = JSON.parse(probeFixture(fidelity, /^const FIDELITY_MAP = (\{[^\n]+\});/m)
    .replace(/(\w+):/g, '"$1":').replace(/'/g, '"'));

export const desktopProbe = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };

/**
 * extraQuery: appended to the fidelity query; the fixture itself is unchanged. Defaults to the Canvas 2D path
 * (lit=0, ADR 0029) because the layer probe and the VFX strips read the main canvas draw calls; pass '&lit=1' to light.
 */
export async function openFrozenPage(context, url, install, extraQuery = '&lit=0') {
    const page = await context.newPage();
    // Manual rendering can also advance time without invoking the app's RAF loop.
    await page.addInitScript({ content: `(${initClock}
        window.__advanceProbeClock = (ms) => { syntheticTime += ms; };
    })();` });
    await page.goto(pinRenderer(`${url}?quality=0&mute${extraQuery}`), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ASSETS_READY__ && window.__TACTICAL_ENGINE__?.renderer,
        null, { polling: 100, timeout: 15000 });
    if (install) await install(page);
    await page.evaluate(() => { window.__resetSeed(1337); window.__stepFrames(10); });
    await page.getByText(START_TEXT).evaluate(button => button.click());
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__stepFrames(10));
    return page;
}

/**
 * Runs in the page: deep-merge a patch (parsed `--lighting` JSON) into the live LIGHTING table, e.g. '{"PART_LIGHT":{"MAX":0}}'.
 * Only for look comparisons (the shipped values stay in constants/lighting.ts). Fields the pass reads per frame take effect
 * on the next frame; BASE/BIOME are merged and cached per biome by LightingPass.lookFor, so the cache is cleared here
 * (a pass that does not exist yet starts with an empty cache).
 */
export async function overrideLighting(patch) {
    const { LIGHTING } = await import('/constants.ts');
    const merge = (target, src, path) => {
        for (const [k, v] of Object.entries(src)) {
            if (!(k in target)) throw new Error('LIGHTING has no ' + path + k);
            if (v && typeof v === 'object' && !Array.isArray(v)) merge(target[k], v, path + k + '.');
            else target[k] = v;
        }
    };
    merge(LIGHTING, patch, '');
    const { getLightingPass } = await import('/engine/renderers/lighting/LightingGate.ts');
    getLightingPass()?.looks.clear();
}

export function rebuildFrozenMap(page, sceneId, seed) {
    return page.evaluate(async ({ sceneId, seed, map }) => {
        const { SCENE_DB } = await import('/data/scenes.ts');
        const { seedSetupStream } = await import('/engine/math/rng.ts');
        window.__resetSeed(seed);
        seedSetupStream(seed);
        const engine = window.__TACTICAL_ENGINE__;
        engine.currentScene = SCENE_DB.find(scene => scene.id === sceneId);
        if (!engine.currentScene) throw new Error(`Unknown scene ${sceneId}`);
        Object.assign(engine.mapConfig, map);
        engine.map.rebuildMap(engine);
    }, { sceneId, seed, map });
}
