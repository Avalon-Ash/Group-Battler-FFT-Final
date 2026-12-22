/**
 * 3D 畫面基準（npm run r3d:fidelity 比對、npm run r3d:fidelity:record 錄製）：證明「這次重構沒有改到畫面」。
 *
 * 場景：五個地形各一張（交付回放的開戰前佈陣，不開打）＋一張凍住的 20 人混戰（battle）＋一張玩家正在下指令的
 * 戰場（orders：瞄準圈、射程格、範圍預覽、移動路徑、目標線）。每個場景兩張圖分開比：
 *   gl    3D 畫布自己的像素
 *   page  瀏覽器合成後的 3D 畫布＋2D 疊層（血條、飄字、狀態圖示）；React 介面藏起來，介面改版不該讓這支變紅
 *
 * 決定性全部從外面釘（seededHarnessInit：亂數有種子、時鐘是假的、畫面只在 __stepFrames 時前進）：
 *   - 時鐘停著等下載、解碼與真實計時器做完，再一次走固定的格數；載入快慢與先後不會變成畫面差異。
 *   - three.js 給每個物件抽的 uuid 不佔有種子的那一串：重構多建或少建物件，粒子與震動才不會跟著移位。
 *   - 出貨的畫面選項全開（雲、落瀑、落葉、草、網點、移軸都在畫面裡），只釘 quality=0。
 * 雜訊、門檻與靈敏度的數字：docs/plans/render-arch/MEASUREMENT.md §11。
 *
 * 只能和錄製時同一張顯示卡比（meta.json）。不過時新、舊、差異圖在 out/r3d-fidelity/。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { createServer } from 'vite';
import { root, seededHarnessInit } from './lib/coord-probes.mjs';
import { assertMainGpu, getEnvInfo, launchBrowser } from './lib/perf-common.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const BASELINE = join(here, 'baseline', 'r3d-fidelity');
const META = join(BASELINE, 'meta.json');
const OUT = join(here, 'out', 'r3d-fidelity');
const record = process.argv.includes('--record');

const VIEW = { width: 800, height: 450 };
const SEED = 1337;
const STILL = { frames: 90, camera: { x: 0, y: -60, zoom: 0.57 } };
const SCENES = [
    ...['VOID', 'FOREST', 'ICE', 'MAGMA', 'DESERT'].map((biome) => ({ name: biome, replay: `deliver-${biome.toLowerCase()}.json`, ...STILL })),
    {
        name: 'battle', replay: 'bench-20.json', frames: 210, camera: { x: 0, y: -113, zoom: 0.75 },
        // 主角：開戰前就交給玩家，才有輪廓；危害區：這份回放裡很少自然出現，四種各放一塊（不傷人、不過期）
        hero: 0,
        hazards: [['FIRE', 3, 1], ['POISON', -4, 3], ['ICE', 0, 2], ['GRAVITY', 1, -2]],
    },
    { name: 'orders', replay: 'bench-20.json', frames: 60, camera: { x: 0, y: -113, zoom: 0.75 }, hero: 0, hazards: [], orders: true },
];
/** 一次走這麼多格就停下來等圖解碼：開打後才第一次用到的連續圖是這時候載的 */
const CHUNK_FRAMES = 30;
/**
 * 新開的頁面有兩種畫法：全畫面零散 26～78 個像素差 1，重畫同一刻之後固定在其中一種（場景資料沒變，推論是驅動程式換上
 * 最佳化過的著色器）。先隔一下重畫幾次再拍，平常就是 0；機器很忙時偶爾來不及換，靠 LIMIT.px 吸收。
 */
const SETTLE_DRAWS = 4;
const SETTLE_GAP_MS = 60;
/** 網路安靜這麼久（真實毫秒）才算載完；要比視窗改變尺寸與重新置中的計時器（50＋100 毫秒）長 */
const QUIET_MS = 500;
const READY_MS = 90000;

/** 差異像素＝任一色版不同；px 個以內、每個最多差 delta 算雜訊（同一份程式量到最多 78 個、差 1，MEASUREMENT.md §11） */
const LIMIT = { px: 120, delta: 1 };

