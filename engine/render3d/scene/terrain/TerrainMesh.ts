// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainMesh — 地塊：一個 InstancedMesh 的六角柱           ║
// ║  職責：每幀照排好的 TERRAIN op 更新每根柱子的位置、        ║
// ║        柱深、亮度與六向鄰格落差；回報戰場的中心與半徑給    ║
// ║        主光的陰影相機。                                    ║
// ║  上游：RenderPipeline.worldOps（GridRenderStrategy 提交的  ║
// ║        TERRAIN op：op.ty＝格心 py＋轉場位移＋漂浮位移＋    ║
// ║        崩塌掉落，op.th＝地形高度，op.z＜0＝崩塌中）；戰場  ║
// ║        範圍看 GridCache.tileList；六角外形來自 HexGeometry；║
// ║        六向鄰格落差共用 GridCache.computeEdgeDrops。        ║
// ║  [ARCH] 座標協議 RenderSpec §15「地塊」：漂浮、崩塌、轉場  ║
// ║  落下都不在這裡算，位置只經 WorldSpace.fromTileOp（螢幕    ║
// ║  位移換成高度），所以和單位、疊層同一個時間點對得上；不查  ║
// ║  地形高度、不呼叫漂浮函式（tests/Render3DContract、        ║
// ║  CoordinateProtocol）。                                    ║
// ║  [ARCH] 柱子是剛體：柱深＝op.th＋BASE_DEPTH＋島底鐘形      ║
// ║  （bellDepth，格心離戰場中心越近越深），位移只平移。        ║
// ║  崩塌中的格照 terrainFallFade 變暗，                       ║
// ║  淡到 0 不畫。instance 數＝這一幀要畫的 TERRAIN op 數。    ║
// ║  [ARCH] 配色不在這裡定：頂面、格線（倒角）、側面各一個     ║
// ║  材質（三次繪製，不再多），底色、格線發的光與每格亮度雜訊   ║
// ║  的幅度由 BiomeLook 給（setLook）；側面地層、頂面圖樣、     ║
// ║  暗縫與崖邊效果的著色在 TerrainShading。instance 的顏色    ║
// ║  ＝崩塌淡出 × 每格雜訊（格座標的雜湊，engine/math/hash）；  ║
// ║  instance 屬性 aTile＝兩個地層交界的每柱抖動（同一個雜湊），║
// ║  aTile.z 帶變體（頂面圖樣用）；aTileDecor＝這格畫哪一組    ║
// ║  小物件（GroundDecor.groundDecorField／變體；0＝不畫），   ║
// ║  換地圖時算一次存成表，路格與障礙物格每幀即時遮成 0。      ║
// ║  路格（MapSystem.roads）：instance 顏色再乘 roadTop÷tileTop ║
// ║  （群系表）。                                              ║
// ║  aDropA／aDropB＝六條邊往外相鄰柱頂的高度落差（場景單位；   ║
// ║  由本幀站立 TERRAIN op 的頂面高度經 computeEdgeDrops 算，   ║
// ║  地圖改高、漂浮、轉場、崩塌每幀自動同步）。                 ║
// ║  [ARCH] 著色器暖機（ADR 0041 第 7 條）：prepareWarmup 在   ║
// ║  首幀前確保 InstancedMesh 與 instanceColor 已就緒，讓三種   ║
// ║  地塊材質在開門前即以含 USE_INSTANCING_COLOR 的變體編譯。   ║
// ║  G1 也用同一次暖機；借用的矩陣讓小物件和地塊一起移動。  ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type Texture } from 'three';
import { DEFAULT_HEX_LAYOUT, HEX_SIZE } from '../../../../constants';
import { R3D_EVENT_LIGHT, R3D_FLOOR_MATERIAL, R3D_FX_POOLS, R3D_GROUND_COVER, R3D_GROUND_DECOR, R3D_RELIEF, R3D_SCORCH, R3D_SIDE_ZONES, R3D_TILE } from '../../../../constants/render3d';
import { MATERIAL_CONFIG } from '../../../../data/vfx/materialConfig';
import { TERRAIN_AMBIENCE } from '../../../../data/vfx/terrainAmbience';
import type { HexLayout, TerrainAmbienceBiome } from '../../../../types';
import { variantFor } from '../../../graphics/materials/NoiseLib';
import { floatXorHash2 } from '../../../math/hash';
import { computeEdgeDrops, type CachedTile } from '../../../renderers/grid/GridCache';
import { RenderOpType, terrainFallFade, type RenderOpsView } from '../../../renderers/RenderList';
import type { MapSystem } from '../../../systems/map';
import { HexUtils, type MapConfig } from '../../../utils';
import type { LookState } from '../../lighting/BiomeLook';
import { ContactShadows } from '../../lighting/ContactShadows';
import { FxPools } from '../../lighting/FxPools';
import { GroundScorch, SCORCH_STRIDE, type ScorchHazard } from '../../lighting/GroundScorch';
import type { TerrainTextures } from './TerrainTextures';
import { readLightMood } from '../../lighting/LightMood';
import type { EventLightCandidates } from '../../../renderers/bridge/EventLightCandidates';
import { WorldSpace } from '../../WorldSpace';
import { DECOR_TILE_ATTR, GROUND_DECOR_WARMUP_BIOME, GroundDecor, groundCoverCells, groundDecorField, type DecorFieldMap, type GroundDecorSource } from './GroundDecor';
import { GroundCover, type CoverCell } from './GroundCover';
import { TerrainShading, TILE_COVER_ATTR } from './TerrainShading';
import { hexEdges, tileCorners, type PrismEdge } from './tileCorners';
import { rampVertices } from './tileRamp';
import type { LoadLedger } from '../../loading/LoadLedger';
import { uploadIfChanged } from '../instanceUpload';
import { listFeet, listPools, TILE_FEET, TILE_POOLS, TILE_POOLS_ATTR } from '../../lighting/TileLights';

