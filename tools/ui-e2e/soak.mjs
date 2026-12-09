// 長跑探針（npm run perf:soak）：同一頁連續換很多場，每換一場記一列資源數字；頁面當掉、停住、變慢或資源一直長，就以非零退出碼結束。
// 來由：HANDOFF「瀏覽器探針換很多場（約 20～30 場）後頁面會當」，調查與數字在 docs/plans/soak-hang.md。
//
// 換場方式（--mode）：
//   showcase     展示模式自己一局接一局（產品首頁的路；探針只送 SET_TIME_SCALE 加速，走 UICommand）。
//   play-ui      PLAY 模式（選主角→開打），每場打完按結算畫面的「再來一場」（play-next-btn，產品 UI 的路）。
//   play-direct  PLAY 模式，主角陣亡或分出勝負就直接呼叫 engine.matchFlow.nextPlayMatch()（舊探針 input-latency3 的路，
//                戰鬥中途就換場；產品 UI 只有結算畫面那顆鈕會呼叫它）。
// 其他參數：--lit=1|0（打光開關，網址 ?lit=）、--matches=60、--minutes=9（到了就停，HEAVY 一次不超過 10 分鐘）、
//   --scale=5（時間倍率，上限是 UI_SETTINGS.TIME_SCALE.max；1＝真實速度）、--query=<額外網址參數>、--out=<檔名>、
//   --heavy=<HEAVY 檔路徑>（開跑前占、跑完放；沒有分段：同一頁不能暫停又不重載，CDP 的 Page.setWebLifecycleState frozen
//   在無頭下頁面照跑，2026-11-28 量過，見 soak-hang.md）、
//   --inject-leak（工具自我驗證：每開一場在頁面裡多留一張 INJECT_SIDE² 畫布，偵測器應該紅；不是產品的問題）、
//   --bare（對照：不掛 init script、不聽 console、不開 Performance，每場只量瀏覽器各行程的記憶體；分辨「探針自己累積」）、
//   --no-reuse-atlas-blob（預設是開著的：同一張單位圖集第二次起 Response.blob() 回第一次的 Blob，所以 Playwright 下 browser 行程不再每場多一份；
//   開著時 browserMB 的 GROWTH 不再看圖集 fetch 那條路，要看它就加這個旗標；來由與數字在 docs/plans/canvas-workset.md §5）。
// 每場都量瀏覽器各行程的私有記憶體（browser、renderer、GPU，Windows PowerShell）；跑完再量三次：原樣、模擬記憶體壓力＋GC 後、
// 關掉分頁後（分辨可回收的快取、頁面擁有的、瀏覽器自己的）。
//
// 判定（任一成立就紅，退出碼見 EXIT）：
//   HANG     取樣的 page.evaluate 超過 EVAL_TIMEOUT_MS 沒回來；再用 1+1 探一次活性，分「頁面真的當」與「頁面活著、探針在等」。
//   STALL    超過 STALL_WALL_S 秒沒有開新的一場；記下 isRunning、battleTime 有沒有在走、rAF 有沒有在跑。
//   SLOW     一場的每幀中位數連續 SLOW_RUN 場超過基準（第 BASE_FROM～BASE_TO 場的中位數）的 SLOW_FACTOR 倍。
//   GROWTH   跑完時，GROWTH_KEYS 的任一項：後 GROWTH_WINDOW 場的中位數 > 前 GROWTH_WINDOW 場（跳過前 WARMUP 場）的中位數 ×
//            (1+GROWTH_REL) + 該項的絕對容差，而且對場次的 Spearman ρ ≥ GROWTH_RHO（畫布數、heap 每場上下擺很大，用中位數不用極值）。引擎物件圖的容器普查（walk）只列出來、不判紅。
//   NO_UNITS 開場時場上沒有單位（探針前提不成立，數字不算）。
import { createServer } from 'vite';
import { mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, getEnvInfo, assertMainGpu } from './lib/perf-common.mjs';
import { installTrackers, takeFrames, collectSnapshot, frameStats, procMemory, median } from './lib/lifecycle-probe.mjs';
import { pinRenderer } from './lib/renderer-pin.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const outDir = join(here, 'out', 'soak');
mkdirSync(outDir, { recursive: true });
const arg = (name, def) => {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : def;
};
const flag = (name) => process.argv.includes(`--${name}`);

