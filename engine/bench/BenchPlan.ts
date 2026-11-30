// ╔══════════════════════════════════════════════════════════╗
// ║  BenchPlan — 自動量測的進度與回報文字（純函式）            ║
// ║  職責：讀網址參數、讀寫存在 sessionStorage 的進度、決定    ║
// ║        下一步（跑第幾組或出回報）、把全部結果排成一份      ║
// ║        可以貼回對話的文字。                                ║
// ║  上游：data/bench/benchPlans.ts（劇本與參數）；            ║
// ║        同目錄的 AutoBench（在頁面上執行）。                ║
// ║  [ARCH] 不碰 window、document：儲存用傳進來的物件，        ║
// ║  node 測試直接跑。                                         ║
// ╚══════════════════════════════════════════════════════════╝

import type { BenchGroup } from '../../data/bench/benchPlans';
import type { FrameStats } from './BenchStats';

/** 網址參數解析的結果 */
export interface BenchQuery {
    /** BENCH_PLANS 的鍵 */
    plan: string;
    warmS: number;
    measureS: number;
}

/** 一組量完的結果 */
export interface BenchGroupResult {
    id: string;
    stats: FrameStats;
    /** 這一組播的回放檔與它實際的單位數（開始量的那一刻場上的單位數） */
    replay: string;
    units: number;
    /** 量測期間被切走而重來的次數 */
    restarts: number;
    /** 每秒取樣一次的 draw call、三角形數：中位數與最大值；舊管線沒有就是 null */
    drawCalls: { median: number; max: number } | null;
    triangles: { median: number; max: number } | null;
    /** 橋的四邊形數（每秒取樣）；橋還沒接上、或舊管線，就是 null */
    quads: { median: number; max: number } | null;
    /** 量測期間的貼圖上傳次數（穩態、其中以畫布為來源的）；舊管線沒有就是 null */
    uploads: { steady: number; steadyCanvas: number } | null;
    /** 量測期間 context 遺失與還原的次數；舊管線沒有就是 null */
    context: { lost: number; restored: number } | null;
}

export interface BenchState {
    plan: string;
    /** 下一組要跑的索引（＝已經跑完幾組） */
    index: number;
    results: BenchGroupResult[];
}

/** 回報開頭的環境資訊 */
export interface BenchEnv {
    userAgent: string;
    /** 網址的查詢字串（看得出新舊渲染器與其他旗標） */
    query: string;
    /** 渲染器的描述（window.__R3D__.state；舊管線寫 'canvas2d'） */
    renderer: string;
    devicePixelRatio: number;
    /** 主畫布與 GL 緩衝的像素尺寸（舊管線沒有 GL 緩衝：null） */
    canvas: { width: number; height: number };
    buffer: { width: number; height: number } | null;
    build: string;
    rules: string;
}

/**
 * 讀網址的查詢字串（例如 '?r3d=1&bench=auto&benchSec=3'）。
 * 沒有 bench 參數、或它不是 BENCH_PLANS 的鍵：回 null。暖機與量測秒數沒給、不是正數就用 BENCH_PARAM 的預設。
 */
export function parseBenchQuery(search: string): BenchQuery | null {
    void search;
    throw new Error('parseBenchQuery: not implemented');
}

/** 讀存下來的進度；沒有、壞掉、或是別的劇本的：回這個劇本的全新進度（index 0、沒有結果） */
export function loadBenchState(storage: Pick<Storage, 'getItem'>, plan: string): BenchState {
    void storage;
    void plan;
    throw new Error('loadBenchState: not implemented');
}

export function saveBenchState(storage: Pick<Storage, 'setItem'>, state: BenchState): void {
    void storage;
    void state;
    throw new Error('saveBenchState: not implemented');
}

/** 下一步：還有沒跑的組就回那一組，都跑完了回 null（出回報） */
export function nextBenchGroup(state: BenchState, groups: readonly BenchGroup[]): BenchGroup | null {
    void state;
    void groups;
    throw new Error('nextBenchGroup: not implemented');
}

/** 記下一組的結果，回新的進度（不改傳進來的那個） */
export function recordBenchResult(state: BenchState, result: BenchGroupResult): BenchState {
    void state;
    void result;
    throw new Error('recordBenchResult: not implemented');
}

/**
 * 把全部結果排成一份純文字（貼回對話用）。第一行固定是 'TACTICAL.OS bench <plan>'；
 * 接著環境各一行；每一組一段，含這一組的每個數字（中位 FPS、p95、1% low、最長一幀、曲線、draw call、三角形、
 * 四邊形、上傳、context、重來次數、回放檔與單位數）；沒有的數字寫 'n/a'。數字的小數位：FPS 與毫秒一位。
 */
export function formatBenchReport(state: BenchState, groups: readonly BenchGroup[], env: BenchEnv): string {
    void state;
    void groups;
    void env;
    throw new Error('formatBenchReport: not implemented');
}
