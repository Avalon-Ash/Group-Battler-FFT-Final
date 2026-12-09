// ╔══════════════════════════════════════════════════════════╗
// ║  WorldGate — 必備清單載完才開打（ADR 0041 第 7 條，L2）    ║
// ║  職責：settleWithTimeout 等一組載入工作全部結束（成功或    ║
// ║        失敗都算結束），或到逾時就不等了；回報幾件好、幾件  ║
// ║        失敗、有沒有逾時。失敗不擋閘門。                    ║
// ║  WorldGateReport：探針 __R3D__.load() 與量測工具           ║
// ║  （tools/ui-e2e/r3d-load-check.mjs）讀的格式。             ║
// ║  驗收：tests/WorldGate.test.ts、npm run r3d:load-check。   ║
// ╚══════════════════════════════════════════════════════════╝

export interface GateSettle {
    /** 成功結束的件數 */
    ready: number;
    /** 失敗（reject）的件數 */
    failed: number;
    /** 到逾時還沒結束的件數（>0 表示逾時開門） */
    pending: number;
    timedOut: boolean;
}

/** 計時器（測試可注入假的） */
export interface GateTimers {
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
}

const DEFAULT_TIMERS: GateTimers = {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** 等 tasks 全部結束或 timeoutMs 到；不會 reject */
export function settleWithTimeout(
    tasks: readonly Promise<unknown>[],
    timeoutMs: number,
    timers: GateTimers = DEFAULT_TIMERS,
): Promise<GateSettle> {
    const total = tasks.length;
    if (total === 0) {
        return Promise.resolve({ ready: 0, failed: 0, pending: 0, timedOut: false });
    }
    return new Promise<GateSettle>((resolve) => {
        let ready = 0;
        let failed = 0;
        let done = false;

        const finish = (timedOut: boolean): void => {
            if (done) return;
            done = true;
            timers.clearTimeout(timerHandle);
            resolve({
                ready,
                failed,
                pending: total - ready - failed,
                timedOut,
            });
        };

        const timerHandle = timers.setTimeout(() => finish(true), timeoutMs);

        for (const task of tasks) {
            Promise.resolve(task).then(
                () => {
                    if (done) return;
                    ready++;
                    if (ready + failed === total) finish(false);
                },
                () => {
                    if (done) return;
                    failed++;
                    if (ready + failed === total) finish(false);
                },
            );
        }
    });
}

/** 閘門的報告（量測工具讀；欄位都要填，不用 null 代替 0） */
export interface WorldGateReport {
    /** 'loading'＝還在等；'open'＝已開門 */
    state: 'loading' | 'open';
    /** 必備清單的件數（單位模型＝unitModelManifest() 的長度） */
    required: number;
    ready: number;
    failed: number;
    timedOut: boolean;
    /** 從開始等到開門的毫秒數（還沒開門＝目前已等多久） */
    waitedMs: number;
    /** 開門那一刻 three 已編好的 program 數（renderer.info.programs.length）；著色器暖機做完後之後不該再變 */
    programsAtOpen: number;
    /** 現在的 program 數 */
    programsNow: number;
    /** 開門之後必備清單內的資產又上傳了幾次（單位模型圖集；應為 0） */
    requiredUploadsAfterOpen: number;
    /** 開門那一刻的帳本：峰值與常駐（峰值減常駐 ≤ 一件資產的暫存） */
    ledgerPeakAtOpen: number;
    ledgerResidentAtOpen: number;
    /** 開門那一刻的戰鬥時間（閘門擋住開打：應為 0） */
    battleTimeAtOpen: number;
}
