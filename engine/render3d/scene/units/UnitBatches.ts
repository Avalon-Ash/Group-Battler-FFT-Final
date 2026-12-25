// ╔══════════════════════════════════════════════════════════╗
// ║  UnitBatches — 單位合批（ADR 0043）                        ║
// ║  職責：同一個模型的不透明單位，本體、陰影、剪影各用一次    ║
// ║        實例化繪製畫完。骨頭矩陣照舊由 UnitLayer 的骨架算， ║
// ║        全部寫進一張浮點資料貼圖，頂點著色器自己蒙皮。      ║
// ║  上游：UnitLayer.forEachBatchable（這一幀可以合批的單位）。║
// ║        由 Render3D 掛在 scene.onBeforeRender：three 更新完  ║
// ║        世界矩陣、還沒收集要畫的物件，骨頭的矩陣這時才是新的。║
// ║  [ARCH] 合批的單位自己的網格移出相機的 layer（不 visible＝  ║
// ║  false：剪影的 visible 仍由 UnitLayer 決定）；淡出中的（透  ║
// ║  明）、沒併成一個網格的單位照舊逐隻畫，先後不變。          ║
// ║  [ARCH] 著色器取代失敗就丟例外：退回 three 預設等於沒有蒙  ║
// ║  皮，單位會攤成綁定姿勢。蒙皮的數學同 three 的 skinning     ║
// ║  chunk（attached 模式，bindMatrixInverse 和 modelMatrix     ║
// ║  相消，所以直接得到世界座標）。                            ║
// ║  [ARCH] 每隻的差異是實例屬性：骨頭起點、最低受光加閃白、   ║
// ║  換色的目標色相（UnitMaterial）、剪影色。每幀不配置（容量不夠才長大）。                    ║
// ╚══════════════════════════════════════════════════════════╝

import {
    Color,
    DataTexture,
    DynamicDrawUsage,
    FloatType,
    Group,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    Mesh,
    MeshBasicMaterial,
    MeshDepthMaterial,
    NearestFilter,
    RGBAFormat,
    type BufferGeometry,
    type Material,
    type MeshToonMaterial,
    type Matrix4,
    type SkinnedMesh,
    type WebGLProgramParametersWithUniforms,
} from 'three';
import { R3D_UNIT } from '../../../../constants/render3d';
import { cloneUnitMaterial } from './UnitMaterial';
import { shareDetail } from './UnitLod';
import type { UnitPrototype } from './UnitModelSource';
import { createXrayMaterial } from './UnitXray';
import { uploadIfChanged } from '../instanceUpload';

/** 一隻可以合批的單位（UnitLayer 每幀給；物件重用，不要留著） */
export interface UnitBatchItem {
    prototype: UnitPrototype;
    mesh: SkinnedMesh;
    xray: Mesh;
    /** 這一幀能不能合批（不透明） */
    opaque: boolean;
    /** 最低受光加受擊閃白（＝原本的 emissiveIntensity） */
    light: number;
    /** 換色的目標色相（UNIT_NO_HUE＝不換） */
    hue: number;
    xrayOn: boolean;
    xrayColor: Color;
}

export interface UnitBatchSource {
    forEachBatchable(visit: (item: UnitBatchItem) => void): void;
}

const FLOATS_PER_MATRIX = 16;
const TEXELS_PER_MATRIX = 4;
const FLOATS_PER_TEXEL = 4;
/** 資料貼圖一列放幾個骨頭矩陣 */
const MATRICES_PER_ROW = 64;
const TEX_WIDTH = MATRICES_PER_ROW * TEXELS_PER_MATRIX;
/** aUnit：骨頭起點、受光、換色的色相 */
const UNIT_ATTR_SIZE = 3;
const COLOR_ATTR_SIZE = 3;
const WHITE_CSS = '#ffffff';

