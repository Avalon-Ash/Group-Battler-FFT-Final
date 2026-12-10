// ╔══════════════════════════════════════════════════════════════════╗
// ║  r3d-bench-ab — bench-gate 的分支對 main 交替量法（ADR 0054）    ║
// ║  職責：在同一輪裡交替跑「main 工作樹」與「這個資料夾」的         ║
// ║    r3d-bench-gate，各 N 趟（預設 3），讀每趟的 summary_low.json， ║
// ║    用 main 對 main 的散布當雜訊判新舊比（新÷舊 lit=0）：          ║
// ║      分支中位數 < 門檻（bench-gate 的 LIMITS.FPS_RATIO_MIN）      ║
// ║      而且 < main 各趟的最小值 → 紅。                              ║
// ║    其他判紅項（FPS 絕對值、記憶體、上傳、錯誤…）照 bench-gate，   ║
// ║    分支任一趟判紅就紅；新舊比那項改由上面的規則判。               ║
// ║  上游：tools/ui-e2e/r3d-bench-gate.mjs 寫的                      ║
// ║    tools/ui-e2e/out/bench-gate/summary_low.json（limits、runs）。 ║
// ║  用法（兩邊都要先 npm run build；--build 代跑）：                 ║
// ║    node tools/ui-e2e/r3d-bench-ab.mjs --base=../_wt_floor_main    ║
// ║    選項：--rounds=3、--only=u20|u40|u40ult、--build               ║
// ║  [ARCH] 判法只定義在這裡；門檻數字讀 bench-gate 的 summary，不另  ║
// ║  寫一份。交替順序每輪對調（AB、BA、AB…），抵銷發熱漂移。          ║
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
/** bench-gate 裡新舊比那一項的名字（判法改由本腳本做） */
const RATIO_CHECK = 'FPS ratio new/old(lit=0)';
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
/** samples[side][group] = [{ ratio, fails: [非新舊比的判紅項] }] */
const samples = { main: {}, branch: {} };
let limitRatio = null;
for (let round = 0; round < opts.rounds; round++) {
    const order = round % 2 === 0 ? ['main', 'branch'] : ['branch', 'main'];
    for (const side of order) {
        run(sides[side], gateArgs, `round ${round + 1} ${side}`);
        const summary = JSON.parse(readFileSync(resolve(sides[side], SUMMARY_REL), 'utf8'));
        limitRatio = summary.limits.FPS_RATIO_MIN;
        for (const r of summary.runs) {
            const fails = r.checks.filter((c) => c.status === 'FAIL' && !c.name.startsWith(RATIO_CHECK)).map((c) => c.name);
            (samples[side][r.group] ??= []).push({ ratio: r.metrics.fpsRatio ?? null, fps: r.metrics.fps, gpu: r.gpu, fails });
        }
    }
}

let red = false;
const verdicts = [];
for (const group of Object.keys(samples.branch)) {
    const b = samples.branch[group], m = samples.main[group] ?? [];
    const bRatios = b.map((s) => s.ratio).filter((x) => x !== null);
    const mRatios = m.map((s) => s.ratio).filter((x) => x !== null);
    const bMed = bRatios.length ? median(bRatios) : null;
    const mMin = mRatios.length ? Math.min(...mRatios) : null;
    const ratioRed = bMed === null || mMin === null || (bMed < limitRatio && bMed < mMin);
    const otherFails = [...new Set(b.flatMap((s) => s.fails))];
    const groupRed = ratioRed || otherFails.length > 0;
    if (groupRed) red = true;
    const fmt = (xs) => xs.map((x) => x.toFixed(2)).join(' ');
    console.log(`\n== ${group}: branch ratios ${fmt(bRatios)} (median ${bMed?.toFixed(2)}), main ratios ${fmt(mRatios)} (min ${mMin?.toFixed(2)}, spread ${mRatios.length ? (Math.max(...mRatios) - mMin).toFixed(2) : '-'})`);
    console.log(`  [${ratioRed ? 'FAIL' : 'PASS'}] ratio: red only if branch median < ${limitRatio} and < main min`);
    console.log(`  [${otherFails.length ? 'FAIL' : 'PASS'}] other bench-gate checks on branch runs${otherFails.length ? `: ${otherFails.join('; ')}` : ''}`);
    console.log(`  gpu: ${b[0]?.gpu ?? '-'}`);
    verdicts.push({ group, branchRatios: bRatios, mainRatios: mRatios, branchMedian: bMed, mainMin: mMin, ratioRed, otherFails, branchFps: b.map((s) => s.fps), mainFps: m.map((s) => s.fps) });
}
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'summary.json'), JSON.stringify({ at: new Date().toISOString(), base: opts.base, rounds: opts.rounds, limitRatio, verdicts, samples }, null, 2));
console.log(`\nr3d-bench-ab: ${red ? 'RED' : 'GREEN'}`);
process.exit(red ? 1 : 0);
