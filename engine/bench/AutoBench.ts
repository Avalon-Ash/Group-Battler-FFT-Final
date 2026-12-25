// ╔══════════════════════════════════════════════════════════╗
// ║  AutoBench — 自動量測頁的執行器（?bench=<plan>）           ║
// ║  職責：依劇本逐組載入固定回放、暖機並收集幀間隔與渲染探針、║
// ║        每組完成存入 sessionStorage 後重載，全部完成後顯示  ║
// ║        純文字回報面板與複製按鈕。                          ║
// ║  上游：index.tsx（帶 bench 查詢參數時動態 import 啟動）；  ║
// ║        data/bench/benchPlans.ts、engine/bench/BenchPlan.ts、║
// ║        engine/bench/BenchSegment.ts、BenchStats.ts。       ║
// ║  [ARCH] 引擎從 engine/core/ActiveEngine 拿（正式建置也有； ║
// ║  window.__TACTICAL_ENGINE__ 只在開發模式才掛）。           ║
// ║  [ARCH] 出錯（引擎沒就緒、回放檔讀不到）要寫在畫面上：     ║
// ║  使用者在手機上看不到主控台。                              ║
// ║  [ARCH] 只在網址帶 bench 參數時載入，不進進入點。不 import ║
// ║  three 或 Render3D，只呼叫 Render3DGate.whenWorldReady     ║
// ║  （ADR 0041 第 7 條），其餘探針只從 window.__R3D__ 讀。    ║
// ║  狀態掛在 window.__BENCH__ 供 tools/ui-e2e/bench-check.mjs ║
// ║  驗收。DOM 面板直接建元素、樣式集中於檔內具名常數，不新增  ║
// ║  CSS 檔。                                                  ║
// ╚══════════════════════════════════════════════════════════╝

import { RENDER_QUALITY } from '../../constants';
import { AUDIO } from '../../constants/audio';
import { BENCH_PARAM, BENCH_PLANS, type BenchGroup } from '../../data/bench/benchPlans';
import type { GameEngine } from '../game';
import { activeEngine } from '../core/ActiveEngine';
import { BUILD_ID, RULES_ID, startReplay } from '../core/Replay';
import { fetchPublicReplay } from '../presentation/ReplayIO';
import { loopTiming } from '../core/LoopTiming';
import { getQualityTier, getRenderDpr, setPinnedTier } from '../renderers/RenderQuality';
import {
    extendTrail, formatBenchReport, groupBackendKnobs, groupQueryUrl, loadBenchState, markGroupStarted, nextBenchGroup, parseBenchQuery, recordBenchResult, resolveCrashedStart, saveBenchState, serializeBackendKnobs,
    type BenchEnv, type BenchGroupDetail, type BenchGroupResult, type BenchQuery, type BenchSize, type BenchState, type BenchTrail,
} from './BenchPlan';
import type { BackendKnobs } from '../render3d/backend/BackendKnobs';
import { whenWorldReady } from '../render3d/Render3DGate';
import { peekSharedAudioEngine } from '../audio/AudioEngine';
import { BenchSegment, type BenchPhase } from './BenchSegment';
import { frameStats } from './BenchStats';
import { BenchWakeLock } from './BenchWakeLock';

interface R3DProbeInfo {
    calls?: number;
    triangles?: number;
    bufferW?: number;
    bufferH?: number;
    contextLost?: number;
    contextRestored?: number;
    uploads?: {
        loading?: number;
        steady?: number;
        steadyCanvas?: number;
        restore?: number;
    };
    bridge?: {
        quads?: number;
        textures?: number;
        bytes?: number;
    };
    hdr?: boolean;
    msaa?: number;
    bloom?: boolean;
    worldMaxDpr?: number;
}

interface R3DProbe {
    readonly state: string;
    readonly frames?: number;
    info?: () => R3DProbeInfo;
    /** 世界閘門的進度；還沒開始載是 null */
    load?: () => { state: string } | null;
    /** 每幀各段的平均耗時（毫秒；resetTiming 之後累計） */
    timing?: () => { captureMs: number; bridgeSyncMs: number; renderMs: number };
    resetTiming?: () => void;
    /** 畫家橋整個跑不跑（Render3D 探針） */
    setBridgeEnabled?: (enabled: boolean) => void;
    /** 單獨不畫某一層（Render3D 探針） */
    setLayerVisible?: (layer: string, visible: boolean) => void;
    /** 3D 場景緩衝倍率（Render3D 探針） */
    setBufferScale?: (scale: number) => void;
    /** 受限裝置的世界 DPR 上限（Render3D 探針） */
    setWorldMaxDpr?: (dpr: number) => void;
}

