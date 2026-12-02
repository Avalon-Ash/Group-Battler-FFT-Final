// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeLayer — 畫家橋在 3D 場景裡的那一層（ADR 0039）      ║
// ║  職責：每幀把 BridgeFrame 畫成有深度的四邊形：一個 Mesh、  ║
// ║        一份 BridgeGeometry；每一段（run）是幾何的一個      ║
// ║        group，配一個材質（那一段的貼圖、混合、裁切）。     ║
// ║  上游：Render3D 每幀呼叫 sync（紀錄來自 BridgeCapture）。  ║
// ║  [ARCH] 先後（K3）：所有段都是透明物、做深度測試；只有    ║
// ║  障礙物的不透明度混合段寫深度（bridgeWritesDepth，片段     ║
// ║  不透明度 < OBSTACLE_ALPHA_CUT 丟掉）並把模板清回 NONE，   ║
// ║  單位被它擋住的部分剪影才畫得出來（UnitXray）。其餘段不寫。║
// ║  彼此的先後＝段的順序＝紀錄的順序（同一個 Mesh 的          ║
// ║  group 照加入的順序畫）。不透明的地塊與單位先畫。          ║
// ║  [ARCH] 混合（來源圖是預乘 alpha 的）：                    ║
// ║    OVER   來源 × 1 ＋ 目的 ×（1 − 來源 alpha）             ║
// ║    ADD    來源 × 1 ＋ 目的 × 1（顏色再乘 ADD_GAIN）        ║
// ║    SCREEN 來源 × 1 ＋ 目的 ×（1 − 來源色）                 ║
// ║  [ARCH] 裁切：那一段的半平面（2D 世界 px）當 uniform，     ║
// ║  片段著色器用頂點帶的 2D 世界座標算，邊上做一個像素寬的    ║
// ║  反鋸齒；沒有裁切的段不算。                                ║
// ║  [ARCH] 障礙物那幾段多一件事：單位頭肩範圍內、擋在單位前面的 ║
// ║  片段局部淡出（RevealZones，著色器 bridgeShader）；淡出用    ║
// ║  uniform 做，不多切段、不多一次繪製；淡出到門檻以下的片段    ║
// ║  整個丟掉，深度與模板也讓出來，後面的單位才不被它擋。        ║
// ║  [ARCH] 不受光、不吃霧、不做色調映射（後製那一級做）；     ║
// ║  輸出是線性色，進 HDR 場景緩衝。                           ║
// ║  [ARCH] 材質與 group 重用：每幀不建立新的材質或陣列，      ║
// ║  段數超過以前的最大值才多建。著色器暖機由 createWarmup 涵蓋 ║
// ║  （各種混合與寫深度／不寫深度變體，ADR 0041 第 7 條）。     ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AlwaysStencilFunc,
    BufferAttribute,
    BufferGeometry,
    CustomBlending,
    DoubleSide,
    Group,
    Mesh,
    OneFactor,
    OneMinusSrcAlphaFactor,
    OneMinusSrcColorFactor,
    ReplaceStencilOp,
    ShaderMaterial,
    Vector3,
    type BlendingDstFactor,
    type Texture,
} from 'three';
import { R3D_BRIDGE, R3D_STENCIL, R3D_UNIT } from '../../../constants/render3d';
import {
    BRIDGE_PLANE_FLOATS,
    BridgeBlend,
    NO_BRIDGE_CLIP,
    type BridgeBlendKind,
    type BridgeFrame,
} from '../../renderers/bridge/BridgeFrame';
import { RevealZones } from '../scene/units/RevealZones';
import { WorldSpace } from '../WorldSpace';
import { BridgeGeometry } from './BridgeGeometry';
import { BRIDGE_FRAGMENT_SHADER, BRIDGE_VERTEX_SHADER } from './bridgeShader';
import { BRIDGE_INDICES_PER_QUAD } from './bridgeShared';
import type { BridgeTextures } from './BridgeTextures';

const BLEND_DST: Readonly<Record<BridgeBlendKind, BlendingDstFactor>> = {
    [BridgeBlend.OVER]: OneMinusSrcAlphaFactor,
    [BridgeBlend.ADD]: OneFactor,
    [BridgeBlend.SCREEN]: OneMinusSrcColorFactor,
};

