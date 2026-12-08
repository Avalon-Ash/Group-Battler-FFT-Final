// ╔══════════════════════════════════════════════════════════╗
// ║  GroundCover — 地被層：真模型的草、灌木、小石（RenderSpec §15，last-mile 4a）║
// ║  職責：R3D_GROUND_COVER 登記的地形，把每格的小物件（張數與 ║
// ║  高矮取 GroundDecor.groundDecorField）擺成一個 InstancedMesh ║
// ║  的實例，一次繪製畫完。                                    ║
// ║  上游：模型檔 R3D_GROUND_COVER.DIR（bake_ground_cover_glb.py ║
// ║  烘的頂點色 glb）；TerrainMesh 在逐格迴圈裡給每格的格頂位置 ║
// ║  （placeTile），崩塌中的格不給，小物件跟著那一格消失；     ║
// ║  單位腳點借 UnitPools.feet。                               ║
// ║  [ARCH] 幾何是這個地形所有種類合併（每頂點帶 aCoverPropV），║
// ║  每個實例帶自己的種類 aCoverProp，不相同的頂點丟到裁切框外：║
// ║  一個材質、一次繪製，不靠 multi_draw（手機沒有時 BatchedMesh║
// ║  會退成逐個繪製）。                                        ║
// ║  [ARCH] 頂點著色器：風搖（aCoverSway＝高度 × 幅度；石頭 0）、║
// ║  單位腳點附近壓扁（SQUASH）；時間是戰鬥時間（暫停或凍結時 ║
// ║  不動，探針截圖穩定）。                                    ║
// ║  [ARCH] 受影不投影；寫深度、不畫在單位畫過的像素上（模板同 ║
// ║  GroundDecor），所以不會讓單位出現被擋住的剪影。           ║
// ║  renderOrder 在單位之後、剪影之前。                        ║
// ║  [ARCH] 載入與暖機（ADR 0041）：preload() 在開門前要全部模型；║
// ║  幾何位元組記進 LoadLedger（GROUND_COVER_LEDGER_OWNER，常駐）。║
// ║  createWarmupMesh 用一個佔位三角形配同一個材質，模型沒載到 ║
// ║  也編得到；模型缺的地形 isReady 回 false，TerrainMesh 退回  ║
// ║  小物件精靈（那支著色器另外暖過）。                         ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, NotEqualStencilFunc, type MeshStandardMaterial, Quaternion, Vector2, Vector3, type Mesh } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HEX_SIZE } from '../../../../constants';
import { R3D_DECOR_SCATTER, R3D_GROUND_COVER, R3D_STENCIL, R3D_UNIT_POOLS, type R3dCoverProp } from '../../../../constants/render3d';
import type { TerrainAmbienceBiome } from '../../../../types';
import { floatXorHash2 } from '../../../math/hash';
import type { LoadLedger } from '../../loading/LoadLedger';
import { WorldSpace } from '../../WorldSpace';
import { pullTowardLuma } from '../vertexColor';
import { decodeScatterGroup } from './GroundDecor';

export const GROUND_COVER_NAME = 'groundCover';
export const GROUND_COVER_LEDGER_OWNER = 'groundCover';
/** 單位之後（0）、被擋住剪影（R3D_UNIT.XRAY_RENDER_ORDER＝2）之前：單位先寫好模板 */
const COVER_RENDER_ORDER = 1;
const PROP_VERTEX_ATTR = 'aCoverPropV';
const PROP_INSTANCE_ATTR = 'aCoverProp';
const SWAY_ATTR = 'aCoverSway';
/** 兩個種類編號視為相同的容差（float 屬性） */
const PROP_MATCH = 0.5;
/** 實例容量不夠時加倍 */
const INITIAL_CAPACITY = 64;
const TWO_PI = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
const WHITE = new Color(1, 1, 1);
const GLSL_DIGITS = 4;
const glsl = (v: number): string => v.toFixed(GLSL_DIGITS);

/** 有小物件的一格 */
export interface CoverCell { key: number; q: number; r: number; group: number }

/** 一格的一個小物件：格頂之上的局部矩陣與種類 */
interface Item { local: Matrix4; prop: number }