interface BenchGlobal {
    phase: 'running' | 'report';
    state: BenchState;
    report: string | null;
}

type BenchWindow = Window & {
    __R3D__?: R3DProbe;
    __BENCH__?: BenchGlobal;
};

/** 每秒取樣一次 GL 探針（毫秒） */
const SAMPLE_INTERVAL_MS = 1000;
/** 畫布一個像素的位元組（RGBA8） */
const BYTES_PER_PIXEL = 4;
/** 進度面板文字更新間隔（毫秒），避免每幀重排 DOM */
const PROGRESS_UPDATE_MS = 200;
/** 等待引擎與渲染器就緒的輪詢間隔（毫秒） */
const READY_POLL_MS = 50;
/** 等待引擎與渲染器就緒的上限（毫秒）；世界閘門還在載入的時間不算：閘門的下載與等顯示卡有上限，著色器暖機沒有，卡在暖機時這裡也會一直等 */
const READY_TIMEOUT_MS = 30000;
/** 秒轉分 */
const SECONDS_PER_MINUTE = 60;
/** 頁面文字（全英文，符合專案 UI 規則） */
const LABELS = {
    REPORT_TITLE: 'BENCHMARK REPORT',
    COPY_IDLE: 'COPY REPORT',
    COPY_DONE: 'COPIED',
    COPY_FALLBACK: 'TEXT SELECTED - COPY MANUALLY',
    RESTART: 'RUN AGAIN',
    FAILED: 'BENCH FAILED',
} as const;

/** 內嵌樣式常數（集中定義顏色與尺寸，符合 MagicNumberBudget / ColorLiteralBudget） */
const STYLES = {
    PROGRESS_BOX: [
        'position:fixed',
        'top:12px',
        'left:12px',
        'z-index:99999',
        'pointer-events:none',
        'padding:10px 14px',
        'border-radius:8px',
        'background:rgba(2,6,23,0.86)',
        'color:#e2e8f0',
        'border:1px solid rgba(148,163,184,0.35)',
        'font:12px/1.45 "JetBrains Mono",ui-monospace,monospace',
        'white-space:pre',
    ].join(';'),
    REPORT_BACKDROP: [
        'position:fixed',
        'inset:0',
        'z-index:99999',
        'display:flex',
        'flex-direction:column',
        'gap:12px',
        'padding:16px',
        'background:rgba(2,6,23,0.94)',
        'color:#e2e8f0',
        'font-family:"JetBrains Mono",ui-monospace,monospace',
        'box-sizing:border-box',
    ].join(';'),
    REPORT_HEADER: [
        'display:flex',
        'align-items:center',
        'justify-content:space-between',
        'gap:12px',
        'flex-shrink:0',
    ].join(';'),
    REPORT_TITLE: [
        'font-size:14px',
        'font-weight:700',
        'letter-spacing:0.06em',
        'color:#f8fafc',
    ].join(';'),
    COPY_BUTTON: [
        'padding:10px 16px',
        'border-radius:6px',
        'border:1px solid #38bdf8',
        'background:#0284c7',
        'color:#f8fafc',
        'font:700 12px/1 "JetBrains Mono",ui-monospace,monospace',
        'letter-spacing:0.04em',
        'cursor:pointer',
    ].join(';'),
    REPORT_PRE: [
        'flex:1',
        'margin:0',
        'padding:12px',
        'overflow:auto',
        'border-radius:8px',
        'border:1px solid rgba(148,163,184,0.3)',
        'background:#0f172a',
        'color:#e2e8f0',
        'font:12px/1.5 "JetBrains Mono",ui-monospace,monospace',
        'user-select:text',
        '-webkit-user-select:text',
        'white-space:pre-wrap',
        'word-break:break-word',
    ].join(';'),
} as const;

let launched = false;
/** 螢幕喚醒鎖：每次載入（每組跑完會重新載入）都重新取得 */
const wakeLock = new BenchWakeLock();

function benchWindow(): BenchWindow {
    return window as BenchWindow;
}


function readProbeInfo(): R3DProbeInfo | null {
    const r3d = benchWindow().__R3D__;
    if (!r3d || typeof r3d.info !== 'function') return null;
    return r3d.info();
}

