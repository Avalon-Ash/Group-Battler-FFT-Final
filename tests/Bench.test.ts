// 自動量測（?bench=auto，docs/plans/render-arch/MEASUREMENT.md §2.1）的純邏輯：幀間隔統計、一組量測的暖機與重來、
// 進度與回報文字。頁面上的執行（AutoBench）由 npm run bench:check 實跑驗。
import { describe, it, expect } from 'vitest';
import { frameStats } from '../engine/bench/BenchStats';
import { BenchSegment } from '../engine/bench/BenchSegment';
import {
    extendTrail, formatBenchReport, loadBenchState, markGroupStarted, nextBenchGroup, parseBenchQuery, recordBenchResult, resolveCrashedStart, saveBenchState,
    type BenchEnv, type BenchGroupResult, type BenchState,
} from '../engine/bench/BenchPlan';
import { BENCH_PARAM, BENCH_PLANS } from '../data/bench/benchPlans';

describe('幀間隔統計 frameStats', () => {
    it('沒有間隔：全部是 0，曲線是空的', () => {
        expect(frameStats([], 1000)).toEqual({ frames: 0, seconds: 0, medianFps: 0, p95FrameMs: 0, low1Fps: 0, maxFrameMs: 0, curve: [] });
    });

    it('每個欄位照定義算（100 幀：90 幀 10 ms、9 幀 20 ms、1 幀 100 ms）', () => {
        const intervals = [...Array(90).fill(10), ...Array(9).fill(20), 100];
        const s = frameStats(intervals, 1e9);
        expect(s.frames).toBe(100);
        expect(s.seconds).toBeCloseTo((900 + 180 + 100) / 1000, 9);
        expect(s.medianFps).toBeCloseTo(100, 9);
        // 由小到大排，第 ceil(0.95 × 100)＝95 個是 20 ms
        expect(s.p95FrameMs).toBe(20);
        // 最慢的 1%＝1 幀＝100 ms
        expect(s.low1Fps).toBeCloseTo(10, 9);
        expect(s.maxFrameMs).toBe(100);
    });

    it('偶數個取中間兩個的平均；最慢的 1% 不滿一幀時取 1 幀；不改傳進來的陣列', () => {
        const intervals = [40, 10, 30, 20];
        const s = frameStats(intervals, 1e9);
        expect(s.medianFps).toBeCloseTo(1000 / 25, 9);
        expect(s.low1Fps).toBeCloseTo(1000 / 40, 9);
        expect(s.p95FrameMs).toBe(40);
        expect(intervals).toEqual([40, 10, 30, 20]);
    });

    it('最慢的 1% 是平均：300 幀裡最慢的 3 幀是 50、60、70 ms', () => {
        const s = frameStats([...Array(297).fill(10), 50, 60, 70], 1e9);
        expect(s.low1Fps).toBeCloseTo(1000 / 60, 9);
    });

    it('曲線依時間先後分桶，每桶的中位 FPS；最後不滿半桶的不列', () => {
        // 第 1 秒 100 幀 × 10 ms、第 2 秒 50 幀 × 20 ms、最後 0.3 秒 3 幀 × 100 ms
        const s = frameStats([...Array(100).fill(10), ...Array(50).fill(20), 100, 100, 100], 1000);
        expect(s.curve.length).toBe(2);
        expect(s.curve[0]).toBeCloseTo(100, 9);
        expect(s.curve[1]).toBeCloseTo(50, 9);
        // 最後一桶有半桶以上就列
        const t = frameStats([...Array(100).fill(10), ...Array(30).fill(20)], 1000);
        expect(t.curve.length).toBe(2);
        expect(t.curve[1]).toBeCloseTo(50, 9);
    });
});

