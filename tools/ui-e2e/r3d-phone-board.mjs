// ╔══════════════════════════════════════════════════════════════════╗
// ║  r3d-phone-board — 手機條件下的同鏡位對照板擷取工具               ║
// ║  職責：走正式建置（dist/，先 npm run build），在手機條件          ║
// ║    （393x695、DPR 3、觸控、ios-constraints-shim、?quality=0）下  ║
// ║    播固定回放 bench-40-ult.json，於三個具名時刻（開打不久、       ║
// ║    近戰混戰、奧義高峰）凍結（戰鬥時間停、導播關），各拍一張       ║
// ║    新渲染器（?r3d=1，手機預設不覆寫旋鈕）與舊管線開燈（lit=1）的  ║
// ║    合成畫面（含 HUD），同 tick、同鏡位；寫 result.json 並呼叫     ║
// ║    tools/ui-e2e/phone-board.py 排成三欄對照板。                   ║
// ║  上游：tools/ui-e2e/lib/phone-device.mjs、                       ║
// ║        tools/ui-e2e/phone-board.py、public/replays/bench-40-ult.json║
// ║  用法：先 npm run build，再 npm run r3d:phone-board               ║
// ║  輸出：docs/plans/render-arch/look/phone/（png、result.json、     ║
// ║        board_<時刻>.jpg）。前提不成立退出碼 1。                   ║
// ╚══════════════════════════════════════════════════════════════════╝

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { attachIosSim, loadIosSimEnv, PHONE_CONTEXT_OPTIONS, phoneGpuLaunchArgs } from './lib/phone-device.mjs';
import { shotGlOnly } from './lib/r3d-canvas.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = resolve(ROOT, 'docs/plans/render-arch/look/phone');
const REPLAY = 'bench-40-ult.json';
const PREVIEW_PORT = 5196;
const SIM_HZ = 60;
const SIM_STEP_S = 1 / SIM_HZ;
/** 比 GAME_LOOP_PARAM.MAX_TICKS_PER_FRAME（15）大的前置量，確保單幀不會跳過目標 tick */
const APPROACH_LEAD_TICKS = 20;
const SETTLE_FRAMES = 10;
const READY_TIMEOUT_MS = 45000;
const ADVANCE_TIMEOUT_MS = 180000;
const HUD_DRAIN_TIMEOUT_MS = 6000;
const RECENTER_SETTLE_MS = 250;
const CAMERA_EPS_PX = 1e-3;
const CAMERA_EPS_ZOOM = 1e-5;
const EXPECT_UNITS_MIN = 20;

/**
 * 三個凍結時刻（60 Hz 模擬 tick；回放 bench-40-ult.json 全長 1284 ticks＝21.4 s、MAGMA 40 人）：
 * - opening（t=45，0.75 s）：開打不久，40 人全數存活、隊形展開剛開始施法與接戰（實測橋四邊形 1,857，地塊與單位清楚不被滿屏奧義蓋住）。
 * - melee（t=300，5.0 s）：雙方前排接戰進入近戰混戰，場上同時有地面危害與多段技能（存活 36/40 人，實測橋四邊形 3,422）。
 * - ult_peak（t=540，9.0 s）：實測 bench-40-ult.json 掃描中橋四邊形數高峰附近（實測 5,097 筆，奧義連鎖疊加最密）。
 */
const MOMENTS = [
    { name: 'opening', label: '開打不久', tick: 45, reason: '0.75s into bench-40-ult: opening engagement with all 40 units alive before full-screen ult overlap (1,857 bridge quads)' },
    { name: 'melee', label: '近戰混戰', tick: 300, reason: '5.0s into bench-40-ult: armies converged in active melee clash (36/40 alive, 3,422 bridge quads)' },
    { name: 'ult_peak', label: '奧義高峰', tick: 540, reason: '9.0s into bench-40-ult: peak bridge quad density during chained ultimates (5,097 bridge quads)' },
];

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
    const a = argv.find((x) => x.startsWith(`--${name}=`));
    return a ? a.slice(name.length + 3) : dflt;
};
const GPU = opt('gpu', 'high');
const SKIP_BOARD = argv.includes('--no-board');

