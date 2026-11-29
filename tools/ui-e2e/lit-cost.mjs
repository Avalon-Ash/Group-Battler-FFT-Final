/**
 * Lighting pass cost breakdown (ADR 0029 / 0030; plan docs/plans/lighting-cost.md, package C0).
 *
 * One deterministic frozen battle (the fidelity fixture: seeded clock, seeded roster, fixed map) is rendered for a
 * fixed number of frames with parts of the lighting pass switched off, one variant per fresh page, so every variant
 * renders exactly the same frames. Frames are stepped synchronously (no vsync, no rAF pacing); after each window the
 * GPU is forced to finish (the main canvas is uploaded to a 1x1 WebGL read-back), so the window time covers both the
 * Canvas 2D / JS work and the queued GPU work.
 *
 * Run:
 *   node tools/ui-e2e/lit-cost.mjs [--size 2560x1440] [--frames 120] [--windows 3] [--warmup 150] [--only a,b] [--repeat 1] [--no-warm-page] [--shot]
 *     [--ult <skillId> [--ult-nocast]] [--tag <name>] [--paired] [--fresh-browser]
 * An untimed 'full' page runs first (the first page of a run measures ~1 ms slow); full_again / direct_again repeat
 * the two references on later pages so one run shows its own page-to-page noise.
 * Variants compose with '+' in --only (e.g. no_fx_tag+terrain_no_drape): each part is installed in order and wraps
 * what the previous part left, so a ladder of removals can be measured on one page each. A combination is direct
 * (unlit) when its first part is.
 * --ult <skillId> (plan docs/plans/gpu-vfx-mask.md §4): same frozen battle, but right after the untimed window one
 * alive unit of the skill's team is given that skill (its ULT slot) with full mana and made to cast it at the nearest
 * enemy; use short windows (e.g. --frames 20 --windows 8) and read the 'peak' column. --ult-nocast leaves the scene
 * untouched (the control, same windows). The run fails when a cast did not start or did not finish inside the timed windows.
 * Output:
 *   tools/ui-e2e/out/lit-cost.json and a table: ms per frame for each variant, its noise (largest spread of one window
 *   position over the --repeat pages),
 *   and the difference from the full lighting pass.
 * Exit code 1 when: the GPU is not the RTX card, the lighting pass is not active, the scene differs between variants
 * (op counts), a mask redraw saw a different number of glow parts than the world draw (ADR 0031), or any page logs
 * an error.
 *
 * The variants patch the live LightingPass / RenderDispatcher by member name. A renamed member fails the run loudly
 * (the patch asserts the member exists) rather than silently measuring the unpatched path.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { assertMainGpu, clickDice, getEnvInfo, launchBrowser } from './lib/perf-common.mjs';
import { openFrozenPage, rebuildFrozenMap } from './lib/frozen-battle.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, 'out');
mkdirSync(out, { recursive: true });
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback; };
const [W, H] = arg('--size', '2560x1440').split('x').map(Number);
const FRAMES = Number(arg('--frames', 120));
const WINDOWS = Number(arg('--windows', 3));
const WARMUP = Number(arg('--warmup', 150));
const only = arg('--only', '').split(',').filter(Boolean);
const REPEAT = Number(arg('--repeat', 1));
const ULT = arg('--ult', '');
const ULT_CAST = !argv.includes('--ult-nocast');
/** Roster seed: 20 units on the board (asserted below, so a changed dealer cannot silently shrink the scene). */
const ROSTER_SEED = 42;
const MIN_UNITS = 8;
// P4 extra lights / glows: ground-plane radius (world px, about a large glow part), light height and intensity, and
// the side of the baked glow sprite (device px). Passed into the page with the variant id.
const P4 = { RADIUS: 100, LIGHT_Z: 40, INTENSITY: 2, SPRITE_PX: 128 };

/** id → what is switched off. 'full' is the shipped lighting pass; 'direct' is the Canvas 2D path (lit=0). */
const VARIANTS = {
    full: 'lighting as shipped',
    direct: 'no lighting: Canvas 2D direct path',
    offscreen_only: 'world drawn offscreen; no masks, no GL',
    no_gl: 'masks drawn; no uploads, no GL',
    no_tag: 'no masks (tag skipped): no lights, no casters',
    no_unit_tag: 'tag skips units',
    no_obstacle_tag: 'tag skips obstacles',
    no_terrain_tag: 'tag skips terrain ops (overlays, ground drape)',
    no_vfx_tag: 'tag skips VFX / projectile / hazard / aura / overlay ops',
    item_no_cut: 'upright items: not cut out of the VFX and info masks',
    item_no_info_cut: 'upright items: not cut out of the info mask (still cut out of the VFX mask)',
    item_no_glow_cut: 'upright items: not cut out of the VFX mask (still cut out of the info mask)',
    no_upload: 'GL runs on stale textures: no canvas uploads',
    no_back_upload: 'only the background (main canvas) upload skipped',
    no_mask_upload: 'only the two mask uploads (glow, info) skipped; the geometry mask is drawn by GL (ADR 0032)',
    no_world_upload: 'only the world canvas upload skipped',
    terrain_no_overlay: 'terrain tag: base overlays (status, zone, tile light) not drawn into the info mask',
    terrain_no_drape: 'terrain tag: ground drape not drawn into the VFX mask',
    mask_upload_twice: 'each of the two canvas masks uploaded twice per frame (diagnosis: per-upload cost vs rasterising)',
    no_flip: 'uploads without UNPACK_FLIP_Y_WEBGL (picture upside down; diagnosis of the copy path)',
    drape_upload_only: 'VFX mask: no drape draws; instead every drape layer canvas used this frame is uploaded to a texture',
    drape_no_blit: 'VFX mask: ground drape flat-plane blits skipped (raised-plane pieces still drawn)',
    drape_no_plane: 'VFX mask: ground drape raised-plane pieces skipped (flat-plane blits still drawn)',
    drape_so: 'ground-drape blits into the VFX mask keep source-over (no blend switch per blit)',
    drape_so_first: 'drape_so, and terrain-op mask draws replayed first and contiguous',
    tag_terrain_first: 'mask draws replayed after the world: terrain ops first (contiguous drape blits), then the rest',
    tag_deferred: 'same mask draws in the same order, all replayed after the world (no interleaving)',
    no_lights: 'point-light pass gets 0 lights',
    part_light_off: 'Q2 (ADR 0031): glow parts stay glow sprites (LIGHTING.PART_LIGHT.MAX = 0, the look before C2)',
    lights16: 'P4: 16 extra point lights (with the ground shadow walk), radius P4.RADIUS',
    lights32: 'P4: 32 extra point lights (shadow)',
    lights64: 'P4: 64 extra point lights (shadow)',
    lights64_wide: 'P4: 64 extra point lights (shadow), radius of a unit light',
    lightsns0: 'P4: light shader without the shadow walk (STEPS 0), no extra lights (base of the lightsns rows)',
    lightsns16: 'P4: light shader without the shadow walk, 16 extra lights',
    lightsns32: 'P4: light shader without the shadow walk, 32 extra lights',
    lightsns64: 'P4: light shader without the shadow walk, 64 extra lights',
    glow16: 'P4: 16 extra glow sprites, drawn into the world (lighter) and the VFX mask like a glow part',
    glow32: 'P4: 32 extra glow sprites',
    glow64: 'P4: 64 extra glow sprites',
    full_no_vfx: 'lighting on; VFX-type ops not drawn at all',
    direct_no_vfx: 'direct path; VFX-type ops not drawn',
    full_again: 'lighting as shipped, measured again on a later page (page-to-page noise within one run)',
    direct_again: 'Canvas 2D direct path, measured again on a later page',
    // ── vfx-mask-plan (docs/plans/gpu-vfx-mask.md): breakdown ladder and the ground-drape hypotheses ──
    no_fx_tag: 'tag skips VFX / projectile / hazard / aura ops (OVERLAY still drawn into the info mask)',
    no_overlay_tag: 'tag skips OVERLAY ops (range, telegraph, zone tiles into the info mask)',
    no_particle_tag: 'tag skips VFX ops only (particles / parts into the VFX mask)',
    no_hazard_tag: 'tag skips HAZARD ops only',
    no_aura_tag: 'tag skips AURA ops only',
    no_projectile_tag: 'tag skips PROJECTILE ops only',
    no_gl_draws: 'every GL draw call skipped (geometry mask, casters, lights, shade, bloom, composite); uploads still run',
    gl_no_post: 'GL draws of the bloom / glow-light programs (bright pass, blur) skipped',
    gl_no_shade: 'GL draw of the shade program skipped',
    direct_no_drape: 'direct path; ground drape not drawn at all',
    full_no_drape: 'lighting on; ground drape not drawn at all (world and VFX mask)',
    drape_dose25: 'VFX mask: ground drape drawn on 1/4 of the tiles (fixed hash of q, r); dose-response',
    drape_dose50: 'VFX mask: ground drape drawn on 2/4 of the tiles',
    drape_dose75: 'VFX mask: ground drape drawn on 3/4 of the tiles',
    drape_static_src: 'VFX mask: same drape draw calls, but each source canvas is swapped for a same-size canvas that is never redrawn',
    drape_one_src: 'VFX mask: same drape draw calls, all reading one canvas that is never redrawn',
    drape_small_src: 'VFX mask: same drape draw calls and source count, sources swapped for never-redrawn canvases of 1/4 the pixels',
    drape_plane_noclip: 'VFX mask: raised-plane (cast ring) pieces without the clip (save / restore kept)',
    drape_plane_bare: 'VFX mask: raised-plane pieces without save, path, clip, restore (the drawImage only)',
    drape_smooth_off: 'VFX mask: ground drape drawn with imageSmoothingEnabled = false (downscale filter)',
    drape_compose_only: 'ground drape on every canvas: plane canvases composed, no per-tile blits (raised planes not drawn)',
    drape_no_hexmask: 'ground drape on the world (or main) canvas: blits read the unmasked composed canvas (no 3-colour hex layers; wrong picture); the VFX mask stream clips in GL and is unchanged (ADR 0034)',
    drape_one_src_all: 'ground drape on every canvas: same blits, all reading one canvas that is never redrawn',
    drape_hexclip_all: 'ground drape on every canvas: no 3-colour hex layers, each tile blit clipped by its hexagon path (candidate fix)',
    drape_cap512: 'ground drape offscreen canvases capped at 512 px a side (GROUND_DRAPE.MAX_CANVAS_PX)',
    count_glow: 'diagnostic, not a timing: counts what is drawn into the VFX mask per frame (drawImage, sources, save, clip, area) by phase',
    mask_time: 'diagnostic, not a timing: per frame ms of the mask stream work: tag of effect ops, drape maskOnTile (JS), stream render (gl.finish before and after)',
    mask_compare: 'diagnostic, not a timing: every frame the VFX mask is also drawn the Canvas 2D way (before ADR 0034) and compared with the mask stream r channel, interior vs edge',
    last_stand: 'every OVERLAY op also draws the last-stand hex (fill + outline stroke); a scene check for the recorder fill / stroke (S3), not a timing',
    mask_compare_info: 'diagnostic, not a timing: mask_compare for the info mask: drawn the Canvas 2D way (before S3) and compared with the mask stream g channel (or, on code before S3, with the info mask canvas itself: calibration)',
};
// --only keeps the table order for single variants; '+' combinations follow in the given order
for (const id of only) for (const part of id.split('+')) if (!VARIANTS[part]) throw new Error(`unknown variant ${part}`);
// The vfx-mask-plan variants run only when named in --only, so a run without --only measures the same set as before
const OPT_IN = new Set(Object.keys(VARIANTS).slice(Object.keys(VARIANTS).indexOf('no_fx_tag')));
const ids = [...Object.keys(VARIANTS).filter((id) => only.length ? only.includes(id) || id === 'full' : !OPT_IN.has(id)), ...only.filter((id) => id.includes('+'))];
const describeVariant = (id) => id.split('+').map((part) => VARIANTS[part]).join(' + ');

