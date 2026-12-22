import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { releaseCanvas, isCanvasReleased } from '../engine/graphics/CanvasUtils';
import {
    terrainSpriteKey,
    createTerrainSpriteStore,
    SurfaceFactory,
    TerrainSpriteEntry,
} from '../engine/renderers/grid/TerrainBlockCache';
import { GlowTextCache } from '../engine/renderers/hud/GlowTextCache';
import { RENDER_CACHE, RENDER_HOTSPOT_CACHE, TerrainTheme } from '../constants';
import { HexLayout } from '../types';
import { MATERIAL_CONFIG } from '../data/vfx/materialConfig';

/**
 * 丟掉的離屏畫布要明確釋放（寬高設 0）：沒釋放的畫布點陣留在 GPU 行程直到 GC（docs/archive/plans/canvas-workset.md §3.2、§6 P1）。
 * 釋放後不能再被畫：drawImage 一張寬或高為 0 的畫布會丟 InvalidStateError，整幀中斷。
 */

const SPRITE_PX = 64;

const makeCanvas = (w = SPRITE_PX, h = SPRITE_PX) => ({ width: w, height: h }) as unknown as HTMLCanvasElement;
const mockFactory: SurfaceFactory = (width: number, height: number) => ({
    canvas: makeCanvas(width, height),
    ctx: {} as unknown as CanvasRenderingContext2D,
});
const makeEntry = (): TerrainSpriteEntry => ({
    canvas: makeCanvas(),
    anchorX: SPRITE_PX / 2,
    anchorY: SPRITE_PX / 2,
    width: SPRITE_PX,
    height: SPRITE_PX,
});

const themeA: TerrainTheme = { top: '#111', sideLight: '#222', sideDark: '#333', detail: '#444', rim: '#555' };
const themeB: TerrainTheme = { top: '#666', sideLight: '#777', sideDark: '#888', detail: '#999', rim: '#aaa' };
const layout: HexLayout = 'FLAT';
const scaleA = RENDER_CACHE.SCALE_STEPS[0];
const scaleB = RENDER_CACHE.SCALE_STEPS[2];

describe('releaseCanvas', () => {
    it('sets both dimensions to 0 and is idempotent', () => {
        const c = makeCanvas(128, 32);
        expect(isCanvasReleased(c)).toBe(false);
        releaseCanvas(c);
        expect(c.width).toBe(0);
        expect(c.height).toBe(0);
        expect(isCanvasReleased(c)).toBe(true);
        releaseCanvas(c);
        releaseCanvas(null);
        expect(isCanvasReleased(c)).toBe(true);
    });
});

