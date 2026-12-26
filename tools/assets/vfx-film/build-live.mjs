/**
 * 把配方用到的即時特效按參考版本分包。先跑 bake.mjs（或 bake.mjs --live）更新 ults.json。
 *   node tools/assets/vfx-film/build-live.mjs [奧義 id,…]  不寫 id＝打包所有版本
 * 指定 id 時，只重打該 id 所屬的包。three 由遊戲提供。
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { FILMS } from './recipes.mjs';
import { ROOT, LIVE_DIR, bundleLive, referenceOf } from './references.mjs';

const live = JSON.parse(readFileSync(join(LIVE_DIR, 'ults.json'), 'utf8'));
const ids = process.argv[2]?.split(',') ?? Object.keys(live);
for (const id of ids) if (!live[id] || !FILMS[id]) throw new Error(`找不到即時配方 ${id}`);

const sourceOf = (id) => FILMS[id].source ?? 'legacy';
const keys = new Set(ids.map(sourceOf));
for (const key of keys) {
    const ref = referenceOf(key);
    const configs = Object.entries(live).filter(([id]) => sourceOf(id) === key).map(([id, row]) => {
        if ((row.source ?? 'legacy') !== key || row.cfg.id !== FILMS[id].fx) throw new Error(`${id} 的即時清單已過期，請先跑 bake.mjs`);
        return row.cfg;
    });
    const code = await bundleLive(ref, configs);
    writeFileSync(join(LIVE_DIR, ref.entry), code);
    const licenses = join(ROOT, 'public', ref.licenses);
    mkdirSync(licenses, { recursive: true });
    for (const f of ['LICENSE', 'NOTICE']) copyFileSync(join(ref.dir, f), join(licenses, f));
    console.log(ref.entry, `${Buffer.byteLength(code)} B / gzip ${gzipSync(code).length} B`);
}
