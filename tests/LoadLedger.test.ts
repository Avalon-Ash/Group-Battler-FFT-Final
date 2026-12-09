// ADR 0041 的帳本（L0 紅色驗收，L1 實作 engine/render3d/loading/LoadLedger.ts）。純邏輯，不碰 DOM。
import { describe, it, expect } from 'vitest';
import { LoadLedger } from '../engine/render3d/loading/LoadLedger';

const MB = 1024 * 1024;

/** 假擁有者：手上有幾塊，被要求騰空間時從最舊的開始丟，丟一塊就 remove 一塊 */
function makeOwner(ledger: LoadLedger, name: string, blocks: number[]) {
    const held = [...blocks];
    for (const b of held) ledger.add(name, b);
    const calls: number[] = [];
    ledger.registerEvictor(name, (need) => {
        calls.push(need);
        let freed = 0;
        while (freed < need && held.length > 0) {
            const b = held.shift()!;
            ledger.remove(name, b);
            freed += b;
        }
        return freed;
    });
    return { held, calls };
}

describe('LoadLedger（ADR 0041）', () => {
    it('放得下就直接過，不叫任何 evictor', () => {
        const ledger = new LoadLedger(100 * MB);
        const a = makeOwner(ledger, 'a', [30 * MB]);
        expect(ledger.makeRoom(60 * MB)).toBe(true);
        expect(a.calls).toEqual([]);
        expect(ledger.stats().evictions).toBe(0);
    });

    it('放不下先淘汰：依登記順序叫，騰夠了就停，之後 resident ＋ 新的 ≤ 上限', () => {
        const ledger = new LoadLedger(100 * MB);
        const a = makeOwner(ledger, 'a', [20 * MB, 20 * MB, 20 * MB]);
        const b = makeOwner(ledger, 'b', [30 * MB]);
        expect(ledger.makeRoom(40 * MB)).toBe(true);
        expect(a.calls.length).toBe(1);
        expect(b.calls).toEqual([]);
        const s = ledger.stats();
        expect(s.resident + 40 * MB).toBeLessThanOrEqual(100 * MB);
        expect(s.evictions).toBe(1);
        expect(s.byOwner.a).toBe(20 * MB); // 要騰 30：假擁有者一次丟 20，丟兩塊
        expect(s.byOwner.b).toBe(30 * MB);
    });

    it('第一個擁有者騰不夠就叫下一個', () => {
        const ledger = new LoadLedger(100 * MB);
        const a = makeOwner(ledger, 'a', [10 * MB]);
        const b = makeOwner(ledger, 'b', [50 * MB, 30 * MB]);
        expect(ledger.makeRoom(60 * MB)).toBe(true);
        expect(a.calls.length).toBe(1);
        expect(b.calls.length).toBe(1);
        expect(ledger.stats().resident + 60 * MB).toBeLessThanOrEqual(100 * MB);
    });

    it('淘汰完仍放不下：回 false、記一次降級，不硬塞', () => {
        const ledger = new LoadLedger(100 * MB);
        ledger.add('pinned', 90 * MB); // 沒有登記 evictor 的常駐（例如 renderbuffer）
        makeOwner(ledger, 'a', [5 * MB]);
        expect(ledger.makeRoom(20 * MB)).toBe(false);
        const s = ledger.stats();
        expect(s.degraded).toBe(1);
        expect(s.resident).toBe(90 * MB);
    });

    it('暫存也算在上限裡；釋放函式呼叫兩次只算一次；peak 記 resident ＋ transient 的最大值', () => {
        const ledger = new LoadLedger(100 * MB);
        ledger.add('a', 50 * MB);
        const release = ledger.beginTransient(30 * MB);
        expect(ledger.stats().transient).toBe(30 * MB);
        expect(ledger.makeRoom(30 * MB)).toBe(false); // 50 ＋ 30 ＋ 30 > 100，且沒有 evictor
        release();
        release();
        const s = ledger.stats();
        expect(s.transient).toBe(0);
        expect(s.peak).toBe(80 * MB);
        expect(ledger.makeRoom(30 * MB)).toBe(true);
    });

    it('remove 超過擁有者手上的量是程式錯誤：丟例外，帳不變', () => {
        const ledger = new LoadLedger(100 * MB);
        ledger.add('a', 10 * MB);
        expect(() => ledger.remove('a', 11 * MB)).toThrow();
        expect(() => ledger.remove('nobody', 1)).toThrow();
        expect(ledger.stats().byOwner.a).toBe(10 * MB);
    });
});
