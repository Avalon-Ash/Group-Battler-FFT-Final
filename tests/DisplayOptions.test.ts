import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DISPLAY_OPTIONS, DISPLAY_OPTION_KEYS, R3D_FAILURE, overridingOption, type DisplayOptionDef } from '../constants/displayOptions';
import { parseDisplayQuery, parseStoredDisplayOptions, resolveDisplayOptions } from '../engine/settings/DisplayOptions';
import { claimAutoReload } from '../engine/render3d/Render3DGate';

const defaults = Object.fromEntries(DISPLAY_OPTION_KEYS.map((k) => [k, DISPLAY_OPTIONS[k].default]));

describe('畫面選項解析（ADR 0049）', () => {
    it('網址與已存都沒寫時是正本表的預設', () => {
        expect(resolveDisplayOptions('', {})).toEqual(defaults);
    });

    it('優先序：網址 > 已存 > 預設', () => {
        const q = DISPLAY_OPTIONS.lowLight;
        const off = q.off[0];
        expect(resolveDisplayOptions(`?${q.query}=${q.on}`, { lowLight: false }).lowLight).toBe(true);
        expect(resolveDisplayOptions(`?${q.query}=${off}`, { lowLight: true }).lowLight).toBe(false);
        expect(resolveDisplayOptions('', { lowLight: !q.default }).lowLight).toBe(!q.default);
    });

    it('每個選項的開值與關值都認得；認不得的值當作沒寫', () => {
        for (const key of DISPLAY_OPTION_KEYS) {
            const def = DISPLAY_OPTIONS[key];
            expect(parseDisplayQuery(`?${def.query}=${def.on}`)[key]).toBe(true);
            for (const off of def.off) expect(parseDisplayQuery(`?${def.query}=${off}`)[key]).toBe(false);
        }
        expect(parseDisplayQuery(`?${DISPLAY_OPTIONS.camClose.query}=wide`).camClose).toBeUndefined();
    });

    it('以前切到 2.5D 的網址與已存設定不影響現在的選項', () => {
        const stored = parseStoredDisplayOptions(JSON.stringify({ renderer3d: false, align25: false, tiltShift: false }));
        expect(stored).toEqual({ tiltShift: false });
        expect(resolveDisplayOptions('?r3d=0&align25=0&lit=0', stored)).toEqual({ ...defaults, tiltShift: false });
    });

    it('已存設定壞掉或型別不對的欄位略過', () => {
        expect(parseStoredDisplayOptions('not json')).toEqual({});
        expect(parseStoredDisplayOptions(null)).toEqual({});
        expect(parseStoredDisplayOptions(JSON.stringify({ lowLight: 'yes', tiltShift: true, bogus: true }))).toEqual({ tiltShift: true });
    });

    it('網址參數名不重複', () => {
        const names = DISPLAY_OPTION_KEYS.map((k) => DISPLAY_OPTIONS[k].query);
        expect(new Set(names).size).toBe(names.length);
    });
});

describe('3D 開不起來：先自動重載一次', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('冷卻時間內只重載一次，中間 3D 正常開過也一樣；過了才能再重載', () => {
        const session = new Map<string, string>();
        vi.stubGlobal('window', { sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => session.set(k, v) } });
        vi.useFakeTimers({ now: Date.UTC(2026, 11, 23) });
        expect(claimAutoReload()).toBe(true);
        expect(claimAutoReload()).toBe(false);
        vi.advanceTimersByTime(R3D_FAILURE.RELOAD_COOLDOWN_MS - 1);
        expect(claimAutoReload()).toBe(false);
        vi.advanceTimersByTime(1);
        expect(claimAutoReload()).toBe(true);
        expect(claimAutoReload()).toBe(false);
    });

    it('失敗畫面的標記和 Render3DGate 要填的欄位對得上', () => {
        const html = readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
        const panel = /<div id="r3d-failure"[\s\S]*?<\/button>/.exec(html)?.[0] ?? '';
        for (const part of ['class="rf-reason"', 'class="rf-detail"', '<button']) expect(panel).toContain(part);
    });

    it('記不住就不重載，免得一直重載', () => {
        vi.stubGlobal('window', { get sessionStorage(): never { throw new Error('blocked'); } });
        expect(claimAutoReload()).toBe(false);
    });
});

describe('工具的畫面加料開關（tools/ui-e2e/lib/renderer-pin.mjs）', () => {
    it('3D 加料關閉串的鍵和正本表一致，關的值是正本表認得的', async () => {
        const pin = await import('../tools/ui-e2e/lib/renderer-pin.mjs');
        const extras = [DISPLAY_OPTIONS.camClose, DISPLAY_OPTIONS.tiltShift, DISPLAY_OPTIONS.ambientFall, DISPLAY_OPTIONS.halftone];
        expect([...pin.R3D_EXTRAS_OFF_KEYS].sort()).toEqual(extras.map((d) => d.query).sort());
        const off = resolveDisplayOptions(`?${pin.R3D_EXTRAS_OFF}`, {});
        expect([off.camClose, off.tiltShift, off.ambientFall, off.halftone]).toEqual([false, false, false, false]);
    });

    it('overriddenBy 指向表裡的鍵；hueCurve 開著時 fxTone 被蓋過', () => {
        for (const key of DISPLAY_OPTION_KEYS) {
            const by = (DISPLAY_OPTIONS[key] as DisplayOptionDef).overriddenBy;
            if (by !== undefined) expect(DISPLAY_OPTION_KEYS).toContain(by);
        }
        const values = resolveDisplayOptions('', {});
        expect(overridingOption('fxTone', values)).toBe(values.hueCurve ? 'hueCurve' : null);
        expect(overridingOption('fxTone', { ...values, hueCurve: false })).toBeNull();
    });
});
