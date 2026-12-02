// ╔══════════════════════════════════════════════════════════════════╗
// ║  build-units — 正式的單位模型打包（離線）                         ║
// ║  職責：把套了陣營皮膚的 glb（export_unit_glb.py 的輸出）做成遊戲  ║
// ║        用的檔：只留那個職業會播的動作，圖集只留真的用到的區塊，   ║
// ║        不縮放、重新排成 512²（原本 1024²，四分之三是空的）。      ║
// ║  上游：data/units/appearance/unitModels.ts（每個職業播哪些動作）；║
// ║        tests/UnitModelCatalog.test.ts 驗輸出檔的動作齊不齊。      ║
// ║  [ARCH] 貼圖區塊逐像素照抄（含邊上的 PAD 圈），不重新取樣；UV 只  ║
// ║  做平移。幾何、骨架、頂點色不動。                                ║
// ╚══════════════════════════════════════════════════════════════════╝
//
// 用法：npx tsx tools/assets/gltf/build-units.mjs <輸入資料夾> [<輸入資料夾> …] --out <輸出資料夾>

import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample } from '@gltf-transform/functions';
import sharp from 'sharp';
import { UNIT_MODEL_CLIPS } from '../../../data/units/appearance/unitModels';

const ATLAS_SIZE = 512;
/** 每個區塊四周多抄幾個像素（縮小取樣時不會吃到隔壁） */
const PAD = 6;
const CHANNELS = 4;
/** 透明裁切門檻（同 export_unit_glb.py 的 ALPHA_CLIP；Blender 4.2 之後匯出不帶門檻，只標 BLEND） */
const ALPHA_CLIP = 0.5;
const OPAQUE_ALPHA = 255;
/** 每個三角形的取樣格數：格點上有透明像素就算這個檔要裁切（藍方女性的髮飾） */
const ALPHA_SAMPLES = 8;
const KB = 1024;
const SKIN_FILE = /^skin_([a-z]+)_([a-z]+)_([a-z]+)\.glb$/;

const argv = process.argv.slice(2);
const outAt = argv.indexOf('--out');
const outDir = resolve(argv[outAt + 1]);
const inputs = argv.slice(0, outAt);
mkdirSync(outDir, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** 有重疊就併成一個外框，直到不再變 */
function mergeRects(rects) {
    const out = [];
    for (let rect of rects) {
        for (let i = 0; i < out.length;) {
            const o = out[i];
            if (rect.x0 <= o.x1 && o.x0 <= rect.x1 && rect.y0 <= o.y1 && o.y0 <= rect.y1) {
                rect = { x0: Math.min(rect.x0, o.x0), y0: Math.min(rect.y0, o.y0), x1: Math.max(rect.x1, o.x1), y1: Math.max(rect.y1, o.y1) };
                out.splice(i, 1);
                i = 0;
            } else i++;
        }
        out.push(rect);
    }
    return out;
}

/** 有沒有三角形蓋到透明的像素 */
function coversTransparent(prims, data, width, height) {
    const c = [[0, 0], [0, 0], [0, 0]];
    for (const p of prims) {
        const a = p.getAttribute('TEXCOORD_0'), idx = p.getIndices();
        for (let t = 0; t < idx.getCount(); t += 3) {
            for (let k = 0; k < 3; k++) a.getElement(idx.getScalar(t + k), c[k]);
            for (let i = 0; i <= ALPHA_SAMPLES; i++) for (let j = 0; i + j <= ALPHA_SAMPLES; j++) {
                const u = i / ALPHA_SAMPLES, v = j / ALPHA_SAMPLES, w = 1 - u - v;
                const x = Math.min(width - 1, Math.floor((c[0][0] * w + c[1][0] * u + c[2][0] * v) * width));
                const y = Math.min(height - 1, Math.floor((c[0][1] * w + c[1][1] * u + c[2][1] * v) * height));
                if (data[(y * width + x) * CHANNELS + CHANNELS - 1] < OPAQUE_ALPHA * ALPHA_CLIP) return true;
            }
        }
    }
    return false;
}

/** 由高到低一列一列排；放不下回 null */
function pack(rects, size) {
    let x = 0, y = 0, row = 0;
    for (const r of [...rects].sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0))) {
        const w = r.x1 - r.x0 + PAD * 2, h = r.y1 - r.y0 + PAD * 2;
        if (x + w > size) { x = 0; y += row; row = 0; }
        if (x + w > size || y + h > size) return null;
        r.px = x + PAD; r.py = y + PAD;
        x += w; row = Math.max(row, h);
    }
    return y + row;
}