/** 不乘色（地被底色內插的另一端） */
const NO_TINT = new Color(1, 1, 1);

const VERTEX_SIZE = 3;
/** 材質順序＝geometry 的 group：頂面、格線（頂面外圈的倒角）、側面 */
const TOP = 0;
const RIM = 1;
const SIDE = 2;
/** 單位柱裡格線外緣（倒角底）的高度：頂面在 0，負值；側面的地層深度從這裡算起 */
const RIM_Y = -R3D_TILE.RIM_DROP / R3D_TILE.BASE_DEPTH;
/** aTile.xy＝地層界線抖動，z＝一基變體（0 代表 G1 關閉） */
const TILE_ATTR_SIZE = 3;
/** 六條邊的鄰格落差拆成兩個 vec3 instance 屬性（aDropA＝邊 0..2、aDropB＝邊 3..5） */
const DROP_ATTR_SIZE = 3;
const EDGE_COUNT = 6;
/** 格座標整數鍵的平移與跨距：(q+OFFSET)×SPAN+(r+OFFSET)，地圖座標遠小於 ±OFFSET；避免每幀字串配置 */
const TILE_KEY_OFFSET = 1024;
const TILE_KEY_SPAN = 2048;
/** 暖機用暫時地塊實例藏在畫面外的 Y 座標（場景單位） */
const WARMUP_OFFSCREEN_Y = -10000;

/** 地表小物件與路面要讀的地圖資料 */
type GroundMap = Pick<MapSystem, 'generation' | 'hasObstacle' | 'roads'> & DecorFieldMap;

/** 乘色的單一色頻：分母是 0（底色那一頻是黑的）就不改 */
function channelRatio(target: number, base: number): number {
    return base > 0 ? target / base : 1;
}

function tileKey(q: number, r: number): number {
    return (q + TILE_KEY_OFFSET) * TILE_KEY_SPAN + (r + TILE_KEY_OFFSET);
}

/**
 * 單位六角柱：頂面在 y＝0，底在 y＝−1（柱深由 instance 的 Y 縮放決定）。
 * 頂面內縮到 TOP_INSET（中心的頂點色 1、邊上 TOP_EDGE_SHADE），外圈一圈往下斜的倒角當格線（自己一個材質）；
 * 側面的頂點色由上到下從 SIDE_TOP_SHADE 降到 SIDE_BOTTOM_SHADE（烘進頂點的接觸遮蔽）。
 * 頂點屬性 aEdgeFace（x＝aEdge、y＝第幾面）的 aEdge：倒角內緣 0、外緣 1（格線外側的暗縫用），其餘都是 0；aFace：所屬邊索引 0..5（側面與倒角讀對應鄰格落差）。
 * 倒角的落差寫在單位柱裡，會跟著柱深縮放：以最淺的柱深（BASE_DEPTH）為準是 RIM_DROP，高台的倒角略深。
 */