/**
 * 一段的 GL 狀態（混合、寫不寫深度）套到材質上：每幀的 sync 與著色器暖機都經這裡，不各寫一份。
 * 寫深度的段（障礙物）：丟掉透明的像素，畫到的像素把模板清回「沒有單位」（單位被它蓋住了，剪影才畫得出來）。
 */
function applyRunState(mat: ShaderMaterial, blend: BridgeBlendKind, writesDepth: boolean): void {
    const dst = BLEND_DST[blend];
    mat.blendDst = dst;
    mat.blendDstAlpha = dst;
    mat.uniforms.gain.value = BLEND_GAIN[blend];
    mat.depthWrite = writesDepth;
    mat.stencilWrite = writesDepth;
    mat.uniforms.alphaCut.value = writesDepth ? R3D_BRIDGE.OBSTACLE_ALPHA_CUT : 0;
}

const BLEND_GAIN: Readonly<Record<BridgeBlendKind, number>> = {
    [BridgeBlend.OVER]: 1,
    [BridgeBlend.ADD]: R3D_BRIDGE.ADD_GAIN,
    [BridgeBlend.SCREEN]: 1,
};

const SHADER_DEFINES = { MAX_CLIP_PLANES: R3D_BRIDGE.MAX_CLIP_PLANES, MAX_REVEAL_ZONES: R3D_UNIT.REVEAL_MAX_ZONES };
const WARMUP_QUAD_VERTS = 4;
const WARMUP_POS_SIZE = 3;
const WARMUP_UV_SIZE = 2;
const WARMUP_COLOR_SIZE = 4;
const WARMUP_WORLD_SIZE = 2;
const WARMUP_QUAD_UV: readonly number[] = [0, 0, 1, 0, 1, 1, 0, 1];
const WARMUP_QUAD_INDICES: readonly number[] = [0, 1, 2, 0, 2, 3];

/** 淡出到最低時障礙物的不透明度倍數：低於 OBSTACLE_ALPHA_CUT（R3D_BRIDGE），所以中心整個丟掉、深度與模板讓出來 */
const REVEAL_MIN_OPACITY = R3D_BRIDGE.OBSTACLE_ALPHA_CUT * R3D_UNIT.REVEAL_MIN_OF_CUT;
/** 障礙物要比單位的地面線近多少才算擋在它前面（場景單位）：一個身體的厚度，同單位身上前層往前推的距離 */
const REVEAL_FRONT_MARGIN = WorldSpace.groundLength(R3D_BRIDGE.UNIT_DEPTH_PX);

interface GeometryGroup {
    start: number;
    count: number;
    materialIndex: number;
}

function createBridgeMaterial(zones: RevealZones): ShaderMaterial {
    const clipPlanes: Vector3[] = [];
    for (let i = 0; i < R3D_BRIDGE.MAX_CLIP_PLANES; i++) {
        clipPlanes.push(new Vector3());
    }
    return new ShaderMaterial({
        vertexShader: BRIDGE_VERTEX_SHADER,
        fragmentShader: BRIDGE_FRAGMENT_SHADER,
        defines: SHADER_DEFINES,
        uniforms: {
            map: { value: null as Texture | null },
            gain: { value: 1 },
            clipCount: { value: 0 },
            clipPlanes: { value: clipPlanes },
            alphaCut: { value: 0 },
            // 淡出的範圍與地面線直接用 RevealZones 的陣列（同一份參照，UnitLayer 每幀寫、這裡不複製）
            revealCount: { value: 0 },
            revealZones: { value: zones.ellipses },
            revealGroundZ: { value: zones.groundZ },
            revealMin: { value: REVEAL_MIN_OPACITY },
            revealCore: { value: R3D_UNIT.REVEAL_CORE_RATIO },
            revealMargin: { value: REVEAL_FRONT_MARGIN },
        },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        // 模板只在寫深度的段開（sync 設 stencilWrite）；通過深度測試就寫 NONE
        stencilFunc: AlwaysStencilFunc,
        stencilRef: R3D_STENCIL.NONE,
        stencilZPass: ReplaceStencilOp,
        toneMapped: false,
        fog: false,
        side: DoubleSide,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
    });
}

