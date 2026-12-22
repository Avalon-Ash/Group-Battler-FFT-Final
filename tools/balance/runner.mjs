// ╔══════════════════════════════════════════════════════════╗
// ║  runner — balance 工具共用的無畫面執行器                   ║
// ║  職責：用 esbuild 把「戰鬥模組」連同引擎打成一包，分給多條  ║
// ║        worker thread 跑；結果依 job 順序回傳。             ║
// ║  戰鬥模組要匯出 createRunner(config) → (job) => 結果；     ║
// ║  要掛在引擎原型上的量測在 createRunner 裡掛（每條 worker   ║
// ║  各掛各的）。                                              ║
// ║  [ARCH] 每場只由 job 決定，結果與 worker 數無關。          ║
// ╚══════════════════════════════════════════════════════════╝
import { build } from 'esbuild';
import { rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/** 留給系統與其他工作的核心數 */
const SPARE_CORES = 3;
/** BALANCE_WORKERS 只用來驗證「結果與 worker 數無關」（tests/BalanceRunner.test.ts） */
const WORKERS = Number(process.env.BALANCE_WORKERS) || Math.max(1, availableParallelism() - SPARE_CORES);

/** 打包 entry；回傳模組本身（主執行緒讀常數用）、map（分派戰鬥）、dispose（刪掉打包檔） */
export async function loadBattles(entry) {
    // 放在 repo 裡面，外部套件才能照常從 node_modules 找到
    const file = resolve('tools/ui-e2e/out/balance-bundle', `${basename(entry, '.mjs')}-${process.pid}.mjs`);
    await build({
        entryPoints: [entry], outfile: file, bundle: true, packages: 'external', platform: 'node', format: 'esm', logLevel: 'error',
        define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/', MODE: 'development', DEV: true, PROD: false, SSR: true }) },
    });
    const url = pathToFileURL(file).href;

    const map = (config, jobs, onDone) => new Promise((done, fail) => {
        const results = new Array(jobs.length);
        let next = 0, finished = 0;
        const workers = [];
        const stop = () => Promise.all(workers.map((w) => w.terminate()));
        const abort = (err) => { stop().then(() => fail(err)); };
        const give = (w) => { if (next < jobs.length) { w.postMessage({ i: next, job: jobs[next] }); next++; } };
        if (jobs.length === 0) return done(results);
        for (let n = 0; n < Math.min(WORKERS, jobs.length); n++) {
            const w = new Worker(new URL(import.meta.url), { workerData: { url, config } });
            workers.push(w);
            w.on('error', abort);
            w.on('exit', (code) => { if (finished < jobs.length && code !== 0) abort(new Error(`worker exited with code ${code}`)); });
            w.on('message', ({ i, result }) => {
                results[i] = result;
                finished++;
                onDone?.(finished);
                if (finished === jobs.length) stop().then(() => done(results));
                else give(w);
            });
            give(w);
        }
    });

    return { mod: await import(url), map, dispose: () => rmSync(file, { force: true }) };
}

if (!isMainThread && workerData?.url) {
    const run = (await import(workerData.url)).createRunner(workerData.config);
    // 戰鬥裡丟出的例外不接：worker 的 error 事件會帶回主執行緒
    parentPort.on('message', ({ i, job }) => parentPort.postMessage({ i, result: run(job) }));
}
