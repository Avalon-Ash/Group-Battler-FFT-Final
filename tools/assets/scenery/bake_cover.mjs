/**
 * 地被（草、花、蕨、灌木、仙人掌、菌、苔）：用 TreeGen 產真的植物，從遊戲鏡頭的角度拍下來，貼成正對鏡頭的卡片。
 *   node tools/assets/scenery/bake_cover.mjs
 * 產出：public/assets/cover3d/cover.glb（每種植物一個節點，圖集嵌在裡面）。石頭、冰晶、枯枝這幾種實體模型從原本的 cover.glb 原樣搬過來
 * （來源 tools/assets/bake_ground_cover.py，Quaternius CC0）；它們只用圖集裡一個白點。
 * 卡片：鏡頭角度固定（ELEVATION），所以卡面垂直視線、底邊站在植株腳下；同一種拍兩個方向，一叢兩三株前後錯開。
 */
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, bleed, openTreeGen, writeGlb } from './treegen.mjs';

const FILE = join(ROOT, 'public/assets/cover3d/cover.glb');
const TILE = 144, COLS = 8, ROWS = 8, ELEVATION = Math.PI / 6, SHOTS = 2; // ELEVATION＝constants/render3d.ts 的 R3D_SPACE.ELEVATION_RAD
const KEEP = ['pebble_a', 'twig', 'stone_flat', 'stone_round', 'crystal', 'crystal_bud'];
/** 名稱 → [TreeGen 的品名, 一叢幾株, 其他參數] */
const PLANTS = {
    // 森林
    meadow: ['Wood Meadow-Grass', 3], fescue: ['Tufted Hairgrass', 2], daisy: ['Oxeye Daisy', 2], bluebell: ['English Bluebell', 3], poppy: ['Common Poppy', 2], swordfern: ['Western Sword Fern', 1], ladyfern: ['Lady Fern', 1], agaric: ['Fly Agaric', 2], clover: ['White Clover', 3], bilberry: ['Bilberry', 1],
    // 沙漠
    ricegrass: ['Indian Ricegrass', 2], feathergrass: ['Mexican Feather Grass', 2], sagebrush: ['Big Sagebrush', 1], pricklypear: ['Bunny Ears Cactus', 1], barrel: ['Golden Barrel Cactus', 1], agave: ['Blue Agave', 1], brittlebush: ['Brittlebush', 1],
    // 冰原
    cottongrass: ['Cotton Grass', 2], bluefescue: ['Blue Fescue', 2], heather: ['Winter Heath', 1], avens: ['Edelweiss', 3], lichen: ['Reindeer Lichen', 2],
    // 熔岩
    bloodgrass: ['Japanese Blood Grass', 2], fireweed: ['Fireweed', 2], charbrush: ['Creosote Bush', 1],
    // 虛空
    coralfungus: ['Violet Coral Fungus', 2], deceiver: ['Amethyst Deceiver', 3], paintedfern: ['Japanese Painted Fern', 1], muhly: ['Pink Muhly', 2],
};

