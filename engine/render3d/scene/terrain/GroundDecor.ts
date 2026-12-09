// ╔══════════════════════════════════════════════════════════╗
// ║  GroundDecor — 地表小物件的直立小圖（RenderSpec §15，G1）  ║
// ║  職責：目前地形各組小圖合入一個 InstancedMesh。            ║
// ║  上游：小圖與擺放點取 TERRAIN_AMBIENCE；影格讀             ║
// ║  ObstacleSpriteStore（舊版同一批圖）；貼圖向 BridgeTextures║
// ║  借；TerrainMesh 按 TERRAIN op 順序提供原本就上傳的矩陣、  ║
// ║  顏色，和每格畫哪一組的 aTileDecor。                       ║
// ║  [ARCH] S1 群落與留白（R3D_DECOR_SCATTER 有登記的地形）：  ║
// ║  groundDecorField 依崖腳、鄰接障礙物、路邊與雜湊算每格放  ║
// ║  幾個，中心留白、路格、障礙物格為 0；相鄰格的組一定不同    ║
// ║  （三色著色）。沒登記的地形照舊版每格變體一組。            ║
// ║  [ARCH] 每個 instance 對應一格；頂點著色器只畫該格那一組。 ║
// ║  只跟隨矩陣的格頂位移，不吃柱深縮放。                      ║
// ║  [ARCH] 直立面站在小圖下緣那條地面線（不是錨點），不然    ║
// ║  錨點以下會被格頂的深度擋掉；投回螢幕和舊版同一點。      ║
// ║  [ARCH] 貼圖不歸本檔：每幀重新借，快取因此不會把它丟掉，  ║
// ║  context 還原後自動換成重傳的那張。                      ║
// ║  [ARCH] 吃場景光、測試深度，唯讀單位模板；不寫深度、      ║
// ║  不投影。同格由遠到近排好；釋放只放自己的幾何與材質。    ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshLambertMaterial, NotEqualStencilFunc, Vector3, type InstancedBufferAttribute, type Texture } from 'three';
import { BLOCK_HEIGHT, MAP_GENERATION } from '../../../../constants';
import { R3D_DECOR_CHROMA, R3D_DECOR_SCATTER, R3D_GROUND_DECOR, R3D_LUMA_709, R3D_OBSTACLE, R3D_STENCIL } from '../../../../constants/render3d';
import { TERRAIN_SKIN } from '../../../../constants/terrain';
import { MATERIAL_CONFIG } from '../../../../data/vfx/materialConfig';
import { TERRAIN_AMBIENCE } from '../../../../data/vfx/terrainAmbience';
import type { TerrainAmbienceBiome } from '../../../../types';
import { floatXorHash2 } from '../../../math/hash';
import type { obstacleSpriteStore } from '../../../renderers/grid/ObstacleSpriteStore';
import type { MapSystem } from '../../../systems/map';
import { HexUtils } from '../../../utils';
import { WorldSpace } from '../../WorldSpace';
import { HEX_COLORS, hexColor } from '../obstacles/obstacleRole';

/** 影格來源（正式＝obstacleSpriteStore；測試可注入）與貼圖來源（正式＝BridgeTextures.get） */
export interface GroundDecorSource {
    readonly frames: Pick<typeof obstacleSpriteStore, 'revision' | 'getFrame'>;
    readonly textureOf: (image: CanvasImageSource) => Texture;
}

/** 還原預乘時 alpha 的下限：避免除以 0；比它更透明的片段本來就被 ALPHA_CUT 丟掉 */
const DECOR_MIN_ALPHA = R3D_GROUND_DECOR.ALPHA_CUT.toFixed(3);
/** sRGB 編碼的近似指數（把舊版在 sRGB 上乘的曝光換成線性倍率） */
const SRGB_GAMMA = 2.2;

/** 暖機用的地形：第一個有小物件的（開場地形沒有小物件時，材質也要在開門前編好） */
export const GROUND_DECOR_WARMUP_BIOME = (Object.keys(TERRAIN_AMBIENCE) as TerrainAmbienceBiome[])
    .find((b) => TERRAIN_AMBIENCE[b].detail.kind === 'GRASS' || TERRAIN_AMBIENCE[b].decor !== null);

