/**
 * 把參考包的現成特效離線算成奧義連續圖（零件 kind 'film'）。
 *   node tools/assets/vfx-film/bake.mjs [奧義 id,…]        不寫 id＝全部
 *   node tools/assets/vfx-film/bake.mjs --live [奧義 id,…] 只重算即時清單；有離線畫框的配方只讀目錄
 * 需要：配方指定的本機參考包與 three（references.mjs）；量測畫框與烘圖用 Edge。
 * 產出：public/assets/vfx/<id>.webp（影格排成一張）、data/vfx/parts/filmManifest.ts、
 *       tools/ui-e2e/out/films/<id>.png（審圖用的連續格，不進版控）。
 * 視角是遊戲的等距俯角（asin(ISO_SCALE_Y)）；每格在黑底與白底各畫一次，反推出透明度與顏色。
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { FILMS } from './recipes.mjs';
import { ROOT, LIVE_DIR, catalog, filmModule, referenceOf } from './references.mjs';

const OUT = join(ROOT, 'public/assets/vfx'), REVIEW = join(ROOT, 'tools/ui-e2e/out/films'), MANIFEST = join(ROOT, 'data/vfx/parts/filmManifest.ts'), LIVE = join(LIVE_DIR, 'ults.json');
const ISO_SCALE_Y = 0.5; // constants/geometry.ts
const framesOf = (r) => r.frames ?? (r.loop ? Math.round(r.loop * 30 /* VFX_PARTS.FILM_LOOP_FPS */) : 24 /* VFX_PARTS.FRAMES.film */); // frames：配方指定（小招要每秒 ≥ 60 格）
const MAX_SIDE = 288, MARGIN = 0.02;