async function compactAtlas(doc, file) {
    const root = doc.getRoot();
    const textures = root.listTextures();
    if (textures.length !== 1) throw new Error(`${file}: expected one texture, got ${textures.length}`);
    const { data, info } = await sharp(Buffer.from(textures[0].getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
    const clip = coversTransparent(prims, data, info.width, info.height);
    for (const m of root.listMaterials()) m.setAlphaMode(clip ? 'MASK' : 'OPAQUE').setAlphaCutoff(ALPHA_CLIP);
    const uvs = new Set(prims.map((p) => p.getAttribute('TEXCOORD_0')));
    const rects = [];
    const uv = [0, 0];
    for (const p of prims) {
        const a = p.getAttribute('TEXCOORD_0');
        const idx = p.getIndices();
        for (let t = 0; t < idx.getCount(); t += 3) {
            const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
            for (let k = 0; k < 3; k++) {
                a.getElement(idx.getScalar(t + k), uv);
                r.x0 = Math.min(r.x0, Math.floor(uv[0] * info.width)); r.x1 = Math.max(r.x1, Math.ceil(uv[0] * info.width));
                r.y0 = Math.min(r.y0, Math.floor(uv[1] * info.height)); r.y1 = Math.max(r.y1, Math.ceil(uv[1] * info.height));
            }
            rects.push(r);
        }
    }
    let merged = mergeRects(rects);
    for (let n = -1; n !== merged.length;) { n = merged.length; merged = mergeRects(merged); }
    const used = pack(merged, ATLAS_SIZE);
    if (used === null) throw new Error(`${file}: used regions do not fit in ${ATLAS_SIZE}`);
    const out = Buffer.alloc(ATLAS_SIZE * ATLAS_SIZE * CHANNELS);
    for (const r of merged) {
        for (let y = -PAD; y < r.y1 - r.y0 + PAD; y++) {
            for (let x = -PAD; x < r.x1 - r.x0 + PAD; x++) {
                const sx = Math.min(info.width - 1, Math.max(0, r.x0 + x)), sy = Math.min(info.height - 1, Math.max(0, r.y0 + y));
                data.copy(out, ((r.py + y) * ATLAS_SIZE + r.px + x) * CHANNELS, (sy * info.width + sx) * CHANNELS, (sy * info.width + sx + 1) * CHANNELS);
            }
        }
    }
    for (const a of uvs) {
        for (let i = 0; i < a.getCount(); i++) {
            a.getElement(i, uv);
            const x = uv[0] * info.width, y = uv[1] * info.height;
            const r = merged.find((m) => x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1);
            if (!r) continue; // 沒有三角形用到的頂點
            a.setElement(i, [(r.px + x - r.x0) / ATLAS_SIZE, (r.py + y - r.y0) / ATLAS_SIZE]);
        }
    }
    textures[0].setImage(await sharp(out, { raw: { width: ATLAS_SIZE, height: ATLAS_SIZE, channels: CHANNELS } }).png({ compressionLevel: 9 }).toBuffer());
    textures[0].setMimeType('image/png');
    return { rects: merged.length, used, clip };
}

for (const dir of inputs) {
    for (const file of readdirSync(dir).filter((f) => SKIN_FILE.test(f))) {
        const [, , roleName] = SKIN_FILE.exec(file);
        const role = Object.keys(UNIT_MODEL_CLIPS).find((r) => r.toLowerCase() === roleName);
        if (!role) throw new Error(`${file}: unknown role ${roleName}`);
        const keep = new Set(Object.values(UNIT_MODEL_CLIPS[role]));
        const doc = await io.read(join(dir, file));
        for (const anim of doc.getRoot().listAnimations()) {
            if (!keep.delete(anim.getName())) anim.dispose();
        }
        if (keep.size) throw new Error(`${file}: missing clips ${[...keep].join(', ')}`);
        const atlas = await compactAtlas(doc, file);
        await doc.transform(prune(), dedup(), resample());
        // 重取樣後的去重要重讀一次檔才有效：不重讀時 accessor 還有約 5,000 個，檔案大三倍（實測）
        const packed = await io.readBinary(await io.writeBinary(doc));
        await packed.transform(prune(), dedup(), resample());
        const out = join(outDir, file);
        await io.write(out, packed);
        console.log(`${file}: ${Math.round(statSync(join(dir, file)).size / KB)} → ${Math.round(statSync(out).size / KB)} KB, atlas ${atlas.rects} regions, ${atlas.used}/${ATLAS_SIZE} rows${atlas.clip ? ', alpha clip' : ''}`);
    }
}
