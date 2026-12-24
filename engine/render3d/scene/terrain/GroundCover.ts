// ╔══════════════════════════════════════════════════════════╗
// ║  GroundCover — 地被層：草、三葉草、蕨、花、菇、卵石           ║
// ║  （RenderSpec §15，last-mile 4a 第三版）                     ║
// ║  職責：R3D_GROUND_COVER.BIOMES 登記的地形，每格在整個六角裡  ║
// ║  撒候選點，世界座標的低頻雜訊決定哪裡是草甸、哪裡露土（成片、║
// ║  跨格線），每種東西一個 InstancedMesh。                      ║
// ║  上游：模型 R3D_GROUND_COVER.MODEL_FILE（tools/assets/       ║
// ║  bake_ground_cover.py 從 Quaternius CC0 烘的 glb，節點名＝   ║
// ║  種類表的 model）與嵌在裡面的圖集（葉卡帶透明度）；可放的格 ║
// ║  取 GroundDecor.groundCoverCells；TerrainMesh 在逐格迴圈裡給 ║
// ║  每格的格頂位置（placeTile），崩塌中的格不給；單位腳點借     ║
// ║  UnitPools.feet；打光設計有接地暗影的步驟（?lightv），       ║
// ║  片段再乘 UnitPools 的 r3dContactShadow（和地面同一塊）。    ║
// ║  [ARCH] 每個實例歸屬它站的那一格（高度一定對）。崖邊（往下落 ║
// ║  差超過 EDGE_DROP_PX 的邊）那一側的點往格心縮。placeTile 回  ║
// ║  這格的草量（0～1），TerrainMesh 拿去把頂面往草色靠、格線淡化。║
// ║  [ARCH] 材質：一張圖集、alphaTest（有 MSAA 時 alpha to       ║
// ║  coverage）、雙面；背面不翻法線（葉卡兩面同受光）。頂點著色器║
// ║  風搖（aCoverSway＝高度 × 幅度）、單位腳點附近壓扁；時間是戰 ║
// ║  鬥時間。片段：aCoverGlow × 底色當自發光（森林全 0）。        ║
// ║  光池：和地形共用同一份光池 uniform（TerrainShading.         ║
// ║  poolUniforms），倍率 uCoverPoolGain（光的氣氛檔位；預設 0＝  ║
// ║  不吃，和改前一樣）；草的法線一律當朝上。                    ║
// ║  [ARCH] 受影不投影；寫深度、不畫在單位畫過的像素上（模板同   ║
// ║  GroundDecor），所以不會讓單位出現被擋住的剪影。             ║
// ║  renderOrder 在單位之後、剪影之前。全部種類共用一個材質。    ║
// ║  [ARCH] 載入與暖機（ADR 0041）：preload() 在開門前要模型與   ║
// ║  嵌在 glb 裡的圖集；圖集到了才掛上 map（暖機在載入之後，編的 ║
// ║  就是正式那支），Render3D 在載入窗內先上傳它（復原時重傳）。 ║
// ║  幾何與圖集位元組記進 LoadLedger。                           ║
// ║  [ARCH] 實例在第一次 begin（知道版面與地圖高度）時一次生成。 ║
// ║  格頂高度與順序都沒變的幀不重傳實例緩衝。                    ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshLambertMaterial, NotEqualStencilFunc, Quaternion, Vector2, Vector3, type Mesh, type MeshStandardMaterial, type Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HEX_SIZE, MAP_GENERATION } from '../../../../constants';
import { R3D_GROUND_COVER, R3D_STENCIL, R3D_UNIT_POOLS, type R3dCoverBiome, type R3dCoverSpecies } from '../../../../constants/render3d';
import type { HexLayout, TerrainAmbienceBiome } from '../../../../types';
import { floatXorHash2 } from '../../../math/hash';
import { computeEdgeDrops } from '../../../renderers/grid/GridCache';
import type { MapConfig } from '../../../utils';
import { assetUrl } from '../../../renderers/assetUrl';
import type { LoadLedger } from '../../loading/LoadLedger';
import { WorldSpace } from '../../WorldSpace';
import { pullTowardLuma } from '../vertexColor';
import type { CoverCellTraits } from './GroundDecor';
import { hexEdges, tileCorners } from './tileCorners';
import { rampHeightAt } from './tileRamp';
import { GLOW_FALL_GLSL, type PoolUniforms } from './TerrainShading';
import { UNIT_CONTACT_SHADOW, UNIT_POOL_CAPPED_GLSL, UNIT_POOL_GLSL } from '../../lighting/UnitPools';
import { FX_POOL_GLSL } from '../../lighting/FxPools';
import { SCORCH_GLSL } from '../../lighting/GroundScorch';
import { isMemoryConstrainedDevice } from '../../../renderers/RenderQuality';

