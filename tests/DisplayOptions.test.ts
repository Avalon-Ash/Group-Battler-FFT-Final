import { describe, expect, it } from 'vitest';
import { DISPLAY_OPTIONS, DISPLAY_OPTION_KEYS, overridingOption, type DisplayOptionDef } from '../constants/displayOptions';
import { parseDisplayQuery, parseStoredDisplayOptions, resolveDisplayOptions } from '../engine/settings/DisplayOptions';
import { decideRenderer } from '../engine/render3d/RendererChoice';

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

    it('渲染器沿用舊寫法：除了關的值都算開', () => {
        const q = DISPLAY_OPTIONS.renderer3d.query;
        expect(parseDisplayQuery(`?${q}`).renderer3d).toBe(true);
        expect(parseDisplayQuery(`?${q}=yes`).renderer3d).toBe(true);
        expect(parseDisplayQuery(`?${q}=false`).renderer3d).toBe(false);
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

describe('渲染器選擇與自動退回（ADR 0049）', () => {
    const never = (): boolean => {
        throw new Error('不要 3D 或已退回時不該試建 WebGL context');
    };

    it('不要 3D：走 2.5D，不試 WebGL2', () => {
        expect(decideRenderer({ wants3d: false, sessionFallback: null, webgl2: never })).toEqual({ use3d: false, fallback: null });
    });

    it('要 3D、能用：走 3D', () => {
        expect(decideRenderer({ wants3d: true, sessionFallback: null, webgl2: () => true })).toEqual({ use3d: true, fallback: null });
    });

    it('沒有 WebGL2：退回並說明原因', () => {
        expect(decideRenderer({ wants3d: true, sessionFallback: null, webgl2: () => false })).toEqual({ use3d: false, fallback: 'no-webgl2' });
    });

    it('這個分頁先前退回過：照舊走 2.5D，不再試', () => {
        expect(decideRenderer({ wants3d: true, sessionFallback: 'context-lost', webgl2: never })).toEqual({ use3d: false, fallback: 'context-lost' });
        expect(decideRenderer({ wants3d: true, sessionFallback: 'init-failed', webgl2: never })).toEqual({ use3d: false, fallback: 'init-failed' });
    });

    it('分頁裡的退回值認不得時忽略', () => {
        expect(decideRenderer({ wants3d: true, sessionFallback: 'garbage', webgl2: () => true })).toEqual({ use3d: true, fallback: null });
    });
});

describe('工具開頁釘 2.5D（tools/ui-e2e/lib/renderer-pin.mjs）', () => {
    it('參數名和正本表一致', async () => {
        const pin = await import('../tools/ui-e2e/lib/renderer-pin.mjs');
        expect(pin.RENDERER_QUERY_KEY).toBe(DISPLAY_OPTIONS.renderer3d.query);
        expect(DISPLAY_OPTIONS.renderer3d.off).toContain(pin.RENDERER_2D_VALUE);
    });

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

    it('沒寫渲染器才補；寫了就照原樣', async () => {
        const { pinRenderer } = await import('../tools/ui-e2e/lib/renderer-pin.mjs');
        expect(pinRenderer('http://x/?mute&quality=0')).toBe('http://x/?mute&quality=0&r3d=0');
        expect(pinRenderer('http://x/')).toBe('http://x/?r3d=0');
        expect(pinRenderer('http://x/?quality=0&r3d=1')).toBe('http://x/?quality=0&r3d=1');
        expect(pinRenderer('http://x/?r3d&mute')).toBe('http://x/?r3d&mute');
        expect(pinRenderer('http://x/?mute#a')).toBe('http://x/?mute&r3d=0#a');
        expect(resolveDisplayOptions('?mute&r3d=0', { renderer3d: true }).renderer3d).toBe(false);
    });
});
