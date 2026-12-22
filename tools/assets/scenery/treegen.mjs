/**
 * 樹（bake_trees.mjs）與地被（bake_cover.mjs）共用：開一個無頭瀏覽器頁，裡面可以直接 import TreeGen 與 three；以及寫 glb。
 * TreeGen＝ProcThreeTree（MIT，SamG-Coder），本機 C:/Git/ProcThreeTree，可用 TREEGEN_DIR 改。
 */
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const slash = (p) => p.replaceAll('\\', '/'), THREE = join(ROOT, 'node_modules/three/build/three.module.js');
const TG = `/@fs/${slash(process.env.TREEGEN_DIR ?? 'C:/Git/ProcThreeTree')}/src/index.js`;

/** run(函式, 參數)：在頁面裡跑，函式第一行用 import('three')、import(tgUrl)；tgUrl 自動帶進參數 */
export async function openTreeGen() {
    const server = await createServer({
        root: ROOT, configFile: false, logLevel: 'error', server: { port: 3391, host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } }, optimizeDeps: { noDiscovery: true, include: ['three'] },
        resolve: { alias: [{ find: /^three$/, replacement: THREE }, { find: /^three\/addons\//, replacement: slash(join(ROOT, 'node_modules/three/examples/jsm')) + '/' }] },
        plugins: [{ name: 'blank', configureServer(s) { s.middlewares.use((q, r, next) => (q.url === '/blank' ? (r.setHeader('content-type', 'text/html'), r.end('<!doctype html><body>')) : next())); } }],
    });
    await server.listen();
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage(); page.setDefaultTimeout(180000); page.on('pageerror', (e) => console.error('[page]', String(e).slice(0, 300)));
    await page.goto('http://127.0.0.1:3391/blank');
    return {
        // import('three') 在 evaluate 裡解析不到，換成檔案路徑
        run: (fn, arg) => page.evaluate(`(${fn.toString().replace("import('three')", `import('/@fs/${slash(THREE)}')`)})(${JSON.stringify({ tgUrl: TG, ...arg })})`),
        close: async () => { await browser.close(); await server.close(); },
    };
}

/**
 * 寫 glb。meshes：[{ name, attributes: { 名稱: { data: TypedArray, size, normalized? } } }]（非索引）；image：內嵌的 webp Buffer（可不給）
 */
export function writeGlb(meshes, image) {
    const views = [], parts = [], accessors = []; let off = 0;
    const add = (b, target) => { views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); parts.push(b); off += b.length; const pad = -off & 3; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } return views.length - 1; };
    const TYPE = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4' };
    const primitives = meshes.map(({ attributes }) => Object.fromEntries(Object.entries(attributes).map(([name, { data, size, normalized }]) => {
        const a = { bufferView: add(Buffer.from(data.buffer, data.byteOffset, data.byteLength), 34962), componentType: data instanceof Uint16Array ? 5123 : 5126, count: data.length / size, type: TYPE[size], ...(normalized ? { normalized } : {}) };
        if (name === 'POSITION') { a.min = Array(size).fill(Infinity); a.max = Array(size).fill(-Infinity); for (let i = 0; i < data.length; i++) { a.min[i % size] = Math.min(a.min[i % size], data[i]); a.max[i % size] = Math.max(a.max[i % size], data[i]); } }
        accessors.push(a); return [name, accessors.length - 1];
    })));
    const doc = { asset: { version: '2.0', generator: 'tools/assets/scenery (ProcThreeTree, MIT)' }, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })), meshes: primitives.map((attributes) => ({ primitives: [{ attributes, material: 0 }] })), accessors };
    doc.materials = [{ name: 'vertexColor', pbrMetallicRoughness: { metallicFactor: 0 } }];
    if (image) { const view = add(image); doc.images = [{ bufferView: view, mimeType: 'image/webp' }]; doc.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }]; doc.textures = [{ sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } }]; doc.extensionsUsed = doc.extensionsRequired = ['EXT_texture_webp']; Object.assign(doc.materials[0], { alphaMode: 'MASK', doubleSided: true }); doc.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 }; }
    doc.bufferViews = views; doc.buffers = [{ byteLength: off }];
    let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
    const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + off, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
    const bin = Buffer.alloc(8); bin.writeUInt32LE(off, 0); bin.write('BIN\0', 4);
    return Buffer.concat([head, json, bin, ...parts]);
}

/** 透明處的顏色填成不透明處的平均：縮小取樣時邊緣不會帶黑（就地改 RGBA） */
export function bleed(data) {
    const m = [0, 0, 0]; let w = 0;
    for (let k = 0; k < data.length; k += 4) if (data[k + 3] > 128) { for (let e = 0; e < 3; e++) m[e] += data[k + e]; w++; }
    for (let k = 0; k < data.length; k += 4) if (data[k + 3] < 100) for (let e = 0; e < 3; e++) data[k + e] = m[e] / Math.max(1, w);
    return data;
}
