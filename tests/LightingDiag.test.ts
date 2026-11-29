import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIGHTING } from '../constants';
import { RenderStats } from '../engine/renderers/RenderStats';
import { LightingDiag } from '../engine/renderers/lighting/LightingDiag';

/** 只有 LightingDiag 會用到的 GL 常數與四個方法 */
function fakeGl() {
    const calls: unknown[][] = [];
    const gl = {
        TEXTURE_2D: 1, ALPHA: 2, LUMINANCE: 3, R8: 4, RGBA16F: 5, RGBA32F: 6, RGBA: 7, RGBA8: 8,
        activeTexture: (u: number) => { calls.push(['active', u]); },
        bindTexture: (t: number, x: object | null) => { calls.push(['bind', t, x]); },
        deleteTexture: (x: object | null) => { calls.push(['delete', x]); },
        texImage2D: (...a: unknown[]) => { calls.push(['tex', ...a]); },
    };
    return { gl: gl as unknown as WebGL2RenderingContext, calls };
}

describe('LightingDiag（?perf 的打光計數，只觀察）', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
        store.clear();
        vi.stubGlobal('window', { addEventListener: () => {}, innerWidth: 100 });
        vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
    });
    afterEach(() => { vi.unstubAllGlobals(); RenderStats.setEnabled(false); });

    it('is not created without ?perf (GL methods untouched)', () => {
        RenderStats.setEnabled(false);
        const { gl } = fakeGl();
        const before = gl.texImage2D;
        expect(LightingDiag.create(gl)).toBeNull();
        expect(gl.texImage2D).toBe(before);
    });

    it('counts source uploads, classifies live texture bytes, passes every call through, and writes a flight record', () => {
        RenderStats.setEnabled(true);
        const { gl, calls } = fakeGl();
        const d = LightingDiag.create(gl);
        expect(d).not.toBeNull();
        const src = {}, rt = {};
        gl.activeTexture(0);
        gl.bindTexture(gl.TEXTURE_2D, src);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, 0, { width: 100, height: 50 } as unknown as HTMLCanvasElement);
        gl.bindTexture(gl.TEXTURE_2D, rt);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 10, 10, 0, gl.RGBA, 0, null);
        expect(calls.filter((c) => c[0] === 'tex')).toHaveLength(2);
        d!.begin(100, 100);
        d!.lap('mask');
        d!.end();
        const lines = d!.lines(false);
        expect(lines[0]).toContain('srcUp:1/0.01Mpx');
        expect(lines[1]).toContain('src:1/0.0MB');
        expect(lines[1]).toContain('hdr:1/');
        gl.deleteTexture(rt);
        expect(d!.lines(false)[1]).toContain('hdr:0/');
        expect(JSON.parse(store.get(LIGHTING.FLIGHT.KEY) ?? '{}').clean).toBe(false);
    });
});
