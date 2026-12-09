// 新渲染器的地塊（engine/render3d/scene/terrain/TerrainMesh，開案書 render-arch §5.1 第 2 步、RenderSpec §15「地塊」）：
// 每根六角柱的位置來自舊管線排好的 TERRAIN op（GridRenderStrategy 提交：op.tx＝格心 px、op.ty＝格心 py＋轉場位移＋漂浮位移
// ＋崩塌掉落、op.th＝地形高度、op.z＜0＝崩塌中），所以漂浮、崩塌、轉場落下和舊管線是同一個時間點的同一份資料。
// 這裡不經 GL：InstancedMesh 的矩陣與顏色在 node 裡就讀得到。
import { describe, it, expect } from 'vitest';
import { Color, InstancedMesh, Matrix4, OrthographicCamera, Quaternion, Vector3 } from 'three';
import { TerrainMesh } from '../engine/render3d/scene/terrain/TerrainMesh';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { RenderList, RenderOpType } from '../engine/renderers/RenderList';
import type { CachedTile } from '../engine/renderers/grid/GridCache';
import { PointerProjector } from '../engine/math/PointerProjector';
import { VisualMath } from '../engine/math/VisualMath';
import { HexUtils, type MapConfig } from '../engine/utils';
import { BLOCK_HEIGHT, RENDER_DISPATCH_PARAM } from '../constants';
import { R3D_SPACE, R3D_TILE } from '../constants/render3d';

const CFG: MapConfig = { w: 1, h: 1, offsetX: 40, offsetY: -25, layout: 'FLAT' };
const VIEW = { x: 60, y: -10, zoom: 1.3 };
const LW = 1280;
const LH = 720;
const FADE = RENDER_DISPATCH_PARAM.Z_FADE_DIST_PX;

/** 和 GridRenderStrategy 提交的一樣：shift 是加在繪製 Y 上的螢幕位移（轉場、漂浮、崩塌掉落），z＜0 是崩塌中 */
function terrainOp(list: RenderList, q: number, r: number, th: number, shift = 0, z = 0) {
    const p = HexUtils.toPx(q, r, CFG);
    const op = list.next();
    op.type = RenderOpType.TERRAIN;
    op.tq = q; op.tr = r; op.th = th;
    op.tx = p.x; op.ty = p.y + shift;
    op.y = p.y;
    op.z = z;
    return op;
}

function otherOp(list: RenderList, type: RenderOpType) {
    const op = list.next();
    op.type = type;
    op.tx = 9999; op.ty = 9999; op.th = 99;
}

function cachedTile(q: number, r: number): CachedTile {
    const p = HexUtils.toPx(q, r, CFG);
    return { q, r, px: p.x, py: p.y, h: 0, key: `${q},${r}`, edgeMask: 0, baseLevel: 0 };
}

interface Column {
    /** 頂面中心（場景座標） */
    top: Vector3;
    /** 柱深（場景單位）：單位柱的頂面在 y＝0、底在 y＝−1，柱深就是 instance 的 Y 縮放 */
    depth: number;
    color: Color;
}

function columns(terrain: TerrainMesh): Column[] {
    const meshes = terrain.group.children.filter((c): c is InstancedMesh => c instanceof InstancedMesh);
    expect(meshes.length, '地塊是一個 InstancedMesh').toBe(1);
    const mesh = meshes[0];
    const out: Column[] = [];
    const m = new Matrix4();
    const rot = new Quaternion();
    for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const top = new Vector3();
        const scale = new Vector3();
        m.decompose(top, rot, scale);
        const color = new Color(1, 1, 1);
        if (mesh.instanceColor) mesh.getColorAt(i, color);
        out.push({ top, depth: scale.y, color });
    }
    return out;
}

const camera = new OrthographicCamera();
WorldSpace.placeCamera(camera, VIEW.x, VIEW.y, VIEW.zoom, LW, LH);

/** 頂面中心投到畫布的點，和 Canvas 2D 畫這個 op 的頂面的點差多少像素 */
function topError(col: Column, op: { tx: number; ty: number; th: number }): number {
    const actual = WorldSpace.toCanvas(col.top, camera, LW, LH, { x: 0, y: 0, depth: 0 });
    const expected = PointerProjector.worldToCanvas(op.tx, VisualMath.getIsoVisualY(op.ty, op.th), LW, LH, VIEW);
    return Math.hypot(actual.x - expected.x, actual.y - expected.y);
}