/** 讀 glb：合併所有網格，底在 0、高正規化成 1、水平置中；只留位置、法線與頂點色 */
function normalisedGeometry(gltf: GLTF): BufferGeometry | null {
    gltf.scene.updateMatrixWorld(true);
    const parts: BufferGeometry[] = [];
    gltf.scene.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        // 頂點色 × 材質色：烘過的檔材質是白，Kenney 的檔沒有頂點色、顏色在材質上（glTF 的色已是線性）
        const own = g.getAttribute('color');
        const paint = (mesh.material as MeshStandardMaterial).color ?? WHITE;
        const rgb = new Float32Array(g.getAttribute('position').count * 3);
        for (let v = 0; v < rgb.length / 3; v++) {
            rgb[v * 3] = paint.r * (own?.getX(v) ?? 1);
            rgb[v * 3 + 1] = paint.g * (own?.getY(v) ?? 1);
            rgb[v * 3 + 2] = paint.b * (own?.getZ(v) ?? 1);
        }
        for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
        g.setAttribute('color', new BufferAttribute(rgb, 3));
        g.applyMatrix4(mesh.matrixWorld);
        parts.push(g);
    });
    const merged = parts.length ? mergeGeometries(parts, false) : null;
    for (const g of parts) g.dispose();
    if (!merged) return null;
    merged.computeBoundingBox();
    const box = merged.boundingBox;
    const height = box ? box.max.y - box.min.y : 0;
    if (!box || !(height > 0)) return null;
    merged.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    merged.scale(1 / height, 1 / height, 1 / height);
    merged.computeVertexNormals();
    return merged;
}

/** 這個地形的合併幾何：每個種類照表降彩度、乘色，帶上種類編號與風搖量 */
function biomeGeometry(props: readonly R3dCoverProp[], bases: ReadonlyMap<string, BufferGeometry>): BufferGeometry | null {
    const parts: BufferGeometry[] = [];
    const tint = new Color();
    props.forEach((prop, index) => {
        const base = bases.get(prop.file);
        if (!base) return;
        const g = base.clone();
        const color = g.getAttribute('color');
        const pos = g.getAttribute('position');
        const rgb = new Float32Array(pos.count * 3);
        const sway = new Float32Array(pos.count);
        tint.setHex(prop.tint);
        for (let v = 0; v < pos.count; v++) {
            rgb[v * 3] = color.getX(v);
            rgb[v * 3 + 1] = color.getY(v);
            rgb[v * 3 + 2] = color.getZ(v);
            pullTowardLuma(rgb, v * 3, prop.chroma);
            rgb[v * 3] *= tint.r;
            rgb[v * 3 + 1] *= tint.g;
            rgb[v * 3 + 2] *= tint.b;
            sway[v] = pos.getY(v) * prop.sway;
        }
        g.setAttribute('color', new BufferAttribute(rgb, 3));
        g.setAttribute(SWAY_ATTR, new BufferAttribute(sway, 1));
        g.setAttribute(PROP_VERTEX_ATTR, new BufferAttribute(new Float32Array(pos.count).fill(index), 1));
        parts.push(g);
    });
    const merged = parts.length === props.length ? mergeGeometries(parts, false) : null;
    for (const g of parts) g.dispose();
    return merged;
}

