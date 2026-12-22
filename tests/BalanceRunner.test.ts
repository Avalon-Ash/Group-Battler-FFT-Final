import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';

/** tools/balance/runner.mjs：多條 worker 跑完會收工，結果與 worker 數無關 */
const run = (workers: number, args: string[]) => spawnSync(process.execPath, args, {
    encoding: 'utf8', timeout: 60_000, env: { ...process.env, BALANCE_WORKERS: String(workers) },
});

describe('balance runner', () => {
    it('batch-sim 用 1 條和 3 條 worker 的輸出相同', () => {
        const [one, three] = [1, 3].map((n) => {
            // 檔名不能以 balance 開頭：balance:report 會讀進所有 balance*.json
            const out = `tools/ui-e2e/out/runner-test-${n}.json`;
            const r = run(n, ['tools/balance/batch-sim.mjs', '--battles=4', '--seed=7', `--out=${out}`]);
            expect(r.status, r.stderr).toBe(0);
            const json = JSON.parse(readFileSync(out, 'utf8'));
            rmSync(out);
            delete json.summary.wallSeconds;
            return json;
        });
        expect(one.battles).toHaveLength(4);
        expect(one.summary.damageAttribution.totalHpLost).toBeGreaterThan(0);
        expect(three).toEqual(one);
    }, 120_000);

    it.each([1, 3])('戰鬥丟出的錯誤原樣帶回（%i 條 worker）', (workers) => {
        // 不用 --input-type=module：worker 會繼承這個旗標而起不來
        const script = `(async () => {
            const { loadBattles } = await import('./tools/balance/runner.mjs');
            const sim = await loadBattles('tools/balance/fingerprintBattle.mjs');
            const job = { id: 'NO_SUCH_SCENARIO', b: 2, seed: 1 };
            try { await sim.map({}, [job, job, job]); } finally { sim.dispose(); }
        })();`;
        const r = run(workers, ['-e', script]);
        expect(r.status, r.stderr).toBe(1);
        expect(r.stderr).toContain('battle 2: ');
        expect(r.stderr).not.toContain('worker exited');
        expect(readdirSync('tools/ui-e2e/out/balance-bundle').filter((f) => f.endsWith(`-${r.pid}.mjs`))).toEqual([]);
    }, 120_000);

    it('不回報進度的呼叫端也會收工', () => {
        // 只看有沒有跑完；和基準比對是 balance:fingerprint 的事
        const r = run(3, ['tools/balance/sim-fingerprint.mjs', '--battles=1']);
        expect(r.stdout, r.stderr).toMatch(/SQUADS: \d\/1 identical/);
    }, 120_000);
});