describe('新渲染器的地塊讀 TERRAIN op', () => {
    it('每個 TERRAIN op 一根柱子（其他 op 不算），頂面投到 Canvas 2D 畫的同一點：平地、高台、漂浮、轉場、崩塌', () => {
        const list = new RenderList();
        const ops = [
            terrainOp(list, 0, 0, 0),
            terrainOp(list, 1, 0, BLOCK_HEIGHT),
            terrainOp(list, -2, 3, 3 * BLOCK_HEIGHT),
        ];
        otherOp(list, RenderOpType.OVERLAY);
        // 漂浮（往下 3 px）、轉場（還在上方 500 px、還在下方 640 px）、崩塌掉落（z＝−120 → 繪製 Y 往下 60 px）
        ops.push(terrainOp(list, 2, -1, BLOCK_HEIGHT, 3));
        ops.push(terrainOp(list, 4, 1, 2 * BLOCK_HEIGHT, -500));
        otherOp(list, RenderOpType.UNIT);
        ops.push(terrainOp(list, -3, -2, 0, 640));
        ops.push(terrainOp(list, 5, 5, BLOCK_HEIGHT, 60, -120));

        const terrain = new TerrainMesh();
        terrain.sync(list, CFG, []);
        const cols = columns(terrain);
        expect(cols.length).toBe(ops.length);
        cols.forEach((col, i) => expect(topError(col, ops[i]), `op ${i}`).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX));
    });

    it('柱子是剛體：柱深只看 op.th，螢幕位移不拉長也不壓扁它；沒有位移時所有柱底在同一個平面', () => {
        const list = new RenderList();
        const th = 2 * BLOCK_HEIGHT;
        terrainOp(list, 0, 0, th, 0);
        terrainOp(list, 0, 1, th, 300);
        terrainOp(list, 0, 2, th, -300);
        terrainOp(list, 0, 3, 0, 0);
        const terrain = new TerrainMesh();
        terrain.sync(list, CFG, []);
        const [still, lowered, raised, flat] = columns(terrain);

        const depth = WorldSpace.heightLength(th) + R3D_TILE.BASE_DEPTH;
        expect(still.depth).toBeCloseTo(depth, 6);
        expect(lowered.depth).toBeCloseTo(depth, 6);
        expect(raised.depth).toBeCloseTo(depth, 6);
        expect(flat.depth).toBeCloseTo(R3D_TILE.BASE_DEPTH, 6);
        // 柱底＝頂面 − 柱深：沒有位移的兩根（高台與平地）柱底同高，在高度 0 以下 BASE_DEPTH
        expect(still.top.y - still.depth).toBeCloseTo(-R3D_TILE.BASE_DEPTH, 6);
        expect(flat.top.y - flat.depth).toBeCloseTo(-R3D_TILE.BASE_DEPTH, 6);
        // 位移整根一起動
        expect(lowered.top.y - still.top.y).toBeCloseTo(-WorldSpace.heightLength(300), 6);
        expect(raised.top.y - still.top.y).toBeCloseTo(WorldSpace.heightLength(300), 6);
    });

    it('崩塌中的格照舊管線的規則淡出（1 − |z| ÷ Z_FADE_DIST_PX）：變暗，淡到 0 就不畫', () => {
        const list = new RenderList();
        terrainOp(list, 1, 1, BLOCK_HEIGHT, 0, 0);
        terrainOp(list, 1, 1, BLOCK_HEIGHT, FADE / 4, -FADE / 2);
        terrainOp(list, 1, 1, BLOCK_HEIGHT, FADE / 2, -FADE);
        terrainOp(list, 1, 1, BLOCK_HEIGHT, FADE, -FADE * 2);
        const terrain = new TerrainMesh();
        terrain.sync(list, CFG, []);
        const cols = columns(terrain);
        expect(cols.length).toBe(2);
        const [solid, falling] = cols;
        expect(solid.color.r).toBeGreaterThan(0);
        for (const k of ['r', 'g', 'b'] as const) expect(falling.color[k]).toBeCloseTo(solid.color[k] * 0.5, 6);
    });

    it('這一幀沒有地塊 op（退場轉場的尾段）就一根都不畫；之後格數變多也裝得下', () => {
        const list = new RenderList();
        const terrain = new TerrainMesh();
        terrainOp(list, 0, 0, 0);
        terrainOp(list, 1, 0, 0);
        terrain.sync(list, CFG, []);
        expect(columns(terrain).length).toBe(2);

        list.reset();
        otherOp(list, RenderOpType.VFX);
        terrain.sync(list, CFG, []);
        expect(columns(terrain).length).toBe(0);

        list.reset();
        const many = 400;
        for (let i = 0; i < many; i++) terrainOp(list, i % 20, Math.floor(i / 20), 0);
        terrain.sync(list, CFG, []);
        const cols = columns(terrain);
        expect(cols.length).toBe(many);
        expect(topError(cols[many - 1], list.ops[many - 1])).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
    });

    it('戰場範圍（給主光的陰影相機）看地圖的格清單，不看這一幀畫了幾根：轉場中影子範圍不跳', () => {
        const tiles = [cachedTile(-3, 0), cachedTile(3, 0), cachedTile(0, 3), cachedTile(0, -3)];
        const terrain = new TerrainMesh();
        terrain.sync(new RenderList(), CFG, tiles);
        expect(columns(terrain).length).toBe(0);
        expect(terrain.radius).toBeGreaterThan(WorldSpace.groundLength(HexUtils.toPx(3, 0, CFG).x - HexUtils.toPx(0, 0, CFG).x));
        const mid = WorldSpace.fromHex(0, 0, CFG, 0, new Vector3());
        expect(terrain.center.distanceTo(mid)).toBeLessThan(1);
    });
});
