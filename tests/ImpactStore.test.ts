import { describe, expect, it } from 'vitest';
import { IMPACT_FX } from '../data/vfx/impact_fx';
import { impactColor, ULT_VISUALS } from '../data/vfx/ult_visuals';
import { ImpactStore, type Impact } from '../engine/presentation/vfx/ImpactStore';

const at = { x: 1, y: 2, z: 3 };

describe('ImpactStore', () => {
    it('每一筆只給同一個讀者一次，照先後給', () => {
        const store = new ImpactStore(), seen: number[] = [];
        const read = (from: number) => store.since(from, (i: Impact) => seen.push(i.at));
        store.record(at, 1, 0.5, 0, '#fff');
        store.record(at, 2, 0.5, 0, '#fff');
        const last = read(0);
        store.record(at, 3, 0.5, 0, '#fff');
        expect(read(read(last))).toBe(3);
        expect(seen).toEqual([1, 2, 3]);
    });

    it('讀者落後太多時只給還留著的，不會重複也不會給到空格', () => {
        const store = new ImpactStore(), seen: number[] = [];
        const total = IMPACT_FX.STORE_MAX + 7;
        for (let k = 1; k <= total; k++) store.record(at, k, 9, 0, '#fff');
        store.since(0, (i) => { seen.push(i.at); expect(i.force).toBe(1); });
        expect(seen).toHaveLength(IMPACT_FX.STORE_MAX);
        expect(seen.at(-1)).toBe(total);
        expect(new Set(seen).size).toBe(seen.length);
    });

    it('主色太暗的奧義用副色噴光（黑洞不會噴出黑色的火花）', () => {
        expect(impactColor({ id: 'mb_u1' })).toBe(ULT_VISUALS.mb_u1.secondaryColor);
        expect(impactColor({ id: 'wb_u4' })).toBe(ULT_VISUALS.wb_u4.primaryColor);
        expect(impactColor({ id: 'wr_b1', color: '#b91c1c' })).toBe('#b91c1c');
    });
});
