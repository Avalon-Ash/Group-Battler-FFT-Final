// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainMesh — 地塊：一個 InstancedMesh 的六角柱           ║
// ║  職責：每幀讀地圖的格（GridCache.tileList）與高度，更新    ║
// ║        每根柱子的位置與柱深；回報戰場的中心與半徑給主光    ║
// ║        的陰影相機。                                        ║
// ║  上游：格清單與格心來自 engine/renderers/grid/GridCache    ║
// ║        （不另外列舉地圖）；六角外形來自 HexGeometry；      ║
// ║        位置一律經 WorldSpace。                             ║
// ║  [ARCH] 這是第 1 步的受光參考地塊：單一底色、沒有漂浮、    ║
// ║  崩塌、轉場落下、各地形配色，那些是開案書 §5.1 第 2 步。   ║
// ║  高度讀 engine.getTerrainHeight（含正在塌的格的動態高度）。║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { HEX_SIZE } from '../../../../constants';
import { R3D_LOOK, R3D_TILE } from '../../../../constants/render3d';
import type { HexLayout } from '../../../../types';
import type { GameEngine } from '../../../game';
import { HexGeometry } from '../../../graphics/utils/HexGeometry';
import type { CachedTile } from '../../../renderers/grid/GridCache';
import { WorldSpace } from '../../WorldSpace';

/**
 * 單位六角柱：頂面在 y＝0，底在 y＝−1（柱深由 instance 的 Y 縮放決定）。
 * 頂點色：頂面 1，側面由上到下從 SIDE_TOP_SHADE 降到 SIDE_BOTTOM_SHADE（烘進頂點的接觸遮蔽）。
 */
function buildPrism(layout: HexLayout): BufferGeometry {
    const corners = HexGeometry.getVertices(HEX_SIZE, false, layout).map((v) => WorldSpace.fromUnprojected(v.x, v.y, 0, new Vector3()));
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number) => {
        positions.push(x, y, z);
        normals.push(nx, ny, nz);
        colors.push(shade, shade, shade);
    };
    for (let i = 0; i < corners.length; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % corners.length];
        // 頂面（內縮一點，露出格縫）
        push(0, 0, 0, 0, 1, 0, 1);
        push(b.x * R3D_TILE.TOP_INSET, 0, b.z * R3D_TILE.TOP_INSET, 0, 1, 0, 1);
        push(a.x * R3D_TILE.TOP_INSET, 0, a.z * R3D_TILE.TOP_INSET, 0, 1, 0, 1);
        // 側面：外法線是這條邊中點的方向
        const len = Math.hypot(a.x + b.x, a.z + b.z);
        const nx = (a.x + b.x) / len;
        const nz = (a.z + b.z) / len;
        const top = R3D_TILE.SIDE_TOP_SHADE;
        const bottom = R3D_TILE.SIDE_BOTTOM_SHADE;
        push(a.x, 0, a.z, nx, 0, nz, top);
        push(b.x, 0, b.z, nx, 0, nz, top);
        push(b.x, -1, b.z, nx, 0, nz, bottom);
        push(a.x, 0, a.z, nx, 0, nz, top);
        push(b.x, -1, b.z, nx, 0, nz, bottom);
        push(a.x, -1, a.z, nx, 0, nz, bottom);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    return geo;
}

export class TerrainMesh {
    public readonly group = new Group();
    /** 戰場中心（場景座標）與半徑（場景單位）；格清單換了才重算 */
    public readonly center = new Vector3();
    public radius = 0;

    private readonly material = new MeshLambertMaterial({ color: R3D_LOOK.tileTop, vertexColors: true });
    private mesh: InstancedMesh | null = null;
    private layout: HexLayout | null = null;
    private boundsOf: readonly CachedTile[] | null = null;

    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3(1, 1, 1);

    /** 這一幀的地塊：tiles 是 GridCache.tileList（已對這個 engine ensure 過） */
    public sync(engine: GameEngine, tiles: readonly CachedTile[]): void {
        const layout = engine.mapConfig.layout;
        if (!this.mesh || this.layout !== layout || this.mesh.instanceMatrix.count < tiles.length) {
            this.rebuild(layout, tiles.length);
        }
        const mesh = this.mesh;
        if (!mesh) return;
        for (let i = 0; i < tiles.length; i++) {
            const tile = tiles[i];
            WorldSpace.fromProjected(tile.px, tile.py, engine.getTerrainHeight(tile.q, tile.r), this.position);
            this.scale.y = R3D_TILE.BASE_DEPTH + Math.max(0, this.position.y);
            mesh.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.scale));
        }
        mesh.count = tiles.length;
        mesh.instanceMatrix.needsUpdate = true;
        if (this.boundsOf !== tiles) this.measure(tiles);
    }

    private rebuild(layout: HexLayout, capacity: number): void {
        if (this.mesh) {
            this.mesh.removeFromParent();
            this.mesh.geometry.dispose();
            this.mesh.dispose();
        }
        this.layout = layout;
        this.mesh = new InstancedMesh(buildPrism(layout), this.material, Math.max(1, capacity));
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        // 柱子每幀會動，不維護包圍球；整片戰場本來就幾乎都在畫面裡
        this.mesh.frustumCulled = false;
        this.group.add(this.mesh);
    }

    /** 戰場在地面上的範圍：格心的包圍盒中心，半徑取到最遠的格心再加一格 */
    private measure(tiles: readonly CachedTile[]): void {
        this.boundsOf = tiles;
        if (tiles.length === 0) {
            this.center.set(0, 0, 0);
            this.radius = 0;
            return;
        }
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const tile of tiles) {
            minX = Math.min(minX, tile.px);
            maxX = Math.max(maxX, tile.px);
            minY = Math.min(minY, tile.py);
            maxY = Math.max(maxY, tile.py);
        }
        WorldSpace.fromProjected((minX + maxX) / 2, (minY + maxY) / 2, 0, this.center);
        let far = 0;
        for (const tile of tiles) {
            far = Math.max(far, WorldSpace.fromProjected(tile.px, tile.py, 0, this.position).distanceTo(this.center));
        }
        this.radius = far + WorldSpace.groundLength(HEX_SIZE);
    }
}