/** 小物件網格的名字（探針與測試用它找） */
export const GROUND_DECOR_NAME = 'groundDecor';
/** 每格畫哪一組（instance 屬性，TerrainMesh 寫、本檔借）；每個小圖屬於哪一組（幾何屬性） */
export const DECOR_TILE_ATTR = 'aTileDecor';
const DECOR_GROUP_ATTR = 'aDecorGroup';

interface Placement { x: number; y: number; type: string; scale: number; frame: number }

/** 一組小物件：格的 aTileDecor 等於 group 時畫這組（0＝不畫） */
export interface DecorSet { group: number; placements: readonly Placement[] }

/** 群落擺法的造形數：三色著色（相鄰格一定不同）× 左右鏡射 */
const SCATTER_MIRRORS = 2;
const SCATTER_PATTERNS = HEX_COLORS * SCATTER_MIRRORS;
/** 鏡射與否的雜湊種子位移（和分數的雜訊不同序列） */
const MIRROR_SEED_OFFSET = 1;
const MIRROR_SPLIT = 0.5;
const scatterGroup = (count: number, pattern: number): number => 1 + (count - 1) * SCATTER_PATTERNS + pattern;

/** 這個地形每一組小物件的擺法：有 R3D_DECOR_SCATTER 的走群落（張數 × 造形），其餘照舊版每個變體一組 */
export function groundDecorSets(biome: TerrainAmbienceBiome): readonly DecorSet[] {
    const scatter = R3D_DECOR_SCATTER[biome];
    const decor = TERRAIN_AMBIENCE[biome].decor;
    if (!scatter || !decor) {
        return Array.from({ length: MATERIAL_CONFIG.terrain.grain.variants }, (_, variant) => ({ group: variant + 1, placements: groundDecorPlacements(biome, variant) }));
    }
    const sets: DecorSet[] = [];
    for (let count = 1; count <= scatter.MAX_COUNT; count++) {
        for (let pattern = 0; pattern < SCATTER_PATTERNS; pattern++) {
            const mirror = pattern >= HEX_COLORS ? -1 : 1;
            sets.push({
                group: scatterGroup(count, pattern),
                placements: Array.from({ length: count }, (_, i) => {
                    const { x, y } = decor.spots[(pattern + i) % decor.spots.length];
                    return { x: x * mirror, y, type: decor.type, scale: decor.scale * scatter.SLOT_SCALES[i], frame: pattern + i * R3D_GROUND_DECOR.STATIC_FRAME_STEP };
                }),
            });
        }
    }
    return sets;
}

/** 佈景場要讀的地圖資料 */
export type DecorFieldMap = Pick<MapSystem, 'mapKeys' | 'roads' | 'hasObstacle' | 'getHeightByKey'>;

/**
 * 每格畫哪一組小物件（R3D_DECOR_SCATTER）：不在表裡的格是 0。沒有群落擺法的地形回 null（照舊版每格變體）。
 * 只讀崩塌不會新增的事實（鄰格的路、障礙物、高度），縮圈時小物件不會憑空冒出來。
 * 相鄰兩格的三色著色不同，所以組也不同（同款不相鄰）。
 */