const raw = (input) => sharp(input).removeAlpha().raw().toBuffer();
const asImage = (data) => sharp(data, { raw: { ...VIEW, channels: 3 } });

function diffOf(a, b) {
    const picture = Buffer.alloc(a.length);
    let px = 0, delta = 0;
    for (let i = 0; i < a.length; i += 3) {
        const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
        if (d === 0) continue;
        px++;
        delta = Math.max(delta, d);
        // 差 1 也要看得見
        picture.fill(Math.min(255, 60 + d * 8), i, i + 3);
    }
    return { px, delta, picture, ok: px <= LIMIT.px && delta <= LIMIT.delta };
}

const PICTURES = ['gl', 'page'];
/** page 存成「減掉 gl」的差（逐位元組、繞回 256）：兩張幾乎一樣，直接存要多佔一倍 */
const baselineFiles = (scene) => ['gl', 'page_minus_gl'].map((n) => join(BASELINE, `${scene.name}_${n}.webp`));
async function saveBaseline(scene, { gl, page }) {
    const data = [gl, page.map((v, i) => v - gl[i])];
    await Promise.all(baselineFiles(scene).map((file, i) => asImage(data[i]).webp({ lossless: true, effort: 6 }).toFile(file)));
}
async function loadBaseline(scene) {
    const [gl, rest] = await Promise.all(baselineFiles(scene).map(raw));
    return { gl, page: rest.map((v, i) => v + gl[i]) };
}