function requireDist() {
    const index = resolve(ROOT, 'dist/index.html');
    if (!existsSync(index)) {
        console.error('r3d-phone-board: dist/ not found. Run `npm run build` first.');
        process.exit(1);
    }
}

function readReplayMeta() {
    const replayPath = resolve(ROOT, 'public/replays', REPLAY);
    const data = JSON.parse(readFileSync(replayPath, 'utf8'));
    return {
        sceneId: data.start?.snapshot?.sceneId ?? 'UNKNOWN',
        initialUnits: data.start?.snapshot?.units?.length ?? 0,
        endTick: data.endTick ?? 0,
    };
}

/** 頁面端：從 dev 全域或 React 19 fiber 樹取得現有的 GameEngine 實例（不改引擎程式） */
const FIND_ENGINE_SRC = `(() => {
    if (window.__TACTICAL_ENGINE__) return window.__TACTICAL_ENGINE__;
    const anchors = [document.querySelector('[data-hud]'), document.querySelector('canvas'), document.getElementById('root')];
    for (const el of anchors) {
        if (!el) continue;
        const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        if (!key) continue;
        let f = el[key];
        while (f) {
            const eng = f.memoizedProps && f.memoizedProps.engine;
            if (eng && eng.state && eng.state.time && eng.bus && eng.renderer) return eng;
            f = f.return;
        }
    }
    return null;
})()`;