const SKIN_PARS = `
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec3 aUnit;
attribute vec3 aTint;
uniform highp sampler2D uUnitBones;
uniform mat4 uUnitBind;
varying float vUnitLight;
varying float vUnitHue;
varying vec3 vUnitTint;
mat4 unitBone( const in float i ) {
    int m = int( aUnit.x ) + int( i );
    ivec2 p = ivec2( ( m % ${MATRICES_PER_ROW} ) * ${TEXELS_PER_MATRIX}, m / ${MATRICES_PER_ROW} );
    return mat4( texelFetch( uUnitBones, p, 0 ), texelFetch( uUnitBones, p + ivec2( 1, 0 ), 0 ), texelFetch( uUnitBones, p + ivec2( 2, 0 ), 0 ), texelFetch( uUnitBones, p + ivec2( 3, 0 ), 0 ) );
}
mat4 unitSkin() {
    return ( skinWeight.x * unitBone( skinIndex.x ) + skinWeight.y * unitBone( skinIndex.y ) + skinWeight.z * unitBone( skinIndex.z ) + skinWeight.w * unitBone( skinIndex.w ) ) * uUnitBind;
}
`;
const SKIN_NORMAL = `
mat4 unitSkinMatrix = unitSkin();
objectNormal = ( unitSkinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
`;
const SKIN_POSITION = `
vUnitLight = aUnit.y;
vUnitHue = aUnit.z;
vUnitTint = aTint;
`;

const PARS_TARGET = '#include <skinning_pars_vertex>';
const NORMAL_TARGET = '#include <skinnormal_vertex>';
const POSITION_TARGET = '#include <skinning_vertex>';
const EMISSIVE_TARGET = 'vec3 totalEmissiveRadiance = emissive;';
const TINT_TARGET = 'vec4 diffuseColor = vec4( diffuse, opacity );';

function replaceOrThrow(source: string, target: string, next: string): string {
    if (!source.includes(target)) throw new Error(`[UnitBatches] three shader changed, not found: ${target}`);
    return source.replace(target, next);
}

type Patch = (shader: WebGLProgramParametersWithUniforms) => void;

/** 把蒙皮加進一個 three 內建材質；withNormal＝這個著色器有法線（卡通材質） */
function patchSkinning(uniforms: BatchUniforms, withNormal: boolean, extra: Patch): Patch {
    return (shader) => {
        shader.uniforms.uUnitBones = uniforms.bones;
        shader.uniforms.uUnitBind = uniforms.bind;
        let v = replaceOrThrow(shader.vertexShader, PARS_TARGET, SKIN_PARS);
        if (withNormal) v = replaceOrThrow(v, NORMAL_TARGET, SKIN_NORMAL);
        const matrix = withNormal ? 'unitSkinMatrix' : 'unitSkin()';
        shader.vertexShader = replaceOrThrow(v, POSITION_TARGET, `transformed = ( ${matrix} * vec4( transformed, 1.0 ) ).xyz;${SKIN_POSITION}`);
        extra(shader);
    };
}

interface BatchUniforms {
    bones: { value: DataTexture };
    bind: { value: Matrix4 };
}

/** 一批的實例資料：共用原型的頂點屬性，自己的實例屬性 */
class InstanceSet {
    public readonly geometry = new InstancedBufferGeometry();
    public count = 0;
    /** 暖機中：場上還沒有單位也留一個實例，不然 three 直接不畫、驅動程式沒準備到（ADR 0067） */
    public warm = false;
    private capacity = 0;
    private unit = new InstancedBufferAttribute(new Float32Array(0), UNIT_ATTR_SIZE);
    private tint = new InstancedBufferAttribute(new Float32Array(0), COLOR_ATTR_SIZE);

    constructor(source: BufferGeometry) {
        this.geometry.setIndex(source.getIndex());
        for (const [name, attr] of Object.entries(source.attributes)) this.geometry.setAttribute(name, attr);
        shareDetail(this.geometry, source);
        this.grow(R3D_UNIT.BATCH_CAPACITY_STEP);
        this.geometry.instanceCount = 0;
    }

    public push(boneBase: number, light: number, hue: number, tint: Color): void {
        if (this.count === this.capacity) this.grow(this.capacity + R3D_UNIT.BATCH_CAPACITY_STEP);
        this.unit.setXYZ(this.count, boneBase, light, hue);
        this.tint.setXYZ(this.count, tint.r, tint.g, tint.b);
        this.count++;
    }

    public flush(): void {
        this.geometry.instanceCount = this.warm ? Math.max(1, this.count) : this.count;
        uploadIfChanged(this.unit, this.count);
        uploadIfChanged(this.tint, this.count);
    }