/** 開一頁新的、走到場景的那一刻、拍兩張圖；頁面留著給 checkContent 用，由呼叫端關 */
async function shoot(browser, url, scene) {
    const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // 圖或模型抓不到、解不開都會記在這裡（vite 沒有 favicon，每次都 404）
    const logged = [];
    page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) logged.push(`${m.text().split('\n')[0]} ${m.location().url}`); });
    let open = 0, changedAt = Date.now();
    page.on('request', () => { open++; changedAt = Date.now(); });
    for (const end of ['requestfinished', 'requestfailed']) page.on(end, () => { open--; changedAt = Date.now(); });
    const quiet = async () => {
        changedAt = Date.now();
        while (open > 0 || Date.now() - changedAt < QUIET_MS) await page.waitForTimeout(25);
    };

    await page.addInitScript(seededHarnessInit);
    await page.goto(`${url}?r3d=1&quality=0&mute&replay=${scene.replay}`);
    await page.waitForFunction(() => window.__R3D__?.load?.()?.state === 'open' && window.__TACTICAL_ENGINE__?.commands?.replay, null, { polling: 50, timeout: READY_MS });
    const load = await page.evaluate(async () => {
        // 飄字第一次用到某個字重時才下載字型：先全部載好
        await Promise.all([...document.fonts].map((f) => f.load()));
        return window.__R3D__.load();
    });
    if (load.failed > 0 || load.timedOut) throw new Error(`${scene.name}: world gate opened incomplete ${JSON.stringify(load)}`);
    // 前幾格才會要障礙物與佈景的模型、定畫布尺寸
    for (let i = 0; i < 2; i++) {
        await page.evaluate(() => window.__stepFrames(3));
        await quiet();
    }

    await page.evaluate(async ({ scene, SEED }) => {
        const e = window.__TACTICAL_ENGINE__;
        const { fetchPublicReplay } = await import('/engine/presentation/ReplayIO.ts');
        const { startReplay } = await import('/engine/core/Replay.ts');
        const { restoreMatch } = await import('/engine/core/MatchSnapshot.ts');
        const { seedSetupStream } = await import('/engine/math/rng.ts');
        const { file } = await fetchPublicReplay(scene.replay);
        window.__resetSeed(SEED);
        seedSetupStream(SEED);
        // three.js 每建一個物件、材質、幾何或貼圖就用 Math.random 抽 4 個數當 uuid：改用真亂數，和畫面用的那一串分開
        // shortcut: 靠呼叫堆疊裡的函式名認，three.js 改名時下面的 __uuidDraws 檢查會報錯，到時改這個名字
        const seeded = Math.random;
        window.__uuidDraws = 0;
        Math.random = () => {
            if (!new Error().stack.includes('generateUUID')) return seeded();
            window.__uuidDraws++;
            return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
        };
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        if (scene.hero === undefined) {
            e.commands.attachReplay(null);
            restoreMatch(e, file.start.snapshot);
            // 出生的下落與淡入由模擬推進，這裡不開打
            for (const a of e.agents) a.spawnTimer = 0;
        } else {
            file.start.snapshot.units[scene.hero].controller = 'PLAYER';
            startReplay(e, file);
            for (const [type, q, r] of scene.hazards) {
                const cells = [[0, 0], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => ({ q: q + dq, r: r + dr }));
                e.hazardSystem.registerHazard({ id: `fidelity-${type}`, type, cells, duration: 9999, sourceId: 'fidelity', team: 1, color: '#ffffff', power: 0, tickInterval: 9999, lastTickTime: 0, centerQ: q, centerR: r, pullRadius: 0 }, e);
            }
        }
        window.__stepFrames(1);
    }, { scene, SEED });
    await quiet();

    const { png, state } = await page.evaluate(async ({ scene, CHUNK_FRAMES, SETTLE_DRAWS, SETTLE_GAP_MS }) => {
        const e = window.__TACTICAL_ENGINE__;
        if (!window.__uuidDraws) throw new Error('no uuid draw seen: three.js renamed generateUUID, its draws are back in the seeded stream');
        const { filmsSettled } = await import('/engine/renderers/vfxparts/FilmSheets.ts');
        const holdCamera = () => { const c = e.renderer.camera, { x, y, zoom } = scene.camera; c.x = c.targetX = x; c.y = c.targetY = y; c.zoom = c.targetZoom = zoom; };
        for (let left = scene.frames; left > 0; left -= CHUNK_FRAMES) {
            holdCamera();
            window.__stepFrames(Math.min(left, CHUNK_FRAMES));
            await filmsSettled();
        }
        // 每次都重新固定鏡頭：讓出去的空檔裡，介面的重新置中計時器可能剛好到
        const redraw = () => { holdCamera(); window.__stepFrames(1, 0); };
        if (scene.orders) {
            // 時間停在這一刻，模擬不會把這些欄位蓋回去。瞄準範圍技才有「點下去打到哪」的預覽
            const { targetModeOf, skillTeams } = await import('/engine/core/SkillQueries.ts');
            const { HexUtils } = await import('/engine/utils.ts');
            const hero = e.agents.find((a) => a.controller === 'PLAYER');
            const foe = e.agents.filter((a) => a.hp > 0 && a.team !== hero.team).sort((a, b) => HexUtils.dist(hero, a) - HexUtils.dist(hero, b))[0];
            const skill = e.skillDB.find((s) => s.type === 'AOE' && s.team === hero.team && targetModeOf(s) !== 'SELF' && skillTeams(s) === 'ENEMY');
            hero.skillIds[0] = skill.id;
            e.state.aim = { agentId: hero.id, slot: 0 };
            hero.trajectory = [[1, 0], [2, 0], [2, 1], [2, 2]].map(([q, r]) => ({ q: hero.q + q, r: hero.r + r })).filter((h) => e.isValid(h.q, h.r));
            hero.target = foe;
            const draw = e.renderer.draw.bind(e.renderer);
            e.renderer.draw = (ctx, engine, camera, highlight, fps, hovered, ...rest) => draw(ctx, engine, camera, hero, fps, { q: foe.q, r: foe.r }, ...rest);
        }
        for (let i = 0; i < SETTLE_DRAWS; i++) {
            redraw();
            await new Promise((r) => setTimeout(r, SETTLE_GAP_MS));
        }
        redraw();
        const [overlay, gl] = document.querySelectorAll('canvas');
        // 同一個同步段落裡讀：GL 畫布沒有保留繪圖緩衝，讓出去就被合成器清掉
        const png = gl.toDataURL();
        for (const c of [overlay, gl]) c.dataset.fidelity = '';
        const hide = document.createElement('style');
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-fidelity] { visibility: visible !important; }';
        document.head.append(hide);
        const c = e.renderer.camera;
        return { png, state: { clock: performance.now(), tick: e.state.time.tick, alive: e.agents.filter((a) => a.hp > 0).length, camera: [c.x, c.y, c.zoom], random: Math.random() } };
    }, { scene, CHUNK_FRAMES, SETTLE_DRAWS, SETTLE_GAP_MS });
    const shots = { gl: await raw(Buffer.from(png.split(',')[1], 'base64')), page: await raw(await page.screenshot()) };
    if (errors.length) throw new Error(`${scene.name}: page errors ${errors.slice(0, 3).join(' | ')}`);
    return { shots, state, logged, page, close: () => context.close() };
}