function buildPrism(layout: HexLayout): { geometry: BufferGeometry; edges: PrismEdge[] } {
    const corners = tileCorners(layout);
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const edgeness: number[] = [];
    const faces: number[] = [];
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number, face: number, edge = 0) => {
        positions.push(x, y, z);
        normals.push(nx, ny, nz);
        colors.push(shade, shade, shade);
        edgeness.push(edge);
        faces.push(face);
    };
    const inset = R3D_TILE.TOP_INSET;
    const rimY = RIM_Y;
    const edges = hexEdges(corners);
    for (let i = 0; i < edges.length; i++) {
        const { a, b } = edges[i];
        push(0, 0, 0, 0, 1, 0, 1, i);
        push(b.x * inset, 0, b.z * inset, 0, 1, 0, R3D_TILE.TOP_EDGE_SHADE, i);
        push(a.x * inset, 0, a.z * inset, 0, 1, 0, R3D_TILE.TOP_EDGE_SHADE, i);
    }
    // 斜坡（tileRamp）：和頂面同一組、同一個材質；真正的位置在著色器裡照鄰格落差擺，這裡先收在柱子裡
    const ramp: number[] = new Array<number>(positions.length / VERTEX_SIZE).fill(0).flatMap(() => [0, 0, 0]);
    for (const { x, z } of rampVertices(corners)) {
        push(0, rimY, 0, 0, 1, 0, 1, 0);
        ramp.push(x, z, 1);
    }
    const topVertices = positions.length / VERTEX_SIZE;
    for (let i = 0; i < edges.length; i++) {
        const { a, b, nx, nz, apothem } = edges[i];
        // 倒角：從內縮的頂面邊斜到外緣；法線往外傾，受光和頂面不同
        // 法線照「單位柱裡」的斜度算（落差 −rimY）：instance 的 Y 縮放會由 three 的法線變換換回實際斜度
        const run = apothem * (1 - inset);
        const drop = -rimY;
        const tilt = Math.hypot(run, drop);
        const rx = (nx * drop) / tilt;
        const ry = run / tilt;
        const rz = (nz * drop) / tilt;
        // 內緣的法線朝上（和頂面接續）、外緣是倒角的斜度：光在邊上是滑過去的，不是一圈平的斜面
        push(a.x * inset, 0, a.z * inset, 0, 1, 0, 1, i);
        push(b.x * inset, 0, b.z * inset, 0, 1, 0, 1, i);
        push(b.x, rimY, b.z, rx, ry, rz, 1, i, 1);
        push(a.x * inset, 0, a.z * inset, 0, 1, 0, 1, i);
        push(b.x, rimY, b.z, rx, ry, rz, 1, i, 1);
        push(a.x, rimY, a.z, rx, ry, rz, 1, i, 1);
    }
    const rimEnd = positions.length / VERTEX_SIZE;
    for (let i = 0; i < edges.length; i++) {
        const { a, b, nx, nz } = edges[i];
        const top = R3D_TILE.SIDE_TOP_SHADE;
        const bottom = R3D_TILE.SIDE_BOTTOM_SHADE;
        push(a.x, rimY, a.z, nx, 0, nz, top, i);
        push(b.x, rimY, b.z, nx, 0, nz, top, i);
        push(b.x, -1, b.z, nx, 0, nz, bottom, i);
        push(a.x, rimY, a.z, nx, 0, nz, top, i);
        push(b.x, -1, b.z, nx, 0, nz, bottom, i);
        push(a.x, -1, a.z, nx, 0, nz, bottom, i);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, VERTEX_SIZE));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, VERTEX_SIZE));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, VERTEX_SIZE));
    // 併成一個：地塊的屬性剛好用到 WebGL 的上限 16 個
    geometry.setAttribute('aEdgeFace', new Float32BufferAttribute(edgeness.flatMap((edge, i) => [edge, faces[i]]), 2));
    while (ramp.length < positions.length) ramp.push(0, 0, 0);
    geometry.setAttribute('aRamp', new Float32BufferAttribute(ramp, VERTEX_SIZE));
    geometry.addGroup(0, topVertices, TOP);
    geometry.addGroup(topVertices, rimEnd - topVertices, RIM);
    geometry.addGroup(rimEnd, positions.length / VERTEX_SIZE - rimEnd, SIDE);
    return { geometry, edges };
}

export class TerrainMesh {
    public readonly group = new Group();
    /** 戰場中心（場景座標）與半徑（場景單位）；格清單換了才重算 */
    public readonly center = new Vector3();
    public radius = 0;
    /** 這一幀最高的頂面（場景 Y；崩塌中的格不算）：移軸清楚帶量島的上緣用 */
    public topY = 0;

    /** 這一幀畫了幾根（探針用） */
    public drawn = 0;

