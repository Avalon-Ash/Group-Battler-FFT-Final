// 把 build.py 的原始 glb 縮成遊戲用的檔：重取樣動作、去重、頂點資料改存小整數、圖集轉 WebP（alpha 是材質代碼，要逐像素保留）。
// 用法：node tools/assets/units/pack.mjs <輸入資料夾> <輸出資料夾>
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample } from '@gltf-transform/functions';
import sharp from 'sharp';

const [from, to] = process.argv.slice(2);
const WEBP = { quality: 92, alphaQuality: 100, smartSubsample: true, exact: true, effort: 6 };
// 位置留浮點：量化位置會把縮放藏進綁定矩陣，量尺寸的程式就讀不到真的公尺數
const SMALL = { pattern: /^(NORMAL|TEXCOORD|COLOR|WEIGHTS)(_\d+)?$/, quantizeNormal: 8, quantizeTexcoord: 16, quantizeColor: 8, quantizeWeight: 8 };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from).filter((f) => /^skin_.*\.glb$/.test(f))) {
    const doc = await io.read(join(from, file));
    const root = doc.getRoot();
    for (const m of root.listMaterials()) m.setAlphaMode('OPAQUE').setDoubleSided(true);
    for (const t of root.listTextures()) t.setImage(await sharp(Buffer.from(t.getImage())).webp(WEBP).toBuffer()).setMimeType('image/webp');
    doc.createExtension(EXTTextureWebP).setRequired(true);
    await doc.transform(prune(), dedup(), resample());
    // 重取樣後要重讀一次檔，去重才有效（不重讀檔案大三倍，實測）
    const packed = await io.readBinary(await io.writeBinary(doc));
    packed.createExtension(KHRMeshQuantization).setRequired(true);      // quantize() 只在位置也量化時才自己宣告
    await packed.transform(prune(), dedup(), resample(), quantize(SMALL));
    await io.write(join(to, file), packed);
    console.log(file, `${Math.round(statSync(join(to, file)).size / 1024)} KB`);
}