/** 把這個劇本要求釘的畫質階層釘上（沒有要求就不動）；回報用的「哪裡釘的」字串 */
function applyQualityPin(group: BenchGroup | undefined): string {
    if (group?.pinTier !== undefined) {
        setPinnedTier(group.pinTier);
        return `plan (tier ${group.pinTier})`;
    }
    return new URLSearchParams(window.location.search).has(RENDER_QUALITY.QUERY_KEY) ? 'URL ?quality' : 'nothing (adaptive)';
}

function summarizeSamples(samples: readonly number[]): { median: number; max: number } | null {
    if (samples.length === 0) return null;
    const sorted = [...samples].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return { median, max: sorted[sorted.length - 1] };
}

function formatDuration(seconds: number): string {
    const clamped = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(clamped / SECONDS_PER_MINUTE);
    const secs = clamped % SECONDS_PER_MINUTE;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function waitForReady(needEngine: boolean): Promise<GameEngine | null> {
    return new Promise((resolve, reject) => {
        let deadline = Date.now() + READY_TIMEOUT_MS;
        const poll = () => {
            const canvas = document.querySelector('canvas');
            const canvasReady = canvas !== null && canvas.width > 0 && canvas.height > 0;
            const engine = activeEngine.get();
            const engineReady = !needEngine || (engine !== null && engine.renderer !== undefined);
            const r3d = benchWindow().__R3D__;
            const r3dReady = (r3d?.frames ?? 0) > 0 && (r3d?.info?.().bufferW ?? 0) > 0;
            if (canvasReady && engineReady && r3dReady) {
                resolve(engine);
                return;
            }
            if (r3d?.load?.()?.state === 'loading') deadline = Date.now() + READY_TIMEOUT_MS;
            if (Date.now() >= deadline) {
                reject(new Error(`AutoBench: timed out waiting for readiness (canvas=${canvasReady}, engine=${engineReady}, r3d=${r3dReady})`));
                return;
            }
            window.setTimeout(poll, READY_POLL_MS);
        };
        poll();
    });
}

/** 探針資料裡的場景緩衝設定（探針沒有這幾個欄位就是 undefined） */
function sceneOf(info: R3DProbeInfo | null): BenchGroupDetail['gl'] {
    if (!info || typeof info.hdr !== 'boolean' || typeof info.msaa !== 'number') return undefined;
    return { sceneFormat: info.hdr ? 'HalfFloat' : 'UnsignedByte (RGBA8)', msaa: info.msaa, bloom: info.bloom !== false, worldMaxDpr: info.worldMaxDpr ?? 0 };
}

function collectEnv(pinnedBy: string): BenchEnv {
    const canvas = document.querySelector('canvas');
    const info = readProbeInfo();
    const buffer = info && typeof info.bufferW === 'number' && typeof info.bufferH === 'number'
        ? { width: info.bufferW, height: info.bufferH }
        : null;
    return {
        userAgent: navigator.userAgent,
        query: window.location.search,
        renderer: benchWindow().__R3D__?.state ?? '',
        devicePixelRatio: window.devicePixelRatio || 1,
        canvas: { width: canvas?.width ?? 0, height: canvas?.height ?? 0 },
        buffer,
        build: BUILD_ID,
        rules: RULES_ID,
        quality: { tier: getQualityTier(), renderDpr: getRenderDpr(), pinnedBy },
        scene: sceneOf(info),
    };
}

function mountProgressOverlay(): HTMLDivElement {
    const el = document.createElement('div');
    el.setAttribute('data-bench-progress', '');
    el.setAttribute('style', STYLES.PROGRESS_BOX);
    document.body.appendChild(el);
    return el;
}

function updateProgressOverlay(
    el: HTMLDivElement,
    groupIndex: number,
    totalGroups: number,
    group: BenchGroup,
    phase: BenchPhase,
    progress: number,
    restarts: number,
    query: BenchQuery,
): void {
    const groupDurationS = query.warmS + query.measureS;
    const remainingS = (1 - progress) * groupDurationS + (totalGroups - 1 - groupIndex) * groupDurationS;
    const pct = Math.round(progress * 100);
    el.textContent = [
        `BENCH ${groupIndex + 1}/${totalGroups}: ${group.label}`,
        `STATUS: ${phase.toUpperCase()} (${pct}%) | ETA ${formatDuration(remainingS)}`,
        `RESTARTS: ${restarts}`,
        wakeLock.status,
    ].join('\n');
}

function selectElementText(el: HTMLElement): void {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);
}

