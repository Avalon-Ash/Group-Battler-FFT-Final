// 畫布工作集量測（npm run perf:canvas-workset）：長跑時 renderer 行程記憶體長到 0.9～1.1 GB 是哪些畫布、佔多少、和行程記憶體對不對得上。
// 來由：docs/plans/soak-hang.md §4（懷疑 2D 畫布點陣）；結果與提案在 docs/plans/canvas-workset.md。
//
// 為什麼不是 soak.mjs：長跑的 ~1 GB 曲線只在「不經 Playwright、頁面上沒有 DevTools 工作階段」時看到。所以這支和 soak-raw.mjs 一樣自己起 Edge，
//   頁面上不掛任何 CDP 工作階段：計數器由開發伺服器在 index.html 注入（Vite transformIndexHtml），資料由頁面定時 POST 回 /__census；
//   瀏覽器層級的 CDP（行程記憶體、Tracing 的 memory-infra 傾印）不 attach 到頁面。
//
// 模式（--mode）：
//   game       展示模式 1×（預設），每 --census-s 秒頁面送一份畫布普查（依建立者的呼叫堆疊分組：張數、尺寸分佈、
//              context 種類、willReadFrequently、讀回次數、累計建立數）；節點端每份普查同時量 browser／renderer／GPU 行程私有記憶體。
//              --dumps=<秒,秒,...> 在這些時間點做 memory-infra 傾印（Tracing.requestMemoryDump，瀏覽器層級）；結尾固定再做
//              一次「原樣」傾印、一次強制 GC 後的普查與傾印（GC 會改曲線，所以主跑不強制 GC，只在結尾做一次，兩種數都報）。
//   calibrate  校準頁（/__calib.html）：照 --calib-sizes 與 willReadFrequently 開關建一批批畫布、畫進去並顯示，每批量 renderer／GPU 行程的增量，
//              得到「每百萬像素多少 MB 在哪個行程」。不推論 GPU 或 CPU，直接量。
//              批次之後固定再做兩組「丟棄」測試（--no-churn 跳過）：① 開了就丟的畫布（64²～1024²，各約 24 MPx）② 引擎用的讀回與解碼路徑
//              （getImageData、createImageBitmap＋close，單位圖集大小）；每組量丟完、再呼叫 gc 之後 renderer／GPU 的變化。
// 其他參數：--lit=1|0（網址 ?lit=）、--minutes=8.5、--matches=20（到了就停）、--scale=1（時間倍率；1＝真實速度）、--census-s=15、
//   --calib-gc（校準每批畫完先強制 GC 再量：量「活著的畫布」的成本，不含還沒收的垃圾）、
//   --gc-every=<秒>（對照實驗：頁面每 N 秒強制 GC；預設 0＝不強制）、
//   --inject-leak（自我驗證：每場多留 6 張 1024² 的 GPU 類畫布與 6 張 willReadFrequently 的，工具要抓到並分類）、
//   --report=<json>（不開瀏覽器，只把存好的結果重印；不需要 HEAVY）、--out=<名稱>。
// 這支會開瀏覽器：用 `npm run perf:heavy -- --what=canvas-workset -- node tools/ui-e2e/canvas-workset.mjs ...` 包起來占 HEAVY（lib/heavy-lock.mjs）。
// 只結束自己啟動的 Edge（記下 PID，taskkill /PID /T）。
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, existsSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { procMemory } from './lib/lifecycle-probe.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const outDir = join(here, 'out', 'canvas-workset');
mkdirSync(outDir, { recursive: true });
const arg = (name, def) => { const hit = process.argv.find((a) => a.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : def; };
const flag = (name) => process.argv.includes(`--${name}`);

const MODE = arg('mode', 'game');
const LIT = arg('lit', '1');
const MINUTES = Number(arg('minutes', 8.5));
const MATCHES = Number(arg('matches', 20));
const SCALE = Number(arg('scale', 1));
const CENSUS_S = Number(arg('census-s', 15));
const DUMPS_S = arg('dumps', '').split(',').filter(Boolean).map(Number);
const INJECT_LEAK = flag('inject-leak');
const CALIB_GC = flag('calib-gc');
const NO_CHURN = flag('no-churn');
/** churn 每種尺寸開出來的總像素（MPx）；張數＝這個除以單張像素，夾在 8～4000 */
const CHURN_MPX = 24;
const CHURN_SIZES = [[64, 64], [128, 128], [256, 256], [512, 512], [1024, 1024]];
/** 讀回與解碼的丟棄測試：[操作, 寬, 高, 次數]；1024×1166 是單位圖集的實際大小（SpriteAtlasStore），次數×單張 ≈ 200 MB */
const NATIVE_CHURN = [['readback0', 1024, 1166, 42], ['readback', 1024, 1166, 42], ['bitmap', 1024, 1166, 42], ['readback', 2048, 1024, 24], ['fetchbitmap', 0, 0, 120], ['fetchblob', 0, 0, 120], ['fetchbitmap', 0, 0, 120]];
/** fetchblob／fetchbitmap 用的單位圖集（public/assets/units，約 1.2 MB 的 WebP；遊戲載入圖集走同一條 fetch → blob → createImageBitmap） */
const NATIVE_ATLAS_URL = '/assets/units/blue_mage_female.webp';
const GC_EVERY_S = Number(arg('gc-every', 0));
const SAVE_TRACE = !flag('no-save-trace');
const DUMPS_EVERY_S = Number(arg('dumps-every', 0));
const TRACE_FILE = arg('trace-file', '');
const REPORT_FILE = arg('report', '');
const CALIB_SIZES = arg('calib-sizes', '64x64,256x256,512x512,1024x1024').split(',').map((s) => s.split('x').map(Number));
const NAME = arg('out', `${MODE}_lit${LIT}${INJECT_LEAK ? '_inject' : ''}`);
const OUT = join(outDir, `${NAME}.json`);
if (!['game', 'calibrate'].includes(MODE)) throw new Error(`unknown --mode=${MODE}`);

/** 自我驗證每場多留的畫布：邊長與張數（1024² × 6 張 × 兩類 ≈ 50 MB／場） */
const INJECT_SIDE = 1024;
const INJECT_N = 6;
/** 校準時每批畫布大約多少像素（百萬）：太小量不出來，太大一批就把記憶體吃滿 */
const CALIB_BATCH_MPX = 16;
/** 校準每批畫進去之後等多久再量（毫秒） */
const CALIB_SETTLE_MS = 3000;
const BYTES_PER_PX = 4;
const MB = 1048576;

// ---------------- page-side（由開發伺服器注入 index.html；整個函式轉成字串，不能引用外面的東西） ----------------
function installCensus(opts) {
    if (window.__CENSUS) return;
    Error.stackTraceLimit = 25;
    const S = (window.__CENSUS = { entries: [], created: {}, died: {}, ctxN: {}, ctxPx: {}, reads: {}, readPx: {}, match: 0, leak: [], rafCount: 0, tierMod: null });
    const origFetch = window.fetch.bind(window);
    const post = (path, body) => origFetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
    const fileRe = /\/([A-Za-z0-9_]+)\.tsx?[?:]/;
    // 建立者：呼叫堆疊上最近三個專案原始檔名（不含 CanvasUtils 這個共用工廠）
    const whoFromStack = () => {
        const names = [];
        for (const line of String(new Error().stack).split('\n').slice(1)) {
            const m = line.match(fileRe);
            if (m && m[1] !== 'CanvasUtils' && !names.includes(m[1])) names.push(m[1]);
            if (names.length >= 3) break;
        }
        return names.join('<') || '?';
    };
    const register = (el, kind, who) => {
        el.__cw = { who, kind, ctx: null, wrf: false, reads: 0 };
        S.entries.push({ r: new WeakRef(el), who });
        S.created[who] = (S.created[who] || 0) + 1;
    };
    const origCreate = document.createElement;
    document.createElement = function (tag, ...rest) {
        const el = origCreate.call(this, tag, ...rest);
        if (typeof tag === 'string' && tag.toLowerCase() === 'canvas') register(el, 'canvas', whoFromStack());
        return el;
    };
    if (window.OffscreenCanvas) {
        const O = window.OffscreenCanvas;
        window.OffscreenCanvas = class extends O {
            constructor(w, h) { super(w, h); register(this, 'offscreen', whoFromStack()); }
        };
    }
    const wrapGetContext = (P) => {
        if (!P || !P.getContext) return;
        const g = P.getContext;
        P.getContext = function (type, ...r) {
            const ctx = g.call(this, type, ...r);
            const m = this.__cw;
            if (ctx && m && !m.ctx) {
                m.ctx = type;
                let a = null;
                try { a = ctx.getContextAttributes ? ctx.getContextAttributes() : null; } catch { a = null; }
                m.wrf = !!(a && a.willReadFrequently);
                S.ctxN[m.who] = (S.ctxN[m.who] || 0) + 1;
                S.ctxPx[m.who] = (S.ctxPx[m.who] || 0) + (this.width | 0) * (this.height | 0);
            }
            return ctx;
        };
    };
    wrapGetContext(HTMLCanvasElement.prototype);
    if (window.OffscreenCanvas) wrapGetContext(window.OffscreenCanvas.prototype);
    // 讀回：getImageData、toDataURL、toBlob、convertToBlob（willReadFrequently 以外，反覆讀回也會讓瀏覽器把畫布轉成 CPU 點陣）
    const countRead = (c, px) => {
        const m = c && c.__cw;
        S.readPxTotal = (S.readPxTotal || 0) + px;
        S.readN = (S.readN || 0) + 1;
        if (!m) return;
        m.reads++;
        S.reads[m.who] = (S.reads[m.who] || 0) + 1;
        S.readPx[m.who] = (S.readPx[m.who] || 0) + px;
    };
    const wrapRead = (P, name, getCanvas, pxOf) => {
        if (!P || !P[name]) return;
        const f = P[name];
        P[name] = function (...a) { const c = getCanvas(this); countRead(c, pxOf(c, a)); return f.apply(this, a); };
    };
    const fullPx = (c) => (c ? (c.width | 0) * (c.height | 0) : 0);
    const rectPx = (c, a) => Math.abs(a[2] | 0) * Math.abs(a[3] | 0);
    wrapRead(window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype, 'getImageData', (x) => x.canvas, rectPx);
    wrapRead(window.OffscreenCanvasRenderingContext2D && OffscreenCanvasRenderingContext2D.prototype, 'getImageData', (x) => x.canvas, rectPx);
    wrapRead(HTMLCanvasElement.prototype, 'toDataURL', (x) => x, fullPx);
    wrapRead(HTMLCanvasElement.prototype, 'toBlob', (x) => x, fullPx);
    wrapRead(window.OffscreenCanvas && OffscreenCanvas.prototype, 'convertToBlob', (x) => x, fullPx);
    // 其他「垃圾要等 GC 才收」的原生配置來源：Blob（fetch 的本體）、ImageBitmap（解碼點陣）
    S.blobN = 0; S.blobBytes = 0; S.bmpN = 0; S.bmpPx = 0;
    if (window.Response) {
        const ob = Response.prototype.blob;
        Response.prototype.blob = async function () { const b = await ob.call(this); S.blobN++; S.blobBytes += b.size; return b; };
    }
    if (window.createImageBitmap) {
        const cib = window.createImageBitmap.bind(window);
        window.createImageBitmap = async (...a) => { const b = await cib(...a); S.bmpN++; S.bmpPx += b.width * b.height; return b; };
    }

    const sink = () => {
        if (S.sinkEl) return S.sinkEl;
        const c = origCreate.call(document, 'canvas');
        c.width = 32; c.height = 32;
        c.style.cssText = 'position:fixed;right:0;bottom:0;width:32px;height:32px;pointer-events:none;opacity:0.01';
        (document.body || document.documentElement).appendChild(c);
        S.sinkEl = c;
        return c;
    };
    const injectLeak = () => {
        for (const [who, wrf] of [['INJECT_GPU', false], ['INJECT_CPU', true]]) {
            for (let i = 0; i < opts.injectN; i++) {
                const c = origCreate.call(document, 'canvas');
                register(c, 'canvas', who);
                c.width = opts.injectSide; c.height = opts.injectSide;
                const x = c.getContext('2d', { willReadFrequently: wrf });
                x.fillStyle = `rgb(${(i * 40) % 255},${(S.match * 30) % 255},120)`;
                x.fillRect(0, 0, c.width, c.height);
                x.fillStyle = '#fff';
                x.fillRect(10, 10, 200, 200);
                sink().getContext('2d').drawImage(c, 0, 0, 32, 32);
                S.leak.push(c);
            }
        }
    };

    // 場數：開戰快照（commands.matchStart）換了物件就是新的一場（產品訊號）
    let lastMs = null;
    setInterval(() => {
        const e = window.__TACTICAL_ENGINE__;
        if (!e || !e.commands) return;
        const ms = e.commands.matchStart;
        if (ms && ms !== lastMs) {
            lastMs = ms;
            S.match++;
            if (opts.scale !== 1) e.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: opts.scale });
            if (opts.injectLeak) injectLeak();
        }
    }, 500);
    const raf = window.requestAnimationFrame.bind(window);
    const loop = () => { S.rafCount++; raf(loop); };
    raf(loop);

    const gpuString = () => {
        try {
            const c = origCreate.call(document, 'canvas');
            const gl = c.getContext('webgl');
            const x = gl && gl.getExtension('WEBGL_debug_renderer_info');
            const v = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : null;
            const lose = gl && gl.getExtension('WEBGL_lose_context');
            if (lose) lose.loseContext();
            return v;
        } catch { return null; }
    };
    let gpu = null;
    const census = async (tag, gc) => {
        gpu ??= gpuString();
        if (gc && typeof window.gc === 'function') { window.gc(); window.gc(); }
        const groups = new Map();
        const live = [];
        for (const en of S.entries) {
            const c = en.r.deref();
            if (!c) { S.died[en.who] = (S.died[en.who] || 0) + 1; continue; }
            live.push(en);
            const m = c.__cw;
            const w = c.width | 0, h = c.height | 0;
            const key = `${en.who}|${m.kind}|${m.ctx || 'none'}|${m.wrf ? 1 : 0}`;
            let g = groups.get(key);
            if (!g) { g = { who: en.who, kind: m.kind, ctx: m.ctx || 'none', wrf: m.wrf ? 1 : 0, n: 0, px: 0, conn: 0, reads: 0, sizes: {} }; groups.set(key, g); }
            g.n++; g.px += w * h; g.reads += m.reads;
            if (m.kind === 'canvas' && c.isConnected) g.conn++;
            const sk = `${w}x${h}`;
            g.sizes[sk] = (g.sizes[sk] || 0) + 1;
        }
        S.entries = live;
        const e = window.__TACTICAL_ENGINE__;
        let tier = null;
        try {
            S.tierMod ??= await import('/engine/renderers/RenderQuality.ts');
            tier = S.tierMod.getQualityTier();
        } catch { tier = null; }
        const life = {};
        for (const k of Object.keys(S.created)) life[k] = { created: S.created[k], died: S.died[k] || 0, ctxN: S.ctxN[k] || 0, ctxPx: S.ctxPx[k] || 0, reads: S.reads[k] || 0 };
        const arr = [...groups.values()].map((g) => ({ ...g, sizes: Object.entries(g.sizes).sort((a, b) => b[1] * 1 - a[1] * 1).slice(0, 8) }));
        await post('/__census', {
            tag, gc: !!gc, gpu, ptime: performance.now() / 1000, match: S.match, vis: document.visibilityState, rafCount: S.rafCount,
            heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
            bt: e && e.state ? +e.state.time.battleTime.toFixed(1) : null, phase: e && e.matchFlow ? e.matchFlow.phase : null,
            agents: e ? e.agents.length : null, scene: e && e.currentScene ? e.currentScene.id : null, tier,
            liveN: live.length, groups: arr, life,
            native: { readN: S.readN || 0, readPx: S.readPxTotal || 0, readPxByWho: Object.entries(S.readPx).sort((a, b) => b[1] - a[1]).slice(0, 6), blobN: S.blobN, blobBytes: S.blobBytes, bmpN: S.bmpN, bmpPx: S.bmpPx },
        });
    };
    S.census = census;
    // 對照實驗（--gc-every）：定時強制 GC，看 renderer 曲線是不是「垃圾還沒收」造成的
    if (opts.gcEvery > 0 && typeof window.gc === 'function') setInterval(() => { window.gc(); }, opts.gcEvery * 1000);
    setInterval(() => { census('tick', false); }, opts.censusS * 1000);
    // 節點端的指令（結尾的 GC 普查）：每 500 ms 問一次
    setInterval(async () => {
        try {
            const r = await (await origFetch('/__cmd')).json();
            for (const c of r.cmds || []) if (c.op === 'census') await census(c.tag, !!c.gc);
        } catch { /* 伺服器關了 */ }
    }, 500);
}