describe('一組量測 BenchSegment', () => {
    const run = (seg: BenchSegment, from: number, to: number, step: number, hidden = false) => {
        let phase = seg.frame(from, hidden);
        for (let t = from + step; t <= to; t += step) phase = seg.frame(t, hidden);
        return phase;
    };

    it('暖機不收，之後收幀間隔，收滿就結束', () => {
        const seg = new BenchSegment(100, 200, 1000);
        expect(seg.frame(0, false)).toBe('warming');
        expect(run(seg, 10, 90, 10)).toBe('warming');
        expect(seg.intervals.length).toBe(0);
        // 暖機滿了的那一幀開始量；它之後的每一幀收一筆
        expect(seg.frame(100, false)).toBe('measuring');
        expect(seg.intervals.length).toBe(0);
        expect(run(seg, 110, 290, 10)).toBe('measuring');
        expect(seg.intervals.length).toBe(19);
        expect(seg.frame(300, false)).toBe('done');
        expect(seg.intervals.length).toBe(20);
        expect(seg.intervals.every((x) => Math.abs(x - 10) < 1e-9)).toBe(true);
        // 結束之後不再收
        expect(seg.frame(310, false)).toBe('done');
        expect(seg.intervals.length).toBe(20);
        expect(seg.restarts).toBe(0);
        expect(seg.progress()).toBe(1);
    });

    it('量到一半被切走（hidden）就整段重來：從暖機開始、清空已收的', () => {
        const seg = new BenchSegment(100, 200, 1000);
        run(seg, 0, 200, 10);
        expect(seg.intervals.length).toBeGreaterThan(0);
        expect(seg.frame(210, true)).toBe('warming');
        expect(seg.intervals.length).toBe(0);
        expect(seg.restarts).toBe(1);
        expect(seg.progress()).toBe(0);
        // 還在背景的幀不開始暖機；回到前景後重新暖機、重新量
        expect(seg.frame(5000, true)).toBe('warming');
        expect(seg.frame(5010, false)).toBe('warming');
        expect(run(seg, 5020, 5100, 10)).toBe('warming');
        expect(seg.frame(5110, false)).toBe('measuring');
        expect(run(seg, 5120, 5310, 10)).toBe('done');
        expect(seg.intervals.length).toBe(20);
        expect(seg.restarts).toBe(1);
    });

    it('兩幀之間隔太久（分頁被暫停，沒有機會回報 hidden）也算被切走', () => {
        const seg = new BenchSegment(100, 200, 1000);
        run(seg, 0, 150, 10);
        expect(seg.frame(1151, false)).toBe('warming');
        expect(seg.restarts).toBe(1);
        expect(seg.intervals.length).toBe(0);
        // 剛好等於門檻不算
        const ok = new BenchSegment(0, 5000, 1000);
        ok.frame(0, false);
        expect(ok.frame(1000, false)).toBe('measuring');
        expect(ok.restarts).toBe(0);
        expect(ok.intervals).toEqual([1000]);
    });

    it('進度：暖機與量測合在一起算', () => {
        const seg = new BenchSegment(100, 300, 1000);
        seg.frame(0, false);
        seg.frame(100, false);
        expect(seg.progress()).toBeCloseTo(0.25, 6);
        seg.frame(250, false);
        expect(seg.progress()).toBeCloseTo(0.625, 6);
    });
});