    /** 側面地層、頂面圖樣、暗縫的著色（三個材質共用同一份 uniform） */
    private readonly shading = new TerrainShading(RIM_Y);
    /** 側面三區（?sides=0 關） */
    private sideZonesOn = true;
    private floorOn = true;
    /** 熔池開關（R3D_FLOOR_MATERIAL.MELT_QUERY_KEY；預設關） */
    private meltOn = true;
    /** 島底收成鐘形（R3D_TILE.BELL_*；?bell=0 關） */
    private bellOn = true;
    /** 單位腳下的接地暗影 */
    private readonly contacts = new ContactShadows();
    /** 特效光照在地面上（?fxpools=0 時 null，著色器迴圈數為 0） */
    private readonly fxPools: FxPools | null;
    /** 火場焦痕（光的氣氛檔 SCORCH 開著時；3D 預設的低光檔開） */
    private readonly scorch: GroundScorch | null;
    private textures: TerrainTextures | null = null;
    private readonly hexScratch = new Vector3();
    /** 索引照 TOP、RIM、SIDE（geometry 的 group） */
    private readonly materials = [
        new MeshLambertMaterial({ vertexColors: true }),
        new MeshLambertMaterial({ vertexColors: true }),
        new MeshLambertMaterial({ vertexColors: true }),
    ];
    /** 每根柱子兩個地層交界的抖動（−1～1），照 instance 順序；跟著 mesh 一起重建 */
    private tileAttr: InstancedBufferAttribute | null = null;
    /** 每根柱子畫哪一組小物件（GroundDecor 借；地塊著色器不讀）；跟著 mesh 一起重建 */
    private decorAttr: InstancedBufferAttribute | null = null;
    /** 每格的草量（地被層；格線著色器讀它淡化） */
    private coverAttr: InstancedBufferAttribute | null = null;
    private readonly coverTint = new Color();
    /** 群落擺法的地形：tileKey → 小物件組；null＝照每格的變體 */
    private decorField: Map<number, number> | null = null;
    /** 每根柱子六條邊的鄰格高度落差（場景單位；aDropA＝邊 0..2、aDropB＝邊 3..5）；跟著 mesh 一起重建 */
    private dropAAttr: InstancedBufferAttribute | null = null;
    private dropBAttr: InstancedBufferAttribute | null = null;
    /** 每格亮度雜訊的幅度（±比例；乘在 instance 的顏色上，整根柱子一起）；BiomeLook 給 */
    private jitter = 0;
    /** 每格照得到的光池（TileLights） */
    private poolsAttr: InstancedBufferAttribute | null = null;
    /** 一格的外接半徑（場景單位） */
    private tileRadius = 0;
    private mesh: InstancedMesh | null = null;
    private capacity = 0;
    private layout: HexLayout | null = null;
    private boundsOf: readonly CachedTile[] | null = null;
    private readonly decor: GroundDecor | null;
    /** 地被層（真模型；R3D_GROUND_COVER 有登記且模型到齊的地形取代小物件精靈）；?cover=0 關 */
    private readonly cover: GroundCover | null;
    /** 上次重建時地被層是否接手（模型晚到時據此重建） */
    private coverOn = false;
    /** 地被層風搖的時間（戰鬥秒數；Render3D 每幀給） */
    private coverTime = 0;
    private decorMap: GroundMap | null = null;
    /** 路格（tileKey）；換地圖或地圖版本變了才重建，不在每幀組字串 */
    private readonly roadKeys = new Set<number>();
    private roadMap: GroundMap | null = null;
    private roadGeneration: number | null = null;
    /** 路格的 instance 乘色＝roadTop ÷ tileTop（setLook 每幀算） */
    private readonly roadTint = new Color(1, 1, 1);
    private decorGeneration: number | null = null;
    private decorBiome: TerrainAmbienceBiome | null = null;
    private decorRevision = -1;

    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3(1, 1, 1);
    private readonly tint = new Color();
    /** 本幀所有站立（非崩塌）TERRAIN op 的頂面場景高度（tileKey → y）；重用不每幀配置 */
    private readonly topYByKey = new Map<number, number>();
    private readonly dropScratch = new Float32Array(EDGE_COUNT);
    private readonly heightLookup = (q: number, r: number): number | undefined => this.topYByKey.get(tileKey(q, r));

    /**
     * @param decorSource 地表小物件的圖從哪裡來；null＝不畫小物件
     * @param ledger 地被層模型的記憶體帳本
     */
    constructor(search = '', decorSource: GroundDecorSource | null = null, ledger: LoadLedger | null = null) {
        this.fxPools = new URLSearchParams(search).get(R3D_FX_POOLS.QUERY_KEY) === '0' ? null : new FxPools(R3D_EVENT_LIGHT.CANDIDATES_MAX);
        this.decor = !decorSource || new URLSearchParams(search).get(R3D_GROUND_DECOR.QUERY_KEY) === '0' ? null : new GroundDecor(decorSource);
        this.sideZonesOn = new URLSearchParams(search).get(R3D_SIDE_ZONES.QUERY_KEY) !== '0';
        this.floorOn = new URLSearchParams(search).get(R3D_FLOOR_MATERIAL.QUERY_KEY) !== '0';
        this.meltOn = new URLSearchParams(search).get(R3D_FLOOR_MATERIAL.MELT_QUERY_KEY) === '1';
        this.bellOn = new URLSearchParams(search).get(R3D_TILE.BELL_QUERY_KEY) !== '0';
        const mood = readLightMood();
        this.shading.setMood(mood);
        this.scorch = mood.SCORCH && new URLSearchParams(search).get(R3D_SCORCH.QUERY_KEY) !== '0' ? new GroundScorch() : null;
        this.cover = !this.decor || new URLSearchParams(search).get(R3D_GROUND_COVER.QUERY_KEY) === '0' ? null : new GroundCover(ledger, this.shading.poolUniforms(), mood.COVER_POOLS);
        this.shading.patch(this.materials[TOP], 'top');
        this.shading.patch(this.materials[RIM], 'rim');
        this.shading.patch(this.materials[SIDE], 'side');
    }