/** Runs in the page: install the variant (or nothing for 'full' / 'direct'); 'a+b' installs a, then b on top of it. */
async function install({ id, P4 }) {
    const { RADIUS: P4_RADIUS, LIGHT_Z: P4_LIGHT_Z, INTENSITY: P4_INTENSITY, SPRITE_PX: P4_SPRITE_PX } = P4;
    const { RenderDispatcher } = await import('/engine/renderers/RenderDispatcher.ts');
    const { RenderOpType: T } = await import('/engine/renderers/RenderList.ts');
    const isVfx = (op) => op.type === T.VFX || op.type === T.PROJECTILE || op.type === T.HAZARD || op.type === T.AURA || op.type === T.OVERLAY;
    const isFx = (op) => op.type === T.VFX || op.type === T.PROJECTILE || op.type === T.HAZARD || op.type === T.AURA;
    const skipVfxDraws = () => {
        const dispatch = RenderDispatcher.dispatch;
        if (typeof dispatch !== 'function') throw new Error('RenderDispatcher.dispatch missing');
        RenderDispatcher.dispatch = function (ctx, op, ...rest) { if (isVfx(op)) return; return dispatch.call(this, ctx, op, ...rest); };
    };
    const engine = window.__TACTICAL_ENGINE__;
    const drapeLayer = () => {
        const drape = engine.renderer.pipeline.groundDrape;
        for (const m of ['drawOnTile', 'maskOnTile', 'blitPlane', 'blit', 'drawPlaneOnTile']) if (typeof drape?.[m] !== 'function') throw new Error(`GroundDrapeLayer.${m} missing`);
        return drape;
    };
    const parts = id.split('+');
    const lit = !parts[0].startsWith('direct');
    let pass = null, proto = null;
    if (lit) {
        const { getLightingPass } = await import('/engine/renderers/lighting/LightingGate.ts');
        pass = getLightingPass();
        if (!pass) throw new Error('lighting pass not loaded');
        proto = Object.getPrototypeOf(pass);
        for (const m of ['tag', 'present', 'upload', 'blitUnlit']) if (typeof proto[m] !== 'function') throw new Error(`LightingPass.${m} missing`);
    }
    // Each part wraps what is installed now (the prototype's method, or the previous part's wrapper)
    const tagUnless = (skip) => { const prev = pass.tag; pass.tag = function (op, ...rest) { if (skip(op)) return; return prev.call(this, op, ...rest); }; };
    // Same, but a skipped op still does tag's glow-part hand-off (its world-pass part lights are not passed on to the
    // next op's mask redraw, which would count as a mismatch, ADR 0031); for skipping ops whose neighbours are redrawn
    const tagSkipping = (skip) => {
        const prev = pass.tag;
        pass.tag = function (op, ...rest) {
            if (!skip(op)) return prev.call(this, op, ...rest);
            this.checkPartRedraw();
            this.maskQuota = this.partSinceTag = this.partWorldCalls = this.partMaskCalls = this.opWorldCalls = 0;
        };
    };
    const blitOnly = () => { pass.present = function (main) { this.blitUnlit(main); }; };
    /** Replay queued tag calls after the world is drawn (hypothesis tests on the order of mask draws) */
    const deferTags = (order) => {
        const prevTag = pass.tag, prevPresent = pass.present;
        const queue = [];
        pass.tag = function (...a) { queue.push(a); };
        pass.present = function (...a) {
            for (const args of order(queue)) prevTag.apply(this, args);
            queue.length = 0;
            return prevPresent.apply(this, a);
        };
    };
    const terrainFirst = (queue) => [...queue.filter((a) => a[0].type === T.TERRAIN), ...queue.filter((a) => a[0].type !== T.TERRAIN)];
    /** GL draw calls skipped while one of `programs` is current (null: all) */
    const skipGlDraws = (programs) => {
        const gl = pass.gl;
        let current = null;
        const use = gl.useProgram.bind(gl);
        gl.useProgram = (p) => { current = p; use(p); };
        const skip = () => programs === null || programs.includes(current);
        for (const m of ['drawArrays', 'drawArraysInstanced']) {
            const f = gl[m].bind(gl);
            gl[m] = (...a) => { if (!skip()) f(...a); };
        }
    };
    /**
     * Ground drape: wrap one method for the VFX mask pass only (`run(original, ctx, args)`); the world pass is unchanged.
     * The VFX mask is the GL mask stream (ADR 0034): its pass enters through maskOnTile(sink, ...) (wrapped when the
     * variant names drawOnTile; `ctx` is then the sink) and calls blitPlane / blit / drawPlaneOnTile with ctx === null.
     * Variants that draw on the mask's ctx therefore throw (there is no Canvas 2D VFX mask left to measure).
     */
    const onGlowDrape = (method, run) => {
        const drape = drapeLayer();
        if (method === 'drawOnTile') {
            const f = drape.maskOnTile;
            drape.maskOnTile = function (sink, ...rest) { return run((...a) => f.call(this, ...a), sink, rest); };
            return;
        }
        const f = drape[method];
        drape[method] = function (ctx, ...rest) {
            if (ctx !== null) return f.call(this, ctx, ...rest);
            return run((...a) => f.call(this, ...a), ctx, rest);
        };
    };
    /** Variants that patch the Canvas 2D VFX mask: gone since ADR 0034 (the VFX mask is the GL mask stream) */
    const needGlowCtx = (part) => { if (!pass.glowCtx) throw new Error(`variant ${part} measures the Canvas 2D VFX mask, which the mask stream replaced (ADR 0034)`); };
    /** Stable per-tile bucket 0..3 for the dose-response variants */
    const bucket = (op) => (((op.tq * 7 + op.tr * 13) % 4) + 4) % 4;

    async function one(part) {
        switch (part) {
            case 'full': case 'full_again': case 'direct': case 'direct_again': return;
            case 'direct_no_vfx': case 'full_no_vfx': skipVfxDraws(); return;
            case 'direct_no_drape': case 'full_no_drape': { const drape = drapeLayer(); drape.drawOnTile = () => {}; drape.maskOnTile = () => {}; return; }
            // Ground drape on every canvas (world or main, and the VFX mask); usable after 'direct' or 'full'
            case 'drape_compose_only': { const drape = drapeLayer(); drape.blitPlane = () => {}; drape.drawPlaneOnTile = () => {}; return; }
            case 'drape_no_hexmask': {
                const drape = drapeLayer();
                if (typeof drape.maskedLayer !== 'function') throw new Error('GroundDrapeLayer.maskedLayer missing');
                drape.maskedLayer = function (e) { return e.canvas; };
                return;
            }
            case 'drape_one_src_all': {
                const drape = drapeLayer();
                const realDraw = CanvasRenderingContext2D.prototype.drawImage;
                let single = null;
                const pick = (src) => {
                    if (!single || single.width < src.width || single.height < src.height) {
                        single = document.createElement('canvas');
                        single.width = Math.max(src.width, single.width); single.height = Math.max(src.height, single.height);
                        const x = single.getContext('2d'); x.fillStyle = 'rgba(255,160,80,0.5)'; x.fillRect(0, 0, single.width, single.height);
                    }
                    return single;
                };
                for (const m of ['blitPlane', 'blit']) {
                    const f = drape[m];
                    drape[m] = function (ctx, ...rest) {
                        ctx.drawImage = function (src, ...a) { return realDraw.call(this, pick(src), ...a); };
                        try { return f.call(this, ctx, ...rest); } finally { delete ctx.drawImage; }
                    };
                }
                return;
            }
            case 'drape_hexclip_all': {
                // Candidate fix (same picture): no 3-colour hex layers; each per-tile blit reads the composed canvas inside a
                // hexagon path clip of that tile (the clip the layers replaced for iPhone, WORKLOG §2 BH)
                const [{ HexGeometry }, { GROUND_DRAPE }] = await Promise.all([import('/engine/graphics/utils/HexGeometry.ts'), import('/constants.ts')]);
                const drape = drapeLayer();
                drape.maskedLayer = function (e) { return e.canvas; };
                const clipped = (f, cx, cy) => function (ctx, ...rest) {
                    const [x, y, r, layout] = cx(rest);
                    ctx.save();
                    HexGeometry.traceHex(ctx, x, y, r + GROUND_DRAPE.CLIP_EXPAND_PX, true, layout);
                    ctx.clip();
                    try { return f.call(this, ctx, ...rest); } finally { ctx.restore(); }
                };
                // blitPlane(ctx, plane, op, snapX, topY, hexR, layout); blit(ctx, e, op, ox, oy, hexX, hexTopY, hexR, layout, t)
                drape.blitPlane = clipped(drape.blitPlane, (a) => [a[2], a[3], a[4], a[5]]);
                drape.blit = clipped(drape.blit, (a) => [a[4], a[5], a[6], a[7]]);
                return;
            }
            case 'drape_cap512': {
                // Drape offscreen canvases capped at 512 px a side (blurrier drape; diagnosis of the canvas-size dependence)
                const { GROUND_DRAPE } = await import('/constants.ts');
                GROUND_DRAPE.MAX_CANVAS_PX = 512;
                return;
            }
            case 'last_stand': {
                // Every OVERLAY op also draws the last-stand hex (fill + outline stroke) on every canvas it is dispatched
                // to: puts the recorder's fill / stroke path (S3) in a real browser; combine with mask_compare_info
                const dispatch = RenderDispatcher.dispatch;
                RenderDispatcher.dispatch = function (ctx, op, ...rest) {
                    if (op.type === T.OVERLAY) op.oLastStand = true;
                    return dispatch.call(this, ctx, op, ...rest);
                };
                return;
            }
        }
        if (!pass) throw new Error(`variant ${part} needs the lighting pass (put a lit part first)`);
        switch (part) {
            case 'offscreen_only': pass.tag = () => {}; blitOnly(); break;
            case 'no_gl': blitOnly(); break;
            case 'no_tag': pass.tag = () => {}; break;
            // CORPSE: tag returns at once on code before feat/lit-defects 4a; after it corpses are tagged like units
            case 'no_unit_tag': tagUnless((op) => op.type === T.UNIT || op.type === T.CORPSE); break;
            case 'no_obstacle_tag': tagUnless((op) => op.type === T.OBSTACLE); break;
            case 'no_terrain_tag': tagUnless((op) => op.type === T.TERRAIN); break;
            case 'no_vfx_tag': tagUnless(isVfx); break;
            case 'no_fx_tag': tagSkipping(isFx); break;
            case 'no_overlay_tag': tagSkipping((op) => op.type === T.OVERLAY); break;
            case 'no_particle_tag': tagSkipping((op) => op.type === T.VFX); break;
            case 'no_hazard_tag': tagSkipping((op) => op.type === T.HAZARD); break;
            case 'no_aura_tag': tagSkipping((op) => op.type === T.AURA); break;
            case 'no_projectile_tag': tagSkipping((op) => op.type === T.PROJECTILE); break;
            case 'item_no_cut': case 'item_no_info_cut': case 'item_no_glow_cut': {
                // Upright cuts are recorder sessions started with destination-out, flushed into both stream channels
                // (VFX r and info g, since S3): drop the session, or keep only the other channel
                for (const m of ['record', 'flushRecorded']) if (typeof proto[m] !== 'function') throw new Error(`LightingPass.${m} missing`);
                if (pass.infoCtx) throw new Error('item_no_*cut: code before S3 (info mask canvas) is not supported by this tool version');
                const { MaskChannel } = await import('/engine/renderers/lighting/MaskStream.ts');
                const keep = { item_no_cut: 0, item_no_info_cut: MaskChannel.FX, item_no_glow_cut: MaskChannel.INFO }[part];
                const prevRecord = pass.record, prevFlush = pass.flushRecorded;
                let cut = false;
                pass.record = function (base, alpha, blend, role) { cut = blend === 'destination-out'; return prevRecord.call(this, base, alpha, blend, role); };
                pass.flushRecorded = function (channel, cutChannel) {
                    if (!cut) return prevFlush.call(this, channel, cutChannel);
                    cut = false;
                    if (keep) return prevFlush.call(this, (channel ?? MaskChannel.FX) & keep, (cutChannel ?? MaskChannel.FX) & keep);
                    this.recorder.end(); this.recorderRole = null; return 0;
                };
                break;
            }
            case 'no_upload': {
                // Let the first frame upload so the textures have storage, then freeze them (4 canvas uploads per frame:
                // world, background, VFX mask, info mask; the geometry mask is drawn by GL, ADR 0032)
                // (3 since ADR 0034: world, background, info mask; the VFX mask is the GL mask stream)
                // (2 since S3: world, background; the info mask is the stream's g channel)
                const UPLOADS_PER_FRAME = pass.infoCtx ? 3 : 2;
                let n = 0;
                const prev = pass.upload;
                pass.upload = function (...a) { if (n++ < UPLOADS_PER_FRAME) return prev.apply(this, a); };
                break;
            }
            case 'no_back_upload': case 'no_mask_upload': case 'no_world_upload': {
                // Skip the chosen textures after their first upload (so they have storage); the rest upload every frame
                const skip = { no_back_upload: ['backTex'], no_mask_upload: ['infoTex'], no_world_upload: ['worldTex'] }[part];
                for (const m of skip) if (!(m in pass)) throw new Error(`LightingPass.${m} missing`);
                const seen = new Set();
                const prev = pass.upload;
                pass.upload = function (tex, source) {
                    if (skip.some((m) => this[m] === tex)) { if (seen.has(tex)) return; seen.add(tex); }
                    return prev.call(this, tex, source);
                };
                break;
            }
            case 'terrain_no_overlay': {
                const { GridOverlays } = await import('/engine/renderers/grid/GridOverlays.ts');
                const draw = GridOverlays.drawOverlays;
                if (typeof draw !== 'function') throw new Error('GridOverlays.drawOverlays missing');
                // the info mask: the canvas before S3, the recorder (stream g channel) since; the world canvas still draws them
                const target = pass.infoCtx ? pass.infoCtx.canvas : pass.recorder?.canvas;
                if (!target) throw new Error('LightingPass info mask target missing (infoCtx or recorder)');
                GridOverlays.drawOverlays = function (ctx, ...rest) { if (ctx.canvas === target) return; return draw.call(this, ctx, ...rest); };
                break;
            }
            case 'terrain_no_drape': onGlowDrape('drawOnTile', () => {}); break;
            case 'mask_upload_twice': {
                // Diagnosis: is a mask upload's cost per upload (doubles) or the rasterising of its recorded draws (second is free)?
                if (!pass.infoTex) throw new Error('LightingPass.infoTex missing (no canvas mask left since S3)');
                const prev = pass.upload;
                pass.upload = function (tex, source) {
                    prev.call(this, tex, source);
                    if (tex === this.infoTex) prev.call(this, tex, source);
                };
                break;
            }
            case 'no_flip': {
                // Diagnosis: does UNPACK_FLIP_Y_WEBGL force a slower canvas-to-texture copy? (picture upside down; timing only)
                const gl = pass.gl;
                const prev = pass.upload;
                pass.upload = function (tex, source) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); prev.call(this, tex, source); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); };
                break;
            }
            case 'drape_upload_only': {
                // Feasibility of drawing the drape into the VFX mask on the GL side: no drape draws into the VFX mask, but
                // every drape layer canvas used this frame is uploaded to a texture (what a GL path would have to pay)
                const drape = drapeLayer();
                if (!(drape.planes instanceof Map) || !Array.isArray(drape.entries)) throw new Error('GroundDrapeLayer internals missing');
                onGlowDrape('drawOnTile', () => {});
                const gl = pass.gl;
                const texs = [];
                let uploads = 0;
                window.__drapeUploads = () => uploads;
                const prevPresent = pass.present;
                pass.present = function (...a) {
                    const layers = [];
                    for (const plane of drape.planes.values()) plane.layers.forEach((c, k) => { if (c && plane.layerStamps[k] === drape.stamp) layers.push(c); });
                    for (let i = 0; i < drape.count; i++) { const e = drape.entries[i]; if (!Number.isNaN(e.planeZ)) e.layers.forEach((c, k) => { if (c && e.layerStamps[k] === drape.stamp) layers.push(c); }); }
                    layers.forEach((c, i) => {
                        if (!texs[i]) texs[i] = gl.createTexture();
                        gl.bindTexture(gl.TEXTURE_2D, texs[i]);
                        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
                        uploads++;
                    });
                    return prevPresent.apply(this, a);
                };
                break;
            }
            // Split of terrain_no_drape: skip only the flat-plane blits, or only the raised-plane (cast ring) pieces, in the VFX mask
            case 'drape_no_blit': onGlowDrape('blitPlane', () => {}); break;
            case 'drape_no_plane': onGlowDrape('drawPlaneOnTile', () => {}); break;
            case 'drape_so': case 'drape_so_first': {
                // Hypothesis test: ground-drape blits into the VFX mask without switching the blend mode per blit
                // (screen and source-over give the same alpha), in order or grouped first
                onGlowDrape('blitPlane', (f, ctx, [plane, ...rest]) => {
                    const b = plane.blend; plane.blend = 'source-over';
                    try { return f(ctx, plane, ...rest); } finally { plane.blend = b; }
                });
                if (part === 'drape_so_first') deferTags(terrainFirst);
                break;
            }
            // Hypothesis test: all terrain-op mask draws (ground drape blits, base overlays) contiguous and first, then
            // the other ops in order; measures whether contiguous same-source blits get cheaper (not the shipped order)
            case 'tag_terrain_first': deferTags(terrainFirst); break;
            // Hypothesis test: same mask draws, same order, but all of them after the world is drawn (no interleaving
            // of world-canvas and mask-canvas draws)
            case 'tag_deferred': deferTags((queue) => queue); break;
            case 'no_gl_draws': skipGlDraws(null); break;
            case 'gl_no_post': skipGlDraws([pass.pBright.id, pass.pBlur.id]); break;
            case 'gl_no_shade': skipGlDraws([pass.pShade.id]); break;
            case 'drape_dose25': case 'drape_dose50': case 'drape_dose75': {
                const keep = { drape_dose25: 1, drape_dose50: 2, drape_dose75: 3 }[part];
                onGlowDrape('drawOnTile', (f, ctx, rest) => { if (bucket(rest[0]) < keep) return f(ctx, ...rest); });
                break;
            }
            case 'drape_static_src': case 'drape_one_src': case 'drape_small_src': {
                // Same drape draw calls into the VFX mask, but the source is a canvas nobody redraws: separates "the source
                // was redrawn this frame" (snapshot / flush of the drape layer) from the cost of the call itself
                const realDraw = CanvasRenderingContext2D.prototype.drawImage;
                const stand = new Map();
                const make = (w, h) => {
                    const c = document.createElement('canvas');
                    c.width = w; c.height = h;
                    const x = c.getContext('2d');
                    x.fillStyle = 'rgba(255,160,80,0.5)';
                    x.fillRect(0, 0, w, h);
                    return c;
                };
                let single = null;
                const pick = (src) => {
                    if (part === 'drape_one_src') {
                        if (!single || single.width < src.width || single.height < src.height) single = make(Math.max(src.width, single?.width ?? 0), Math.max(src.height, single?.height ?? 0));
                        return single;
                    }
                    const w = Math.ceil(src.width / k), h = Math.ceil(src.height / k);
                    let s = stand.get(src);
                    if (!s || s.width !== w || s.height !== h) { s = make(w, h); stand.set(src, s); }
                    return s;
                };
                // drape_small_src: stand-ins with a quarter of the pixels, the source rectangle scaled to match
                const k = part === 'drape_small_src' ? 2 : 1;
                for (const m of ['blitPlane', 'blit']) {
                    onGlowDrape(m, (f, ctx, rest) => {
                        ctx.drawImage = function (src, ...a) {
                            if (k !== 1 && a.length === 8) for (let i = 0; i < 4; i++) a[i] /= k;
                            return realDraw.call(this, pick(src), ...a);
                        };
                        try { return f(ctx, ...rest); } finally { delete ctx.drawImage; }
                    });
                }
                break;
            }
            case 'drape_plane_noclip': case 'drape_plane_bare': {
                const names = part === 'drape_plane_bare' ? ['clip', 'save', 'restore', 'beginPath', 'rect'] : ['clip'];
                const noop = () => {};
                onGlowDrape('drawPlaneOnTile', (f, ctx, rest) => {
                    for (const n of names) ctx[n] = noop;
                    try { return f(ctx, ...rest); } finally {
                        for (const n of names) delete ctx[n];
                        // without restore the blit's blend mode would leak into the next mask draw
                        if (part === 'drape_plane_bare') ctx.globalCompositeOperation = 'source-over';
                    }
                });
                break;
            }
            case 'drape_smooth_off': onGlowDrape('drawOnTile', (f, ctx, rest) => {
                ctx.imageSmoothingEnabled = false;
                try { return f(ctx, ...rest); } finally { ctx.imageSmoothingEnabled = true; }
            }); break;
            case 'mask_time': {
                // Where the mask stream's cost goes: real-clock ms per frame of (a) tag on effect ops (painter replay on the
                // recorder + instances), (b) GroundDrape.maskOnTile (drape planes and tiles, JS), (c) MaskStream.render
                // fenced by gl.finish on both sides (GPU and driver work of the stream). The fences change the frame timing.
                if (!pass.stream) throw new Error('LightingPass.stream missing (mask stream, ADR 0034)');
                const now = () => Performance.prototype.now.call(performance);
                const zero = () => ({ frames: 0, fxTag: 0, drape: 0, render: 0, temps: 0, instances: 0, runs: 0, allocs: 0, uploads: 0, recorded: 0, planes: 0, tiles: 0, allocMs: 0, getMs: 0 });
                let acc = zero();
                window.__glowCount = () => { const r = acc, f = Math.max(1, r.frames); acc = zero(); return Object.fromEntries(Object.entries(r).map(([k2, v]) => [k2, k2 === 'frames' ? v : +(v / f).toFixed(3)])); };
                const drape = drapeLayer(), prevMask = drape.maskOnTile, prevTag = pass.tag, stream = pass.stream, prevRender = stream.render;
                drape.maskOnTile = function (...a) { const t0 = now(); try { return prevMask.apply(this, a); } finally { acc.drape += now() - t0; } };
                // of the drape time: painting plane members into the temps (maskPlane) and the per-tile sink calls
                const prevPlane = drape.maskPlane, prevTile = pass.tile;
                drape.maskPlane = function (...a) { const t0 = now(); try { return prevPlane.apply(this, a); } finally { acc.planes += now() - t0; } };
                pass.tile = function (...a) { const t0 = now(); try { return prevTile.apply(this, a); } finally { acc.tiles += now() - t0; } };
                // temp-texture (re)allocations and first-use uploads of source images, per frame
                const prevAlloc = stream.allocate;
                stream.allocate = function (...a) { acc.allocs++; const t0 = now(); try { return prevAlloc.apply(this, a); } finally { acc.allocMs += now() - t0; } };
                const prevGet = pass.cache.get;
                pass.cache.get = function (...a) { const u = this.uploads; const t0 = now(); const r = prevGet.apply(this, a); acc.getMs += now() - t0; acc.uploads += this.uploads - u; acc.recorded++; return r; };
                pass.tag = function (op, ...rest) {
                    if (!isFx(op)) return prevTag.call(this, op, ...rest);
                    const t0 = now(); try { return prevTag.call(this, op, ...rest); } finally { acc.fxTag += now() - t0; }
                };
                stream.render = function (...a) {
                    const gl = pass.gl; gl.finish();
                    const t0 = now();
                    try { return prevRender.apply(this, a); } finally {
                        gl.finish(); acc.render += now() - t0; acc.frames++;
                        acc.temps += this.stats.temps; acc.instances += this.stats.instances; acc.runs += this.stats.runs;
                    }
                };
                break;
            }
            case 'mask_compare': case 'mask_compare_info': {
                // Reference: the VFX mask drawn the way LightingPass.tag drew it before the mask stream (ADR 0034) on a
                // Canvas 2D canvas of the mask's size; after present, its alpha is compared with the stream's r channel
                // (what the shader reads). The pass's own tag runs first, so the glow parts' mask-pass answers
                // (takeMaskLight) are logged and replayed to the reference, which therefore draws the same cores.
                // mask_compare_info: the info mask drawn the way tag drew it before S3 (pedestals, the terrain base
                // overlays, OVERLAY ops, upright cuts, hidePedestalsBehind), compared with the stream's g channel; on code
                // that still has the info mask canvas (pass.infoCtx) it is compared with that canvas (calibration: 0 diff).
                const INFO = part === 'mask_compare_info';
                const [{ LIGHTING }, { RenderDispatcher: RD }, { GridOverlays }, { columnShape, columnTopOf }] = await Promise.all([
                    import('/constants.ts'), import('/engine/renderers/RenderDispatcher.ts'), import('/engine/renderers/grid/GridOverlays.ts'),
                    import('/engine/renderers/units/SilhouetteMask.ts')]);
                for (const m of ['takeMaskLight', 'roleOf', 'beginWorld']) if (typeof proto[m] !== 'function') throw new Error(`LightingPass.${m} missing`);
                if (!pass.stream || !pass.stream.target) throw new Error('LightingPass.stream missing (mask stream, ADR 0034)');
                const ref = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
                let log = [], replay = null;
                // the pedestal rectangles drawn into the reference this frame (hidePedestalsBehind before S3)
                const peds = [];
                const prevTake = pass.takeMaskLight, prevRole = pass.roleOf, prevBegin = pass.beginWorld, prevTag = pass.tag, prevPresent = pass.present;
                pass.takeMaskLight = function () { if (replay) return replay.length ? replay.shift() : -1; const v = prevTake.call(this); log.push(v); return v; };
                pass.roleOf = function (c) { return c === ref.canvas ? 'mask' : prevRole.call(this, c); };
                const maskSize = (p) => p.infoCtx ? [p.infoCtx.canvas.width, p.infoCtx.canvas.height] : [p.maskW, p.maskH];
                pass.beginWorld = function (...a) {
                    const r = prevBegin.apply(this, a);
                    const [w, h] = maskSize(this);
                    if (!(w > 0 && h > 0)) throw new Error('LightingPass mask size missing (infoCtx or maskW / maskH)');
                    if (ref.canvas.width !== w || ref.canvas.height !== h) { ref.canvas.width = w; ref.canvas.height = h; }
                    ref.resetTransform(); ref.clearRect(0, 0, w, h);
                    peds.length = 0;
                    return r;
                };
                const G = LIGHTING.GEO, k = LIGHTING.MASK_SCALE;
                const hideBehind = (cx, cy, layout) => {
                    const shape = columnShape(layout);
                    const xs = shape.map((p) => p.x), ys = shape.map((p) => p.y);
                    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
                    for (const r of peds) {
                        if (r.x1 <= cx + bx0 || r.x0 >= cx + bx1 || r.y1 <= cy + by0 || r.y0 >= cy + by1) continue;
                        ref.save();
                        ref.beginPath(); ref.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); ref.clip();
                        ref.globalCompositeOperation = 'destination-out';
                        ref.beginPath(); ref.moveTo(cx + shape[0].x, cy + shape[0].y);
                        for (let i = 1; i < shape.length; i++) ref.lineTo(cx + shape[i].x, cy + shape[i].y);
                        ref.closePath(); ref.fill();
                        ref.restore();
                    }
                };
                const infoRef = (op, layout, t, units) => {
                    if (op.type === T.TERRAIN) {
                        if (op.z >= 0 && peds.length > 0) { const top = columnTopOf(op); hideBehind(top.x, top.y, layout); }
                        if (op.oStatus || op.oDanger || op.oHasUnit || (op.oLightCol && op.oLightInt > 0)) {
                            GridOverlays.drawOverlays(ref, RD.snap(op.tx, 0), RD.snap(op.ty, 1), op.th, op.tsize, op.oStatus, op.oDanger, op.oLightCol, op.oLightInt,
                                false, '', false, false, false, op.oHasUnit, op.tq, op.tr, op.time, layout);
                        }
                    } else if (op.type === T.UNIT || op.type === T.CORPSE) {
                        const f = op.unitFrame;
                        if (!f) return;
                        if (LIGHTING.PEDESTAL_INFO > 0 && !f.isCorpse) {
                            ref.globalAlpha = Math.min(1, LIGHTING.PEDESTAL_INFO / LIGHTING.INFO_COVERAGE);
                            if (units.drawPedestal(ref, f, layout)) peds.push(units.pedestalRect(f, { x0: 0, y0: 0, x1: 0, y1: 0 }));
                            ref.globalAlpha = 1;
                        }
                        ref.globalCompositeOperation = 'destination-out'; ref.globalAlpha = G.UNIT_COVERAGE;
                        if (f.isCorpse) units.drawCorpseSilhouette(ref, f, t); else units.drawSilhouette(ref, f, t, layout);
                        ref.globalAlpha = 1; ref.globalCompositeOperation = 'source-over';
                    } else if (op.type === T.OBSTACLE) {
                        ref.globalCompositeOperation = 'destination-out';
                        RD.dispatch(ref, op, layout, t, units);
                        ref.globalCompositeOperation = 'source-over';
                    } else if (op.type === T.OVERLAY) RD.dispatch(ref, op, layout, t, units);
                };
                pass.tag = function (op, layout, t, units, drape) {
                    log = [];
                    prevTag.call(this, op, layout, t, units, drape);
                    const m = this.cam;
                    ref.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
                    replay = log.slice();
                    try {
                        if (INFO) infoRef(op, layout, t, units);
                        else if (op.type === T.TERRAIN) drape.drawOnTile(ref, op, RD.snap(op.tx, 0), RD.snap(op.ty, 1), layout, t);
                        else if (op.type === T.UNIT || op.type === T.CORPSE) {
                            const f = op.unitFrame;
                            if (!f) return;
                            ref.globalCompositeOperation = 'destination-out'; ref.globalAlpha = G.UNIT_COVERAGE;
                            if (f.isCorpse) units.drawCorpseSilhouette(ref, f, t); else units.drawSilhouette(ref, f, t, layout);
                            ref.globalAlpha = 1; ref.globalCompositeOperation = 'source-over';
                        } else if (op.type === T.OBSTACLE) {
                            ref.globalCompositeOperation = 'destination-out';
                            RD.dispatch(ref, op, layout, t, units);
                            ref.globalCompositeOperation = 'source-over';
                        } else if (op.type !== T.OVERLAY) RD.dispatch(ref, op, layout, t, units);
                    } finally { replay = null; }
                };
                const zero = () => ({ frames: 0, refPx: 0, streamPx: 0, interiorPx: 0, diff2: 0, diff2Interior: 0, diff8: 0, diff8Interior: 0, maxDiff: 0, maxInterior: 0, sumAbs: 0 });
                let acc = zero(), worst = null, peak = null;
                window.__glowCount = () => { const r = acc; acc = zero(); return r; };
                window.__maskCompareImg = () => worst;
                window.__maskComparePeak = () => peak;
                pass.present = function (...a) {
                    const r = prevPresent.apply(this, a);
                    const gl = this.gl, w = ref.canvas.width, h = ref.canvas.height;
                    const ra = ref.getImageData(0, 0, w, h).data;
                    const refA = (x, y) => ra[(y * w + x) * 4 + 3];
                    // what the shader reads: stream r (VFX) or g (info); on code before S3 the info mask canvas's alpha
                    let strA;
                    if (INFO && this.infoCtx) {
                        const ia = this.infoCtx.getImageData(0, 0, w, h).data;
                        strA = (x, y) => ia[(y * w + x) * 4 + 3];
                    } else {
                        const px = new Uint8Array(w * h * 4);
                        gl.bindFramebuffer(gl.FRAMEBUFFER, this.stream.target.fbo);
                        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
                        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                        const ch = INFO ? 1 : 0;
                        strA = (x, y) => px[((h - 1 - y) * w + x) * 4 + ch];
                    }
                    // interior: away from edges. Over the 3x3 neighbourhood both images are smooth (max - min alpha <= SMOOTH)
                    // and the reference is not empty; a soft gradient counts as interior, a clip or silhouette edge does not
                    const SMOOTH = 8;
                    const flat = (x, y) => {
                        if (refA(x, y) === 0) return false;
                        let lo = 255, hi = 0, lo2 = 255, hi2 = 0;
                        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                            const xx = x + dx, yy = y + dy;
                            if (xx < 0 || yy < 0 || xx >= w || yy >= h) return false;
                            const a = refA(xx, yy), b = strA(xx, yy);
                            lo = Math.min(lo, a); hi = Math.max(hi, a); lo2 = Math.min(lo2, b); hi2 = Math.max(hi2, b);
                        }
                        return hi - lo <= SMOOTH && hi2 - lo2 <= SMOOTH;
                    };
                    let frameDiff = 0;
                    const img = new ImageData(w, h);
                    acc.frames++;
                    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                        const a = refA(x, y), b = strA(x, y);
                        if (a) acc.refPx++; if (b) acc.streamPx++;
                        const dlt = Math.abs(a - b);
                        const inner = (a || b) ? flat(x, y) : false;
                        if (inner) acc.interiorPx++;
                        if (!dlt) continue;
                        acc.sumAbs += dlt; frameDiff += dlt;
                        if (!peak || dlt > peak.d) peak = { d: dlt, x, y, a, b, tick: engine.state.time.tick, inner, crop: null, pending: true };
                        acc.maxDiff = Math.max(acc.maxDiff, dlt);
                        if (inner) acc.maxInterior = Math.max(acc.maxInterior, dlt);
                        if (dlt > 2) { acc.diff2++; if (inner) acc.diff2Interior++; }
                        if (dlt > 8) { acc.diff8++; if (inner) acc.diff8Interior++; }
                        // red: reference higher, green: stream higher, blue: interior (x4)
                        const j = (y * w + x) * 4;
                        img.data[j] = a > b ? Math.min(255, dlt * 4) : 0; img.data[j + 1] = b > a ? Math.min(255, dlt * 4) : 0;
                        img.data[j + 2] = inner ? 255 : 0; img.data[j + 3] = 255;
                    }
                    if (peak && peak.pending) {
                        // crop around the largest single-pixel difference: reference alpha | stream r | diff x4, 64 px each side
                        peak.pending = false;
                        const R = 64, cw = R * 2, x0 = Math.max(0, peak.x - R), y0 = Math.max(0, peak.y - R);
                        const c = document.createElement('canvas'); c.width = cw * 3; c.height = cw;
                        const cx = c.getContext('2d'), im = cx.createImageData(cw * 3, cw);
                        for (let yy = 0; yy < cw; yy++) for (let xx = 0; xx < cw; xx++) {
                            const X = x0 + xx, Y = y0 + yy;
                            if (X >= w || Y >= h) continue;
                            const ra2 = refA(X, Y), sb = strA(X, Y), dd = Math.min(255, Math.abs(ra2 - sb) * 4);
                            for (const [k2, v] of [[0, ra2], [1, sb], [2, dd]]) { const j = (yy * cw * 3 + k2 * cw + xx) * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = v; im.data[j + 3] = 255; }
                        }
                        const j = ((peak.y - y0) * cw * 3 + 2 * cw + (peak.x - x0)) * 4; im.data[j] = 255; im.data[j + 1] = 0; im.data[j + 2] = 0;
                        cx.putImageData(im, 0, 0);
                        peak.crop = c.toDataURL('image/png').split(',')[1];
                    }
                    if (!worst || frameDiff > worst.sum) {
                        const c = document.createElement('canvas'); c.width = w; c.height = h;
                        c.getContext('2d').putImageData(img, 0, 0);
                        const view = document.createElement('canvas'); view.width = w * 2; view.height = h;
                        const v = view.getContext('2d'); v.fillStyle = '#000'; v.fillRect(0, 0, w * 2, h);
                        v.drawImage(ref.canvas, 0, 0);
                        v.drawImage(c, w, 0);
                        worst = { sum: frameDiff, tick: engine.state.time.tick, png: view.toDataURL('image/png').split(',')[1] };
                    }
                    return r;
                };
                break;
            }
            case 'count_glow': {
                // Counts on the VFX mask's context, by phase; window.__glowCount() returns per-frame means since the last call
                needGlowCtx(part);
                const g = pass.glowCtx;
                let phase = 'other';
                const zero = () => ({ frames: 0, byPhase: {} });
                let acc = zero(), frameSources = new Set(), sizes = new Set();
                const bump = (k, v = 1) => { const p = acc.byPhase[phase] ??= { drawImage: 0, save: 0, clip: 0, fill: 0, areaPx: 0, sources: 0 }; p[k] += v; };
                const realDraw = CanvasRenderingContext2D.prototype.drawImage;
                g.drawImage = function (src, ...a) {
                    bump('drawImage');
                    if (!frameSources.has(src)) { frameSources.add(src); bump('sources'); }
                    if (phase.startsWith('drape')) sizes.add(`${src.width}x${src.height}`);
                    const m = this.getTransform();
                    const dw = a.length >= 8 ? a[6] : a.length >= 4 ? a[2] : src.width, dh = a.length >= 8 ? a[7] : a.length >= 4 ? a[3] : src.height;
                    bump('areaPx', Math.abs(dw * dh * m.a * m.d));
                    return realDraw.call(this, src, ...a);
                };
                for (const [n, k] of [['save', 'save'], ['clip', 'clip'], ['fill', 'fill'], ['fillRect', 'fill']]) {
                    const real = CanvasRenderingContext2D.prototype[n];
                    g[n] = function (...a) { bump(k); return real.apply(this, a); };
                }
                const drape = drapeLayer();
                for (const [m, name] of [['blitPlane', 'drape_blit'], ['drawPlaneOnTile', 'drape_plane']]) {
                    const f = drape[m];
                    drape[m] = function (ctx, ...rest) {
                        if (ctx !== g) return f.call(this, ctx, ...rest);
                        const was = phase; phase = name;
                        try { return f.call(this, ctx, ...rest); } finally { phase = was; }
                    };
                }
                const prevTag = pass.tag;
                pass.tag = function (op, ...rest) {
                    const was = phase; phase = T[op.type];
                    try { return prevTag.call(this, op, ...rest); } finally { phase = was; }
                };
                const prevPresent = pass.present;
                pass.present = function (...a) { acc.frames++; frameSources = new Set(); return prevPresent.apply(this, a); };
                window.__glowCount = () => {
                    const out = { frames: acc.frames, drapeSourceSizes: [...sizes] };
                    for (const [k, p] of Object.entries(acc.byPhase)) out[k] = Object.fromEntries(Object.entries(p).map(([n, v]) => [n, +(v / Math.max(1, acc.frames)).toFixed(1)]));
                    acc = zero(); sizes = new Set();
                    return out;
                };
                break;
            }
            case 'lights16': case 'lights32': case 'lights64': case 'lights64_wide':
            case 'lightsns0': case 'lightsns16': case 'lightsns32': case 'lightsns64':
            case 'glow16': case 'glow32': case 'glow64': {
                // P4 (plan §5 C2 step 1): what N extra lights cost, with and without the ground shadow walk, against N glow
                // sprites drawn the way a glow part is drawn under lighting (once into the world, once into the VFX mask).
                // Same positions in every variant: N board tiles spread evenly.
                const [{ LIGHTING, ISO_SCALE_Y }, { HexUtils }, { VisualMath }, { INSTANCE_VERT, lightFrag }] = await Promise.all([
                    import('/constants.ts'), import('/engine/utils.ts'), import('/engine/math/VisualMath.ts'), import('/engine/renderers/lighting/shaders.ts'),
                ]);
                const kind = part.startsWith('glow') ? 'glow' : part.startsWith('lightsns') ? 'noshadow' : 'shadow';
                const n = Number(part.replace(/\D+/g, '').replace(/^$/, '0'));
                const keys = [...engine.map.getMapKeys()].sort();
                const spots = [];
                for (let i = 0; i < n; i++) {
                    const [q, r] = keys[Math.floor((i + 0.5) * keys.length / n)].split(',').map(Number);
                    const { x, y } = HexUtils.toPx(q, r, engine.mapConfig);
                    spots.push({ x, y: VisualMath.getIsoVisualY(y, engine.getTerrainHeight(q, r)) });
                }
                /** Ground-plane radius of one extra light / glow (a glow part is far smaller than a unit light's 300) */
                const radius = part === 'lights64_wide' ? LIGHTING.UNIT_LIGHT.RANGE : P4_RADIUS;
                const gl = pass.gl;
                const prevPresent = pass.present;
                if (kind === 'noshadow') pass.pLight = pass.program(INSTANCE_VERT, lightFrag(0));
                if (kind === 'glow') {
                    const sprite = document.createElement('canvas');
                    sprite.width = sprite.height = P4_SPRITE_PX;
                    const sctx = sprite.getContext('2d');
                    const g = sctx.createRadialGradient(P4_SPRITE_PX / 2, P4_SPRITE_PX / 2, 0, P4_SPRITE_PX / 2, P4_SPRITE_PX / 2, P4_SPRITE_PX / 2);
                    g.addColorStop(0, 'rgba(255,170,90,0.9)'); g.addColorStop(1, 'rgba(255,170,90,0)');
                    sctx.fillStyle = g; sctx.fillRect(0, 0, P4_SPRITE_PX, P4_SPRITE_PX);
                    needGlowCtx(part);
                    pass.present = function (...a) {
                        for (const c of [this.worldCtx, this.glowCtx]) {
                            c.globalCompositeOperation = 'lighter';
                            for (const p of spots) c.drawImage(sprite, p.x - radius, p.y - radius * ISO_SCALE_Y, radius * 2, radius * 2 * ISO_SCALE_Y);
                            c.globalCompositeOperation = 'source-over';
                        }
                        return prevPresent.apply(this, a);
                    };
                    break;
                }
                // Room for the unit lights plus n extra
                pass.lightData = new Float32Array((LIGHTING.MAX_LIGHTS + n) * 7);
                gl.bindBuffer(gl.ARRAY_BUFFER, pass.instBuffer);
                gl.bufferData(gl.ARRAY_BUFFER, Math.max(pass.lightData.byteLength, pass.casterData.byteLength), gl.DYNAMIC_DRAW);
                const col = [1.0, 0.6, 0.3];
                pass.present = function (...a) {
                    for (const p of spots) this.pushInstance(this.lightData, this.lightCount++, p.x, p.y / ISO_SCALE_Y, P4_LIGHT_Z, radius, col, P4_INTENSITY);
                    return prevPresent.apply(this, a);
                };
                break;
            }
            case 'part_light_off': {
                const { LIGHTING } = await import('/constants.ts');
                if (!LIGHTING.PART_LIGHT) throw new Error('LIGHTING.PART_LIGHT missing');
                LIGHTING.PART_LIGHT.MAX = 0;
                break;
            }
            case 'no_lights': { const prev = pass.present; pass.present = function (...a) { this.lightCount = 0; return prev.apply(this, a); }; break; }
            default: throw new Error(`unknown variant ${part}`);
        }
    }
    for (const part of parts) await one(part);
}

