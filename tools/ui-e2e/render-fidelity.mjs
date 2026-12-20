/**
 * Render fidelity guardrail (pixel comparison against recorded baseline PNGs).
 * Run:
 *   Record baseline: `node tools/ui-e2e/render-fidelity.mjs --record`
 *   Verify fidelity: `node tools/ui-e2e/render-fidelity.mjs`
 *   Lighting pass on (ADR 0029/0030): add `--lit` to either command. It is a separate set in baseline/fidelity-lit/
 *   with its own limits (LIT_LIMITS); the Canvas 2D set (baseline/fidelity/, lit=0) is never touched by --lit.
 *   Every run pins the high-performance GPU and prints its WebGL renderer string ([fidelity] gpu); the lit set also
 *   stores the recording GPU in
 *   baseline/fidelity-lit/gpu.json and refuses to compare frames shot on another GPU (shader output is GPU-specific).
 *   Every current frame is written to out/fidelity[-lit]/<scene>_curr.png (evidence for re-recording).
 *
 * Deterministic harness:
 *   - Fixes Math.random with mulberry32 (seeded).
 *   - Mocks Date.now and performance.now to return synthetic monotonic time (+16.667ms / step).
 *   - Replaces requestAnimationFrame with a manual queue triggered via window.__stepFrames(n).
 *   - Viewport: 1280x720, DPR: 1.
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinRenderer } from './lib/renderer-pin.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const isRecord = process.argv.includes('--record');
const isLit = process.argv.includes('--lit');
const SET_NAME = isLit ? 'fidelity-lit' : 'fidelity';
const BASELINE_DIR = join(here, 'baseline', SET_NAME);
const OUT_DIR = join(here, 'out', SET_NAME);
const GPU_META = join(BASELINE_DIR, 'gpu.json');
mkdirSync(BASELINE_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

const START_TEXT = 'START SIMULATION';
const DICE_TITLE = '\u96a8\u6a5f\u751f\u6210\u6230\u5834\u8207\u9663\u5bb9'; // 隨機生成戰場與陣容

/** Canvas 2D set (lit=0). */
const C2D_LIMITS = { meanAbsDiff: 0.8, badPixelPct: 0.5 };
/**
 * Lighting set (lit=1). Same metric as the Canvas 2D set (3x3-aligned mean |diff| and % of pixels off by >24 in a
 * channel). Measured on 2026-11-28 (WORKLOG §2 DW), against the set recorded on the RTX 4070:
 *   same GPU, same build: 5 verify runs x 6 scenes and the record-time determinism check, all exactly 0;
 *   same build on the other GPU (AMD iGPU): mean 0.075-0.132, bad 0.00% (refused anyway by gpu.json);
 *   LIGHTING.EMISSIVE_GAIN 1.2 -> 1.1: battle_frozen mean 0.241 (biomes 0-0.013, they hold few effects), bad 0.00%.
 * Same-GPU noise is 0, so the limits are the smallest step the printout resolves above it, not a noise multiple:
 * mean 0.01 (EMISSIVE_GAIN 1.1 turns VOID, MAGMA and battle_frozen red; ICE 0.002 still passes), bad 0.01% (about
 * 92 px of 1280x720 off by >24). A change below both on every scene passes; tighten to 0 only if hours-later runs
 * stay at 0 (re-measured after the next package, WORKLOG §2 DW/DX).
 */
const LIT_LIMITS = { meanAbsDiff: 0.01, badPixelPct: 0.01 };
const LIMITS = isLit ? LIT_LIMITS : C2D_LIMITS;

const launchBrowser = async () => {
    // Both sets pin the high-performance GPU (dual-GPU machine). The Canvas 2D numbers depend on which GPU rasterizes:
    // forced AMD iGPU gives VOID 0.295 / battle_frozen 0.160, the RTX 4070 0.207 / 0.000; unpinned runs on 2026-11-28
    // gave both families (0.296 / 0.177 before 18:41, 0.207 / 0.000 after 19:43), so the unpinned choice is inferred to
    // have switched (WORKLOG §2 DW). The lit set needs it regardless: shader output is GPU-specific.
    // Text anti-aliasing pin (docs/plans/fidelity-text.md): Chromium on Windows takes the canvas text gamma/contrast
    // from the registry/DirectWrite of whichever display is primary at launch (ui/gfx/font_util_win.cc), so glyph
    // coverage can change with the display topology (observed 2026-11-29 ~01:30: VOID 0.207 -> 0.208, battle_frozen
    // 0.000 -> 0.018; the topology change itself is inferred, not proven). Disabling this feature makes Skia use its
    // compiled-in constants instead. It does not pin ClearType on/off, pixel geometry or hinting (still read from the
    // system); residual vs the old baseline and daytime checks: docs/plans/fidelity-text.md.
    const args = [
        '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu',
        '--disable-features=UseGammaContrastRegistrySettings',
    ];
    if (process.env.E2E_BROWSER_PATH) {
        return chromium.launch({ executablePath: process.env.E2E_BROWSER_PATH, headless: true, args });
    }
    for (const channel of ['msedge', 'chrome']) {
        try { return await chromium.launch({ channel, headless: true, args }); } catch { /* next */ }
    }
    throw new Error('No Edge/Chrome found. Install one or set E2E_BROWSER_PATH.');
};