const MODE = arg('mode', 'showcase');
const LIT = arg('lit', '1');
const MATCHES = Number(arg('matches', 60));
const MINUTES = Number(arg('minutes', 9));
const SCALE = Number(arg('scale', 5));
const EXTRA_QUERY = arg('query', '');
const HEAVY_FILE = arg('heavy', '');
/** 寫進 HEAVY 那一行的開頭（PROTOCOL 的格式是 <線> <在跑什麼> <時間>） */
const HEAVY_WHO = arg('heavy-who', 'soak');
/** 預設開（canvas-workset.md §6）：Playwright 掛著 CDP 時，圖集 fetch 的本體被探針的連線留住，browser 行程每場約多 1 MB（8.5 分鐘 72 → 644 MB）；
 *  沒有 Playwright 的同一頁，browser 行程 66～82 MB 不長。開了這個 browser 行程不再長（72 → 72 MB），renderer 與 GPU 的數字不受影響。
 *  要量「圖集每次重新 fetch」本身的成本才用 --no-reuse-atlas-blob。 */
const REUSE_ATLAS_BLOB = !flag('no-reuse-atlas-blob');
/** 單位圖集的網址（SpriteAtlasStore 從這裡 fetch；劑量計數與圖集 blob 重用只看這些） */
const ATLAS_URL_RE_SRC = '/assets/units/[^?]*[.]webp';
/** 物件圖普查每幾場做一次（一次約 0.3 秒；每場都做，展示 60 場塞不進 10 分鐘） */
const WALK_EVERY = 5;
const INJECT_LEAK = flag('inject-leak');
const BARE = flag('bare');
const OUT = join(outDir, arg('out', `soak_${MODE}_lit${LIT}${BARE ? '_bare' : ''}.json`));
if (!['showcase', 'play-ui', 'play-direct'].includes(MODE)) throw new Error(`unknown --mode=${MODE}`);

const VIEWPORT = { width: 1600, height: 900 };
const PLAY_ROLE = 'WARRIOR';
/** 取樣用的 evaluate 等多久算沒回來（GC＋物件圖普查最慢約 1 秒） */
const EVAL_TIMEOUT_MS = 20000;
/** HANG 之後探活性（1+1）等多久 */
const LIVENESS_TIMEOUT_MS = 5000;
/** 多久沒有開新的一場算停住：一場最長的模擬秒（STALL_SIM_S，取試跑量到最長一場的約 2 倍，docs/plans/soak-hang.md）換成真實秒，下限 STALL_MIN_S */
const STALL_SIM_S = 300;
const STALL_MIN_S = 90;
const STALL_WALL_S = Math.max(STALL_MIN_S, STALL_SIM_S / Math.max(1, SCALE));
const POLL_MS = 500;
const SLOW_FACTOR = 3;
const SLOW_RUN = 2;
const BASE_FROM = 2;
const BASE_TO = 6;
const WARMUP = 3;
const GROWTH_WINDOW = 10;
const GROWTH_REL = 0.25;
const GROWTH_RHO = 0.6;
/** 跑完時模擬記憶體壓力、關分頁之後各等多久再量 */
const TAIL_SETTLE_MS = 5000;
/** 判紅的項目與各自的絕對容差（單位見名稱） */
const GROWTH_KEYS = {
    browserMB: 50,
    rendererMB: 50,
    gpuMB: 100,
    heapGcMB: 8,
    dom: 200,
    listeners: 20,
    cdpListeners: 50,
    canvasLive: 5,
    canvasMPx: 2,
    offscreenLive: 5,
    bitmapLive: 5,
    glLive: 10,
    glCanvasLive: 1,
    busHandlers: 5,
    rafLoops: 0.5,
    timeouts: 10,
    intervals: 2,
    audioNodes: 50,
    commandLog: 50,
    engineLogs: 500,
    atlasEntries: 10,
    atlasMPx: 4,
};
/** 自我驗證每場漏的畫布邊長（2048² ≈ 4.2 MPx，60 場約 1 GB，是會把分頁撐爆的量級） */
const INJECT_SIDE = 2048;
const EXIT = { OK: 0, GROWTH: 1, HANG: 2, STALL: 3, SLOW: 4, NO_UNITS: 5, ERROR: 6 };

