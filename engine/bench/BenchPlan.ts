// ╔══════════════════════════════════════════════════════════╗
// ║  BenchPlan — 自動量測的進度與回報文字（純函式）            ║
// ║  職責：讀網址參數、讀寫存在 sessionStorage 的進度、決定    ║
// ║        下一步（跑第幾組或出回報）、把全部結果排成一份      ║
// ║        可以貼回對話的文字。                                ║
// ║  上游：data/bench/benchPlans.ts（劇本與參數）；            ║
// ║        engine/bench/AutoBench.ts（在頁面上執行）。         ║
// ║  [ARCH] 不碰 window、document：儲存用傳進來的物件，        ║
// ║  node 測試直接跑。                                         ║
// ╚══════════════════════════════════════════════════════════╝

import type { AudioMemoryInfo } from '../audio/AudioEngine';
import { BENCH_PARAM, BENCH_PLANS, type BenchGroup } from '../../data/bench/benchPlans';
import type { BackendKnobs } from '../render3d/backend/BackendKnobs';
import type { FrameStats } from './BenchStats';

/** 網址參數解析的結果 */
export interface BenchQuery {
    /** BENCH_PLANS 的鍵 */
    plan: string;
    warmS: number;
    measureS: number;
}

/** 一個像素尺寸 */
export interface BenchSize {
    width: number;
    height: number;
}

/** 一組量測期間的補充數字（關橋對照用；舊的結果沒有這一項，回報就不印那幾行） */
export interface BenchGroupDetail {
    /** 這一組畫家橋開不開；沒讀到探針是 null */
    bridge: boolean | null;
    /** __R3D__.timing() 在量測期間的每幀平均（毫秒）；沒讀到探針是 null */
    r3dTiming: { captureMs: number; bridgeSyncMs: number; renderMs: number } | null;
    /** 主迴圈粗計時的每幀平均（毫秒）：模擬步進、整個繪製回呼 */
    loop: { simMs: number; drawMs: number };
    /** 量測期間 GL 緩衝尺寸（以像素數比大小）的最小與最大；沒讀到探針是 null */
    buffer: { min: BenchSize; max: BenchSize } | null;
    /** 量測結束時的畫質階層 */
    qualityTier: number;
    /** 戰鬥第幾秒、那一秒平均每幀幾毫秒 */
    battleSeconds?: { at: number; meanMs: number }[];
    /** 場上存活的單位數：量測開始與結束時各讀一次（單位數欄位 units 是回放開局的總數，量測期間會陣亡，存活數才會變） */
    alive?: { start: number; end: number };
    /** 這一組實際的場景緩衝設定（從 __R3D__.info() 讀）；舊結果沒有 */
    gl?: { sceneFormat: string; msaa: number; bloom: boolean; worldMaxDpr: number };
    /** 解碼後的音訊（量測結束時）；靜音參數下沒有 */
    audio?: AudioMemoryInfo;
    /** 畫家橋的來源圖貼圖：量測結束時的張數與位元組、量測期間位元組的最高值（每秒取樣）；沒讀到探針就沒有 */
    bridgeTextures?: { textures: number; bytes: number; peakBytes: number };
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
    /** 每秒取樣一次的 draw call、三角形數：中位數與最大值；沒讀到探針是 null */
    drawCalls: { median: number; max: number } | null;
    triangles: { median: number; max: number } | null;
    /** 橋的四邊形數（每秒取樣）；橋還沒接上就是 null */
    quads: { median: number; max: number } | null;
    /** 量測期間的貼圖上傳次數（穩態、其中以畫布為來源的）；沒讀到探針是 null */
    uploads: { steady: number; steadyCanvas: number } | null;
    /** 量測期間 context 遺失與還原的次數；沒讀到探針是 null */
    context: { lost: number; restored: number } | null;
    /** 補充數字；沒有這一項的結果（舊版）回報不印 */
    detail?: BenchGroupDetail;
}

/** 閃退線索：每次存進度時的一筆現況（沒有的數字不寫） */
export interface BenchTrailPoint {
    phase: string;
    seconds: number;
    /** 上一筆到這一筆之間：平均與最長一幀（毫秒） */
    meanFrameMs: number;
    maxFrameMs: number;
    textures?: number;
    textureBytes?: number;
    audioBytes?: number;
    canvasBytes?: number;
    contextLost?: number;
}