    /** 只在換地圖、換地形或圖集剛載好時重建。地圖版本也會因崩塌更新，不用它重新配置。 */
    public setGroundDecor(biome: TerrainAmbienceBiome, map: GroundMap): void {
        // 側面三區只在這裡選一次：地板材質有斷面就用它的（土崖不砌縫），否則用 R3D_SIDE_ZONES
        const biomeFloor = this.floorOn ? R3D_FLOOR_MATERIAL.BIOMES[biome] ?? null : null;
        const floor = biomeFloor && !this.meltOn ? { ...biomeFloor, MELT: undefined } : biomeFloor;
        this.shading.setSideZones(this.sideZonesOn ? floor?.SIDE?.ZONES ?? R3D_SIDE_ZONES.BIOMES[biome] : null);
        this.shading.setFloorMaterial(floor);
        this.shading.setRelief(R3D_RELIEF[biome]);
        if (this.roadMap !== map || this.roadGeneration !== map.generation) {
            this.roadMap = map;
            this.roadGeneration = map.generation;
            this.roadKeys.clear();
            for (const key of map.roads) {
                const hex = HexUtils.parseKey(key);
                this.roadKeys.add(tileKey(hex.q, hex.r));
            }
        }
        if (!this.decor) return;
        const coverOn = this.cover?.isReady(biome) ?? false;
        if (this.decorMap === map && this.decorGeneration === map.generation && this.decorBiome === biome && this.decorRevision === this.decor.revision && this.coverOn === coverOn) return;
        this.coverOn = coverOn;
        this.decorRevision = this.decor.revision;
        this.decorMap = map;
        this.decorGeneration = map.generation;
        this.decorBiome = biome;
        this.shading.setGroundDetail(TERRAIN_AMBIENCE[biome].detail.kind);
        if (coverOn && this.cover) {
            // 地被層接手：小物件精靈拿掉，每格畫什麼由地被層自己記
            this.decor.release();
            this.decorField = null;
            const cells: CoverCell[] = groundCoverCells(map).map((c) => ({ ...c, key: tileKey(c.q, c.r) }));
            const mesh = this.cover.rebuild(biome, cells, (q, r) => {
                const key = HexUtils.key({ q, r });
                return map.mapKeys.has(key) ? map.getHeightByKey(key) : undefined;
            });
            if (mesh) this.group.add(mesh);
            return;
        }
        this.cover?.release();
        const field = groundDecorField(biome, map);
        this.decorField = field ? new Map(Array.from(field, ([key, group]) => {
            const hex = HexUtils.parseKey(key);
            return [tileKey(hex.q, hex.r), group];
        })) : null;
        const decor = this.decor.rebuild(biome);
        if (decor) this.group.add(decor);
    }

    /** 著色器暖機用：確保地塊 InstancedMesh 與 instanceColor 已初始化（讓 USE_INSTANCING_COLOR 變體在開門前就編好）；回傳還原函式 */
    public prepareWarmup(): () => void {
        const restoreDecor = this.borrowDecorForWarmup();
        const restoreCover = this.borrowCoverForWarmup();
        const restoreTiles = this.prepareTileWarmup();
        return () => {
            restoreTiles();
            restoreCover();
            restoreDecor();
        };
    }

    /** 地被層開門前的模型（開門前要等）；關著回空陣列 */
    public preloadCover(): Promise<void>[] {
        return this.cover?.preload() ?? [];
    }

    /** 地被層的圖集（載入後才有；Render3D 在載入窗內上傳、復原時重傳） */
    public coverTexture(): Texture | null {
        return this.cover?.atlasTexture ?? null;
    }

    /** 地被層的實例數（探針；關著回 null） */
    public coverInfo(): ReturnType<GroundCover['info']> | null {
        return this.cover?.info() ?? null;
    }

    /** 地被層風搖的時間（戰鬥秒數，暫停時不動） */
    public setCoverTime(battleTime: number): void {
        this.coverTime = battleTime;
        this.shading.setMeltTime(battleTime);
    }

    /** 暖機期間放一個佔位實例，地被層的材質在開門前就編好（模型沒到或開場地形沒登記也一樣） */
    private borrowCoverForWarmup(): () => void {
        if (!this.cover || this.cover.hasMesh) return () => undefined;
        const mesh = this.cover.createWarmupMesh();
        this.group.add(mesh);
        return () => {
            mesh.removeFromParent();
            mesh.geometry.dispose();
            mesh.dispose();
        };
    }