/** 探針（window.__R3D__.info().bridge）與測試讀的統計；每次 sync 重算 */
export interface BridgeLayerInfo {
    /** 這一幀畫了幾筆四邊形、幾段（＝幾次繪製） */
    quads: number;
    runs: number;
    /** 記不下來的（照抄 BridgeFrame.stats；不是 0 就是畫面上少了東西） */
    nonBlit: number;
    badClip: number;
    badBlend: number;
    badState: number;
}

export class BridgeLayer {
    /** 掛進場景的群組 */
    public readonly group = new Group();

    private readonly textures: BridgeTextures;
    private readonly reveal: RevealZones;
    private readonly geom = new BridgeGeometry();
    private readonly materials: ShaderMaterial[] = [];
    private readonly groupPool: GeometryGroup[] = [];
    private readonly quadMesh: Mesh;
    private readonly stats: BridgeLayerInfo = {
        quads: 0,
        runs: 0,
        nonBlit: 0,
        badClip: 0,
        badBlend: 0,
        badState: 0,
    };

    /** @param reveal 單位的頭肩淡出範圍（Render3D 持有、UnitLayer.sync 每幀填；sync 時讀它的 count；沒給＝永遠沒有範圍） */
    constructor(textures: BridgeTextures, reveal: RevealZones = new RevealZones()) {
        this.textures = textures;
        this.reveal = reveal;
        this.quadMesh = new Mesh(this.geom.geometry, this.materials);
        this.quadMesh.frustumCulled = false;
        this.quadMesh.visible = false;
        this.group.add(this.quadMesh);
    }

    /** 那一個 Mesh（geometry 是 BridgeGeometry 的、material 是材質陣列；測試與探針讀） */
    public get mesh(): Mesh {
        return this.quadMesh;
    }

    /**
     * cropMarginPx：帶裁切的四邊形收縮到裁切區域外框的外擴量（2D 世界 px；BridgeGeometry.build），null＝不收縮。
     * 照這一幀的紀錄更新場景：textures.beginFrame → 幾何 build → 每一段一個 group 與材質
     * （材質的貼圖＝textures.get(那一段的來源圖)）→ textures.endFrame。沒有紀錄時什麼都不畫（mesh.visible false）。
     */
    public sync(frame: BridgeFrame, cropMarginPx: number | null = null): void {
        this.textures.beginFrame();
        this.geom.build(frame, cropMarginPx);

        const runCount = this.geom.runCount;
        this.stats.quads = this.geom.quadCount;
        this.stats.runs = runCount;
        this.stats.nonBlit = frame.stats.nonBlit;
        this.stats.badClip = frame.stats.badClip;
        this.stats.badBlend = frame.stats.badBlend;
        this.stats.badState = frame.stats.badState;

        const groups = this.geom.geometry.groups;
        groups.length = runCount;

        for (let i = 0; i < runCount; i++) {
            const run = this.geom.runAt(i);
            let grp = this.groupPool[i];
            if (!grp) {
                grp = { start: 0, count: 0, materialIndex: i };
                this.groupPool.push(grp);
            }
            grp.start = run.start * BRIDGE_INDICES_PER_QUAD;
            grp.count = run.count * BRIDGE_INDICES_PER_QUAD;
            grp.materialIndex = i;
            groups[i] = grp;

            let mat = this.materials[i];
            if (!mat) {
                mat = createBridgeMaterial(this.reveal);
                this.materials.push(mat);
            }

            const writesDepth = this.geom.runWritesDepth(i);
            applyRunState(mat, run.blend, writesDepth);
            mat.uniforms.map.value = this.textures.get(run.image);
            // 局部淡出只在障礙物那幾段（單位被它們擋住才需要露出來）
            mat.uniforms.revealCount.value = writesDepth ? this.reveal.count : 0;

            if (run.clip === NO_BRIDGE_CLIP) {
                mat.uniforms.clipCount.value = 0;
            } else {
                const planes = frame.clipPlaneBuffer();
                const start = frame.clipStartOf(run.clip);
                const count = Math.min(frame.clipCountOf(run.clip), R3D_BRIDGE.MAX_CLIP_PLANES);
                mat.uniforms.clipCount.value = count;
                const dstPlanes = mat.uniforms.clipPlanes.value as Vector3[];
                for (let p = 0; p < count; p++) {
                    const base = start + p * BRIDGE_PLANE_FLOATS;
                    dstPlanes[p].set(planes[base], planes[base + 1], planes[base + 2]);
                }
            }
        }

        for (let i = runCount; i < this.materials.length; i++) {
            if (this.materials[i].uniforms.map.value !== null) {
                this.materials[i].uniforms.map.value = null;
            }
        }

        this.quadMesh.visible = runCount > 0;
        this.textures.endFrame();
    }

