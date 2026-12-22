/**
 * 用 ProcThreeTree（TreeGen，MIT，SamG-Coder；本機 C:/Git/ProcThreeTree，可用 TREEGEN_DIR 改）產樹，烘成遊戲用的輕量樹。
 *   node tools/assets/scenery/bake_trees.mjs [名稱,…]     不寫＝全部（只烘一部分時，圖集裡其他樹的格子沿用上次的）
 * 做法：枝幹取它的低面數版；葉子依位置分成幾百簇，每簇用主成分找出平面，貼一對交叉的卡片；
 *       卡片的圖是把那棵樹真的葉簇正面拍下來（帶透明度），四種輪流用。
 * 產出：public/assets/obstacles3d/sc_<名稱>.glb（POSITION、COLOR_0 線性、_LEAF＝圖集座標與積雪，不是葉子的頂點是 -1）、
 *       public/assets/obstacles3d/leaves.webp（全部樹共用一張圖集）。
 */
import sharp from 'sharp';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, bleed, openTreeGen, writeGlb } from './treegen.mjs';

const OUT = join(ROOT, 'public/assets/obstacles3d');
const TILE = 192, PER = 4, ROWS = 10;
/**
 * clusters＝葉簇數；size＝卡片放大；light／dark＝受光、背光的乘色；snow＝朝上的簇蓋雪；bark＝枝幹三角形上限；calm＝針葉樹：葉簇細長、彼此明暗差小，看起來是一層層枝條不是一團團；row＝同一棵排成一列 [左右（樹寬的 0.62 倍為一格）, 大小, 轉向]，給連接件用。
 * 其餘欄位原樣交給 TreeGen 的 createTree。順序＝圖集第幾列，不要改動既有的順序。
 */
const TREES = {
    oak: { tg: { species: 'English Oak', seed: 334, height: 10, leaf: '#5f9a35', tips: '#b9dc55' }, clusters: 330, size: 1.35, light: '#fffbd8', dark: '#4d7a72', bark: 1500 },
    birch: { tg: { species: 'Himalayan Birch', seed: 42, height: 12, leaf: '#7fb23c', tips: '#d8e86a' }, clusters: 260, size: 1.35, light: '#fffbd8', dark: '#5a8574', bark: 1300 },
    spruce: { tg: { species: 'Norway Spruce', seed: 2203, height: 12, leaf: '#3f7a48', tips: '#8fbf6a' }, calm: true, clusters: 620, size: 1.05, light: '#fffbe4', dark: '#4a7a80', bark: 1200 },
    maple: { tg: { species: 'Japanese Maple', seed: 11, height: 8, leaf: '#d8662a', tips: '#ffc04a' }, clusters: 300, size: 1.3, light: '#fff2d0', dark: '#8a4a58', bark: 1500 },
    pine: { tg: { species: 'Scots Pine', seed: 98, height: 12, leaf: '#4f8a4a', tips: '#a9cc6a' }, calm: true, clusters: 420, size: 1.1, light: '#fffbe0', dark: '#4c7a7c', bark: 1300 },
    acacia: { tg: { species: 'Flat-top Acacia', seed: 7, height: 7, leaf: '#8a9a45', tips: '#cfcf72' }, clusters: 260, size: 1.3, light: '#fff0c8', dark: '#6a6a58', bark: 1500 },
    snowspruce: { tg: { species: 'Norway Spruce', seed: 98, height: 11, leaf: '#3a6a72', tips: '#7fb0b8' }, calm: true, clusters: 600, size: 1.05, light: '#e8f6ff', dark: '#46688c', bark: 1200, snow: true },
    voidtree: { tg: { species: 'Japanese Maple', seed: 5, height: 8, leaf: '#8a4ad0', tips: '#ff9ae8' }, clusters: 280, size: 1.3, light: '#ffe8ff', dark: '#4a3a9a', bark: 1500 },
    embertree: { tg: { species: 'Japanese Maple', seed: 21, height: 8, leaf: '#c83a14', tips: '#ffb03a' }, clusters: 240, size: 1.3, light: '#ffe0b0', dark: '#5a2030', bark: 1500 },
    link_hedge: { tg: { species: 'Common Box', seed: 5, height: 2, leaf: '#5f9a35', tips: '#b9dc55' }, clusters: 90, size: 1.4, light: '#fffbd8', dark: '#4d7a72', bark: 200, row: [[-1.5, 0.82, 0.6], [-0.5, 1, 2.1], [0.5, 0.88, 3.9], [1.5, 0.95, 5.2]] },
};

