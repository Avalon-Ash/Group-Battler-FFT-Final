// 地形鄰格落差純函式（engine/renderers/grid/GridCache.ts 的 computeEdgeDrops）單元測試：
// 地塊（TerrainMesh instance 屬性）與地被（GroundCover）共用同一份鄰格方向與高度差判定。
// 邊界規則：沒有鄰格的方向視為「往虛空落差」（呼叫端給的 voidDrop），絕不視為「較高鄰格」。
import { describe, it, expect } from 'vitest';
import { InstancedBufferAttribute, InstancedMesh } from 'three';
import { computeEdgeDrops, getEdgeTable } from '../engine/renderers/grid/GridCache';
import { RenderList, RenderOpType } from '../engine/renderers/RenderList';
import { TerrainMesh } from '../engine/render3d/scene/terrain/TerrainMesh';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { HexMath } from '../engine/math/HexMath';
import { HexUtils, type MapConfig } from '../engine/utils';
import { BLOCK_HEIGHT } from '../constants';
import { R3D_TILE } from '../constants/render3d';
import type { HexLayout } from '../types';

const LAYOUTS: readonly HexLayout[] = ['FLAT', 'POINTY'];

function mapHeightAt(heights: Record<string, number>): (q: number, r: number) => number | undefined {
    return (q, r) => heights[`${q},${r}`];
}

const VOID_DROP = 100;
const dropsOf = (q: number, r: number, h: number, layout: HexLayout, heights: Record<string, number>): number[] =>
    Array.from(computeEdgeDrops(q, r, h, layout, mapHeightAt(heights), new Float32Array(6), VOID_DROP));

describe('getEdgeTable（邊 → 鄰格方向；HexMath.neighbors × HexUtils.toPx）', () => {
    // 獨立幾何推導（不經過被測程式）：HexMath.directions 順序為 (1,0) (1,-1) (0,-1) (-1,0) (-1,1) (0,1)
    // FLAT：頂點角 0°,60°..；邊 i 中點角 = 30°+60i（螢幕 y 向下）。
    //   (1,0) 右下 → 邊0；(1,-1) 右上 → 邊5；(0,-1) 正上 → 邊4；(-1,0) 左上 → 邊3；(-1,1) 左下 → 邊2；(0,1) 正下 → 邊1
    // POINTY：頂點角 30°,90°..；邊 i 中點角 = 60°+60i。
    //   (1,0) 正右 → 邊5；(1,-1) 右上 → 邊4；(0,-1) 左上 → 邊3；(-1,0) 正左 → 邊2；(-1,1) 左下 → 邊1；(0,1) 右下 → 邊0
    const expectedDirToEdge: Record<HexLayout, number[]> = {
        FLAT: [0, 5, 4, 3, 2, 1],
        POINTY: [5, 4, 3, 2, 1, 0],
    };

    it.each(LAYOUTS)('%s：和獨立幾何推導一致', (layout) => {
        const dirToEdge = new Array(6).fill(-1);
        getEdgeTable(layout).forEach((dir, edge) => { dirToEdge[dir] = edge; });
        expect(dirToEdge).toEqual(expectedDirToEdge[layout]);
    });
});