/** 校準頁（/__calib.html）：照節點送來的指令開一批批畫布、畫進去、顯示；每批完成回一個 ack */
function calibPage() {
    const keep = [];
    const sink = document.getElementById('sink');
    const sx = sink.getContext('2d');
    const post = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
    const batch = (c) => {
        let px = 0;
        for (let i = 0; i < c.n; i++) {
            const cv = document.createElement('canvas');
            cv.width = c.w; cv.height = c.h;
            const x = cv.getContext('2d', { willReadFrequently: !!c.wrf });
            for (let k = 0; k < 8; k++) { x.fillStyle = `rgb(${(i * 7 + k * 31) % 255},${(k * 53) % 255},${(i * 13) % 255})`; x.fillRect((k * c.w) / 9, (k * c.h) / 9, c.w / 4, c.h / 4); }
            keep.push(cv);
            px += c.w * c.h;
        }
        return px;
    };
    // 每幀把每批第一張畫到可見的小畫布上，讓它們都走過一次「畫到螢幕」的路
    const loop = () => { for (let i = 0; i < keep.length; i += 8) sx.drawImage(keep[i], 0, 0, 32, 32); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    setInterval(async () => {
        try {
            const r = await (await fetch('/__cmd')).json();
            for (const c of r.cmds || []) {
                if (c.op === 'batch') { const px = batch(c); if (c.gc && typeof window.gc === 'function') { window.gc(); window.gc(); } await post('/__ack', { id: c.id, n: c.n, px }); }
                if (c.op === 'churn') {
                    // 開了就丟（不留參考、不呼叫 gc）：量「死掉但還沒回收的畫布」在 renderer 留多少
                    let px = 0;
                    for (let i = 0; i < c.n; i++) {
                        const cv = document.createElement('canvas');
                        cv.width = c.w; cv.height = c.h;
                        const x = cv.getContext('2d');
                        x.fillStyle = `rgb(${(i * 7) % 255},80,${(i * 13) % 255})`; x.fillRect(0, 0, c.w / 2, c.h / 2);
                        sx.drawImage(cv, 0, 0, 32, 32);
                        px += c.w * c.h;
                    }
                    await post('/__ack', { id: c.id, n: c.n, px });
                }
                if (c.op === 'readback' || c.op === 'readback0' || c.op === 'bitmap') {
                    // 引擎裡這兩條路（SpriteAtlasStore／PoisonMaterialStore 的 getImageData，圖集的 createImageBitmap＋close）：
                    // 做 n 次、不留參考、不呼叫 gc，量 renderer 留下多少
                    const cv = document.createElement('canvas');
                    cv.width = c.w; cv.height = c.h;
                    const x = cv.getContext('2d', { willReadFrequently: c.op === 'readback' });  // readback0＝一般畫布（GPU 加速）上讀回：SpriteAtlasStore 的實際情況
                    x.fillStyle = 'rgb(200,60,20)'; x.fillRect(0, 0, c.w / 2, c.h / 2);
                    for (let i = 0; i < c.n; i++) {
                        if (c.op !== 'bitmap') { const d = x.getImageData(0, 0, c.w, c.h); if (d.data[3] > 300) sx.fillRect(0, 0, 1, 1); } else { const b = await createImageBitmap(cv); b.close(); }
                    }
                    await post('/__ack', { id: c.id, n: c.n, px: c.n * c.w * c.h });
                }
                if (c.op === 'fetchblob' || c.op === 'fetchbitmap') {
                    // SpriteAtlasStore 的載入路徑：fetch → blob（→ createImageBitmap → close）；n 次、不留參考、不呼叫 gc。px＝位元組÷4（讓表格的「緩衝 MB」＝編碼位元組）
                    let bytes = 0;
                    for (let i = 0; i < c.n; i++) {
                        const res = await fetch(c.url);
                        const b = await res.blob();
                        bytes += b.size;
                        if (c.op === 'fetchbitmap') { const bm = await createImageBitmap(b); bm.close(); }
                    }
                    await post('/__ack', { id: c.id, n: c.n, px: bytes / 4 });
                }
                if (c.op === 'gc') { if (typeof window.gc === 'function') { window.gc(); window.gc(); } await post('/__ack', { id: c.id }); }
                if (c.op === 'hello') await post('/__ack', { id: 'hello' });
            }
        } catch { /* 伺服器關了 */ }
    }, 200);
}

// ---------------- node-side ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => (typeof v === 'string' ? parseInt(v, 16) : Number(v));
const mbOf = (bytes) => +(bytes / MB).toFixed(1);

/** 開發伺服器的外掛：注入計數器、收普查、發指令 */
function makePlugin(state) {
    const readBody = (req) => new Promise((res) => { let s = ''; req.on('data', (d) => { s += d; }); req.on('end', () => res(s)); });
    return {
        name: 'canvas-workset',
        transformIndexHtml: {
            order: 'pre',
            handler() {
                if (MODE !== 'game') return [];
                const code = `(${installCensus.toString()})(${JSON.stringify({ scale: SCALE, censusS: CENSUS_S, injectLeak: INJECT_LEAK, injectSide: INJECT_SIDE, injectN: INJECT_N, gcEvery: GC_EVERY_S })});`;
                return [{ tag: 'script', children: code, injectTo: 'head-prepend' }];
            },
        },
        configureServer(server) {
            server.middlewares.use('/__census', async (req, res) => { const b = await readBody(req); res.statusCode = 204; res.end(); try { state.onCensus(JSON.parse(b)); } catch (e) { console.log('[census] 解析失敗', String(e.message).slice(0, 80)); } });
            server.middlewares.use('/__ack', async (req, res) => { const b = await readBody(req); res.statusCode = 204; res.end(); try { state.onAck(JSON.parse(b)); } catch { /* 忽略 */ } });
            server.middlewares.use('/__cmd', (_req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ cmds: state.cmds.splice(0) })); });
            server.middlewares.use('/__calib.html', (_req, res) => {
                res.setHeader('content-type', 'text/html');
                res.end(`<!doctype html><meta charset="utf-8"><title>calib</title><canvas id="sink" width="32" height="32"></canvas><script>(${calibPage.toString()})();</script>`);
            });
        },
    };
}

