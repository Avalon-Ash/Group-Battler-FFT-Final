/**
 * 畫家橋貼地鋪設與懸空平面（engine/renderers/bridge/BridgeDrape，ADR 0039）的實跑驗收：
 * 以舊管線（不帶 r3d，lit=0）跑戰鬥，每幀畫完呼叫 BridgeCapture.capture，針對 DRAPE 段檢查下列七項，
 * 任一項不通過就退出碼 1：
 *
 * (a) 樣本非空：整段至少 30 幀 drape.size > 0（且實際畫出貼圖），且貼頂面成員（planeZ 為 NaN）與懸空平面（planeZ 為有限數）皆出現過；
 * (b) 筆數對應：drape.size > 0 且成員實際畫出貼圖（painterBlits > 0）的幀 DRAPE 紀錄數 > 0；
 *     drape.size === 0（或全部成員因剛開始淡入 alpha=0 而 painterBlits === 0）的幀 DRAPE 紀錄數 === 0；
 * (c) 平面標記：每一筆 DRAPE 紀錄的 plane === BridgePlane.GROUND；
 * (d) 帶裁切的 DRAPE 紀錄（貼頂面）：裁切前 6 個半平面對得上本幀某個非掉落 TERRAIN op 的頂面六角
 *     （writeDrapeHexClip，容許 1e-3），其 planeY 等於該格頂面高度 op.y − (op.ty − op.th)（容許 1e-3），
 *     且四邊形外框與該格六角外框相交；
 * (e) 不帶裁切的 DRAPE 紀錄（懸空平面）：planeY 等於本幀某個懸空平面成員的 planeZ（容許 1e-3）；
 * (f) 記不下來為零：整段 BridgeFrame.stats 四項（nonBlit、badClip、badBlend、badState）全部 === 0；
 * (g) 位置抽查：對每個貼頂面成員獨立在 MaskRecorder 記錄局部四邊形，驗證帶裁切 DRAPE 紀錄的位置等於
 *     成員中心加上該格位移（m.x, m.footY − planeY），且中心落在該格六角外框內的貼頂面成員，該格至少有一筆
 *     DRAPE 紀錄的中心落在該格六角外框裡；並列印「有紀錄的 (成員, 格) 對數 ÷ 成員圖形真的碰到的 (成員, 格) 對數」
 *     （不設門檻）。
 *
 * 用法：node tools/ui-e2e/bridge-drape-check.mjs
 * 固定種子：21, 7；每場跑 20 秒（timeScale=2），每幀檢查。
 */
import { launchBrowser, START_TEXT, DICE_TITLE } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { pinRenderer } from './lib/renderer-pin.mjs';

const SEEDS = [21, 7];
const SECONDS = 20;
const MIN_DRAPE_FRAMES = 30;
const PLANE_Y_TOL = 1e-3;
const CLIP_PLANE_TOL = 1e-3;
const POS_TOL = 1e-2;
const SERVER_PORT = 3254;

const failures = [];
const { server, port } = await startServer(SERVER_PORT);
const browser = await launchBrowser({ headed: false, unthrottled: false });