/** 在頁面裡：產樹、分簇、拍葉簇、組出頂點 */
async function build({ tgUrl, recipe, TILE, PER, ROWS, row }) {
    const T = await import('three'), tg = await import(tgUrl);
    const tree = tg.createTree({ resolution: 512, ...recipe.tg }); tree.updateMatrixWorld(true);
    const find = (root, name) => { let m = null; root.traverse((o) => { if (o.isMesh && o.name === name) m = o; }); return m; };
    const lin = (hex) => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
    const leaf = find(tree, 'leaf'), g = leaf.geometry.index ? leaf.geometry.toNonIndexed() : leaf.geometry, P = g.attributes.position.array, n = P.length / 9;
    const cen = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) cen[i * 3 + k] = (P[i * 9 + k] + P[i * 9 + 3 + k] + P[i * 9 + 6 + k]) / 3;
    let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    // 分簇：k-means（種子用取樣點）
    const K = recipe.clusters, C = new Float32Array(K * 3), step = Math.max(1, Math.floor(n / 12000)), own = new Int32Array(n).fill(-1);
    for (let c = 0; c < K; c++) { const i = Math.floor(rnd() * n) * 3; C.set(cen.subarray(i, i + 3), c * 3); }
    const near = (x, y, z) => { let b = 0, bd = Infinity; for (let c = 0; c < K; c++) { const d = (C[c * 3] - x) ** 2 + (C[c * 3 + 1] - y) ** 2 + (C[c * 3 + 2] - z) ** 2; if (d < bd) { bd = d; b = c; } } return b; };
    for (let it = 0; it < 7; it++) { const sum = new Float64Array(K * 4); for (let i = 0; i < n; i += step) { const c = near(cen[i * 3], cen[i * 3 + 1], cen[i * 3 + 2]); for (let k = 0; k < 3; k++) sum[c * 4 + k] += cen[i * 3 + k]; sum[c * 4 + 3]++; } for (let c = 0; c < K; c++) if (sum[c * 4 + 3]) for (let k = 0; k < 3; k++) C[c * 3 + k] = sum[c * 4 + k] / sum[c * 4 + 3]; }
    const members = Array.from({ length: K }, () => []); for (let i = 0; i < n; i++) { own[i] = near(cen[i * 3], cen[i * 3 + 1], cen[i * 3 + 2]); members[own[i]].push(i); }
    // 每簇的主軸（冪次法）與範圍
    const box = new T.Box3().setFromBufferAttribute(g.attributes.position), mid = box.getCenter(new T.Vector3()), ext = box.getSize(new T.Vector3());
    const clusters = [];
    for (let c = 0; c < K; c++) {
        const ids = members[c]; if (ids.length < 6) continue;
        const o = new T.Vector3(C[c * 3], C[c * 3 + 1], C[c * 3 + 2]), m = [0, 0, 0, 0, 0, 0];
        for (const i of ids) { const x = cen[i * 3] - o.x, y = cen[i * 3 + 1] - o.y, z = cen[i * 3 + 2] - o.z; m[0] += x * x; m[1] += x * y; m[2] += x * z; m[3] += y * y; m[4] += y * z; m[5] += z * z; }
        const mul = (v) => new T.Vector3(m[0] * v.x + m[1] * v.y + m[2] * v.z, m[1] * v.x + m[3] * v.y + m[4] * v.z, m[2] * v.x + m[4] * v.y + m[5] * v.z);
        const a1 = new T.Vector3(o.x - mid.x + 0.01, 0.2, o.z - mid.z + 0.02).normalize(); for (let k = 0; k < 24; k++) a1.copy(mul(a1)).normalize();
        const a2 = new T.Vector3(0.3, 1, 0.2).cross(a1).normalize(); for (let k = 0; k < 24; k++) { a2.copy(mul(a2)); a2.addScaledVector(a1, -a2.dot(a1)).normalize(); }
        // 主軸朝外、第二軸盡量朝上：同一張圖貼出來方向一致
        if (a1.dot(new T.Vector3(o.x - mid.x, 0.0, o.z - mid.z)) < 0) a1.negate(); const a3 = new T.Vector3().crossVectors(a1, a2); if (a3.y < 0) { a3.negate(); a2.negate(); }
        const span = (a) => { const d = ids.map((i) => Math.abs((cen[i * 3] - o.x) * a.x + (cen[i * 3 + 1] - o.y) * a.y + (cen[i * 3 + 2] - o.z) * a.z)).sort((x, y) => x - y); return d[Math.floor(d.length * 0.93)] * 1.15 + 0.02; };
        clusters.push({ o, a1, a2, a3, h1: span(a1), h2: span(a2), h3: span(a3), ids });
    }
    // 拍四簇當圖：挑葉子多、大小接近中位數的
    const slim = (c) => (recipe.calm ? Math.abs(c.h2 / c.h1 - 0.45) * 1.5 : 0), med = clusters.map((c) => c.h1).sort((a, b) => a - b)[clusters.length >> 1], picks = [...clusters].sort((a, b) => Math.abs(a.h1 / med - 1.15) + slim(a) - Math.abs(b.h1 / med - 1.15) - slim(b) - (a.ids.length - b.ids.length) * 0.002).slice(0, 24).filter((_, i) => i % 6 === 0).slice(0, PER);
    const renderer = window.__tg ??= new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(TILE * 2, TILE * 2, false); renderer.setClearColor(0, 0);
    const twig = find(tree, 'bark'), bg = twig.geometry.index ? twig.geometry.toNonIndexed() : twig.geometry, BP = bg.attributes.position.array;
    const sub = (geo, ids) => { const out = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) { const a = geo.attributes[k]; if (!a) continue; const w = a.itemSize, d = new Float32Array(ids.length * 3 * w); ids.forEach((t, j) => { for (let q = 0; q < 3; q++) for (let e = 0; e < w; e++) d[(j * 3 + q) * w + e] = a.getComponent(t * 3 + q, e); }); out.setAttribute(k, new T.BufferAttribute(d, w)); } return out; };
    const shade = (map, cut) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: map }, lamp: { value: new T.Vector3() } }, vertexColors: true, vertexShader: 'varying vec2 u; varying vec3 c, n; void main(){ u=uv; c=color; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D map; uniform vec3 lamp; varying vec2 u; varying vec3 c, n; void main(){ vec4 t=texture2D(map,u); if(t.a<${cut}) discard; float l=.62+.38*abs(dot(normalize(n),lamp)); gl_FragColor=vec4(pow(min(t.rgb*c*l*2.3,vec3(1.)),vec3(1./2.2)),1.); }` });
    const leafMat = shade(leaf.material.map, '.4'), twigMat = shade(twig.material.map, '-1.'); const tiles = [];
    for (const p of picks) {
        const scene = new T.Scene(), R = Math.max(p.h1, p.h2) * 1.06; leafMat.uniforms.lamp.value = twigMat.uniforms.lamp.value = p.a3.clone().addScaledVector(p.a2, 0.4).normalize();
        scene.add(new T.Mesh(sub(g, p.ids), leafMat)); const near2 = []; for (let i = 0; i < BP.length / 9; i++) { const v = new T.Vector3(BP[i * 9] - p.o.x, BP[i * 9 + 1] - p.o.y, BP[i * 9 + 2] - p.o.z); if (Math.abs(v.dot(p.a1)) < p.h1 * 0.95 && Math.abs(v.dot(p.a2)) < p.h2 * 0.95 && Math.abs(v.dot(p.a3)) < p.h3 * 1.3) near2.push(i); } const thick = near2.filter((t) => { const e = (a, b) => Math.hypot(BP[t * 9 + a * 3] - BP[t * 9 + b * 3], BP[t * 9 + a * 3 + 1] - BP[t * 9 + b * 3 + 1], BP[t * 9 + a * 3 + 2] - BP[t * 9 + b * 3 + 2]); return Math.min(e(0, 1), e(1, 2), e(2, 0)) < p.h1 * 0.03; }); near2.length = 0; near2.push(...thick); if (near2.length) scene.add(new T.Mesh(sub(bg, near2), twigMat));
        const cam = new T.OrthographicCamera(-p.h1 * 1.28, p.h1 * 1.28, p.h2 * 1.28, -p.h2 * 1.28, 0.01, 100); cam.position.copy(p.o).addScaledVector(p.a3, 20); cam.up.copy(p.a2); cam.lookAt(p.o); renderer.render(scene, cam);
        void R; tiles.push(renderer.domElement.toDataURL('image/png'));
    }
    // 枝幹：低面數版；還太多就只留粗的
    let wood = null; for (const f of [0.08, 0.04, 0.02, 0.01, 0.005]) { const m = find(tg.createMeshLOD(tree, f), 'bark'); if (!m) break; wood = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; if (wood.attributes.position.count / 3 <= recipe.bark) break; }
    const pos = [], col = [], uv = []; const WP = wood.attributes.position, WN = wood.attributes.normal, WC = wood.attributes.color; const size = (t) => { const a = new T.Vector3().fromBufferAttribute(WP, t * 3), b = new T.Vector3().fromBufferAttribute(WP, t * 3 + 1), c = new T.Vector3().fromBufferAttribute(WP, t * 3 + 2); return b.sub(a).cross(c.sub(a)).length(); };
    const ids = Array.from({ length: WP.count / 3 }, (_, i) => i).sort((a, b) => size(b) - size(a)).slice(0, recipe.bark);
    const img = twig.material.map.image, avg = [0, 0, 0]; if (img.data) { for (let i = 0; i < img.data.length; i += 4) for (let k = 0; k < 3; k++) avg[k] += (img.data[i + k] / 255) ** 2.2; for (let k = 0; k < 3; k++) avg[k] /= img.data.length / 4; } else avg.fill(0.25);
    for (const t of ids) for (let q = 0; q < 3; q++) { const i = t * 3 + q, l = 0.62 + 0.38 * WN.getY(i) + 0.25 * WN.getX(i) * -0.6; pos.push(WP.getX(i), WP.getY(i), WP.getZ(i)); for (let k = 0; k < 3; k++) col.push(Math.min(1, avg[k] * (WC ? WC.getComponent(i, k) : 1) * l * 1.5)); uv.push(-1, -1, 0); }
    // 葉卡：主平面一張、立起來一張。顏色＝這一簇在樹冠裡的受光：越外面、越上面越亮
    const light = lin(recipe.light), dark = lin(recipe.dark), snow = [0.86, 0.93, 1.0];
    clusters.forEach((c, i) => {
        const rel = c.o.clone().sub(mid), out = Math.min(1, Math.hypot(rel.x / ext.x, rel.y / ext.y, rel.z / ext.z) * 2.1), up = (c.o.y - box.min.y) / ext.y, dir = rel.clone().normalize();
        const l = Math.min(1, Math.max(0, 0.05 + 0.45 * up + 0.35 * out + 0.28 * dir.y + 0.12 * -dir.x + (rnd() - 0.5) * (recipe.calm ? 0.05 : 0.18))), tile = Math.floor(rnd() * PER), jit = recipe.calm ? 0.97 + rnd() * 0.06 : 0.92 + rnd() * 0.16;
        const card = (ax, ay, hx, hy, flip, gain) => {
            const at = (x, y) => c.o.clone().addScaledVector(ax, x * hx * recipe.size * 1.12).addScaledVector(ay, y * hy * recipe.size * 1.12), v = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], tuv = [[0, 1], [1, 1], [1, 0], [0, 0]];
            const face = new T.Vector3().crossVectors(ax, ay).y >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
            for (const order of [face, [face[0], face[2], face[1], face[3], face[5], face[4]]]) for (const k of order) {
                pos.push(v[k].x, v[k].y, v[k].z); const u = flip ? 1 - tuv[k][0] : tuv[k][0], sn = recipe.snow ? Math.max(0, Math.min(1, (l - 0.42) * 2.2)) : 0;
                for (let e = 0; e < 3; e++) { const b = (dark[e] + (light[e] - dark[e]) * l) * jit * gain; col.push(Math.min(1, b + (snow[e] * 1.0 - b) * sn)); }
                uv.push((tile + 0.02 + u * 0.96) / PER, (row + 0.02 + tuv[k][1] * 0.96) / ROWS, sn);
            }
        };
        card(c.a1, c.a2, c.h1, Math.max(c.h2, c.h1 * (recipe.calm ? 0.4 : 0.55)), rnd() < 0.5, 1); card(c.a1, c.a3, c.h1, Math.max(c.h3, c.h1 * (recipe.calm ? 0.32 : 0.5)), rnd() < 0.5, 0.9);
    });
    return { pos, col, uv, tiles, wood: ids.length, cards: clusters.length * 2 };
}