/** 這一組的線索：第一筆與最後 BENCH_PARAM.TRAIL_RECENT 筆 */
export interface BenchTrail {
    first: BenchTrailPoint;
    recent: BenchTrailPoint[];
}

export interface BenchState {
    plan: string;
    /** 下一組要跑的索引（＝已經跑完幾組） */
    index: number;
    results: BenchGroupResult[];
    /**
     * 開始跑、還沒記下結果的那一組的索引。頁面在一組中途死掉（分頁當掉後瀏覽器自動重載）時，
     * 重載後看到 startedIndex 等於 index，就知道上一次載入死在這一組（resolveCrashedStart）。
     */
    startedIndex?: number;
    /** 死在中途、被跳過的組（「id（死在哪一段第幾秒）」，依發生順序）；這些組沒有數字 */
    crashed?: string[];
    /** 量測中最後一次存下的位置（每 PROGRESS_SAVE_MS）：哪一組、暖機或量測、那一段的第幾秒 */
    lastProgress?: { index: number; phase: string; seconds: number; trail?: BenchTrail };
    /** 這一組跑的時候分頁曾轉到背景（使用者切走或鎖螢幕）的組索引：之後的重載算被系統回收，不算當掉 */
    hiddenIndex?: number;
    /** 因為分頁轉到背景後被重載而重跑的組（id，依發生順序） */
    evicted?: string[];
    /** 這份進度是哪個建置跑出來的（Replay.BUILD_ID）；讀進度時建置不同就當全新（不秀出上一版存的結果） */
    build?: string;
}

/** 回報開頭的環境資訊 */
export interface BenchEnv {
    userAgent: string;
    /** 網址的查詢字串（看得出開了哪些旗標） */
    query: string;
    /** 渲染器的描述（window.__R3D__.state） */
    renderer: string;
    devicePixelRatio: number;
    /** 主畫布與 GL 緩衝的像素尺寸（沒讀到探針：null） */
    canvas: { width: number; height: number };
    buffer: { width: number; height: number } | null;
    build: string;
    rules: string;
    /** 畫質階層與繪製 DPR 的解析結果（哪裡釘的）；沒給就不印那一行 */
    quality?: { tier: number; renderDpr: number; pinnedBy: string };
    /** 報告頁上渲染器預設的場景緩衝格式與多重取樣（沒有 GL 就不印） */
    scene?: { sceneFormat: string; msaa: number };
}

const FIXED_DECIMALS = 1;
const NA_TEXT = 'n/a';
/** 每幀毫秒（模擬、繪製、各段）顯示到小數第幾位：這幾個數字常在 0.1～3 之間，要兩位 */
const TIMING_DECIMALS = 2;

