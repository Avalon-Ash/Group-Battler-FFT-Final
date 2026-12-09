/**
 * 畫家橋記錄端（engine/renderers/bridge/BridgeCapture，ADR 0039）的實跑驗收：
 * 記到的紀錄，是不是就是舊管線這一幀真的畫在世界畫布上的那些東西。
 *
 * 做法（舊管線、lit=0，不需要新渲染器）：開一場戰鬥，每隔幾幀取樣一幀。取樣的那一幀：
 *   舊的一邊：包住 2D context 的 drawImage，記下世界畫布上「橋要搬的各段」的每一次貼圖：來源圖、來源矩形、
 *             目的矩形的三個角（裝置座標乘鏡頭的反矩陣，換回 2D 世界座標）、不透明度、混合、屬於哪一段。
 *   新的一邊：同一幀畫完立刻呼叫 BridgeCapture.capture（同一份 RenderList 與 UnitFrame）。
 *   兩邊逐筆配對（同來源圖、同來源矩形、同混合、不透明度與三個角在容許值內），不能多也不能少。
 * 另外檢查（都用和記錄端無關的來源算期望值）：
 *   段（segment）對、平面標記對（經 drawPart 的照它貼圖當下的標記 PlaneMark，直接貼圖的照段的預設）；
 *   GROUND 的 planeY：格子上的段（基礎疊層、格線標示、危害區）＝四邊形中心往下推 planeY 落在某一格上，而且那一格的
 *     地形高度和 planeY 差不到 PLANE_TOL_PX；單位身上的段＝某隻單位的腳下高度（UnitFrame.groundH）加上
 *     「四邊形中心畫在腳底上方多高」（浮在空中的環；BridgeCapture 檔頭的規則）；
 *   UPRIGHT 的 planeY：等於這一幀某個同類 op 的排序鍵（op.y＋op.sortBias），單位身上的等於某隻單位的排序鍵；
 *   純色填色的筆數相等；記不下來的計數是 0。
 * 不搬的不比：地塊與單位本體（含變羊的羊，3D 畫）、影子貼圖（multiply）、殘影、剪影、貼地鋪設與懸空平面（第二階段）。
 *
 * 用法：node tools/ui-e2e/bridge-capture-check.mjs [--seed 21] [--seconds 20] [--every 12]
 * 不過就退出碼 1。
 */
import { launchBrowser, START_TEXT, DICE_TITLE } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { pinRenderer } from './lib/renderer-pin.mjs';

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const SEEDS = arg('--seed', '21,7').split(',').map(Number);
const SECONDS = Number(arg('--seconds', '20'));
const EVERY = Number(arg('--every', '12'));
/** 配對的容許值：位置差幾個裝置像素（舊管線把 op 的畫點對齊裝置像素，記錄端不對齊）、不透明度差多少 */
const POS_TOL_DEVICE_PX = 1.01;
const ALPHA_TOL = 2e-3;
/** GROUND 的 planeY 和那一格地形高度的容許差（世界 px；含漂浮地形的浮動） */
const PLANE_TOL_PX = 10;
/** 至少要比到這麼多筆、這幾段都要出現過，才算有驗到東西 */
const MIN_MATCHED = 1500;
const MUST_SEE = ['TILE_OVERLAY', 'PEDESTAL', 'CORE_BEHIND', 'CORE_FRONT', 'VFX', 'STATUS'];

const failures = [];
const { server, port } = await startServer(3253);
const browser = await launchBrowser({ headed: false, unthrottled: false });