async function runSeed(seed) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pinRenderer(`http://localhost:${port}/?lit=0&mute&quality=0`), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 });
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(400);

    const hooked = await page.evaluate(async ({ seed, PLANE_Y_TOL, CLIP_PLANE_TOL, POS_TOL, DICE_TITLE }) => {
        const e = window.__TACTICAL_ENGINE__;
        const mod = (p) => import(p);
        (await mod('/engine/math/rng.ts')).seedSetupStream(seed);
        Array.from(document.querySelectorAll('button')).filter((x) => x.title === DICE_TITLE).forEach((x) => x.click());
        await new Promise((r) => setTimeout(r, 500));
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });

        const { BridgeCapture } = await mod('/engine/renderers/bridge/BridgeCapture.ts');
        const { BridgeFrame, BridgePlane, BridgeSegment, NO_BRIDGE_CLIP, BRIDGE_PLANE_FLOATS } = await mod('/engine/renderers/bridge/BridgeFrame.ts');
        const { DRAPE_HEX_PLANES, BRIDGE_IDENTITY, isDrawableImage, writeDrapeHexClip } = await mod('/engine/renderers/bridge/BridgeDrape.ts');
        const { DRAPE_HEX_RADIUS } = await mod('/engine/renderers/DrapeHexMask.ts');
        const { MaskRecorder } = await mod('/engine/renderers/lighting/MaskRecorder.ts');
        const { RenderOpType } = await mod('/engine/renderers/RenderList.ts');
        const { ISO_SCALE_Y } = await mod('/constants.ts');

        const HEX_HALF_H = DRAPE_HEX_RADIUS * ISO_SCALE_Y;
        const HEX_FLOATS = DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS;

        const M = (window.__BDC__ = {
            sampled: 0,
            drapeNonEmptyFrames: 0,
            drapeVisibleFrames: 0,
            drapeZeroBlitFrames: 0,
            drapeEmptyFrames: 0,
            surfaceMemberSightings: 0,
            raisedMemberSightings: 0,
            drapeQuadsTotal: 0,
            clippedDrapeQuads: 0,
            unclippedDrapeQuads: 0,
            badCountNonEmpty: 0,
            badCountZeroBlit: 0,
            badCountEmpty: 0,
            badPlane: 0,
            badClipTile: 0,
            badClipPlaneY: 0,
            badClipIntersect: 0,
            badClipPos: 0,
            badUnclippedPlaneY: 0,
            touchedPairs: 0,
            recordedPairs: 0,
            centerTileChecks: 0,
            centerTileHits: 0,
            centerTileMisses: 0,
            stats: { nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 },
            statTypeErrors: 0,
            captureErrors: [],
            examples: [],
            zeroBlitNotes: [],
        });
        const note = (kind, text) => { if (M.examples.length < 30) M.examples.push(`${kind}: ${text}`); };

        const capture = new BridgeCapture();
        const out = new BridgeFrame();
        const probeRec = new MaskRecorder();
        const memberScratch = { x: 0, footY: 0, reach: 0, planeZ: NaN, ownQ: 0, ownR: 0, blend: 'source-over' };
        const imgSize = { w: 0, h: 0 };

        const checkFrame = (t) => {
            const pipeline = e.renderer.pipeline;
            const inputs = pipeline.bridgeInputs();
            const layout = e.mapConfig.layout;
            let frame;
            try {
                frame = capture.capture(inputs, layout, t, out);
            } catch (err) {
                if (M.captureErrors.length < 5) M.captureErrors.push(String(err && err.stack ? err.stack : err).slice(0, 400));
                return;
            }
            M.sampled++;

            // (f) 記不下來的統計欄位型別與累計（絕不用 ?? 或 || 遮蔽缺欄位）
            for (const key of ['nonBlit', 'badClip', 'badBlend', 'badState']) {
                const v = frame.stats[key];
                if (typeof v !== 'number' || !Number.isFinite(v)) M.statTypeErrors++;
                else M.stats[key] += v;
            }

            const drape = inputs.drape;
            const drapeSize = drape.size;
            if (drapeSize > 0) M.drapeNonEmptyFrames++;
            else M.drapeEmptyFrames++;

            // 收集本幀非掉落 TERRAIN op 與其六角半平面
            const tiles = [];
            for (let i = 0; i < inputs.ops.count; i++) {
                const op = inputs.ops.ops[i];
                if (op.type !== RenderOpType.TERRAIN || op.z < 0) continue;
                const cx = op.tx;
                const cy = op.ty - op.th;
                const planeY = op.y - cy;
                const clipBuf = new Float32Array(HEX_FLOATS);
                writeDrapeHexClip(clipBuf, 0, cx, cy, DRAPE_HEX_RADIUS, layout);
                tiles.push({
                    op, cx, cy, planeY, clipBuf,
                    minX: cx - DRAPE_HEX_RADIUS, maxX: cx + DRAPE_HEX_RADIUS,
                    minY: cy - HEX_HALF_H, maxY: cy + HEX_HALF_H,
                    quads: [],
                });
            }

            // 獨立檢查本幀 GroundDrapeLayer 成員，並用獨立 MaskRecorder 記錄每個成員的局部四邊形與總貼圖數
            const surfaceMembers = [];
            const raisedPlaneZs = [];
            let painterBlits = 0;
            for (let i = 0; i < drapeSize; i++) {
                if (!drape.readMember(i, memberScratch)) continue;
                const m = { ...memberScratch, entryIndex: i };
                const isRaised = !Number.isNaN(m.planeZ);
                const pctx = probeRec.begin(BRIDGE_IDENTITY, 1, isRaised ? 'source-over' : m.blend);
                drape.paintEntry(i, pctx, layout, t);
                const pn = probeRec.end();
                painterBlits += pn;
                if (!isRaised) {
                    M.surfaceMemberSightings++;
                    const localQuads = [];
                    for (let j = 0; j < pn; j++) {
                        const b = probeRec.at(j);
                        const whole = probeRec.isWhole(b);
                        const natural = probeRec.isNatural(b);
                        if (!isDrawableImage(b.image, imgSize)) continue;
                        const dw = natural ? imgSize.w : b.dw;
                        const dh = natural ? imgSize.h : b.dh;
                        const ox = b.a * b.dx + b.c * b.dy + b.e;
                        const oy = b.b * b.dx + b.d * b.dy + b.f;
                        const ux = b.a * dw, uy = b.b * dw;
                        const vx = b.c * dh, vy = b.d * dh;
                        localQuads.push({
                            minX: ox + Math.min(0, ux) + Math.min(0, vx),
                            maxX: ox + Math.max(0, ux) + Math.max(0, vx),
                            minY: oy + Math.min(0, uy) + Math.min(0, vy),
                            maxY: oy + Math.max(0, uy) + Math.max(0, vy),
                            cx: ox + (ux + vx) * 0.5,
                            cy: oy + (uy + vy) * 0.5,
                        });
                    }
                    m.localQuads = localQuads;
                    surfaceMembers.push(m);
                } else {
                    M.raisedMemberSightings++;
                    raisedPlaneZs.push(m.planeZ);
                }
            }

            // 掃描所有 DRAPE 紀錄
            let drapeQuads = 0;
            for (let i = 0; i < frame.count; i++) {
                const q = frame.at(i);
                if (q.segment !== BridgeSegment.DRAPE) continue;
                drapeQuads++;
                M.drapeQuadsTotal++;

                // (c) plane === GROUND
                if (q.plane !== BridgePlane.GROUND) {
                    M.badPlane++;
                    note('plane', `quad#${i} plane=${q.plane} != GROUND`);
                }

                const qMinX = q.ox + Math.min(0, q.ux) + Math.min(0, q.vx);
                const qMaxX = q.ox + Math.max(0, q.ux) + Math.max(0, q.vx);
                const qMinY = q.oy + Math.min(0, q.uy) + Math.min(0, q.vy);
                const qMaxY = q.oy + Math.max(0, q.uy) + Math.max(0, q.vy);
                const qCx = q.ox + (q.ux + q.vx) * 0.5;
                const qCy = q.oy + (q.uy + q.vy) * 0.5;

                if (q.clip !== NO_BRIDGE_CLIP) {
                    M.clippedDrapeQuads++;
                    const clip = frame.clipAt(q.clip);
                    if (typeof clip.count !== 'number' || clip.count < DRAPE_HEX_PLANES) {
                        M.badClipTile++;
                        note('clipCount', `quad#${i} clip.count=${clip.count}`);
                        continue;
                    }
                    // 找出對應此裁切六角的 TERRAIN op（高崖在等角投影下可能與後方低格共用同一個螢幕頂面六角，故同六角裡依 planeY 對應）
                    let anyClipTile = null;
                    let matchedTile = null;
                    for (const tile of tiles) {
                        let same = true;
                        for (let k = 0; k < HEX_FLOATS; k++) {
                            if (Math.abs(clip.planes[clip.start + k] - tile.clipBuf[k]) > CLIP_PLANE_TOL) {
                                same = false;
                                break;
                            }
                        }
                        if (!same) continue;
                        if (!anyClipTile) anyClipTile = tile;
                        if (Number.isFinite(q.planeY) && Math.abs(q.planeY - tile.planeY) <= PLANE_Y_TOL) {
                            matchedTile = tile;
                            break;
                        }
                    }
                    if (!anyClipTile) {
                        M.badClipTile++;
                        note('clipTile', `quad#${i} clip planes match no TERRAIN op`);
                        continue;
                    }
                    // (d) planeY 等於該裁切六角對應之 TERRAIN op 頂面高度（容許 1e-3）
                    if (!matchedTile) {
                        M.badClipPlaneY++;
                        note('clipPlaneY', `quad#${i} planeY=${q.planeY} != tile(${anyClipTile.op.tq},${anyClipTile.op.tr}) planeY=${anyClipTile.planeY}`);
                        matchedTile = anyClipTile;
                    }
                    // (d) 四邊形與該裁切六角外框相交
                    const intersects = !(qMaxX < matchedTile.minX || qMinX > matchedTile.maxX || qMaxY < matchedTile.minY || qMinY > matchedTile.maxY);
                    if (!intersects) {
                        M.badClipIntersect++;
                        note('clipIntersect', `quad#${i} bbox [${qMinX.toFixed(1)},${qMaxX.toFixed(1)}]x[${qMinY.toFixed(1)},${qMaxY.toFixed(1)}] misses tile hex`);
                    }
                    // (g) 位移檢查：此紀錄中心必對得上某個蓋到該格的貼頂面成員（m.x + localCx, m.footY − planeY + localCy）
                    let posMatched = false;
                    for (const m of surfaceMembers) {
                        if (!drape.coversTile(m.entryIndex, matchedTile.op)) continue;
                        const shiftX = m.x;
                        const shiftY = m.footY - matchedTile.planeY;
                        for (const lq of m.localQuads) {
                            if (Math.abs(qCx - (lq.cx + shiftX)) <= POS_TOL && Math.abs(qCy - (lq.cy + shiftY)) <= POS_TOL) {
                                posMatched = true;
                                break;
                            }
                        }
                        if (posMatched) break;
                    }
                    if (!posMatched) {
                        M.badClipPos++;
                        note('clipPos', `quad#${i} center (${qCx.toFixed(2)},${qCy.toFixed(2)}) matches no covering surface member on tile(${matchedTile.op.tq},${matchedTile.op.tr})`);
                    }
                    matchedTile.quads.push({ cx: qCx, cy: qCy });
                } else {
                    M.unclippedDrapeQuads++;
                    // (e) 不帶裁切的 DRAPE 紀錄：planeY 等於某個懸空平面成員的 planeZ（容許 1e-3）
                    const ok = Number.isFinite(q.planeY) && raisedPlaneZs.some((pz) => Math.abs(q.planeY - pz) <= PLANE_Y_TOL);
                    if (!ok) {
                        M.badUnclippedPlaneY++;
                        note('unclippedPlaneY', `quad#${i} planeY=${q.planeY} matches none of raised planeZs=${JSON.stringify(raisedPlaneZs)}`);
                    }
                }
            }

            // (b) drape.size > 0 且 painterBlits > 0 ⇒ DRAPE 紀錄數 > 0；drape.size === 0（或全體 alpha=0 的起始幀）⇒ DRAPE 紀錄數 === 0
            if (drapeSize > 0) {
                if (painterBlits > 0) {
                    M.drapeVisibleFrames++;
                    if (drapeQuads === 0) {
                        M.badCountNonEmpty++;
                        note('countNonEmpty', `frame t=${t.toFixed(3)} drape.size=${drapeSize} painterBlits=${painterBlits} but DRAPE quads=0`);
                    }
                } else {
                    M.drapeZeroBlitFrames++;
                    if (M.zeroBlitNotes.length < 5) M.zeroBlitNotes.push(`t=${t.toFixed(3)} drape.size=${drapeSize} painterBlits=0`);
                    if (drapeQuads !== 0) {
                        M.badCountZeroBlit++;
                        note('countZeroBlit', `frame t=${t.toFixed(3)} drape.size=${drapeSize} painterBlits=0 but DRAPE quads=${drapeQuads}`);
                    }
                }
            } else if (drapeQuads !== 0) {
                M.badCountEmpty++;
                note('countEmpty', `frame t=${t.toFixed(3)} drape.size=0 but DRAPE quads=${drapeQuads}`);
            }

            // (g) 抽查位置與 (成員, 格) 覆蓋比例統計
            for (const m of surfaceMembers) {
                if (m.localQuads.length === 0) continue;
                for (const tile of tiles) {
                    if (!drape.coversTile(m.entryIndex, tile.op)) continue;
                    const shiftX = m.x;
                    const shiftY = m.footY - tile.planeY;
                    let touches = false;
                    let hasCenterInTile = false;
                    for (const lq of m.localQuads) {
                        if (!(lq.maxX + shiftX < tile.minX || lq.minX + shiftX > tile.maxX || lq.maxY + shiftY < tile.minY || lq.minY + shiftY > tile.maxY)) {
                            touches = true;
                        }
                        const wx = lq.cx + shiftX;
                        const wy = lq.cy + shiftY;
                        if (wx >= tile.minX && wx <= tile.maxX && wy >= tile.minY && wy <= tile.maxY) {
                            hasCenterInTile = true;
                        }
                    }
                    if (touches) {
                        M.touchedPairs++;
                        const hasRecord = tile.quads.some((tq) =>
                            m.localQuads.some((lq) => Math.abs(tq.cx - (lq.cx + shiftX)) <= POS_TOL && Math.abs(tq.cy - (lq.cy + shiftY)) <= POS_TOL)
                        );
                        if (hasRecord) M.recordedPairs++;
                    }
                    if (hasCenterInTile) {
                        M.centerTileChecks++;
                        const centerHit = tile.quads.some((tq) =>
                            tq.cx >= tile.minX && tq.cx <= tile.maxX && tq.cy >= tile.minY && tq.cy <= tile.maxY
                        );
                        if (centerHit) M.centerTileHits++;
                        else {
                            M.centerTileMisses++;
                            note('centerTile', `member(${m.entryIndex}) on tile(${tile.op.tq},${tile.op.tr}) has no DRAPE quad center inside tile hex bbox`);
                        }
                    }
                }
            }
        };

        const pipeline = e.renderer.pipeline;
        const origDraw = pipeline.draw;
        pipeline.draw = function (...args) {
            const r = origDraw.apply(this, args);
            if (e.isRunning) checkFrame(args[7]);
            return r;
        };
        e.play();
        e.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 2 });
        return { agents: e.agents.length, scene: e.currentScene.id };
    }, { seed, PLANE_Y_TOL, CLIP_PLANE_TOL, POS_TOL, DICE_TITLE });

    await page.waitForTimeout(SECONDS * 1000);
    const r = await page.evaluate(() => window.__BDC__);
    await ctx.close();

    const where = `seed ${seed} (${hooked.scene}, ${hooked.agents} units)`;
    const pairRatio = r.touchedPairs > 0 ? (r.recordedPairs / r.touchedPairs).toFixed(4) : 'N/A';
    console.log(`[drape-check] ${where}: sampled=${r.sampled} drapeNonEmpty=${r.drapeNonEmptyFrames} (visible=${r.drapeVisibleFrames}, zeroBlit=${r.drapeZeroBlitFrames}) drapeEmpty=${r.drapeEmptyFrames} surfaceMembers=${r.surfaceMemberSightings} raisedMembers=${r.raisedMemberSightings}`);
    console.log(`[drape-check] ${where}: drapeQuads=${r.drapeQuadsTotal} (clipped=${r.clippedDrapeQuads}, unclipped=${r.unclippedDrapeQuads}) | pairs=${r.recordedPairs}/${r.touchedPairs} (${pairRatio}) | centerTileHits=${r.centerTileHits}/${r.centerTileChecks}`);
    console.log(`[drape-check] ${where}: unrecordable=${JSON.stringify(r.stats)} | errors={countNonEmpty:${r.badCountNonEmpty}, countZeroBlit:${r.badCountZeroBlit}, countEmpty:${r.badCountEmpty}, plane:${r.badPlane}, clipTile:${r.badClipTile}, clipPlaneY:${r.badClipPlaneY}, clipIntersect:${r.badClipIntersect}, clipPos:${r.badClipPos}, unclippedPlaneY:${r.badUnclippedPlaneY}, centerMiss:${r.centerTileMisses}, statType:${r.statTypeErrors}}`);
    if (r.zeroBlitNotes.length > 0) console.log(`[drape-check] ${where}: zero-blit drape frames: ${r.zeroBlitNotes.join(', ')}`);

    if (r.captureErrors.length > 0) failures.push(`${where}: capture threw: ${r.captureErrors[0]}`);
    if (r.badCountNonEmpty > 0) failures.push(`${where}: (b) drape.size > 0 with painterBlits > 0 but DRAPE quads === 0 on ${r.badCountNonEmpty} frames`);
    if (r.badCountZeroBlit > 0) failures.push(`${where}: (b) drape.size > 0 with painterBlits === 0 but DRAPE quads > 0 on ${r.badCountZeroBlit} frames`);
    if (r.badCountEmpty > 0) failures.push(`${where}: (b) drape.size === 0 but DRAPE quads > 0 on ${r.badCountEmpty} frames`);
    if (r.badPlane > 0) failures.push(`${where}: (c) ${r.badPlane} DRAPE quads did not have plane === GROUND`);
    if (r.badClipTile > 0) failures.push(`${where}: (d) ${r.badClipTile} clipped DRAPE quads matched no TERRAIN op hex`);
    if (r.badClipPlaneY > 0) failures.push(`${where}: (d) ${r.badClipPlaneY} clipped DRAPE quads had wrong planeY`);
    if (r.badClipIntersect > 0) failures.push(`${where}: (d) ${r.badClipIntersect} clipped DRAPE quads did not intersect tile hex bbox`);
    if (r.badClipPos > 0) failures.push(`${where}: (g) ${r.badClipPos} clipped DRAPE quads had wrong shifted position`);
    if (r.badUnclippedPlaneY > 0) failures.push(`${where}: (e) ${r.badUnclippedPlaneY} unclipped DRAPE quads matched no raised planeZ`);
    if (r.centerTileMisses > 0) failures.push(`${where}: (g) ${r.centerTileMisses} center-tile checks had no DRAPE quad center inside tile hex bbox`);
    if (r.statTypeErrors > 0) failures.push(`${where}: (f) ${r.statTypeErrors} invalid stats fields`);
    for (const key of ['nonBlit', 'badClip', 'badBlend', 'badState']) {
        if (r.stats[key] !== 0) failures.push(`${where}: (f) stats.${key}=${r.stats[key]} !== 0`);
    }
    if (errors.length > 0) failures.push(`${where}: page errors: ${errors.slice(0, 2).join(' | ')}`);
    if (r.examples.length > 0) console.log(`[drape-check] ${where}: examples\n  ${r.examples.slice(0, 16).join('\n  ')}`);
    return r;
}