function parsePositiveParam(raw: string | null, fallback: number): number {
    if (raw === null || raw.trim() === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : fallback;
}

function freshBenchState(plan: string, build?: string): BenchState {
    return build === undefined ? { plan, index: 0, results: [] } : { plan, index: 0, results: [], build };
}

function formatMetric(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(FIXED_DECIMALS);
}

function formatSize(size: BenchSize): string {
    return `${size.width}x${size.height}`;
}

/** 補充數字的幾行（沒有 detail 的舊結果不印） */
function formatDetailLines(detail: BenchGroupDetail): string[] {
    const t = detail.r3dTiming;
    const b = detail.buffer;
    const lines = [
        `  bridge: ${detail.bridge === null ? NA_TEXT : detail.bridge ? 'ON' : 'OFF'} | quality tier at end: ${detail.qualityTier}${detail.alive ? ` | alive units: start ${detail.alive.start} / end ${detail.alive.end}` : ''}`,
        `  r3d ms/frame: ${t ? `capture ${t.captureMs.toFixed(TIMING_DECIMALS)} | bridgeSync ${t.bridgeSyncMs.toFixed(TIMING_DECIMALS)} | render ${t.renderMs.toFixed(TIMING_DECIMALS)}` : NA_TEXT}`,
        `  loop ms/frame: sim ${detail.loop.simMs.toFixed(TIMING_DECIMALS)} | draw callback ${detail.loop.drawMs.toFixed(TIMING_DECIMALS)}`,
        `  buffer during measure: ${b ? `min ${formatSize(b.min)} / max ${formatSize(b.max)}` : NA_TEXT}`,
    ];
    if (detail.gl) lines.push(`  scene buffer: ${detail.gl.sceneFormat} | MSAA ${detail.gl.msaa} | bloom ${detail.gl.bloom ? 'on' : 'off'} | world DPR cap ${detail.gl.worldMaxDpr}`);
    if (detail.battleSeconds) lines.push(`  ms by battle second: ${detail.battleSeconds.map((s) => `${s.at}:${Math.round(s.meanMs)}`).join(' ')}`);
    const bt = detail.bridgeTextures;
    if (bt) lines.push(`  bridge textures: end ${bt.textures} (${(bt.bytes / BENCH_PARAM.BYTES_PER_MB).toFixed(TIMING_DECIMALS)} MB) | peak ${(bt.peakBytes / BENCH_PARAM.BYTES_PER_MB).toFixed(TIMING_DECIMALS)} MB`);
    const au = detail.audio;
    if (au) lines.push(`  audio: ${au.sampleRate} Hz | ${au.state} | decoded ${au.buffers} (${(au.bytes / BENCH_PARAM.BYTES_PER_MB).toFixed(TIMING_DECIMALS)} MB) | failed ${au.failed}`);
    return lines;
}

/** 這一組要的建立時旋鈕（沒有要求的欄位不寫） */
export function groupBackendKnobs(group: BenchGroup): BackendKnobs {
    const knobs: BackendKnobs = {};
    if (group.msaa !== undefined) knobs.msaa = group.msaa;
    if (group.sceneHdr !== undefined) knobs.hdr = group.sceneHdr;
    if (group.bloom !== undefined) knobs.bloom = group.bloom;
    if (group.shadows !== undefined) knobs.shadows = group.shadows;
    if (group.atmosphere !== undefined) knobs.atmosphere = group.atmosphere;
    return knobs;
}

/** 這一組開始前網址該長怎樣：整份劇本用到的旗標裡，這一組要的設好、其餘拿掉。和現在一樣就回 null */
export function groupQueryUrl(href: string, groups: readonly BenchGroup[], group: BenchGroup): string | null {
    const url = new URL(href);
    let changed = false;
    for (const key of new Set(groups.flatMap((g) => Object.keys(g.query ?? {})))) {
        const want = group.query?.[key] ?? null;
        if (url.searchParams.get(key) === want) continue;
        if (want === null) url.searchParams.delete(key);
        else url.searchParams.set(key, want);
        changed = true;
    }
    return changed ? url.href : null;
}

/** 旋鈕存進 sessionStorage 的字串；沒有任何旋鈕是空字串（＝不存） */
export function serializeBackendKnobs(knobs: BackendKnobs): string {
    return Object.keys(knobs).length === 0 ? '' : JSON.stringify(knobs);
}

function formatPair(pair: { median: number; max: number } | null): string {
    return pair ? `median ${formatMetric(pair.median)} / max ${formatMetric(pair.max)}` : NA_TEXT;
}

/**
 * 讀網址的查詢字串（例如 '?bench=auto&benchSec=3'）。
 * 沒有 bench 參數、或它不是 BENCH_PLANS 的鍵：回 null。暖機與量測秒數沒給、不是正數就用 BENCH_PARAM 的預設。
 */
export function parseBenchQuery(search: string): BenchQuery | null {
    const params = new URLSearchParams(search);
    const plan = params.get(BENCH_PARAM.QUERY_PLAN);
    if (!plan || !Object.prototype.hasOwnProperty.call(BENCH_PLANS, plan)) return null;
    return {
        plan,
        warmS: parsePositiveParam(params.get(BENCH_PARAM.QUERY_WARM_S), BENCH_PARAM.WARM_S),
        measureS: parsePositiveParam(params.get(BENCH_PARAM.QUERY_MEASURE_S), BENCH_PARAM.MEASURE_S),
    };
}

/** 讀存下來的進度；沒有、壞掉、或是別的劇本的：回這個劇本的全新進度（index 0、沒有結果） */
export function loadBenchState(storage: Pick<Storage, 'getItem'>, plan: string, build?: string): BenchState {
    const raw = storage.getItem(BENCH_PARAM.STORAGE_KEY);
    if (!raw) return freshBenchState(plan, build);
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return freshBenchState(plan, build);
        const rec = parsed as Partial<BenchState>;
        if (rec.plan !== plan) return freshBenchState(plan, build);
        // 換了建置（例如重新部署後在同一個分頁再開同一個劇本）：上一版的結果不能算這一版的
        if (build !== undefined && rec.build !== build) return freshBenchState(plan, build);
        if (typeof rec.index !== 'number' || !Number.isInteger(rec.index) || rec.index < 0) return freshBenchState(plan, build);
        if (!Array.isArray(rec.results)) return freshBenchState(plan, build);
        const state: BenchState = { plan, index: rec.index, results: rec.results };
        if (typeof rec.build === 'string') state.build = rec.build;
        if (typeof rec.startedIndex === 'number') state.startedIndex = rec.startedIndex;
        if (Array.isArray(rec.crashed)) state.crashed = rec.crashed.filter((id): id is string => typeof id === 'string');
        if (Array.isArray(rec.evicted)) state.evicted = rec.evicted.filter((id): id is string => typeof id === 'string');
        if (typeof rec.hiddenIndex === 'number') state.hiddenIndex = rec.hiddenIndex;
        const p = rec.lastProgress;
        if (p && typeof p.index === 'number' && typeof p.phase === 'string' && typeof p.seconds === 'number') state.lastProgress = p;
        return state;
    } catch {
        return freshBenchState(plan, build);
    }
}

