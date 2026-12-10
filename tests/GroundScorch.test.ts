// 焦痕（地板材質包 2，docs/plans/floor-material.md §12）：只有火場留痕，火場結束後照遊戲時間淡掉；
// 痕貼圖入口（ADR 0053）載入、記帳、釋放。
import { describe, it, expect } from 'vitest';
import { R3D_SCORCH } from '../constants/render3d';
import { GroundScorch, SCORCH_STRIDE, type ScorchHazard } from '../engine/render3d/lighting/GroundScorch';
import { TerrainTextures, TERRAIN_TEXTURE_OWNER } from '../engine/render3d/scene/terrain/TerrainTextures';
import { LoadLedger } from '../engine/render3d/loading/LoadLedger';
import type { SpatialHazard } from '../types';
import { HEX_SIZE } from '../constants';
import { WorldSpace } from '../engine/render3d/WorldSpace';

/** 一格的地面長度（場景單位），和 GroundScorch 用的同一個換算 */
const HEX = WorldSpace.groundLength(HEX_SIZE);
const ground = (q: number, r: number) => ({ x: q * HEX * 1.5, z: r * HEX * 1.5 });
const field = (id: string, type: SpatialHazard['type'], cells = [{ q: 0, r: 0 }, { q: 1, r: 0 }]): ScorchHazard => ({ id, type, cells });
const OTHER_TYPES: SpatialHazard['type'][] = ['POISON', 'ICE', 'GRAVITY', 'GENERIC'];

describe('GroundScorch：只有火場留痕', () => {
    it('火場留一塊痕，位置在格心平均、熱度 1', () => {
        const s = new GroundScorch();
        s.update([field('f', R3D_SCORCH.HAZARD_TYPE)], 0.016, ground);
        expect(s.count).toBe(1);
        expect(s.pos[0]).toBeCloseTo(HEX * 0.75);
        expect(s.pos[1]).toBeCloseTo(0);
        expect(s.pos[2]).toBeGreaterThan(HEX * 0.75);
        expect(s.pos[2]).toBeLessThanOrEqual(HEX * R3D_SCORCH.MAX_RADIUS_HEX);
        expect(s.pos[3]).toBe(1);
    });

    it('其他危害種類（冰、毒、重力、一般）不留痕', () => {
        const s = new GroundScorch();
        s.update(OTHER_TYPES.map((t, i) => field(`h${i}`, t)), 0.016, ground);
        expect(s.count).toBe(0);
    });

    it('火還在燒就不淡；結束後 FADE_S 秒內淡完；暫停不淡', () => {
        const s = new GroundScorch();
        const fire = [field('f', R3D_SCORCH.HAZARD_TYPE)];
        for (let i = 0; i < 100; i++) s.update(fire, 0.1, ground);
        expect(s.pos[3]).toBe(1);
        s.update([], R3D_SCORCH.FADE_S / 2, ground);
        expect(s.pos[3]).toBeCloseTo(0.5);
        s.update([], 0, ground);
        expect(s.pos[3]).toBeCloseTo(0.5);
        s.update([], R3D_SCORCH.FADE_S, ground);
        expect(s.count).toBe(0);
    });

    it('同一個火場每幀不重複加塊；超過 MAX 塊時留還在燒的', () => {
        const s = new GroundScorch();
        const fires = Array.from({ length: R3D_SCORCH.MAX }, (_, i) => field(`old${i}`, R3D_SCORCH.HAZARD_TYPE, [{ q: i, r: 0 }]));
        s.update(fires, 0.1, ground);
        s.update(fires, 0.1, ground);
        expect(s.count).toBe(R3D_SCORCH.MAX);
        s.update([field('new', R3D_SCORCH.HAZARD_TYPE, [{ q: 0, r: 9 }])], 0.5, ground);
        expect(s.count).toBe(R3D_SCORCH.MAX);
        const heats = Array.from({ length: s.count }, (_, i) => s.pos[i * SCORCH_STRIDE + 3]);
        expect(heats).toContain(1);
    });

    it('換地圖清空', () => {
        const s = new GroundScorch();
        s.update([field('f', R3D_SCORCH.HAZARD_TYPE)], 0.016, ground);
        s.reset();
        expect(s.count).toBe(0);
        s.update([], 0.016, ground);
        expect(s.count).toBe(0);
    });
});

describe('TerrainTextures：地形貼圖入口（ADR 0053）', () => {
    const fakeImage = { naturalWidth: 256, naturalHeight: 256 } as HTMLImageElement;
    const flush = () => new Promise((r) => setTimeout(r, 0));

    it('宣告才載、載好上傳一次並記帳；不再宣告就釋放並扣帳', async () => {
        const ledger = new LoadLedger(1 << 30);
        const uploaded: unknown[] = [];
        const urls: string[] = [];
        const t = new TerrainTextures((tex) => uploaded.push(tex), '/base/', ledger, (url) => { urls.push(url); return Promise.resolve(fakeImage); });
        expect(t.get(R3D_SCORCH.TEXTURE)).toBeNull();
        t.require([R3D_SCORCH.TEXTURE]);
        t.require([R3D_SCORCH.TEXTURE]);
        await flush();
        expect(urls).toEqual([`/base/${R3D_SCORCH.TEXTURE}`]);
        expect(uploaded.length).toBe(1);
        expect(t.get(R3D_SCORCH.TEXTURE)).not.toBeNull();
        expect(t.bytes()).toBe(256 * 256 * 4);
        expect(ledger.stats().byOwner[TERRAIN_TEXTURE_OWNER]).toBe(256 * 256 * 4);
        t.require([]);
        expect(t.get(R3D_SCORCH.TEXTURE)).toBeNull();
        expect(ledger.stats().byOwner[TERRAIN_TEXTURE_OWNER] ?? 0).toBe(0);
    });

    it('載好之前就釋放：不上傳、不記帳', async () => {
        const ledger = new LoadLedger(1 << 30);
        let uploads = 0;
        const t = new TerrainTextures(() => uploads++, '/', ledger, () => Promise.resolve(fakeImage));
        t.require([R3D_SCORCH.TEXTURE]);
        t.dispose();
        await flush();
        expect(uploads).toBe(0);
        expect(ledger.stats().byOwner[TERRAIN_TEXTURE_OWNER] ?? 0).toBe(0);
    });
});