export function groundDecorField(biome: TerrainAmbienceBiome, map: DecorFieldMap): ReadonlyMap<string, number> | null {
    const scatter = R3D_DECOR_SCATTER[biome];
    if (!scatter || !TERRAIN_AMBIENCE[biome].decor) return null;
    const cliffPx = R3D_OBSTACLE.RIDGE_DROP_TIERS * BLOCK_HEIGHT;
    const field = new Map<string, number>();
    for (const key of map.mapKeys) {
        const hex = HexUtils.parseKey(key);
        if (map.roads.has(key) || map.hasObstacle(hex.q, hex.r) || HexUtils.dist(hex, FIELD_CENTER) < MAP_GENERATION.CLEAR_CENTER_RADIUS) continue;
        const { cliff, road, obstacles } = cellNeighborhood(map, hex, key, cliffPx);
        const score = floatXorHash2(hex.q, hex.r, scatter.NOISE_SEED) * scatter.NOISE
            + (cliff ? scatter.CLIFF_FOOT : 0)
            + Math.min(obstacles, scatter.OBSTACLE_CAP) * scatter.OBSTACLE
            + (road ? scatter.ROAD_EDGE : 0);
        const count = Math.min(scatter.MAX_COUNT, Math.floor(score));
        if (count <= 0) continue;
        const mirror = floatXorHash2(hex.q, hex.r, scatter.NOISE_SEED + MIRROR_SEED_OFFSET) < MIRROR_SPLIT ? 0 : 1;
        field.set(key, scatterGroup(count, hexColor(hex.q, hex.r) + HEX_COLORS * mirror));
    }
    return field;
}

const FIELD_CENTER = { q: 0, r: 0 };

/** 一格的鄰居事實（佈景場與地被層共用，判斷只在這裡）：鄰格有路、相鄰障礙物數、有鄰格高過這格 cliffPx 以上（崖腳） */
function cellNeighborhood(map: DecorFieldMap, hex: { q: number; r: number }, key: string, cliffPx: number): { cliff: boolean; road: boolean; obstacles: number } {
    const here = map.getHeightByKey(key);
    let cliff = false;
    let road = false;
    let obstacles = 0;
    for (const n of HexUtils.neighbors(hex)) {
        const nk = HexUtils.key(n);
        if (!map.mapKeys.has(nk)) continue;
        if (map.roads.has(nk)) road = true;
        if (map.hasObstacle(n.q, n.r)) obstacles++;
        if (map.getHeightByKey(nk) - here >= cliffPx) cliff = true;
    }
    return { cliff, road, obstacles };
}

/** 地被層可以長東西的一格：離中心幾格（ring）、是不是崖腳 */
export interface CoverCellTraits { key: string; q: number; r: number; ring: number; cliffFoot: boolean; road: boolean; obstacles: number }

/**
 * 地被層（GroundCover）的可放格：路格與障礙物格以外的每一格，含中央戰鬥區（那裡只放矮的，由地被層決定）。
 * 崖腳與中心點和佈景場同一把尺（cellNeighborhood、FIELD_CENTER）。
 */
export function groundCoverCells(map: DecorFieldMap): CoverCellTraits[] {
    const cliffPx = R3D_OBSTACLE.RIDGE_DROP_TIERS * BLOCK_HEIGHT;
    const cells: CoverCellTraits[] = [];
    for (const key of map.mapKeys) {
        const hex = HexUtils.parseKey(key);
        if (map.roads.has(key) || map.hasObstacle(hex.q, hex.r)) continue;
        const near = cellNeighborhood(map, hex, key, cliffPx);
        cells.push({ key, q: hex.q, r: hex.r, ring: HexUtils.dist(hex, FIELD_CENTER), cliffFoot: near.cliff, road: near.road, obstacles: near.obstacles });
    }
    return cells;
}

/** 擺放與選圖：和舊版同一套（草＝TerrainLoopAtlas.bakeGrassDecor，其他＝TerrainRenderer.paintStaticDecor） */
export function groundDecorPlacements(biome: TerrainAmbienceBiome, variant: number): readonly Placement[] {
    const { detail, decor } = TERRAIN_AMBIENCE[biome];
    if (detail.kind === 'GRASS') {
        const { tufts, decor: { type, scale, countByVariant, frameStep } } = detail;
        const count = Math.max(1, Math.min(tufts.length, countByVariant[variant % countByVariant.length]));
        return Array.from({ length: count }, (_, i) => {
            const { x, y, sprite } = tufts[(i + variant) % tufts.length];
            return { x, y, type, scale, frame: (sprite - 1) + variant * frameStep + i };
        });
    }
    if (!decor) return [];
    const { spots, type, scale, countByVariant } = decor;
    const count = Math.min(spots.length, countByVariant[variant % countByVariant.length]);
    return Array.from({ length: count }, (_, i) => {
        const { x, y } = spots[(i + variant) % spots.length];
        return { x, y, type, scale, frame: variant + i * R3D_GROUND_DECOR.STATIC_FRAME_STEP };
    });
}