async function shoot({ tgUrl, species, seeds, TILE, ELEVATION, extra }) {
    const T = await import('three'), tg = await import(tgUrl);
    const renderer = window.__cover ??= new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(TILE * 3, TILE * 3, false); renderer.setClearColor(0, 0); renderer.toneMapping = T.NoToneMapping;
    const right = new T.Vector3(1, 0, 0), up = new T.Vector3(0, Math.cos(ELEVATION), -Math.sin(ELEVATION)), back = new T.Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION)), out = [];
    for (const { seed, yaw } of seeds) {
        const plant = tg.createTree({ species, seed, resolution: 512, ...extra }); plant.rotation.y = yaw; plant.updateMatrixWorld(true);
        const scene = new T.Scene(); scene.add(plant, new T.HemisphereLight(0xffffff, 0xb8b0a0, 2.4)); const sun = new T.DirectionalLight(0xfff6e0, 2.6); sun.position.set(-0.55, 0.72, 0.42); scene.add(sun);
        const v = new T.Vector3(), xs = [], ys = [];
        plant.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 6000))) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); xs.push(v.dot(right)); ys.push(v.dot(up)); } });
        xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); const q = (a, t) => a[Math.floor((a.length - 1) * t)] , hw = Math.max(Math.abs(q(xs, 0.004)), Math.abs(q(xs, 0.996))) * 1.05 + 1e-3, lo = q(ys, 0.004), hi = q(ys, 0.998), pad = (hi - lo) * 0.04;
        let w = hw, y0 = lo - pad, y1 = hi + pad; const cam = new T.OrthographicCamera(-w, w, y1, y0, 0.01, 200); cam.position.copy(back).multiplyScalar(80); cam.up.copy(up); cam.lookAt(0, 0, 0);
        const snap = () => { cam.left = -w; cam.right = w; cam.top = y1; cam.bottom = y0; cam.updateProjectionMatrix(); renderer.render(scene, cam); };
        // 頂點範圍含葉卡的透明邊：先拍一張，照看得到的像素收框再拍
        snap(); const S = TILE * 3, probe = document.createElement('canvas'); probe.width = probe.height = S; const g = probe.getContext('2d', { willReadFrequently: true }); g.drawImage(renderer.domElement, 0, 0); const px = g.getImageData(0, 0, S, S).data; let x0 = S, x1 = 0, r0 = S, r1 = 0;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (px[(y * S + x) * 4 + 3] > 100) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); r0 = Math.min(r0, y); r1 = Math.max(r1, y); }
        const span = y1 - y0, top = y1; w *= Math.max(Math.abs(x0 / S * 2 - 1), Math.abs(x1 / S * 2 - 1)) * 1.04; y1 = top - span * (r0 / S - 0.015); y0 = Math.min(top - span * (r1 / S + 0.015), 0); snap();
        out.push({ png: renderer.domElement.toDataURL('image/png'), hw: w, y0, y1 }); plant.dispose?.();
    }
    return out;
}

/** 舊 glb 裡留用的實體模型：位置、法線、頂點色照搬 */
function keptModels() {
    const b = readFileSync(FILE), n = b.readUInt32LE(12), doc = JSON.parse(b.subarray(20, 20 + n)), base = 28 + n, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    const read = (k) => { const a = doc.accessors[k], v = doc.bufferViews[a.bufferView], w = SIZE[a.type], at = base + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float32Array(a.count * w), bytes = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], stride = v.byteStride ?? w * bytes; for (let i = 0; i < a.count; i++) for (let e = 0; e < w; e++) { const o = at + i * stride + e * bytes; out[i * w + e] = a.componentType === 5126 ? b.readFloatLE(o) : (a.componentType === 5125 ? b.readUInt32LE(o) : a.componentType === 5123 ? b.readUInt16LE(o) : b.readUInt8(o)) / (a.normalized ? 2 ** (8 * bytes) - 1 : 1); } return { data: out, size: w }; };
    return KEEP.map((name) => {
        const p = doc.meshes[doc.nodes.find((x) => x.name === name).mesh].primitives[0], idx = p.indices === undefined ? null : read(p.indices).data, take = ({ data, size }) => { if (!idx) return data; const o = new Float32Array(idx.length * size); idx.forEach((v, i) => { for (let e = 0; e < size; e++) o[i * size + e] = data[v * size + e]; }); return o; };
        const position = take(read(p.attributes.POSITION)), color = read(p.attributes.COLOR_0), c = take(color), rgba = new Float32Array(position.length / 3 * 4).fill(1); for (let i = 0; i < position.length / 3; i++) for (let e = 0; e < 3; e++) rgba[i * 4 + e] = c[i * color.size + e];
        const uv = new Float32Array(position.length / 3 * 2); for (let i = 0; i < uv.length; i += 2) { uv[i] = (COLS - 0.5) / COLS; uv[i + 1] = (ROWS - 0.5) / ROWS; }
        return { name, attributes: { POSITION: { data: position, size: 3 }, NORMAL: { data: take(read(p.attributes.NORMAL)), size: 3 }, TEXCOORD_0: { data: uv, size: 2 }, COLOR_0: { data: rgba, size: 4 } } };
    });
}