function mountReportOverlay(report: string): void {
    const backdrop = document.createElement('div');
    backdrop.setAttribute('style', STYLES.REPORT_BACKDROP);

    const header = document.createElement('div');
    header.setAttribute('style', STYLES.REPORT_HEADER);

    const title = document.createElement('div');
    title.setAttribute('style', STYLES.REPORT_TITLE);
    title.textContent = LABELS.REPORT_TITLE;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.setAttribute('data-bench-copy', '');
    copyBtn.setAttribute('style', STYLES.COPY_BUTTON);
    copyBtn.textContent = LABELS.COPY_IDLE;

    const pre = document.createElement('pre');
    pre.setAttribute('data-bench-report', '');
    pre.setAttribute('style', STYLES.REPORT_PRE);
    pre.textContent = report;

    copyBtn.addEventListener('click', () => {
        const fallbackSelect = () => {
            selectElementText(pre);
            copyBtn.textContent = LABELS.COPY_FALLBACK;
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(report).then(() => {
                copyBtn.textContent = LABELS.COPY_DONE;
            }, fallbackSelect);
        } else {
            fallbackSelect();
        }
    });

    // 進度存在這個分頁的 sessionStorage：要重跑就清掉再重新載入
    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.setAttribute('data-bench-restart', '');
    restartBtn.setAttribute('style', STYLES.COPY_BUTTON);
    restartBtn.textContent = LABELS.RESTART;
    restartBtn.addEventListener('click', () => {
        window.sessionStorage.removeItem(BENCH_PARAM.STORAGE_KEY);
        window.location.reload();
    });

    header.append(title, restartBtn, copyBtn);
    backdrop.append(header, pre);
    document.body.appendChild(backdrop);
}

