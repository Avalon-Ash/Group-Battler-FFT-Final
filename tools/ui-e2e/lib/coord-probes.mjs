/**
 * tools/ui-e2e/lib/coord-probes.mjs
 * Runtime probes for the render coordinate protocol (RenderSpec.ts). Evidence only: everything is monkey-patched
 * from the page, nothing in engine/ is touched.
 *
 *   floatAlign     VOID/MAGMA: unit draw Y minus its tile's draw Y must stay constant while the tiles bob.
 *   sink recorder  every frame, unit feet vs the top of the tile under them.
 * Both wrap RenderList.prototype.sort, so they see the frame's finished ops; the 3D renderer and the painter bridge read
 * the same list (RenderPipeline.worldOps).
 */
import { createServer } from 'vite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export async function startServer(port) {
    const server = await createServer({ root, server: { port, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
    await server.listen();
    return { server, port: server.config.server.port };
}

/** Seeded, steppable harness (same idea as br-soak.mjs): rAF only advances through __stepFrames. */
export function seededHarnessInit() {
    let seed = 1337;
    function mulberry32() {
        let t = (seed += 0x6D2B79F5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    Math.random = mulberry32;
    let syntheticTime = 1000.0;
    window.__resetSeed = (s = 1337) => {
        window.__TACTICAL_ENGINE__?.seedSimulation?.(s);
        seed = s;
        // br-soak also rewinds syntheticTime here; the game loop keeps `lastTime` from the previous battle, so a rewind gives a
        // negative dt and the simulation stalls (battleTime stays 0) until the clock catches up. Keep the clock monotonic.
    };
    Date.now = () => Math.floor(syntheticTime);
    performance.now = () => syntheticTime;
    let rafId = 0;
    const rafCallbacks = new Map();
    window.requestAnimationFrame = (cb) => { const id = ++rafId; rafCallbacks.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => { rafCallbacks.delete(id); };
    // dtMs 0: redraw the same instant (same-frame A/B, or draw what has just finished loading without moving time)
    window.__stepFrames = (n = 1, dtMs = 16.666666666666668) => {
        for (let i = 0; i < n; i++) {
            syntheticTime += dtMs;
            const callbacks = Array.from(rafCallbacks.entries());
            rafCallbacks.clear();
            for (const [, cb] of callbacks) cb(syntheticTime);
        }
    };
}

/* ------------------------------------------------------------------ FLOAT */

/** Page-side: set up a small board on `biome`, hook the op sort, collect per-frame tile/unit draw Y. Returns setup info. */
async function floatSetup(page, biome) {
    return page.evaluate(async ({ biome }) => {
        const e = window.__TACTICAL_ENGINE__;
        const { Team, Role } = await import('/types.ts');
        const { HexUtils } = await import('/engine/utils.ts');
        e.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
        e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: 10, h: 7, layout: 'FLAT', sceneId: biome, randomizeScene: false });
        e.bus.emit('UI_COMMAND', { type: 'CLEAR_BOARD', keepScene: true });
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        const valid = [...e.mapKeys].map((k) => { const [q, r] = k.split(',').map(Number); return { q, r }; })
            .filter((h) => !e.hasObstacle(h.q, h.r) && HexUtils.dist({ q: 0, r: 0 }, h) < 4);
        const roles = [Role.TANK, Role.WARRIOR, Role.RANGER];
        for (let i = 0; i < 3 && i < valid.length; i++) {
            e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: i % 2 ? Team.RED : Team.BLUE, q: valid[i * 3].q, r: valid[i * 3].r, hp: 800, role: roles[i] });
        }
        const { RenderList, RenderOpType } = await import('/engine/renderers/RenderList.ts');
        const rec = (window.__ALIGN__ = { frames: [], cur: null });
        const orig = RenderList.prototype.sort;
        RenderList.prototype.sort = function () {
            orig.call(this);
            const cur = (rec.cur = { tiles: {}, units: [] });
            for (let i = 0; i < this.count; i++) {
                const op = this.ops[i];
                if (op.type === RenderOpType.TERRAIN) cur.tiles[`${op.tq},${op.tr}`] = op.ty;
                else if (op.type === RenderOpType.UNIT && op.agent) cur.units.push({ id: op.agent.id, key: `${op.agent.q},${op.agent.r}`, y: op.ty, h: op.th });
            }
        };
        // edit mode does not advance battleTime (the bob clock); drive it here so units stay put while tiles bob
        const tick = () => {
            e.battleTime += 1 / 60;
            if (rec.cur) { rec.frames.push(rec.cur); rec.cur = null; }
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return { scene: e.currentScene.id, texture: e.currentScene.textureType, agents: e.agents.length };
    }, { biome });
}

async function floatCollect(page, frames) {
    await page.waitForFunction((n) => window.__ALIGN__.frames.length >= n, frames, { timeout: 60000 });
    return page.evaluate(() => window.__ALIGN__.frames);
}

/** per unit: tileY (hex under the logical q,r) - unitY must be constant; tileY itself must move on floating maps */
function floatAnalyze(biome, frames) {
    const perUnit = {};
    for (const f of frames) {
        for (const u of f.units) {
            const tY = f.tiles[u.key];
            if (tY === undefined) continue;
            (perUnit[u.id] ||= { gaps: new Set(), tileYs: new Set() });
            perUnit[u.id].gaps.add(+(tY - u.y).toFixed(3));
            perUnit[u.id].tileYs.add(tY);
        }
    }
    const summary = Object.entries(perUnit).map(([id, v]) => ({ id, tileYRange: [Math.min(...v.tileYs), Math.max(...v.tileYs)], distinctGaps: [...v.gaps] }));
    const ok = summary.length > 0 && summary.every((s) => s.distinctGaps.length === 1);
    const bobbing = summary.some((s) => s.tileYRange[1] > s.tileYRange[0]);
    return { biome, frames: frames.length, ok, bobbing, summary };
}

/** Full float check on an already-started app page (real rAF, no seeded harness). */
export async function runFloatAlign(page, biome, frames) {
    await floatSetup(page, biome);
    const data = await floatCollect(page, frames);
    return floatAnalyze(biome, data);
}

/* ------------------------------------------------------------------- SINK */

/**
 * Page-side: installs window.__CG__. One recorder instance serves many battles: call __CG__.begin(injectSink), step frames,
 * call __CG__.end() to get that run's counts.
 * Serialised through page.evaluate, so it must stay self-contained.
 */
export async function installSinkRecorder(page) {
    await page.evaluate(async () => {
        if (window.__CG__) return;
        const { RenderList, RenderOpType: T } = await import('/engine/renderers/RenderList.ts');
        const { HexUtils } = await import('/engine/utils.ts');
        const engine = window.__TACTICAL_ENGINE__;
        const ORIG_SORT = RenderList.prototype.sort;
        let on = false, inject = 0, S = null;

        function onFrame(list) {
            const f = ++S.frames;
            const n = list.count;
            const ops = list.ops;
            S.opsMax = Math.max(S.opsMax, n);
            if (engine.isRunning) S.battleFrames++;
            const terrain = new Map();
            let terrainChecked = 0, terrainFlat = 0;
            for (let i = 0; i < n; i++) {
                const op = ops[i];
                if (op.type !== T.TERRAIN) continue;
                terrain.set(`${op.tq},${op.tr}`, op);
                if (op.z === 0 && terrainChecked < 20) {
                    terrainChecked++;
                    const c = HexUtils.toPx(op.tq, op.tr, engine.mapConfig);
                    if (Math.abs(op.y - c.y) < 0.01) terrainFlat++;
                }
            }
            // transition offset is 0 in the IDLE phase
            if (terrainChecked > 0 && terrainFlat < terrainChecked * 0.9) { S.nonIdleFrames++; return; }
            for (let i = 0; i < n; i++) {
                const op = ops[i];
                if (op.type !== T.UNIT || !op.agent) continue;
                const a = op.agent;
                op.ty += inject; // negative control: proves the check can fire
                S.samples++;
                const pz = a.physics.z;
                if (pz < -1) { S.fallingSamples++; continue; }
                if (pz >= 1) continue;
                S.groundedSamples++;
                const hex = HexUtils.fromPx(op.tx, op.y, engine.mapConfig);
                const t = terrain.get(`${hex.q},${hex.r}`);
                if (!t) {
                    S.voidSamples++; S.voidAgents.add(a.id);
                    if (S.voidWorst.length < 5) S.voidWorst.push({ agent: a.id, frame: f, hex: [hex.q, hex.r], logical: [a.q, a.r], physicsZ: +pz.toFixed(2), isMoving: !!a.isMoving, mapValid: engine.map.isValid(hex.q, hex.r), logicalValid: engine.map.isValid(a.q, a.r), collapsing: engine.zones.collapsingTiles.has(`${hex.q},${hex.r}`), deathTimer: a.deathTimer, hp: a.hp });
                    continue;
                }
                if (t.z < 0) continue; // collapsing tile still falling
                // tile top surface at the unit's footprint: the foot is not at the hex centre, so add the footprint offset (op.y - t.y).
                // Reduces to (tile.th - unit ground height) on a fixed map and also catches a bob mismatch on floating maps.
                const tileTop = t.ty - t.th + (op.y - t.y);
                const delta = op.ty - tileTop;
                if (delta <= 1) continue;
                S.violations++;
                if (a.isMoving) S.movingViolations++; else S.stationaryViolations++;
                if (hex.q !== a.q || hex.r !== a.r) S.footHexNotLogical++;
                const last = S.lastViol.get(a.id);
                if (last === undefined || f - last > 3) S.episodes++;
                S.lastViol.set(a.id, f);
                const w = S.worst;
                if (w.length < 10 || delta > w[w.length - 1].delta) {
                    w.push({ agent: a.id, frame: f, q: hex.q, r: hex.r, logicalQ: a.q, logicalR: a.r, unitTy: +op.ty.toFixed(2), tileTopY: +tileTop.toFixed(2), delta: +delta.toFixed(2), tileTh: t.th, unitTh: op.th, isMoving: !!a.isMoving, moveProgress: +a.moveProgress.toFixed(3), pathLen: a.path ? a.path.length : 0, physicsZ: +pz.toFixed(2) });
                    w.sort((x, y) => y.delta - x.delta);
                    if (w.length > 10) w.length = 10;
                }
            }
        }

        RenderList.prototype.sort = function () {
            ORIG_SORT.call(this);
            if (on) onFrame(this);
        };
        window.__CG__ = {
            begin(injectSink) {
                inject = injectSink;
                S = { frames: 0, battleFrames: 0, opsMax: 0, nonIdleFrames: 0, samples: 0, groundedSamples: 0, fallingSamples: 0, violations: 0, movingViolations: 0, stationaryViolations: 0, footHexNotLogical: 0, episodes: 0, voidSamples: 0, voidAgents: new Set(), lastViol: new Map(), worst: [], voidWorst: [] };
                on = true;
            },
            end() {
                on = false;
                const { lastViol, voidAgents, ...counts } = S;
                return { ...counts, voidAgents: voidAgents.size, agentsAffected: lastViol.size };
            },
        };
    });
}

/* ------------------------------------------------------------- SCENARIOS */

/** Page-side: build a fresh battlefield on `biome` (seeded) and start the zone-shrink battle royale. */
export async function setupBattle(page, { biome, seed }) {
    await page.evaluate((s) => window.__resetSeed(s), seed);
    return page.evaluate(async (biome) => {
        const UNITS_PER_SIDE = 6;
        const e = window.__TACTICAL_ENGINE__;
        const { Team, Role } = await import('/types.ts');
        const { HexUtils } = await import('/engine/utils.ts');
        e.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
        e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: 12, h: 10, layout: Math.random() > 0.5 ? 'FLAT' : 'POINTY', sceneId: biome, randomizeScene: false });
        e.bus.emit('UI_COMMAND', { type: 'CLEAR_BOARD', keepScene: true });
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        const valid = [...e.mapKeys].map((k) => { const [q, r] = k.split(',').map(Number); return { q, r }; })
            .filter((h) => !e.hasObstacle(h.q, h.r) && HexUtils.dist({ q: 0, r: 0 }, h) <= 5);
        valid.sort((a, b) => a.q - b.q || a.r - b.r);
        const roles = Object.values(Role).filter((v) => typeof v === 'string');
        const left = valid.filter((h) => h.q < 0), right = valid.filter((h) => h.q > 0);
        const pick = (arr) => arr.splice(Math.floor(Math.random() * arr.length), 1)[0];
        for (let i = 0; i < UNITS_PER_SIDE; i++) {
            const a = pick(left), b = pick(right);
            if (a) e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: Team.BLUE, q: a.q, r: a.r, hp: 1500 + Math.random() * 500, role: roles[Math.floor(Math.random() * roles.length)] });
            if (b) e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: Team.RED, q: b.q, r: b.r, hp: 1500 + Math.random() * 500, role: roles[Math.floor(Math.random() * roles.length)] });
        }
        e.bus.emit('UI_COMMAND', { type: 'SET_ZONE_CONFIG', config: { enabled: true, initialRadius: 8, shrinkInterval: 3, minRadius: 1 } });
        e.bus.emit('UI_COMMAND', { type: 'START_GAME' });
        let hMin = 99, hMax = -99;
        for (const k of e.mapKeys) { const [q, r] = k.split(',').map(Number); const h = e.getTerrainHeight(q, r); hMin = Math.min(hMin, h); hMax = Math.max(hMax, h); }
        return { scene: e.currentScene.id, texture: e.currentScene.textureType, agents: e.agents.length, tiles: e.mapKeys.size, obstacles: e.obstacles.size, heightRange: [hMin, hMax], layout: e.mapConfig.layout };
    }, biome);
}

/** Step `frames` seeded frames, in chunks so one evaluate call stays short. */
export async function stepFrames(page, frames) {
    const chunk = 60;
    for (let done = 0; done < frames; done += chunk) await page.evaluate((n) => window.__stepFrames(n), Math.min(chunk, frames - done));
}