/**
 * 錄製前確認畫面裡真的有該有的東西：同一刻把一樣東西關掉重畫，至少要有這麼多像素變。
 * 沒有這一步，剪影或輪廓根本沒入鏡時基準照樣會過。會改到引擎狀態，所以只在拍完之後做。
 */
const MIN_PART_PX = 60;
async function checkContent(page, scene, shots) {
    const found = await page.evaluate(({ battle, orders }) => {
        const e = window.__TACTICAL_ENGINE__;
        const r3d = window.__R3D__;
        const [overlay, gl] = document.querySelectorAll('canvas');
        const copy = document.createElement('canvas');
        copy.width = gl.width;
        copy.height = gl.height;
        const ctx = copy.getContext('2d', { willReadFrequently: true });
        const look = (withOverlay) => {
            window.__stepFrames(1, 0);
            ctx.drawImage(gl, 0, 0);
            if (withOverlay) ctx.drawImage(overlay, 0, 0);
            return ctx.getImageData(0, 0, copy.width, copy.height).data;
        };
        const changed = (off, withOverlay = false) => {
            const before = look(withOverlay);
            off();
            const after = look(withOverlay);
            let px = 0;
            for (let i = 0; i < before.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(before[i + k] - after[i + k]) > 1)) px++;
            return px;
        };
        const out = { obstacles: changed(() => r3d.setLayerVisible('obstacles', false)) };
        r3d.setLayerVisible('obstacles', true);
        if (battle) {
            // 即時奧義沒有單獨的開關，看數量
            if (r3d.info().liveUlts.active < 1) throw new Error('no live ultimate is playing');
            out.silhouettes = changed(() => r3d.setXrayVisible(false));
            out.hazards = changed(() => { e.state.spatialHazards.length = 0; });
            out.statuses = changed(() => { for (const a of e.agents) for (const slot of Object.values(a.effects)) slot.remaining = 0; });
            out.effects = changed(() => r3d.setBridgeVisible(false));
            // 排在橋關掉之後：主角腳下那格的光也看 controller，它畫在橋上
            out.heroOutline = changed(() => { e.agents.find((a) => a.controller === 'PLAYER').controller = 'AI'; });
        }
        if (orders) {
            const hero = e.agents.find((a) => a.controller === 'PLAYER');
            out.targetLine = changed(() => { hero.target = null; }, true);
            out.path = changed(() => { hero.trajectory = []; }, true);
            out.aim = changed(() => { e.state.aim = null; }, true);
        }
        out.units = changed(() => r3d.setLayerVisible('units', false));
        return out;
    }, { battle: scene.hazards?.length > 0, orders: scene.orders });
    found.overlay = diffOf(shots.gl, shots.page).px;
    console.log(`[r3d-fidelity] ${scene.name}: pixels drawn by each part ${JSON.stringify(found)}`);
    const missing = Object.keys(found).filter((k) => found[k] < MIN_PART_PX);
    if (missing.length) throw new Error(`${scene.name}: not in the picture: ${missing.join(', ')}`);
}