export function saveBenchState(storage: Pick<Storage, 'setItem'>, state: BenchState): void {
    storage.setItem(BENCH_PARAM.STORAGE_KEY, JSON.stringify(state));
}

/** 下一步：還有沒跑的組就回那一組，都跑完了回 null（出回報） */
export function nextBenchGroup(state: BenchState, groups: readonly BenchGroup[]): BenchGroup | null {
    return state.index >= 0 && state.index < groups.length ? groups[state.index] : null;
}

/** 記下一組的結果，回新的進度（不改傳進來的那個） */
export function recordBenchResult(state: BenchState, result: BenchGroupResult): BenchState {
    const next: BenchState = {
        plan: state.plan,
        index: state.index + 1,
        results: [...state.results, result],
    };
    if (state.crashed) next.crashed = state.crashed;
    if (state.evicted) next.evicted = state.evicted;
    if (state.build !== undefined) next.build = state.build;
    return next;
}

/** 這一組要開始跑了：記下索引（跑完由 recordBenchResult 清掉） */
export function markGroupStarted(state: BenchState): BenchState {
    return { ...state, startedIndex: state.index };
}

/** 加一筆線索，回新的（不改傳進來的那個） */
export function extendTrail(trail: BenchTrail | undefined, point: BenchTrailPoint): BenchTrail {
    if (!trail) return { first: point, recent: [point] };
    return { first: trail.first, recent: [...trail.recent, point].slice(-BENCH_PARAM.TRAIL_RECENT) };
}

function formatTrail(trail: BenchTrail): string {
    const mb = (bytes: number | undefined): string => (bytes === undefined ? NA_TEXT : (bytes / BENCH_PARAM.BYTES_PER_MB).toFixed(FIXED_DECIMALS));
    const row = (name: string, p: BenchTrailPoint): string =>
        `    ${name} ${p.phase} ${p.seconds}s | frame mean ${p.meanFrameMs.toFixed(FIXED_DECIMALS)} max ${p.maxFrameMs.toFixed(FIXED_DECIMALS)} ms`
        + ` | bridge textures ${p.textures ?? NA_TEXT} (${mb(p.textureBytes)} MB) | page canvases ${mb(p.canvasBytes)} MB | audio ${mb(p.audioBytes)} MB | context lost ${p.contextLost ?? NA_TEXT}`;
    return ['', row('first', trail.first), ...trail.recent.map((p) => row('last', p))].join('\n');
}

/**
 * 上一次載入死在這一組中途（startedIndex 等於 index）：把它記成 crashed、跳到下一組，回新的進度；
 * 不是的話原樣回傳（同一個物件）。手動重新整理也會被當成死掉（量測中不要手動重整）。
 */