const liveOnly = process.argv[2] === '--live', isUlt = (id) => /^\w\w_u\d$/.test(id), inLive = (id) => isUlt(id) || !!FILMS[id].live; // 即時清單（ults.json）：奧義，加上配方標 live 的小招；狀態只走連續圖
const requested = process.argv[liveOnly ? 3 : 2];
const want = requested?.split(',') ?? Object.keys(FILMS).filter((id) => !liveOnly || inLive(id));
const refs = new Map();
for (const id of want) {
    if (!FILMS[id] || (liveOnly && !inLive(id))) throw new Error(`找不到配方 ${id}`);
    const ref = referenceOf(FILMS[id].source);
    const ids = refs.get(ref) ?? [];
    ids.push(id);
    refs.set(ref, ids);
}
const NEUTRAL = { style: 'cinematic', wind: 0, gusts: 0, direction: 0, girth: 1, stretch: 1, volume: 1, parallax: 1, density: 1, scale: 1, rate: 1, turbulence: 1, height: 0, main: true };
async function withBrowser(ref, configs, run) {
    const { chromium } = await import('playwright-core');
    const moduleText = await filmModule(ref, configs, NEUTRAL);
    const server = http.createServer(async (req, res) => {
        const url = decodeURIComponent(req.url.split('?')[0]);
        if (url === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script><body></body>'); }
        res.setHeader('content-type', 'text/javascript');
        if (url === '/eteru.mjs') return res.end(moduleText);
        try { res.end(await readFile(join(ref.three, normalize(url.replace('/three/', ''))))); } catch { res.statusCode = 404; res.end(); }
    }).listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    let browser;
    try {
        browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
        const page = await browser.newPage();
        page.on('pageerror', (e) => console.error('[page]', String(e).slice(0, 300)));
        page.setDefaultTimeout(180000);
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await run(page);
    } finally {
        try { await browser?.close(); } finally { server.close(); }
    }
}

/** 在頁面裡算一個特效的全部影格；回傳外框（特效單位）與一張影格排好的 PNG */
async function film({ cfg, r: recipe, isoScaleY, FRAMES, MAX_SIDE, MARGIN, liveOnly }) {
    const T = await import('three'), E = await import('/eteru.mjs');
    const renderer = window.__r ??= new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const gl = renderer.getContext();
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0x888888, 2));
    const fx = (E.createEffect ?? E.createVFX)(cfg);
    scene.add(fx.group);
    const r = { ...recipe }, total = r.pre + r.post;
    const at = (i) => { // 第 i 格（取格子中點）對應到原特效的時間
        if (r.loop) return (r.from + (r.to - r.from) * (i + 0.5) / FRAMES) * fx.duration;
        const t = (i + 0.5) / FRAMES * total;
        const f = t < r.pre ? r.from + (r.hit - r.from) * t / r.pre : r.hit + (r.to - r.hit) * (t - r.pre) / r.post;
        return f * fx.duration;
    };
    const camera = (elev, cx, cy, w, h) => {
        const c = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 400);
        // 以世界原點投影到畫面中心為 (0,0)，畫面座標 (cx, cy) 往上為正
        const up = new T.Vector3(0, Math.cos(elev), -Math.sin(elev)), dir = new T.Vector3(0, Math.sin(elev), Math.cos(elev));
        c.position.copy(dir).multiplyScalar(100).addScaledVector(up, cy); c.position.x = cx;
        c.up.copy(up); c.lookAt(c.position.clone().sub(dir)); return c;
    };
    const read = (bg, cam, w, h) => {
        renderer.setSize(w, h, false); scene.background = new T.Color(bg); renderer.render(scene, cam);
        const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
    };
    const iso = Math.asin(isoScaleY), VIEW = 16, PROBE = 400;
    if (r.hit === undefined && !r.loop) {
        // 爆點：取用片段裡第一次亮到最亮的九成（整張畫面的亮度總和）
        const N = 60, sums = [];
        for (let i = 0; i < N; i++) { fx.update((r.from + (r.to - r.from) * i / (N - 1)) * fx.duration); const px = read(0, camera(iso, 0, 2, VIEW, VIEW), PROBE, PROBE); let n = 0; for (let o = 0; o < px.length; o += 4) n += px[o] + px[o + 1] + px[o + 2]; sums.push(n); }
        const top = Math.max(...sums); r.hit = r.from + (r.to - r.from) * sums.findIndex((n) => n >= top * 0.9) / (N - 1);
    }
    const hidden = [], order = []; fx.group.traverse((m) => order.push(m));
    const odd = []; fx.group.traverse((m) => { for (const x of m.material ? [m.material].flat() : []) if (!x.isShaderMaterial) odd.push(x.type); }); // 即時版（LiveUlts.adapt）只接 ShaderMaterial
    if (!r.ground) {
        // 貼地網格：水平側視時幾乎沒有像素高過地面
        const meshes = []; fx.group.traverse((m) => { if (m.isMesh || m.isPoints || m.isLine) meshes.push(m); });
        const side = camera(0, 0, 0, VIEW, VIEW), limit = PROBE / 2 + Math.round(0.35 / VIEW * PROBE), lit = new Map(meshes.map((m) => [m, [0, 0]]));
        for (const i of [0.15, 0.35, 0.55, 0.75].map((x) => Math.floor(x * FRAMES))) {
            fx.update(at(i));
            const vis = meshes.map((m) => m.visible);
            meshes.forEach((m, k) => {
                if (!vis[k]) return;
                meshes.forEach((o) => { o.visible = o === m; });
                const count = (cam, minRow) => { const px = read(0, cam, PROBE, PROBE); let n = 0; for (let y = minRow; y < PROBE; y++) for (let x = 0; x < PROBE; x++) { const o = (y * PROBE + x) * 4; if (px[o] + px[o + 1] + px[o + 2] > 60) n++; } return n; };
                const a = lit.get(m); a[0] += count(side, limit); a[1] += count(camera(iso, 0, 0, VIEW, VIEW), 0);
            });
            meshes.forEach((m, k) => { m.visible = vis[k]; });
        }
        for (const [m, [high, all]] of lit) if (all > 0 && high < all * 0.03) { m.layers.set(31); hidden.push(order.indexOf(m)); }
    }
    // 外框：每格去掉最外側零星的亮度（CROP_TAIL）後取聯集，免得幾顆飛散的光點把主體擠小
    const CROP_TAIL = r.tail ?? 0.004; let x0 = PROBE, x1 = 0, y0 = PROBE, y1 = 0;
    for (let i = 0; i < FRAMES; i++) {
        fx.update(at(i)); const px = read(0, camera(iso, 0, 2, VIEW, VIEW), PROBE, PROBE), mx = new Float64Array(PROBE), my = new Float64Array(PROBE); let sum = 0;
        for (let y = 0; y < PROBE; y++) for (let x = 0; x < PROBE; x++) { const o = (y * PROBE + x) * 4, v = px[o] + px[o + 1] + px[o + 2]; if (v > 40) { mx[x] += v; my[y] += v; sum += v; } }
        if (!sum) continue;
        const edge = (m, dir) => { let a = 0, k = dir > 0 ? 0 : PROBE - 1; while (a + m[k] < sum * CROP_TAIL) { a += m[k]; k += dir; } return k; };
        x0 = Math.min(x0, edge(mx, 1)); x1 = Math.max(x1, edge(mx, -1)); y0 = Math.min(y0, edge(my, 1)); y1 = Math.max(y1, edge(my, -1));
    }
    const u = (v) => v / PROBE * VIEW - VIEW / 2, m = VIEW * MARGIN;
    // 左右對稱取框，錨點固定在中線
    const cx = r.center ? (u(x0) + u(x1)) / 2 : 0; // center：畫面中線對在亮部的水平中心（斬光這類偏一側的特效，才會貼著目標）
    const half = Math.min(r.half ?? Infinity, Math.max(Math.abs(u(x0) - cx), Math.abs(u(x1) - cx)) + m), lo = u(y0) + 2 - m, hi = Math.min(r.top ?? Infinity, u(y1) + 2 + m);
    const W = half * 2, H = hi - lo, k = (r.px ?? MAX_SIDE) / Math.max(W, H), fw = Math.round(W * k), fh = Math.round(H * k);
    if (liveOnly) { const dur = fx.duration; fx.dispose?.(); return { W, hidden, dur, hit: r.hit, cx }; }
    const cols = Math.ceil(Math.sqrt(FRAMES * fh / fw)), rows = Math.ceil(FRAMES / cols);
    const sheet = document.createElement('canvas'); sheet.width = cols * fw; sheet.height = rows * fh; const g = sheet.getContext('2d');
    const SS = 2, cam = camera(iso, cx, (lo + hi) / 2, W, H), cell = document.createElement('canvas'); cell.width = fw * SS; cell.height = fh * SS; const cg = cell.getContext('2d');
    if (r.loop && r.body) { // 看不見的人形（只寫深度）：擋住繞到身後的那一半
        const px = W / r.size, tall = r.tall / Math.cos(iso) * px, rad = r.body * px;
        const body = new T.Mesh(new T.CapsuleGeometry(rad, Math.max(0.01, tall - 2 * rad), 6, 16), new T.MeshBasicMaterial({ colorWrite: false }));
        body.position.y = tall / 2; body.renderOrder = -1000; scene.add(body);
    }
    const FADE = r.loop ? Math.round(FRAMES / 4) : 0; // 循環：尾巴多算幾格，和開頭幾格交叉淡接，接縫看不出來
    for (let i = 0; i < FRAMES + FADE; i++) {
        fx.update(at(i));
        const b = read(0x000000, cam, fw * SS, fh * SS), w = read(0xffffff, cam, fw * SS, fh * SS), img = cg.createImageData(fw * SS, fh * SS), d = img.data;
        const EDGE = 10 * SS;
        for (let y = 0; y < fh * SS; y++) for (let x = 0; x < fw * SS; x++) {
            const s = (y * fw * SS + x) * 4, o = ((fh * SS - 1 - y) * fw * SS + x) * 4;
            let a = 0; for (let c = 0; c < 3; c++) a = Math.max(a, 255 - (w[s + c] - b[s + c]), b[s + c]);
            a = Math.min(255, a); if (a < 3) continue;
            // 裁掉的邊（半徑上限、頂端上限）柔化，不留直角切口
            const e = Math.min(1, x / EDGE, (fw * SS - 1 - x) / EDGE, y / EDGE, (fh * SS - 1 - y) / EDGE);
            for (let c = 0; c < 3; c++) d[o + c] = Math.min(255, b[s + c] * 255 / a);
            d[o + 3] = a * e;
        }
        cg.putImageData(img, 0, 0); g.imageSmoothingQuality = 'high';
        const n = i % FRAMES, w1 = (n + 0.5) / FADE; g.globalCompositeOperation = 'lighter'; g.globalAlpha = n < FADE ? (i < FRAMES ? w1 : 1 - w1) : 1;
        g.drawImage(cell, (n % cols) * fw, Math.floor(n / cols) * fh, fw, fh);
    }
    fx.dispose?.();
    // 平均不透明度（以不透明度加權）：播放時相鄰兩格淡接的權重要用
    const px = g.getImageData(0, 0, sheet.width, sheet.height).data; let sum = 0, sq = 0;
    for (let o = 3; o < px.length; o += 4) { const a = px[o] / 255; sum += a; sq += a * a; }
    return { png: sheet.toDataURL('image/png'), odd, W, H, lo, fw, fh, cols, cx, hidden, dur: fx.duration, hit: r.hit, opacity: sum ? sq / sum : 0 };
}