const totals = {
    sampled: 0,
    drapeNonEmptyFrames: 0,
    drapeVisibleFrames: 0,
    drapeZeroBlitFrames: 0,
    surfaceMemberSightings: 0,
    raisedMemberSightings: 0,
    drapeQuadsTotal: 0,
    clippedDrapeQuads: 0,
    unclippedDrapeQuads: 0,
    touchedPairs: 0,
    recordedPairs: 0,
    centerTileChecks: 0,
    centerTileHits: 0,
};

try {
    for (const seed of SEEDS) {
        const r = await runSeed(seed);
        totals.sampled += r.sampled;
        totals.drapeNonEmptyFrames += r.drapeNonEmptyFrames;
        totals.drapeVisibleFrames += r.drapeVisibleFrames;
        totals.drapeZeroBlitFrames += r.drapeZeroBlitFrames;
        totals.surfaceMemberSightings += r.surfaceMemberSightings;
        totals.raisedMemberSightings += r.raisedMemberSightings;
        totals.drapeQuadsTotal += r.drapeQuadsTotal;
        totals.clippedDrapeQuads += r.clippedDrapeQuads;
        totals.unclippedDrapeQuads += r.unclippedDrapeQuads;
        totals.touchedPairs += r.touchedPairs;
        totals.recordedPairs += r.recordedPairs;
        totals.centerTileChecks += r.centerTileChecks;
        totals.centerTileHits += r.centerTileHits;
    }
} finally {
    await browser.close();
    await server.close();
}