describe('computeEdgeDrops（鄰格落差純函式）', () => {
    for (const layout of LAYOUTS) {
        describe(`layout=${layout}`, () => {
            it('平地（六個鄰格都存在且同高）六個方向全為 0', () => {
                const heights: Record<string, number> = { '0,0': BLOCK_HEIGHT };
                for (const d of HexMath.directions) heights[`${d.q},${d.r}`] = BLOCK_HEIGHT;

                const drops = dropsOf(0, 0, BLOCK_HEIGHT, layout, heights);
                expect(drops).toEqual([0, 0, 0, 0, 0, 0]);
            });

            it('一根比鄰格高 N 的柱子，對應方向的值＝N；反過來較低格看高柱＝−N', () => {
                const table = getEdgeTable(layout);
                const N = BLOCK_HEIGHT * 3;
                const base = BLOCK_HEIGHT;

                // 六周全低 N
                const allLow: Record<string, number> = { '0,0': base + N };
                for (const d of HexMath.directions) allLow[`${d.q},${d.r}`] = base;
                expect(dropsOf(0, 0, base + N, layout, allLow)).toEqual([N, N, N, N, N, N]);

                // 只壓低第 targetEdge 條邊外的那一格
                for (let targetEdge = 0; targetEdge < 6; targetEdge++) {
                    const heights: Record<string, number> = { '0,0': base + N };
                    for (let i = 0; i < 6; i++) {
                        const dir = HexMath.directions[table[i]];
                        heights[`${dir.q},${dir.r}`] = i === targetEdge ? base : base + N;
                    }
                    const drops = dropsOf(0, 0, base + N, layout, heights);
                    for (let i = 0; i < 6; i++) {
                        expect(drops[i], `edge ${i} when targetEdge=${targetEdge}`).toBe(i === targetEdge ? N : 0);
                    }

                    // 較低鄰格回頭看高柱：對應方向的值＝−N
                    const dir = HexMath.directions[table[targetEdge]];
                    const nbHeights: Record<string, number> = { ...heights };
                    for (const d of HexMath.directions) {
                        const k = `${dir.q + d.q},${dir.r + d.r}`;
                        if (!(k in nbHeights)) nbHeights[k] = base;
                    }
                    const nbDrops = dropsOf(dir.q, dir.r, base, layout, nbHeights);
                    const oppEdge = (targetEdge + 3) % 6;
                    expect(nbDrops[oppEdge], `opposite edge of ${targetEdge}`).toBe(-N);
                }
            });

            it('邊界格沒有鄰格的方向視為往虛空落差（voidDrop）', () => {
                const table = getEdgeTable(layout);
                // 只留第 0、2 條邊有平地鄰格，其餘四條邊沒有鄰格（邊界）
                const heights: Record<string, number> = { '0,0': 0 };
                for (const presentEdge of [0, 2]) {
                    const dir = HexMath.directions[table[presentEdge]];
                    heights[`${dir.q},${dir.r}`] = 0;
                }

                const drops = dropsOf(0, 0, 0, layout, heights);
                for (let i = 0; i < 6; i++) {
                    expect(drops[i], `edge ${i}`).toBe(i === 0 || i === 2 ? 0 : VOID_DROP);
                }
            });

            it('就地寫進呼叫端的陣列並回傳它（每幀零配置）', () => {
                const buf = new Float32Array(6);
                const heights: Record<string, number> = { '0,0': BLOCK_HEIGHT * 2 };
                for (const d of HexMath.directions) heights[`${d.q},${d.r}`] = 0;

                const returned = computeEdgeDrops(0, 0, BLOCK_HEIGHT * 2, layout, mapHeightAt(heights), buf, VOID_DROP);
                expect(returned).toBe(buf);
                expect(Array.from(buf)).toEqual([
                    BLOCK_HEIGHT * 2, BLOCK_HEIGHT * 2, BLOCK_HEIGHT * 2,
                    BLOCK_HEIGHT * 2, BLOCK_HEIGHT * 2, BLOCK_HEIGHT * 2,
                ]);
            });
        });
    }
});