describe('進度與回報 BenchPlan', () => {
    const groups = BENCH_PLANS.auto;
    const memory = () => {
        const data = new Map<string, string>();
        return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    };
    const result = (id: string, over: Partial<BenchGroupResult> = {}): BenchGroupResult => ({
        id, replay: `${id}.json`, units: 20, restarts: 0,
        stats: { frames: 7000, seconds: 120.04, medianFps: 58.76, p95FrameMs: 18.23, low1Fps: 41.52, maxFrameMs: 66.6, curve: [59.1, 58.4, 57.9, 58.8] },
        drawCalls: { median: 64, max: 91 }, triangles: { median: 210000, max: 260000 }, quads: { median: 420, max: 910 },
        uploads: { steady: 3, steadyCanvas: 1 }, context: { lost: 0, restored: 0 }, ...over,
    });
    const env: BenchEnv = {
        userAgent: 'UA/1.0 (iPhone; CPU iPhone OS 18_7)', query: '?r3d=1&bench=auto', renderer: 'active WebGLRenderer r187 | Apple GPU',
        devicePixelRatio: 3, canvas: { width: 786, height: 1704 }, buffer: { width: 590, height: 1278 }, build: 'abc1234', rules: 'r9',
    };

    it('劇本：量測點 A 是三組，各指到一份回放檔', () => {
        expect(groups.map((g) => g.id)).toEqual(['u20', 'u40', 'u40ult']);
        expect(groups.map((g) => g.units)).toEqual([20, 40, 40]);
        expect(new Set(groups.map((g) => g.replay)).size).toBe(3);
    });

    it('中途死掉：重載後看到這一組開始過卻沒結果，就記成 CRASHED 跳下一組；跑完的組不受影響', () => {
        const store = memory();
        const begin: BenchState = { plan: 'auto', index: 1, results: [result('u20')] };
        // 沒開始過：原樣（同一個物件）
        expect(resolveCrashedStart(begin, groups)).toBe(begin);
        // 開始 u40 並存起來；頁面死掉、重載後讀回
        saveBenchState(store, markGroupStarted(begin));
        const reloaded = loadBenchState(store, 'auto');
        expect(reloaded.startedIndex).toBe(1);
        const skipped = resolveCrashedStart(reloaded, groups);
        expect(skipped).toEqual({ plan: 'auto', index: 2, results: [result('u20')], crashed: ['u40 (died before the first progress save)'] });
        expect(nextBenchGroup(skipped, groups)?.id).toBe('u40ult');
        // 下一組正常跑完：清掉 startedIndex、留著 crashed
        const done = recordBenchResult(markGroupStarted(skipped), result('u40ult'));
        expect(done.startedIndex).toBeUndefined();
        expect(done.crashed).toEqual(['u40 (died before the first progress save)']);
        expect(resolveCrashedStart(done, groups)).toBe(done);
        const text = formatBenchReport(done, groups, env);
        expect(text).toContain('): u40 (died before the first progress save)');
        expect(text).not.toContain('[u40]');
    });

    it('中途死掉帶位置；分頁轉到背景過的重載算回收、同一組重跑，不算當掉', () => {
        const started = markGroupStarted({ plan: 'auto', index: 1, results: [result('u20')] });
        const died = resolveCrashedStart({ ...started, lastProgress: { index: 1, phase: 'measuring', seconds: 47 } }, groups);
        expect(died.crashed).toEqual(['u40 (died in measuring, about 47s into the group)']);
        expect(died.index).toBe(2);
        // 上一組留下的位置不算這一組的
        expect(resolveCrashedStart({ ...started, lastProgress: { index: 0, phase: 'measuring', seconds: 9 } }, groups).crashed).toEqual(['u40 (died before the first progress save)']);
        const evicted = resolveCrashedStart({ ...started, hiddenIndex: 1 }, groups);
        expect(evicted).toEqual({ plan: 'auto', index: 1, results: [result('u20')], evicted: ['u40'] });
        expect(nextBenchGroup(evicted, groups)?.id).toBe('u40');
        const store = new Map<string, string>();
        saveBenchState({ setItem: (k, v) => { store.set(k, v); } }, { ...evicted, hiddenIndex: 1, lastProgress: { index: 1, phase: 'warming', seconds: 3 } });
        const back = loadBenchState({ getItem: (k) => store.get(k) ?? null }, 'auto');
        expect(back.evicted).toEqual(['u40']);
        expect(back.hiddenIndex).toBe(1);
        expect(back.lastProgress).toEqual({ index: 1, phase: 'warming', seconds: 3 });
        const text = formatBenchReport(recordBenchResult(evicted, result('u40')), groups, env);
        expect(text).toContain('RE-RUN (tab went to the background, then reloaded; counted as evicted, not crashed): u40');
    });

    it('閃退線索：留第一筆與最後幾筆，存讀後印在 CRASHED 下面；沒有的數字寫 n/a', () => {
        let trail: ReturnType<typeof extendTrail> | undefined;
        for (let s = 5; s <= 40; s += 5) trail = extendTrail(trail, { phase: 'measuring', seconds: s, meanFrameMs: 20, maxFrameMs: 50 + s, textures: 100 + s, textureBytes: BENCH_PARAM.BYTES_PER_MB * s, contextLost: 0 });
        expect(trail!.first.seconds).toBe(5);
        expect(trail!.recent.map((p) => p.seconds)).toEqual([30, 35, 40]);
        const store = new Map<string, string>();
        saveBenchState({ setItem: (k, v) => { store.set(k, v); } }, { ...markGroupStarted({ plan: 'auto', index: 1, results: [] }), lastProgress: { index: 1, phase: 'measuring', seconds: 40, trail } });
        const text = formatBenchReport(resolveCrashedStart(loadBenchState({ getItem: (k) => store.get(k) ?? null }, 'auto'), groups), groups, env);
        expect(text).toContain('first measuring 5s | frame mean 20.0 max 55.0 ms | bridge textures 105 (5.0 MB)');
        expect(text).toContain('last measuring 40s | frame mean 20.0 max 90.0 ms | bridge textures 140 (40.0 MB) | page canvases n/a MB | audio n/a MB | context lost 0');
    });

    it('換了建置就從頭跑：上一版存的結果不秀出來；同一版照常接著跑', () => {
        const store = memory();
        saveBenchState(store, { plan: 'auto', index: 1, results: [result('u20')], crashed: ['u40 (x)'], build: 'old' });
        expect(loadBenchState(store, 'auto', 'new')).toEqual({ plan: 'auto', index: 0, results: [], build: 'new' });
        expect(loadBenchState(store, 'auto', 'old').index).toBe(1);
        // 沒存建置的舊進度也當成別版
        saveBenchState(store, { plan: 'auto', index: 1, results: [result('u20')] });
        expect(loadBenchState(store, 'auto', 'new').index).toBe(0);
        expect(recordBenchResult({ plan: 'auto', index: 0, results: [], build: 'b' }, result('u20')).build).toBe('b');
    });

    it('網址參數：沒有 bench、或不是已知的劇本回 null；秒數可以覆寫，不合法就用預設', () => {
        expect(parseBenchQuery('?r3d=1')).toBeNull();
        expect(parseBenchQuery('?bench=nope')).toBeNull();
        expect(parseBenchQuery('?r3d=1&bench=auto')).toEqual({ plan: 'auto', warmS: BENCH_PARAM.WARM_S, measureS: BENCH_PARAM.MEASURE_S });
        expect(parseBenchQuery('?bench=auto&benchWarm=1&benchSec=3.5')).toEqual({ plan: 'auto', warmS: 1, measureS: 3.5 });
        expect(parseBenchQuery('?bench=auto&benchWarm=-2&benchSec=abc')).toEqual({ plan: 'auto', warmS: BENCH_PARAM.WARM_S, measureS: BENCH_PARAM.MEASURE_S });
    });

    it('進度：沒有存過是全新的；存了讀得回來；壞掉的、別的劇本的都當全新', () => {
        const store = memory();
        expect(loadBenchState(store, 'auto')).toEqual({ plan: 'auto', index: 0, results: [] });
        const state: BenchState = { plan: 'auto', index: 1, results: [result('u20')] };
        saveBenchState(store, state);
        expect(store.data.has(BENCH_PARAM.STORAGE_KEY)).toBe(true);
        expect(loadBenchState(store, 'auto')).toEqual(state);
        expect(loadBenchState(store, 'other')).toEqual({ plan: 'other', index: 0, results: [] });
        store.data.set(BENCH_PARAM.STORAGE_KEY, '{not json');
        expect(loadBenchState(store, 'auto')).toEqual({ plan: 'auto', index: 0, results: [] });
        store.data.set(BENCH_PARAM.STORAGE_KEY, JSON.stringify({ plan: 'auto', index: 'x' }));
        expect(loadBenchState(store, 'auto')).toEqual({ plan: 'auto', index: 0, results: [] });
    });

    it('下一步：照順序一組一組跑，跑完回 null；記結果不改原本的進度', () => {
        let state = loadBenchState(memory(), 'auto');
        const order: string[] = [];
        for (let guard = 0; guard < 10; guard++) {
            const g = nextBenchGroup(state, groups);
            if (!g) break;
            order.push(g.id);
            const before = state;
            state = recordBenchResult(state, result(g.id));
            expect(before.index).toBe(order.length - 1);
            expect(state).not.toBe(before);
        }
        expect(order).toEqual(['u20', 'u40', 'u40ult']);
        expect(state.index).toBe(3);
        expect(state.results.map((r) => r.id)).toEqual(order);
        expect(nextBenchGroup(state, groups)).toBeNull();
    });

    it('回報文字：第一行固定、環境與每一組的每個數字都在，沒有的寫 n/a', () => {
        const state: BenchState = {
            plan: 'auto', index: 3,
            results: [result('u20'), result('u40', { units: 40, restarts: 2 }), result('u40ult', { units: 40, drawCalls: null, triangles: null, quads: null, uploads: null, context: null })],
        };
        const text = formatBenchReport(state, groups, env);
        const lines = text.split('\n');
        expect(lines[0]).toBe('TACTICAL.OS bench auto');
        for (const piece of [env.userAgent, env.query, env.renderer, '786x1704', '590x1278', 'abc1234', 'r9']) expect(text, piece).toContain(piece);
        // 每一組一段：代號、給人看的名字、回放檔、單位數
        for (const g of groups) { expect(text).toContain(g.id); expect(text).toContain(g.label); }
        expect(text).toContain('u20.json');
        // 數字：FPS 與毫秒一位小數
        for (const piece of ['58.8', '18.2', '41.5', '66.6', '59.1', '58.4', '57.9', '7000', '120.0']) expect(text, piece).toContain(piece);
        for (const piece of ['64', '91', '210000', '260000', '420', '910']) expect(text, piece).toContain(piece);
        // 第二組重來過 2 次；第三組沒有的數字寫 n/a
        const third = text.slice(text.indexOf('u40ult'));
        expect((third.match(/n\/a/g) ?? []).length).toBeGreaterThanOrEqual(5);
        expect(text.slice(0, text.indexOf('u40ult'))).not.toContain('n/a');
        // 是純文字：沒有 HTML
        expect(text).not.toMatch(/<[a-z]/i);
    });
});