    /** 開場地形沒有小物件時，暖機期間借一個有的地形建網格，材質才編得到；結束拿掉 */
    private borrowDecorForWarmup(): () => void {
        if (!this.decor || this.decor.hasMesh || !GROUND_DECOR_WARMUP_BIOME) return () => undefined;
        const mesh = this.decor.rebuild(GROUND_DECOR_WARMUP_BIOME);
        if (!mesh) return () => undefined;
        this.group.add(mesh);
        const decor = this.decor;
        return () => {
            // 暖機期間正式幀可能已換成有小物件的地形（hasMesh 會是新建的那個）：只拿掉自己借的
            if (mesh.parent) decor.release();
        };
    }

    private prepareTileWarmup(): () => void {
        if (this.mesh && this.mesh.instanceColor && this.mesh.count > 0) {
            if (this.decorAttr) this.decor?.syncFrom(this.mesh, this.decorAttr);
            return () => undefined;
        }
        if (!this.mesh) {
            this.rebuild(DEFAULT_HEX_LAYOUT, 1);
        }
        const mesh = this.mesh;
        if (!mesh) return () => undefined;
        const prevCount = mesh.count;
        this.position.set(0, WARMUP_OFFSCREEN_Y, 0);
        this.scale.set(1, 1, 1);
        mesh.setMatrixAt(0, this.matrix.compose(this.position, this.rotation, this.scale));
        mesh.setColorAt(0, this.tint.setScalar(1));
        mesh.count = Math.max(1, prevCount);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if (this.decorAttr) this.decor?.syncFrom(mesh, this.decorAttr);
        const warmupVersion = mesh.instanceMatrix.version;
        return () => {
            // compileAsync 期間正式幀可能已更新矩陣或換地圖。
            if (prevCount === 0 && mesh === this.mesh && mesh.instanceMatrix.version === warmupVersion) {
                mesh.count = 0;
                if (this.decorAttr) this.decor?.syncFrom(mesh, this.decorAttr);
            }
        };
    }

    public setCrackGlowEnabled(enabled: boolean): void {
        this.shading.setCrackGlowEnabled(enabled);
    }

    /** 這一幀的地塊配色（BiomeLook 內插好的值） */
    public setLook(look: LookState): void {
        this.materials[TOP].color.copy(look.tileTop);
        this.roadTint.setRGB(channelRatio(look.roadTop.r, look.tileTop.r), channelRatio(look.roadTop.g, look.tileTop.g), channelRatio(look.roadTop.b, look.tileTop.b));
        this.materials[SIDE].color.copy(look.tileSide);
        this.materials[RIM].color.copy(look.tileRim);
        this.materials[RIM].emissive.copy(look.tileRim);
        this.materials[RIM].emissiveIntensity = look.rimGlow;
        this.jitter = look.topJitter;
        this.shading.setLook(look);
    }

    /**
     * 這一幀的特效光池：畫家橋記錄完才呼叫（候選在記錄時填）；橋沒畫時傳 null
     */
    public setFxLights(candidates: EventLightCandidates | null): void {
        if (!this.fxPools) return;
        this.fxPools.collect(candidates);
        this.shading.setFxPools(this.fxPools);
        if (!this.mesh || !this.poolsAttr) return;
        listPools(this.poolsAttr.array as Float32Array, this.mesh.instanceMatrix.array, this.drawn, this.tileRadius, this.fxPools.pos, this.fxPools.count);
        uploadIfChanged(this.poolsAttr, this.drawn);
    }

    /** 投影的地塊網格（StaticShadows 決定重畫或貼回） */
    public collectCasters(out: InstancedMesh[]): void {
        if (this.mesh) out.push(this.mesh);
    }

    /** 焦痕的痕貼圖從這裡載（Render3D 建好 upload 之後接上；ADR 0053） */
    public attachTextures(textures: TerrainTextures): void {
        this.textures = textures;
        textures.require(this.scorch ? [R3D_SCORCH.TEXTURE] : []);
    }

    /**
     * 這一幀模擬的危害場：火場留焦痕（GroundScorch）
     * @param battleDtS 遊戲時間經過的秒數（火場結束後淡出用；暫停為 0）
     */
    public setScorchSources(hazards: readonly ScorchHazard[], mapConfig: MapConfig, battleDtS: number): void {
        if (!this.scorch) return;
        this.scorch.update(hazards, battleDtS, (q, r) => {
            const v = WorldSpace.fromHex(q, r, mapConfig, 0, this.hexScratch);
            return { x: v.x, z: v.z };
        });
        this.shading.setScorch(this.scorch, this.textures?.get(R3D_SCORCH.TEXTURE) ?? null);
    }

    /** 換地圖時清掉跟著這張地圖的暫態（焦痕）；Render3D 在 EventLights.reset 的同一個條件呼叫 */
    public resetTransient(): void {
        if (!this.scorch) return;
        this.scorch.reset();
        this.shading.setScorch(this.scorch, this.textures?.get(R3D_SCORCH.TEXTURE) ?? null);
    }

