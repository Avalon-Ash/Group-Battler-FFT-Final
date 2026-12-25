// 單位的細節層級：
// 1. 從遊戲用的單位檔減出手機版（public/assets/units3d/lite/）：只減三角形，骨架、動作、圖集、材質分區都不動。
// 2. 在兩種檔裡各附上幾級更粗的索引（mesh.extras.lods，頂點共用），引擎照螢幕上的大小挑（UnitLod、ADR 0080）。原本的資料一個位元組都不動，附在檔尾。
// 重做單位（pack.mjs）之後要重跑。用法（repo 根目錄）：node tools/assets/units/lite.mjs
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const DIR = 'public/assets/units3d', OUT = join(DIR, 'lite');
/** 手機版一隻的三角形上限；附在檔裡的各級（比檔裡最細的還多的不附） */
const LITE_TRIANGLES = 4500;
const LEVELS = [8000, 4500, 3000, 2000];
/** 減面時除了形狀還要守住的屬性與份量：法線（明暗）、貼圖座標（畫上去的臉與衣紋）、頂點色（材質分區） */
const KEEP = [['NORMAL', 3, 0.5], ['TEXCOORD_0', 2, 1], ['COLOR_0', 3, 0.5]];
/** 允許的誤差（模型大小的比例，含上面的屬性）：先到三角形上限就停 */
const MAX_ERROR = 0.2;

const EXT = 'EXT_meshopt_compression';
const HEADER = 12, CHUNK_HEADER = 8, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942, UINT16 = 5123, INDEX_BYTES = 2;

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function simplify(prim, target) {
    const position = prim.getAttribute('POSITION'), n = position.getCount(), index = prim.getIndices();
    const xyz = new Float32Array(n * 3), stride = KEEP.reduce((s, [, k]) => s + k, 0), extra = new Float32Array(n * stride), el = [];
    for (let i = 0; i < n; i++) {
        xyz.set(position.getElement(i, el).slice(0, 3), i * 3);
        let o = i * stride;
        for (const [name, k] of KEEP) { const a = prim.getAttribute(name); const v = a ? a.getElement(i, el) : []; for (let c = 0; c < k; c++) extra[o++] = v[c] ?? 0; }
    }
    const [indices, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index.getArray()), xyz, 3, extra, stride, KEEP.flatMap(([, k, w]) => Array(k).fill(w)), null, target * 3, MAX_ERROR);
    return { indices, error };
}

const onlyPrimitive = (doc, file) => {
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
    if (prims.length !== 1) throw new Error(`${file}: ${prims.length} primitives, expected 1`);
    return prims[0];
};

/** 三角形的次序排成顯示卡頂點快取好用的（頂點編號不變） */
function cacheOrder(indices) {
    const out = new Uint32Array(indices), [remap] = MeshoptEncoder.reorderMesh(out, true, false), back = new Uint32Array(remap.length);
    remap.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; });
    return out.map((v) => back[v]);
}

const pad4 = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);

/** 拆開 glb：JSON 與二進位塊；先前附的索引（一律在最後面）拿掉 */
function readGlb(path) {
    const file = readFileSync(path), length = file.readUInt32LE(HEADER);
    const json = JSON.parse(file.subarray(HEADER + CHUNK_HEADER, HEADER + CHUNK_HEADER + length).toString('utf8'));
    let bin = file.subarray(HEADER + CHUNK_HEADER * 2 + length);
    bin = bin.subarray(0, json.buffers[0].byteLength);
    const old = json.meshes[0].extras?.lods;
    if (old) {
        const first = json.accessors[old[0].accessor].bufferView, view = json.bufferViews[first];
        json.buffers[1].byteLength = view.byteOffset;
        json.buffers[0].byteLength = view.extensions[EXT].byteOffset;
        json.accessors.length = old[0].accessor;
        json.bufferViews.length = first;
        delete json.meshes[0].extras;
        bin = bin.subarray(0, json.buffers[0].byteLength);
    }
    return { json, bin };
}

function writeGlb(path, json, bin) {
    json.buffers[0].byteLength = bin.length;
    const text = pad4(Buffer.from(JSON.stringify(json)), 0x20), data = pad4(bin, 0), head = Buffer.alloc(HEADER + CHUNK_HEADER), mid = Buffer.alloc(CHUNK_HEADER);
    head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(HEADER + CHUNK_HEADER * 2 + text.length + data.length, 8);
    head.writeUInt32LE(text.length, HEADER); head.writeUInt32LE(JSON_CHUNK, HEADER + 4);
    mid.writeUInt32LE(data.length, 0); mid.writeUInt32LE(BIN_CHUNK, 4);
    writeFileSync(path, Buffer.concat([head, text, mid, data]));
}

/** 在檔尾附上各級索引：壓縮後放進二進位塊，JSON 只多幾個 accessor 與 mesh.extras.lods。誤差是和這個檔最細的那級比 */
async function appendLevels(path) {
    const { json, bin } = readGlb(path);
    writeGlb(path, json, bin);
    const prim = onlyPrimitive(await io.read(path), path), full = prim.getIndices().getCount() / 3;
    const fallback = json.buffers[1];
    if (!fallback?.extensions?.[EXT]?.fallback) throw new Error(`${path}: no meshopt fallback buffer`);
    let data = bin;
    const lods = [];
    for (const target of LEVELS.filter((t) => t < full)) {
        const { indices, error } = simplify(prim, target), packed = Buffer.from(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(new Uint16Array(cacheOrder(indices)).buffer), indices.length, INDEX_BYTES, 'TRIANGLES'));
        data = pad4(data, 0);
        fallback.byteLength = Math.ceil(fallback.byteLength / 4) * 4;
        const bytes = indices.length * INDEX_BYTES;
        json.bufferViews.push({ buffer: 1, byteOffset: fallback.byteLength, byteLength: bytes, extensions: { [EXT]: { buffer: 0, byteOffset: data.length, byteLength: packed.length, byteStride: INDEX_BYTES, mode: 'TRIANGLES', count: indices.length } } });
        json.accessors.push({ type: 'SCALAR', componentType: UINT16, count: indices.length, bufferView: json.bufferViews.length - 1 });
        lods.push({ accessor: json.accessors.length - 1, error: +error.toFixed(5) });
        fallback.byteLength += bytes;
        data = Buffer.concat([data, packed]);
    }
    json.meshes[0].extras = { lods };
    writeGlb(path, json, data);
    return `${full} → ${lods.map((l) => `${json.accessors[l.accessor].count / 3} (${l.error})`).join(', ')}, +${Math.round((data.length - bin.length) / 1024)} KB`;
}

mkdirSync(OUT, { recursive: true });
for (const file of readdirSync(DIR).filter((f) => /^skin_.*\.glb$/.test(f))) {
    const source = readGlb(join(DIR, file));
    writeGlb(join(DIR, file), source.json, source.bin);
    const doc = await io.read(join(DIR, file)), prim = onlyPrimitive(doc, file);
    prim.getIndices().setArray(new Uint16Array(simplify(prim, LITE_TRIANGLES).indices));
    // reorder 順便丟掉沒有三角形用到的頂點
    await doc.transform(prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    await io.write(join(OUT, file), doc);
    console.log(file, 'desktop', await appendLevels(join(DIR, file)), '| lite', await appendLevels(join(OUT, file)));
}