/**
 * 舊版把非草的小物件烘進地塊後一起乘 TERRAIN_SKIN.exposure（sRGB 上乘）；草另外畫、不乘。這裡換成線性的倍率。
 * 只取加亮：3D 的地面與光已經比舊版暗，再壓暗小物件會糊進地面（12-04 對照圖）。
 */
export function groundDecorGain(biome: TerrainAmbienceBiome): number {
    if (TERRAIN_AMBIENCE[biome].detail.kind === 'GRASS') return 1;
    return Math.max(1, TERRAIN_SKIN.exposure[biome] ?? 1) ** SRGB_GAMMA;
}

function buildGeometry(biome: TerrainAmbienceBiome, frames: GroundDecorSource['frames']): { geometry: BufferGeometry; image: CanvasImageSource } | null {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const groups: number[] = [];
    const point = new Vector3();
    let image: HTMLImageElement | HTMLCanvasElement | null = null;
    for (const { group, placements } of groundDecorSets(biome)) {
        // 不寫深度：同一格裡先畫遠的
        const spots = [...placements].sort((a, b) => a.y - b.y);
        for (const spot of spots) {
            const f = frames.getFrame(spot.type, spot.frame);
            if (!f) return null;
            image = f.image;
            const k = f.k * spot.scale;
            const left = spot.x - f.ax * k, top = spot.y - f.ay * k;
            const right = left + f.sw * k, bottom = top + f.sh * k;
            const u0 = f.sx / f.image.width, u1 = (f.sx + f.sw) / f.image.width;
            const v0 = f.sy / f.image.height, v1 = (f.sy + f.sh) / f.image.height;
            const push = (x: number, y: number, u: number, v: number): void => {
                WorldSpace.fromUprightPlane(x, y - R3D_GROUND_DECOR.LIFT_PX, bottom, 0, point);
                positions.push(point.x, point.y, point.z);
                // 法線朝上：和腳下的格頂吃一樣的光
                normals.push(0, 1, 0);
                uvs.push(u, v);
                groups.push(group);
            };
            push(left, bottom, u0, v1); push(right, bottom, u1, v1); push(left, top, u0, v0);
            push(left, top, u0, v0); push(right, bottom, u1, v1); push(right, top, u1, v0);
        }
    }
    if (!image) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute(DECOR_GROUP_ATTR, new Float32BufferAttribute(groups, 1));
    return { geometry, image };
}

/** 彩度倍率的 uniform（rebuild 依地形寫入 R3D_DECOR_CHROMA；著色器只有一支，所以是同一個物件） */
const decorChroma = { value: 1 };

