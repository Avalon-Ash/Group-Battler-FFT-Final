// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainMesh — 地塊：一個 InstancedMesh 的六角柱           ║
// ║  職責：每幀照舊管線排好的 TERRAIN op 更新每根柱子的位置、  ║
// ║        柱深與亮度；回報戰場的中心與半徑給主光的陰影相機。  ║
// ║  上游：RenderPipeline.worldOps（GridRenderStrategy 提交的  ║
// ║        TERRAIN op：op.ty＝格心 py＋轉場位移＋漂浮位移＋    ║
// ║        崩塌掉落，op.th＝地形高度，op.z＜0＝崩塌中）；戰場  ║
// ║        範圍看 GridCache.tileList；六角外形來自 HexGeometry。║
// ║  [ARCH] 座標協議 RenderSpec §15「地塊」：漂浮、崩塌、轉場  ║
// ║  落下都不在這裡算，位置只經 WorldSpace.fromTileOp（螢幕    ║
// ║  位移換成高度），所以和舊管線同一個時間點對得上；不查      ║
// ║  地形高度、不呼叫漂浮函式（tests/Render3DContract、        ║
// ║  CoordinateProtocol）。                                    ║
// ║  [ARCH] 柱子是剛體：柱深＝op.th＋BASE_DEPTH，位移只平移。  ║
// ║  崩塌中的格照 terrainFallFade（和舊管線同一條規則）變暗，  ║
// ║  淡到 0 不畫。instance 數＝這一幀要畫的 TERRAIN op 數。    ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { HEX_SIZE } from '../../../../constants';
import { R3D_LOOK, R3D_TILE } from '../../../../constants/render3d';
import type { HexLayout } from '../../../../types';
import { HexGeometry } from '../../../graphics/utils/HexGeometry';
import type { CachedTile } from '../../../renderers/grid/GridCache';
import { RenderOpType, terrainFallFade, type RenderOpsView } from '../../../renderers/RenderList';
import type { MapConfig } from '../../../utils';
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
    private capacity = 0;
    private layout: HexLayout | null = null;
    private boundsOf: readonly CachedTile[] | null = null;

    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3(1, 1, 1);
    private readonly tint = new Color();

    /**
     * 這一幀的地塊。
     * @param frame RenderPipeline.worldOps：只讀其中的 TERRAIN op（一般格與崩塌中的格都是）
     * @param tiles GridCache.tileList：只用來量戰場範圍（轉場中 op 會變少，範圍不該跟著跳）
     */
    public sync(frame: RenderOpsView, mapConfig: MapConfig, tiles: readonly CachedTile[]): void {
        const layout = mapConfig.layout;
        let needed = 0;
        for (let i = 0; i < frame.count; i++) if (frame.ops[i].type === RenderOpType.TERRAIN) needed++;
        if (!this.mesh || this.layout !== layout || this.capacity < needed) {
            this.rebuild(layout, Math.max(needed, tiles.length));
        }
        const mesh = this.mesh;
        if (!mesh) return;
        let drawn = 0;
        for (let i = 0; i < frame.count; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.TERRAIN) continue;
            const fade = op.z < 0 ? terrainFallFade(op.z) : 1;
            if (fade <= 0) continue;
            WorldSpace.fromTileOp(op.tq, op.tr, mapConfig, op.ty, op.th, this.position);
            this.scale.y = WorldSpace.heightLength(op.th) + R3D_TILE.BASE_DEPTH;
            mesh.setMatrixAt(drawn, this.matrix.compose(this.position, this.rotation, this.scale));
            mesh.setColorAt(drawn, this.tint.setScalar(fade));
            drawn++;
        }
        mesh.count = drawn;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if (this.boundsOf !== tiles) this.measure(tiles);
    }

    private rebuild(layout: HexLayout, needed: number): void {
        if (this.mesh) {
            this.mesh.removeFromParent();
            this.mesh.geometry.dispose();
            this.mesh.dispose();
        }
        this.layout = layout;
        // 整批配置：崩塌中的格是多出來的 op，不要每多一根就重建一次
        this.capacity = Math.ceil(Math.max(1, needed) / R3D_TILE.CAPACITY_STEP) * R3D_TILE.CAPACITY_STEP;
        this.mesh = new InstancedMesh(buildPrism(layout), this.material, this.capacity);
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
