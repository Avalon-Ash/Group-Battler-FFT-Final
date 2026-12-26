/** 各版參考包的來源、three 與即時包輸出位置。參考包只讀。 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

export const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
export const LIVE_DIR = join(ROOT, 'engine/render3d/fx/eteru-ults');

const legacyDir = process.env.ETERU_DIR ?? 'C:/Git/_refs/sunnev-eteru-threejs-vfx';
const sources = {
    legacy: {
        dir: legacyDir, commit: 'e3044a53bcb6d8218d44abc1e1fdd70a7f5487b2',
        three: join(legacyDir, 'node_modules/three'), threeVersion: '0.180.0',
        entry: 'index.js', licenses: 'licenses/eteru-threejs-vfx',
    },
    atlas: {
        dir: process.env.ETERU_ATLAS_DIR ?? 'C:/Git/_refs/sunnev-eteru-threejs-vfx-2026.12.24',
        commit: 'a97ab4e24a1271d50e88bcffe0e766b4805c3331',
        three: join(ROOT, 'node_modules/three'), threeVersion: '0.187.0',
        entry: 'atlas.js', licenses: 'licenses/eteru-threejs-vfx-atlas',
        pack: './packs/atlas',
    },
};

const checked = new Set();
export function referenceOf(key = 'legacy') {
    const ref = sources[key];
    if (!ref) throw new Error(`未知的特效參考包 ${key}`);
    if (!checked.has(ref)) {
        const head = execFileSync('git', ['-c', `safe.directory=${ref.dir.replaceAll('\\', '/')}`, '-C', ref.dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
        if (head !== ref.commit) throw new Error(`參考包 ${ref.dir} 是 ${head}，需要 ${ref.commit}`);
        const { version } = JSON.parse(readFileSync(join(ref.three, 'package.json'), 'utf8'));
        if (version !== ref.threeVersion) throw new Error(`${ref.three} 是 ${version}，需要 ${ref.threeVersion}`);
        checked.add(ref);
    }
    return ref;
}

const refImport = (ref, path) => import(pathToFileURL(join(ref.dir, path)).href);

export async function catalog(ref) {
    if (!ref.pack) return refImport(ref, 'src/catalog/collection.js');
    // 新版目錄也會 import three。連結目錄時直接用配方選的 three，不改參考包的 node_modules。
    const three = pathToFileURL(join(ref.three, 'build/three.module.js')).href;
    const result = await build({
        entryPoints: [join(ref.dir, 'src/catalog/collection.js')],
        bundle: true, format: 'esm', write: false,
        plugins: [{ name: 'catalog-three', setup(b) {
            b.onResolve({ filter: /^three$/ }, () => ({ path: three, external: true }));
        } }],
    });
    return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`);
}

export async function bundleLive(ref, configs) {
    const kinds = new Set(configs.flatMap((cfg) => [cfg.kind, ...cfg.mods]));
    const banner = `/*! Eteru-ThreeJS-VFX ${ref.commit.slice(0, 7)} | SPDX-License-Identifier: Apache-2.0 | Modified: bundled subset for TACTICAL.OS, see ${ref.licenses}/LICENSE and NOTICE */`;
    let subset;
    if (ref.pack) {
        // 新版以登記表載入 runtime。只登記所選 pack，避免帶進其他特效的引擎。
        const kind = ref.pack.split('/').at(-1);
        if (kinds.size !== 1 || !kinds.has(kind)) throw new Error(`參考包 ${ref.entry} 未支援 ${[...kinds].join(', ')}`);
        subset = { name: 'register-selected-pack', setup(b) {
            b.onLoad({ filter: /src[\\/]kinds\.js$/ }, () => ({
                resolveDir: join(ref.dir, 'src'),
                contents: `import {register,registerRuntime} from './core/registry.js';
                    import pack from '${ref.pack}/pack.js';
                    import runtime from '${ref.pack}/runtime.js';
                    register(pack); registerRuntime(runtime);`,
            }));
        } };
    } else {
        const index = readFileSync(join(ref.dir, 'src/packs/index.js'), 'utf8');
        const packs = [...index.matchAll(/kind:'(\w+)',.*?render:(\w+)\}/g)].filter((m) => kinds.has(m[1]));
        const source = (name) => index.match(new RegExp(`import \\{${name}\\b[^}]*\\} from '([^']+)'`))[1];
        subset = { name: 'only-used-packs', setup(b) {
            b.onLoad({ filter: /src[\\/]packs[\\/]index\.js$/ }, () => ({
                resolveDir: join(ref.dir, 'src/packs'),
                contents: `${packs.map((m) => `import {${m[2]}} from '${source(m[2])}'`).join('\n')}\nexport const packRenderers={${packs.map((m) => `${m[1]}:${m[2]}`).join(',')}}`,
            }));
        } };
    }
    const result = await build({
        stdin: { contents: "export {createVFX} from './src/engine/engine.js'", resolveDir: ref.dir },
        bundle: true, format: 'esm', minify: true, external: ['three'], write: false,
        plugins: [subset], logLevel: 'warning', banner: { js: banner },
    });
    return result.outputFiles[0].text;
}

export async function filmModule(ref, configs, neutral) {
    if (ref.pack) return bundleLive(ref, configs);
    const { makeTemplate } = await refImport(ref, 'scripts/assets.mjs');
    const { renderModule } = await refImport(ref, 'src/export/module.js');
    return renderModule(await makeTemplate(), neutral);
}