const server = await createServer({
    server: { port: 3196, strictPort: false, host: '127.0.0.1' },
    logLevel: 'error',
});
await server.listen();
const baseUrl = server.resolvedUrls.local[0];
const browser = await launchBrowser();

const createHarnessContext = async () => {
    const ctx = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();

    // Deterministic init script
    await page.addInitScript(() => {
        let seed = 1337;
        function mulberry32() {
            let t = (seed += 0x6D2B79F5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }
        Math.random = mulberry32;
        let syntheticTime = 1000.0;
        window.__resetSeed = (s = 1337) => { window.__TACTICAL_ENGINE__?.seedSimulation?.(s); /* 模擬流與 Math.random 分離，需一併重設 */
            seed = s;
            syntheticTime = 1000.0;
        };
        Date.now = () => Math.floor(syntheticTime);
        performance.now = () => syntheticTime;

        let rafId = 0;
        const rafCallbacks = new Map();
        window.requestAnimationFrame = (cb) => {
            const id = ++rafId;
            rafCallbacks.set(id, cb);
            return id;
        };
        window.cancelAnimationFrame = (id) => {
            rafCallbacks.delete(id);
        };

        window.__stepFrames = (n = 1) => {
            for (let i = 0; i < n; i++) {
                syntheticTime += 16.666666666666668;
                const callbacks = Array.from(rafCallbacks.entries());
                rafCallbacks.clear();
                for (const [, cb] of callbacks) {
                    cb(syntheticTime);
                }
            }
        };

        // Comparison helper executed in page context
        window.__compareImageData = (currentDataUrl, baselineDataUrl) => {
            return new Promise((resolve, reject) => {
                const imgCurr = new Image();
                const imgBase = new Image();
                let loaded = 0;
                const onLoaded = () => {
                    loaded++;
                    if (loaded < 2) return;
                    const w = imgCurr.naturalWidth || imgCurr.width;
                    const h = imgCurr.naturalHeight || imgCurr.height;
                    const c1 = document.createElement('canvas');
                    const c2 = document.createElement('canvas');
                    c1.width = w; c1.height = h;
                    c2.width = w; c2.height = h;
                    const ctx1 = c1.getContext('2d');
                    const ctx2 = c2.getContext('2d');
                    ctx1.drawImage(imgCurr, 0, 0);
                    ctx2.drawImage(imgBase, 0, 0);
                    const d1 = ctx1.getImageData(0, 0, w, h).data;
                    const d2 = ctx2.getImageData(0, 0, w, h).data;

                    let sumDiff = 0;
                    let badPixels = 0;
                    let strictSum = 0;
                    let strictBad = 0;
                    const totalPixels = w * h;

                    for (let i = 0; i < d1.length; i += 4) {
                        const px = (i / 4) % w;
                        const py = Math.floor((i / 4) / w);

                        let bestAvg = (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i+1] - d2[i+1]) + Math.abs(d1[i+2] - d2[i+2])) / 3;
                        let bestDr = Math.abs(d1[i] - d2[i]);
                        let bestDg = Math.abs(d1[i+1] - d2[i+1]);
                        let bestDb = Math.abs(d1[i+2] - d2[i+2]);
                        // Strict (no neighbourhood alignment) metrics, reported for transparency.
                        strictSum += bestAvg;
                        if (bestDr > 24 || bestDg > 24 || bestDb > 24) strictBad++;

                        // 3x3 neighborhood alignment for subpixel float jitter
                        for (let dy = -1; dy <= 1; dy++) {
                            for (let dx = -1; dx <= 1; dx++) {
                                if (dx === 0 && dy === 0) continue;
                                const nx = px + dx, ny = py + dy;
                                if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                                    const nIdx = (ny * w + nx) * 4;
                                    const ndr = Math.abs(d1[i] - d2[nIdx]);
                                    const ndg = Math.abs(d1[i+1] - d2[nIdx+1]);
                                    const ndb = Math.abs(d1[i+2] - d2[nIdx+2]);
                                    const navg = (ndr + ndg + ndb) / 3;
                                    if (navg < bestAvg) {
                                        bestAvg = navg;
                                        bestDr = ndr;
                                        bestDg = ndg;
                                        bestDb = ndb;
                                    }
                                }
                            }
                        }

                        sumDiff += bestAvg;
                        if (bestDr > 24 || bestDg > 24 || bestDb > 24) {
                            badPixels++;
                        }
                    }

                    const meanAbsDiff = +(sumDiff / totalPixels).toFixed(4);
                    const badPixelPct = +((badPixels / totalPixels) * 100).toFixed(4);
                    resolve({
                        meanAbsDiff, badPixelPct, totalPixels, w, h,
                        strictMeanAbsDiff: +(strictSum / totalPixels).toFixed(4),
                        strictBadPixelPct: +((strictBad / totalPixels) * 100).toFixed(4),
                    });
                };
                imgCurr.onload = onLoaded;
                imgBase.onload = onLoaded;
                imgCurr.onerror = reject;
                imgBase.onerror = reject;
                imgCurr.src = currentDataUrl;
                imgBase.src = baselineDataUrl;
            });
        };
    });

    // lit=0: the Canvas 2D set (ADR 0029); --lit: the lighting set, which must really run the pass (no silent fallback).
    await page.goto(pinRenderer(`${baseUrl}?quality=0&mute&lit=${isLit ? 1 : 0}`), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 10000 }).catch(() => {});
    if (isLit) {
        await page.waitForFunction(() => window.__LIGHTING__ && window.__LIGHTING__ !== 'loading', null, { timeout: 10000 });
        const state = await page.evaluate(() => window.__LIGHTING__);
        if (!state.startsWith('active')) throw new Error(`--lit: lighting pass not active (${state})`);
    }
    // 開頭的展示戰鬥在模擬流種子化前會借用 Math.random，與特效抽籤共用同一條序列：特效改動會讓展示單位走位不同、
    // 鏡頭停在別處，第一個擷取的場景（VOID）因鏡頭還沒收斂而整張偏移。一開始就種子化，讓擷取與特效抽籤脫鉤。
    await page.evaluate(() => window.__resetSeed(1337));
    // Step a few frames to let React and ResizeObserver mount
    await page.evaluate(() => window.__stepFrames(10));
    // Enter manual mode
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__stepFrames(10));

    return { ctx, page };
};

