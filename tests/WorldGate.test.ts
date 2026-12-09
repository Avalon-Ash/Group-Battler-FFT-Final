// ADR 0041 第 7 條（L2 紅色驗收）：閘門的等待邏輯與必備清單。實作在 engine/render3d/loading/WorldGate.ts。
import { describe, it, expect } from 'vitest';
import { settleWithTimeout, type GateTimers } from '../engine/render3d/loading/WorldGate';
import { UNIT_BODY_SWAPS, UNIT_MODEL_FILES, unitModelManifest } from '../data/units/appearance/unitModels';

/** 手動推進的假計時器 */
function fakeTimers() {
    let next = 1;
    const pending = new Map<number, { fn: () => void; at: number }>();
    let now = 0;
    const timers: GateTimers = {
        setTimeout: (fn, ms) => { const id = next++; pending.set(id, { fn, at: now + ms }); return id; },
        clearTimeout: (h) => { pending.delete(h as number); },
    };
    const advance = (ms: number) => {
        now += ms;
        for (const [id, t] of [...pending]) if (t.at <= now) { pending.delete(id); t.fn(); }
    };
    return { timers, advance, active: () => pending.size };
}

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('WorldGate.settleWithTimeout', () => {
    it('全部成功：不等逾時就開門，ready＝件數，清掉計時器', async () => {
        const t = fakeTimers();
        const r = await settleWithTimeout([Promise.resolve(1), Promise.resolve(2)], 15000, t.timers);
        expect(r).toEqual({ ready: 2, failed: 0, pending: 0, timedOut: false });
        expect(t.active()).toBe(0);
    });

    it('一件失敗不擋門、不 reject：failed 計數', async () => {
        const t = fakeTimers();
        const r = await settleWithTimeout([Promise.resolve(1), Promise.reject(new Error('404'))], 15000, t.timers);
        expect(r).toEqual({ ready: 1, failed: 1, pending: 0, timedOut: false });
    });

    it('一件一直不回：到逾時才開門，pending 計數、timedOut true', async () => {
        const t = fakeTimers();
        let settled = false;
        const p = settleWithTimeout([Promise.resolve(1), new Promise(() => {})], 15000, t.timers).then((r) => { settled = true; return r; });
        await flush();
        t.advance(14999);
        await flush();
        expect(settled).toBe(false);
        t.advance(1);
        const r = await p;
        expect(r).toEqual({ ready: 1, failed: 0, pending: 1, timedOut: true });
    });

    it('沒有任何工作：立刻開門', async () => {
        const t = fakeTimers();
        await expect(settleWithTimeout([], 15000, t.timers)).resolves.toEqual({ ready: 0, failed: 0, pending: 0, timedOut: false });
    });
});

describe('必備清單：單位模型', () => {
    it('unitModelManifest 是型錄裡全部的檔、不重複', () => {
        const all = new Set<string>();
        for (const byRole of Object.values(UNIT_MODEL_FILES)) for (const byBody of Object.values(byRole)) for (const f of Object.values(byBody)) if (f) all.add(f);
        for (const swap of Object.values(UNIT_BODY_SWAPS)) all.add(swap.file);
        const m = unitModelManifest();
        expect(new Set(m)).toEqual(all);
        expect(m.length).toBe(all.size);
    });
});