const tg = await openTreeGen();
/** 把同一棵排成一列（就地改 r 的頂點）：連接件用 */
function lineUp(r, row) {
    const { pos, col, uv } = r, wide = pos.reduce((m, v, i) => (i % 3 === 0 ? Math.max(m, Math.abs(v)) : m), 0) * 2 * 0.62; r.pos = []; r.col = []; r.uv = [];
    for (const [at, size, turn] of row) { const c = Math.cos(turn) * size, d = Math.sin(turn) * size; for (let i = 0; i < pos.length; i += 3) r.pos.push(pos[i] * c + pos[i + 2] * d + at * wide, pos[i + 1] * size, pos[i + 2] * c - pos[i] * d); r.col.push(...col); r.uv.push(...uv); }
}

const names = Object.keys(TREES), want = process.argv[2]?.split(',') ?? names, atlasFile = join(OUT, 'leaves.webp'), layers = [];
if (existsSync(atlasFile)) { const old = sharp(atlasFile), meta = await old.metadata(); if (meta.width === TILE * PER && meta.height === TILE * ROWS) for (const n of names) if (!want.includes(n)) layers.push({ input: await sharp(atlasFile).extract({ left: 0, top: names.indexOf(n) * TILE, width: TILE * PER, height: TILE }).png().toBuffer(), left: 0, top: names.indexOf(n) * TILE }); }
for (const name of want) {
    const row = names.indexOf(name), r = await tg.run(build, { recipe: TREES[name], TILE, PER, ROWS, row });
    if (TREES[name].row) lineUp(r, TREES[name].row);
    const count = r.pos.length / 3, pos = new Float32Array(r.pos), low = pos.reduce((m, v, i) => (i % 3 === 1 && v < m ? v : m), Infinity); for (let i = 1; i < pos.length; i += 3) pos[i] -= Math.max(low, -0.15);
    const col = new Uint16Array(count * 4), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { col[i * 4 + k] = Math.round(Math.min(1, Math.max(0, r.col[i * 3 + k])) * 65535); min[k] = Math.min(min[k], pos[i * 3 + k]); max[k] = Math.max(max[k], pos[i * 3 + k]); } for (let i = 3; i < col.length; i += 4) col[i] = 65535;
    const glb = writeGlb([{ name, attributes: { POSITION: { data: pos, size: 3 }, COLOR_0: { data: col, size: 4, normalized: true }, _LEAF: { data: new Float32Array(r.uv), size: 3 } } }]);
    writeFileSync(join(OUT, `sc_${name}.glb`), glb);
    for (let i = 0; i < PER; i++) {
        const { data, info } = await sharp(Buffer.from((r.tiles[i] ?? r.tiles[0]).split(',')[1], 'base64')).resize(TILE, TILE, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true }); bleed(data);
        layers.push({ input: await sharp(data, { raw: info }).png().toBuffer(), left: i * TILE, top: row * TILE });
    }
    console.log(name, `枝幹 ${r.wood}、葉卡 ${r.cards}、共 ${count / 3} 三角形`, `${(glb.length / 1024).toFixed(0)} kB`, 'h', (max[1] - min[1]).toFixed(1), 'w', (max[0] - min[0]).toFixed(1));
}
await sharp({ create: { width: TILE * PER, height: TILE * ROWS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toBuffer().then((b) => sharp(b).webp({ quality: 82, alphaQuality: 90, exact: true }).toFile(atlasFile));
console.log('leaves.webp', `${(readFileSync(atlasFile).length / 1024).toFixed(0)} kB`);
await tg.close(); process.exit(0);