export function resolveCrashedStart(state: BenchState, groups: readonly BenchGroup[]): BenchState {
    if (state.startedIndex !== state.index || state.index >= groups.length) return state;
    const id = groups[state.index].id;
    const base: BenchState = { plan: state.plan, index: state.index, results: state.results };
    if (state.build !== undefined) base.build = state.build;
    if (state.crashed) base.crashed = state.crashed;
    if (state.evicted) base.evicted = state.evicted;
    // 這一組跑的時候分頁轉到過背景：重載多半是系統回收背景分頁，不算當掉，同一組重跑
    if (state.hiddenIndex === state.index) return { ...base, evicted: [...(state.evicted ?? []), id] };
    const p = state.lastProgress && state.lastProgress.index === state.index ? state.lastProgress : null;
    const where = p ? `${id} (died in ${p.phase}, about ${p.seconds}s into the group)${p.trail ? formatTrail(p.trail) : ''}` : `${id} (died before the first progress save)`;
    return { ...base, index: state.index + 1, crashed: [...(state.crashed ?? []), where] };
}

/**
 * 把全部結果排成一份純文字（貼回對話用）。第一行固定是 'TACTICAL.OS bench <plan>'；
 * 接著環境各一行；每一組一段，含這一組的每個數字（中位 FPS、p95、1% low、最長一幀、曲線、draw call、三角形、
 * 四邊形、上傳、context、重來次數、回放檔與單位數）；沒有的數字寫 'n/a'。數字的小數位：FPS 與毫秒一位。
 */
export function formatBenchReport(state: BenchState, groups: readonly BenchGroup[], env: BenchEnv): string {
    const lines: string[] = [
        `TACTICAL.OS bench ${state.plan}`,
        `UA: ${env.userAgent}`,
        `Query: ${env.query}`,
        `Renderer: ${env.renderer}`,
        `DPR: ${env.devicePixelRatio} | Canvas: ${env.canvas.width}x${env.canvas.height} | Buffer: ${env.buffer ? `${env.buffer.width}x${env.buffer.height}` : NA_TEXT}`,
        `Build: ${env.build} | Rules: ${env.rules}`,
    ];
    if (env.scene) lines.push(`Scene buffer (renderer default on this page): ${env.scene.sceneFormat} | MSAA ${env.scene.msaa}`);
    if (env.quality) {
        lines.push(`Quality: tier ${env.quality.tier} | render DPR ${env.quality.renderDpr} | pinned by ${env.quality.pinnedBy}`);
    }

    if (state.crashed && state.crashed.length > 0) {
        lines.push(`CRASHED (page died mid-group and the tab reloaded while it stayed in front; group skipped, no numbers): ${state.crashed.join(', ')}`);
    }
    if (state.evicted && state.evicted.length > 0) {
        lines.push(`RE-RUN (tab went to the background, then reloaded; counted as evicted, not crashed): ${state.evicted.join(', ')}`);
    }

    const groupById = new Map<string, BenchGroup>();
    for (const g of groups) groupById.set(g.id, g);

    for (const res of state.results) {
        const group = groupById.get(res.id);
        const label = group ? group.label : res.id;
        const s = res.stats;
        const curveText = s.curve.length > 0
            ? s.curve.map((v) => v.toFixed(FIXED_DECIMALS)).join(', ')
            : NA_TEXT;
        const meanFpsText = s.seconds > 0 ? (s.frames / s.seconds).toFixed(FIXED_DECIMALS) : NA_TEXT;
        const uploadsText = res.uploads
            ? `steady ${res.uploads.steady} (canvas ${res.uploads.steadyCanvas})`
            : NA_TEXT;
        const contextText = res.context
            ? `lost ${res.context.lost} / restored ${res.context.restored}`
            : NA_TEXT;

        lines.push(
            '',
            `[${res.id}] ${label} (${res.replay}, ${res.units} units)`,
            `  frames: ${s.frames} (${s.seconds.toFixed(FIXED_DECIMALS)} s) | restarts: ${res.restarts}`,
            `  mean fps: ${meanFpsText} (frames / seconds; the median is capped by a 60 Hz display)`,
            `  fps: median ${s.medianFps.toFixed(FIXED_DECIMALS)} | 1% low ${s.low1Fps.toFixed(FIXED_DECIMALS)} | p95 ${s.p95FrameMs.toFixed(FIXED_DECIMALS)} ms | max ${s.maxFrameMs.toFixed(FIXED_DECIMALS)} ms`,
            `  curve: ${curveText}`,
            `  drawCalls: ${formatPair(res.drawCalls)}`,
            `  triangles: ${formatPair(res.triangles)}`,
            `  quads: ${formatPair(res.quads)}`,
            `  uploads: ${uploadsText}`,
            `  context: ${contextText}`,
        );
        if (res.detail) lines.push(...formatDetailLines(res.detail));
    }

    return lines.join('\n');
}