/** 接地暗影的步驟（打光設計 ?lightv，UnitPools）：草和地面吃同一塊腳下暗影（越靠草根越暗）；其餘步驟是空字串，著色器不變 */
const COVER_CONTACT_SHADOW = UNIT_CONTACT_SHADOW ? 'if (uPoolCount > 0) outgoingLight *= 1.0 - r3dContactShadow(vCoverWorld);\n' : '';

const GROUND_COVER_NAME = 'groundCover';
const GROUND_COVER_LEDGER_OWNER = 'groundCover';
/** 單位之後（0）、被擋住剪影（R3D_UNIT.XRAY_RENDER_ORDER＝2）之前：單位先寫好模板 */
const COVER_RENDER_ORDER = 1;
/** 探針：草量過半算草甸格 */
const MEADOW_SHARE_FROM = 0.5;
const SWAY_ATTR = 'aCoverSway';
const COVER_GLOW_ATTR = 'aCoverGlow';
/** 圖集一個像素 4 位元組，加 mipmap 約多三分之一 */
const TEXEL_BYTES = 4;
const MIP_FACTOR = 4 / 3;
const TWO_PI = Math.PI * 2;
const MATRIX_SIZE = 16;
const COLOR_SIZE = 3;
/** 矩陣的平移欄 */
const TX = 12;
const TY = 13;
const TZ = 14;
const EDGE_COUNT = 6;
const UP = new Vector3(0, 1, 0);
const GLSL_DIGITS = 4;
const glsl = (v: number): string => v.toFixed(GLSL_DIGITS);
/** 雜訊第二層的頻率倍數、權重與錯位（讓草甸邊緣不那麼圓） */
const OCTAVE_FREQ = 2.03;
const OCTAVE_WEIGHT = 0.35;
const OCTAVE_SHIFT = 17.3;
/** 每個候選點用的雜湊序列：一格內第 i 個點的第 k 個隨機數 */
/** 每個候選點的第幾個隨機數拿來做什麼 */
const DRAW = { EDGE: 0, U: 1, V: 2, KEEP: 3, PICK: 4, SIZE: 5, TURN: 6, LIGHT: 7 } as const;
const DRAWS_PER_POINT = 8;
const COVER_SEED_STRIDE = 0x100;

/** 地被層可放的一格：key＝TerrainMesh 的 tileKey */
export interface CoverCell extends Omit<CoverCellTraits, 'key'> { key: number }

/** 一個實例：格心為原點的局部矩陣、種類、乘色 */
interface Item { local: Float32Array; species: number; color: Color }

interface CoverUniforms {
    uCoverTime: { value: number };
    uCoverPoolGain: { value: number };
    uCoverFeet: { value: Vector2[] };
    uCoverFeetCount: { value: number };
}

const smoothstep = (a: number, b: number, x: number): number => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