describe('TerrainBlockCache releases dropped sprites', () => {
    beforeEach(() => {
        // 凍結時鐘：烘焙不耗預算，除非測試自己指定 budgetMs
        vi.spyOn(performance, 'now').mockReturnValue(0);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('clear() releases every cached canvas', () => {
        const store = createTerrainSpriteStore(mockFactory);
        const a = store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 1, 0, 0, scaleA), makeEntry)!;
        const b = store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 1, 1, 0, scaleB), makeEntry)!;
        store.clear();
        expect(isCanvasReleased(a.canvas)).toBe(true);
        expect(isCanvasReleased(b.canvas)).toBe(true);
    });

    it('evictOtherThemes releases only the other themes', () => {
        const store = createTerrainSpriteStore(mockFactory);
        const keep = store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 1, 0, 0, scaleA), makeEntry)!;
        const drop = store.get(terrainSpriteKey(themeB, layout, 'MAGMA', 1, 0, 0, scaleA), makeEntry)!;
        expect(store.evictOtherThemes(themeA)).toBe(1);
        expect(isCanvasReleased(drop.canvas)).toBe(true);
        expect(isCanvasReleased(keep.canvas)).toBe(false);
    });

    it('overflow eviction releases the evicted other-scale sprites and keeps the current scale', () => {
        const store = createTerrainSpriteStore(mockFactory);
        const half = RENDER_CACHE.MAX_TERRAIN_SPRITES / 2;
        const atA: TerrainSpriteEntry[] = [];
        const atB: TerrainSpriteEntry[] = [];
        for (let i = 0; i < half; i++) {
            const h = Math.floor(i / 16) / RENDER_CACHE.HEIGHT_KEY_SCALE;
            atA.push(store.get(terrainSpriteKey(themeA, layout, 'MAGMA', h, i % 16, 0, scaleA), makeEntry)!);
            atB.push(store.get(terrainSpriteKey(themeA, layout, 'MAGMA', h, i % 16, 0, scaleB), makeEntry)!);
        }
        store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 90, 0, 0, scaleB), makeEntry);
        expect(atA.every((e) => isCanvasReleased(e.canvas))).toBe(true);
        expect(atB.some((e) => isCanvasReleased(e.canvas))).toBe(false);
    });

    it('a material-config change releases the stale sprites', () => {
        const store = createTerrainSpriteStore(mockFactory);
        const before = store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 1, 0, 0, scaleA), makeEntry)!;
        const prev = MATERIAL_CONFIG.terrain.grain.strength;
        MATERIAL_CONFIG.terrain.grain.strength = prev + 1;
        try {
            store.checkMaterialSignature();
        } finally {
            MATERIAL_CONFIG.terrain.grain.strength = prev;
            store.checkMaterialSignature();
        }
        expect(isCanvasReleased(before.canvas)).toBe(true);
    });

    it('never hands back a released tile fallback once the bake budget is spent', () => {
        const store = createTerrainSpriteStore(mockFactory);
        // 同一格上一次畫的 sprite（TerrainRenderer.lastSpriteByTile 留著它），之後被快取內部清掉並釋放
        const prev = store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 1, 0, 0, scaleA), makeEntry)!;
        store.clear();
        expect(isCanvasReleased(prev.canvas)).toBe(true);

        const newKey = terrainSpriteKey(themeA, layout, 'MAGMA', 2, 0, 0, scaleA);
        // 預算 0 ＝ 已用完：轉場中延後（回 null），不得借用已釋放的那張
        expect(store.get(newKey, makeEntry, { tileFallback: prev, defer: true, budgetMs: 0 })).toBeNull();
        // 不在轉場：照舊強制烘焙一張新的
        const baked = store.get(newKey, makeEntry, { tileFallback: prev, budgetMs: 0 });
        expect(baked).not.toBe(prev);
        expect(isCanvasReleased(baked!.canvas)).toBe(false);
    });

    it('still borrows a live tile fallback when the budget is spent', () => {
        const store = createTerrainSpriteStore(mockFactory);
        const prev = makeEntry();
        const got = store.get(terrainSpriteKey(themeA, layout, 'MAGMA', 3, 0, 0, scaleA), makeEntry, { tileFallback: prev, defer: true, budgetMs: 0 });
        expect(got).toBe(prev);
    });
});

describe('GlowTextCache releases dropped sprites', () => {
    beforeEach(() => {
        const ctx = new Proxy({}, {
            get: (_t, prop) => (prop === 'measureText' ? () => ({ width: 10 }) : () => undefined),
            set: () => true,
        });
        vi.stubGlobal('document', {
            createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
        });
        GlowTextCache.clear();
    });
    afterEach(() => {
        GlowTextCache.clear();
        vi.unstubAllGlobals();
    });

    it('overflow eviction releases the oldest sprite only', () => {
        const first = GlowTextCache.getRect(4, 4, '#fff', 2, 1);
        const second = GlowTextCache.getRect(5, 4, '#fff', 2, 1);
        for (let i = 0; i < RENDER_HOTSPOT_CACHE.MAX_GLOW_TEXT_SPRITES - 1; i++) {
            GlowTextCache.getText(`t${i}`, '10px a', 10, '#fff', '#0ff', 2, 1);
        }
        expect(isCanvasReleased(first.canvas)).toBe(true);
        expect(isCanvasReleased(second.canvas)).toBe(false);
        expect(GlowTextCache.size()).toBe(RENDER_HOTSPOT_CACHE.MAX_GLOW_TEXT_SPRITES);
    });

    it('clear() releases every cached sprite', () => {
        const a = GlowTextCache.getText('A', '10px a', 10, '#fff', '#0ff', 2, 1);
        const b = GlowTextCache.getRect(4, 4, '#fff', 2, 1);
        GlowTextCache.clear();
        expect(isCanvasReleased(a.canvas)).toBe(true);
        expect(isCanvasReleased(b.canvas)).toBe(true);
    });
});
