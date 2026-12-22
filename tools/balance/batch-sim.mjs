// ╔══════════════════════════════════════════════════════════╗
// ║  batch-sim — 無畫面批次對戰，統計勝率與技能實際表現        ║
// ║  用法：node tools/balance/batch-sim.mjs [--battles=200]    ║
// ║        [--seed=1] [--maxTime=180] [--dt=1/SIM_HZ]          ║
// ║        [--out=tools/ui-e2e/out/balance.json] [--swapSides] ║
// ║  做法：esbuild 打包後分給多條 worker（runner.mjs），每場隨  ║
// ║  機地圖、雙方各 5 職業一人、技能照 addAgent 隨機抽；一場戰 ║
// ║  鬥與量測掛鉤在 batchBattle.mjs，本檔只做參數與彙整。      ║
// ║  引擎程式碼除 sourceId 外不修改。                          ║
// ╚══════════════════════════════════════════════════════════╝
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadBattles } from './runner.mjs';

const arg = (n, d) => { const h = process.argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const BATTLES = Number(arg('battles', 200));
const SEED = Number(arg('seed', 1));
const MAX_TIME = Number(arg('maxTime', 180));
const DT_ARG = arg('dt', null);
const OUT = arg('out', 'tools/ui-e2e/out/balance.json');
const SWAP = process.argv.includes('--swapSides'); // 藍方改站右邊，用來分離站位與陣營的影響

const sim = await loadBattles('tools/balance/batchBattle.mjs');
try {
    const { SIM_STEP_S, Team, DEFAULT_SKILL_DB } = sim.mod;
    const DT = DT_ARG === null ? SIM_STEP_S : Number(DT_ARG);
    const skillMetaMap = new Map(DEFAULT_SKILL_DB.map((s) => [s.id, s]));

    const t0 = Date.now();
    const battles = await sim.map({ SEED, MAX_TIME, DT_ARG, SWAP }, Array.from({ length: BATTLES }, (_, b) => b), (done) => {
        if (done % 25 === 0) process.stdout.write(`  ${done}/${BATTLES} (${((Date.now() - t0) / 1000).toFixed(0)}s)\n`);
    });

    // ── 彙整 ──
    const teamName = (t) => (t === Team.BLUE ? 'BLUE' : t === Team.RED ? 'RED' : String(t));
    const wins = { BLUE: 0, RED: 0, DRAW: 0, TIMEOUT: 0 };
    for (const r of battles) wins[r.winner === 'TIMEOUT' || r.winner === 'DRAW' ? r.winner : teamName(r.winner)]++;
    const decided = wins.BLUE + wins.RED;
    const pBlue = decided ? wins.BLUE / decided : 0;
    const ci = decided ? 1.96 * Math.sqrt(pBlue * (1 - pBlue) / decided) : 0;

    const skillAgg = {};
    for (const r of battles) {
        const winTeam = r.winner === 'TIMEOUT' || r.winner === 'DRAW' ? null : teamName(r.winner);
        for (const u of r.lineup) for (const id of u.skills) {
            if (!id) continue;
            const meta = skillMetaMap.get(id);
            const a = (skillAgg[id] ??= {
                picks: 0, wins: 0, casts: 0, dmg: 0, directDmg: 0, dotDmg: 0,
                heal: 0, absorbed: 0, hits: 0, kills: 0, reflected: 0, hazardDmg: 0,
                name: meta?.name || id,
                tag: meta?.tag || '',
                role: meta?.role || u.role,
                team: meta?.team ? teamName(meta.team) : teamName(u.team)
            });
            a.picks++;
            if (winTeam && teamName(u.team) === winTeam) a.wins++;
        }
        for (const [id, c] of Object.entries(r.casts)) {
            (skillAgg[id] ??= { picks: 0, wins: 0, casts: 0, dmg: 0, directDmg: 0, dotDmg: 0, heal: 0, absorbed: 0, hits: 0, kills: 0, reflected: 0 }).casts += c;
        }
        for (const [id, s] of Object.entries(r.skills)) {
            const a = (skillAgg[id] ??= { picks: 0, wins: 0, casts: 0, dmg: 0, directDmg: 0, dotDmg: 0, heal: 0, absorbed: 0, hits: 0, kills: 0, reflected: 0 });
            a.dmg += s.dmg;
            a.directDmg = (a.directDmg || 0) + (s.directDmg || 0);
            a.dotDmg = (a.dotDmg || 0) + (s.dotDmg || 0);
            a.hazardDmg = (a.hazardDmg || 0) + (s.hazardDmg || 0);
            a.heal += s.heal;
            a.hits += s.hits;
            a.kills += s.kills;
            a.absorbed += s.absorbed;
            a.reflected = (a.reflected || 0) + (s.reflected || 0);
        }
    }

    const totalLostAll = battles.reduce((acc, b) => acc + b.hpLoss.totalHpLost, 0);
    const totalAttrAll = battles.reduce((acc, b) => acc + b.hpLoss.attributedDmg, 0);
    const totalUnattrAll = battles.reduce((acc, b) => acc + b.hpLoss.unattributedDmg, 0);

    const summary = {
        battles: BATTLES, seed: SEED, dt: +DT.toFixed(4), maxTime: MAX_TIME, swapSides: SWAP,
        wins, blueWinRate: +pBlue.toFixed(3), ci95: +ci.toFixed(3),
        avgTime: +(battles.reduce((s, r) => s + r.time, 0) / BATTLES).toFixed(1),
        wallSeconds: +((Date.now() - t0) / 1000).toFixed(1),
        damageAttribution: {
            totalHpLost: Math.round(totalLostAll),
            attributedDmg: Math.round(totalAttrAll),
            unattributedDmg: Math.round(totalUnattrAll),
            attributedPct: +(totalLostAll > 0 ? (totalAttrAll / totalLostAll) * 100 : 0).toFixed(1),
            unattributedPct: +(totalLostAll > 0 ? (totalUnattrAll / totalLostAll) * 100 : 0).toFixed(1),
        }
    };
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ summary, skills: skillAgg, battles }, null, 1));
    console.log(JSON.stringify(summary));
    console.log(`saved ${OUT}`);
} finally {
    sim.dispose();
}
