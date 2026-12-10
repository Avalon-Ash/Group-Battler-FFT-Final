// 從 r3d-shots 的報告產生 2.5D 對齊用的畫面色表（階段 4 包 0；docs/plans/stage4-25d-align.md §4）。
// 用法：npm run r3d:shots（拍 ?r3d=1&light=0、只有地塊的五個地形；頂面色另取地被開著的一趟）→ npm run r3d:palette
// 輸出：data/terrain/biomePalette.generated.ts（不要手改）。
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const reportPath = join(root, 'tools/ui-e2e/out/r3d-shots/r3d-shots.json');
const outPath = join(root, 'data/terrain/biomePalette.generated.ts');
const BIOMES = ['VOID', 'FOREST', 'ICE', 'MAGMA', 'DESERT'];
const FIELDS = ['top', 'sideLit', 'sideDark', 'rim', 'skyTop', 'skyMid', 'obstacle'];

const report = JSON.parse(readFileSync(reportPath, 'utf8'));
if (!report.paletteSourceHash) throw new Error('r3d-shots report has no paletteSourceHash; rerun npm run r3d:shots');
const rows = [];
for (const biome of BIOMES) {
    const p = report.biomes?.[biome]?.shading?.palette;
    if (!p) throw new Error(`r3d-shots report has no palette for ${biome}`);
    for (const f of FIELDS) {
        const c = p[f];
        if (!Array.isArray(c) || c.length !== 3 || c.some((v) => !Number.isFinite(v))) throw new Error(`${biome}.${f} is not an RGB triple: ${JSON.stringify(c)}`);
    }
    rows.push(`    ${biome}: { ${FIELDS.map((f) => `${f}: [${p[f].join(', ')}]`).join(', ')} },`);
}
let commit = 'unknown';
try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).toString().trim(); } catch { /* 沒有 git 就留 unknown */ }

writeFileSync(outPath, `// 產生檔，不要手改。來源：tools/render3d/gen-biome-palette.mjs 讀 r3d-shots 報告（?r3d=1&light=0，只有地塊；頂面色 top 取自地被開著的那一趟）。
// 產生時的提交 ${commit}；群系表雜湊見 BIOME_PALETTE_SOURCE_HASH（tests/BiomePalette 比對）。
import type { BiomeKey, BiomeScreenPalette } from './biomePalette';

export const BIOME_PALETTE_SOURCE_HASH = '${report.paletteSourceHash}';

export const BIOME_PALETTE_GENERATED: Readonly<Record<BiomeKey, BiomeScreenPalette>> = {
${rows.join('\n')}
};
`);
console.log(`[gen-biome-palette] wrote ${outPath} (hash ${report.paletteSourceHash}, commit ${commit})`);
