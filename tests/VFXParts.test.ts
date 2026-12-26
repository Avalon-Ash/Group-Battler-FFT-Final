import { existsSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { VFX_FILMS, type VFXFilmId } from '../data/vfx/parts/filmManifest';
import { filmLoop } from '../engine/renderers/vfxparts/FilmSheets';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';
import { VFX_RAMPS, VFX_NEUTRALS } from '../data/vfx/parts/vfxPalette';
import {
    type PartSpec, normalizePartSpec, partKey, partBounds, partBlend, frameCountForTier,
    quantizeSize, quantizeSeed, boltPolyline, createPartRng, partBakeScale, domeCells,
} from '../engine/renderers/vfxparts/PartSpec';
import { createVFXPartStore, partBakersReady, drawPart, partFrameAt } from '../engine/renderers/vfxparts/VFXPartStore';

/** 只記錄呼叫的假 2D context：所有方法皆為 no-op，漸層物件可加色標。 */
function makeFakeCtx(log: string[] = []): CanvasRenderingContext2D {
    const gradient = { addColorStop: () => {} };
    const target: Record<string, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
    return new Proxy(target, {
        get(t, prop: string) {
            if (prop in t) return t[prop];
            if (prop === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
            if (prop.startsWith('create')) return () => gradient;
            return (...args: unknown[]) => { log.push(prop); return args.length ? undefined : undefined; };
        },
        set(t, prop: string, v) { t[prop] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
}

const fakeSurface = (w: number, h: number) => ({
    canvas: { width: w, height: h } as HTMLCanvasElement,
    ctx: makeFakeCtx(),
});

const ALL_SPECS: PartSpec[] = [
    { kind: 'glow', radius: 30, ramp: 'LION_HOLY' },
    { kind: 'ring', radius: 30, thickness: 6, ramp: 'ASH_FIRE', roughness: 1, seed: 2 },
    { kind: 'wave', radius: 30, ramp: 'ASH_FIRE', roughness: 1, seed: 2 },
    { kind: 'burst', radius: 40, ramp: 'LION_HOLY', seed: 1 },
    { kind: 'crack', radius: 64, ramp: 'ASH_FIRE', seed: 1 },
    { kind: 'slashArc', radius: 40, arcDeg: 130, thickness: 10, ramp: 'LION_PHYSICAL' },
    { kind: 'rays', radius: 40, count: 12, ramp: 'LION_HOLY', lengthJitter: 0.5 },
    { kind: 'bolt', length: 90, branches: 3, ramp: 'LION_LIGHTNING', seed: 1 },
    { kind: 'flame', height: 60, ramp: 'ASH_FIRE', jagged: true },
    { kind: 'smoke', radius: 30, color: 'ASH', roughness: 1 },
    { kind: 'shard', size: 14, shape: 'crystal', ramp: 'LION_ICE' },
    { kind: 'shard', size: 14, shape: 'hex', ramp: 'LION_HOLY' },
    { kind: 'shard', size: 14, shape: 'rock', ramp: 'ASH_PHYSICAL' },
    { kind: 'shard', size: 14, shape: 'bone', ramp: 'ASH_PHYSICAL' },
    { kind: 'sigil', radius: 40, emblem: 'sun', ramp: 'LION_HOLY' },
    { kind: 'sigil', radius: 40, emblem: 'lionShield', ramp: 'LION_ARCANE' },
    { kind: 'sigil', radius: 40, emblem: 'hornSkull', ramp: 'ASH_FIRE' },
    { kind: 'sigil', radius: 40, emblem: 'invTriangle', ramp: 'ASH_VOID' },
    { kind: 'pillar', width: 30, height: 90, ramp: 'LION_HOLY' },
    { kind: 'spark', length: 40, ramp: 'LION_LIGHTNING' },
    { kind: 'droplet', size: 14, ramp: 'ASH_BLOOD' },
    { kind: 'prism', radius: 38, height: 67, ramp: 'STATUS_SKY', layout: 'POINTY', style: 'glass' },
    { kind: 'prism', radius: 38, height: 8, ramp: 'LION_ICE', style: 'solid' },
    { kind: 'dome', radius: 60, ramp: 'LION_HOLY' },
    { kind: 'beam', width: 24, ramp: 'LION_HOLY', edge: 'lance' },
    { kind: 'beam', width: 24, ramp: 'LION_HOLY', edge: 'helix' },
    { kind: 'spiral', radius: 40, arms: 3, turns: 0.75, thickness: 10, ramp: 'LION_VOID' },
    { kind: 'film', film: 'tr_u4' },
];

// 畫法延後載入；沒等它，烘焙測試只會畫到空白
await partBakersReady;

describe('retained bridge source', () => {
    it('keeps an evicted source alive across flushes until its last retained reader leaves', () => {
        const store = createVFXPartStore(fakeSurface);
        const image = store.get(ALL_SPECS[0]).frames[0];
        store.retainSource(image);
        store.retainSource(image);
        store.setDeferRelease(true);
        const released = vi.fn();
        store.onRelease(released);
        void store.get(ALL_SPECS[1]).frames;
        expect(store.evictBytes(1)).toBeGreaterThan(0);
        store.flushReleased();
        expect(image.width).toBeGreaterThan(0);
        expect(released).not.toHaveBeenCalled();
        store.unretainSource(image);
        store.setDeferRelease(false);
        expect(released).not.toHaveBeenCalled();
        store.unretainSource(image);
        store.flushReleased();
        store.flushReleased();
        expect(image.width).toBe(0);
        expect(released).toHaveBeenCalledExactlyOnceWith(image);
    });
});

describe('VFX part palette', () => {
    it('every ramp and neutral is a #rrggbb color', () => {
        for (const ramp of Object.values(VFX_RAMPS)) {
            for (const c of [ramp.core, ramp.main, ramp.dark]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
        }
        for (const c of Object.values(VFX_NEUTRALS)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    });
});

describe('PartSpec quantization', () => {
    it('quantizes sizes up to the next step and clamps at the top', () => {
        expect(quantizeSize(30)).toBe(32);
        expect(quantizeSize(32)).toBe(32);
        expect(quantizeSize(9999)).toBe(VFX_PARTS.SIZE_STEPS[VFX_PARTS.SIZE_STEPS.length - 1]);
    });

    it('limits seeds to SEED_VARIANTS', () => {
        expect(quantizeSeed(VFX_PARTS.SEED_VARIANTS + 1)).toBe(1);
        expect(quantizeSeed(undefined)).toBe(0);
    });

    it('nearby parameters share one cache key', () => {
        const a = normalizePartSpec({ kind: 'ring', radius: 29, thickness: 5, ramp: 'LION_HOLY', roughness: 0.05 });
        const b = normalizePartSpec({ kind: 'ring', radius: 31, thickness: 6, ramp: 'LION_HOLY', roughness: 0.1 });
        expect(partKey(a, 1)).toBe(partKey(b, 1));
        const c = normalizePartSpec({ kind: 'ring', radius: 31, thickness: 6, ramp: 'ASH_FIRE' });
        expect(partKey(a, 1)).not.toBe(partKey(c, 1));
    });

    it('magicCircle: layers and styles get separate sprites, bounds cover the blurred halo, blend is additive', () => {
        const base = { kind: 'magicCircle', radius: 47, ramp: 'LION_ARCANE', layer: 'outer', style: 'LION', seed: 1 } as const;
        const outer = normalizePartSpec(base);
        const inner = normalizePartSpec({ ...base, layer: 'inner' });
        const ash = normalizePartSpec({ ...base, style: 'ASH' });
        expect(new Set([partKey(outer, 1), partKey(inner, 1), partKey(ash, 1)]).size).toBe(3);
        const M = VFX_PARTS.MAGIC;
        const r = outer.kind === 'magicCircle' ? outer.radius : 0;
        const b = partBounds(outer);
        expect(b.width).toBeGreaterThanOrEqual((r + M.BLUR * 2 + M.RING_A.W * M.HALO_WIDTH_MUL) * 2);
        expect(b.anchorX).toBe(b.width / 2);
        expect(partBlend(outer)).toBe('lighter');
    });

    it('cache key includes frame count but no time', () => {
        const n = normalizePartSpec({ kind: 'flame', height: 60, ramp: 'ASH_FIRE' });
        expect(partKey(n, 8)).not.toBe(partKey(n, 4));
        expect(partKey(n, 8)).not.toMatch(/(^|\|)(time|t)=/);
    });

    it('lower tiers keep at least MIN_FRAMES and static parts stay single-frame', () => {
        expect(frameCountForTier('flame', 0)).toBe(VFX_PARTS.FRAMES.flame);
        expect(frameCountForTier('flame', 3)).toBeLessThan(VFX_PARTS.FRAMES.flame);
        expect(frameCountForTier('bolt', 3)).toBeGreaterThanOrEqual(VFX_PARTS.MIN_FRAMES);
        expect(frameCountForTier('glow', 3)).toBe(1);
    });

    it('light parts are additive; smoke, droplets, rock and bone are not (ART_SPEC §10-4)', () => {
        expect(partBlend(normalizePartSpec({ kind: 'glow', radius: 10, ramp: 'LION_HOLY' }))).toBe('lighter');
        expect(partBlend(normalizePartSpec({ kind: 'smoke', radius: 10, color: 'ASH' }))).toBe('source-over');
        expect(partBlend(normalizePartSpec({ kind: 'droplet', size: 10, ramp: 'ASH_BLOOD' }))).toBe('source-over');
        expect(partBlend(normalizePartSpec({ kind: 'shard', size: 10, shape: 'rock', ramp: 'ASH_PHYSICAL' }))).toBe('source-over');
        expect(partBlend(normalizePartSpec({ kind: 'shard', size: 10, shape: 'crystal', ramp: 'LION_ICE' }))).toBe('lighter');
    });

    it('solid ramps (blood, poison, abyss) never use additive blending', () => {
        expect(partBlend(normalizePartSpec({ kind: 'slashArc', radius: 40, arcDeg: 120, thickness: 10, ramp: 'ASH_BLOOD' }))).toBe('source-over');
        expect(partBlend(normalizePartSpec({ kind: 'glow', radius: 40, ramp: 'ASH_VOID' }))).toBe('source-over');
        expect(partBlend(normalizePartSpec({ kind: 'slashArc', radius: 40, arcDeg: 120, thickness: 10, ramp: 'ASH_FIRE' }))).toBe('lighter');
    });

    it('seeds that do not change the shape do not split the cache', () => {
        const ringKey = (seed: number) => partKey(normalizePartSpec({ kind: 'ring', radius: 30, thickness: 6, ramp: 'LION_HOLY', seed }), 1);
        expect(ringKey(1)).toBe(ringKey(2));
        const roughKey = (seed: number) => partKey(normalizePartSpec({ kind: 'ring', radius: 30, thickness: 6, ramp: 'ASH_FIRE', roughness: 1, seed }), 1);
        expect(roughKey(1)).not.toBe(roughKey(2));
        const crystalKey = (seed: number) => partKey(normalizePartSpec({ kind: 'shard', size: 10, shape: 'crystal', ramp: 'LION_ICE', seed }), 1);
        expect(crystalKey(1)).toBe(crystalKey(3));
    });

    it('bounds contain the anchor for every part', () => {
        for (const spec of ALL_SPECS) {
            const b = partBounds(normalizePartSpec(spec));
            expect(b.width).toBeGreaterThan(0);
            expect(b.height).toBeGreaterThan(0);
            expect(b.anchorX).toBeGreaterThanOrEqual(0);
            expect(b.anchorX).toBeLessThanOrEqual(b.width);
            expect(b.anchorY).toBeGreaterThanOrEqual(0);
            expect(b.anchorY).toBeLessThanOrEqual(b.height);
        }
    });
});

describe('bolt geometry', () => {
    it('is deterministic per seed, starts at the top and lands on the impact point', () => {
        const a = boltPolyline(100, 3);
        expect(boltPolyline(100, 3)).toEqual(a);
        expect(boltPolyline(100, 4)).not.toEqual(a);
        expect(a[0]).toEqual([0, 0]);
        expect(a[a.length - 1]).toEqual([0, 100]);
        for (const [x] of a) expect(Math.abs(x)).toBeLessThan(100 * VFX_PARTS.BOLT.WIDTH_RATIO);
    });

    it('part rng is deterministic and in [0,1)', () => {
        const r1 = createPartRng(7), r2 = createPartRng(7);
        for (let i = 0; i < 50; i++) {
            const v = r1();
            expect(v).toBe(r2());
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
        }
    });
});

describe('VFXPartStore', () => {
    it('keeps mobile limits at 96 MiB / 320 and evicts the same static working set only at tier 3', () => {
        for (const tier of [2, 3]) {
            expect(VFX_PARTS.MAX_BYTES_BY_TIER[tier]).toBe(96 * 1024 * 1024);
            expect(VFX_PARTS.MAX_ENTRIES_BY_TIER[tier]).toBe(320);
        }
        const desktop = createVFXPartStore(fakeSurface, () => 0);
        const mobile = createVFXPartStore(fakeSurface, () => 3);
        // 觸控裝置停在階層 0（跑得順不降階）也要用手機上限
        const touch = createVFXPartStore(fakeSurface, () => 0, true);
        // Static sprites have identical frame counts and byte sizes across tiers.
        const specs: PartSpec[] = (Object.keys(VFX_RAMPS) as Array<keyof typeof VFX_RAMPS>)
            .slice(0, 25).map((ramp) => ({ kind: 'ring', radius: 256, thickness: 6, ramp }));
        let total = 0;
        for (const spec of specs) {
            const sprite = desktop.get(spec);
            total += sprite.bytes;
            expect(mobile.get(spec).bytes).toBe(sprite.bytes);
            touch.get(spec);
        }
        expect(total).toBeGreaterThan(96 * 1024 * 1024);
        expect(total).toBeLessThanOrEqual(VFX_PARTS.MAX_BYTES_BY_TIER[0]);
        expect(desktop.stats().evictions).toBe(0);
        expect(desktop.size()).toBe(specs.length);
        expect(mobile.stats().evictions).toBeGreaterThan(0);
        expect(mobile.bytes()).toBeLessThanOrEqual(96 * 1024 * 1024);
        expect(touch.stats().evictions).toBeGreaterThan(0);
        expect(touch.bytes()).toBeLessThanOrEqual(96 * 1024 * 1024);
    });

    it('bakes every part kind without throwing, at BAKE_SCALE resolution', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        for (const spec of ALL_SPECS) {
            if (spec.kind === 'film') continue; // 圖檔解碼後才有影格，見下方 film part
            const s = store.get(spec);
            expect(s.frames.length).toBe(frameCountForTier(spec.kind, 0));
            expect(s.frames[0].width).toBe(Math.ceil(s.width * partBakeScale(normalizePartSpec(spec))));
        }
    });

    it('caches by quantized parameters (hit on repeat, miss on new tier frame count)', () => {
        let tier = 0;
        const store = createVFXPartStore(fakeSurface, () => tier);
        const spec: PartSpec = { kind: 'flame', height: 60, ramp: 'ASH_FIRE' };
        const a = store.get(spec);
        expect(store.get({ ...spec, height: 62 })).toBe(a);
        expect(store.stats()).toMatchObject({ hits: 1, misses: 1 });
        tier = 3;
        const b = store.get(spec);
        expect(b).not.toBe(a);
        expect(b.frames.length).toBeLessThan(a.frames.length);
        // 循環週期不因降階改變
        expect(b.frames.length / b.fps).toBeCloseTo(a.frames.length / a.fps);
    });

    it('tracks bytes and stays within MAX_BYTES', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        for (let i = 0; i < 40; i++) store.get({ kind: 'flame', height: 256, ramp: i % 2 ? 'ASH_FIRE' : 'LION_HOLY', jagged: i % 4 < 2 });
        for (const ramp of Object.keys(VFX_RAMPS) as Array<keyof typeof VFX_RAMPS>) store.get({ kind: 'glow', radius: 256, ramp });
        expect(store.bytes()).toBeLessThanOrEqual(VFX_PARTS.MAX_BYTES_BY_TIER[0]);
        expect(store.bytes()).toBeGreaterThan(0);
    });

    it('evicts least-recently-used entries beyond MAX_ENTRIES', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        const first: PartSpec = { kind: 'glow', radius: 4, ramp: 'LION_HOLY' };
        store.get(first);
        const ramps = Object.keys(VFX_RAMPS) as Array<keyof typeof VFX_RAMPS>;
        let n = 0;
        outer: for (const ramp of ramps) {
            // 小尺寸避免先觸發位元組預算，只測條目上限
            for (let count = 3; count <= 32; count++) {
                for (const radius of [4, 8]) {
                    store.get({ kind: 'rays', radius, count, ramp });
                    store.get(first); // 保持最近使用
                    if (++n > VFX_PARTS.MAX_ENTRIES_BY_TIER[0] + 5) break outer;
                }
            }
        }
        expect(store.size()).toBe(VFX_PARTS.MAX_ENTRIES_BY_TIER[0]);
        expect(store.stats().evictions).toBeGreaterThan(0);
        const misses = store.stats().misses;
        store.get(first);
        expect(store.stats().misses).toBe(misses);
    });
});

describe('drawPart', () => {
    it('restores alpha and blend, and only draws images', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        const sprite = store.get({ kind: 'slashArc', radius: 40, arcDeg: 120, thickness: 10, ramp: 'LION_PHYSICAL' });
        const log: string[] = [];
        const ctx = makeFakeCtx(log);
        ctx.globalAlpha = 0.8;
        drawPart(ctx, sprite, 10, 20, { alpha: 0.5, rotation: 0.3 });
        expect(ctx.globalAlpha).toBe(0.8);
        expect(ctx.globalCompositeOperation).toBe('source-over');
        expect(log.filter((m) => m === 'drawImage')).toHaveLength(1);
        for (const banned of ['createRadialGradient', 'createLinearGradient', 'arc', 'fill', 'stroke', 'clip']) {
            expect(log).not.toContain(banned);
        }
    });

    it('frame selection loops', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        const sprite = store.get({ kind: 'flame', height: 60, ramp: 'ASH_FIRE' });
        const n = sprite.frames.length;
        expect(partFrameAt(sprite, 0, 10)).toBe(0);
        expect(partFrameAt(sprite, n / 10, 10)).toBe(0);
        expect(partFrameAt(sprite, 0.1, 10)).toBe(1);
    });
});

describe('film part', () => {
    it('每張連續圖都有檔案，格數＝影格基準，命中前後（循環圖是一圈）的長度為正', () => {
        for (const [id, f] of Object.entries(VFX_FILMS)) {
            expect(existsSync(`public/assets/vfx/${id}.webp`), id).toBe(true);
            const loop = filmLoop(id as VFXFilmId);
            if (/^(\w\w_[abm]\d|fx_\w+)$/.test(id)) { // 小招與登記特效：格數由配方指定，每秒不少於 60 格
                expect(f.frames / (f.pre + f.post), id).toBeGreaterThanOrEqual(60);
            } else expect(f.frames, id).toBe(loop ? Math.round(loop * VFX_PARTS.FILM_LOOP_FPS) : VFX_PARTS.FRAMES.film);
            expect(Math.min(filmLoop(id as VFXFilmId) || Math.min(f.pre, f.post), f.opacity), id).toBeGreaterThan(0);
        }
    });

    it('還沒解碼時只有一張空白小圖；排序鍵推到貼地前緣', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        const sprite = store.get({ kind: 'film', film: 'tr_u4' });
        expect(sprite.frames).toHaveLength(1);
        expect(sprite.frames[0].width).toBe(1);
        expect(sprite.footReach).toBeCloseTo(VFX_FILMS.tr_u4.height - VFX_FILMS.tr_u4.anchorY);
    });
});

describe('dome part', () => {
    const cells = domeCells(VFX_PARTS.DOME.RINGS);
    it('covers the hemisphere with hexes that stay inside the baked outline', () => {
        expect(cells.length).toBeGreaterThan(VFX_PARTS.DOME.RINGS * 6);
        for (const p of cells.flat()) {
            expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(1 + 1e-9);
            // 底緣以下只能到貼地橢圓
            if (p.y > 0) expect(Math.hypot(p.x, p.y / 0.5)).toBeLessThanOrEqual(1 + 1e-9);
        }
    });
    it('is left-right symmetric with one cell centred on the top', () => {
        const key = (x: number, y: number) => `${Math.round(Math.abs(x) * 1e6) === 0 ? 0 : Math.round(x * 1e6)},${Math.round(y * 1e6)}`;
        const all = new Set(cells.flat().map((p) => key(p.x, p.y)));
        for (const p of cells.flat()) expect(all.has(key(-p.x, p.y))).toBe(true);
    });
    it('anchors at the base centre and bakes as additive light', () => {
        const n = normalizePartSpec({ kind: 'dome', radius: 128, ramp: 'LION_HOLY' });
        const b = partBounds(n);
        expect(b.anchorX).toBeCloseTo(b.width / 2);
        expect(b.anchorY).toBeGreaterThanOrEqual(128);
        expect(b.height - b.anchorY).toBeGreaterThanOrEqual(128 * 0.5);
        expect(partBlend(n)).toBe('lighter');
    });
    it('only the dome sorts at its ground front edge', () => {
        const store = createVFXPartStore(fakeSurface, () => 0);
        expect(store.get({ kind: 'dome', radius: 128, ramp: 'LION_HOLY' })?.footReach).toBe(64);
        expect(store.get({ kind: 'glow', radius: 32, ramp: 'LION_HOLY' })?.footReach).toBeUndefined();
    });
});

describe('prism part', () => {
    it('quantizes radius/height to PRISM.STEP (not SIZE_STEPS) and defaults the layout', () => {
        const n = normalizePartSpec({ kind: 'prism', radius: 37.2, height: 66.6, ramp: 'STATUS_SKY', style: 'glass' });
        expect(n).toMatchObject({ radius: 38, height: 66, layout: 'FLAT' });
    });
    it('anchors at the base centre with one squashed hex above and below', () => {
        const b = partBounds(normalizePartSpec({ kind: 'prism', radius: 38, height: 60, ramp: 'LION_ICE', layout: 'FLAT', style: 'solid' }));
        expect(b.anchorX).toBeCloseTo(b.width / 2);
        expect(b.height - b.anchorY).toBeCloseTo(38 * 0.5 + VFX_PARTS.PAD);
        expect(b.anchorY).toBeCloseTo(VFX_PARTS.PAD + 38 * 0.5 + 60);
    });
    it('solid prisms use source-over, glass prisms are additive light', () => {
        expect(partBlend(normalizePartSpec({ kind: 'prism', radius: 38, height: 8, ramp: 'LION_ICE', style: 'solid' }))).toBe('source-over');
        expect(partBlend(normalizePartSpec({ kind: 'prism', radius: 38, height: 8, ramp: 'LION_ICE', style: 'glass' }))).toBe('lighter');
    });
});

describe('畫法延後載入', () => {
    it('載入前烘的是空白；載完清快取後，持有中的 sprite 讀 frames 會重烘', async () => {
        vi.resetModules();
        const { createVFXPartStore: create, partBakersReady: ready } = await import('../engine/renderers/vfxparts/VFXPartStore');
        const log: string[] = [];
        const store = create((w, h) => ({ canvas: { width: w, height: h } as HTMLCanvasElement, ctx: makeFakeCtx(log) }), () => 0);
        const sprite = store.get({ kind: 'glow', radius: 30, ramp: 'LION_HOLY' });
        expect(log).not.toContain('fill');
        await ready;
        store.clear();
        expect(sprite.frames.length).toBe(1);
        expect(log).toContain('fill');
    });
});