/** 瀏覽器層級的 CDP（沒有 attach 到頁面）：Browser、SystemInfo、Tracing、IO、Target */
async function connectBrowser(port) {
    let wsUrl = null;
    for (let i = 0; i < 75 && !wsUrl; i++) {
        await sleep(200);
        try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch { /* 還沒起來 */ }
    }
    if (!wsUrl) throw new Error('Edge 的除錯埠沒有開起來');
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const pending = new Map();
    const handlers = new Map();
    ws.addEventListener('message', (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method && handlers.has(m.method)) handlers.get(m.method)(m.params);
    });
    return {
        send: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); }),
        once: (method) => new Promise((res) => handlers.set(method, (p) => { handlers.delete(method); res(p); })),
        close: () => { try { ws.close(); } catch { /* 無妨 */ } },
    };
}

/** Tracing 的 memory-infra 傾印：start → requestMemoryDump → end → 讀 stream；回傳各行程的分配器表 */
async function readMemoryDump(cdp, label, level = 'detailed') {
    const t0 = Date.now();
    await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', streamFormat: 'json', traceConfig: { recordMode: 'recordUntilFull', includedCategories: ['disabled-by-default-memory-infra'], memoryDumpConfig: { triggers: [] } } });
    let ok = null;
    try { ok = await cdp.send('Tracing.requestMemoryDump', { deterministic: true, levelOfDetail: level }); } catch (e) {
        try { ok = await cdp.send('Tracing.requestMemoryDump', {}); } catch (e2) { ok = { error: String(e2.message).slice(0, 100) }; }
    }
    const done = cdp.once('Tracing.tracingComplete');
    await cdp.send('Tracing.end');
    const { stream } = await done;
    let text = '';
    for (;;) {
        const r = await cdp.send('IO.read', { handle: stream, size: 4 * MB });
        text += r.data;
        if (r.eof) break;
    }
    await cdp.send('IO.close', { handle: stream });
    return { label, ms: Date.now() - t0, ok, text };
}