    /** 探針用：目前幾塊焦痕、最熱的熱度、最大半徑（場景單位）；沒開時 null */
    public scorchInfo(): { count: number; maxHeat: number; maxRadius: number } | null {
        const sc = this.scorch;
        if (!sc) return null;
        let maxHeat = 0, maxRadius = 0;
        for (let i = 0; i < sc.count; i++) {
            maxRadius = Math.max(maxRadius, sc.pos[i * SCORCH_STRIDE + 2]);
            maxHeat = Math.max(maxHeat, sc.pos[i * SCORCH_STRIDE + 3]);
        }
        return { count: sc.count, maxHeat, maxRadius };
    }

    /**
     * 這一幀的地塊。
     * @param frame RenderPipeline.worldOps：只讀其中的 TERRAIN op（一般格與崩塌中的格都是）
     * @param tiles GridCache.tileList：只用來量戰場範圍（轉場中 op 會變少，範圍不該跟著跳）
     */
    public sync(frame: RenderOpsView, mapConfig: MapConfig, tiles: readonly CachedTile[]): void {
        this.contacts.collect(frame);
        this.shading.setContactShadows(this.contacts);
        const layout = mapConfig.layout;
        this.topYByKey.clear();
        this.topY = 0;
        let needed = 0;
        for (let i = 0; i < frame.count; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.TERRAIN) continue;
            needed++;
            // 崩塌掉落中的地塊不算相鄰地面，鄰格的那一側當成虛空
            if (op.z < 0) continue;
            WorldSpace.fromTileOp(op.tq, op.tr, mapConfig, op.ty, op.th, this.position);
            this.topYByKey.set(tileKey(op.tq, op.tr), this.position.y);
            this.topY = Math.max(this.topY, this.position.y);
        }
        if (!this.mesh || this.layout !== layout || this.capacity < needed) {
            this.rebuild(layout, Math.max(needed, tiles.length));
        }
        const mesh = this.mesh;
        if (!mesh) return;
        this.cover?.begin(this.coverTime, this.contacts.feet, this.contacts.count, mapConfig);
        let drawn = 0;
        for (let i = 0; i < frame.count; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.TERRAIN) continue;
            const fade = op.z < 0 ? terrainFallFade(op.z) : 1;
            if (fade <= 0) continue;
            WorldSpace.fromTileOp(op.tq, op.tr, mapConfig, op.ty, op.th, this.position);
            // 崩塌中的格不給地被層：小物件跟著那一格消失；回傳的是這格的草量（頂面往草色靠、格線淡化）
            const coverAmount = op.z >= 0 && this.cover ? this.cover.placeTile(tileKey(op.tq, op.tr), this.position) : 0;
            this.scale.y = WorldSpace.heightLength(op.th) + R3D_TILE.BASE_DEPTH + this.bellDepth(op.tq, op.tr);
            mesh.setMatrixAt(drawn, this.matrix.compose(this.position, this.rotation, this.scale));
            // 每格固定的亮度雜訊（−1～1 × 幅度）；同一格每幀同值
            const noise = (floatXorHash2(op.tq, op.tr, R3D_TILE.TOP_JITTER_SEED) * 2 - 1) * this.jitter;
            const isRoad = this.roadKeys.has(tileKey(op.tq, op.tr));
            this.tint.setScalar(fade * (1 + noise));
            if (coverAmount > 0 && this.cover) this.tint.multiply(this.coverTint.copy(NO_TINT).lerp(this.cover.groundTint, coverAmount));
            this.coverAttr?.setX(drawn, coverAmount);
            if (isRoad) this.tint.multiply(this.roadTint);
            mesh.setColorAt(drawn, this.tint);
            const variant = this.decorMap ? variantFor(op.tq, op.tr, MATERIAL_CONFIG.terrain.variants) + 1 : 0;
            this.tileAttr?.setXYZ(
                drawn,
                floatXorHash2(op.tq, op.tr, R3D_TILE.STRATA_SEED) * 2 - 1,
                floatXorHash2(op.tq, op.tr, R3D_TILE.STRATA_SEED + 1) * 2 - 1,
                variant,
            );
            const bare = isRoad || !this.decorMap || this.decorMap.hasObstacle(op.tq, op.tr);
            this.decorAttr?.setX(drawn, bare ? 0 : this.decorField ? this.decorField.get(tileKey(op.tq, op.tr)) ?? 0 : variant);
            if (op.z < 0) {
                this.dropAAttr?.setXYZ(drawn, 0, 0, 0);
                this.dropBAttr?.setXYZ(drawn, 0, 0, 0);
            } else {
                computeEdgeDrops(op.tq, op.tr, this.position.y, layout, this.heightLookup, this.dropScratch, R3D_TILE.CLIFF_VOID_DROP);
                this.dropAAttr?.setXYZ(drawn, this.dropScratch[0], this.dropScratch[1], this.dropScratch[2]);
                this.dropBAttr?.setXYZ(drawn, this.dropScratch[3], this.dropScratch[4], this.dropScratch[5]);
            }
            drawn++;
        }
        mesh.count = drawn;
        this.drawn = drawn;
        if (this.coverAttr) listFeet(this.coverAttr.array as Float32Array, mesh.instanceMatrix.array, drawn, this.tileRadius, this.contacts.pos, this.contacts.count);
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor, this.tileAttr, this.decorAttr, this.coverAttr, this.dropAAttr, this.dropBAttr]) {
            if (attr) uploadIfChanged(attr, drawn);
        }
        if (this.decorAttr) this.decor?.syncFrom(mesh, this.decorAttr);
        this.cover?.end();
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
        const { geometry, edges } = buildPrism(layout);
        this.shading.setEdgeNormals(edges);
        this.tileAttr = new InstancedBufferAttribute(new Float32Array(this.capacity * TILE_ATTR_SIZE), TILE_ATTR_SIZE);
        this.tileAttr.setUsage(DynamicDrawUsage);
        geometry.setAttribute('aTile', this.tileAttr);
        // 掛在地塊幾何上只為了跟著它釋放（地塊著色器不讀）
        this.decorAttr = new InstancedBufferAttribute(new Float32Array(this.capacity), 1);
        this.decorAttr.setUsage(DynamicDrawUsage);
        geometry.setAttribute(DECOR_TILE_ATTR, this.decorAttr);
        this.coverAttr = new InstancedBufferAttribute(new Float32Array(this.capacity * TILE_FEET.stride), TILE_FEET.stride);
        this.coverAttr.setUsage(DynamicDrawUsage);
        geometry.setAttribute(TILE_COVER_ATTR, this.coverAttr);
        this.dropAAttr = new InstancedBufferAttribute(new Float32Array(this.capacity * DROP_ATTR_SIZE), DROP_ATTR_SIZE);
        this.dropAAttr.setUsage(DynamicDrawUsage);
        geometry.setAttribute('aDropA', this.dropAAttr);
        this.dropBAttr = new InstancedBufferAttribute(new Float32Array(this.capacity * DROP_ATTR_SIZE), DROP_ATTR_SIZE);
        this.dropBAttr.setUsage(DynamicDrawUsage);
        geometry.setAttribute('aDropB', this.dropBAttr);
        this.poolsAttr = new InstancedBufferAttribute(new Float32Array(this.capacity * TILE_POOLS.stride), TILE_POOLS.stride).setUsage(DynamicDrawUsage);
        geometry.setAttribute(TILE_POOLS_ATTR, this.poolsAttr);
        const at = geometry.getAttribute('position');
        this.tileRadius = 0;
        for (let i = 0; i < at.count; i++) this.tileRadius = Math.max(this.tileRadius, Math.hypot(at.getX(i), at.getZ(i)));
        this.mesh = new InstancedMesh(geometry, this.materials, this.capacity);
        // 先建出實例色緩衝：重建後第一幀可能還沒有地塊要畫，沒有實例色的那一支著色器會在開門後才編（r3d:load-check）
        this.mesh.setColorAt(0, this.tint.setScalar(1));
        this.mesh.count = 0;
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        // 柱子每幀會動，不維護包圍球；整片戰場本來就幾乎都在畫面裡
        this.mesh.frustumCulled = false;
        this.group.add(this.mesh);
    }

    /** 島底鐘形在這一格多出的柱深（this.position 已是格心；戰場範圍還沒量好時 0） */
    private bellDepth(q: number, r: number): number {
        if (!this.bellOn || this.radius <= 0) return 0;
        const t = Math.min(1, Math.hypot(this.position.x - this.center.x, this.position.z - this.center.z) / this.radius);
        return R3D_TILE.BELL_DEPTH * (1 - t ** R3D_TILE.BELL_POWER) * (1 - R3D_TILE.BELL_JITTER * floatXorHash2(q, r, R3D_TILE.BELL_SEED));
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
        this.shading.setGlowFallBounds(this.center.x, this.center.z, this.radius);
    }

    public dispose(): void {
        this.decor?.dispose();
        this.cover?.dispose();
        this.decorMap = null;
        if (this.mesh) {
            this.mesh.removeFromParent();
            this.mesh.geometry.dispose();
            this.mesh.dispose();
            this.mesh = null;
        }
        for (const mat of this.materials) {
            mat.dispose();
        }
        this.tileAttr = null;
        this.decorAttr = null;
        this.dropAAttr = null;
        this.dropBAttr = null;
        this.capacity = 0;
        this.drawn = 0;
    }
}