/** 數值雜訊（格點雜湊、平滑內插），0～1 */
function valueNoise(x: number, z: number, seed: number): number {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = floatXorHash2(ix, iz, seed), b = floatXorHash2(ix + 1, iz, seed);
    const c = floatXorHash2(ix, iz + 1, seed), d = floatXorHash2(ix + 1, iz + 1, seed);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** 兩層數值雜訊，波長＝wavelength（場景單位），0～1 */
function patchNoise(x: number, z: number, wavelength: number, seed: number): number {
    const sx = x / wavelength, sz = z / wavelength;
    const n = valueNoise(sx, sz, seed) * (1 - OCTAVE_WEIGHT) + valueNoise(sx * OCTAVE_FREQ + OCTAVE_SHIFT, sz * OCTAVE_FREQ - OCTAVE_SHIFT, seed + 1) * OCTAVE_WEIGHT;
    return n;
}

/** 暖機用的佔位幾何：一個三角形，屬性和正式的一樣 */
function placeholderGeometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    g.setAttribute('normal', new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('color', new Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    g.setAttribute(SWAY_ATTR, new Float32BufferAttribute([0, 0, 0], 1));
    g.setAttribute(COVER_GLOW_ATTR, new Float32BufferAttribute([0, 0, 0], 1));
    return g;
}

/** glb 的一個節點 → 底在 0、高正規化成 1、水平置中；法線往上彎（葉卡和地面同受光） */
function normalisedGeometry(mesh: Mesh): BufferGeometry | null {
    const g = mesh.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    g.computeBoundingBox();
    const box = g.boundingBox;
    const height = box ? box.max.y - box.min.y : 0;
    if (!box || !(height > 0) || !g.getAttribute('uv') || !g.getAttribute('color')) return null;
    g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    g.scale(1 / height, 1 / height, 1 / height);
    const n = g.getAttribute('normal');
    const v = new Vector3();
    for (let i = 0; i < n.count; i++) {
        v.set(n.getX(i), n.getY(i) + R3D_GROUND_COVER.NORMAL_UP, n.getZ(i)).normalize();
        n.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
}

/** 一種東西的幾何：模型 × 這一種的降彩度與乘色、風搖量、發光 */
function speciesGeometry(species: R3dCoverSpecies, base: BufferGeometry): BufferGeometry {
    const g = base.clone();
    const pos = g.getAttribute('position');
    const color = g.getAttribute('color');
    const rgb = new Float32Array(pos.count * 3);
    const sway = new Float32Array(pos.count);
    const tint = new Color(species.tint).multiplyScalar(species.gain ?? 1);
    for (let v = 0; v < pos.count; v++) {
        // 根暗尖亮：正規化後高度 0..1
        const shade = R3D_GROUND_COVER.ROOT_SHADE + (1 - R3D_GROUND_COVER.ROOT_SHADE) * Math.min(1, Math.max(0, pos.getY(v)));
        rgb[v * 3] = color.getX(v);
        rgb[v * 3 + 1] = color.getY(v);
        rgb[v * 3 + 2] = color.getZ(v);
        pullTowardLuma(rgb, v * 3, species.chroma);
        rgb[v * 3] *= tint.r * shade;
        rgb[v * 3 + 1] *= tint.g * shade;
        rgb[v * 3 + 2] *= tint.b * shade;
        sway[v] = Math.max(0, pos.getY(v)) * species.sway * R3D_GROUND_COVER.WIND_GAIN;
    }
    g.setAttribute('color', new BufferAttribute(rgb, 3));
    g.setAttribute(SWAY_ATTR, new Float32BufferAttribute(sway, 1));
    g.setAttribute(COVER_GLOW_ATTR, new Float32BufferAttribute(new Float32Array(pos.count).fill(species.glow ?? 0), 1));
    return g;
}

function geometryBytes(geometry: BufferGeometry): number {
    let bytes = 0;
    for (const name of Object.keys(geometry.attributes)) bytes += (geometry.attributes[name].array as Float32Array).byteLength;
    return bytes;
}

function createMaterial(uniforms: CoverUniforms, pools: PoolUniforms | null): MeshLambertMaterial {
    const material = new MeshLambertMaterial({
        vertexColors: true,
        alphaTest: R3D_GROUND_COVER.ALPHA_TEST,
        side: DoubleSide,
        stencilWrite: true,
        stencilWriteMask: 0,
        stencilFunc: NotEqualStencilFunc,
        stencilFuncMask: R3D_STENCIL.UNIT,
        stencilRef: R3D_STENCIL.UNIT,
    });
    const C = R3D_GROUND_COVER;
    const squashIn = WorldSpace.groundLength(C.SQUASH_RADIUS * HEX_SIZE);
    const squashOut = squashIn + WorldSpace.groundLength(C.SQUASH_SOFT * HEX_SIZE);
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms, pools);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
attribute float ${SWAY_ATTR};
attribute float ${COVER_GLOW_ATTR};
varying float vCoverGlow;
varying float vCoverDim;
varying vec3 vCoverWorld;
uniform float uCoverTime;
uniform vec2 uCoverFeet[${R3D_UNIT_POOLS.MAX}];
uniform int uCoverFeetCount;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
    vCoverGlow = ${COVER_GLOW_ATTR};
#ifdef USE_INSTANCING
    vec2 coverOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
#else
    vec2 coverOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
#endif
    float coverSquash = 1.0;
    for (int i = 0; i < ${R3D_UNIT_POOLS.MAX}; i++) {
        if (i >= uCoverFeetCount) break;
        float d = distance(coverOrigin, uCoverFeet[i]);
        coverSquash = min(coverSquash, mix(${glsl(C.SQUASH)}, 1.0, smoothstep(${glsl(squashIn)}, ${glsl(squashOut)}, d)));
    }
    transformed.y *= coverSquash;
    vCoverDim = mix(${glsl(C.UNDER_UNIT_DIM)}, 1.0, (coverSquash - ${glsl(C.SQUASH)}) / ${glsl(1 - C.SQUASH)});
    float coverPhase = uCoverTime * ${glsl(C.WIND_FREQ)} + dot(coverOrigin, vec2(${glsl(C.WIND_PHASE)}));
    transformed.xz += vec2(${glsl(C.WIND_DIR[0])}, ${glsl(C.WIND_DIR[1])}) * sin(coverPhase) * ${SWAY_ATTR} * coverSquash;
#ifdef USE_INSTANCING
    vCoverWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
    vCoverWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
varying float vCoverGlow;
varying float vCoverDim;
varying vec3 vCoverWorld;
uniform float uCoverPoolGain;
${UNIT_POOL_GLSL}${UNIT_POOL_CAPPED_GLSL}${FX_POOL_GLSL}${GLOW_FALL_GLSL}${pools ? SCORCH_GLSL : ''}`)
            .replace('#include <envmap_fragment>', `if (uCoverPoolGain > 0.0) {
    outgoingLight += diffuseColor.rgb * (r3dUnitPoolsCapped(vCoverWorld, vec3(0.0, 1.0, 0.0)) + r3dFxPools(vCoverWorld, vec3(0.0, 1.0, 0.0))) * uCoverPoolGain;
}
${COVER_CONTACT_SHADOW}#include <envmap_fragment>`)
            .replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb *= vCoverDim;${pools ? `
    if (uScorchCount > 0) diffuseColor.rgb *= r3dScorchMul(vCoverWorld);` : ''}`)
            .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
    normal = normalize(vNormal);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance += diffuseColor.rgb * vCoverGlow * r3dGlowFall(vCoverWorld);`);
    };
    return material;
}