// ---------------- page-side ----------------
/** init script：GL 物件、getContext、OffscreenCanvas、ImageBitmap 的建立與刪除（不改原始碼） */
function installSoakTrackers({ injectSide, reuseAtlasBlob, atlasUrlSrc }) {
    const S = { glLive: {}, glCreated: {}, contexts: {}, glCanvasRefs: [], offscreenRefs: [], bitmapRefs: [], bitmapsCreated: 0, leak: [], injectSide, atlasFetches: 0, atlasFetchBytes: 0, atlasBlobReused: 0 };
    window.__SOAK = S;
    // 劑量：單位圖集被 fetch 了幾次、幾個位元組（content-length）
    const atlasRe = new RegExp(atlasUrlSrc);
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
        const res = await origFetch(input, init);
        const u = typeof input === 'string' ? input : input.url;
        if (atlasRe.test(u)) { S.atlasFetches++; S.atlasFetchBytes += Number(res.headers.get('content-length') || 0); }
        return res;
    };
    // 「拿掉它」的對照（預設開，--no-reuse-atlas-blob 關）：同一張圖集第二次起，Response.blob() 回第一次的 Blob、不再讀新的本體
    // （模擬提案「每張圖集只留一份編碼資料」；只在探針裡，不改產品）
    if (reuseAtlasBlob) {
        const kept = new Map();
        const origBlob = Response.prototype.blob;
        Response.prototype.blob = async function () {
            const key = this.url.split('?')[0];
            if (!atlasRe.test(key)) return origBlob.call(this);
            const hit = kept.get(key);
            if (hit) { S.atlasBlobReused++; this.body?.cancel().catch(() => {}); return hit; }
            const b = await origBlob.call(this);
            kept.set(key, b);
            return b;
        };
    }
    const G = window.WebGL2RenderingContext && window.WebGL2RenderingContext.prototype;
    if (G) {
        for (const n of ['Texture', 'Framebuffer', 'Buffer', 'Renderbuffer', 'Program', 'Shader', 'VertexArray', 'Query', 'Sampler']) {
            const c = G[`create${n}`];
            const d = G[`delete${n}`];
            if (!c || !d) continue;
            G[`create${n}`] = function (...a) {
                const o = c.apply(this, a);
                if (o) { S.glLive[n] = (S.glLive[n] || 0) + 1; S.glCreated[n] = (S.glCreated[n] || 0) + 1; }
                return o;
            };
            G[`delete${n}`] = function (o) {
                if (o && !o.__soakDeleted) { o.__soakDeleted = true; S.glLive[n] = (S.glLive[n] || 0) - 1; }
                return d.call(this, o);
            };
        }
    }
    // 畫布的建立者：呼叫堆疊上最近兩個原始檔名（mem-probe.mjs 的做法），快照時依建立者數存活的畫布
    const origCreate = document.createElement;
    const fileRe = /\/([A-Za-z0-9_]+)\.tsx?[?:]/;
    document.createElement = function (tag, ...rest) {
        const el = origCreate.call(this, tag, ...rest);
        if (typeof tag === 'string' && tag.toLowerCase() === 'canvas') {
            const names = [];
            for (const line of String(new Error().stack).split('\n').slice(2)) {
                const m = line.match(fileRe);
                if (m && m[1] !== 'CanvasUtils' && !names.includes(m[1])) names.push(m[1]);
                if (names.length >= 2) break;
            }
            el.__who = names.join('<') || '?';
        }
        return el;
    };
    const wrapCtx = (P) => {
        const g = P.getContext;
        P.getContext = function (type, ...r) {
            const ctx = g.call(this, type, ...r);
            if (ctx && !this.__soakCtx) {
                this.__soakCtx = type;
                S.contexts[type] = (S.contexts[type] || 0) + 1;
                if (type === 'webgl2' || type === 'webgl') S.glCanvasRefs.push(new WeakRef(this));
            }
            return ctx;
        };
    };
    wrapCtx(HTMLCanvasElement.prototype);
    if (window.OffscreenCanvas) {
        wrapCtx(window.OffscreenCanvas.prototype);
        const O = window.OffscreenCanvas;
        window.OffscreenCanvas = class extends O {
            constructor(w, h) { super(w, h); S.offscreenRefs.push(new WeakRef(this)); }
        };
    }
    if (window.createImageBitmap) {
        const cib = window.createImageBitmap.bind(window);
        window.createImageBitmap = async (...a) => {
            const b = await cib(...a);
            S.bitmapsCreated++;
            S.bitmapRefs.push(new WeakRef(b));
            return b;
        };
    }
}

/** 引擎載好之後掛上：用開戰快照換了沒有判斷「開了新的一場」（產品訊號，不是探針自己數的），並在每場開頭送 SET_TIME_SCALE */
function installMatchWatcher({ scale }) {
    window.__SOAK ??= {};
    const S = window.__SOAK;
    const e = window.__TACTICAL_ENGINE__;
    // --bare 沒有 init script：用頁面自己的 rAF（多一個 rAF 迴圈，只讀不寫）
    const raf = window.__PL ? window.__PL.rawRaf : window.requestAnimationFrame.bind(window);
    S.matchCount = 0;
    S.matchStartWall = [];
    S.cur = null;
    S.done = [];
    let last = null;
    const tick = () => {
        const ms = e.commands.matchStart;
        if (ms && ms !== last) {
            last = ms;
            S.matchCount++;
            S.matchStartWall.push(performance.now());
            if (S.cur) S.done.push(S.cur);
            S.cur = { idx: S.matchCount, units: e.agents.filter((a) => a.hp > 0).length, scene: e.currentScene?.id ?? null, maxBt: 0, sumScale: 0, frames: 0 };
            if (scale !== 1) e.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: scale });
            if (S.injectSide > 0) {
                const c = document.createElement('canvas');
                c.width = S.injectSide; c.height = S.injectSide;
                c.getContext('2d').fillRect(0, 0, 1, 1);
                S.leak.push(c);
            }
        }
        if (S.cur) {
            S.cur.maxBt = Math.max(S.cur.maxBt, e.state.time.battleTime);
            S.cur.sumScale += e.state.time.timeScale;
            S.cur.frames++;
        }
        raf(tick);
    };
    raf(tick);
}