if (!liveOnly) {
    mkdirSync(OUT, { recursive: true });
    mkdirSync(REVIEW, { recursive: true });
}
function writeArtifact(file, content) {
    const crlf = existsSync(file) && readFileSync(file, 'utf8').includes('\r\n');
    writeFileSync(file, crlf ? content.replaceAll('\n', '\r\n') : content);
}

const live = existsSync(LIVE) ? JSON.parse(readFileSync(LIVE, 'utf8')) : {};
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8').match(/= (\{[\s\S]*\}) as const/)[1]) : {};
const sharp = liveOnly ? null : (await import('sharp')).default;

async function save({ id, r, cfg }, f) {
    // 3D 數值用秒與世界像素；連續圖以亮部置中時，即時版也平移同樣的量。
    if (inLive(id)) live[id] = { cfg, from: r.from * f.dur, hit: f.hit * f.dur, to: r.to * f.dur, px: r.size / f.W, hidden: f.hidden, ...(f.cx ? { ox: -f.cx } : {}), ...(r.source ? { source: r.source } : {}) };
    if (liveOnly) { console.log(id, `#${r.fx} ${cfg.kind}`, '藏掉貼地', f.hidden.length); return; }
    const png = Buffer.from(f.png.split(',')[1], 'base64');
    const webp = await sharp(png).webp({ quality: 62, alphaQuality: 70, effort: 6 }).toBuffer();
    writeFileSync(join(OUT, `${id}.webp`), webp);
    const round = (v) => Math.round(v * 10) / 10, px = r.size / f.W;
    // 世界像素外框；錨點＝特效的地面中心
    manifest[id] = { width: round(r.size), height: round(f.H * px), anchorY: round((f.H + f.lo) * px), frames: framesOf(r), cols: f.cols, fw: f.fw, fh: f.fh, opacity: Math.round(f.opacity * 100) / 100, pre: r.pre ?? 0, post: r.post ?? 0, ...(r.loop ? { loop: r.loop } : {}) };
    const meta = await sharp(png).metadata();
    await sharp({ create: { width: meta.width, height: meta.height, channels: 3, background: '#4a5a3c' } }).composite([{ input: png }]).png().toFile(join(REVIEW, `${id}.png`));
    console.log(id, `#${r.fx} ${cfg.short}`, `${f.fw}x${f.fh}`, `${(webp.length / 1024).toFixed(0)} kB`, '爆點', f.hit?.toFixed(2) ?? '循環', `${f.dur.toFixed(1)}s`, '藏掉貼地', f.hidden.length, f.odd?.length ? `警告：非 ShaderMaterial ${[...new Set(f.odd)]}` : '');
}
for (const [ref, ids] of refs) {
    const { effects } = await catalog(ref);
    const measure = [];
    for (const id of ids) {
        const r = { body: 15, tall: 70, ...FILMS[id] };
        const base = effects.find((e) => e.id === r.fx);
        if (!base) throw new Error(`${id} 在 ${ref.dir} 找不到 #${r.fx}`);
        const cfg = { ...NEUTRAL, ...base, seed: r.fx, repeat: false, loop: false, ...(r.colors ? { colors: r.colors } : {}), ...r.opts };
        const entry = { id, r, cfg };
        if (liveOnly && r.liveWidth && r.hit !== undefined && r.ground && !r.center) {
            await save(entry, { dur: cfg.duration / (cfg.rate * cfg.energy), hit: r.hit, W: r.liveWidth, hidden: [] });
        } else measure.push(entry);
    }
    if (measure.length) await withBrowser(ref, measure.map(({ cfg }) => cfg), async (page) => {
        for (const entry of measure) {
            const { cfg, r } = entry;
            const f = await page.evaluate(film, { cfg, r, isoScaleY: ISO_SCALE_Y, FRAMES: framesOf(r), MAX_SIDE, MARGIN, liveOnly });
            await save(entry, f);
        }
    });
}

if (!requested) {
    if (!liveOnly) for (const k of Object.keys(manifest)) if (!FILMS[k]) { delete manifest[k]; rmSync(join(OUT, `${k}.webp`), { force: true }); }
    for (const k of Object.keys(live)) if (!FILMS[k]) delete live[k];
}
writeArtifact(LIVE, `{\n${Object.entries(live).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
if (liveOnly) process.exit(0);
const lines = Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `    "${k}": ${JSON.stringify(v)}`);
writeArtifact(MANIFEST, `/**
 * 奧義連續圖的清單（零件 kind 'film'）。由 tools/assets/vfx-film/bake.mjs 產生，不手改；配方在同資料夾的 recipes.mjs。
 * width／height／anchorY：世界像素外框與地面中心；frames／cols／fw／fh：影格排法；
 * opacity：平均不透明度；pre／post：命中前後各播幾秒；loop：循環一圈幾秒（身上的狀態，有它就不看 pre／post）。
 */
export const VFX_FILMS = {\n${lines.join(',\n')}\n} as const;

export type VFXFilmId = keyof typeof VFX_FILMS;
`);
