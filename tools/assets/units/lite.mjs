// 從遊戲用的單位檔減出手機版（public/assets/units3d/lite/）：只減三角形，骨架、動作、圖集、材質分區都不動。
// 手機上單位只有四五十個像素高，原檔一隻約 1.7 萬個三角形、每幀要畫本體、陰影、剪影三次，是手機變慢的主因（docs/plans/phone-perf.md）。
// 重做單位（pack.mjs）之後要重跑。用法（repo 根目錄）：node tools/assets/units/lite.mjs [每隻的三角形上限]
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const DIR = 'public/assets/units3d', OUT = join(DIR, 'lite');
const TARGET = Number(process.argv[2] ?? 4500);
/** 減面時除了形狀還要守住的屬性與份量：法線（明暗）、貼圖座標（畫上去的臉與衣紋）、頂點色（材質分區） */
const KEEP = [['NORMAL', 3, 0.5], ['TEXCOORD_0', 2, 1], ['COLOR_0', 3, 0.5]];
/** 允許的形狀誤差（模型大小的比例）：先到三角形上限就停 */
const MAX_ERROR = 0.05;

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function simplify(prim) {
    const position = prim.getAttribute('POSITION'), n = position.getCount(), index = prim.getIndices();
    const xyz = new Float32Array(n * 3), stride = KEEP.reduce((s, [, k]) => s + k, 0), extra = new Float32Array(n * stride), el = [];
    for (let i = 0; i < n; i++) {
        xyz.set(position.getElement(i, el).slice(0, 3), i * 3);
        let o = i * stride;
        for (const [name, k] of KEEP) { const a = prim.getAttribute(name); const v = a ? a.getElement(i, el) : []; for (let c = 0; c < k; c++) extra[o++] = v[c] ?? 0; }
    }
    const [indices, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index.getArray()), xyz, 3, extra, stride, KEEP.flatMap(([, k, w]) => Array(k).fill(w)), null, TARGET * 3, MAX_ERROR);
    index.setArray(new Uint16Array(indices));
    return { triangles: indices.length / 3, error };
}

mkdirSync(OUT, { recursive: true });
for (const file of readdirSync(DIR).filter((f) => /^skin_.*\.glb$/.test(f))) {
    const doc = await io.read(join(DIR, file));
    const result = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).map(simplify);
    // reorder 順便丟掉沒有三角形用到的頂點
    await doc.transform(prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    await io.write(join(OUT, file), doc);
    console.log(file, result.map((r) => `${r.triangles} tris, error ${r.error.toFixed(4)}`).join(' | '), `${Math.round(statSync(join(OUT, file)).size / 1024)} KB`);
}