/** 本工具另外要的數字（collectSnapshot 之外） */
async function soakSnapshot() {
    const S = window.__SOAK;
    const e = window.__TACTICAL_ENGINE__;
    const liveOf = (key, px) => {
        let n = 0, p = 0;
        S[key] = S[key].filter((r) => {
            const o = r.deref();
            if (!o) return false;
            const w = o.width || 0, h = o.height || 0;
            if (px && w * h === 0) return true; // ImageBitmap close() 後寬高是 0：還有參照但不佔記憶體
            n++; p += w * h;
            return true;
        });
        return { n, px: p };
    };
    const out = {};
    out.atlasFetches = S.atlasFetches;
    out.atlasFetchMB = +(S.atlasFetchBytes / 1048576).toFixed(1);
    out.atlasBlobReused = S.atlasBlobReused;
    out.glLive = Object.values(S.glLive).reduce((a, b) => a + b, 0);
    out.glByType = { ...S.glLive };
    out.contexts = { ...S.contexts };
    out.glCanvasLive = liveOf('glCanvasRefs', false).n;
    const off = liveOf('offscreenRefs', false);
    out.offscreenLive = off.n; out.offscreenMPx = +(off.px / 1e6).toFixed(2);
    const bm = liveOf('bitmapRefs', true);
    out.bitmapLive = bm.n; out.bitmapMPx = +(bm.px / 1e6).toFixed(2); out.bitmapsCreated = S.bitmapsCreated;
    const byWho = {};
    for (const r of window.__PL.canvasRefs) {
        const c = r.deref();
        if (!c) continue;
        const k = c.__who || '?';
        const b = (byWho[k] ??= { n: 0, kpx: 0 });
        b.n++; b.kpx += Math.round((c.width * c.height) / 1000);
    }
    out.canvasByWho = Object.fromEntries(Object.entries(byWho).sort((a, b) => b[1].n - a[1].n).slice(0, 12));
    let busHandlers = 0;
    for (const v of e.bus.listeners.values()) busHandlers += v.size;
    out.busHandlers = busHandlers;
    out.commandLog = e.commands.log.length;
    out.battleLog = e.commands.battleLog.length;
    out.pending = e.commands.pendingCount;
    out.engineLogs = e.logger.logs.length;
    out.agents = e.agents.length;
    out.isRunning = e.isRunning;
    out.phase = e.matchFlow?.phase ?? null;
    try {
        const { spriteAtlasStore } = await import('/engine/renderers/units/SpriteAtlasStore.ts');
        const m = spriteAtlasStore.atlases;
        let px = 0;
        const isImg = (v) => v && typeof v === 'object' && (v instanceof HTMLCanvasElement || v instanceof HTMLImageElement || (window.ImageBitmap && v instanceof ImageBitmap) || (window.OffscreenCanvas && v instanceof OffscreenCanvas));
        // 條目裡是 mip 等級 → 畫布的 Map（normalMips、silhouetteMips）；共用剪影另外存在 sharedSilhouettes，同一張只算一次
        const seen = new Set();
        const addImg = (v) => { if (isImg(v) && !seen.has(v)) { seen.add(v); px += (v.width || 0) * (v.height || 0); } };
        const addAny = (v) => { if (v instanceof Map) for (const x of v.values()) addImg(x); else addImg(v); };
        for (const entry of m.values()) for (const v of Object.values(entry)) addAny(v);
        for (const sh of spriteAtlasStore.sharedSilhouettes.values()) addAny(sh.mips);
        out.atlasEntries = m.size;
        out.atlasShared = spriteAtlasStore.sharedSilhouettes.size;
        out.atlasMPx = +(px / 1e6).toFixed(2);
    } catch (err) { out.atlasError = String(err.message).slice(0, 80); }
    try {
        const { getQualityTier } = await import('/engine/renderers/RenderQuality.ts');
        out.qualityTier = getQualityTier();
    } catch { out.qualityTier = null; }
    return out;
}