class CoverMesh extends InstancedMesh<BufferGeometry, MeshLambertMaterial> {
    constructor(geometry: BufferGeometry, material: MeshLambertMaterial, capacity: number) {
        super(geometry, material, capacity);
        this.name = GROUND_COVER_NAME;
        this.frustumCulled = false;
        this.castShadow = false;
        this.receiveShadow = true;
        this.renderOrder = COVER_RENDER_ORDER;
        // 先配好 instanceColor：USE_INSTANCING_COLOR 的變體和暖機時編的同一支
        this.setColorAt(0, new Color(1, 1, 1));
        this.count = 0;
    }
}

export class GroundCover {
    private readonly uniforms: CoverUniforms = {
        uCoverTime: { value: 0 },
        uCoverFeet: { value: Array.from({ length: R3D_UNIT_POOLS.MAX }, () => new Vector2()) },
        uCoverFeetCount: { value: 0 },
        uCoverPoolGain: { value: 0 },
    };
    private readonly material: MeshLambertMaterial;
    private readonly loader = new GLTFLoader();
    /** 模型（節點名 → 正規化後的幾何，常駐）與圖集到了沒 */
    private readonly bases = new Map<string, BufferGeometry>();
    private loads: Promise<void>[] | null = null;
    private assetBytes = 0;
    private ledgerBytes = 0;
    private group: Group | null = null;
    private meshes: CoverMesh[] = [];
    private config: R3dCoverBiome | null = null;
    private cells: readonly CoverCell[] = [];
    private heightPx: ((q: number, r: number) => number | undefined) | null = null;
    /** 生成實例時的版面（換版面重生） */
    private layout: HexLayout | null = null;
    /** 格（tileKey）→ 這一格的實例、格頂壓暗倍率 */
    private items = new Map<number, Item[]>();
    private shades = new Map<number, number>();
    private drawn: number[] = [];
    /** 上一幀每格的格頂 Y 與各種類的起始位置；有變才重寫那一格、才重傳 */
    private lastTile = new Map<number, { y: number; slots: number[] }>();
    private forceWrite = true;
    private written = false;

