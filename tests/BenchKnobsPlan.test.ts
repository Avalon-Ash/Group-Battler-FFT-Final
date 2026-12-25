// 旋鈕劇本（?bench=knobs）：每段只動一個設定；建立時旋鈕的序列化；預設不作用。
import { describe, it, expect } from 'vitest';
import { BENCH_PLANS, type BenchGroup } from '../data/bench/benchPlans';
import { groupBackendKnobs, groupQueryUrl, loadBenchState, markGroupStarted, parseBenchQuery, serializeBackendKnobs } from '../engine/bench/BenchPlan';
import { readBackendKnobs } from '../engine/render3d/backend/BackendKnobs';
import { R3D_BRIDGE, R3D_POST, R3D_RESOLUTION } from '../constants/render3d';

const KNOB_KEYS = ['msaa', 'sceneHdr', 'worldDpr', 'bufferScale'] as const;

describe('?bench=knobs', () => {
    const knobs = BENCH_PLANS.knobs;

    it('五段：基準、MSAA 關、RGBA8、解析度、基準；同回放、橋開、畫質釘同一階', () => {
        expect(knobs.map((g) => g.id)).toEqual(['knobs-base-1', 'knobs-msaa-off', 'knobs-rgba8', 'knobs-res-0.8', 'knobs-base-2']);
        expect(new Set(knobs.map((g) => g.replay))).toEqual(new Set(['bench-40-ult.json']));
        expect(knobs.every((g) => g.bridge === true)).toBe(true);
        expect(new Set(knobs.map((g) => g.pinTier)).size).toBe(1);
        expect(parseBenchQuery('?mute&bench=knobs')?.plan).toBe('knobs');
    });

    it('每段最多動一個設定；兩個基準都不動', () => {
        for (const g of knobs) {
            const touched = KNOB_KEYS.filter((k) => (g as BenchGroup)[k] !== undefined);
            expect(touched.length, g.id).toBeLessThanOrEqual(1);
        }
        expect(KNOB_KEYS.filter((k) => knobs[0][k] !== undefined)).toEqual([]);
        expect(KNOB_KEYS.filter((k) => knobs[4][k] !== undefined)).toEqual([]);
        expect(knobs[1].msaa).toBe(0);
        expect(knobs[2].sceneHdr).toBe(false);
    });

    it('解析度那段：相對舊的 1.5 的 0.8 倍（1.2），比現行預設清楚', () => {
        expect(knobs[3].worldDpr).toBeCloseTo(1.5 * 0.8, 10);
        expect(knobs[3].worldDpr as number).toBeGreaterThan(R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED);
    });
});

describe('建立時旋鈕', () => {
    it('只有 msaa、sceneHdr 是建立時旋鈕；沒要求就是空字串（＝不存）', () => {
        const knobs = BENCH_PLANS.knobs;
        expect(knobs.map((g) => serializeBackendKnobs(groupBackendKnobs(g)))).toEqual(['', '{"msaa":0}', '{"hdr":false}', '', '']);
    });

    it('預設不作用：沒有 window（或沒有 bench 參數）時是空物件', () => {
        expect(readBackendKnobs()).toEqual({});
    });
});

describe('?bench=post（後製與反鋸齒）', () => {
    const post = BENCH_PLANS.post;
    const POST_KEYS = [...KNOB_KEYS, 'bloom'] as const;

    it('五段：基準、泛光關、MSAA 2、解析度 1.0、基準；同回放、橋開、畫質釘同一階', () => {
        expect(post.map((g) => g.id)).toEqual(['post-base-1', 'post-bloom-off', 'post-msaa-2', 'post-res-1.0', 'post-base-2']);
        expect(new Set(post.map((g) => g.replay))).toEqual(new Set(['bench-40-ult.json']));
        expect(post.every((g) => g.bridge === true)).toBe(true);
        expect(new Set(post.map((g) => g.pinTier)).size).toBe(1);
    });

    it('每段最多動一個設定；兩個基準都不動；解析度那段比現行預設清楚', () => {
        for (const g of post) expect(POST_KEYS.filter((k) => (g as BenchGroup)[k] !== undefined).length, g.id).toBeLessThanOrEqual(1);
        expect(POST_KEYS.filter((k) => post[0][k] !== undefined)).toEqual([]);
        expect(POST_KEYS.filter((k) => post[4][k] !== undefined)).toEqual([]);
        expect(post[1].bloom).toBe(false);
        expect(post[2].msaa as number).toBeGreaterThan(R3D_POST.MSAA_SAMPLES_CONSTRAINED);
        expect(post[3].worldDpr as number).toBeGreaterThan(R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED);
    });

    it('泛光關是建立時旋鈕：只有那一段存 {"bloom":false}', () => {
        expect(post.map((g) => serializeBackendKnobs(groupBackendKnobs(g)))).toEqual(['', '{"bloom":false}', `{"msaa":${post[2].msaa}}`, '', '']);
    });
});

