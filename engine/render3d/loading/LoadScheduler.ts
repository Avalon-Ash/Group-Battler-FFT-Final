// ╔══════════════════════════════════════════════════════════╗
// ║  LoadScheduler — 非同步資產的載入排程（ADR 0041）          ║
// ║  職責：一件資產分兩段：fetch（網路，可並行）與 process     ║
// ║        （解碼、合併、上傳、釋放來源，同時只有一件）。      ║
// ║  [ARCH] 不變式：process 同時 ≤ 1；「在抓」加「抓好等       ║
// ║  process」≤ maxFetch（抓好的原始資料不在記憶體裡排隊）。   ║
// ║  [ARCH] process 開始前向帳本 makeRoom(transientBytes) 並   ║
// ║  beginTransient，結束（成功或丟例外）一定釋放。            ║
// ║  [ARCH] 同一個 key 只跑一次，回同一個 Promise；需要重跑時  ║
// ║  （例如 context 還原後重抓圖集）由呼叫端先 forget(key)。   ║
// ║  一件失敗不擋後面的（失敗計數，Promise 照樣 reject）。     ║
// ║  順序先到先做。                                            ║
// ║  [ARCH] 所有非同步資產（單位模型）只經這裡載入；           ║
// ║  tests/LoadReleaseContract.test.ts 擋繞過。                ║
// ║  [ARCH] 驗收在 tests/LoadScheduler.test.ts。               ║
// ╚══════════════════════════════════════════════════════════╝

import type { LoadLedger } from './LoadLedger';

export interface LoadJob<A, T> {
    /** 去重用：同一個 key 只跑一次 */
    readonly key: string;
    /** process 期間的暫存估計（位元組），進帳本的 transient */
    readonly transientBytes: number;
    /** 網路那一段（可並行） */
    readonly fetch: () => Promise<A>;
    /** 解碼到釋放來源那一段（同時只有一件） */
    readonly process: (fetched: A) => Promise<T> | T;
}

export interface LoadSchedulerStats {
    /** 還沒開始抓的 */
    queued: number;
    /** 在抓或抓好等 process 的 */
    fetching: number;
    /** 在 process 的（0 或 1） */
    processing: number;
    done: number;
    failed: number;
    /** 歷史最大值：驗收用 */
    maxFetching: number;
    maxProcessing: number;
}

export interface LoadSchedulerOptions {
    /** 「在抓」加「抓好等 process」的上限（R3D_LOAD.MAX_FETCH） */
    maxFetch: number;
    /** 帳本；null＝不記帳（測試或沒有帳本的頁面） */
    ledger: LoadLedger | null;
}

interface QueuedTask {
    readonly job: LoadJob<unknown, unknown>;
    readonly resolve: (value: unknown) => void;
    readonly reject: (reason: unknown) => void;
}

interface ReadyTask {
    readonly task: QueuedTask;
    readonly fetched: unknown;
}

export class LoadScheduler {
    private readonly maxFetch: number;
    private readonly ledger: LoadLedger | null;
    private readonly byKey = new Map<string, Promise<unknown>>();
    private readonly fetchQueue: QueuedTask[] = [];
    private readonly processQueue: ReadyTask[] = [];
    private activeFetches = 0;
    private processingCount = 0;
    private doneCount = 0;
    private failedCount = 0;
    private maxFetching = 0;
    private maxProcessing = 0;

    constructor(public readonly options: LoadSchedulerOptions) {
        this.maxFetch = Math.max(1, Math.floor(options.maxFetch));
        this.ledger = options.ledger;
    }

    /** 排一件資產；同 key 回同一個 Promise */
    public run<A, T>(job: LoadJob<A, T>): Promise<T> {
        const existing = this.byKey.get(job.key);
        if (existing) return existing as Promise<T>;
        let resolve!: (value: unknown) => void;
        let reject!: (reason: unknown) => void;
        const promise = new Promise<T>((res, rej) => {
            resolve = res as (value: unknown) => void;
            reject = rej;
        });
        this.byKey.set(job.key, promise);
        this.fetchQueue.push({ job: job as LoadJob<unknown, unknown>, resolve, reject });
        this.pump();
        return promise;
    }

    /** 忘掉已完成的 key，讓後續同 key 可以重新排程（例如 context 還原後重抓圖集） */
    public forget(key: string): void {
        this.byKey.delete(key);
    }

    /** 沒有排隊、在抓、在 process 的 */
    public idle(): boolean {
        return this.fetchQueue.length === 0
            && this.activeFetches === 0
            && this.processQueue.length === 0
            && this.processingCount === 0;
    }

    public stats(): LoadSchedulerStats {
        return {
            queued: this.fetchQueue.length,
            fetching: this.activeFetches + this.processQueue.length,
            processing: this.processingCount,
            done: this.doneCount,
            failed: this.failedCount,
            maxFetching: this.maxFetching,
            maxProcessing: this.maxProcessing,
        };
    }

    private pump(): void {
        if (this.processingCount === 0 && this.processQueue.length > 0) {
            const next = this.processQueue.shift()!;
            this.startProcess(next);
            return;
        }
        this.pumpFetch();
    }

    private pumpFetch(): void {
        while (this.activeFetches + this.processQueue.length < this.maxFetch && this.fetchQueue.length > 0) {
            const next = this.fetchQueue.shift()!;
            this.startFetch(next);
        }
    }

    private startFetch(task: QueuedTask): void {
        this.activeFetches++;
        const fetchingNow = this.activeFetches + this.processQueue.length;
        if (fetchingNow > this.maxFetching) this.maxFetching = fetchingNow;
        let promise: Promise<unknown>;
        try {
            promise = Promise.resolve(task.job.fetch());
        } catch (err) {
            promise = Promise.reject(err);
        }
        promise.then(
            (fetched) => {
                this.activeFetches--;
                this.processQueue.push({ task, fetched });
                this.pump();
            },
            (err) => {
                this.activeFetches--;
                this.failedCount++;
                task.reject(err);
                this.pump();
            },
        );
    }

    private startProcess(ready: ReadyTask): void {
        this.processingCount = 1;
        if (this.processingCount > this.maxProcessing) this.maxProcessing = this.processingCount;
        this.pumpFetch();
        void this.runProcess(ready);
    }

    private async runProcess(ready: ReadyTask): Promise<void> {
        const { task, fetched } = ready;
        let release: (() => void) | null = null;
        try {
            if (this.ledger) {
                this.ledger.makeRoom(task.job.transientBytes);
                release = this.ledger.beginTransient(task.job.transientBytes);
            }
            const result = await task.job.process(fetched);
            release?.();
            release = null;
            this.processingCount = 0;
            this.doneCount++;
            task.resolve(result);
            this.pump();
        } catch (err) {
            release?.();
            release = null;
            this.processingCount = 0;
            this.failedCount++;
            task.reject(err);
            this.pump();
        }
    }
}
