// ╔══════════════════════════════════════════════════════════════════╗
// ║  r3d-bench-ab — bench-gate 的分支對 main 交替量法（ADR 0054、0055）║
// ║  職責：在同一輪裡交替跑「main 工作樹」與「這個資料夾」的         ║
// ║    r3d-bench-gate，各 N 趟（預設 3），讀每趟的 summary_low.json， ║
// ║    印分支與 main 的平均 FPS 中位數與 main 散布，只印不判          ║
// ║    （ADR 0055）。判紅照 bench-gate 的各項（含內顯 FPS 下限），    ║
// ║    分支任一趟判紅就紅。                                           ║
// ║  上游：tools/ui-e2e/r3d-bench-gate.mjs 寫的                      ║
// ║    tools/ui-e2e/out/bench-gate/summary_low.json（runs）。 ║
// ║  用法（兩邊都要先 npm run build；--build 代跑）：                 ║
// ║    node tools/ui-e2e/r3d-bench-ab.mjs --base=../_wt_floor_main    ║
// ║    選項：--rounds=3、--only=u20|u40|u40ult、--build               ║
// ║  [ARCH] 判紅項與門檻只在 bench-gate；這裡只彙整。交替順序每輪    ║
// ║  對調（AB、BA、AB…），抵銷發熱漂移。                              ║
// ║  開瀏覽器量東西，不和別的重量測、Blender 烘焙同時跑（CLAUDE.md）。║
// ╚══════════════════════════════════════════════════════════════════╝

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
/** bench-gate 寫 summary 的位置（相對各自的 repo 根目錄；跟 r3d-bench-gate.mjs 的 OUT 一致） */
const SUMMARY_REL = 'tools/ui-e2e/out/bench-gate/summary_low.json';
const OUT = resolve(ROOT, 'tools/ui-e2e/out/bench-ab');
const DEFAULT_ROUNDS = 3;

function parseArgs(argv) {
    const out = { base: null, rounds: DEFAULT_ROUNDS, only: null, build: false };
    for (const a of argv) {
        const [k, v] = a.split('=');
        if (k === '--base') out.base = resolve(ROOT, v);
        else if (k === '--rounds') out.rounds = Number(v);
        else if (k === '--only') out.only = v;
        else if (k === '--build') out.build = true;
        else { console.error(`unknown option ${a}`); process.exit(2); }
    }
    if (!out.base) { console.error('--base=<main 工作樹路徑> 必填'); process.exit(2); }
    if (!(out.rounds >= 3)) { console.error('--rounds 至少 3（METHODOLOGY §4 第 17 條）'); process.exit(2); }
    return out;
}

function run(cwd, args, label) {
    console.log(`[bench-ab] ${label}: node ${args.join(' ')}  (cwd ${cwd})`);
    const r = spawnSync(process.execPath, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] });
    return r.status;
}

function median(xs) {
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const opts = parseArgs(process.argv.slice(2));
const sides = { main: opts.base, branch: ROOT };
if (opts.build) {
    for (const [name, dir] of Object.entries(sides)) {
        const r = spawnSync('npm', ['run', 'build'], { cwd: dir, stdio: 'inherit', shell: true });
        if (r.status !== 0) { console.error(`[bench-ab] build failed in ${name}`); process.exit(2); }
    }
}

const gateArgs = ['tools/ui-e2e/r3d-bench-gate.mjs', ...(opts.only ? [`--only=${opts.only}`] : [])];
/** samples[side][group] = [{ fps, fails: [判紅項] }] */
const samples = { main: {}, branch: {} };
for (let round = 0; round < opts.rounds; round++) {
    const order = round % 2 === 0 ? ['main', 'branch'] : ['branch', 'main'];
    for (const side of order) {
        run(sides[side], gateArgs, `round ${round + 1} ${side}`);
        const summary = JSON.parse(readFileSync(resolve(sides[side], SUMMARY_REL), 'utf8'));
        for (const r of summary.runs) {
            const fails = r.checks.filter((c) => c.status === 'FAIL').map((c) => c.name);
            (samples[side][r.group] ??= []).push({ fps: r.metrics?.fps ?? null, gpu: r.gpu, fails });
        }
    }
}

let red = false;
const verdicts = [];
for (const group of Object.keys(samples.branch)) {
    const b = samples.branch[group], m = samples.main[group] ?? [];
    const bFps = b.map((s) => s.fps).filter((x) => x !== null);
    const mFps = m.map((s) => s.fps).filter((x) => x !== null);
    const bMed = bFps.length ? median(bFps) : null;
    const mMed = mFps.length ? median(mFps) : null;
    const fails = [...new Set(b.flatMap((s) => s.fails))];
    if (fails.length) red = true;
    const fmt = (xs) => xs.map((x) => x.toFixed(1)).join(' ');
    console.log(`\n== ${group}: branch FPS ${fmt(bFps)} (median ${bMed?.toFixed(1)}), main FPS ${fmt(mFps)} (median ${mMed?.toFixed(1)}, spread ${mFps.length ? (Math.max(...mFps) - Math.min(...mFps)).toFixed(1) : '-'}); printed only (ADR 0055)`);
    console.log(`  [${fails.length ? 'FAIL' : 'PASS'}] bench-gate checks on branch runs${fails.length ? `: ${fails.join('; ')}` : ''}`);
    console.log(`  gpu: ${b[0]?.gpu ?? '-'}`);
    verdicts.push({ group, branchFps: bFps, mainFps: mFps, branchMedian: bMed, mainMedian: mMed, fails });
}
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'summary.json'), JSON.stringify({ at: new Date().toISOString(), base: opts.base, rounds: opts.rounds, verdicts, samples }, null, 2));
console.log(`\nr3d-bench-ab: ${red ? 'RED' : 'GREEN'}`);
process.exit(red ? 1 : 0);
