// ╔══════════════════════════════════════════════════════════════════╗
// ║  build-proto-units — M0 試作頁的單位模型（離線，一次性）         ║
// ║  職責：把 KayKit 角色 glb 只留試作頁用到的動作，去重、重取樣，   ║
// ║        寫到 public/proto3d/units/。子網格的合併在執行時做        ║
// ║        （proto3d/unitMerge.ts），這裡不動幾何。                  ║
// ║  上游：docs/plans/render-arch.md §4.7、§5 M0                     ║
// ║  [ARCH] 幾何不量化、不做 meshopt：量化會把位置換成整數並改動     ║
// ║  反綁定矩陣，執行時的合併要先還原；壓縮留到 M2 的正式管線。      ║
// ╚══════════════════════════════════════════════════════════════════╝
//
// 用法：node tools/assets/gltf/build-proto-units.mjs <KayKit Characters/gltf 資料夾> [輸出資料夾]
//       node tools/assets/gltf/build-proto-units.mjs --skins <export_unit_glb.py 的輸出資料夾> [輸出資料夾]
//       （--skins：資料夾裡每個 skin_*.glb 都處理，檔名不變）

import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample } from '@gltf-transform/functions';

/** 試作頁用到的動作（職業對應在 proto3d/unitCatalog.ts；名稱是 KayKit glb 裡的 clip 名） */
const KEEP_CLIPS = new Set([
    'Idle', '2H_Melee_Idle', 'Walking_A', 'Running_A',
    '1H_Melee_Attack_Slice_Diagonal', '2H_Melee_Attack_Slice', '2H_Ranged_Shoot', '1H_Ranged_Shoot',
    'Spellcast_Shoot', 'Spellcasting', 'Spellcast_Raise',
    'Hit_A', 'Death_A', 'Death_B',
]);

/** 來源檔 → 輸出檔名 */
const SOURCES = {
    'Knight.glb': 'knight.glb',
    'Barbarian.glb': 'barbarian.glb',
    'Rogue_Hooded.glb': 'rogue_hooded.glb',
    'Mage.glb': 'mage.glb',
};

const cli = process.argv.slice(2);
const skins = cli[0] === '--skins';
const [srcDir, outArg] = skins ? cli.slice(1) : cli;
if (!srcDir) {
    console.error('usage: node tools/assets/gltf/build-proto-units.mjs <Characters/gltf dir> [out dir]');
    process.exit(1);
}
const outDir = resolve(outArg ?? 'public/proto3d/units');
mkdirSync(outDir, { recursive: true });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const KB = 1024;

/** 套了陣營皮膚的匯出檔（tools/assets/blender/export_unit_glb.py）：檔名照原樣 */
const SKIN_FILE = /^skin_[a-z_]+\.glb$/;
const jobs = skins
    ? readdirSync(srcDir).filter((f) => SKIN_FILE.test(f)).map((f) => [f, f])
    : Object.entries(SOURCES);

for (const [src, out] of jobs) {
    const doc = await io.read(join(srcDir, src));
    const root = doc.getRoot();
    const before = root.listAnimations().length;
    const missing = new Set(KEEP_CLIPS);
    for (const anim of root.listAnimations()) {
        if (KEEP_CLIPS.has(anim.getName())) missing.delete(anim.getName());
        else anim.dispose();
    }
    await doc.transform(prune(), dedup(), resample());
    const outPath = join(outDir, out);
    await io.write(outPath, doc);
    const kept = root.listAnimations().map((a) => a.getName());
    console.log(`${src} → ${out}: clips ${before} → ${kept.length}, ${Math.round(statSync(outPath).size / KB)} KB`);
    if (missing.size) console.log(`  （這個檔沒有的 clip：${[...missing].join(', ')}）`);
}