/**
 * 擷取前固定地圖尺寸與版面：開機時 MapGenerator.randomize 用的是種子化前的 Math.random，
 * 任何模組載入時的亂數呼叫增減（例：2026-10-19 拿掉 SkillSequences 的載入期亂數）都會換掉整張地圖。
 * 值＝既有基準擷取時的設定（引擎預設），固定後基準與模組載入順序脫鉤。
 */
const FIDELITY_MAP = { w: 12, h: 8, layout: 'POINTY' };
const FIDELITY_WARMUP_CAPTURES = 8;

const captureScene = async (page, sid) => {
    const cfg = await page.evaluate(async ({ sceneId, map }) => {
        window.__resetSeed(1337);
        const mod = await import('/data/scenes.ts');
        const e = window.__TACTICAL_ENGINE__;
        const s = mod.SCENE_DB.find((x) => x.id === sceneId);
        e.currentScene = s;
        Object.assign(e.mapConfig, map);
        e.map.rebuildMap(e);
        return JSON.stringify(e.mapConfig);
    }, { sceneId: sid, map: FIDELITY_MAP });
    if (process.env.FIDELITY_PRINT_MAP) console.log('[fidelity-map]', sid, cfg);
    await page.evaluate(() => window.__stepFrames(30));
    return await page.evaluate(() => {
        const c = document.querySelector('canvas');
        return c ? c.toDataURL('image/png') : null;
    });
};