    public info(): BridgeLayerInfo {
        return { ...this.stats };
    }

    /**
     * 橋整層關掉或打開（量測「畫家橋整個不跑」用，Render3D.setBridgeEnabled）：關的時候這一層不進場景、
     * 統計歸零；呼叫端同時不再餵 sync（記錄端 capture 也跳過）。打開後下一次 sync 照常重建。
     */
    public setActive(active: boolean): void {
        this.group.visible = active;
        if (active) return;
        this.stats.quads = 0;
        this.stats.runs = 0;
        this.quadMesh.visible = false;
    }

    /**
     * 著色器暖機用：每種混合 × 寫不寫深度各建一個暫時四邊形（與 BridgeGeometry 相同頂點屬性）。
     * disposeGeometry 立即釋放暫時幾何並解除貼圖參照；disposeMaterials 留到 Render3D.dispose() 才叫，
     * 讓 three 的 WebGLPrograms 保持 program 參考計數 ≥ 1、不在開門前把剛編好的 program 刪掉。
     */
    public createWarmup(dummyTexture: Texture): { group: Group; disposeGeometry: () => void; disposeMaterials: () => void } {
        const group = new Group();
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(new Float32Array(WARMUP_QUAD_VERTS * WARMUP_POS_SIZE), WARMUP_POS_SIZE));
        geo.setAttribute('uv', new BufferAttribute(new Float32Array(WARMUP_QUAD_UV), WARMUP_UV_SIZE));
        geo.setAttribute('color', new BufferAttribute(new Float32Array(WARMUP_QUAD_VERTS * WARMUP_COLOR_SIZE).fill(1), WARMUP_COLOR_SIZE));
        geo.setAttribute('world', new BufferAttribute(new Float32Array(WARMUP_QUAD_VERTS * WARMUP_WORLD_SIZE), WARMUP_WORLD_SIZE));
        geo.setIndex([...WARMUP_QUAD_INDICES]);

        // 每種混合 × 寫不寫深度都建一個（混合種類取 BridgeBlend 全部的值；段的狀態由 applyRunState 設，和 sync 同一份）
        const variants: { blend: BridgeBlendKind; writesDepth: boolean }[] = [];
        for (const blend of Object.values(BridgeBlend)) {
            variants.push({ blend, writesDepth: false }, { blend, writesDepth: true });
        }
        const mats: ShaderMaterial[] = [];
        for (const variant of variants) {
            const mat = createBridgeMaterial(this.reveal);
            applyRunState(mat, variant.blend, variant.writesDepth);
            mat.uniforms.map.value = dummyTexture;
            mats.push(mat);
            const mesh = new Mesh(geo, mat);
            mesh.frustumCulled = false;
            group.add(mesh);
        }
        return {
            group,
            disposeGeometry: () => {
                group.clear();
                geo.dispose();
                for (const mat of mats) {
                    mat.uniforms.map.value = null;
                }
            },
            disposeMaterials: () => {
                for (const mat of mats) {
                    mat.uniforms.map.value = null;
                    mat.dispose();
                }
            },
        };
    }

    /** 釋放幾何與材質（貼圖屬於 BridgeTextures） */
    public dispose(): void {
        this.quadMesh.removeFromParent();
        this.geom.dispose();
        for (const mat of this.materials) {
            mat.uniforms.map.value = null;
            mat.dispose();
        }
        this.materials.length = 0;
        this.groupPool.length = 0;
        this.stats.quads = 0;
        this.stats.runs = 0;
        this.stats.nonBlit = 0;
        this.stats.badClip = 0;
        this.stats.badBlend = 0;
        this.stats.badState = 0;
    }
}
