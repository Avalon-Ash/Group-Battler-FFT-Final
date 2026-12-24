// 把 build.py 的原始 glb 縮成遊戲用的檔：重取樣動作、去重、頂點資料改存小整數、圖集轉 WebP、網格壓縮（EXT_meshopt_compression）。
// 用法：node tools/assets/units/pack.mjs <輸入資料夾> <輸出資料夾>
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [from, to] = process.argv.slice(2);
const WEBP = { quality: 92, alphaQuality: 100, smartSubsample: true, exact: true, effort: 6 };
// 位置留浮點：量化位置會把縮放藏進綁定矩陣，量尺寸的程式就讀不到真的公尺數
const SMALL = { pattern: /^(NORMAL|TEXCOORD|COLOR|WEIGHTS)(_\d+)?$/, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8, quantizeWeight: 8 };
/** 位置只留到 1/2048 公尺（最大縮放下約 0.05 像素）：浮點數的尾巴變成 0，壓縮才有效 */
const POSITION_STEPS = 2048;

/**
 * 圖集的 alpha 是材質代碼（1 霧面、0.5 金屬、0 發光），搬到 128～255 存：Safari 上傳貼圖時會先乘 alpha 再除回來，
 * alpha 接近 0 的像素顏色全部變黑，發光的地方就成了黑塊。著色器（UnitMaterial 的 MAP_CHUNK）再換回來。
 */
async function repaintAtlas(bytes) {
    const { data, info } = await sharp(Buffer.from(bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 3; i < data.length; i += 4) data[i] = 128 + (data[i] >> 1);
    return sharp(data, { raw: info }).webp(WEBP).toBuffer();
}

/** 從頭到尾都等於骨頭預設姿勢的軌：播放器沒有軌時用的就是預設姿勢，拿掉畫面一樣。一個動作 123 條裡約一百條是這種，檔頭佔掉四成 */
const STILL = 1e-5;
function dropStillTracks(doc) {
    for (const clip of doc.getRoot().listAnimations()) for (const channel of clip.listChannels()) {
        const node = channel.getTargetNode(), path = channel.getTargetPath(), sampler = channel.getSampler();
        const rest = { translation: () => node.getTranslation(), rotation: () => node.getRotation(), scale: () => node.getScale() }[path]();
        const keys = sampler.getOutput(), key = [];
        const same = (sign) => { for (let i = 0; i < keys.getCount(); i++) if (keys.getElement(i, key).some((v, k) => Math.abs(sign * v - rest[k]) > STILL)) return false; return true; };
        if (!same(1) && !(path === 'rotation' && same(-1))) continue;
        channel.dispose();
        if (!clip.listChannels().some((c) => c.getSampler() === sampler)) sampler.dispose();
    }
}

function roundPositions(doc) {
    for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
        const position = prim.getAttribute('POSITION');
        position.setArray(position.getArray().map((v) => Math.round(v * POSITION_STEPS) / POSITION_STEPS));
    }
}

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from).filter((f) => /^skin_.*\.glb$/.test(f))) {
    const doc = await io.read(join(from, file));
    const root = doc.getRoot();
    for (const m of root.listMaterials()) m.setAlphaMode('OPAQUE').setDoubleSided(true);
    for (const t of root.listTextures()) t.setImage(await repaintAtlas(t.getImage())).setMimeType('image/webp');
    doc.createExtension(EXTTextureWebP).setRequired(true);
    await doc.transform(prune(), dedup(), resample());
    dropStillTracks(doc);
    // 重取樣後要重讀一次檔，去重才有效（不重讀檔案大三倍，實測）
    const packed = await io.readBinary(await io.writeBinary(doc));
    packed.createExtension(KHRMeshQuantization).setRequired(true);      // quantize() 只在位置也量化時才自己宣告
    roundPositions(packed);
    await packed.transform(prune(), dedup(), resample(), quantize(SMALL), reorder({ encoder: MeshoptEncoder, target: 'size' }));
    packed.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    await io.write(join(to, file), packed);
    console.log(file, `${Math.round(statSync(join(to, file)).size / 1024)} KB`);
}