/** 取第 idx 場（已經結束、換到下一場了）的摘要並清掉 */
function takeMatch(idx) {
    const S = window.__SOAK;
    const i = S.done.findIndex((d) => d.idx === idx);
    const c = i >= 0 ? S.done.splice(i, 1)[0] : null;
    return { count: S.matchCount, cur: c ? { ...c, avgScale: c.frames ? +(c.sumScale / c.frames).toFixed(2) : null } : null };
}

/** STALL／HANG 時的現場：引擎在不在跑、battleTime 有沒有在走、畫面有沒有在更新 */
async function stallProbe() {
    const e = window.__TACTICAL_ENGINE__;
    const raf = window.__PL.rawRaf;
    const bt0 = e.state.time.battleTime;
    let frames = 0;
    const t0 = performance.now();
    await new Promise((res) => { const f = () => { frames++; if (performance.now() - t0 < 2000) raf(f); else res(); }; raf(f); });
    return { isRunning: e.isRunning, phase: e.matchFlow?.phase ?? null, battleTimeDelta2s: +(e.state.time.battleTime - bt0).toFixed(3), rafFrames2s: frames, agents: e.agents.length, isPlay: e.matchFlow?.isPlay ?? null, victory: { ...e.state.victory } };
}

// ---------------- node-side ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class EvalTimeout extends Error {}
function withTimeout(p, ms) {
    let t;
    return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new EvalTimeout(`timeout ${ms}ms`)), ms); })]).finally(() => clearTimeout(t));
}

function spearman(ys) {
    const n = ys.length;
    if (n < 3) return 0;
    const rank = (a) => { const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(n); idx.forEach(([, i], k) => { r[i] = k; }); return r; };
    const rx = ys.map((_, i) => i), ry = rank(ys);
    const mx = (n - 1) / 2;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - mx); dx += (rx[i] - mx) ** 2; dy += (ry[i] - mx) ** 2; }
    return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

function growthVerdict(rows) {
    const body = rows.slice(WARMUP);
    const out = [];
    if (body.length < GROWTH_WINDOW * 2) return { rows: out, insufficient: true };
    for (const [k, tol] of Object.entries(GROWTH_KEYS)) {
        const ys = body.map((r) => r.m[k]).filter((v) => typeof v === 'number');
        if (ys.length < GROWTH_WINDOW * 2) continue;
        const first = ys.slice(0, GROWTH_WINDOW), last = ys.slice(-GROWTH_WINDOW);
        const medFirst = median(first), medLast = median(last);
        const rho = +spearman(ys).toFixed(2);
        const red = medLast > medFirst * (1 + GROWTH_REL) + tol && rho >= GROWTH_RHO;
        out.push({ key: k, first: ys[0], medFirst, medLast, min: Math.min(...ys), max: Math.max(...ys), last: ys[ys.length - 1], rho, red });
    }
    return { rows: out, insufficient: false };
}

function containerGrowth(rows) {
    // 普查每 WALK_EVERY 場才做一次：窗口取有普查的場次的三分之一
    const body = rows.slice(WARMUP).filter((r) => r.containers);
    const win = Math.floor(body.length / 3);
    if (win < 2) return [];
    const keys = new Set();
    for (const r of body) for (const k of Object.keys(r.containers)) keys.add(k);
    const res = [];
    for (const k of keys) {
        const ys = body.map((r) => r.containers[k] ?? 0);
        const first = ys.slice(0, win), last = ys.slice(-win);
        const maxFirst = Math.max(...first), minLast = Math.min(...last);
        if (minLast > maxFirst * (1 + GROWTH_REL) + 2) res.push({ key: k, maxFirst, minLast, last: ys[ys.length - 1], rho: +spearman(ys).toFixed(2) });
    }
    return res.sort((a, b) => b.minLast - b.maxFirst - (a.minLast - a.maxFirst)).slice(0, 25);
}

/** 這支行程寫進 HEAVY 的那一行（含 PID：B 線同時有兩支在等時，不把對方的當成自己的） */
const heavyLine = `${HEAVY_WHO} soak pid${process.pid} ${new Date().toISOString()}`;
const heavyNow = () => { try { return readFileSync(HEAVY_FILE, 'utf8').trim(); } catch { return null; } };
/** 空著、或別人的超過 30 分鐘（PROTOCOL 視為殘留）就寫入自己的；別人占著回 false */
function heavyTake() {
    const cur = heavyNow();
    if (cur !== null && cur !== heavyLine) {
        const iso = cur.split(/\s+/).pop();
        if ((Date.now() - Date.parse(iso)) / 60000 < 30) return false;
    }
    writeFileSync(HEAVY_FILE, `${heavyLine}\n`);
    return true;
}
/** PROTOCOL：寫入 HEAVY 後 2 秒重讀，還是自己的才開跑 */
async function heavyAcquire() {
    if (!HEAVY_FILE) return true;
    if (!heavyTake()) return false;
    await sleep(2000);
    return heavyNow() === heavyLine;
}
function heavyRelease() {
    if (!HEAVY_FILE) return;
    try { if (heavyNow() === heavyLine) unlinkSync(HEAVY_FILE); } catch { /* 已經不在 */ }
}