async function openReplayPage(browser, port, query, variant, iosEnv) {
    const ctx = await browser.newContext(PHONE_CONTEXT_OPTIONS);
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
            pageErrors.push(m.text());
        }
    });
    await attachIosSim(page, iosEnv);

    const url = `http://localhost:${port}/?${query}&quality=0&mute&replay=${encodeURIComponent(REPLAY)}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: READY_TIMEOUT_MS });

    // 回放開始後立刻暫停，讓所有素材、模型與著色器在 tick 接近 0 時就緒，不漏掉第一個時刻
    await page.waitForFunction(
        (src) => {
            const e = eval(src);
            if (!e || !e.commands?.replay?.active) return false;
            e.state.time.timeScale = 0;
            e.state.time.targetTimeScale = 0;
            return true;
        },
        FIND_ENGINE_SRC,
        { timeout: READY_TIMEOUT_MS },
    );

    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: READY_TIMEOUT_MS });

    if (variant === 'r3d') {
        await page.waitForFunction(
            () => {
                const r = window.__R3D__;
                if (!r || !String(r.state ?? '').startsWith('active')) return false;
                const u = r.info?.().units;
                return !!u && u.pending === 0 && u.drawn > 0;
            },
            null,
            { timeout: READY_TIMEOUT_MS },
        );
    } else {
        await page.waitForFunction(
            () => typeof window.__LIGHTING__ === 'string' && window.__LIGHTING__ !== 'loading',
            null,
            { timeout: READY_TIMEOUT_MS },
        );
    }

    // 等 GameCanvas 的 recenterSoon（100ms）跑完
    await page.waitForTimeout(RECENTER_SETTLE_MS);

    const init = await page.evaluate((src) => {
        const e = eval(src);
        const gl = document.createElement('canvas').getContext('webgl2');
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        const r3dInfo = window.__R3D__?.info?.() ?? null;
        return {
            gpu,
            tick: e.state.time.tick,
            units: e.agents.length,
            sceneId: e.currentScene?.id ?? null,
            r3dState: window.__R3D__?.state ?? null,
            r3dInfo,
            lightingState: window.__LIGHTING__ ?? null,
            dpr: window.devicePixelRatio,
            pointerCoarse: window.matchMedia('(pointer: coarse)').matches,
        };
    }, FIND_ENGINE_SRC);

    return { ctx, page, pageErrors, init };
}

/**
 * 把頁面推進到精確的 targetTick 並凍結（戰鬥時間停、導播關、鏡頭對齊）。
 * 若傳入 targetCamera（舊管線頁），凍結後強制 CAMERA_SNAP 到同一個鏡位。
 */
async function advanceAndFreeze(page, variant, targetTick, targetCamera) {
    return page.evaluate(
        async ({ src, variant, targetTick, targetCamera, SIM_STEP_S, APPROACH_LEAD_TICKS, SETTLE_FRAMES, ADVANCE_TIMEOUT_MS, HUD_DRAIN_TIMEOUT_MS }) => {
            const e = eval(src);
            const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
            const trace = [];
            let lastTraceTick = -999;

            if (e.state.time.tick > targetTick) {
                return { ok: false, error: `already past target tick (${e.state.time.tick} > ${targetTick})`, tick: e.state.time.tick };
            }

            // 1. 正常播到接近目標 tick（留 APPROACH_LEAD_TICKS 避免單幀掉幀跳過）
            e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: true });
            const leadStop = Math.max(0, targetTick - APPROACH_LEAD_TICKS);
            if (e.state.time.tick < leadStop) {
                e.state.time.timeScale = 1;
                e.state.time.targetTimeScale = 1;
                const t0 = performance.now();
                while (e.state.time.tick < leadStop && e.isRunning) {
                    await nextFrame();
                    if (variant === 'r3d' && e.state.time.tick - lastTraceTick >= 30) {
                        lastTraceTick = e.state.time.tick;
                        const info = window.__R3D__?.info?.();
                        trace.push({ tick: e.state.time.tick, units: e.agents.length, quads: info?.bridge?.quads ?? 0, calls: info?.calls ?? 0 });
                    }
                    if (performance.now() - t0 > ADVANCE_TIMEOUT_MS) {
                        e.state.time.timeScale = 0;
                        e.state.time.targetTimeScale = 0;
                        return { ok: false, error: `timed out advancing to tick ${targetTick} (stopped at ${e.state.time.tick})`, tick: e.state.time.tick };
                    }
                }
            }

            // 2. 停下主迴圈步進，逐 tick 精確走到 targetTick（模擬與表現層同步步進）
            e.state.time.timeScale = 0;
            e.state.time.targetTimeScale = 0;
            while (e.state.time.tick < targetTick && e.isRunning) {
                e.tick(SIM_STEP_S);
                e.state.time.timeScale = 1;
                e.renderer.update(SIM_STEP_S, e, undefined, 1);
                e.state.time.timeScale = 0;
            }

            // 3. 凍結（戰鬥時間停、導播關、清除導播焦點避免 REC 紅點閃爍）
            e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
            e.state.director.targetId = null;
            e.state.time.timeScale = 0;
            e.state.time.targetTimeScale = 0;

            // 4. 鎖定鏡位：r3d 取回放當下的鏡位並 snap 停住；舊管線 snap 到同一個鏡位
            const cam = e.renderer.camera;
            const snap = targetCamera ?? { x: cam.x, y: cam.y, zoom: cam.zoom };
            e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: snap.x, y: snap.y, zoom: snap.zoom });

            // 5. 等鏡頭抖動與即時浮動文字（HUDSystem.update 吃真實時間）落定，讓連拍可逐像素比對
            const drainStart = performance.now();
            while (performance.now() - drainStart < HUD_DRAIN_TIMEOUT_MS) {
                await nextFrame();
                const trauma = typeof cam.getTrauma === 'function' ? cam.getTrauma() : 0;
                const floating = e.renderer.hud?.damageNumbers?.length ?? 0;
                if (trauma === 0 && floating === 0) break;
            }
            // 再 snap 一次確保座標精準無殘留漂移，並等 SETTLE_FRAMES 幀畫穩
            e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: snap.x, y: snap.y, zoom: snap.zoom });
            for (let i = 0; i < SETTLE_FRAMES; i++) await nextFrame();

            const info = variant === 'r3d' ? window.__R3D__?.info?.() ?? null : null;
            return {
                ok: true,
                tick: e.state.time.tick,
                battleTime: e.state.time.battleTime,
                units: e.agents.length,
                aliveUnits: e.agents.filter((a) => a.hp > 0).length,
                floatingTextsLeft: e.renderer.hud?.damageNumbers?.length ?? 0,
                camera: { x: cam.x, y: cam.y, zoom: cam.zoom },
                r3dInfo: info,
                trace,
            };
        },
        {
            src: FIND_ENGINE_SRC,
            variant,
            targetTick,
            targetCamera,
            SIM_STEP_S,
            APPROACH_LEAD_TICKS,
            SETTLE_FRAMES,
            ADVANCE_TIMEOUT_MS,
            HUD_DRAIN_TIMEOUT_MS,
        },
    );
}

/** 逐像素比對兩張 PNG buffer（在瀏覽器端用 createImageBitmap 解成 RGBA，不依賴外部套件） */
async function diffPngBuffers(page, bufA, bufB) {
    return page.evaluate(async ({ b64A, b64B }) => {
        const decode = async (b64) => {
            const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
            const bmp = await createImageBitmap(blob);
            const c = document.createElement('canvas');
            c.width = bmp.width;
            c.height = bmp.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(bmp, 0, 0);
            bmp.close();
            return { width: c.width, height: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
        };
        const [a, b] = await Promise.all([decode(b64A), decode(b64B)]);
        if (a.width !== b.width || a.height !== b.height) {
            return { width: a.width, height: a.height, diffPx: -1, maxDiff: 255, total: a.width * a.height, box: null };
        }
        let diffPx = 0;
        let maxDiff = 0;
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -1;
        let y1 = -1;
        const total = a.width * a.height;
        for (let p = 0; p < total; p++) {
            const i = p * 4;
            const d = Math.max(
                Math.abs(a.data[i] - b.data[i]),
                Math.abs(a.data[i + 1] - b.data[i + 1]),
                Math.abs(a.data[i + 2] - b.data[i + 2]),
                Math.abs(a.data[i + 3] - b.data[i + 3]),
            );
            if (d > 0) {
                diffPx++;
                if (d > maxDiff) maxDiff = d;
                const x = p % a.width;
                const y = (p - x) / a.width;
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
            }
        }
        return {
            width: a.width,
            height: a.height,
            diffPx,
            maxDiff,
            total,
            box: diffPx > 0 ? { x0, y0, x1, y1 } : null,
        };
    }, { b64A: bufA.toString('base64'), b64B: bufB.toString('base64') });
}

requireDist();
mkdirSync(OUT, { recursive: true });
const replayMeta = readReplayMeta();
const iosEnv = loadIosSimEnv();
const failures = [];

const server = await preview({ root: ROOT, preview: { port: PREVIEW_PORT, strictPort: false }, logLevel: 'error' });
const port = server.config.preview.port;
const closeServer = () => new Promise((r) => server.httpServer.close(r));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: phoneGpuLaunchArgs(GPU) });

const result = {
    at: new Date().toISOString(),
    replay: REPLAY,
    sceneId: replayMeta.sceneId,
    expectedInitialUnits: replayMeta.initialUnits,
    device: PHONE_CONTEXT_OPTIONS,
    gpuMode: GPU,
    gpu: '',
    r3d: null,
    oldLit: null,
    moments: [],
    preconditions: {},
    failures: [],
};

try {
    console.log(`[r3d-phone-board] serving dist/ on port ${port}, replay=${REPLAY} (${replayMeta.sceneId}, ${replayMeta.initialUnits} units)`);

    // ── 1. 新渲染器（?r3d=1，手機預設，不覆寫旋鈕） ─────────────────────
    const r3dRun = await openReplayPage(browser, port, 'r3d=1', 'r3d', iosEnv);
    const r3dSnapshots = [];
    try {
        result.gpu = r3dRun.init.gpu;
        result.r3d = {
            state: r3dRun.init.r3dState,
            initialUnits: r3dRun.init.units,
            initialTick: r3dRun.init.tick,
            msaa: r3dRun.init.r3dInfo?.msaa ?? null,
            worldScale: r3dRun.init.r3dInfo?.worldScale ?? null,
            worldMaxDpr: r3dRun.init.r3dInfo?.worldMaxDpr ?? null,
            bufferW: r3dRun.init.r3dInfo?.bufferW ?? null,
            bufferH: r3dRun.init.r3dInfo?.bufferH ?? null,
            hdr: r3dRun.init.r3dInfo?.hdr ?? null,
            bloom: r3dRun.init.r3dInfo?.bloom ?? null,
            pointerCoarse: r3dRun.init.pointerCoarse,
            dpr: r3dRun.init.dpr,
            pageErrors: r3dRun.pageErrors,
        };
        console.log(`[r3d-phone-board] r3d: ${result.r3d.state} | buffer ${result.r3d.bufferW}x${result.r3d.bufferH} | worldScale ${result.r3d.worldScale} | msaa ${result.r3d.msaa} | units ${result.r3d.initialUnits} | gpu ${result.gpu}`);

        for (const m of MOMENTS) {
            const snap = await advanceAndFreeze(r3dRun.page, 'r3d', m.tick, null);
            if (!snap.ok) {
                failures.push(`r3d ${m.name}: ${snap.error}`);
                r3dSnapshots.push({ moment: m, snap, aa: null, file: `${m.name}_r3d.png` });
                continue;
            }
            for (const row of snap.trace) {
                console.log(`  [trace] tick=${row.tick} units=${row.units} quads=${row.quads} calls=${row.calls}`);
            }
            const file = `${m.name}_r3d.png`;
            // 凍結檢查只比 GL 畫布（世界本身）：HUD 左上角的 FPS 字樣每秒更新一次，整張合成畫面連拍會跨過更新邊界。
            const gl1 = await shotGlOnly(r3dRun.page);
            const gl2 = await shotGlOnly(r3dRun.page);
            const aa = await diffPngBuffers(r3dRun.page, gl1, gl2);
            // 對照板用的是使用者在手機上看到的整張（含 HUD）
            const finalShot = await r3dRun.page.screenshot();
            writeFileSync(join(OUT, file), finalShot);
            console.log(`[r3d-phone-board] r3d ${m.name} (t=${snap.tick}, alive=${snap.aliveUnits}/${snap.units}, quads=${snap.r3dInfo?.bridge?.quads}, calls=${snap.r3dInfo?.calls}): AA diffPx=${aa.diffPx} maxDiff=${aa.maxDiff}${aa.box ? ` box=${JSON.stringify(aa.box)}` : ''}`);
            r3dSnapshots.push({ moment: m, snap, aa, file });
        }
    } finally {
        await r3dRun.ctx.close();
    }

    // ── 2. 舊管線開燈（不帶 r3d，lit=1），同 tick、同鏡位 ─────────────────
    const oldRun = await openReplayPage(browser, port, 'lit=1', 'oldLit', iosEnv);
    const oldSnapshots = [];
    try {
        result.oldLit = {
            lightingState: oldRun.init.lightingState,
            initialUnits: oldRun.init.units,
            initialTick: oldRun.init.tick,
            pointerCoarse: oldRun.init.pointerCoarse,
            dpr: oldRun.init.dpr,
            pageErrors: oldRun.pageErrors,
        };
        console.log(`[r3d-phone-board] oldLit: ${result.oldLit.lightingState} | units ${result.oldLit.initialUnits}`);

        for (let i = 0; i < MOMENTS.length; i++) {
            const m = MOMENTS[i];
            const targetCam = r3dSnapshots[i]?.snap?.ok ? r3dSnapshots[i].snap.camera : null;
            const snap = await advanceAndFreeze(oldRun.page, 'oldLit', m.tick, targetCam);
            const file = `${m.name}_old_lit.png`;
            if (!snap.ok) {
                failures.push(`oldLit ${m.name}: ${snap.error}`);
                oldSnapshots.push({ moment: m, snap, file });
                continue;
            }
            await oldRun.page.screenshot({ path: join(OUT, file) });
            console.log(`[r3d-phone-board] oldLit ${m.name} (t=${snap.tick}, alive=${snap.aliveUnits}/${snap.units}, cam=${snap.camera.x.toFixed(1)},${snap.camera.y.toFixed(1)}@${snap.camera.zoom.toFixed(3)}) -> ${file}`);
            oldSnapshots.push({ moment: m, snap, file });
        }
    } finally {
        await oldRun.ctx.close();
    }

    // ── 3. 彙整與前提檢查 ───────────────────────────────────────────────
    for (let i = 0; i < MOMENTS.length; i++) {
        const m = MOMENTS[i];
        const r = r3dSnapshots[i];
        const o = oldSnapshots[i];
        const rCam = r?.snap?.camera ?? null;
        const oCam = o?.snap?.camera ?? null;
        const camMatch = Boolean(
            rCam && oCam
            && Math.abs(rCam.x - oCam.x) < CAMERA_EPS_PX
            && Math.abs(rCam.y - oCam.y) < CAMERA_EPS_PX
            && Math.abs(rCam.zoom - oCam.zoom) < CAMERA_EPS_ZOOM,
        );
        result.moments.push({
            name: m.name,
            label: m.label,
            targetTick: m.tick,
            reason: m.reason,
            tick: r?.snap?.tick ?? null,
            oldLitTick: o?.snap?.tick ?? null,
            battleTime: r?.snap?.battleTime ?? null,
            units: r?.snap?.units ?? null,
            oldLitUnits: o?.snap?.units ?? null,
            aliveUnits: r?.snap?.aliveUnits ?? null,
            camera: rCam,
            oldLitCamera: oCam,
            cameraMatch: camMatch,
            r3dMetrics: r?.snap?.r3dInfo ? {
                calls: r.snap.r3dInfo.calls,
                triangles: r.snap.r3dInfo.triangles,
                bridgeQuads: r.snap.r3dInfo.bridge?.quads ?? null,
                bridgeRuns: r.snap.r3dInfo.bridge?.runs ?? null,
                unitsDrawn: r.snap.r3dInfo.units?.drawn ?? null,
                unitsPending: r.snap.r3dInfo.units?.pending ?? null,
                unitsFailed: r.snap.r3dInfo.units?.failed ?? null,
                bufferW: r.snap.r3dInfo.bufferW,
                bufferH: r.snap.r3dInfo.bufferH,
                worldScale: r.snap.r3dInfo.worldScale,
                msaa: r.snap.r3dInfo.msaa,
            } : null,
            r3dFrozenAA: r?.aa ?? null,
            files: {
                r3d: r.file,
                oldLit: o.file,
                board: `board_${m.name}.jpg`,
            },
        });
    }

    const checks = {
        gpuStringPresent: Boolean(result.gpu),
        r3dActive: String(result.r3d?.state ?? '').startsWith('active'),
        oldLitActive: String(result.oldLit?.lightingState ?? '').startsWith('active'),
        msaaZero: result.r3d?.msaa === 0,
        worldScaleBelowOne: typeof result.r3d?.worldScale === 'number' && result.r3d.worldScale > 0 && result.r3d.worldScale < 1,
        initialUnitsMatch: result.r3d?.initialUnits === replayMeta.initialUnits && result.oldLit?.initialUnits === replayMeta.initialUnits,
        unitsMatchAllMoments: result.moments.every((m) => m.units === m.oldLitUnits && m.units >= EXPECT_UNITS_MIN && m.r3dMetrics?.unitsPending === 0 && m.r3dMetrics?.unitsFailed === 0),
        ticksMatchAllMoments: result.moments.every((m) => m.tick === m.targetTick && m.oldLitTick === m.targetTick),
        cameraMatchAllMoments: result.moments.every((m) => m.cameraMatch),
        r3dFrozenIdenticalAllMoments: result.moments.every((m) => m.r3dFrozenAA && m.r3dFrozenAA.diffPx === 0 && m.r3dFrozenAA.maxDiff === 0),
        noPageErrors: (result.r3d?.pageErrors?.length ?? 0) === 0 && (result.oldLit?.pageErrors?.length ?? 0) === 0,
    };
    result.preconditions = checks;

    if (!checks.gpuStringPresent) failures.push('no UNMASKED_RENDERER_WEBGL GPU string');
    if (!checks.r3dActive) failures.push(`r3d not active: ${result.r3d?.state}`);
    if (!checks.oldLitActive) failures.push(`old pipeline lighting not active: ${result.oldLit?.lightingState}`);
    if (!checks.msaaZero) failures.push(`r3d msaa is ${result.r3d?.msaa}, expected 0`);
    if (!checks.worldScaleBelowOne) failures.push(`r3d worldScale is ${result.r3d?.worldScale}, expected < 1`);
    if (!checks.initialUnitsMatch) failures.push(`initial units mismatch: r3d=${result.r3d?.initialUnits}, oldLit=${result.oldLit?.initialUnits}, replay=${replayMeta.initialUnits}`);
    if (!checks.unitsMatchAllMoments) failures.push(`units check failed: ${result.moments.map((m) => `${m.name}(r3d=${m.units},old=${m.oldLitUnits},pend=${m.r3dMetrics?.unitsPending},fail=${m.r3dMetrics?.unitsFailed})`).join(', ')}`);
    if (!checks.ticksMatchAllMoments) failures.push(`tick mismatch: ${result.moments.map((m) => `${m.name}(want=${m.targetTick},r3d=${m.tick},old=${m.oldLitTick})`).join(', ')}`);
    if (!checks.cameraMatchAllMoments) failures.push(`camera mismatch: ${result.moments.filter((m) => !m.cameraMatch).map((m) => m.name).join(', ')}`);
    if (!checks.r3dFrozenIdenticalAllMoments) failures.push(`r3d A/A frozen check failed: ${result.moments.map((m) => `${m.name}(diffPx=${m.r3dFrozenAA?.diffPx},max=${m.r3dFrozenAA?.maxDiff})`).join(', ')}`);
    if (!checks.noPageErrors) failures.push(`page errors: r3d=${result.r3d?.pageErrors?.length ?? 0}, oldLit=${result.oldLit?.pageErrors?.length ?? 0}`);

    result.failures = failures;
    writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(`[r3d-phone-board] wrote ${join(OUT, 'result.json')}`);
} finally {
    await browser.close();
    await closeServer();
}

if (!SKIP_BOARD && failures.length === 0) {
    const py = spawnSync('python', [resolve(HERE, 'phone-board.py')], { cwd: ROOT, stdio: 'inherit' });
    if (py.error) {
        console.error(`[r3d-phone-board] failed to run phone-board.py: ${py.error.message}`);
        process.exit(1);
    }
    if (py.status !== 0) {
        console.error(`[r3d-phone-board] phone-board.py exited with code ${py.status}`);
        process.exit(py.status ?? 1);
    }
}

console.log(failures.length ? `r3d-phone-board: RED\n  ${failures.join('\n  ')}` : 'r3d-phone-board: GREEN');
process.exit(failures.length ? 1 : 0);