async function runGroup(query: BenchQuery, state: BenchState, groups: readonly BenchGroup[], group: BenchGroup): Promise<void> {
    const overlay = mountProgressOverlay();
    benchWindow().__BENCH__ = { phase: 'running', state, report: null };
    updateProgressOverlay(overlay, state.index, groups.length, group, 'warming', 0, 0, query);

    const [loaded, engine] = await Promise.all([
        fetchPublicReplay(group.replay),
        waitForReady(true),
    ]);
    if (!engine) throw new Error('AutoBench: engine unavailable');

    // 這一組的條件（暖機之前就套上，暖機與量測同一個條件）：畫質階層釘住、畫家橋開或關
    applyQualityPin(group);
    const r3d = benchWindow().__R3D__;
    if (group.bridge !== undefined) {
        if (!r3d || typeof r3d.setBridgeEnabled !== 'function') throw new Error('AutoBench: this group switches the painter bridge, but the renderer probe cannot');
        r3d.setBridgeEnabled(group.bridge);
    }

    for (const layer of group.hide ?? []) {
        if (!r3d || typeof r3d.setLayerVisible !== 'function') throw new Error('AutoBench: this group hides a layer, but the renderer probe cannot');
        r3d.setLayerVisible(layer, false);
    }
    if (group.worldDpr !== undefined) {
        if (!r3d || typeof r3d.setWorldMaxDpr !== 'function') throw new Error('AutoBench: this group sets the world DPR cap, but the renderer probe cannot');
        r3d.setWorldMaxDpr(group.worldDpr);
    }

    // 每組都會重載頁面，加了不必還原
    if (group.uiBlur === false) {
        const style = document.createElement('style');
        style.textContent = '*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}';
        document.head.appendChild(style);
    }
    if (group.bufferScale !== undefined) {
        if (!r3d || typeof r3d.setBufferScale !== 'function') throw new Error('AutoBench: this group scales the GL buffer, but the renderer probe cannot');
        r3d.setBufferScale(group.bufferScale);
    }

    if (!(await whenWorldReady(engine))) throw new Error('AutoBench: the 3D renderer did not start');
    engine.matchFlow?.setShowcase(false);
    startReplay(engine, loaded.file);

    const segment = new BenchSegment(query.warmS * 1000, query.measureS * (group.measureScale ?? 1) * 1000, BENCH_PARAM.HIDDEN_GAP_MS);
    // 分頁轉到背景：記下這一組（之後的重載算被系統回收，不算當掉）
    // 回到前景就清掉：之後在前景死掉仍算當掉
    const markHidden = () => patchStoredState((s) => {
        if (document.hidden) return { ...s, hiddenIndex: state.index };
        const { hiddenIndex: _cleared, ...rest } = s;
        return rest;
    });
    const markPageHide = () => patchStoredState((s) => ({ ...s, hiddenIndex: state.index }));
    document.addEventListener('visibilitychange', markHidden);
    window.addEventListener('pagehide', markPageHide);
    let lastSaveMs = 0;
    let trail: BenchTrail | undefined;
    let trailFrames = 0;
    let trailMaxMs = 0;
    let trailStartMs = 0;
    let prevFrameMs = 0;
    let bridgePeakBytes = 0;
    const callSamples: number[] = [];
    const triSamples: number[] = [];
    const quadSamples: number[] = [];
    /** 戰鬥第幾秒 → 那一秒的幀數與總毫秒：同一份回放可以跨組逐秒對照 */
    const battleSeconds = new Map<number, { frames: number; ms: number }>();
    /** 量測期間 GL 緩衝尺寸的最小與最大（以像素數比；每秒取樣一次） */
    let bufferMin: BenchSize | null = null;
    let bufferMax: BenchSize | null = null;

    let measuringStarted = false;
    /** 回放開局的單位總數（snapshot 裡的）：量測期間不變。engine.agents.length 是現在存活的數，量測一開始的那一刻剛好有人陣亡就差 1～3 */
    const replayUnits = loaded.file.start.snapshot.units.length;
    let aliveAtStart = engine.agents.length;
    let lastSampleMs = 0;
    let lastUiMs = 0;
    let hasProbeAtStart = false;
    let startSteady = 0;
    let startSteadyCanvas = 0;
    let startLost = 0;
    let startRestored = 0;

    const pushProbeSample = (info: R3DProbeInfo) => {
        if (typeof info.calls === 'number') callSamples.push(info.calls);
        if (typeof info.triangles === 'number') triSamples.push(info.triangles);
        if (typeof info.bridge?.quads === 'number') quadSamples.push(info.bridge.quads);
        if (typeof info.bridge?.bytes === 'number') bridgePeakBytes = Math.max(bridgePeakBytes, info.bridge.bytes);
        if (typeof info.bufferW === 'number' && typeof info.bufferH === 'number') {
            const size = { width: info.bufferW, height: info.bufferH };
            const area = size.width * size.height;
            if (!bufferMin || area < bufferMin.width * bufferMin.height) bufferMin = size;
            if (!bufferMax || area > bufferMax.width * bufferMax.height) bufferMax = size;
        }
    };

    const tick = (nowMs: number) => {
        if (!engine.commands.replay?.active) {
            engine.matchFlow?.setShowcase(false);
            startReplay(engine, loaded.file);
        }

        const phase = segment.frame(nowMs, document.hidden);

        if (phase === 'warming') {
            if (measuringStarted) {
                measuringStarted = false;
                hasProbeAtStart = false;
                callSamples.length = 0;
                triSamples.length = 0;
                quadSamples.length = 0;
                bufferMin = null;
                bufferMax = null;
            }
        } else {
            if (!measuringStarted) {
                measuringStarted = true;
                aliveAtStart = engine.agents.length;
                lastSampleMs = nowMs;
                callSamples.length = 0;
                triSamples.length = 0;
                quadSamples.length = 0;
                bufferMin = null;
                bufferMax = null;
                r3d?.resetTiming?.();
                loopTiming.reset();
                const info = readProbeInfo();
                if (info) {
                    hasProbeAtStart = true;
                    startSteady = info.uploads?.steady ?? 0;
                    startSteadyCanvas = info.uploads?.steadyCanvas ?? 0;
                    startLost = info.contextLost ?? 0;
                    startRestored = info.contextRestored ?? 0;
                    pushProbeSample(info);
                } else {
                    hasProbeAtStart = false;
                }
            } else if (nowMs - lastSampleMs >= SAMPLE_INTERVAL_MS) {
                lastSampleMs = nowMs;
                const info = readProbeInfo();
                if (info) pushProbeSample(info);
            }
        }

        if (prevFrameMs > 0) {
            if (phase === 'measuring') {
                const at = Math.floor(engine.battleTime);
                const sec = battleSeconds.get(at) ?? { frames: 0, ms: 0 };
                sec.frames++;
                sec.ms += nowMs - prevFrameMs;
                battleSeconds.set(at, sec);
            }
            trailFrames++;
            trailMaxMs = Math.max(trailMaxMs, nowMs - prevFrameMs);
        } else {
            trailStartMs = nowMs;
        }
        prevFrameMs = nowMs;
        if (nowMs - lastSaveMs >= BENCH_PARAM.PROGRESS_SAVE_MS) {
            lastSaveMs = nowMs;
            // progress() 是暖機加量測合起來的比例：換回這一組開始後的秒數
            const seconds = Math.round(segment.progress() * (query.warmS + query.measureS * (group.measureScale ?? 1)));
            const now = readProbeInfo();
            trail = extendTrail(trail, {
                phase, seconds,
                meanFrameMs: trailFrames > 0 ? (nowMs - trailStartMs) / trailFrames : 0,
                maxFrameMs: trailMaxMs,
                textures: now?.bridge?.textures,
                textureBytes: now?.bridge?.bytes,
                audioBytes: peekSharedAudioEngine()?.getMemoryInfo()?.bytes,
                canvasBytes: pageCanvasBytes(),
                contextLost: now?.contextLost,
            });
            trailFrames = 0;
            trailMaxMs = 0;
            trailStartMs = nowMs;
            patchStoredState((s) => ({ ...s, lastProgress: { index: state.index, phase, seconds, trail } }));
        }

        if (phase === 'done' || nowMs - lastUiMs >= PROGRESS_UPDATE_MS) {
            lastUiMs = nowMs;
            updateProgressOverlay(overlay, state.index, groups.length, group, phase, segment.progress(), segment.restarts, query);
        }

        if (phase === 'done') {
            const endInfo = readProbeInfo();
            const stats = frameStats(segment.intervals, BENCH_PARAM.CURVE_BUCKET_S * 1000);
            const uploads = hasProbeAtStart && endInfo?.uploads
                ? {
                    steady: Math.max(0, (endInfo.uploads.steady ?? 0) - startSteady),
                    steadyCanvas: Math.max(0, (endInfo.uploads.steadyCanvas ?? 0) - startSteadyCanvas),
                }
                : null;
            const context = hasProbeAtStart && endInfo
                ? {
                    lost: Math.max(0, (endInfo.contextLost ?? 0) - startLost),
                    restored: Math.max(0, (endInfo.contextRestored ?? 0) - startRestored),
                }
                : null;
            const timing = r3d?.timing?.();
            const detail: BenchGroupDetail = {
                battleSeconds: [...battleSeconds].map(([at, s]) => ({ at, meanMs: s.ms / s.frames })),
                bridge: r3d ? group.bridge !== false : null,
                r3dTiming: timing ? { captureMs: timing.captureMs, bridgeSyncMs: timing.bridgeSyncMs, renderMs: timing.renderMs } : null,
                loop: { simMs: loopTiming.read().simMs, drawMs: loopTiming.read().drawMs },
                buffer: bufferMin && bufferMax ? { min: bufferMin, max: bufferMax } : null,
                qualityTier: getQualityTier(),
                alive: { start: aliveAtStart, end: engine.agents.length },
                gl: sceneOf(endInfo),
                audio: peekSharedAudioEngine()?.getMemoryInfo() ?? undefined,
            };
            if (typeof endInfo?.bridge?.textures === 'number' && typeof endInfo.bridge.bytes === 'number') {
                detail.bridgeTextures = { textures: endInfo.bridge.textures, bytes: endInfo.bridge.bytes, peakBytes: Math.max(bridgePeakBytes, endInfo.bridge.bytes) };
            }

            const groupResult: BenchGroupResult = {
                id: group.id,
                stats,
                replay: group.replay,
                units: replayUnits,
                restarts: segment.restarts,
                drawCalls: summarizeSamples(callSamples),
                triangles: summarizeSamples(triSamples),
                quads: summarizeSamples(quadSamples),
                uploads,
                context,
                detail,
            };

            document.removeEventListener('visibilitychange', markHidden);
            window.removeEventListener('pagehide', markPageHide);
            const nextState = recordBenchResult(state, groupResult);
            saveBenchState(window.sessionStorage, nextState);
            benchWindow().__BENCH__ = { phase: 'running', state: nextState, report: null };
            window.location.reload();
            return;
        }

        window.requestAnimationFrame(tick);
    };

    window.requestAnimationFrame(tick);
}