// (a) 樣本非空檢查
if (totals.drapeVisibleFrames < MIN_DRAPE_FRAMES) {
    failures.push(`(a) only ${totals.drapeVisibleFrames} frames had drape.size > 0 with painterBlits > 0 (need >= ${MIN_DRAPE_FRAMES})`);
}
if (totals.surfaceMemberSightings === 0) {
    failures.push('(a) no surface-draped member (planeZ NaN) appeared across all seeds');
}
if (totals.raisedMemberSightings === 0) {
    failures.push('(a) no raised-plane member (finite planeZ) appeared across all seeds');
}

const totalPairRatio = totals.touchedPairs > 0 ? (totals.recordedPairs / totals.touchedPairs).toFixed(4) : 'N/A';
console.log(`[drape-check] TOTAL: sampled=${totals.sampled} drapeNonEmpty=${totals.drapeNonEmptyFrames} (visible=${totals.drapeVisibleFrames}, zeroBlit=${totals.drapeZeroBlitFrames}) surfaceMembers=${totals.surfaceMemberSightings} raisedMembers=${totals.raisedMemberSightings} drapeQuads=${totals.drapeQuadsTotal} (clipped=${totals.clippedDrapeQuads}, unclipped=${totals.unclippedDrapeQuads}) pairs=${totals.recordedPairs}/${totals.touchedPairs} (${totalPairRatio}) centerTileHits=${totals.centerTileHits}/${totals.centerTileChecks}`);
console.log(failures.length > 0 ? `FAIL:\n- ${failures.join('\n- ')}` : `PASS: bridge drape check passed (${totals.drapeQuadsTotal} DRAPE quads across ${totals.drapeVisibleFrames} visible drape frames)`);
process.exit(failures.length > 0 ? 1 : 0);
