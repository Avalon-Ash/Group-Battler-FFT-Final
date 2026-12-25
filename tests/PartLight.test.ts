import { describe, expect, it } from 'vitest';
import { partLight, type PartSpec } from '../engine/renderers/vfxparts/PartSpec';
import { createVFXPartStore, drawPart } from '../engine/renderers/vfxparts/VFXPartStore';
import { bridgeLightContexts, partLightMark } from '../engine/renderers/bridge/PlaneMark';
import { VFX_RAMPS, VFX_SOLID_RAMPS, VFX_UNLIT_RAMPS, type VFXRampId } from '../data/vfx/parts/vfxPalette';
import { BIOME_ATMOSPHERE, WEATHER_AMBIENCE } from '../data/vfx/terrainAmbience';
import { hexToRgbChannels } from '../data/ui/tokens';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';

// ADR 0031：「哪些零件是仿光效」只在 PartSpec.partLight。

const lightRamp = (Object.keys(VFX_RAMPS) as VFXRampId[]).find((r) => !VFX_SOLID_RAMPS.includes(r) && !VFX_UNLIT_RAMPS.includes(r)) as VFXRampId;
const solidRamp = VFX_SOLID_RAMPS[0];

/** 烘焙用的假畫布：只要呼叫不出錯 */
const fakeSurface = (w: number, h: number) => ({
    canvas: { width: w, height: h } as HTMLCanvasElement,
    ctx: new Proxy({}, { get: (_t, prop: string) => (...args: unknown[]) => (prop.startsWith('create') ? { addColorStop: () => {} } : args.length) }) as unknown as CanvasRenderingContext2D,
});

describe('partLight：仿光效零件只定義在零件表一處', () => {
    it('只有柔邊、加法的 glow 回光，顏色是色階 main', () => {
        const l = partLight({ kind: 'glow', radius: 40, ramp: lightRamp });
        const expected = hexToRgbChannels(VFX_RAMPS[lightRamp].main).split(' ').map((c) => Number(c) / 255);
        expect(l?.radius).toBe(40);
        expect(l?.color).toEqual(expected);
    });

    it('硬光暈、實體色階的 glow、其他零件不是光', () => {
        const others: PartSpec[] = [
            { kind: 'glow', radius: 40, ramp: lightRamp, hard: true },
            { kind: 'glow', radius: 40, ramp: solidRamp },
            { kind: 'ring', radius: 30, thickness: 6, ramp: lightRamp },
            { kind: 'rays', radius: 30, count: 8, ramp: lightRamp },
        ];
        for (const n of others) expect(partLight(n)).toBeNull();
    });

    it('天氣與地圖氛圍的零件都不是光（霧、孢子、火星整場都在，不該照亮地面）', () => {
        const parts = [...Object.values(WEATHER_AMBIENCE), ...Object.values(BIOME_ATMOSPHERE).flat()].flatMap((layer) => layer.parts);
        expect(parts.some((p) => p.kind === 'glow' && !p.hard)).toBe(true);
        for (const p of parts) expect(partLight(p), JSON.stringify(p)).toBeNull();
    });

    it('烘好的 sprite 帶著光，半徑是量化後的零件半徑（painter 的 scale 把它縮回實際大小）', () => {
        const glow = createVFXPartStore(fakeSurface, () => 0).get({ kind: 'glow', radius: 40, ramp: lightRamp });
        expect(glow.light?.radius).toBe(glow.width / 2 - VFX_PARTS.PAD);
    });
});

describe('drawPart：仿光效零件照貼原圖，光只附在記錄畫布的那一筆上', () => {
    const glow = createVFXPartStore(fakeSurface, () => 0).get({ kind: 'glow', radius: 40, ramp: lightRamp });

    /** 記下每次 drawImage 的目的寬高，和那一刻附著的光 */
    function draw(recording: boolean) {
        const blits: { w: number; h: number; light: unknown; scale: number }[] = [];
        const ctx = {
            globalAlpha: 1, globalCompositeOperation: 'source-over',
            drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) => { blits.push({ w, h, light: partLightMark.light, scale: partLightMark.scale }); },
        } as unknown as CanvasRenderingContext2D;
        if (recording) bridgeLightContexts.add(ctx);
        drawPart(ctx, glow, 5, 7, { scale: 2 });
        return blits;
    }

    it('一般畫布：貼一次、原尺寸，不附光', () => {
        expect(draw(false)).toMatchObject([{ w: glow.width * 2, h: glow.height * 2, light: null }]);
    });

    it('畫家橋的記錄畫布：貼一次、原尺寸，附上零件的光與縮放，畫完清掉', () => {
        expect(draw(true)).toMatchObject([{ w: glow.width * 2, h: glow.height * 2, light: glow.light, scale: 2 }]);
        expect(partLightMark.light).toBeNull();
    });
});