/** 頁面上掛著的畫布的像素位元組（離屏畫布數不到） */
function pageCanvasBytes(): number {
    let bytes = 0;
    for (const c of document.querySelectorAll('canvas')) bytes += c.width * c.height * BYTES_PER_PIXEL;
    return bytes;
}

/** 這一組指定了有聲或靜音、和網址不同：改網址的 mute 參數重新載入（音訊只在開機時讀它）。@returns 有重新載入 */
function syncMute(group: BenchGroup | null): boolean {
    if (group?.mute === undefined) return false;
    const url = new URL(window.location.href);
    if (url.searchParams.has(AUDIO.QUERY_MUTE_KEY) === group.mute) return false;
    if (group.mute) url.searchParams.set(AUDIO.QUERY_MUTE_KEY, '1');
    else url.searchParams.delete(AUDIO.QUERY_MUTE_KEY);
    window.location.replace(url);
    return true;
}

/** 讀出存著的進度、改一點、存回去（量測中的記號：最後位置、轉到背景過） */
function patchStoredState(fn: (state: BenchState) => BenchState): void {
    const plan = parseBenchQuery(window.location.search)?.plan;
    if (!plan) return;
    saveBenchState(window.sessionStorage, fn(loadBenchState(window.sessionStorage, plan, BUILD_ID)));
}