/** Tracing 傳回的 JSON 文字 → 各行程的分配器表 */
function parseTrace({ label, ms, ok, text }) {
    const trace = JSON.parse(text);
    const events = Array.isArray(trace) ? trace : trace.traceEvents;
    const procs = {};
    for (const e of events) {
        if (e.ph === 'M' && e.name === 'process_name') (procs[e.pid] ??= {}).name = e.args.name;
        if (e.ph === 'M' && e.name === 'process_labels') (procs[e.pid] ??= {}).labels = e.args.labels;
        if (e.ph === 'M' && e.name === 'chrome_process_type') (procs[e.pid] ??= {}).type = e.args.chrome_process_type;
    }
    const dumps = {};
    for (const e of events) {
        if (e.ph !== 'v' || !e.args || !e.args.dumps) continue;
        const d = e.args.dumps;
        const allocs = {};
        for (const [name, a] of Object.entries(d.allocators || {})) {
            const attrs = a.attrs || {};
            const size = attrs.size ? num(attrs.size.value) : (attrs.effective_size ? num(attrs.effective_size.value) : 0);
            const eff = attrs.effective_size ? num(attrs.effective_size.value) : size;
            allocs[name] = { size, eff, objs: attrs.object_count ? num(attrs.object_count.value) : null };
        }
        const t = d.process_totals || {};
        dumps[e.pid] = { ...procs[e.pid], pid: e.pid, level: d.level_of_detail, totals: { privFootprint: num(t.private_footprint_bytes ?? 0), resident: num(t.resident_set_bytes ?? 0), keys: Object.keys(t) }, nAlloc: Object.keys(allocs).length, allocs };
    }
    return { label, ms, ok, procs, dumps };
}

/** 一個分配器名稱換成可彙整的名稱（把位址與純數字 id 換成 *） */
const normAlloc = (n) => n.replace(/0x[0-9a-fA-F]+/g, '*').replace(/\/\d+(?=\/|$)/g, '/#');

function pickRenderer(dump) {
    // 遊戲分頁的 renderer 分配器最多（另一個是空白或擴充的小行程）
    const list = Object.values(dump.dumps).filter((d) => /renderer/i.test(`${d.name} ${d.type}`));
    list.sort((a, b) => b.nAlloc - a.nAlloc);
    return list[0] ?? null;
}
const pickByName = (dump, re) => Object.values(dump.dumps).find((d) => re.test(`${d.name} ${d.type}`)) ?? null;

/** 把一個行程的分配器表依「根」與「正規化名稱」彙整 */
function rollupAllocs(p) {
    const roots = {};
    const byNorm = new Map();
    for (const [name, a] of Object.entries(p.allocs)) {
        const depth = name.split('/').length;
        if (depth === 1) roots[name] = a.size;
        const k = normAlloc(name);
        const cur = byNorm.get(k) ?? { name: k, depth: k.split('/').length, size: 0, n: 0 };
        cur.size += a.size; cur.n++;
        byNorm.set(k, cur);
    }
    return { roots, norm: [...byNorm.values()].sort((a, b) => b.size - a.size) };
}

/** 行程私有記憶體（MB）：browser／renderer／GPU，PowerShell 量（和 soak.mjs 同一個函式） */
async function procMB(cdp) {
    const p = await procMemory({ send: (m, pr) => cdp.send(m, pr) });
    return { browserMB: p.browser_privMB ?? null, rendererMB: p.renderer_privMB ?? null, gpuMB: p.GPU_privMB ?? null, ...(p.error ? { procError: p.error } : {}) };
}

// ---------------- report ----------------
const fmt = (v, d = 1) => (v == null ? '-' : Number(v).toFixed(d));
const mpx = (px) => px / 1e6;
const estMB = (px) => (px * BYTES_PER_PX) / MB;
const sizeStr = (sizes) => sizes.slice(0, 3).map(([s, n]) => `${s}×${n}`).join(' ');

function groupsOf(row) { return row.c.groups; }
function sumGroups(gs, pred = () => true) { let n = 0, px = 0; for (const g of gs) if (pred(g)) { n += g.n; px += g.px; } return { n, px }; }

