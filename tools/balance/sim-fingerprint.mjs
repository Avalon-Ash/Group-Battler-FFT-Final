// ╔══════════════════════════════════════════════════════════╗
// ║  sim-fingerprint — 同 seed 模擬的行為指紋                 ║
// ║  用法：node tools/balance/sim-fingerprint.mjs [--record]  ║
// ║        [--battles=60] [--dump=<場景>:<場次>]              ║
// ║  每場戰鬥每 0.5 秒記下所有單位的完整狀態並算 SHA-1，和     ║
// ║  fingerprint.baseline.json 逐場比對，有差就退出碼 1。      ║
// ║  [ARCH] 重構技能系統時的硬關卡：行為不變的改動必須完全相同 ║
// ║  故意改玩法時才由主代理 --record，commit 訊息要寫明原因。  ║
// ║  一場戰鬥在 fingerprintBattle.mjs，由 runner.mjs 分給多條  ║
// ║  worker 跑。                                               ║
// ╚══════════════════════════════════════════════════════════╝
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadBattles } from './runner.mjs';

const arg = (n, d) => { const h = process.argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const RECORD = process.argv.includes('--record');
const BATTLES = Number(arg('battles', 60));
const DUMP = arg('dump', null);
const BASELINE = 'tools/balance/fingerprint.baseline.json';
const sim = await loadBattles('tools/balance/fingerprintBattle.mjs');
let exitCode = 0;
try {
    const SCENARIOS = Object.keys(sim.mod.SIM_SCENARIOS);
    const job = (id, b) => ({ id, b, seed: 21000000 + SCENARIOS.indexOf(id) * 100000 + b });

    if (DUMP) {
        const [scId, idx] = DUMP.split(':');
        if (!SCENARIOS.includes(scId)) throw new Error(`unknown scenario ${scId}`);
        const [r] = await sim.map({ DUMP }, [job(scId, Number(idx))]);
        const out = `tools/ui-e2e/out/fingerprint-${scId}-${idx}.txt`;
        writeFileSync(out, r.lines.join('\n\n'));
        console.log(`dumped ${out}`);
    } else {
        const results = await sim.map({ DUMP }, SCENARIOS.flatMap((id) => Array.from({ length: BATTLES }, (_, b) => job(id, b))));
        const current = Object.fromEntries(SCENARIOS.map((id, i) => [id, results.slice(i * BATTLES, (i + 1) * BATTLES).map((r) => r.hash)]));
        if (RECORD) {
            writeFileSync(BASELINE, `${JSON.stringify(current, null, 1)}\n`);
            console.log(`recorded ${SCENARIOS.map((id) => `${id}:${current[id].length}`).join(' ')}`);
        } else {
            if (!existsSync(BASELINE)) throw new Error(`no baseline: ${BASELINE}`);
            const base = JSON.parse(readFileSync(BASELINE, 'utf8'));
            let bad = 0;
            for (const id of SCENARIOS) {
                const a = base[id] ?? [], b = current[id];
                const diff = b.map((h, i) => (h === a[i] ? -1 : i)).filter((i) => i >= 0);
                console.log(`${id}: ${b.length - diff.length}/${b.length} identical${diff.length ? `, first difference at battle ${diff[0]} (--dump=${id}:${diff[0]})` : ''}`);
                bad += diff.length;
            }
            if (bad > 0) {
                console.error(`FAIL: ${bad} battles differ from the baseline. Behaviour changed.`);
                exitCode = 1;
            } else console.log('PASS: behaviour identical to the baseline');
        }
    }
} finally {
    sim.dispose();
}
process.exit(exitCode);