    /** 記憶體受限裝置的候選點間隔（數量減半；RenderQuality 的同一個判斷） */
    private readonly stride = isMemoryConstrainedDevice() ? R3D_GROUND_COVER.CONSTRAINED_STRIDE : 1;
    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3();

    /**
     * @param pools 地形的光池 uniform（共用同一份）；null＝不接光池
     * @param poolGain 吃光池的倍率（R3dLightMood.COVER_POOLS；0＝不吃）
     */
    constructor(private readonly ledger: LoadLedger | null = null, pools: PoolUniforms | null = null, poolGain = 0) {
        this.uniforms.uCoverPoolGain.value = pools ? poolGain : 0;
        // 圖集嵌在 glb 裡（材質 0 的底色貼圖），載入後才掛上 map；暖機在開門前、載入之後，編到的就是最終的程式
        this.material = createMaterial(this.uniforms, pools);
    }

    /** 圖集貼圖（載入後才有）：Render3D 在載入窗內先上傳，開門後不算穩態上傳 */
    public get atlasTexture(): Texture | null {
        return this.material.map;
    }

    /** 開門前要等的載入：模型與嵌在裡面的圖集（只要一次） */
    public preload(): Promise<void>[] {
        if (this.loads) return this.loads;
        const models = new Promise<void>((resolve) => {
            this.loader.load(
                assetUrl(R3D_GROUND_COVER.DIR + R3D_GROUND_COVER.MODEL_FILE),
                (gltf) => {
                    gltf.scene.traverse((o) => {
                        const mesh = o as Mesh;
                        if (!mesh.isMesh) return;
                        const source = mesh.material as MeshStandardMaterial;
                        if (source.map && !this.material.map) {
                            this.material.map = source.map;
                            this.material.needsUpdate = true;
                            const image = source.map.image as { width?: number; height?: number };
                            this.addAssetBytes((image.width ?? 0) * (image.height ?? 0) * TEXEL_BYTES * MIP_FACTOR);
                        }
                        source.dispose();
                        const g = normalisedGeometry(mesh);
                        mesh.geometry.dispose();
                        if (!g) return;
                        this.bases.set(mesh.name, g);
                        this.addAssetBytes(geometryBytes(g));
                    });
                    resolve();
                },
                undefined,
                () => { this.fail(R3D_GROUND_COVER.MODEL_FILE); resolve(); },
            );
        });
        this.loads = [models];
        return this.loads;
    }

    /** 這個地形有登記、模型與圖集都到了（沒有就退回小物件精靈） */
    public isReady(biome: TerrainAmbienceBiome): boolean {
        const config = R3D_GROUND_COVER.BIOMES[biome];
        if (!config) return false;
        return this.material.map !== null && config.species.every((s) => this.bases.has(s.model));
    }

    private fail(file: string): void {
        console.warn(`[r3d] ground cover asset ${file} failed`);
    }

    private addAssetBytes(bytes: number): void {
        this.assetBytes += bytes;
        this.ledger?.add(GROUND_COVER_LEDGER_OWNER, bytes);
    }

    /** 草甸格頂面要乘的色（線性；按草量從白內插過去），沒有地被層的地形是白 */
    public get groundTint(): Color {
        return this.tintColor;
    }

    private readonly tintColor = new Color(1, 1, 1);

    /**
     * 換地圖或換地形時重建：幾何先建好，實例等第一次 begin（知道版面）才生成。
     * @param heightPx 格的地形高度（世界像素；不在地圖上回 undefined），算崖邊用
     */
    public rebuild(biome: TerrainAmbienceBiome, cells: readonly CoverCell[], heightPx: (q: number, r: number) => number | undefined): Group | null {
        this.release();
        const config = R3D_GROUND_COVER.BIOMES[biome];
        if (!config) return null;
        this.config = config;
        this.tintColor.setRGB(config.GROUND_TINT[0], config.GROUND_TINT[1], config.GROUND_TINT[2]);
        this.cells = cells;
        this.heightPx = heightPx;
        this.group = new Group();
        this.group.name = GROUND_COVER_NAME;
        return this.group;
    }