    private grow(next: number): void {
        const unit = new InstancedBufferAttribute(new Float32Array(next * UNIT_ATTR_SIZE), UNIT_ATTR_SIZE).setUsage(DynamicDrawUsage);
        const tint = new InstancedBufferAttribute(new Float32Array(next * COLOR_ATTR_SIZE), COLOR_ATTR_SIZE).setUsage(DynamicDrawUsage);
        unit.array.set(this.unit.array);
        tint.array.set(this.tint.array);
        // 不呼叫 geometry.dispose：頂點屬性和原型共用，會把別人正在用的緩衝也刪掉；換下來的小緩衝隨物件回收
        this.unit = unit as InstancedBufferAttribute;
        this.tint = tint as InstancedBufferAttribute;
        this.geometry.setAttribute('aUnit', this.unit);
        this.geometry.setAttribute('aTint', this.tint);
        this.capacity = next;
        // three 快取的實例數上限跟著屬性走，換屬性要清掉
        (this.geometry as { _maxInstanceCount?: number })._maxInstanceCount = undefined;
    }
}

interface Batch {
    readonly body: InstanceSet;
    readonly xray: InstanceSet;
    readonly bodyMesh: Mesh;
    readonly xrayMesh: Mesh;
    readonly materials: Material[];
}

function createBatch(proto: UnitPrototype, source: SkinnedMesh, bones: { value: DataTexture }): Batch {
    const uniforms: BatchUniforms = { bones, bind: { value: source.bindMatrix } };
    const bodyMaterial: MeshToonMaterial = cloneUnitMaterial(proto.material);
    const shade = bodyMaterial.onBeforeCompile;
    const shadeKey = bodyMaterial.customProgramCacheKey();
    bodyMaterial.emissiveIntensity = 1;
    bodyMaterial.defines = { ...bodyMaterial.defines, UNIT_HUE_VARYING: '' };
    bodyMaterial.onBeforeCompile = (shader, renderer) => {
        shade.call(bodyMaterial, shader, renderer);
        patchSkinning(uniforms, true, (s) => {
            s.fragmentShader = `varying float vUnitLight;\n${replaceOrThrow(s.fragmentShader, EMISSIVE_TARGET, 'vec3 totalEmissiveRadiance = emissive * vUnitLight;')}`;
        })(shader);
    };
    bodyMaterial.customProgramCacheKey = () => `${shadeKey}-batch`;

    const depth = new MeshDepthMaterial();
    depth.onBeforeCompile = patchSkinning(uniforms, false, () => { /* 深度不用別的 */ });
    depth.customProgramCacheKey = () => 'unit-depth-batch';

    const xrayMaterial: MeshBasicMaterial = createXrayMaterial(WHITE_CSS);
    xrayMaterial.onBeforeCompile = patchSkinning(uniforms, false, (s) => {
        s.fragmentShader = `varying vec3 vUnitTint;\n${replaceOrThrow(s.fragmentShader, TINT_TARGET, 'vec4 diffuseColor = vec4( vUnitTint, opacity );')}`;
    });
    xrayMaterial.customProgramCacheKey = () => 'unit-xray-batch';

    const body = new InstanceSet(source.geometry);
    const xray = new InstanceSet(source.geometry);
    const bodyMesh = new Mesh(body.geometry, bodyMaterial);
    bodyMesh.customDepthMaterial = depth;
    bodyMesh.castShadow = bodyMesh.receiveShadow = true;
    proto.detail?.castWithShadowLevel(bodyMesh);
    const xrayMesh = new Mesh(xray.geometry, xrayMaterial);
    xrayMesh.renderOrder = R3D_UNIT.XRAY_RENDER_ORDER;
    for (const mesh of [bodyMesh, xrayMesh]) {
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
    }
    return { body, xray, bodyMesh, xrayMesh, materials: [bodyMaterial, depth, xrayMaterial] };
}

function skinnedOf(proto: UnitPrototype): SkinnedMesh | null {
    let found: SkinnedMesh | null = null;
    proto.root.traverse((o) => {
        const mesh = o as SkinnedMesh;
        if (mesh.isSkinnedMesh && mesh.material === proto.material) found ??= mesh;
    });
    return found;
}

export class UnitBatches {
    /** 掛進場景的群組（要在原點、不旋轉：蒙皮直接得到世界座標） */
    public readonly group = new Group();

    private readonly batches = new Map<UnitPrototype, Batch>();
    private data = new Float32Array(0);
    private readonly bones: { value: DataTexture };
    private matrixCount = 0;
    private batched = 0;
    private readonly visitBound = (item: UnitBatchItem): void => this.visit(item);

