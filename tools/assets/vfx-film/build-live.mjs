/**
 * 把參考包（Eteru-ThreeJS-VFX，Apache-2.0）裡奧義用到的特效打包成 engine/render3d/fx/eteru-ults/index.js，給 3D 管線即時播放。
 *   node tools/assets/vfx-film/build-live.mjs
 * 先跑 bake.mjs（或 bake.mjs --live）產生 ults.json。three 不打包，由專案提供。
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ETERU = process.env.ETERU_DIR ?? 'C:/Git/_refs/sunnev-eteru-threejs-vfx', COMMIT = 'e3044a5';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = join(ROOT, 'engine/render3d/fx/eteru-ults');
// 授權檔放 public/，跟著網站一起發布
const LICENSES = 'licenses/eteru-threejs-vfx';
const head = execFileSync('git', ['-C', ETERU, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
if (!head.startsWith(COMMIT)) throw new Error(`參考包是 ${head}，清單是用 ${COMMIT} 算的`);

const index = readFileSync(join(ETERU, 'src/packs/index.js'), 'utf8');
const kinds = new Set(Object.values(JSON.parse(readFileSync(join(OUT, 'ults.json'), 'utf8'))).flatMap((u) => [u.cfg.kind, ...u.cfg.mods]));
const packs = [...index.matchAll(/kind:'(\w+)',.*?render:(\w+)\}/g)].filter((m) => kinds.has(m[1]));
const source = (name) => index.match(new RegExp(`import \\{${name}\\b[^}]*\\} from '([^']+)'`))[1];
const only = { name: 'only-used-packs', setup(b) {
    b.onLoad({ filter: /src[\\/]packs[\\/]index\.js$/ }, () => ({ resolveDir: join(ETERU, 'src/packs'),
        contents: `${packs.map((m) => `import {${m[2]}} from '${source(m[2])}'`).join('\n')}\nexport const packRenderers={${packs.map((m) => `${m[1]}:${m[2]}`).join(',')}}` }));
} };
const r = await build({ stdin: { contents: "export {createVFX} from './src/engine/engine.js'", resolveDir: ETERU }, bundle: true, format: 'esm', minify: true, external: ['three'], write: false, plugins: [only], logLevel: 'warning',
    banner: { js: `/*! Eteru-ThreeJS-VFX ${COMMIT} | SPDX-License-Identifier: Apache-2.0 | Modified: bundled subset for TACTICAL.OS, see ${LICENSES}/LICENSE and NOTICE */` } });
// 索引只送前半段的兩處改成整份重送：部分更新在 iPhone 上要等顯示卡（ADR 0074）
let partial = 0;
const code = r.outputFiles[0].text.replace(/(\w+)\.index\.clearUpdateRanges\(\),\1\.index\.addUpdateRange\([^)]*\),/g, () => { partial++; return ''; });
if (partial !== 2) throw new Error(`索引的部分更新找到 ${partial} 處，應該是 2`);
writeFileSync(join(OUT, 'index.js'), code);
mkdirSync(join(ROOT, 'public', LICENSES), { recursive: true });
for (const f of ['LICENSE', 'NOTICE']) copyFileSync(join(ETERU, f), join(ROOT, 'public', LICENSES, f));
console.log('packs', packs.map((m) => m[1]).join(' '), `${(code.length / 1024).toFixed(0)} kB`);