while (!(await heavyAcquire())) { console.log('[soak] HEAVY 被占著，60 秒後再看'); await sleep(60000); }
process.on('exit', heavyRelease);
const server = await createServer({ root, server: { port: 3231, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const baseUrl = server.resolvedUrls.local[0];
const browser = await launchBrowser({ headed: false, extraArgs: ['--enable-precise-memory-info', '--js-flags=--expose-gc', '--mute-audio'] });
const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
if (!BARE) {
    page.on('pageerror', (err) => errors.push(`pageerror: ${String(err.message).slice(0, 200)}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text().slice(0, 200)}`); });
    await page.addInitScript(installTrackers);
    await page.addInitScript(installSoakTrackers, { injectSide: INJECT_LEAK ? INJECT_SIDE : 0, reuseAtlasBlob: REUSE_ATLAS_BLOB, atlasUrlSrc: ATLAS_URL_RE_SRC });
}
const query = ['mute', `lit=${LIT}`, EXTRA_QUERY].filter(Boolean).join('&');
await page.goto(pinRenderer(`${baseUrl}?${query}`), { waitUntil: 'load' });
await page.waitForFunction(() => window.__TACTICAL_ENGINE__ && window.__TACTICAL_ENGINE__.matchFlow, null, { timeout: 60000 });
const env = await getEnvInfo(page, false);
console.log(`[soak] gpu: ${env.gpu}`);
console.log(`[soak] mode=${MODE} lit=${LIT} scale=${SCALE} matches=${MATCHES} minutes=${MINUTES} viewport=${VIEWPORT.width}x${VIEWPORT.height} query=?${query}${INJECT_LEAK ? ' INJECT_LEAK' : ''}${BARE ? ' BARE' : ''}${REUSE_ATLAS_BLOB ? ' REUSE_ATLAS_BLOB' : ''}`);
assertMainGpu(env);
let cdp = null;
if (!BARE) {
    cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
}
const bcdp = await browser.newBrowserCDPSession();

if (MODE !== 'showcase') {
    await page.waitForSelector('[data-testid="showcase-mode-swap"]', { timeout: 30000 });
    await page.click('[data-testid="showcase-mode-swap"]');
    await page.click('[data-testid="showcase-play-btn"]');
    await page.click(`[data-testid="play-role-${PLAY_ROLE}"]`);
    await page.click('[data-testid="play-start-btn"]');
    await page.waitForSelector('[data-testid="play-hud"]', { timeout: 30000 });
}
await page.evaluate(installMatchWatcher, { scale: SCALE });

const rows = [];
let verdict = null;
const gaps = [];
const t0 = Date.now();
const wallS = () => (Date.now() - t0) / 1000;
let lastCount = 0;
let lastNewAt = Date.now();
let lastRaf = 0;
let lastRowAt = Date.now();
let slowRun = 0;
let baseFrame = null;

async function ev(fn, a) {
    try {
        return await withTimeout(page.evaluate(fn, a), EVAL_TIMEOUT_MS);
    } catch (err) {
        if (!(err instanceof EvalTimeout)) throw err;
        let alive = false;
        try { alive = (await withTimeout(page.evaluate(() => 1 + 1), LIVENESS_TIMEOUT_MS)) === 2; } catch { alive = false; }
        verdict = { code: 'HANG', at: rows.length, detail: { alive, note: alive ? '頁面活著（1+1 回得來），是那個 evaluate 沒有結束' : '頁面沒有回應（1+1 也回不來）' } };
        throw err;
    }
}

/** 瀏覽器各行程私有記憶體（MB）：GPU 行程的類型字串是 GPU，其餘小寫 */
async function procMB() {
    const p = await procMemory(bcdp);
    return { browserMB: p.browser_privMB ?? null, rendererMB: p.renderer_privMB ?? null, gpuMB: p.GPU_privMB ?? null, ...(p.error ? { procError: p.error } : {}) };
}

async function takeBareRow(count) {
    const match = await ev(takeMatch, count);
    const m = await procMB();
    const row = { match: count, wallS: +wallS().toFixed(1), matchWallS: null, prev: match.cur, m };
    rows.push(row);
    const prevWall = rows.length > 1 ? rows[rows.length - 2].wallS : 0;
    row.matchWallS = +(row.wallS - prevWall).toFixed(1);
    console.log(`#${String(count).padStart(3)} t=${String(row.wallS).padStart(6)}s dt=${String(row.matchWallS).padStart(5)} units=${match.cur?.units} scene=${match.cur?.scene} bt=${match.cur ? match.cur.maxBt.toFixed(0) : '-'} browserMB=${m.browserMB} rendererMB=${m.rendererMB} gpuMB=${m.gpuMB}`);
    return row;
}

async function takeRow(count) {
    if (BARE) return takeBareRow(count);
    const { frames, rafCalls } = await ev(takeFrames);
    const now = Date.now();
    const match = await ev(takeMatch, count);
    const snap = await ev(collectSnapshot, { gc: true, walk: count % WALK_EVERY === 0 });
    const extra = await ev(soakSnapshot);
    const cm = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const secs = (now - lastRowAt) / 1000;
    const appRafPerSec = (rafCalls - lastRaf) / secs;
    const framesPerSec = frames.length / secs;
    lastRaf = rafCalls; lastRowAt = now;
    const fs = frameStats(frames);
    const m = {
        heapGcMB: +(snap.heapAfter / 1048576).toFixed(1),
        cdpHeapMB: +(cm.JSHeapUsedSize / 1048576).toFixed(1),
        dom: snap.dom,
        cdpNodes: cm.Nodes,
        listeners: snap.listeners.total,
        cdpListeners: cm.JSEventListeners,
        canvasLive: snap.canvases.live,
        canvasMPx: +(snap.canvases.livePixels / 1e6).toFixed(2),
        timeouts: snap.timers.timeouts,
        intervals: snap.timers.intervals,
        audioNodes: snap.audio.liveNodes,
        rafLoops: framesPerSec > 0 ? +(appRafPerSec / framesPerSec).toFixed(2) : null,
        vfxParticles: snap.curated.vfxParticles,
        ...extra,
        ...(await procMB()),
    };
    const row = {
        match: count,
        wallS: +wallS().toFixed(1),
        matchWallS: null,
        prev: match.cur,
        frame: fs,
        m,
        containers: snap.containers,
    };
    rows.push(row);
    const prevWall = rows.length > 1 ? rows[rows.length - 2].wallS : 0;
    row.matchWallS = +(row.wallS - prevWall).toFixed(1);
    console.log(`#${String(count).padStart(3)} t=${String(row.wallS).padStart(6)}s dt=${String(row.matchWallS).padStart(5)} units=${match.cur?.units} scene=${match.cur?.scene} bt=${match.cur ? match.cur.maxBt.toFixed(0) : '-'} heap=${m.heapGcMB} dom=${m.dom} lst=${m.listeners}/${m.cdpListeners} canv=${m.canvasLive}/${m.canvasMPx}MPx off=${m.offscreenLive} bmp=${m.bitmapLive} gl=${m.glLive} glc=${m.glCanvasLive} bus=${m.busHandlers} raf=${m.rafLoops} cmd=${m.commandLog} logs=${m.engineLogs} atlas=${m.atlasEntries}/${m.atlasMPx}MPx fetch=${m.atlasFetches}/${m.atlasFetchMB}MB reuse=${m.atlasBlobReused} q=${m.qualityTier} fmed=${fs.median} p95=${fs.p95} max=${fs.max} MB br/rend/gpu=${m.browserMB}/${m.rendererMB}/${m.gpuMB}`);
    return row;
}

async function drive() {
    if (MODE === 'play-ui') {
        const btn = await page.$('[data-testid="play-next-btn"]');
        if (btn) { await btn.click().catch(() => {}); }
    } else if (MODE === 'play-direct') {
        await ev(() => {
            const e = window.__TACTICAL_ENGINE__;
            const h = e.agents.find((a) => a.id === e.matchFlow.playHeroId);
            if (!h || h.hp <= 0 || e.state.victory.isFinishing) e.matchFlow.nextPlayMatch();
        });
    }
}

try {
    while (rows.length < MATCHES && wallS() < MINUTES * 60) {
        await sleep(POLL_MS);
        await drive();
        const count = await ev(() => window.__SOAK.matchCount);
        if (count > lastCount) {
            // 兩次輪詢之間開了不只一場：中間那幾場沒有列，記下來（不能靜默略過）
            if (count > lastCount + 1 && lastCount > 0) { gaps.push({ from: lastCount, to: count - 2 }); console.log(`[soak] WARN 第 ${lastCount}～${count - 2} 場沒有列（輪詢之間開了 ${count - lastCount} 場）`); }
            lastCount = count;
            lastNewAt = Date.now();
            if (count >= 2) {
                const row = await takeRow(count - 1);
                if (row.prev && row.prev.units === 0) { verdict = { code: 'NO_UNITS', at: row.match }; break; }
                if (rows.length === BASE_TO && !BARE) baseFrame = median(rows.slice(BASE_FROM - 1, BASE_TO).map((r) => r.frame.median));
                if (baseFrame) {
                    slowRun = row.frame.median > baseFrame * SLOW_FACTOR ? slowRun + 1 : 0;
                    if (slowRun >= SLOW_RUN) { verdict = { code: 'SLOW', at: row.match, detail: { baseFrame, median: row.frame.median } }; break; }
                }
            }
        } else if ((Date.now() - lastNewAt) / 1000 > STALL_WALL_S) {
            verdict = { code: 'STALL', at: rows.length, detail: await ev(stallProbe) };
            break;
        }
    }
} catch (err) {
    if (!verdict) verdict = { code: 'ERROR', detail: String(err.stack || err).slice(0, 400) };
}

// 收尾三次量：原樣 → 模擬記憶體壓力＋GC（可回收的快取會掉）→ 關掉分頁（頁面擁有的會掉；還在的是瀏覽器或 harness 自己的）
const tail = {};
try {
    tail.end = await procMB();
    const pcdp = cdp ?? await ctx.newCDPSession(page);
    await pcdp.send('Memory.simulatePressureNotification', { level: 'critical' });
    await withTimeout(page.evaluate(() => { if (typeof window.gc === 'function') { window.gc(); window.gc(); } }), EVAL_TIMEOUT_MS);
    await sleep(TAIL_SETTLE_MS);
    tail.afterPressure = await procMB();
    await ctx.close();
    await sleep(TAIL_SETTLE_MS);
    tail.afterClose = await procMB();
} catch (err) { tail.error = String(err.message).slice(0, 200); }
heavyRelease();
console.log(`[soak] tail MB（browser/renderer/GPU）：end ${tail.end?.browserMB}/${tail.end?.rendererMB}/${tail.end?.gpuMB} → 壓力＋GC ${tail.afterPressure?.browserMB}/${tail.afterPressure?.rendererMB}/${tail.afterPressure?.gpuMB} → 關分頁 ${tail.afterClose?.browserMB}/${tail.afterClose?.rendererMB}/${tail.afterClose?.gpuMB}${tail.error ? ' error ' + tail.error : ''}`);

if (gaps.length) console.log(`[soak] 沒有列的場次：${JSON.stringify(gaps)}`);
const growth = growthVerdict(rows);
const grownContainers = containerGrowth(rows);
if (!verdict && growth.rows.some((r) => r.red)) verdict = { code: 'GROWTH', at: rows.length };
if (!verdict) verdict = { code: 'OK', at: rows.length };
console.log(`\n[soak] matches recorded=${rows.length} last match=${lastCount} wall=${wallS().toFixed(0)}s verdict=${verdict.code}${verdict.detail ? ' ' + JSON.stringify(verdict.detail) : ''}`);
if (growth.insufficient) console.log(`[soak] growth: 場數不到 ${WARMUP + GROWTH_WINDOW * 2}，沒判`);
console.log(`| key | first | 前 ${GROWTH_WINDOW} 場中位數 | 後 ${GROWTH_WINDOW} 場中位數 | min | max | last | rho | red |`);
console.log('| :-- | --: | --: | --: | --: | --: | --: | --: | :-- |');
for (const r of growth.rows) console.log(`| ${r.key} | ${r.first} | ${r.medFirst} | ${r.medLast} | ${r.min} | ${r.max} | ${r.last} | ${r.rho} | ${r.red ? 'RED' : ''} |`);
if (grownContainers.length) {
    console.log('[soak] 物件圖容器增長（只列出、不判紅）:');
    for (const c of grownContainers) console.log(`  ${c.key}: ${c.maxFirst} -> ${c.minLast}..${c.last} rho=${c.rho}`);
}
console.log('errors:', errors.length ? errors.slice(0, 10) : 'none');
writeFileSync(OUT, JSON.stringify({ env, config: { MODE, LIT, SCALE, MATCHES, MINUTES, query, INJECT_LEAK, BARE, REUSE_ATLAS_BLOB }, verdict, growth, grownContainers, gaps, tail, errors, rows }, null, 1));
console.log('wrote', OUT);
await Promise.race([browser.close(), sleep(10000)]);
await Promise.race([server.close(), sleep(5000)]);
process.exit(EXIT[verdict.code] ?? EXIT.ERROR);