/** Runs in the page: step `frames` frames, then wait for the GPU; returns ms per frame and the scene's op counts. */
async function timeWindow(frames) {
    const [{ RenderOpType: T }, { getLightingPass }] = await Promise.all([
        import('/engine/renderers/RenderList.ts'), import('/engine/renderers/lighting/LightingGate.ts'),
    ]);
    const main = document.querySelector('canvas');
    if (!window.__gpuSync) {
        // 1x1 read-back of the main canvas through a throwaway WebGL context: forces the queued 2D and GL work to
        // finish without getImageData (which would move the 2D canvas off the GPU).
        const gl = document.createElement('canvas').getContext('webgl2');
        const tex = gl.createTexture();
        const fbo = gl.createFramebuffer();
        const px = new Uint8Array(4);
        window.__gpuSync = () => {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, main);
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        };
    }
    // The fixture replaces performance.now with its synthetic clock (an own property); the prototype's is the real one
    const realNow = () => Performance.prototype.now.call(performance);
    // Glow parts turned into lights (ADR 0031): the pass keeps running totals; this window's share is the difference
    const stats = () => ({ ...(getLightingPass()?.partStats ?? { frames: 0, lights: 0, rejected: 0, maxPerFrame: 0, framesAtCap: 0, mismatch: 0 }) });
    const s0 = stats();
    const mask = () => { const h = getLightingPass()?.maskHealth?.(); return h ? { ...h } : null; };
    const m0 = mask();
    window.__gpuSync();
    const t0 = realNow();
    window.__stepFrames(frames);
    window.__gpuSync();
    const ms = (realNow() - t0) / frames;
    const s1 = stats();
    // Mask stream health (ADR 0034, plan gpu-vfx-mask §5.5): draws the recorder could not reproduce in GL this window
    const m1 = mask();
    const maskBad = m0 && m1 ? Object.keys(m1).filter((k) => !['blits', 'fxBlits', 'infoBlits', 'drapeTiles'].includes(k)).reduce((a, k) => a + (m1[k] - m0[k]), 0) : 0;
    const partFrames = s1.frames - s0.frames;
    const partLights = {
        perFrame: partFrames ? (s1.lights - s0.lights) / partFrames : 0, max: s1.maxPerFrame,
        framesAtCap: s1.framesAtCap - s0.framesAtCap, mismatch: s1.mismatch - s0.mismatch,
    };
    const engine = window.__TACTICAL_ENGINE__;
    const list = engine.renderer.pipeline.renderList;
    const ops = {};
    for (let i = 0; i < list.count; i++) { const k = T[list.ops[i].type]; ops[k] = (ops[k] ?? 0) + 1; }
    // count_glow's per-frame counts since the previous window; --ult: where the forced cast stands
    const counts = window.__glowCount ? window.__glowCount() : null;
    const ult = window.__ultInfo ? { ...window.__ultInfo } : null;
    return { ms, ops, partLights, maskBad, counts, ult, alive: engine.agents.filter((a) => a.hp > 0).length, particles: engine.renderer.vfx.state.particles.length, tick: engine.state.time.tick };
}