/** 暖機用的佔位幾何：一個三角形，屬性和正式的一樣 */
function placeholderGeometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    g.setAttribute('normal', new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('color', new Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    g.setAttribute(SWAY_ATTR, new Float32BufferAttribute([0, 0, 0], 1));
    g.setAttribute(PROP_VERTEX_ATTR, new Float32BufferAttribute([0, 0, 0], 1));
    return g;
}

function geometryBytes(geometry: BufferGeometry): number {
    let bytes = 0;
    for (const name of Object.keys(geometry.attributes)) bytes += (geometry.attributes[name].array as Float32Array).byteLength;
    return bytes;
}

interface CoverUniforms {
    uCoverTime: { value: number };
    uCoverFeet: { value: Vector2[] };
    uCoverFeetCount: { value: number };
}

function createMaterial(uniforms: CoverUniforms): MeshLambertMaterial {
    const material = new MeshLambertMaterial({
        vertexColors: true,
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
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
attribute float ${PROP_VERTEX_ATTR};
attribute float ${PROP_INSTANCE_ATTR};
attribute float ${SWAY_ATTR};
uniform float uCoverTime;
uniform vec2 uCoverFeet[${R3D_UNIT_POOLS.MAX}];
uniform int uCoverFeetCount;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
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
    float coverPhase = uCoverTime * ${glsl(C.WIND_FREQ)} + dot(coverOrigin, vec2(${glsl(C.WIND_PHASE)}));
    transformed.xz += vec2(${glsl(C.WIND_DIR[0])}, ${glsl(C.WIND_DIR[1])}) * sin(coverPhase) * ${SWAY_ATTR} * coverSquash;`)
            .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_INSTANCING
    if (abs(${PROP_VERTEX_ATTR} - ${PROP_INSTANCE_ATTR}) > ${glsl(PROP_MATCH)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#endif`);
    };
    return material;
}

class CoverMesh extends InstancedMesh<BufferGeometry, MeshLambertMaterial> {
    public readonly propAttr: InstancedBufferAttribute;

    constructor(geometry: BufferGeometry, material: MeshLambertMaterial, capacity: number) {
        super(geometry, material, capacity);
        this.propAttr = new InstancedBufferAttribute(new Float32Array(capacity), 1);
        this.geometry.setAttribute(PROP_INSTANCE_ATTR, this.propAttr);
        this.name = GROUND_COVER_NAME;
        this.frustumCulled = false;
        this.castShadow = false;
        this.receiveShadow = true;
        this.renderOrder = COVER_RENDER_ORDER;
        this.count = 0;
    }
}

export class GroundCover {
    private readonly uniforms: CoverUniforms = {
        uCoverTime: { value: 0 },
        uCoverFeet: { value: Array.from({ length: R3D_UNIT_POOLS.MAX }, () => new Vector2()) },
        uCoverFeetCount: { value: 0 },
    };
    private readonly material = createMaterial(this.uniforms);
    private readonly loader = new GLTFLoader();
    /** 檔名 → 正規化後的幾何（常駐，不跟地形換掉） */
    private readonly bases = new Map<string, BufferGeometry>();
    private readonly failed = new Set<string>();
    private readonly requested = new Map<string, Promise<void>>();
    private ledgerBytes = 0;
    private mesh: CoverMesh | null = null;
    private biome: TerrainAmbienceBiome | null = null;
    /** 格（tileKey）→ 這一格的小物件 */
    private items = new Map<number, Item[]>();
    private drawn = 0;

    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3();
    private readonly origin = new Matrix4();

    constructor(private readonly ledger: LoadLedger | null = null) {}

    /** 開門前要等的載入：表上所有地形的模型 */
    public preload(): Promise<void>[] {
        for (const props of Object.values(R3D_GROUND_COVER.BIOMES)) for (const prop of props ?? []) this.request(prop.file);
        return [...this.requested.values()];
    }

    /** 這個地形有登記、而且模型都到了（沒有就退回小物件精靈） */
    public isReady(biome: TerrainAmbienceBiome): boolean {
        const props = R3D_GROUND_COVER.BIOMES[biome];
        if (!props) return false;
        for (const prop of props) {
            if (!this.bases.has(prop.file)) {
                this.request(prop.file);
                return false;
            }
        }
        return true;
    }

    /**
     * 換地圖、換地形或模型剛到時重建。
     * @param cells groundDecorField(biome, map, true) 的每一格：key＝TerrainMesh 的 tileKey、格座標、群落組號
     */
    public rebuild(biome: TerrainAmbienceBiome, cells: readonly CoverCell[]): CoverMesh | null {
        this.release();
        const props = R3D_GROUND_COVER.BIOMES[biome];
        if (!props || !this.isReady(biome)) return null;
        const geometry = biomeGeometry(props, this.bases);
        if (!geometry) return null;
        this.biome = biome;
        this.items = this.placeItems(biome, props, cells);
        let total = 0;
        for (const list of this.items.values()) total += list.length;
        this.mesh = new CoverMesh(geometry, this.material, Math.max(INITIAL_CAPACITY, total));
        return this.mesh;
    }

    private placeItems(biome: TerrainAmbienceBiome, props: readonly R3dCoverProp[], cells: readonly CoverCell[]): Map<number, Item[]> {
        const C = R3D_GROUND_COVER;
        const low = props.map((p, i) => (p.tall ? -1 : i)).filter((i) => i >= 0);
        const tall = props.map((p, i) => (p.tall ? i : -1)).filter((i) => i >= 0);
        const radius = WorldSpace.groundLength(HEX_SIZE);
        // 第 i 個的大小比例和精靈小物件同一份
        const scatterScales = R3D_DECOR_SCATTER[biome]?.SLOT_SCALES ?? [];
        const out = new Map<number, Item[]>();
        for (const { key, q, r, group } of cells) {
            const decoded = decodeScatterGroup(biome, group);
            if (!decoded) continue;
            const start = Math.floor(floatXorHash2(q, r, C.SPOT_SEED) * C.SPOTS.length);
            const list: Item[] = [];
            for (let i = 0; i < decoded.count; i++) {
                const pool = i === 0 && decoded.tall && tall.length ? tall : low;
                const prop = pool[Math.floor(floatXorHash2(q, r, C.PICK_SEED + i) * pool.length) % pool.length];
                const [sx, sz] = C.SPOTS[(start + i) % C.SPOTS.length];
                const size = WorldSpace.heightLength(props[prop].height) * (scatterScales[i] ?? 1)
                    * (1 + (floatXorHash2(q, r, C.PICK_SEED + C.SPOTS.length + i) * 2 - 1) * C.SIZE_JITTER);
                this.rotation.setFromAxisAngle(UP, floatXorHash2(q, r, C.TURN_SEED + i) * TWO_PI);
                this.position.set(sx * radius, 0, sz * radius);
                this.scale.setScalar(size);
                list.push({ local: new Matrix4().compose(this.position, this.rotation, this.scale), prop });
            }
            if (list.length) out.set(key, list);
        }
        return out;
    }

    /** 每幀開頭：時間與單位腳點 */
    public begin(battleTime: number, feet: Float32Array | null, feetCount: number): void {
        this.uniforms.uCoverTime.value = battleTime;
        const n = feet ? Math.min(feetCount, R3D_UNIT_POOLS.MAX) : 0;
        for (let i = 0; i < n && feet; i++) this.uniforms.uCoverFeet.value[i].set(feet[i * 2], feet[i * 2 + 1]);
        this.uniforms.uCoverFeetCount.value = n;
        this.drawn = 0;
    }

    /** TerrainMesh 逐格呼叫：站著的格才給（崩塌中的格不畫小物件） */
    public placeTile(key: number, top: Vector3): void {
        const mesh = this.mesh;
        const list = mesh ? this.items.get(key) : undefined;
        if (!mesh || !list) return;
        this.origin.makeTranslation(top.x, top.y, top.z);
        for (const item of list) {
            if (this.drawn >= mesh.instanceMatrix.count) return;
            mesh.setMatrixAt(this.drawn, this.matrix.multiplyMatrices(this.origin, item.local));
            mesh.propAttr.setX(this.drawn, item.prop);
            this.drawn++;
        }
    }

    public end(): void {
        const mesh = this.mesh;
        if (!mesh) return;
        mesh.count = this.drawn;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.propAttr.needsUpdate = true;
    }

    public get hasMesh(): boolean {
        return this.mesh !== null;
    }

    public get currentBiome(): TerrainAmbienceBiome | null {
        return this.biome;
    }

    /** 暖機用：佔位三角形、同一個材質、同樣受影不投影的實例。用完由呼叫端拿掉並 dispose 幾何 */
    public createWarmupMesh(): CoverMesh {
        const mesh = new CoverMesh(placeholderGeometry(), this.material, 1);
        mesh.setMatrixAt(0, this.matrix.identity());
        mesh.count = 1;
        return mesh;
    }

    public info(): { models: number; failed: number; drawn: number } {
        return { models: this.bases.size, failed: this.failed.size, drawn: this.mesh ? this.mesh.count : 0 };
    }

    private request(file: string): void {
        if (this.requested.has(file)) return;
        this.requested.set(file, new Promise<void>((resolve) => {
            this.loader.load(
                `${import.meta.env.BASE_URL}${R3D_GROUND_COVER.DIR}${file}`,
                (gltf) => {
                    const g = normalisedGeometry(gltf);
                    if (g) {
                        const bytes = geometryBytes(g);
                        this.ledger?.add(GROUND_COVER_LEDGER_OWNER, bytes);
                        this.ledgerBytes += bytes;
                        this.bases.set(file, g);
                    } else {
                        this.fail(file, 'no geometry');
                    }
                    resolve();
                },
                undefined,
                (err) => {
                    this.fail(file, String(err));
                    resolve();
                },
            );
        }));
    }

    private fail(file: string, why: string): void {
        this.failed.add(file);
        console.warn(`[r3d] ground cover model ${file} failed: ${why}`);
    }

    public release(): void {
        if (this.mesh) {
            this.mesh.removeFromParent();
            this.mesh.geometry.dispose();
            this.mesh.dispose();
            this.mesh = null;
        }
        this.biome = null;
        this.items = new Map();
    }

    public dispose(): void {
        this.release();
        for (const g of this.bases.values()) g.dispose();
        this.bases.clear();
        this.ledger?.remove(GROUND_COVER_LEDGER_OWNER, this.ledgerBytes);
        this.ledgerBytes = 0;
        this.material.dispose();
    }
}
