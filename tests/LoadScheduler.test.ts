// ADR 0041 的載入排程（L0 紅色驗收，L1 實作 engine/render3d/loading/LoadScheduler.ts）。假工作，不碰網路與 GL。
import { describe, it, expect } from 'vitest';
import { LoadLedger } from '../engine/render3d/loading/LoadLedger';
import { LoadScheduler, type LoadJob } from '../engine/render3d/loading/LoadScheduler';

const MB = 1024 * 1024;

/** 手動放行的 Promise：測試決定每段什麼時候完成 */
function gate<T>() {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

/** 一件假資產：fetch 與 process 各自用 gate 控制，並記下同時在跑的數量 */
function makeJobs(n: number, live: { fetch: number; process: number; maxFetch: number; maxProcess: number }) {
    return Array.from({ length: n }, (_, i) => {
        const f = gate<string>();
        const p = gate<string>();
        const job: LoadJob<string, string> = {
            key: `asset${i}`,
            transientBytes: 10 * MB,
            fetch: () => { live.fetch++; live.maxFetch = Math.max(live.maxFetch, live.fetch); return f.promise; },
            process: async (raw) => {
                live.process++;
                live.maxProcess = Math.max(live.maxProcess, live.process);
                try { return `${raw}+${await p.promise}`; } finally { live.process--; }
            },
        };
        return { job, f, p };
    });
}

describe('LoadScheduler（ADR 0041）', () => {
    it('process 同時 ≤ 1；「在抓」加「抓好等 process」≤ maxFetch；全部照順序做完', async () => {
        const live = { fetch: 0, process: 0, maxFetch: 0, maxProcess: 0 };
        const sched = new LoadScheduler({ maxFetch: 2, ledger: null });
        const jobs = makeJobs(5, live);
        const results = jobs.map(({ job }) => sched.run(job));
        await flush();
        expect(live.fetch).toBe(2); // 只開兩個
        // 全部 fetch 一起完成：仍然只能一件一件 process，而且抓好等著的占住抓檔名額
        for (const j of jobs) j.f.resolve('raw');
        await flush();
        expect(sched.stats().processing).toBe(1);
        expect(sched.stats().fetching).toBeLessThanOrEqual(2);
        for (const j of jobs) { j.p.resolve('done'); await flush(); }
        await expect(Promise.all(results)).resolves.toEqual(Array(5).fill('raw+done'));
        const s = sched.stats();
        expect(s.maxProcessing).toBe(1);
        expect(s.maxFetching).toBeLessThanOrEqual(2);
        expect(live.maxProcess).toBe(1);
        expect(s.done).toBe(5);
        expect(sched.idle()).toBe(true);
    });

    it('同一個 key 只跑一次、回同一個 Promise', async () => {
        const live = { fetch: 0, process: 0, maxFetch: 0, maxProcess: 0 };
        const sched = new LoadScheduler({ maxFetch: 2, ledger: null });
        const [{ job, f, p }] = makeJobs(1, live);
        const a = sched.run(job);
        const b = sched.run({ ...job });
        expect(b).toBe(a);
        f.resolve('raw');
        p.resolve('done');
        await expect(a).resolves.toBe('raw+done');
        expect(live.maxFetch).toBe(1);
    });

    it('一件 fetch 失敗、一件 process 丟例外：各自 reject、計數，不擋後面的', async () => {
        const live = { fetch: 0, process: 0, maxFetch: 0, maxProcess: 0 };
        const ledger = new LoadLedger(100 * MB);
        const sched = new LoadScheduler({ maxFetch: 1, ledger });
        const jobs = makeJobs(3, live);
        const results = jobs.map(({ job }) => sched.run(job));
        jobs[0].f.reject(new Error('404'));
        await flush();
        jobs[1].f.resolve('raw');
        await flush();
        jobs[1].p.reject(new Error('decode'));
        await flush();
        jobs[2].f.resolve('raw');
        await flush();
        jobs[2].p.resolve('done');
        await expect(results[0]).rejects.toThrow('404');
        await expect(results[1]).rejects.toThrow('decode');
        await expect(results[2]).resolves.toBe('raw+done');
        expect(sched.stats().failed).toBe(2);
        expect(sched.stats().done).toBe(1);
        expect(ledger.stats().transient).toBe(0); // 丟例外那件的暫存也放掉了
    });

    it('process 期間暫存記進帳本、結束就放掉；放不下時先叫 evictor', async () => {
        const live = { fetch: 0, process: 0, maxFetch: 0, maxProcess: 0 };
        const ledger = new LoadLedger(100 * MB);
        ledger.add('cache', 95 * MB);
        let evicted = 0;
        ledger.registerEvictor('cache', (need) => { ledger.remove('cache', need); evicted += need; return need; });
        const sched = new LoadScheduler({ maxFetch: 2, ledger });
        const [{ job, f, p }] = makeJobs(1, live);
        const r = sched.run(job);
        f.resolve('raw');
        await flush();
        expect(evicted).toBeGreaterThan(0);
        expect(ledger.stats().transient).toBe(10 * MB);
        expect(ledger.stats().resident + ledger.stats().transient).toBeLessThanOrEqual(100 * MB);
        p.resolve('done');
        await r;
        expect(ledger.stats().transient).toBe(0);
    });
});