    /** 每幀開頭：時間與單位腳點；第一次（或換版面）生成實例 */
    public begin(battleTime: number, feet: Float32Array | null, feetCount: number, mapConfig: MapConfig): void {
        this.uniforms.uCoverTime.value = battleTime;
        const n = feet ? Math.min(feetCount, R3D_UNIT_POOLS.MAX) : 0;
        for (let i = 0; i < n && feet; i++) this.uniforms.uCoverFeet.value[i].set(feet[i * 2], feet[i * 2 + 1]);
        this.uniforms.uCoverFeetCount.value = n;
        if (this.group && this.config && this.layout !== mapConfig.layout) this.generate(this.config, mapConfig);
        this.drawn.fill(0);
    }

    private generate(config: R3dCoverBiome, mapConfig: MapConfig): void {
        this.clearMeshes();
        this.layout = mapConfig.layout;
        const C = R3D_GROUND_COVER;
        const corners = tileCorners(mapConfig.layout);
        const radius = WorldSpace.groundLength(HEX_SIZE);
        const patch = config.PATCH * radius;
        const clusterPatch = C.CLUSTER_PATCH * radius;
        const edgeDrop = C.EDGE_DROP_PX;
        const drops = new Float32Array(EDGE_COUNT);
        const rise = new Float32Array(EDGE_COUNT);
        const edges = hexEdges(corners);
        const center = new Vector3();
        const counts = new Array<number>(config.species.length).fill(0);
        const weights = new Array<number>(config.species.length).fill(0);
        this.items = new Map();
        this.shades = new Map();
        for (const cell of this.cells) {
            const h = this.heightPx?.(cell.q, cell.r) ?? 0;
            computeEdgeDrops(cell.q, cell.r, h, mapConfig.layout, (q, r) => this.heightPx?.(q, r), drops, edgeDrop + 1);
            for (let e = 0; e < EDGE_COUNT; e++) rise[e] = WorldSpace.heightLength(drops[e]);
            const g = WorldSpace.groundOfHex(cell.q, cell.r, mapConfig);
            WorldSpace.fromUnprojected(g.x, g.y, 0, center);
            const inCenter = cell.ring < MAP_GENERATION.CLEAR_CENTER_RADIUS;
            const nearObstacle = cell.obstacles > 0;
            const outer = cell.ring >= C.OUTER_RING || cell.cliffFoot || nearObstacle;
            // 露土集中在崖腳、路邊、中心；樹腳長滿
            const bias = Math.min(cell.obstacles, C.OBSTACLE_CAP) * (config.OBSTACLE_MEADOW ?? C.OBSTACLE_MEADOW)
                - (cell.cliffFoot ? C.BARE_CLIFF : 0) - (cell.road ? C.BARE_ROAD : 0) - (inCenter ? C.BARE_CENTER : 0);
            const list: Item[] = [];
            const edgeCell = cell.cliffFoot || nearObstacle;
            let edgeUsed = false;
            const centerKeep = inCenter ? config.CENTER_KEEP ?? 1 : 1;
            for (let i = 0; i < C.CANDIDATES; i += this.stride) {
                const rnd = (k: number): number => floatXorHash2(cell.q * C.CANDIDATES + i, cell.r * DRAWS_PER_POINT + k, config.SEED);
                // 均勻落在六角裡：挑一個扇形三角，再取重心座標
                const edge = Math.floor(rnd(DRAW.EDGE) * EDGE_COUNT) % EDGE_COUNT;
                let u = rnd(DRAW.U), v = rnd(DRAW.V);
                if (u + v > 1) { u = 1 - u; v = 1 - v; }
                const a = corners[edge], b = corners[(edge + 1) % EDGE_COUNT];
                const inset = drops[edge] > edgeDrop ? C.EDGE_INSET : 1;
                const lx = (a.x * u + b.x * v) * inset, lz = (a.z * u + b.z * v) * inset;
                const wx = center.x + lx, wz = center.z + lz;
                const meadow = smoothstep(config.MEADOW - config.SOFT, config.MEADOW + config.SOFT, patchNoise(wx, wz, patch, config.SEED) + bias);
                if (rnd(DRAW.KEEP) >= (config.BARE_KEEP + (1 - config.BARE_KEEP) * meadow) * centerKeep) continue;
                // 選種類：中央只長 center 的；外圈以外的 outer 種類換成 fallback；成簇的乘另一層雜訊
                let total = 0;
                weights.fill(0);
                config.species.forEach((s, k) => {
                    if (inCenter && !s.center) return;
                    if (s.edgeOnly && (!edgeCell || edgeUsed)) return;
                    let w = s.weight * (s.outer && nearObstacle ? C.OBSTACLE_TALL_GAIN : 1) * (cell.ring < C.OUTER_RING ? s.inner ?? 1 : 1);
                    if (s.cluster !== undefined) w *= C.CLUSTER_FLOOR + (C.CLUSTER_GAIN - C.CLUSTER_FLOOR) * smoothstep(C.CLUSTER_EDGE[0], C.CLUSTER_EDGE[1], patchNoise(wx, wz, s.clusterPatch !== undefined ? s.clusterPatch * radius : clusterPatch, s.cluster));
                    const target = s.outer && !outer ? config.fallback : k;
                    weights[target] += w;
                    total += w;
                });
                if (total <= 0) continue;
                let pick = rnd(DRAW.PICK) * total;
                let species = 0;
                while (species < weights.length - 1 && pick >= weights[species]) pick -= weights[species++];
                const s = config.species[species];
                if (s.edgeOnly) edgeUsed = true;
                const size = WorldSpace.heightLength(s.height) * (C.SCALE_MIN + (C.SCALE_MAX - C.SCALE_MIN) * rnd(DRAW.SIZE)) * (inCenter ? C.CENTER_SCALE : 1);
                const turn = rnd(DRAW.TURN);
                this.rotation.setFromAxisAngle(UP, s.face ? 0 : turn * TWO_PI);
                // 坡上的草站在坡面上（tileRamp；和著色器同一個公式）
                this.position.set(lx, rampHeightAt(lx, lz, edges, rise), lz);
                this.scale.set(size * (s.widen ?? 1) * (s.face && turn < 0.5 ? -1 : 1), size, size * (s.widen ?? 1));
                const local = new Float32Array(MATRIX_SIZE);
                this.matrix.compose(this.position, this.rotation, this.scale).toArray(local);
                // 色抖動：明度 ±LIGHT_JITTER，冷暖 ±HUE_JITTER（紅藍反向）
                const light = 1 + (rnd(DRAW.LIGHT) * 2 - 1) * C.LIGHT_JITTER;
                const warm = (floatXorHash2(cell.q * C.CANDIDATES + i, cell.r, config.SEED + COVER_SEED_STRIDE) * 2 - 1) * C.HUE_JITTER;
                list.push({ local, species, color: new Color(light * (1 + warm), light, light * (1 - warm)) });
                counts[species]++;
            }
            if (list.length) this.items.set(cell.key, list);
            this.shades.set(cell.key, (list.length * this.stride) / C.CANDIDATES);
        }
        let bytes = 0;
        this.meshes = config.species.map((s, k) => {
            const base = this.bases.get(s.model);
            const geometry = base ? speciesGeometry(s, base) : placeholderGeometry();
            bytes += geometryBytes(geometry);
            const mesh = new CoverMesh(geometry, this.material, Math.max(1, counts[k]));
            this.group?.add(mesh);
            return mesh;
        });
        this.ledger?.add(GROUND_COVER_LEDGER_OWNER, bytes);
        this.ledgerBytes = bytes;
        this.drawn = new Array<number>(this.meshes.length).fill(0);
        this.lastTile.clear();
        this.forceWrite = true;
    }