async function showReport(state: BenchState, groups: readonly BenchGroup[]): Promise<void> {
    const engine = await waitForReady(false);
    if (engine) {
        engine.matchFlow?.setShowcase(false);
        engine.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
    }
    const report = formatBenchReport(state, groups, collectEnv(applyQualityPin(groups.find((g) => g.pinTier !== undefined))));
    mountReportOverlay(report);
    benchWindow().__BENCH__ = { phase: 'report', state, report };
}

/**
 * 建立渲染器時才能定的旋鈕（多重取樣、場景緩衝格式）：這一組要的和存著的不同就存起來、重新載入頁面
 * （Render3D 在建構時讀，見 BackendKnobs）。全部組跑完（沒有下一組）時清掉，報告頁就是預設的渲染器。
 * @returns 有重新載入（呼叫端不要再往下跑）
 */
function syncBackendKnobs(required: BackendKnobs): boolean {
    const want = serializeBackendKnobs(required);
    const have = window.sessionStorage.getItem(BENCH_PARAM.KNOBS_STORAGE_KEY) ?? '';
    if (want === have) return false;
    if (want === '') window.sessionStorage.removeItem(BENCH_PARAM.KNOBS_STORAGE_KEY);
    else window.sessionStorage.setItem(BENCH_PARAM.KNOBS_STORAGE_KEY, want);
    window.location.reload();
    return true;
}

/** 依網址參數啟動自動量測頁；沒帶有效劇本時什麼都不做。 */
export function startAutoBench(): void {
    if (launched) return;
    const query = parseBenchQuery(window.location.search);
    if (!query) return;
    launched = true;
    wakeLock.start();

    const groups = BENCH_PLANS[query.plan];
    const loaded = loadBenchState(window.sessionStorage, query.plan, BUILD_ID);
    // 上一次載入死在某一組中途（分頁當掉、瀏覽器自動重載）：記成 CRASHED、跳到下一組，免得一直重載同一組
    const state = resolveCrashedStart(loaded, groups);
    if (state !== loaded) saveBenchState(window.sessionStorage, state);
    const nextGroup = nextBenchGroup(state, groups);
    if (syncBackendKnobs(nextGroup ? groupBackendKnobs(nextGroup) : {})) return;
    if (syncMute(nextGroup)) return;
    const groupUrl = nextGroup ? groupQueryUrl(window.location.href, groups, nextGroup) : null;
    if (groupUrl !== null) {
        window.location.replace(groupUrl);
        return;
    }
    if (nextGroup) saveBenchState(window.sessionStorage, markGroupStarted(state));
    const task = nextGroup ? runGroup(query, state, groups, nextGroup) : showReport(state, groups);
    void task.catch((err: unknown) => {
        console.error(err);
        // 手機上看不到主控台：把錯誤寫在畫面上（沒有進度面板就建一個）
        const box = document.querySelector<HTMLDivElement>('[data-bench-progress]') ?? mountProgressOverlay();
        box.textContent = `${LABELS.FAILED}\n${err instanceof Error ? err.message : String(err)}`;
    });
}