const captureBattleFrozen = async (page) => {
    const cfgB = await page.evaluate(async (map) => {
        window.__resetSeed(42);
        const mod = await import('/data/scenes.ts');
        const e = window.__TACTICAL_ENGINE__;
        e.currentScene = mod.SCENE_DB[0];
        Object.assign(e.mapConfig, map);
        e.map.rebuildMap(e);
        return JSON.stringify(e.mapConfig);
    }, FIDELITY_MAP);
    if (process.env.FIDELITY_PRINT_MAP) console.log('[fidelity-map] battle_frozen', cfgB);
    await page.evaluate(() => window.__stepFrames(5));
    // 骰子的佈陣抽號走佈陣流（engine/math/rng.ts setupRandom，契約 S2），和模擬流分開：一併固定
    await page.evaluate(async () => (await import('/engine/math/rng.ts')).seedSetupStream(42));
    // Click dice button to generate battlefield and teams.
    // NOTE: Playwright's locator.click({ force: true }) silently does nothing under the synthetic
    // rAF/time harness (agents stayed 0 and the frame was an empty blurred scene), so dispatch a DOM click.
    const clicked = await page.evaluate((title) => {
        const btns = Array.from(document.querySelectorAll('button')).filter((b) => b.title === title);
        btns.forEach((b) => b.click());
        return btns.length;
    }, DICE_TITLE);
    if (clicked !== 1) throw new Error(`battle_frozen: dice button matched ${clicked} elements`);
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__stepFrames(5));
    // Synthetic rAF advances synchronously; let the current roster's image queue
    // finish before capturing, so this fixture never records procedural fallbacks.
    await page.evaluate(async () => {
        const { spriteAtlasStore } = await import('/engine/renderers/units/SpriteAtlasStore.ts');
        await spriteAtlasStore.readyPromise;
        if (!window.__UNIT_ASSETS_READY__) throw new Error('battle_frozen: roster atlases not ready');
    });
    // Start simulation
    await page.evaluate(() => {
        const e = window.__TACTICAL_ENGINE__;
        e?.play();
    });
    // 第一個 tick 備好單位要用的連續圖（抓檔與解碼是非同步的）；真玩時單位上場到第一次施放隔了真實時間，這裡等它們落定再往下走，
    // 凍結畫面才不會因為合成時間不經過任何 await 而讓小招的圖還沒解碼就畫成空的。
    await page.evaluate(async () => {
        window.__stepFrames(1);
        await (await import('/engine/renderers/vfxparts/FilmSheets.ts')).filmsSettled();
    });
    // Advance the remaining 119 frames (120 in total)
    await page.evaluate(() => window.__stepFrames(119));
    // Guard against a hollow capture: the scene must really contain units.
    const agentCount = await page.evaluate(() => window.__TACTICAL_ENGINE__.agents.length);
    if (agentCount < 2) throw new Error(`battle_frozen: expected units on the field, got ${agentCount}`);
    return await page.evaluate(() => {
        const c = document.querySelector('canvas');
        return c ? c.toDataURL('image/png') : null;
    });
};

/** WebGL renderer string (UNMASKED_RENDERER_WEBGL) from a throwaway context, not the game's canvas. */
const readGpu = (page) => page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gpu;
});

const pngBuffer = (dataUrl) => Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');