    /**
     * TerrainMesh 逐格呼叫：站著的格才給（崩塌中的格不畫）。
     * @returns 這格的草量（留下的點 ÷ 候選數，0～1）：TerrainMesh 把頂面往草色靠、格線淡化
     */
    public placeTile(key: number, top: Vector3): number {
        const list = this.meshes.length ? this.items.get(key) : undefined;
        if (!list) return 0;
        let last = this.lastTile.get(key);
        let changed = this.forceWrite || !last || last.y !== top.y;
        if (!last) {
            last = { y: top.y, slots: [...this.drawn] };
            this.lastTile.set(key, last);
        }
        for (let k = 0; k < this.drawn.length; k++) if (last.slots[k] !== this.drawn[k]) changed = true;
        if (changed) {
            last.y = top.y;
            for (let k = 0; k < this.drawn.length; k++) last.slots[k] = this.drawn[k];
            this.written = true;
        }
        for (const item of list) {
            const mesh = this.meshes[item.species];
            const at = this.drawn[item.species];
            if (at >= mesh.instanceMatrix.count) continue;
            if (changed) {
                const m = mesh.instanceMatrix.array as Float32Array;
                m.set(item.local, at * MATRIX_SIZE);
                m[at * MATRIX_SIZE + TX] += top.x;
                m[at * MATRIX_SIZE + TY] += top.y;
                m[at * MATRIX_SIZE + TZ] += top.z;
                const c = mesh.instanceColor?.array as Float32Array | undefined;
                c?.set([item.color.r, item.color.g, item.color.b], at * COLOR_SIZE);
            }
            this.drawn[item.species] = at + 1;
        }
        return this.shades.get(key) ?? 0;
    }