    constructor() {
        this.bones = { value: this.createTexture(1) };
    }

    /** 這一幀合批畫了幾隻（探針） */
    public get count(): number {
        return this.batched;
    }

    /** 照這一幀的單位重填每一批；世界矩陣要已經更新過（scene.onBeforeRender） */
    public sync(units: UnitBatchSource): void {
        for (const batch of this.batches.values()) batch.body.count = batch.xray.count = 0;
        this.matrixCount = 0;
        this.batched = 0;
        units.forEachBatchable(this.visitBound);
        for (const batch of this.batches.values()) {
            batch.body.flush();
            batch.xray.flush();
            batch.bodyMesh.visible = batch.body.count > 0;
            batch.xrayMesh.visible = batch.xray.count > 0;
        }
        if (this.matrixCount > 0) this.bones.value.needsUpdate = true;
    }

    /** 著色器暖機用：這個原型的本體（含陰影）與剪影各一個網格，一個實例；材質由本類別持有，暖機後呼叫 endWarmup */
    public warmupMeshes(proto: UnitPrototype): Mesh[] {
        const source = skinnedOf(proto);
        if (!source || proto.kept > 0) return [];
        const batch = this.batchOf(proto, source);
        const out: Mesh[] = [];
        for (const [set, from] of [[batch.body, batch.bodyMesh], [batch.xray, batch.xrayMesh]] as const) {
            set.warm = true;
            set.flush();
            const mesh = new Mesh(set.geometry, from.material);
            mesh.customDepthMaterial = from.customDepthMaterial;
            mesh.castShadow = from.castShadow;
            mesh.receiveShadow = from.receiveShadow;
            mesh.renderOrder = from.renderOrder;
            mesh.frustumCulled = false;
            out.push(mesh);
        }
        return out;
    }

    public endWarmup(): void {
        for (const batch of this.batches.values()) {
            for (const set of [batch.body, batch.xray]) {
                set.warm = false;
                set.flush();
            }
        }
    }

    public dispose(): void {
        for (const batch of this.batches.values()) {
            batch.bodyMesh.removeFromParent();
            batch.xrayMesh.removeFromParent();
            batch.body.geometry.dispose();
            batch.xray.geometry.dispose();
            for (const material of batch.materials) material.dispose();
        }
        this.batches.clear();
        this.bones.value.dispose();
    }

    private visit(item: UnitBatchItem): void {
        if (!item.opaque) {
            item.mesh.layers.enable(0);
            item.xray.layers.enable(0);
            return;
        }
        item.mesh.layers.disableAll();
        item.xray.layers.disableAll();
        const skeleton = item.mesh.skeleton;
        skeleton.update();
        const boneCount = skeleton.bones.length;
        const base = this.matrixCount;
        this.reserve(base + boneCount);
        this.data.set(skeleton.boneMatrices!.subarray(0, boneCount * FLOATS_PER_MATRIX), base * FLOATS_PER_MATRIX);
        this.matrixCount += boneCount;
        const batch = this.batchOf(item.prototype, item.mesh);
        batch.body.push(base, item.light, item.hue, item.xrayColor);
        if (item.xrayOn) batch.xray.push(base, item.light, item.hue, item.xrayColor);
        this.batched++;
    }

    private batchOf(proto: UnitPrototype, source: SkinnedMesh): Batch {
        let batch = this.batches.get(proto);
        if (!batch) {
            batch = createBatch(proto, source, this.bones);
            this.batches.set(proto, batch);
            this.group.add(batch.bodyMesh, batch.xrayMesh);
        }
        return batch;
    }

    private reserve(matrices: number): void {
        const rows = this.bones.value.image.height;
        if (matrices <= rows * MATRICES_PER_ROW) return;
        const old = this.data;
        this.bones.value.dispose();
        this.bones.value = this.createTexture(Math.max(rows * 2, Math.ceil(matrices / MATRICES_PER_ROW)));
        this.data.set(old);
    }

    private createTexture(rows: number): DataTexture {
        this.data = new Float32Array(TEX_WIDTH * rows * FLOATS_PER_TEXEL);
        const texture = new DataTexture(this.data, TEX_WIDTH, rows, RGBAFormat, FloatType);
        texture.minFilter = texture.magFilter = NearestFilter;
        texture.needsUpdate = true;
        return texture;
    }
}