const solids = keptModels(), tg = await openTreeGen(), layers = [], meshes = [], names = Object.keys(PLANTS);
if (names.length * SHOTS >= COLS * ROWS) throw new Error('圖集放不下（最後一格要留白）');
const sin = Math.sin(ELEVATION), cos = Math.cos(ELEVATION);
for (const [k, name] of names.entries()) {
    const [species, count, extra] = PLANTS[name], shots = await tg.run(shoot, { species, seeds: Array.from({ length: SHOTS }, (_, i) => ({ seed: 7 + i * 31, yaw: i * 1.9 })), TILE, ELEVATION, extra: extra ?? {} });
    const pos = [], uv = [];
    for (const [i, s] of shots.entries()) { const cell = k * SHOTS + i, { data, info } = await sharp(Buffer.from(s.png.split(',')[1], 'base64')).resize(TILE, TILE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true }); layers.push({ input: await sharp(bleed(data), { raw: info }).png().toBuffer(), left: (cell % COLS) * TILE, top: Math.floor(cell / COLS) * TILE }); }
    let deep = 0;
    for (let c = 0; c < count; c++) {
        const s = shots[c % SHOTS], cell = k * SHOTS + (c % SHOTS), grow = [1, 0.82, 0.68][c], ox = [0, 0.75, -0.7][c] * s.hw * (count > 1 ? 1 : 0), oz = [0, 0.4, 0.55][c] * s.hw, flip = c === 1;
        // 往鏡頭推，讓垂到腳點以下的葉子不會埋進地裡（正交鏡頭，推了看起來位置不變）
        const push = -s.y0 * grow * cos / sin, at = (x, y) => [ox + x * s.hw * grow, y * grow * cos + push * sin, oz - y * grow * sin + push * cos], q = [at(-1, s.y0), at(1, s.y0), at(1, s.y1), at(-1, s.y1)], u0 = (cell % COLS + 0.01) / COLS, u1 = (cell % COLS + 0.99) / COLS, v0 = (Math.floor(cell / COLS) + 0.01) / ROWS, v1 = (Math.floor(cell / COLS) + 0.99) / ROWS, t = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]].map(([a, b]) => [flip ? u0 + u1 - a : a, b]);
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(...t[i]); deep = Math.max(deep, Math.abs(q[i][2]), Math.abs(q[i][0])); }
    }
    // 引擎會依外框置中：補一個看不見的點，讓外框以腳點為中心
    const wide = deep; for (const [x, z] of [[-wide, -deep], [wide, deep]]) for (let i = 0; i < 3; i++) { pos.push(x, 0, z); uv.push(0.999, 0.999); }
    const n = pos.length / 3, normal = new Float32Array(n * 3); for (let i = 0; i < n; i++) normal[i * 3 + 1] = 1;
    meshes.push({ name, attributes: { POSITION: { data: new Float32Array(pos), size: 3 }, NORMAL: { data: normal, size: 3 }, TEXCOORD_0: { data: new Float32Array(uv), size: 2 }, COLOR_0: { data: new Float32Array(n * 4).fill(1), size: 4 } } });
    process.stdout.write(`${name} `);
}
layers.push({ input: { create: { width: TILE, height: TILE, channels: 4, background: '#ffffff' } }, left: (COLS - 1) * TILE, top: (ROWS - 1) * TILE });
const atlas = await sharp({ create: { width: TILE * COLS, height: TILE * ROWS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toBuffer(), webp = await sharp(atlas).webp({ quality: 84, alphaQuality: 90, exact: true }).toBuffer();
writeFileSync(FILE, writeGlb([...meshes, ...solids], webp)); writeFileSync(join(ROOT, 'tools/ui-e2e/out/cover_atlas.png'), await sharp(atlas).flatten({ background: '#5a6a80' }).png().toBuffer());
console.log(`\ncover.glb ${(readFileSync(FILE).length / 1024).toFixed(0)} kB，圖集 ${(webp.length / 1024).toFixed(0)} kB`);
await tg.close(); process.exit(0);