describe('TerrainMesh instance 屬性 aDropA／aDropB 同步', () => {
    const CFG: MapConfig = { w: 1, h: 1, offsetX: 0, offsetY: 0, layout: 'FLAT' };

    function pushTile(list: RenderList, q: number, r: number, th: number, shift = 0, z = 0) {
        const p = HexUtils.toPx(q, r, CFG);
        const op = list.next();
        op.type = RenderOpType.TERRAIN;
        op.tq = q;
        op.tr = r;
        op.th = th;
        op.tx = p.x;
        op.ty = p.y + shift;
        op.y = p.y;
        op.z = z;
    }

    function readDrops(terrain: TerrainMesh, instanceIdx: number): number[] {
        const meshes = terrain.group.children.filter((c): c is InstancedMesh => c instanceof InstancedMesh);
        expect(meshes.length).toBe(1);
        const geo = meshes[0].geometry;
        const a = geo.getAttribute('aDropA') as InstancedBufferAttribute;
        const b = geo.getAttribute('aDropB') as InstancedBufferAttribute;
        return [a.getX(instanceIdx), a.getY(instanceIdx), a.getZ(instanceIdx), b.getX(instanceIdx), b.getY(instanceIdx), b.getZ(instanceIdx)];
    }

    it('高柱、高度改變、漂浮位移、轉場位移與崩塌都會即時更新 aDropA／aDropB', () => {
        const terrain = new TerrainMesh();
        const list = new RenderList();
        const table = getEdgeTable('FLAT');

        // 1. 中心柱高 2 階，周圍六格平地（0）
        pushTile(list, 0, 0, BLOCK_HEIGHT * 2);
        for (const d of HexMath.directions) pushTile(list, d.q, d.r, 0);
        terrain.sync(list, CFG, []);
        const expected2 = WorldSpace.heightLength(BLOCK_HEIGHT * 2);
        for (const v of readDrops(terrain, 0)) expect(v).toBeCloseTo(expected2, 5);

        // 2. 高度改變：把中心改平、把第 0 條邊的鄰格降到 −BLOCK_HEIGHT（比中心低 1 階）
        list.reset();
        const lowDir = HexMath.directions[table[0]];
        pushTile(list, 0, 0, BLOCK_HEIGHT);
        for (const d of HexMath.directions) {
            const isLow = d.q === lowDir.q && d.r === lowDir.r;
            pushTile(list, d.q, d.r, isLow ? 0 : BLOCK_HEIGHT);
        }
        terrain.sync(list, CFG, []);
        const dropsAfterEdit = readDrops(terrain, 0);
        expect(dropsAfterEdit[0]).toBeCloseTo(WorldSpace.heightLength(BLOCK_HEIGHT), 5);
        for (let i = 1; i < 6; i++) expect(dropsAfterEdit[i]).toBeCloseTo(0, 5);

        // 3. 漂浮／轉場位移：中心格往上移 12 px（op.ty 減 12），其餘鄰格不動
        list.reset();
        pushTile(list, 0, 0, 0, -12);
        for (const d of HexMath.directions) pushTile(list, d.q, d.r, 0, 0);
        terrain.sync(list, CFG, []);
        const expectedFloat = WorldSpace.heightLength(12);
        for (const v of readDrops(terrain, 0)) expect(v).toBeCloseTo(expectedFloat, 5);

        // 4. 崩塌：第 0 條邊鄰格開始掉落（z < 0），崩塌格本身落差全 0，相鄰站立格的該方向變虛空落差
        list.reset();
        pushTile(list, 0, 0, 0);
        for (const d of HexMath.directions) {
            const isFalling = d.q === lowDir.q && d.r === lowDir.r;
            pushTile(list, d.q, d.r, 0, isFalling ? 30 : 0, isFalling ? -60 : 0);
        }
        terrain.sync(list, CFG, []);
        const centerDrops = readDrops(terrain, 0);
        expect(centerDrops[0]).toBe(R3D_TILE.CLIFF_VOID_DROP);
        for (let i = 1; i < 6; i++) expect(centerDrops[i]).toBeCloseTo(0, 5);
        // 找到掉落格的 instance 索引（方向陣列裡對應 lowDir 的那一格，+1 因 0 是中心）
        const fallingIdx = HexMath.directions.findIndex((d) => d.q === lowDir.q && d.r === lowDir.r) + 1;
        expect(readDrops(terrain, fallingIdx)).toEqual([0, 0, 0, 0, 0, 0]);
    });
});