// 相依套件預先打包的快取放自己這裡：工作樹的 node_modules 連到主資料夾，共用快取會和別的工作樹的伺服器互相蓋掉。
// 同一個原因要放行真正的 node_modules，否則字型被擋，疊層的字會和主資料夾拍的不同。
const server = await createServer({
    root, cacheDir: join(here, 'out', '.vite-r3d-fidelity'), logLevel: 'error',
    server: { port: 3271, host: '127.0.0.1', fs: { allow: [root, realpathSync(join(root, 'node_modules'))] } },
});
await server.listen();
const url = server.resolvedUrls.local[0];
// 疊層文字的灰階不跟著主螢幕的登錄檔設定走（同 render-fidelity）
const browser = await launchBrowser({ headed: false, extraArgs: ['--disable-features=UseGammaContrastRegistrySettings'] });
const failures = [];
const passed = [];
try {
    const probe = await browser.newPage();
    const { gpu } = await getEnvInfo(probe, true);
    await probe.close();
    assertMainGpu({ gpu });
    const env = { gpu, browser: browser.version() };
    console.log(`[r3d-fidelity] ${record ? 'record' : 'compare'} on ${env.gpu}, browser ${env.browser}`);

    let meta = { ...env, states: {} };
    if (!record) {
        if (!existsSync(META)) throw new Error(`no baseline in ${BASELINE}: run npm run r3d:fidelity:record on the code you want to compare with`);
        meta = JSON.parse(readFileSync(META, 'utf8'));
        if (meta.gpu !== env.gpu) throw new Error(`baseline was recorded on "${meta.gpu}"; pictures from another GPU are not comparable`);
        if (meta.browser !== env.browser) console.warn(`[r3d-fidelity] WARNING: baseline was recorded with browser ${meta.browser}; if every scene fails, suspect the browser first`);
    }
    for (const dir of record ? [BASELINE, OUT] : [OUT]) mkdirSync(dir, { recursive: true });
    // 上次失敗的圖留著會被當成這次的
    for (const f of readdirSync(OUT)) if (f.endsWith('.png')) rmSync(join(OUT, f));

    for (const scene of SCENES) {
        const now = await shoot(browser, url, scene);
        if (record) {
            if (now.logged.length) throw new Error(`${scene.name}: the page logged errors, something may be missing from the picture:\n  ${now.logged.join('\n  ')}`);
            await checkContent(now.page, scene, now.shots);
            await now.close();
            // 拍第二次：自己和自己都對不上的場景不能當基準
            const again = await shoot(browser, url, scene);
            await again.close();
            for (const kind of PICTURES) {
                const d = diffOf(now.shots[kind], again.shots[kind]);
                if (!d.ok) throw new Error(`${scene.name} ${kind}: two captures of the same code differ by ${d.px} px (max ${d.delta}); not recorded`);
            }
            passed.push([scene, now.shots]);
            meta.states[scene.name] = now.state;
            continue;
        }
        await now.close();
        const sameState = JSON.stringify(now.state) === JSON.stringify(meta.states[scene.name]);
        const base = await loadBaseline(scene);
        for (const kind of PICTURES) {
            const d = diffOf(base[kind], now.shots[kind]);
            console.log(`[r3d-fidelity] ${scene.name.padEnd(7)} ${kind.padEnd(4)} ${String(d.px).padStart(6)} px differ (<= ${LIMIT.px}), max ${d.delta} (<= ${LIMIT.delta}) -> ${d.ok ? 'PASS' : 'FAIL'}`);
            if (d.ok) continue;
            for (const [tag, data] of [['new', now.shots[kind]], ['old', base[kind]], ['diff', d.picture]]) await asImage(data).png().toFile(join(OUT, `${scene.name}_${kind}_${tag}.png`));
            failures.push(`${scene.name} ${kind}`);
        }
        if (now.logged.length) console.log(`[r3d-fidelity] ${scene.name}: the page logged errors\n  ${now.logged.join('\n  ')}`);
        if (!sameState) console.log(`[r3d-fidelity] ${scene.name}: the battle itself differs, not only its picture (simulation, camera or number of random draws)\n  old ${JSON.stringify(meta.states[scene.name])}\n  new ${JSON.stringify(now.state)}`);
    }
    // 全部場景都過了才寫：中途失敗不留下新舊混雜的基準
    if (record) {
        for (const [scene, shots] of passed) await saveBaseline(scene, shots);
        writeFileSync(META, `${JSON.stringify(meta, null, 2)}\n`);
    }
} finally {
    await browser.close();
    await server.close();
}
console.log(failures.length ? `FAIL: ${failures.join(', ')} -> ${OUT}` : record ? `RECORDED -> ${BASELINE}` : 'PASS');
process.exit(failures.length ? 1 : 0);