    public end(): void {
        let upload = this.written;
        this.meshes.forEach((mesh, k) => {
            if (mesh.count !== this.drawn[k]) upload = true;
            mesh.count = this.drawn[k];
        });
        if (upload) {
            for (const mesh of this.meshes) {
                mesh.instanceMatrix.clearUpdateRanges();
                mesh.instanceMatrix.addUpdateRange(0, mesh.count * MATRIX_SIZE);
                mesh.instanceMatrix.needsUpdate = true;
                if (mesh.instanceColor) {
                    mesh.instanceColor.clearUpdateRanges();
                    mesh.instanceColor.addUpdateRange(0, mesh.count * COLOR_SIZE);
                    mesh.instanceColor.needsUpdate = true;
                }
            }
        }
        this.written = false;
        this.forceWrite = false;
    }

    public get hasMesh(): boolean {
        return this.group !== null;
    }

    /** 暖機用：佔位三角形、同一個材質、同樣受影不投影的實例。用完由呼叫端拿掉並 dispose 幾何 */
    public createWarmupMesh(): CoverMesh {
        const mesh = new CoverMesh(placeholderGeometry(), this.material, 1);
        mesh.setMatrixAt(0, this.matrix.identity());
        mesh.count = 1;
        return mesh;
    }

    /** 每種的實例數與總數（探針與對照板用） */
    public info(): { drawn: number; bySpecies: Record<string, number>; cells: number; meadowShare: number } {
        const bySpecies: Record<string, number> = {};
        this.meshes.forEach((m, k) => {
            const shape = this.config?.species[k].model ?? String(k);
            bySpecies[shape] = (bySpecies[shape] ?? 0) + m.count;
        });
        // 草甸格（草量過半）占可放格的比例
        let meadow = 0;
        for (const shade of this.shades.values()) if (shade >= MEADOW_SHARE_FROM) meadow++;
        return { drawn: this.meshes.reduce((n, m) => n + m.count, 0), bySpecies, cells: this.items.size, meadowShare: this.shades.size ? meadow / this.shades.size : 0 };
    }

    private clearMeshes(): void {
        for (const mesh of this.meshes) {
            mesh.removeFromParent();
            mesh.geometry.dispose();
            mesh.dispose();
        }
        this.meshes = [];
        this.ledger?.remove(GROUND_COVER_LEDGER_OWNER, this.ledgerBytes);
        this.ledgerBytes = 0;
    }

    public release(): void {
        this.clearMeshes();
        this.group?.removeFromParent();
        this.group = null;
        this.config = null;
        this.layout = null;
        this.items = new Map();
        this.shades = new Map();
        this.lastTile.clear();
    }

    public dispose(): void {
        this.release();
        for (const g of this.bases.values()) g.dispose();
        this.bases.clear();
        this.ledger?.remove(GROUND_COVER_LEDGER_OWNER, this.assetBytes);
        this.assetBytes = 0;
        this.material.map?.dispose();
        this.material.dispose();
    }
}
