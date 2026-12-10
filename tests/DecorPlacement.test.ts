// 解耦小包②：地表小物件的選圖規則只有一份（DecorPlacement）。
// 三個呼叫端（2.5D paintStaticDecor、2.5D bakeGrassDecor、3D groundDecorPlacements）向圖集要的
// (type, frame) 序列與擺放位置，必須和同一份規則的輸出相同。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MATERIAL_CONFIG } from '../data/vfx/materialConfig';
import { GRASS_DETAIL, STATIC_DECOR_FRAME_STEP, TERRAIN_AMBIENCE } from '../data/vfx/terrainAmbience';
import { grassDecorPlacements, staticDecorPlacements } from '../engine/graphics/utils/DecorPlacement';
import { groundDecorPlacements } from '../engine/render3d/scene/terrain/GroundDecor';
import { obstacleSpriteStore } from '../engine/renderers/grid/ObstacleSpriteStore';
import { TerrainLoopAtlas } from '../engine/renderers/grid/TerrainLoopAtlas';
import { paintStaticDecor } from '../engine/renderers/grid/TerrainRenderer';
import type { TerrainAmbienceBiome } from '../types';

const biomes = Object.keys(TERRAIN_AMBIENCE) as TerrainAmbienceBiome[];
/** 多跑幾輪 variant，蓋過每張 countByVariant 表的長度 */
const VARIANT_SPAN = MATERIAL_CONFIG.terrain.grain.variants * 3;
const variants = Array.from({ length: VARIANT_SPAN }, (_, v) => v);

/** 假影格：錨點不在原點，位置換算錯了會被抓到 */
const FAKE_FRAME = { image: { width: 64, height: 32 } as HTMLImageElement, sx: 0, sy: 0, sw: 16, sh: 32, ax: 5, ay: 20, k: 0.5 };

const pick = (p: { type: string; frame: number }) => [p.type, p.frame] as const;

describe('DecorPlacement：唯一一份選圖規則', () => {
    it('3D groundDecorPlacements：草地形走 grassDecorPlacements，其餘走 staticDecorPlacements', () => {
        for (const biome of biomes) {
            const { detail, decor } = TERRAIN_AMBIENCE[biome];
            for (const v of variants) {
                const rule = detail.kind === 'GRASS' ? grassDecorPlacements(detail, v) : decor ? staticDecorPlacements(decor, v) : [];
                expect(groundDecorPlacements(biome, v)).toEqual(rule);
            }
        }
    });

    it('靜態裝飾的影格間隔讀 STATIC_DECOR_FRAME_STEP', () => {
        for (const biome of biomes) {
            const decor = TERRAIN_AMBIENCE[biome].decor;
            if (!decor) continue;
            for (const v of variants) {
                staticDecorPlacements(decor, v).forEach((p, i) => expect(p.frame).toBe(v + i * STATIC_DECOR_FRAME_STEP));
            }
        }
    });

    describe('2.5D 呼叫端向圖集要的圖＝同一份規則', () => {
        let getFrame: ReturnType<typeof vi.spyOn>;
        let prevDoc: unknown;

        beforeEach(() => {
            getFrame = vi.spyOn(obstacleSpriteStore, 'getFrame').mockReturnValue(FAKE_FRAME);
            vi.spyOn(obstacleSpriteStore, 'frameCount').mockReturnValue(1);
            prevDoc = (globalThis as { document?: unknown }).document;
            const ctx = new Proxy({}, { get: () => () => {} });
            (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
            TerrainLoopAtlas.reset();
        });

        afterEach(() => {
            vi.restoreAllMocks();
            (globalThis as { document?: unknown }).document = prevDoc;
            TerrainLoopAtlas.reset();
        });

        it('paintStaticDecor（地塊烘焙）：每個有靜態裝飾的地形，選圖與落點都和 3D 相同', () => {
            let checked = 0;
            for (const biome of biomes) {
                const decor = TERRAIN_AMBIENCE[biome].decor;
                if (!decor) continue;
                for (const v of variants) {
                    getFrame.mockClear();
                    const drawImage = vi.fn();
                    paintStaticDecor({ drawImage } as unknown as CanvasRenderingContext2D, biome, v);
                    const rule = staticDecorPlacements(decor, v);
                    expect(getFrame.mock.calls).toEqual(rule.map(pick));
                    // 3D 那邊（非草地形）拿到同一份
                    expect(groundDecorPlacements(biome, v).map(pick)).toEqual(rule.map(pick));
                    const k = FAKE_FRAME.k * decor.scale;
                    expect(drawImage.mock.calls.map((c) => [c[5], c[6]])).toEqual(rule.map((p) => [p.x - FAKE_FRAME.ax * k, p.y - FAKE_FRAME.ay * k]));
                    checked += rule.length;
                }
            }
            expect(checked).toBeGreaterThan(0);
        });

        it('bakeGrassDecor（草叢循環影格）：選圖和 3D 森林相同', () => {
            const grassBiomes = biomes.filter((b) => TERRAIN_AMBIENCE[b].detail === GRASS_DETAIL);
            expect(grassBiomes.length).toBeGreaterThan(0);
            for (const v of variants) {
                getFrame.mockClear();
                expect(TerrainLoopAtlas.bakeGrassDecor(v)).not.toBeNull();
                const rule = grassDecorPlacements(GRASS_DETAIL, v);
                expect(getFrame.mock.calls).toEqual(rule.map(pick));
                for (const biome of grassBiomes) expect(groundDecorPlacements(biome, v)).toEqual(rule);
            }
        });
    });
});