function createMaterial(): MeshLambertMaterial {
    const material = new MeshLambertMaterial({
        transparent: true,
        alphaTest: R3D_GROUND_DECOR.ALPHA_CUT,
        depthWrite: false,
        stencilWrite: true,
        stencilWriteMask: 0,
        stencilFunc: NotEqualStencilFunc,
        stencilFuncMask: R3D_STENCIL.UNIT,
        stencilRef: R3D_STENCIL.UNIT,
    });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\nattribute float ${DECOR_TILE_ATTR};\nattribute float ${DECOR_GROUP_ATTR};`)
            .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y /= instanceMatrix[1].y;')
            .replace('#include <project_vertex>', `#include <project_vertex>
                if (${DECOR_TILE_ATTR} != ${DECOR_GROUP_ATTR}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            `);
        // 貼圖沒有 mip、手機上縮得很小：像素內取四點平均，鏡頭動時邊緣不閃。取樣已解碼成線性、仍是預乘的，除以 alpha 還原（同 bridgeShader 的假設）
        shader.uniforms.uDecorChroma = decorChroma;
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDecorChroma;').replace('#include <map_fragment>', `
            vec2 decorDx = dFdx(vMapUv), decorDy = dFdy(vMapUv);
            vec4 decorTexel = 0.25 * (
                texture2D(map, vMapUv + 0.125 * decorDx + 0.375 * decorDy) +
                texture2D(map, vMapUv - 0.375 * decorDx + 0.125 * decorDy) +
                texture2D(map, vMapUv + 0.375 * decorDx - 0.125 * decorDy) +
                texture2D(map, vMapUv - 0.125 * decorDx - 0.375 * decorDy));
            decorTexel.rgb /= max(decorTexel.a, ${DECOR_MIN_ALPHA});
            diffuseColor *= decorTexel;
            diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(${R3D_LUMA_709.join(', ')}))), diffuseColor.rgb, uDecorChroma);
        `);
    };
    return material;
}

class GroundDecorMesh extends InstancedMesh<BufferGeometry, MeshLambertMaterial> {
    private readonly ownMatrix = this.instanceMatrix;

    public borrow(terrain: InstancedMesh, tileDecor: InstancedBufferAttribute): void {
        if (this.instanceMatrix !== terrain.instanceMatrix) {
            this.instanceMatrix = terrain.instanceMatrix;
            this.geometry.setAttribute(DECOR_TILE_ATTR, tileDecor);
        }
        this.instanceColor = terrain.instanceColor;
        this.count = terrain.count;
    }

    public override dispose(): void {
        // three 會刪除 dispose 時仍綁在 mesh / geometry 的緩衝；借來的由 TerrainMesh 管。
        this.instanceMatrix = this.ownMatrix;
        this.instanceColor = null;
        this.geometry.deleteAttribute(DECOR_TILE_ATTR);
        this.geometry.dispose();
        super.dispose();
    }
}

export class GroundDecor {
    private readonly material = createMaterial();
    private mesh: GroundDecorMesh | null = null;
    private image: CanvasImageSource | null = null;

    constructor(private readonly source: GroundDecorSource) {}

    /** 圖集載入完成時遞增：TerrainMesh 據此重建 */
    public get revision(): number {
        return this.source.frames.revision;
    }

    public rebuild(biome: TerrainAmbienceBiome): GroundDecorMesh | null {
        this.releaseMesh();
        const built = buildGeometry(biome, this.source.frames);
        if (!built) return null;
        this.image = built.image;
        this.material.color.setScalar(groundDecorGain(biome));
        decorChroma.value = R3D_DECOR_CHROMA[biome] ?? 1;
        this.bindTexture();
        const mesh = new GroundDecorMesh(built.geometry, this.material, 0);
        mesh.name = GROUND_DECOR_NAME;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.renderOrder = R3D_GROUND_DECOR.RENDER_ORDER;
        this.mesh = mesh;
        return mesh;
    }

    /** 目前有沒有網格（地形沒有小物件或圖集還沒好就沒有） */
    public get hasMesh(): boolean {
        return this.mesh !== null;
    }

    /** 拿掉網格（暖機借用結束、地形沒有小物件時） */
    public release(): void {
        this.releaseMesh();
    }

    /** @param tileDecor 每格畫哪一組（TerrainMesh 照 TERRAIN op 順序寫；0＝不畫） */
    public syncFrom(terrain: InstancedMesh, tileDecor: InstancedBufferAttribute): void {
        if (!this.mesh) return;
        this.bindTexture();
        this.mesh.borrow(terrain, tileDecor);
    }

    /** 每幀重借：快取知道還在用；被丟掉或 context 還原後拿到新的那張 */
    private bindTexture(): void {
        if (this.image) this.material.map = this.source.textureOf(this.image);
    }

    private releaseMesh(): void {
        this.mesh?.removeFromParent();
        this.mesh?.dispose();
        this.mesh = null;
        this.image = null;
    }

    public dispose(): void {
        this.releaseMesh();
        this.material.map = null;
        this.material.dispose();
    }
}