async function runSeed(seed) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pinRenderer(`http://localhost:${port}/?lit=0&mute&quality=0`), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(400);
    const hooked = await page.evaluate(async ({ seed, EVERY, POS_TOL_DEVICE_PX, ALPHA_TOL, PLANE_TOL_PX, DICE_TITLE }) => {
        const e = window.__TACTICAL_ENGINE__;
        const mod = (p) => import(p);
        (await mod('/engine/math/rng.ts')).seedSetupStream(seed);
        Array.from(document.querySelectorAll('button')).filter((x) => x.title === DICE_TITLE).forEach((x) => x.click());
        await new Promise((r) => setTimeout(r, 500));
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });

        const { BridgeCapture } = await mod('/engine/renderers/bridge/BridgeCapture.ts');
        const { BridgeFrame, BridgePlane, BridgeSegment, BridgeBlend } = await mod('/engine/renderers/bridge/BridgeFrame.ts');
        const { RenderDispatcher } = await mod('/engine/renderers/RenderDispatcher.ts');
        const { RenderOpType } = await mod('/engine/renderers/RenderList.ts');
        const { TerrainRenderer } = await mod('/engine/renderers/grid/TerrainRenderer.ts');
        const { GridOverlays } = await mod('/engine/renderers/grid/GridOverlays.ts');
        const { GroundDrapeLayer } = await mod('/engine/renderers/GroundDrape.ts');
        const { SpriteUnitRenderer } = await mod('/engine/renderers/units/factions/SpriteUnitRenderer.ts');
        const { UnitShadowPainter } = await mod('/engine/renderers/units/painters/UnitShadowPainter.ts');
        const { UnitCorePainter } = await mod('/engine/renderers/units/painters/UnitCorePainter.ts');
        const { UnitAuraPainter } = await mod('/engine/renderers/units/painters/UnitAuraPainter.ts');
        const { PolymorphPainter } = await mod('/engine/renderers/units/painters/PolymorphPainter.ts');
        const { FrozenPainter } = await mod('/engine/renderers/units/painters/FrozenPainter.ts');
        const { UnitAfterimagePainter } = await mod('/engine/renderers/units/painters/UnitAfterimagePainter.ts');
        const { StatusArtPainter } = await mod('/engine/renderers/status/painters/StatusArtPainter.ts');
        const { SilhouetteMask } = await mod('/engine/renderers/units/SilhouetteMask.ts');
        const { HexUtils } = await mod('/engine/utils.ts');
        const { planeMark, BridgePlane: MARK } = await mod('/engine/renderers/bridge/PlaneMark.ts');

        // BridgeSegment 是 enum：只取「名字 → 數字」那一半反過來
        const SEG_NAME = Object.fromEntries(Object.entries(BridgeSegment).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k]));
        const M = (window.__BCC__ = {
            sampled: 0, oldTotal: 0, matched: 0, fills: { old: 0, cap: 0 },
            missing: {}, extra: {}, wrongSegment: {}, wrongPlane: {}, badGround: {}, badUpright: {}, examples: [],
            segments: {}, stats: { nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 }, captureErrors: [],
        });
        const bump = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };
        const note = (kind, text) => { if (M.examples.length < 40) M.examples.push(`${kind}: ${text}`); };

        const stack = [];
        const tagNow = () => (stack.length ? stack[stack.length - 1] : null);
        let worldCanvas = null;
        let camInv = null;
        let camScale = 1;
        let sampling = false;
        const old = [];
        let oldFills = 0;
        let frameNo = 0;
        const OPNAME = {};
        for (const [k, v] of Object.entries(RenderOpType)) if (typeof v === 'number') OPNAME[v] = k;
        const wrap = (obj, name, tag) => {
            const orig = obj[name];
            obj[name] = function (...args) {
                stack.push(typeof tag === 'function' ? tag(args) : tag);
                try { return orig.apply(this, args); } finally { stack.pop(); }
            };
        };
        const seeCamera = (c) => {
            worldCanvas = c.canvas;
            const t = c.getTransform();
            camInv = t.inverse();
            camScale = Math.hypot(t.a, t.b);
        };
        const origDispatch = RenderDispatcher.dispatch;
        RenderDispatcher.dispatch = function (c, op, ...rest) {
            if (sampling) seeCamera(c);
            stack.push(OPNAME[op.type] ?? 'OP?');
            try { return origDispatch.call(this, c, op, ...rest); } finally { stack.pop(); }
        };
        const SKIP = 'skip';
        wrap(TerrainRenderer, 'drawBlock', SKIP);
        wrap(TerrainRenderer, 'drawTerrainDetail', SKIP);
        wrap(GridOverlays, 'drawOverlays', () => (tagNow() === 'OVERLAY' ? 'OVERLAY' : 'TILE_OVERLAY'));
        wrap(GroundDrapeLayer.prototype, 'drawOnTile', SKIP);
        wrap(SpriteUnitRenderer, 'draw', SKIP);
        wrap(UnitShadowPainter, 'draw', 'PEDESTAL');
        wrap(UnitCorePainter, 'draw', (args) => (args[4] === 'BEHIND' ? 'CORE_BEHIND' : 'CORE_FRONT'));
        wrap(PolymorphPainter, 'draw', SKIP);
        wrap(FrozenPainter, 'draw', 'UNIT_ATTACH');
        wrap(UnitAfterimagePainter, 'draw', SKIP);
        for (const k of Object.keys(StatusArtPainter)) if (typeof StatusArtPainter[k] === 'function' && k !== 'stunned') wrap(StatusArtPainter, k, 'UNIT_ATTACH');
        // 詠唱環：貼地鋪設的成員；AURA op 只補畫施法者那格的前半，記錄端不畫（第二階段和鋪設一起）
        wrap(UnitAuraPainter, 'drawRings', SKIP);
        wrap(SilhouetteMask, 'draw', SKIP);
        const status = e.renderer.statusOrchestrator;
        const origStatus = status.draw;
        status.draw = function (c, ...rest) {
            if (sampling) seeCamera(c);
            stack.push('STATUS');
            try { return origStatus.call(this, c, ...rest); } finally { stack.pop(); }
        };

        const ids = new WeakMap();
        let nextId = 1;
        const idOf = (img) => { let i = ids.get(img); if (!i) { i = nextId++; ids.set(img, i); } return i; };
        const dims = (img) => (img instanceof HTMLImageElement ? [img.naturalWidth, img.naturalHeight] : [img.width, img.height]);
        const P = CanvasRenderingContext2D.prototype;
        const origDrawImage = P.drawImage;
        P.drawImage = function (img, ...n) {
            const tag = tagNow();
            if (sampling && tag && tag !== SKIP && this.canvas === worldCanvas && this.globalCompositeOperation !== 'multiply' && this.globalAlpha > 0) {
                const [iw, ih] = dims(img);
                let sx = 0, sy = 0, sw = iw, sh = ih, dx, dy, dw = iw, dh = ih;
                if (n.length >= 8) [sx, sy, sw, sh, dx, dy, dw, dh] = n;
                else if (n.length >= 4) [dx, dy, dw, dh] = n;
                else [dx, dy] = n;
                const dev = this.getTransform();
                const w = camInv.multiply(dev);
                const pt = (x, y) => [w.a * x + w.c * y + w.e, w.b * x + w.d * y + w.f];
                // drawPart 貼圖的那一刻自己標了平面；直接貼圖的（沒標）照段的預設：地面上的段是貼地
                const mark = planeMark.current;
                const ground = mark === MARK.GROUND || (mark !== MARK.UPRIGHT && (tag === 'TILE_OVERLAY' || tag === 'OVERLAY' || tag === 'PEDESTAL' || tag === 'HAZARD'));
                old.push({ id: idOf(img), sx, sy, sw, sh, p0: pt(dx, dy), p1: pt(dx + dw, dy), p2: pt(dx, dy + dh), alpha: this.globalAlpha, blend: this.globalCompositeOperation, tag, ground, used: false });
            }
            return origDrawImage.call(this, img, ...n);
        };
        const origFill = P.fill;
        P.fill = function (...a) {
            const tag = tagNow();
            if (sampling && tag && tag !== SKIP && this.canvas === worldCanvas && typeof this.fillStyle === 'string' && this.globalAlpha > 0) oldFills++;
            return origFill.apply(this, a);
        };

        const capture = new BridgeCapture();
        const out = new BridgeFrame();
        const BLEND_NAME = { [BridgeBlend.OVER]: 'source-over', [BridgeBlend.ADD]: 'lighter', [BridgeBlend.SCREEN]: 'screen' };
        const close = (a, b, tol) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;

        const compare = (t) => {
            const pipeline = e.renderer.pipeline;
            const inputs = pipeline.bridgeInputs();
            let frame;
            try { frame = capture.capture(inputs, e.mapConfig.layout, t, out); }
            catch (err) { if (M.captureErrors.length < 3) M.captureErrors.push(String(err && err.stack ? err.stack : err).slice(0, 400)); return; }
            M.sampled++;
            const tol = POS_TOL_DEVICE_PX / camScale;
            const idle = (e.matchFlow?.transition ?? 'IDLE') === 'IDLE';
            // 期望的排序鍵：這一幀各類 op 的 y＋sortBias、每隻單位的排序鍵
            const opKeys = {};
            for (let i = 0; i < inputs.ops.count; i++) { const op = inputs.ops.ops[i]; (opKeys[OPNAME[op.type]] ??= []).push(op.y + op.sortBias); }
            const visibleFrames = inputs.frames.list.filter((f) => f.visible);
            const unitKeys = visibleFrames.map((f) => f.sortY + f.sortBias);
            const UNIT_SEGS = ['PEDESTAL', 'CORE_BEHIND', 'CORE_FRONT', 'UNIT_ATTACH', 'STATUS', 'AURA'];
            const hasKey = (keys, v) => !!keys && keys.some((k) => Math.abs(k - v) < 0.01);
            for (const k of Object.keys(frame.stats)) M.stats[k] += frame.stats[k];
            let capFills = 0;
            for (let i = 0; i < frame.count; i++) {
                const q = frame.at(i);
                const seg = SEG_NAME[q.segment] ?? `?${q.segment}`;
                // 命中光爆在舊管線不畫在世界畫布（後製之後才畫），這裡不比；由 tests/BridgeUltImpact.test.ts 驗
                if (seg === 'DRAPE' || seg === 'ULT_IMPACT') continue;
                bump(M.segments, seg);
                const p0 = [q.ox, q.oy], p1 = [q.ox + q.ux, q.oy + q.uy], p2 = [q.ox + q.vx, q.oy + q.vy];
                const id = ids.get(q.image) ?? 0;
                const blend = BLEND_NAME[q.blend];
                let hit = null;
                for (const o of old) {
                    if (o.used || o.id !== id || o.blend !== blend) continue;
                    if (Math.abs(o.alpha - q.alpha) > ALPHA_TOL) continue;
                    if (Math.abs(o.sx - q.sx) > 0.01 || Math.abs(o.sy - q.sy) > 0.01 || Math.abs(o.sw - q.sw) > 0.01 || Math.abs(o.sh - q.sh) > 0.01) continue;
                    if (!close(o.p0, p0, tol) || !close(o.p1, p1, tol) || !close(o.p2, p2, tol)) continue;
                    hit = o;
                    break;
                }
                const cx = q.ox + (q.ux + q.vx) / 2, cy = q.oy + (q.uy + q.vy) / 2;
                if (!hit) {
                    // 純色填色：來源圖是記錄端自己的白色來源圖（舊管線從沒貼過它），逐幀只比筆數
                    if (id === 0) { capFills++; }
                    else { bump(M.extra, seg); note('extra', `${seg} image#${id} ${blend} a=${q.alpha.toFixed(3)} at ${cx.toFixed(1)},${cy.toFixed(1)}`); }
                } else {
                    hit.used = true;
                    M.matched++;
                    if (hit.tag !== seg) { bump(M.wrongSegment, `${hit.tag}→${seg}`); note('segment', `old ${hit.tag}, captured ${seg}`); }
                    const wantGround = hit.ground;
                    if ((q.plane === BridgePlane.GROUND) !== wantGround) { bump(M.wrongPlane, `${seg}:${wantGround ? 'want GROUND' : 'want UPRIGHT'}`); note('plane', `${seg} image#${id} at ${cx.toFixed(1)},${cy.toFixed(1)} want ${wantGround ? 'GROUND' : 'UPRIGHT'}`); }
                }
                if (!Number.isFinite(q.planeY)) { bump(q.plane === BridgePlane.GROUND ? M.badGround : M.badUpright, `${seg}:NaN`); continue; }
                if (q.plane === BridgePlane.GROUND) {
                    if (UNIT_SEGS.includes(seg)) {
                        // 單位身上的：某隻單位的腳下高度＋中心畫在腳底上方多高（狀態零件層用不含轉場位移的腳底）；棋座貼地，就是腳下高度
                        const ok = visibleFrames.some((f) => Math.abs(f.groundH + (seg === 'PEDESTAL' ? 0 : Math.max(0, (seg === 'STATUS' ? f.floorY : f.drawY) - cy)) - q.planeY) < 0.05);
                        if (!ok) { bump(M.badGround, seg); note('ground', `${seg} planeY ${q.planeY.toFixed(2)} at ${cx.toFixed(1)},${cy.toFixed(1)} matches no unit's ground height + lift`); }
                    } else if (idle && seg !== 'VFX' && seg !== 'PROJECTILE') {
                        // 特效的貼地零件可以在空中（粒子自己的高度），不對地形
                        const hex = HexUtils.fromPx(cx, cy + q.planeY, e.mapConfig);
                        const ok = e.isValid(hex.q, hex.r) && Math.abs(e.getTerrainHeight(hex.q, hex.r) - q.planeY) <= PLANE_TOL_PX;
                        if (!ok) { bump(M.badGround, seg); note('ground', `${seg} planeY ${q.planeY.toFixed(1)} at ${cx.toFixed(1)},${cy.toFixed(1)} → hex ${hex.q},${hex.r} valid ${e.isValid(hex.q, hex.r)} h ${e.isValid(hex.q, hex.r) ? e.getTerrainHeight(hex.q, hex.r) : '-'}`); }
                    }
                } else {
                    const unitSeg = UNIT_SEGS.includes(seg);
                    const keys = unitSeg ? unitKeys : opKeys[seg === 'TILE_OVERLAY' ? 'TERRAIN' : seg];
                    // AURA op 的鍵是它自己的（濾波後足跡＋空中前緣），不是單位的
                    const ok = seg === 'AURA' ? hasKey(opKeys.AURA, q.planeY) : hasKey(keys, q.planeY);
                    if (!ok) { bump(M.badUpright, seg); note('upright', `${seg} planeY ${q.planeY.toFixed(2)} is not a sort key of this frame`); }
                }
            }
            for (const o of old) {
                M.oldTotal++;
                if (!o.used) { bump(M.missing, o.tag); note('missing', `${o.tag} image#${o.id} ${o.blend} a=${o.alpha.toFixed(3)} at ${o.p0.map((v) => v.toFixed(1)).join(',')}`); }
            }
            M.fills.old += oldFills;
            M.fills.cap += capFills;
            if (oldFills !== capFills) note('fills', `frame ${frameNo}: old ${oldFills} solid fills, captured ${capFills}`);
        };

        const pipeline = e.renderer.pipeline;
        const origDraw = pipeline.draw;
        pipeline.draw = function (...args) {
            frameNo++;
            sampling = e.isRunning && frameNo % EVERY === 0;
            old.length = 0;
            oldFills = 0;
            const r = origDraw.apply(this, args);
            if (sampling) { sampling = false; if (camInv) compare(args[7]); }
            return r;
        };
        e.play();
        e.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 2 });
        return { agents: e.agents.length, scene: e.currentScene.id };
    }, { seed, EVERY, POS_TOL_DEVICE_PX, ALPHA_TOL, PLANE_TOL_PX, DICE_TITLE }).catch((err) => ({ error: String(err).slice(0, 600) }));

    if (hooked.error) {
        failures.push(`seed ${seed}: could not set up the capture (${hooked.error})`);
        await ctx.close();
        return;
    }
    await page.waitForTimeout(SECONDS * 1000);
    const r = await page.evaluate(() => window.__BCC__);
    await ctx.close();
    const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    const where = `seed ${seed} (${hooked.scene}, ${hooked.agents} units)`;
    console.log(`[capture-check] ${where}: sampled ${r.sampled} frames, old draws ${r.oldTotal}, matched ${r.matched}, missing ${total(r.missing)}, extra ${total(r.extra)}, solid fills old ${r.fills.old} / captured ${r.fills.cap}`);
    console.log(`[capture-check] ${where}: segments ${JSON.stringify(r.segments)} | unrecordable ${JSON.stringify(r.stats)}`);
    const bad = { missing: r.missing, extra: r.extra, wrongSegment: r.wrongSegment, wrongPlane: r.wrongPlane, badGround: r.badGround, badUpright: r.badUpright };
    for (const [k, v] of Object.entries(bad)) if (total(v) > 0) failures.push(`${where}: ${k} ${JSON.stringify(v)}`);
    if (r.captureErrors.length) failures.push(`${where}: capture threw: ${r.captureErrors[0]}`);
    if (r.fills.old !== r.fills.cap) failures.push(`${where}: solid fills old ${r.fills.old} != captured ${r.fills.cap}`);
    if (total(r.stats) > 0) failures.push(`${where}: unrecordable draws ${JSON.stringify(r.stats)}`);
    if (errors.length) failures.push(`${where}: page errors: ${errors.slice(0, 2).join(' | ')}`);
    if (r.examples.length) console.log(`[capture-check] ${where}: examples\n  ${r.examples.slice(0, 16).join('\n  ')}`);
    return r;
}

const seen = {};
let matched = 0;
try {
    for (const seed of SEEDS) {
        const r = await runSeed(seed);
        if (!r) continue;
        matched += r.matched;
        for (const [k, v] of Object.entries(r.segments)) seen[k] = (seen[k] ?? 0) + v;
    }
} finally {
    await browser.close();
    await server.close();
}
if (matched < MIN_MATCHED) failures.push(`only ${matched} draws matched in total (need ${MIN_MATCHED}): the check did not see enough`);
for (const s of MUST_SEE) if (!seen[s]) failures.push(`segment ${s} never appeared in the captured records`);
console.log(failures.length ? `FAIL:\n- ${failures.join('\n- ')}` : `PASS: bridge capture matches the old pipeline's draws (${matched} matched, segments ${Object.keys(seen).join(', ')})`);
process.exit(failures.length ? 1 : 0);
