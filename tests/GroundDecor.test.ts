// G1：在 Node 驗證地表裝飾的資料、地塊實例共用與資源生命週期。
import { BufferAttribute, InstancedMesh, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { R3D_GROUND_COVER } from '../constants/render3d';
import { MATERIAL_CONFIG } from '../data/vfx/materialConfig';
import { TERRAIN_AMBIENCE } from '../data/vfx/terrainAmbience';
import { variantFor } from '../engine/graphics/materials/NoiseLib';
import { groundDecorPlacements, type GroundDecorSource } from '../engine/render3d/scene/terrain/GroundDecor';
import { TerrainMesh } from '../engine/render3d/scene/terrain/TerrainMesh';
import { RenderList, RenderOpType } from '../engine/renderers/RenderList';
import { HexUtils, type MapConfig } from '../engine/utils';
import type { TerrainAmbienceBiome } from '../types';

const cfg: MapConfig = { w: 5, h: 5, offsetX: 0, offsetY: 0, layout: 'FLAT' };
const variants = MATERIAL_CONFIG.terrain.grain.variants;
/** 錨點在圖的中間（不在底部）的假圖集；ready=false＝還沒載好 */
function fakeSource(state = { ready: true, revision: 1 }): GroundDecorSource & { textureOf: ReturnType<typeof vi.fn> } {
    const image = { width: 64, height: 32 } as HTMLImageElement;
    const texture = new Texture();
    return {
        frames: {
            get revision() { return state.revision; },
            getFrame: () => (state.ready ? { image, sx: 0, sy: 0, sw: 16, sh: 32, ax: 8, ay: 20, k: 0.5 } : null),
        },
        textureOf: vi.fn(() => texture),
    };
}

/** 地表小物件要讀的地圖欄位；預設空圖 */
function fakeMap(over: Partial<{ hasObstacle: (q: number, r: number) => boolean; roads: Set<string>; mapKeys: Set<string>; getHeightByKey: (key: string) => number }> = {}) {
    return { generation: 0, roads: new Set<string>(), hasObstacle: () => false, mapKeys: new Set<string>(), getHeightByKey: () => 0, ...over };
}

const biomes = Object.keys(TERRAIN_AMBIENCE) as TerrainAmbienceBiome[];
/** 這一檔驗的是小物件精靈：關掉地被層（R3D_GROUND_COVER 有登記的地形預設由地被層接手） */
const SPRITE_PATH = '?cover=0';

function frame(q: number, r: number, shift = 0, z = 0): RenderList {
    const list = new RenderList();
    const op = list.next();
    op.type = RenderOpType.TERRAIN;
    op.tq = q;
    op.tr = r;
    op.tx = HexUtils.toPx(q, r, cfg).x;
    op.ty = HexUtils.toPx(q, r, cfg).y + shift;
    op.z = z;
    return list;
}

function coverCount(terrain: TerrainMesh): number {
    let n = 0;
    terrain.group.traverse((object) => {
        if (object instanceof InstancedMesh && object.name === 'groundCover') n += object.count;
    });
    return n;
}

function decorMeshes(terrain: TerrainMesh): InstancedMesh[] {
    const meshes: InstancedMesh[] = [];
    terrain.group.traverse((object) => {
        if (object instanceof InstancedMesh && object.name === 'groundDecor') meshes.push(object);
    });
    return meshes;
}

describe('地被層（last-mile 4a 第二版）', () => {
    it('登記的地形由地被層接手：站著的格長東西、每格不超過候選數，障礙物格不長，小物件精靈不畫', () => {
        const key = HexUtils.key({ q: 1, r: 2 });
        const terrain = new TerrainMesh('', fakeSource());
        terrain.setGroundDecor('FOREST', fakeMap({ mapKeys: new Set([key]) }));
        terrain.sync(frame(1, 2), cfg, []);
        const n = coverCount(terrain);
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThanOrEqual(R3D_GROUND_COVER.CANDIDATES);
        expect(decorMeshes(terrain)).toHaveLength(0);
        terrain.dispose();
        const blocked = new TerrainMesh('', fakeSource());
        blocked.setGroundDecor('FOREST', fakeMap({ mapKeys: new Set([key]), hasObstacle: () => true }));
        blocked.sync(frame(1, 2), cfg, []);
        expect(coverCount(blocked)).toBe(0);
        blocked.dispose();
    });
});

describe('G1 地表裝飾', () => {
    it.each(biomes)('%s 的擺放依 TERRAIN_AMBIENCE，反覆取得同一組位置，至多一個 mesh', (biome) => {
        const { detail, decor } = TERRAIN_AMBIENCE[biome];
        const spots = detail.kind === 'GRASS' ? detail.tufts : decor?.spots ?? [];
        const counts = detail.kind === 'GRASS' ? detail.decor.countByVariant : decor?.countByVariant;
        for (let variant = 0; variant < variants; variant++) {
            const expectedCount = counts?.[variant % counts.length] ?? 0;
            const actual = groundDecorPlacements(biome, variant);
            expect(actual).toHaveLength(expectedCount);
            expect(actual.map(({ x, y }) => ({ x, y }))).toEqual(
                Array.from({ length: expectedCount }, (_, slot) => {
                    const { x, y } = spots[(slot + variant) % spots.length];
                    return { x, y };
                }),
            );
            expect(groundDecorPlacements(biome, variant)).toEqual(actual);
            // 選圖和舊版同一條規則
            expect(actual.map((p) => p.frame)).toEqual(Array.from({ length: expectedCount }, (_, i) => (detail.kind === 'GRASS'
                ? detail.tufts[(i + variant) % detail.tufts.length].sprite - 1 + variant * detail.decor.frameStep + i
                : variant + i * 3)));
        }
        const terrain = new TerrainMesh(SPRITE_PATH, fakeSource());
        terrain.setGroundDecor(biome, fakeMap());
        terrain.sync(frame(1, 2), cfg, []);
        expect(decorMeshes(terrain)).toHaveLength(counts ? 1 : 0);
        terrain.dispose();
    });

    it('用舊地形 variant；障礙物即時遮掉裝飾，並共用 TERRAIN op 的動態實例', () => {
        const terrain = new TerrainMesh(SPRITE_PATH, fakeSource());
        const q = 1;
        const r = 2;
        const variant = variantFor(q, r, variants);
        let occupied = true;
        terrain.setGroundDecor('FOREST', fakeMap({ hasObstacle: () => occupied }));
        terrain.sync(frame(q, r), cfg, []);
        const [decor] = decorMeshes(terrain);
        const tile = terrain.group.children.find((child) => child instanceof InstancedMesh && child !== decor) as InstancedMesh;
        const tileData = tile.geometry.getAttribute('aTile');
        const tileDecor = tile.geometry.getAttribute('aTileDecor');
        expect(tileData.getZ(0)).toBe(variant + 1);
        expect(tileDecor.getX(0)).toBe(0);
        expect(decor.geometry.getAttribute('aTileDecor')).toBe(tileDecor);
        expect(decor.instanceMatrix).toBe(tile.instanceMatrix);
        expect(decor.instanceColor).toBe(tile.instanceColor);
        expect(decor.castShadow).toBe(false);
        expect(decor.receiveShadow).toBe(true);
        expect(decor.geometry.groups).toHaveLength(0);
        expect(decor.material).toMatchObject({ depthWrite: false, stencilWriteMask: 0 });
        const decorVariants = decor.geometry.getAttribute('aDecorGroup');
        if (!(decorVariants instanceof BufferAttribute)) throw new Error('缺少靜態變體屬性');
        const y = decor.instanceMatrix.array[13];
        occupied = false;
        terrain.sync(frame(q, r, 60, -120), cfg, []);
        expect(decorMeshes(terrain)).toEqual([decor]);
        expect(tileDecor.getX(0)).toBe(variant + 1);
        expect(decor.instanceMatrix.array[13]).toBeLessThan(y);
        expect(decor.geometry.getAttribute('aDecorGroup')).toBe(decorVariants);
        expect(decorVariants.version).toBe(0);
        terrain.sync(new RenderList(), cfg, []);
        expect(decor.count).toBe(0);
        terrain.dispose();
    });

    it('圖集還沒載好不畫，revision 變了才建；整張圖都在格頂以上；每幀重借貼圖', () => {
        const state = { ready: false, revision: 0 };
        const source = fakeSource(state);
        const terrain = new TerrainMesh(SPRITE_PATH, source);
        const map = fakeMap();
        terrain.setGroundDecor('DESERT', map);
        expect(decorMeshes(terrain)).toHaveLength(0);
        state.ready = true;
        state.revision++;
        terrain.setGroundDecor('DESERT', map);
        const [decor] = decorMeshes(terrain);
        const position = decor.geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) expect(position.getY(i)).toBeGreaterThan(0);
        const before = source.textureOf.mock.calls.length;
        terrain.sync(frame(1, 2), cfg, []);
        expect(source.textureOf.mock.calls.length).toBe(before + 1);
        terrain.dispose();
    });

    it('開門前和地塊暖機，暖機結束後等待正式 TERRAIN op', () => {
        const terrain = new TerrainMesh(SPRITE_PATH, fakeSource());
        terrain.setGroundDecor('ICE', fakeMap());
        const [decor] = decorMeshes(terrain);
        const restore = terrain.prepareWarmup();
        expect(decor.count).toBe(1);
        expect(decor.instanceColor).not.toBeNull();
        expect(decor.geometry.getAttribute('aTileDecor').getX(0)).toBe(0);
        restore();
        expect(decor.count).toBe(0);
        terrain.dispose();
    });

    it('decor=0 取消物件與頂面細節的 variant 輸入', () => {
        const terrain = new TerrainMesh('?r3d=1&decor=0', fakeSource());
        terrain.setGroundDecor('ICE', fakeMap());
        terrain.sync(frame(1, 2), cfg, []);
        expect(decorMeshes(terrain)).toEqual([]);
        const tile = terrain.group.children[0] as InstancedMesh;
        expect(tile.geometry.getAttribute('aTile').getZ(0)).toBe(0);
        terrain.dispose();
    });

    it('地圖重建釋放舊 mesh 與幾何，換頁釋放目前 mesh 和材質', () => {
        const terrain = new TerrainMesh(SPRITE_PATH, fakeSource());
        const map = fakeMap();
        terrain.setGroundDecor('FOREST', map);
        terrain.sync(frame(1, 2), cfg, []);
        const [first] = decorMeshes(terrain);
        const disposeFirst = vi.fn();
        const disposeGeometry = vi.fn();
        first.addEventListener('dispose', disposeFirst);
        first.geometry.addEventListener('dispose', disposeGeometry);
        map.generation++;
        terrain.setGroundDecor('FOREST', map);
        terrain.sync(frame(1, 2), cfg, []);
        const [second] = decorMeshes(terrain);
        expect(second).not.toBe(first);
        expect(first.parent).toBeNull();
        expect(disposeFirst).toHaveBeenCalledOnce();
        expect(disposeGeometry).toHaveBeenCalledOnce();
        const disposeSecond = vi.fn();
        const disposeMaterial = vi.fn();
        second.addEventListener('dispose', disposeSecond);
        if (Array.isArray(second.material)) throw new Error('地表裝飾只用一個材質');
        second.material.addEventListener('dispose', disposeMaterial);
        terrain.dispose();
        expect(decorMeshes(terrain)).toEqual([]);
        expect(disposeSecond).toHaveBeenCalledOnce();
        expect(disposeMaterial).toHaveBeenCalledOnce();
    });
});