describe('?bench=parts（逐項關掉）', () => {
    const parts: readonly BenchGroup[] = BENCH_PLANS.parts;
    const SWITCHES = ['bufferScale', 'uiBlur', 'shadows', 'atmosphere', 'bloom', 'query'] as const;
    const touched = (g: BenchGroup) => [...SWITCHES.filter((k) => g[k] !== undefined), ...(g.bridge ? [] : ['bridge']), ...(g.pinTier === 0 ? [] : ['pinTier'])];

    it('同一段回放；頭尾是基準，中間每組只動一樣，最後一組全關', () => {
        expect(new Set(parts.map((g) => g.replay)).size).toBe(1);
        expect([touched(parts[0]), touched(parts[parts.length - 1])]).toEqual([[], []]);
        const all = parts[parts.length - 2];
        for (const g of parts.slice(1, -2)) expect(touched(g), g.id).toHaveLength(1);
        expect(touched(all).sort()).toEqual([...SWITCHES, 'bridge', 'pinTier'].sort());
        // 全關那組要的旗標＝前面各組要的合起來
        expect(all.query).toEqual(Object.assign({}, ...parts.slice(1, -2).map((g) => g.query)));
    });

    it('網址旗標跟著組走：要的設好、別組留下的拿掉、不相干的不動；一樣就不重載', () => {
        const href = 'https://x.test/?bench=parts&mute&evlights=0';
        const plain = groupQueryUrl(href, parts, parts[0]);
        expect(new URL(plain!).searchParams.has('evlights')).toBe(false);
        expect(new URL(plain!).searchParams.has('mute')).toBe(true);
        expect(groupQueryUrl(plain!, parts, parts[0])).toBeNull();
        const lights = parts.find((g) => g.query?.evlights === '0' && Object.keys(g.query).length === 1)!;
        expect(groupQueryUrl(href, parts, lights)).toBeNull();
        expect(groupQueryUrl('https://x.test/?bench=auto', BENCH_PLANS.auto, BENCH_PLANS.auto[0])).toBeNull();
    });
});

describe('?bench=fx（特效層拆四塊）', () => {
    it('同一段回放、同一階畫質；每組最多一個旗標，旗標名和引擎讀的是同一個；基準在頭、中、尾', () => {
        const fx: readonly BenchGroup[] = BENCH_PLANS.fx;
        expect(new Set(fx.map((g) => `${g.replay} ${g.pinTier}`)).size).toBe(1);
        const base = fx.map((g) => g.bridge === true && !g.query);
        expect([base[0], base[3], base[6], base.filter(Boolean).length]).toEqual([true, true, true, 3]);
        expect(fx.flatMap((g) => Object.keys(g.query ?? {}))).toEqual([R3D_BRIDGE.OVERLAP_QUERY_KEY, R3D_BRIDGE.SHADE_QUERY_KEY, R3D_BRIDGE.RASTER_QUERY_KEY]);
    });
});

describe('當掉分辨劇本：?bench=soak、?bench=reload', () => {
    it('soak 一組不重載、量測時間放長；reload 同設定六組、量測時間縮短；都是手機預設（不動旋鈕）', () => {
        const soak = BENCH_PLANS.soak;
        const reload = BENCH_PLANS.reload;
        expect(soak).toHaveLength(1);
        expect(soak[0].measureScale as number).toBeGreaterThan(1);
        expect(reload.length).toBeGreaterThanOrEqual(6);
        expect(new Set(reload.map((g) => g.measureScale)).size).toBe(1);
        expect(reload[0].measureScale as number).toBeLessThan(1);
        for (const g of [...soak, ...reload]) {
            expect(KNOB_KEYS.filter((k) => (g as BenchGroup)[k] !== undefined), g.id).toEqual([]);
            expect(g.bloom, g.id).toBeUndefined();
            expect(g.replay).toBe('bench-40-ult.json');
        }
    });
});

describe('第一次開量測頁：進度一開始就記下建置', () => {
    it('沒有存檔時讀到的全新進度帶建置，存回去再讀不會被當成別的建置丟掉', () => {
        const fresh = loadBenchState({ getItem: () => null }, 'soak', 'b1');
        expect(fresh.build).toBe('b1');
        const started = markGroupStarted(fresh);
        expect(loadBenchState({ getItem: () => JSON.stringify(started) }, 'soak', 'b1').startedIndex).toBe(0);
    });
});