/**
 * Runs in the page (--ult): give one alive unit the skill in its ULT slot (same team and role as the skill when the
 * roster has one; lowest id first, so every page picks the same unit) and, unless `cast` is false, make it cast that
 * skill at the nearest enemy on the next simulation tick (mana full, recovery cleared). Records CAST_START /
 * CAST_FINISH / CAST_BREAK ticks in window.__ultInfo.
 */
async function armUlt({ skillId, cast }) {
    const [{ NodeState }, { targetModeOf }, { HexUtils }] = await Promise.all([
        import('/types.ts'), import('/engine/core/SkillQueries.ts'), import('/engine/utils.ts'),
    ]);
    const e = window.__TACTICAL_ENGINE__;
    const skill = e.skillDB.find((s) => s.id === skillId);
    if (!skill) throw new Error(`unknown skill ${skillId}`);
    const idle = e.agents.filter((a) => a.hp > 0 && a.castingSkillIdx === -1).sort((a, b) => (a.id < b.id ? -1 : 1));
    const caster = idle.find((a) => a.team === skill.team && a.role === skill.role) ?? idle.find((a) => a.team === skill.team) ?? idle[0];
    if (!caster) throw new Error('--ult: no idle unit to cast');
    // --ult-nocast: the same frozen battle with nothing changed (giving the skill and full mana lets the AI cast it a
    // tick later, 2026-11-29 run b5d), so the control is the untouched scene measured with the same windows
    if (!cast) { window.__ultInfo = { skillId, caster: caster.id, cast, started: null, finished: null, broke: null, refused: null }; return; }
    const target = e.agents.filter((a) => a.hp > 0 && a.team !== caster.team).sort((a, b) => HexUtils.dist(caster, a) - HexUtils.dist(caster, b))[0] ?? null;
    let slot = caster.skills.findIndex((s) => s?.tag === 'ULT');
    if (slot < 0) slot = caster.skills.length - 1;
    caster.skillIds[slot] = skillId;
    caster.skills[slot] = skill;
    caster.mp = caster.maxMp;
    const info = window.__ultInfo = { skillId, caster: caster.id, role: caster.role, slot, cast, started: null, finished: null, broke: null, refused: null };
    e.bus.on('GAME_EVENT', (ev) => {
        if (ev.sourceId !== caster.id || (ev.skillId ?? ev.skill?.id) !== skillId) return;
        const tick = e.state.time.tick;
        if (ev.type === 'CAST_START') info.started ??= tick;
        if (ev.type === 'CAST_FINISH') info.finished ??= tick;
        if (ev.type === 'CAST_BREAK' || ev.type === 'CAST_CANCEL') info.broke ??= tick;
    });
    const update = e.combat.update;
    e.combat.update = function (...args) {
        // the engine clears its events at the start of the tick: start the cast inside combat.update, after that clear
        this.update = update;
        caster.mp = caster.maxMp;
        caster.curCDs[slot] = 0;
        caster._castCompleteCooldown = caster._interruptCooldown = 0;
        caster.target = target;
        caster.targetHex = targetModeOf(skill) === 'SELF' || !target ? { q: caster.q, r: caster.r } : { q: target.q, r: target.r };
        if (e.initiateCast(caster, slot) !== NodeState.RUNNING) info.refused = e.state.time.tick;
        return update.apply(this, args);
    };
}