function printReport(data) {
    const rows = data.rows;
    const out = [];
    const log = (s = '') => { out.push(s); console.log(s); };
    log(`## ${data.name}`);
    log(`gpu: ${data.env?.gpu ?? '?'}  mode=${data.config.MODE} lit=${data.config.LIT} scale=${data.config.SCALE} minutes=${data.config.MINUTES} census=${data.config.CENSUS_S}s gc-every=${data.config.GC_EVERY_S ?? 0}${data.config.CALIB_GC ? ' calib-gc' : ''}${data.config.INJECT_LEAK ? ' INJECT_LEAK' : ''}  edge=${data.env?.edge ?? '?'}`);
    if (data.config.MODE === 'calibrate') return printCalib(data, log);
    const ticks = rows.filter((r) => r.c.tag === 'tick');
    log(`census 列數 ${ticks.length}（tick）＋${rows.length - ticks.length}（其他）；場數 ${ticks.at(-1)?.c.match ?? '-'}；牆鐘 ${fmt(ticks.at(-1)?.t, 0)} s`);

    log('\n### 曲線（每列一份普查；估計 MB＝存活畫布像素 × 4 B）');
    log('| t s | 場 | 存活畫布 | 存活 MPx | 估計 MB | 新建 context 數 Δ | 新建 context MPx Δ | 讀回 MPx Δ | ImageBitmap MPx Δ | Blob MB Δ | renderer MB | GPU MB | browser MB | JS heap MB | fps |');
    log('| --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |');
    let prev = null;
    for (const r of rows) {
        const tot = sumGroups(groupsOf(r));
        const ctxN = Object.values(r.c.life).reduce((a, l) => a + l.ctxN, 0);
        const ctxPx = Object.values(r.c.life).reduce((a, l) => a + l.ctxPx, 0);
        const dt = prev ? r.t - prev.t : null;
        const fps = prev && dt > 0 ? (r.c.rafCount - prev.c.rafCount) / dt : null;
        const dN = prev ? ctxN - prev.ctxN : null;
        const dPx = prev ? ctxPx - prev.ctxPx : null;
        log(`| ${fmt(r.t, 0)}${r.c.tag === 'tick' ? '' : ' ' + r.c.tag} | ${r.c.match} | ${tot.n} | ${fmt(mpx(tot.px), 1)} | ${fmt(estMB(tot.px), 0)} | ${dN ?? '-'} | ${dPx == null ? '-' : fmt(mpx(dPx), 1)} | ${prev && r.c.native ? fmt(mpx(r.c.native.readPx - (prev.c.native?.readPx ?? 0)), 1) : '-'} | ${prev && r.c.native ? fmt(mpx(r.c.native.bmpPx - (prev.c.native?.bmpPx ?? 0)), 1) : '-'} | ${prev && r.c.native ? fmt((r.c.native.blobBytes - (prev.c.native?.blobBytes ?? 0)) / MB, 1) : '-'} | ${fmt(r.proc.rendererMB, 0)} | ${fmt(r.proc.gpuMB, 0)} | ${fmt(r.proc.browserMB, 0)} | ${fmt(r.c.heapMB, 0)} | ${fps == null ? '-' : fmt(fps, 0)} |`);
        prev = { t: r.t, c: r.c, ctxN, ctxPx };
    }

    const early = ticks.find((r) => r.t >= 30) ?? ticks[0];
    const last = ticks.at(-1);
    const noGc = rows.filter((r) => !r.c.gc).at(-1);
    const gcRow = rows.find((r) => r.c.gc);
    if (early && last) {
        log(`\n### 依建立者（最後一份 tick 普查 t=${fmt(last.t, 0)} s；Δ 是對 t=${fmt(early.t, 0)} s 那份）`);
        log('| 建立者（≤3 個檔名，由近到遠） | kind | ctx | wrf | 張數 | Δ張數 | MPx | ΔMPx | 估計 MB | 尺寸分佈（前 3） | 讀回次數 | 在 DOM | 累計建立／已回收／建 context／讀回 |');
        log('| :-- | :-- | :-- | --: | --: | --: | --: | --: | --: | :-- | --: | --: | :-- |');
        const earlyMap = new Map(groupsOf(early).map((g) => [`${g.who}|${g.kind}|${g.ctx}|${g.wrf}`, g]));
        const lst = [...groupsOf(last)].sort((a, b) => b.px - a.px);
        for (const g of lst) {
            const e = earlyMap.get(`${g.who}|${g.kind}|${g.ctx}|${g.wrf}`);
            const l = last.c.life[g.who];
            log(`| ${g.who} | ${g.kind} | ${g.ctx} | ${g.wrf} | ${g.n} | ${g.n - (e?.n ?? 0)} | ${fmt(mpx(g.px), 2)} | ${fmt(mpx(g.px - (e?.px ?? 0)), 2)} | ${fmt(estMB(g.px), 1)} | ${sizeStr(g.sizes)} | ${g.reads} | ${g.conn} | ${l ? `${l.created}／${l.died}／${l.ctxN}／${l.reads}` : '-'} |`);
        }
        log('\n### 依類別（ctx × willReadFrequently）');
        log('| 類別 | 張數 | MPx | 估計 MB | 前期（t≥30 s）估計 MB |');
        log('| :-- | --: | --: | --: | --: |');
        const classes = new Map();
        const addClass = (gs, field) => {
            for (const g of gs) {
                const k = `${g.kind}/${g.ctx}/wrf=${g.wrf}`;
                const c = classes.get(k) ?? { n: 0, px: 0, epx: 0 };
                if (field === 'last') { c.n += g.n; c.px += g.px; } else c.epx += g.px;
                classes.set(k, c);
            }
        };
        addClass(groupsOf(last), 'last');
        addClass(groupsOf(early), 'early');
        for (const [k, c] of [...classes].sort((a, b) => b[1].px - a[1].px)) log(`| ${k} | ${c.n} | ${fmt(mpx(c.px), 1)} | ${fmt(estMB(c.px), 0)} | ${fmt(estMB(c.epx), 0)} |`);

        log('\n### 尺寸分佈（最後一份；全部建立者合計，前 15 個尺寸）');
        const bySize = new Map();
        for (const g of groupsOf(last)) for (const [s, n] of g.sizes) { const [w, h] = s.split('x').map(Number); const c = bySize.get(s) ?? { n: 0, px: w * h }; c.n += n; bySize.set(s, c); }
        log('| 尺寸 | 張數（各組前 8 名內） | 單張 MPx | 合計估計 MB |');
        log('| :-- | --: | --: | --: |');
        for (const [s, c] of [...bySize].sort((a, b) => b[1].n * b[1].px - a[1].n * a[1].px).slice(0, 15)) log(`| ${s} | ${c.n} | ${fmt(mpx(c.px), 3)} | ${fmt(estMB(c.n * c.px), 1)} |`);
    }

    log('\n### 對上 renderer 行程記憶體');
    if (early && last) {
        const tEarly = sumGroups(groupsOf(early)), tLast = sumGroups(groupsOf(last));
        const dR = last.proc.rendererMB - early.proc.rendererMB;
        const dC = estMB(tLast.px) - estMB(tEarly.px);
        log(`renderer 私有記憶體 ${fmt(early.proc.rendererMB, 0)} MB（t=${fmt(early.t, 0)} s）→ ${fmt(last.proc.rendererMB, 0)} MB（t=${fmt(last.t, 0)} s），Δ ${fmt(dR, 0)} MB；存活畫布估計 ${fmt(estMB(tEarly.px), 0)} → ${fmt(estMB(tLast.px), 0)} MB，Δ ${fmt(dC, 0)} MB（若全在 renderer 最多解釋 ${dR > 0 ? fmt((dC / dR) * 100, 0) : '-'}%）；GPU 行程 ${fmt(early.proc.gpuMB, 0)} → ${fmt(last.proc.gpuMB, 0)} MB；JS heap ${fmt(early.c.heapMB, 0)} → ${fmt(last.c.heapMB, 0)} MB`);
        if (gcRow && noGc) {
            const g = sumGroups(groupsOf(gcRow)), n = sumGroups(groupsOf(noGc));
            log(`強制 GC 前後（結尾）：存活畫布 ${n.n} 張／${fmt(estMB(n.px), 0)} MB → ${g.n} 張／${fmt(estMB(g.px), 0)} MB；renderer ${fmt(noGc.proc.rendererMB, 0)} → ${fmt(gcRow.proc.rendererMB, 0)} MB；GPU ${fmt(noGc.proc.gpuMB, 0)} → ${fmt(gcRow.proc.gpuMB, 0)} MB；JS heap ${fmt(noGc.c.heapMB, 0)} → ${fmt(gcRow.c.heapMB, 0)} MB`);
        }
    }

    if (data.tail?.beforeDump) {
        const t = data.tail;
        const f = (x) => `${x?.rendererMB ?? '-'}／${x?.gpuMB ?? '-'}／${x?.browserMB ?? '-'}`;
        log('\n### 結尾拆解：renderer／GPU／browser 私有記憶體（MB）');
        log('| 步驟 | renderer／GPU／browser |');
        log('| :-- | :-- |');
        if (t.beforeLight) {
            log(`| light 傾印「end_light」之前 | ${f(t.beforeLight)} |`);
            log(`| light 傾印之後 | ${f(t.afterLight)} |`);
        }
        log(`| 傾印「end」之前 | ${f(t.beforeDump)} |`);
        log(`| 傾印「end」之後 | ${f(t.afterDump)} |`);
        log(`| 強制 GC（普查 end_gc）之後 3 s | ${f(t.afterGc)} |`);
        log(`| 記憶體壓力（critical）之後 5 s | ${t.afterPressure ? f(t.afterPressure) : '（沒做成：' + t.pressureError + '）'} |`);
    }
    if ((data.dumps ?? []).length && ticks.length) {
        // 每次傾印配上時間最近的一份普查：renderer 自己的分配器（不含 canvas 根，那是 GPU 那邊的帳）合計 vs 存活畫布
        log('\n### 傾印時：存活畫布 vs renderer 自己的分配器（不含 canvas 根）');
        log('| 傾印 | t s | 存活畫布 | 畫布估計 MB | renderer 分配器合計（不含 canvas）MB | 其中 malloc | blink_gc | cc | PowerShell renderer MB | PowerShell GPU MB |');
        log('| :-- | --: | --: | --: | --: | --: | --: | --: | --: | --: |');
        const pts = [];
        for (const d of data.dumps) {
            const digits = String(d.label).replace(/\D/g, '');
            const t = d.t ?? (digits ? Number(digits) : ticks.at(-1).t);
            const near = ticks.reduce((a, r) => (Math.abs(r.t - t) < Math.abs(a.t - t) ? r : a), ticks[0]);
            const tot = sumGroups(groupsOf(near));
            const roots = d.renderer?.roots ?? {};
            const own = Object.entries(roots).filter(([k]) => k !== 'canvas').reduce((a, [, v]) => a + v, 0);
            pts.push([tot.n, own / MB]);
            log(`| ${d.label} | ${t} | ${tot.n} | ${fmt(estMB(tot.px), 0)} | ${mbOf(own)} | ${mbOf(roots.malloc ?? 0)} | ${mbOf(roots.blink_gc ?? 0)} | ${mbOf(roots.cc ?? 0)} | ${d.procAtDump?.rendererMB ?? '-'} | ${d.procAtDump?.gpuMB ?? '-'} |`);
        }
        if (pts.length >= 4) {
            const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
            const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
            const ss = pts.reduce((a, p) => a + (p[1] - my) ** 2, 0);
            const slope = sxx ? sxy / sxx : 0;
            const r2 = sxx && ss ? (sxy * sxy) / (sxx * ss) : 0;
            log(`最小平方：renderer 自己的分配器 MB ≈ ${fmt(my - slope * mx, 0)} + ${fmt(slope * 1024, 1)} KB × 存活畫布張數（R²=${fmt(r2, 2)}，n=${n}；每張畫布在 renderer 的固定成本，不含像素）`);
        }
    }
    if ((data.dumps ?? []).length) {
        const dl = data.dumps;
        const rootsTable = (title, pick, procKey) => {
            const keys = new Set();
            for (const d of dl) for (const [k, v] of Object.entries(pick(d)?.roots ?? {})) if (v >= 5 * MB) keys.add(k);
            log(`
### ${title}：分配器根（MB）隨傾印的變化`);
            log(`| 根 | ${dl.map((d) => d.label).join(' | ')} |`);
            log(`| :-- | ${dl.map(() => '--:').join(' | ')} |`);
            for (const k of [...keys].sort((a, b) => (pick(dl.at(-1))?.roots[b] ?? 0) - (pick(dl.at(-1))?.roots[a] ?? 0))) log(`| ${k} | ${dl.map((d) => mbOf(pick(d)?.roots[k] ?? 0)).join(' | ')} |`);
            log(`| （PowerShell 私有記憶體） | ${dl.map((d) => d.procAtDump?.[procKey] ?? '-').join(' | ')} |`);
        };
        rootsTable('renderer 行程', (d) => d.renderer, 'rendererMB');
        rootsTable('GPU 行程', (d) => d.gpu, 'gpuMB');
    }

    for (const d of data.dumps ?? []) {
        log(`\n### memory-infra 傾印「${d.label}」（耗時 ${d.ms} ms，requestMemoryDump ${JSON.stringify(d.ok)}）`);
        const rp = d.renderer;
        if (!rp) { log('沒有找到 renderer 行程的傾印'); continue; }
        log(`行程：${Object.values(d.pids).map((p) => `${p.name ?? p.type}#${p.pid}（分配器 ${p.nAlloc}）`).join('；')}；傾印沒有 process_totals（private_footprint 要靠 PowerShell）`);
        log(`PowerShell 同時量到：renderer ${d.procAtDump?.rendererMB} MB、GPU ${d.procAtDump?.gpuMB} MB、browser ${d.procAtDump?.browserMB} MB；renderer 傾印 malloc ${mbOf(rp.roots.malloc ?? 0)} MB、canvas（兩個子項各算一次，實際約一半）${mbOf(rp.roots.canvas ?? 0)} MB、v8 ${mbOf(rp.roots.v8 ?? 0)} MB、blink_gc ${mbOf(rp.roots.blink_gc ?? 0)} MB、skia ${mbOf(rp.roots.skia ?? 0)} MB`);
        if (rp.canvasCpu) {
            const cc = rp.canvasCpu;
            log(`renderer 內留在 CPU 的 2D 畫布（canvas/ResourceProvider/SkSurface）：${cc.n} 張、${mbOf(cc.bytes)} MB；依單張像素數：${cc.buckets.filter((b) => b.n).map((b) => `${b.label} ${b.n} 張 ${mbOf(b.bytes)} MB`).join('；')}；最大宗的尺寸（像素數×張數）：${cc.topSizes.slice(0, 6).map((t) => `${t.px}×${t.n}`).join(' ')}`);
        }
        log('| 分配器（renderer，正規化；內含子項） | 深度 | 節點數 | MB |');
        log('| :-- | --: | --: | --: |');
        for (const a of rp.norm.filter((x) => x.size >= 8 * MB).slice(0, 30)) log(`| ${a.name} | ${a.depth} | ${a.n} | ${mbOf(a.size)} |`);
        const gp = d.gpu;
        if (gp) {
            log('| 分配器（GPU 行程，≥16 MB） | 深度 | 節點數 | MB |');
            log('| :-- | --: | --: | --: |');
            for (const a of gp.norm.filter((x) => x.size >= 16 * MB).slice(0, 15)) log(`| ${a.name} | ${a.depth} | ${a.n} | ${mbOf(a.size)} |`);
        }
    }
    if ((data.dumps ?? []).length >= 2) {
        const a = data.dumps[0].renderer, b = data.dumps.at(-1).renderer;
        if (a && b) {
            log(`\n### renderer 分配器根的差（「${data.dumps[0].label}」→「${data.dumps.at(-1).label}」，MB）`);
            log('| 根 | 前 | 後 | Δ |');
            log('| :-- | --: | --: | --: |');
            const keys = new Set([...Object.keys(a.roots), ...Object.keys(b.roots)]);
            for (const k of [...keys].sort((x, y) => (b.roots[y] ?? 0) - (a.roots[y] ?? 0) - ((b.roots[x] ?? 0) - (a.roots[x] ?? 0)))) log(`| ${k} | ${mbOf(a.roots[k] ?? 0)} | ${mbOf(b.roots[k] ?? 0)} | ${mbOf((b.roots[k] ?? 0) - (a.roots[k] ?? 0))} |`);
        }
    }

    if (data.config.INJECT_LEAK) {
        const verdict = injectVerdict(data);
        log(`\n### 自我驗證（--inject-leak）：${verdict.pass ? 'PASS' : 'FAIL'}`);
        for (const l of verdict.lines) log(l);
    }
    return out.join('\n');
}

/** 自我驗證：注入的兩類畫布要出現在依建立者的表裡，張數與像素和預期一致，分類（wrf）正確 */
function injectVerdict(data) {
    const ticks = data.rows.filter((r) => r.c.tag === 'tick');
    const last = ticks.at(-1);
    const lines = [];
    let pass = !!last;
    if (!last) return { pass: false, lines: ['沒有 tick 普查'] };
    const matches = last.c.match;
    for (const [who, wrf] of [['INJECT_GPU', 0], ['INJECT_CPU', 1]]) {
        const g = last.c.groups.find((x) => x.who === who);
        // 場數是普查當下的；注入發生在每場開頭，所以張數應該是 場數 × INJECT_N（容許差一場：普查與場開頭的時間差）
        const expectMin = (matches - 1) * INJECT_N;
        const ok = !!g && g.n >= expectMin && g.wrf === wrf && g.ctx === '2d' && g.sizes[0]?.[0] === `${INJECT_SIDE}x${INJECT_SIDE}`;
        if (!ok) pass = false;
        lines.push(`${who}：${g ? `${g.n} 張（預期 ≥ ${expectMin}）、${fmt(estMB(g.px), 0)} MB、ctx=${g.ctx}、wrf=${g.wrf}（預期 ${wrf}）、最多的尺寸 ${g.sizes[0]?.[0]}` : '普查裡沒有這一類'} → ${ok ? 'OK' : 'FAIL'}`);
    }
    const first = ticks.find((r) => r.t >= 30) ?? ticks[0];
    const mbGrown = estMB(sumGroups(last.c.groups, (g) => /^INJECT/.test(g.who)).px) - estMB(sumGroups(first.c.groups, (g) => /^INJECT/.test(g.who)).px);
    lines.push(`注入的畫布估計 MB 從 t=${fmt(first.t, 0)} s 到 t=${fmt(last.t, 0)} s 增 ${fmt(mbGrown, 0)} MB；renderer 行程 ${fmt(first.proc.rendererMB, 0)} → ${fmt(last.proc.rendererMB, 0)} MB、GPU 行程 ${fmt(first.proc.gpuMB, 0)} → ${fmt(last.proc.gpuMB, 0)} MB`);
    return { pass, lines };
}

function printCalib(data, log) {
    log('\n### 校準：一批畫布開出來、畫進去、畫到螢幕之後，各行程私有記憶體多了多少');
    log('| 尺寸 | wrf | 張數 | MPx | 預期 MB（×4 B） | renderer Δ MB | GPU Δ MB | browser Δ MB | renderer MB／MPx | GPU MB／MPx | renderer+GPU MB／MPx |');
    log('| :-- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |');
    for (const b of data.calib) {
        const m = b.px / 1e6;
        log(`| ${b.w}x${b.h} | ${b.wrf} | ${b.n} | ${fmt(m, 1)} | ${fmt(estMB(b.px), 0)} | ${fmt(b.dRenderer, 0)} | ${fmt(b.dGpu, 0)} | ${fmt(b.dBrowser, 0)} | ${fmt(b.dRenderer / m, 2)} | ${fmt(b.dGpu / m, 2)} | ${fmt((b.dRenderer + b.dGpu) / m, 2)} |`);
    }
    if (data.churn?.length) {
        log('\n### 丟棄的畫布：開出來、畫一下、不留參考、不呼叫 gc；然後呼叫 gc 兩次（renderer／GPU 行程私有 MB 的變化）');
        log('| 尺寸 | 張數 | MPx | 預期 MB（×4 B） | 丟完 renderer Δ | 丟完 GPU Δ | gc 後 renderer Δ | gc 後 GPU Δ | 丟完 renderer KB／張 |');
        log('| :-- | --: | --: | --: | --: | --: | --: | --: | --: |');
        for (const b of data.churn) log(`| ${b.w}x${b.h} | ${b.n} | ${fmt(b.px / 1e6, 1)} | ${fmt(estMB(b.px), 0)} | ${fmt(b.dRenderer, 0)} | ${fmt(b.dGpu, 0)} | ${fmt(b.gcRenderer, 0)} | ${fmt(b.gcGpu, 0)} | ${fmt((b.dRenderer * 1024) / b.n, 1)} |`);
    }
    if (data.nativeChurn?.length) {
        log('\n### 讀回與解碼：做 n 次、不留參考、不呼叫 gc；然後 gc 兩次（renderer／GPU 行程私有 MB 的變化）');
        log('| 操作 | 尺寸 | 次數 | 緩衝合計 MB（×4 B） | 做完 renderer Δ | 做完 GPU Δ | 做完 browser Δ | gc 後 renderer Δ | gc 後 GPU Δ | gc 後 browser Δ |');
        log('| :-- | :-- | --: | --: | --: | --: | --: | --: | --: | --: |');
        for (const b of data.nativeChurn) log(`| ${b.op} | ${b.w}x${b.h} | ${b.n} | ${fmt(estMB(b.px), 0)} | ${fmt(b.dRenderer, 0)} | ${fmt(b.dGpu, 0)} | ${fmt(b.dBrowser ?? NaN, 0)} | ${fmt(b.gcRenderer, 0)} | ${fmt(b.gcGpu, 0)} | ${fmt(b.gcBrowser ?? NaN, 0)} |`);
    }
    for (const d of data.dumps ?? []) {
        log(`\n### memory-infra 傾印「${d.label}」`);
        const rp = d.renderer;
        if (!rp) continue;
        log('| 分配器（renderer，正規化） | 深度 | 節點數 | MB |');
        log('| :-- | --: | --: | --: |');
        for (const a of rp.norm.filter((x) => x.size >= 8 * MB).slice(0, 20)) log(`| ${a.name} | ${a.depth} | ${a.n} | ${mbOf(a.size)} |`);
        if (d.gpu) for (const a of d.gpu.norm.filter((x) => x.size >= 16 * MB).slice(0, 10)) log(`| GPU: ${a.name} | ${a.depth} | ${a.n} | ${mbOf(a.size)} |`);
    }
}

/** 像素數分級（單張）：記憶體 4 B/px */
const PX_BUCKETS = [[16384, '≤16 Kpx'], [65536, '≤64 Kpx'], [262144, '≤256 Kpx'], [1048576, '≤1 Mpx'], [Infinity, '>1 Mpx']];

/** renderer 傾印裡留在 CPU（malloc）的 2D 畫布：canvas/ResourceProvider/SkSurface/<位址>，size＝點陣位元組（w×h×4） */
function canvasCpuStats(p) {
    const byBucket = new Map(PX_BUCKETS.map(([, l]) => [l, { n: 0, bytes: 0 }]));
    const sizes = new Map();
    let n = 0, bytes = 0;
    for (const [name, a] of Object.entries(p.allocs)) {
        if (!/^canvas\/ResourceProvider\/SkSurface\/0x/i.test(name)) continue;
        n++; bytes += a.size;
        const px = a.size / BYTES_PER_PX;
        const [, label] = PX_BUCKETS.find(([lim]) => px <= lim);
        const b = byBucket.get(label); b.n++; b.bytes += a.size;
        sizes.set(a.size, (sizes.get(a.size) ?? 0) + 1);
    }
    return { n, bytes, buckets: [...byBucket].map(([label, v]) => ({ label, ...v })), topSizes: [...sizes].sort((x, y) => y[0] * y[1] - x[0] * x[1]).slice(0, 12).map(([b, c]) => ({ px: b / BYTES_PER_PX, n: c })) };
}

/** 存檔用：把傾印縮成「renderer／GPU／browser 各一份、已彙整」 */
function compactDump(d, procAtDump) {
    const slim = (p, withCanvas = false) => (p ? { name: p.name, type: p.type, pid: p.pid, level: p.level, nAlloc: p.nAlloc, totals: p.totals, ...(withCanvas ? { canvasCpu: canvasCpuStats(p) } : {}), ...rollupAllocs(p) } : null);
    const pids = {};
    for (const [pid, p] of Object.entries(d.dumps)) pids[pid] = { name: p.name, type: p.type, pid: p.pid, level: p.level, nAlloc: p.nAlloc, totals: p.totals };
    return { label: d.label, ms: d.ms, ok: d.ok, pids, procAtDump, renderer: slim(pickRenderer(d), true), gpu: slim(pickByName(d, /gpu/i)) };
}

// ---------------- main ----------------
if (REPORT_FILE) {
    const data = JSON.parse(readFileSync(REPORT_FILE, 'utf8'));
    // 存著原始傾印（.trace.gz）時用目前的解析重算，改解析不必重跑瀏覽器
    for (let i = 0; i < (data.dumps ?? []).length; i++) {
        const f = join(dirname(REPORT_FILE), `${data.name}.${data.dumps[i].label}.trace.gz`);
        if (existsSync(f)) data.dumps[i] = compactDump(parseTrace({ label: data.dumps[i].label, ms: data.dumps[i].ms, ok: data.dumps[i].ok, text: gunzipSync(readFileSync(f)).toString('utf8') }), data.dumps[i].procAtDump);
    }
    printReport(data);
    process.exit(0);
}

if (TRACE_FILE) {
    // 只解析存好的傾印（開發用，不開瀏覽器）：node canvas-workset.mjs --trace-file=<.trace.gz>
    const d = parseTrace({ label: 'file', ms: 0, ok: null, text: gunzipSync(readFileSync(TRACE_FILE)).toString('utf8') });
    for (const p of Object.values(d.dumps)) {
        const r = rollupAllocs(p);
        console.log(`#${p.pid} ${p.name} type=${p.type} labels=${JSON.stringify(d.procs[p.pid]?.labels)} nAlloc=${p.nAlloc} totals=${JSON.stringify(p.totals)} roots=${JSON.stringify(Object.fromEntries(Object.entries(r.roots).map(([k, v]) => [k, mbOf(v)])))}`);
    }
    const rp = pickRenderer(d);
    if (rp) for (const a of rollupAllocs(rp).norm.slice(0, 60)) console.log(`${String(mbOf(a.size)).padStart(8)} MB  n=${String(a.n).padStart(5)}  ${a.name}`);
    process.exit(0);
}

const EDGE = process.env.E2E_BROWSER_PATH || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const PORT = 9341;
const state = { cmds: [], onCensus: () => {}, onAck: () => {} };
const server = await createServer({ root, plugins: [makePlugin(state)], server: { port: 3241, strictPort: false, host: '127.0.0.1', watch: { ignored: ['**/tools/ui-e2e/out/**'] } }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];
const url = MODE === 'calibrate' ? `${base}__calib.html` : `${base}?mute&lit=${LIT}`;
const profile = mkdtempSync(join(outDir, 'profile-'));
// 一般設定檔、無頭、頁面上不掛 DevTools 工作階段（soak-raw.mjs 同一組旗標；--js-flags=--expose-gc 只給結尾那次 GC 普查用）
const child = spawn(EDGE, ['--headless', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-sync',
    '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--window-size=1600,900', '--js-flags=--expose-gc', '--enable-precise-memory-info', url], { stdio: 'ignore' });
console.log(`[cw] edge pid=${child.pid} url=${url} mode=${MODE} lit=${LIT} minutes=${MINUTES} matches=${MATCHES} scale=${SCALE}`);
let cdp = null;
const rows = [];
const dumps = [];
const calib = [];
const churn = [];
const nativeChurn = [];
const tail = {};
let env = {};
const t0 = Date.now();
const wall = () => (Date.now() - t0) / 1000;
let procChain = Promise.resolve();
const censusWaiters = new Map();
try {
    cdp = await connectBrowser(PORT);
    try { env.edge = (await cdp.send('Browser.getVersion')).product; } catch { /* 無妨 */ }
    state.onCensus = (c) => {
        // 每份普查收到的當下量行程記憶體（串起來做，PowerShell 一次一個）
        const t = wall();
        procChain = procChain.then(async () => {
            const proc = await procMB(cdp);
            const row = { t: +t.toFixed(1), c, proc };
            rows.push(row);
            // 被結束時（逾時、TaskStop）也留得下數據：每份普查存一次部分結果
            try { writeFileSync(`${OUT}.partial`, JSON.stringify({ name: NAME, env, config: { MODE, LIT, MINUTES, MATCHES, SCALE, CENSUS_S, INJECT_LEAK, DUMPS_S, GC_EVERY_S, CALIB_GC }, rows, dumps, calib })); } catch { /* 無妨 */ }
            if (c.tag !== 'tick' && censusWaiters.has(c.tag)) censusWaiters.get(c.tag)(row);
            const tot = c.groups.reduce((a, g) => a + g.px, 0);
            console.log(`[cw] t=${fmt(t, 0)}s ${c.tag} match=${c.match} canv=${c.liveN}/${fmt(estMB(tot), 0)}MB renderer=${proc.rendererMB} gpu=${proc.gpuMB} browser=${proc.browserMB} heap=${c.heapMB} q=${c.tier} vis=${c.vis}`);
        });
    };

    const dumpNow = async (label, level = 'detailed') => {
        await procChain;
        const procAtDump = await procMB(cdp);
        const raw = await readMemoryDump(cdp, label, level);
        if (SAVE_TRACE) writeFileSync(join(outDir, `${NAME}.${label}.trace.gz`), gzipSync(raw.text));
        const d = parseTrace(raw);
        dumps.push({ ...compactDump(d, procAtDump), t: +wall().toFixed(0) });
        const last = dumps.at(-1);
        console.log(`[cw] t=${fmt(wall(), 0)}s dump ${label}: ${d.ms} ms, renderer 傾印 ${last.renderer ? mbOf(last.renderer.totals.privFootprint) : '-'} MB，PowerShell renderer ${procAtDump.rendererMB} MB`);
    };

    if (MODE === 'game') {
        // 等第一份普查（頁面載好、引擎起來）
        const startBy = Date.now() + 90000;
        while (rows.length === 0 && Date.now() < startBy) await sleep(500);
        if (rows.length === 0) throw new Error('90 秒內沒有收到普查：頁面沒起來');
        env.gpu = rows.find((r) => r.c.gpu)?.c.gpu ?? null;
        console.log(`[cw] gpu: ${env.gpu}`);
        if (!/NVIDIA/i.test(String(env.gpu))) console.log('[cw] 警告：UNMASKED_RENDERER_WEBGL 不是 NVIDIA，這次的數字可能落在內顯，不算數');
        const dumpAt = [...DUMPS_S].sort((a, b) => a - b);
        if (DUMPS_EVERY_S > 0) for (let t = DUMPS_EVERY_S; t < MINUTES * 60 - 30; t += DUMPS_EVERY_S) dumpAt.push(t);
        dumpAt.sort((a, b) => a - b);
        const tStart = wall();
        while (wall() - tStart < MINUTES * 60 - 1) {
            await sleep(500);
            if (dumpAt.length && wall() >= dumpAt[0]) { await dumpNow(`t${dumpAt.shift()}s`); continue; }
            const latest = rows.filter((r) => r.c.tag === 'tick').at(-1);
            if (latest && latest.c.match >= MATCHES + 1) break; // 第 MATCHES 場打完（match 是已開的場數）
        }
        console.log(`[cw] 主跑結束 t=${fmt(wall(), 0)}s match=${rows.filter((r) => r.c.tag === 'tick').at(-1)?.c.match}`);
        // 結尾的拆解：傾印本身、強制 GC、記憶體壓力（清可回收快取）各自讓 renderer 私有記憶體掉多少，逐步量
        await procChain;
        // 先做一次 light 傾印（不列舉 V8 物件、不逐張畫布；看它本身會不會讓 renderer 掉記憶體），再做 detailed
        tail.beforeLight = await procMB(cdp);
        await dumpNow('end_light', 'light');
        tail.afterLight = await procMB(cdp);
        await sleep(2000);
        tail.beforeDump = await procMB(cdp);
        await dumpNow('end');
        tail.afterDump = await procMB(cdp);
        const gcDone = new Promise((res) => censusWaiters.set('end_gc', res));
        state.cmds.push({ op: 'census', tag: 'end_gc', gc: true });
        await Promise.race([gcDone, sleep(30000)]);
        await procChain;
        await sleep(3000);
        tail.afterGc = await procMB(cdp);
        await dumpNow('end_gc');
        try {
            await cdp.send('Memory.simulatePressureNotification', { level: 'critical' });
            await sleep(5000);
            tail.afterPressure = await procMB(cdp);
        } catch (e) { tail.pressureError = String(e.message).slice(0, 100); }
    } else {
        // 校準：先等頁面（hello），再一批批開、量
        let acked = null;
        state.onAck = (a) => { acked?.(a); };
        const waitAck = (id) => new Promise((res) => { const to = setTimeout(() => res(null), 60000); acked = (a) => { if (a.id === id) { clearTimeout(to); res(a); } }; });
        const hello = waitAck('hello');
        state.cmds.push({ op: 'hello' });
        if (!(await hello)) throw new Error('校準頁沒有回應');
        await sleep(3000);
        const base0 = await procMB(cdp);
        console.log(`[cw] 校準基準 renderer=${base0.rendererMB} gpu=${base0.gpuMB} browser=${base0.browserMB}`);
        await dumpNow('base');
        let prev = base0;
        let bi = 0;
        for (const wrf of [0, 1]) {
            for (const [w, h] of CALIB_SIZES) {
                const n = Math.max(4, Math.min(400, Math.ceil((CALIB_BATCH_MPX * 1e6) / (w * h))));
                const id = `b${bi++}`;
                const ack = waitAck(id);
                state.cmds.push({ op: 'batch', id, w, h, n, wrf, gc: CALIB_GC });
                const a = await ack;
                if (!a) throw new Error(`批次 ${id} 沒有回應`);
                await sleep(CALIB_SETTLE_MS);
                const now = await procMB(cdp);
                const rec = { w, h, wrf, n, px: a.px, dRenderer: now.rendererMB - prev.rendererMB, dGpu: now.gpuMB - prev.gpuMB, dBrowser: now.browserMB - prev.browserMB, after: now };
                calib.push(rec);
                console.log(`[cw] ${w}x${h} wrf=${wrf} n=${n} (${fmt(a.px / 1e6, 1)} MPx): renderer +${fmt(rec.dRenderer, 0)} gpu +${fmt(rec.dGpu, 0)} browser +${fmt(rec.dBrowser, 0)} MB`);
                prev = now;
            }
            if (wrf === 0) await dumpNow('after_wrf0');
        }
        await dumpNow('after_wrf1');
        // 開了就丟：每種尺寸開 n 張不留參考，量 renderer／GPU 的變化，再 gc 一次看還給多少
        if (!NO_CHURN) {
            for (const [w, h] of CHURN_SIZES) {
                const n = Math.max(8, Math.min(4000, Math.ceil((CHURN_MPX * 1e6) / (w * h))));
                const before = await procMB(cdp);
                const id = `ch${bi++}`;
                const ack = waitAck(id);
                state.cmds.push({ op: 'churn', id, w, h, n });
                const a = await ack;
                if (!a) throw new Error(`churn ${id} 沒有回應`);
                await sleep(CALIB_SETTLE_MS);
                const mid = await procMB(cdp);
                const gid = `g${bi++}`;
                const gack = waitAck(gid);
                state.cmds.push({ op: 'gc', id: gid });
                await gack;
                await sleep(CALIB_SETTLE_MS);
                const aft = await procMB(cdp);
                const rec = { w, h, n, px: a.px, dRenderer: mid.rendererMB - before.rendererMB, dGpu: mid.gpuMB - before.gpuMB, gcRenderer: aft.rendererMB - mid.rendererMB, gcGpu: aft.gpuMB - mid.gpuMB };
                churn.push(rec);
                console.log(`[cw] churn ${w}x${h} n=${n} (${fmt(a.px / 1e6, 1)} MPx): 丟完 renderer ${fmt(rec.dRenderer, 0)} gpu ${fmt(rec.dGpu, 0)}；gc 後 renderer ${fmt(rec.gcRenderer, 0)} gpu ${fmt(rec.gcGpu, 0)} MB`);
            }
            // 讀回與解碼：getImageData、createImageBitmap＋close 各做 n 次不留參考
            for (const [op, w, h, n] of NATIVE_CHURN) {
                const before = await procMB(cdp);
                const id = `nc${bi++}`;
                const ack = waitAck(id);
                state.cmds.push({ op, id, w, h, n, url: NATIVE_ATLAS_URL });
                const a = await ack;
                if (!a) throw new Error(`${op} ${id} 沒有回應`);
                await sleep(CALIB_SETTLE_MS);
                const mid = await procMB(cdp);
                const gid = `g${bi++}`;
                const gack = waitAck(gid);
                state.cmds.push({ op: 'gc', id: gid });
                await gack;
                await sleep(CALIB_SETTLE_MS);
                const aft = await procMB(cdp);
                const rec = { op, w, h, n, px: a.px, dRenderer: mid.rendererMB - before.rendererMB, dGpu: mid.gpuMB - before.gpuMB, dBrowser: mid.browserMB - before.browserMB, gcRenderer: aft.rendererMB - mid.rendererMB, gcGpu: aft.gpuMB - mid.gpuMB, gcBrowser: aft.browserMB - mid.browserMB };
                nativeChurn.push(rec);
                console.log(`[cw] ${op} ${w}x${h} n=${n} (${fmt(estMB(a.px), 0)} MB 緩衝): 做完 renderer ${fmt(rec.dRenderer, 0)} gpu ${fmt(rec.dGpu, 0)} browser ${fmt(rec.dBrowser, 0)}；gc 後 renderer ${fmt(rec.gcRenderer, 0)} gpu ${fmt(rec.gcGpu, 0)} browser ${fmt(rec.gcBrowser, 0)} MB`);
            }
        }
    }
    await procChain;
    const data = { name: NAME, env, config: { MODE, LIT, MINUTES, MATCHES, SCALE, CENSUS_S, INJECT_LEAK, DUMPS_S, GC_EVERY_S, CALIB_GC }, rows, dumps, calib, churn, nativeChurn, tail };
    writeFileSync(OUT, JSON.stringify(data));
    console.log(`[cw] 寫入 ${OUT}`);
    printReport(data);
    if (INJECT_LEAK && MODE === 'game' && !injectVerdict(data).pass) process.exitCode = 1;
} catch (err) {
    console.error('[cw] 錯誤', err);
    process.exitCode = 6;
} finally {
    try { await Promise.race([cdp?.send('Browser.close'), sleep(3000)]); } catch { /* 無妨 */ }
    cdp?.close();
    // 只結束自己啟動的 Edge（PID 已記下）；Browser.close 沒有收乾淨時才強制
    try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* 已經結束 */ }
    await Promise.race([server.close(), sleep(5000)]);
    await sleep(1500);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* 檔案還沒放掉 */ }
}
process.exit(process.exitCode ?? 0);