try {
    const { ctx, page } = await createHarnessContext();
    const sceneIds = await page.evaluate(async () => {
        return (await import('/data/scenes.ts')).SCENE_DB.map((x) => x.id);
    });
    const gpu = await readGpu(page);
    console.log(`[fidelity] set=${SET_NAME} gpu: ${gpu}`);
    if (isLit && isRecord) writeFileSync(GPU_META, `${JSON.stringify({ gpu }, null, 2)}\n`);
    if (isLit && !isRecord && existsSync(GPU_META)) {
        const recorded = JSON.parse(readFileSync(GPU_META, 'utf8')).gpu;
        if (recorded !== gpu) throw new Error(`--lit: set recorded on "${recorded}", this run is on "${gpu}"; shader output is not comparable across GPUs`);
    }
    // 暖機：先丟掉一張，讓鏡頭從展示戰鬥收斂到固定地圖（第一張擷取原本會因鏡頭起點不同而整張偏移）。
    // __resetSeed 會把合成時間重設，漂浮地圖的起伏相位不受暖機影響。
    // 一張不夠：鏡頭還沒收斂時，第一個場景的基準會跟著展示戰鬥的亂數走（2026-11-02 VOID 因此隨行為樹節點數變動）。
    for (let i = 0; i < FIDELITY_WARMUP_CAPTURES; i++) await captureScene(page, sceneIds[0]);

    if (isRecord) {
        console.log('== RECORDING FIDELITY BASELINE PNGs ==');
        for (const sid of sceneIds) {
            const dest = join(BASELINE_DIR, `${sid}.png`);
            if (existsSync(dest)) {
                console.log(`Skipping existing scene baseline: ${sid}`);
                continue;
            }
            console.log(`Recording scene: ${sid}`);
            const dataUrl = await captureScene(page, sid);
            if (!dataUrl) throw new Error(`Failed to capture canvas for ${sid}`);
            const buf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
            writeFileSync(dest, buf);
        }

        // Test determinism of battle_frozen across two separate context runs
        console.log('Recording and testing determinism of: battle_frozen');
        await ctx.close();
        const h1 = await createHarnessContext();
        const shot1 = await captureBattleFrozen(h1.page);
        await h1.ctx.close();

        // Fresh context for run 2
        const h2 = await createHarnessContext();
        const shot2 = await captureBattleFrozen(h2.page);

        // Compare shot1 and shot2
        const check = await h2.page.evaluate(({ s1, s2 }) => window.__compareImageData(s1, s2), { s1: shot1, s2: shot2 });
        await h2.ctx.close();

        console.log(`battle_frozen determinism check: meanAbsDiff=${check.meanAbsDiff}, badPixelPct=${check.badPixelPct}%`);
        if (check.meanAbsDiff === 0 && check.badPixelPct === 0) {
            const buf = Buffer.from(shot1.replace(/^data:image\/png;base64,/, ''), 'base64');
            writeFileSync(join(BASELINE_DIR, 'battle_frozen.png'), buf);
            console.log('PASS: battle_frozen is 100% pixel-identical across runs -> recorded.');
        } else {
            console.log(`WARN: battle_frozen is not deterministic (meanAbsDiff=${check.meanAbsDiff}, badPixelPct=${check.badPixelPct}%). Excluding battle_frozen from baseline.`);
        }

        console.log(`\n[RECORD COMPLETE] Baseline recorded to tools/ui-e2e/baseline/${SET_NAME}/`);
    } else {
        console.log('== VERIFYING FIDELITY AGAINST BASELINE ==');
        let failed = false;
        const allScenes = [...sceneIds];
        if (existsSync(join(BASELINE_DIR, 'battle_frozen.png'))) {
            allScenes.push('battle_frozen');
        }

        for (const sid of allScenes) {
            const baselinePath = join(BASELINE_DIR, `${sid}.png`);
            if (!existsSync(baselinePath)) {
                console.error(`ERROR: Baseline not found: ${baselinePath}`);
                failed = true;
                continue;
            }
            const baselineBase64 = readFileSync(baselinePath).toString('base64');
            const baselineDataUrl = `data:image/png;base64,${baselineBase64}`;

            let currentDataUrl;
            if (sid === 'battle_frozen') {
                // Fresh context: battle_frozen must not inherit engine/camera/time state from the scene captures above.
                const hb = await createHarnessContext();
                currentDataUrl = await captureBattleFrozen(hb.page);
                await hb.ctx.close();
            } else {
                currentDataUrl = await captureScene(page, sid);
            }

            const diff = await page.evaluate(
                ({ curr, base }) => window.__compareImageData(curr, base),
                { curr: currentDataUrl, base: baselineDataUrl }
            );

            const isPass = diff.meanAbsDiff <= LIMITS.meanAbsDiff && diff.badPixelPct <= LIMITS.badPixelPct;
            const status = isPass ? 'PASS' : 'FAIL';
            const label = isLit ? 'fidelity-lit' : 'fidelity';
            console.log(`[${label}] ${sid.padEnd(16)}: meanAbsDiff=${diff.meanAbsDiff.toFixed(3)} (<= ${LIMITS.meanAbsDiff}), badPixelPct=${diff.badPixelPct.toFixed(2)}% (<= ${LIMITS.badPixelPct}%) | strict(no alignment): mean=${diff.strictMeanAbsDiff} bad=${diff.strictBadPixelPct}% -> ${status}`);
            writeFileSync(join(OUT_DIR, `${sid}_curr.png`), pngBuffer(currentDataUrl));

            if (!isPass) {
                failed = true;
                const outPath = join(OUT_DIR, `${sid}_diff_curr.png`);
                writeFileSync(outPath, pngBuffer(currentDataUrl));
                console.error(`  -> Saved failed frame to ${outPath}`);
            }
        }

        await ctx.close();
        if (failed) {
            console.error('\nFAIL: Fidelity guardrail failed. Frame difference exceeds threshold.');
            process.exit(1);
        } else {
            console.log('\nALL FIDELITY CHECKS PASSED.');
        }
    }
} finally {
    await browser.close();
    await server.close();
}