/** Runs in the page: director off, camera on the whole board (same framing as lit-shots). */
async function wholeBoard() {
    const [{ HexUtils }, { HEX_SIZE }, { VisualMath }] = await Promise.all([
        import('/engine/utils.ts'), import('/constants.ts'), import('/engine/math/VisualMath.ts'),
    ]);
    const engine = window.__TACTICAL_ENGINE__;
    const centers = [...engine.map.getMapKeys()].map((key) => {
        const [q, r] = key.split(',').map(Number);
        const { x, y } = HexUtils.toPx(q, r, engine.mapConfig);
        return { x, y: VisualMath.getIsoVisualY(y, engine.getTerrainHeight(q, r)) };
    });
    const xs = centers.map((p) => p.x), ys = centers.map((p) => p.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const padding = 4 * HEX_SIZE;
    engine.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
    engine.bus.emit('UI_COMMAND', {
        type: 'CAMERA_SNAP', x: (left + right) / 2, y: (top + bottom) / 2,
        zoom: Math.min(engine.screenW / (right - left + padding), engine.screenH / (bottom - top + padding)),
    });
}

async function measure(browser, url, id) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = [];
    try {
        const lit = !id.startsWith('direct');
        const page = await openFrozenPage(context, url, (p) => {
            p.on('pageerror', (e) => errors.push(String(e)));
            p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
        }, `&lit=${lit ? 1 : 0}`);
        if (lit) await page.waitForFunction(() => typeof window.__LIGHTING__ === 'string' && window.__LIGHTING__ !== 'loading', null, { timeout: 15000 });
        const state = await page.evaluate(() => window.__LIGHTING__ ?? null);
        if (lit && !String(state).startsWith('active')) throw new Error(`lighting pass not active: ${state}`);
        const env = await getEnvInfo(page, true);
        const sceneIds = await page.evaluate(async () => (await import('/data/scenes.ts')).SCENE_DB.map((scene) => scene.id));
        await rebuildFrozenMap(page, sceneIds[0], ROSTER_SEED);
        await page.evaluate(() => window.__stepFrames(5));
        await page.evaluate(async (seed) => (await import('/engine/math/rng.ts')).seedSetupStream(seed), ROSTER_SEED);
        await clickDice(page);
        await page.waitForTimeout(200);
        await page.evaluate(async () => {
            window.__stepFrames(5);
            const { spriteAtlasStore } = await import('/engine/renderers/units/SpriteAtlasStore.ts');
            await spriteAtlasStore.readyPromise;
            if (!window.__UNIT_ASSETS_READY__) throw new Error('Roster atlases not ready');
        });
        await page.evaluate(() => window.__TACTICAL_ENGINE__.play());
        await page.evaluate(wholeBoard);
        await page.evaluate((n) => window.__stepFrames(n), WARMUP);
        await page.evaluate(install, { id, P4 });
        // One untimed window so caches a variant touches for the first time are built before timing
        await page.evaluate(timeWindow, 10);
        if (ULT) await page.evaluate(armUlt, { skillId: ULT, cast: ULT_CAST });
        const windows = [];
        for (let i = 0; i < WINDOWS; i++) windows.push(await page.evaluate(timeWindow, FRAMES));
        // --shot: the last frame of each variant, to check that a variant draws what it claims (e.g. the P4 lights)
        if (argv.includes('--shot')) await page.screenshot({ path: join(out, `lit-cost-${id}.png`) });
        // mask_compare: the frame with the largest summed difference (left: Canvas 2D reference alpha, right: diff map)
        const worst = await page.evaluate(() => (window.__maskCompareImg ? window.__maskCompareImg() : null));
        if (worst) writeFileSync(join(out, `lit-cost-${arg("--tag", "") || id}-mask-compare-t${worst.tick}.png`), Buffer.from(worst.png, 'base64'));
        // mask_compare: the largest single-pixel difference of the run (position in mask pixels) and a crop around it
        const pk = await page.evaluate(() => (window.__maskComparePeak ? window.__maskComparePeak() : null));
        if (pk) {
            console.log(`mask_compare peak: diff ${pk.d} at (${pk.x}, ${pk.y}) tick ${pk.tick}, reference ${pk.a}, stream ${pk.b}, interior ${pk.inner}`);
            if (pk.crop) writeFileSync(join(out, `lit-cost-${arg("--tag", "") || id}-mask-peak-t${pk.tick}.png`), Buffer.from(pk.crop, 'base64'));
        }
        return { id, env, state, windows, errors };
    } finally { await context.close(); }
}

console.log(`lit-cost pid=${process.pid}`);
const server = await createServer({ server: { port: 3197, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
let browser;
let failed = false;
try {
    await server.listen();
    const url = server.resolvedUrls.local[0];
    const launch = () => launchBrowser({ headed: true, unthrottled: true, extraArgs: [`--window-size=${W},${H}`] });
    // --fresh-browser: a new browser for every measured page (after its own untimed warm page unless --no-warm-page);
    // diagnosis of the drift where later pages of one browser get slower (2026-11-28: second round ~25% slower)
    const FRESH = argv.includes('--fresh-browser');
    const WARM = !argv.includes('--no-warm-page');
    browser = await launch();
    // The first page of a run is ~1 ms slower than later pages with the same code (2026-11-28: full 7.66 / 8.01 / 12.87,
    // full_again 7.31 / 7.01 / 11.86 ms in one run): warm up on an untimed page so every measured page starts equal
    if (WARM && !FRESH) await measure(browser, url, 'full');
    // --paired: a 'full' page between every two variant pages; each variant is also compared with the mean of the
    // 'full' pages right before and after it (column 'paired'), which cancels drift that is slow compared with a page
    const PAIRED = argv.includes('--paired');
    const order = PAIRED ? ids.filter((id) => id !== 'full').flatMap((id) => ['full', id]).concat('full') : ids;
    // --repeat N: every variant on N pages, round-robin (drift over the run lands on all variants alike); its windows
    // from all pages are pooled
    const results = [];
    const pages = [];
    for (let rep = 0; rep < REPEAT; rep++) {
        for (const id of order) {
            if (FRESH) { await browser.close(); browser = await launch(); if (WARM) await measure(browser, url, 'full'); }
            const r = await measure(browser, url, id);
            pages.push({ id, rep, mean: r.windows.reduce((a, w) => a + w.ms, 0) / r.windows.length });
            if (results.length === 0) { assertMainGpu(r.env); console.log(`GPU: ${r.env.gpu}; ${r.env.viewport.join('x')} DPR ${r.env.dpr}`); }
            const prev = results.find((x) => x.id === id);
            if (prev) { prev.windows.push(...r.windows); prev.errors.push(...r.errors); } else results.push(r);
            const ms = r.windows.map((w) => w.ms);
            console.log(`${id.padEnd(16)} ${ms.map((x) => x.toFixed(2)).join(' ')}`);
        }
    }
    const sceneKey = (w) => JSON.stringify([w.tick, w.alive]);
    // reference: the first page's windows (with --paired / --repeat the pooled windows repeat this pattern)
    const reference = results[0].windows.slice(0, WINDOWS).map(sceneKey);
    const rows = results.map((r) => {
        const ms = r.windows.map((w) => w.ms);
        const mean = ms.reduce((a, b) => a + b, 0) / ms.length;
        // noise: for each window position, the spread of that window over the pages (0 with --repeat 1); the windows
        // of one page differ by scene content, so their spread is not noise
        let noise = 0;
        for (let k = 0; k < WINDOWS; k++) {
            const same = ms.filter((_, j) => j % WINDOWS === k);
            noise = Math.max(noise, Math.max(...same) - Math.min(...same));
        }
        const pl = r.windows.map((w) => w.partLights);
        const partLights = +(pl.reduce((a, b) => a + b.perFrame, 0) / pl.length).toFixed(1);
        const partMax = Math.max(...pl.map((p) => p.max));
        const partAtCap = pl.reduce((a, b) => a + b.framesAtCap, 0);
        const partMismatch = pl.reduce((a, b) => a + b.mismatch, 0);
        const maskBad = r.windows.reduce((a, w) => a + (w.maskBad ?? 0), 0);
        // peak: the most expensive window position (mean over the pages); what --ult reads, since a cast lasts 1-3 s
        let peak = 0;
        for (let k = 0; k < WINDOWS; k++) {
            const same = ms.filter((_, j) => j % WINDOWS === k);
            peak = Math.max(peak, same.reduce((a, b) => a + b, 0) / same.length);
        }
        return { id: r.id, what: describeVariant(r.id), msPerFrame: +mean.toFixed(3), peak: +peak.toFixed(3), noise: +noise.toFixed(3), partLights, partMax, partAtCap, partMismatch, maskBad, sameScene: r.windows.every((w, j) => sceneKey(w) === reference[j % WINDOWS]), errors: r.errors.length };
    });
    const fullRow = rows.find((r) => r.id === 'full');
    const full = fullRow.msPerFrame;
    for (const r of rows) { r.vsFull = +(r.msPerFrame - full).toFixed(3); r.peakVsFull = +(r.peak - fullRow.peak).toFixed(3); }
    if (PAIRED) {
        // paired: variant page minus the mean of its two neighbouring 'full' pages, averaged over the repeats;
        // pairedNoise: spread of that difference over the repeats
        for (const r of rows) {
            if (r.id === 'full') continue;
            const diffs = [];
            pages.forEach((p, i) => { if (p.id === r.id) diffs.push(p.mean - (pages[i - 1].mean + pages[i + 1].mean) / 2); });
            r.paired = +(diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(3);
            r.pairedNoise = +(Math.max(...diffs) - Math.min(...diffs)).toFixed(3);
        }
        const fulls = pages.filter((p) => p.id === 'full').map((p) => +p.mean.toFixed(2));
        console.log(`paired: 'full' page means in run order ${fulls.join(' ')}`);
        console.table(rows.filter((r) => r.id !== 'full').map(({ id, paired, pairedNoise }) => ({ id, paired, pairedNoise })));
    }
    // partLights: glow parts drawn as lights per frame (mean), partMax: most in one frame, partAtCap: frames where some
    // stayed sprites because the cap was full, partMismatch: ops whose mask redraw saw a different glow-part count
    // maskBad: draws the mask stream's recorder could not reproduce (non-blit, curved clip, other blend, filter, no texture)
    console.table(rows.map(({ id, msPerFrame, vsFull, peak, peakVsFull, noise, partLights, partMax, partAtCap, partMismatch, maskBad, sameScene, errors }) => ({ id, msPerFrame, vsFull, peak, peakVsFull, noise, partLights, partMax, partAtCap, partMismatch, maskBad, sameScene, errors })));
    const direct = rows.find((r) => r.id === 'direct');
    if (direct) console.log(`lighting overhead (full - direct): ${(full - direct.msPerFrame).toFixed(2)} ms per frame; peak window ${(fullRow.peak - direct.peak).toFixed(2)} ms`);
    const last = results[0].windows.at(-1);
    console.log(`scene (full, last window): tick ${last.tick}, alive ${last.alive}, particles ${last.particles}, ops ${JSON.stringify(last.ops)}`);
    for (const r of results) if (r.windows.some((w) => w.counts)) console.log(`counts ${r.id}: ${JSON.stringify(r.windows.map((w) => w.counts))}`);
    if (ULT) console.log(`ult ${ULT}${ULT_CAST ? '' : ' (no cast)'}: ${JSON.stringify(results[0].windows.at(-1).ult)}; ops per window (full) ${JSON.stringify(results[0].windows.map((w) => w.ops.VFX ?? 0))}`);
    const json = {
        gpu: results[0].env.gpu, viewport: results[0].env.viewport, dpr: results[0].env.dpr, lighting: results[0].state,
        frames: FRAMES, windows: WINDOWS, warmup: WARMUP, paired: PAIRED, fresh: FRESH, pages, ult: ULT ? { skill: ULT, cast: ULT_CAST } : null, rows, scene: results[0].windows,
        detail: Object.fromEntries(results.map((r) => [r.id, r.windows.map((w) => +w.ms.toFixed(3))])),
    };
    writeFileSync(join(out, 'lit-cost.json'), JSON.stringify(json, null, 2) + '\n');
    // --tag <name>: also keep this run as out/lit-cost-<name>.json (lit-cost.json is overwritten by every run)
    const tag = arg('--tag', '');
    if (tag) writeFileSync(join(out, `lit-cost-${tag}.json`), JSON.stringify(json, null, 2) + '\n');
    if (ULT && ULT_CAST) {
        const bad = results.filter((r) => { const u = r.windows.at(-1).ult; return !u || u.refused !== null || u.started === null || u.finished === null || u.broke !== null; });
        if (bad.length) { console.error(`FAIL: --ult ${ULT} did not start and finish inside the timed windows on ${bad.map((r) => r.id).join(', ')}`); failed = true; }
    }
    if (last.alive < MIN_UNITS) { console.error(`FAIL: only ${last.alive} units alive in the measured scene (need >= ${MIN_UNITS})`); failed = true; }
    if (rows.some((r) => !r.sameScene)) { console.error('FAIL: a variant rendered a different scene (tick / alive count differs from full)'); failed = true; }
    if (rows.some((r) => r.maskBad)) { console.error('FAIL: the mask stream recorder met draws it cannot reproduce (ADR 0034; vfx-strip --lit names the counters)'); failed = true; }
    if (rows.some((r) => r.partMismatch)) { console.error('FAIL: a mask redraw saw a different number of glow parts than the world draw (ADR 0031)'); failed = true; }
    if (rows.some((r) => r.errors)) { console.error('FAIL: page errors'); for (const r of results) for (const e of r.errors.slice(0, 3)) console.error('  ', r.id, e); failed = true; }
} finally {
    await browser?.close();
    await server.close();
}
process.exit(failed ? 1 : 0);
