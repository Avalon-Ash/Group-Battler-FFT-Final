// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeLayer — 畫家橋固定分層（RenderSpec §2、§9、§15）    ║
// ║  職責：各層各有一份幾何；同層合批，跨層照 renderOrder。   ║
// ║        每段（run）是 BridgeGeometry 的一個               ║
// ║        group，配一個材質（那一段的一組貼圖與混合）。       ║
// ║  上游：Render3D 每幀呼叫 sync（紀錄來自 BridgeCapture）。  ║
// ║  [ARCH] 先後（K3）：所有段都是透明物、做深度測試；只有    ║
// ║  障礙物的不透明度混合段寫深度（bridgeWritesDepth，片段     ║
// ║  不透明度 < OBSTACLE_ALPHA_CUT 丟掉）並把模板清回 NONE，   ║
// ║  單位被它擋住的部分剪影才畫得出來（UnitXray）。其餘段不寫。║
// ║  [ARCH] 鋪設每段一次實例繪製；懸空環留在危害之前。       ║
// ║  不透明的地塊與單位先畫。                                  ║
// ║  [ARCH] 混合（來源圖是預乘 alpha 的）：                    ║
// ║    OVER   來源 × 1 ＋ 目的 ×（1 − 來源 alpha）             ║
// ║    ADD    同 OVER 的混合狀態，加法來源 alpha＝0。         ║
// ║           段色 → 特效權重 → HDR 疊光扣除，使用明確畫序。║
// ║    SCREEN 來源 × 1 ＋ 目的 ×（1 − 來源色）                 ║
// ║  [ARCH] 特效權重（ADR 0033 延伸到 3D）：HDR 緩衝的         ║
// ║  alpha＝1 − 特效權重。有加法或 screen 的段（BridgeGeometry  ║
// ║  .runHasFxBlend）在整層畫完後各多畫一次「只寫 alpha」：第二 ║
// ║  個 Mesh（weightMesh）共用同一份幾何與 group，材質是         ║
// ║  FX_WEIGHT 變體，顏色不動（來源 0、目的 1），alpha＝目的 ×  ║
// ║  （1 − 權重）；做深度測試、不寫深度。色調映射（Backend）讀  ║
// ║  扣光按移除比例減少這個權重，後製再依權重保色相。setFxWeight(false)＝這一  ║
// ║  次不畫。多出的繪製次數＝加法與 screen 的段數。            ║
// ║  [ARCH] 裁切是每筆的資料（BridgeGeometry，ADR 0083），      ║
// ║  一段綁最多 BATCH_TEXTURES 張來源圖；沒用到的槽留著這一幀前 ║
// ║  面幾段的圖，不重綁；每幀重算，不留已釋放的貼圖。          ║
// ║  [ARCH] 障礙物那幾段多一件事：單位頭肩範圍內、擋在單位前面的 ║
// ║  片段局部淡出（RevealZones，著色器 bridgeShader）；淡出用    ║
// ║  uniform 做，不多切段、不多一次繪製；淡出到門檻以下的片段    ║
// ║  整個丟掉，深度與模板也讓出來，後面的單位才不被它擋。        ║
// ║  [ARCH] 不受光（障礙物段只乘群系表 obstacleTint）、不吃霧、 ║
// ║  自己不做色調映射（後製那一級做，並讀上面的特效權重）；    ║
// ║  輸出是線性色，進 HDR 場景緩衝。                           ║
// ║  [ARCH] 材質與 group 重用：每幀不建立新的材質或陣列，      ║
// ║  段數超過以前的最大值才多建。著色器暖機由 createWarmup 涵蓋 ║
// ║  （各種混合與寫深度／不寫深度變體、特效權重變體，ADR 0041   ║
// ║  第 7 條）。                                               ║
// ║  鋪設用實例索引查同一張資料貼圖的格高；暖機沿用頂點格式。  ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AlwaysStencilFunc,
    Color,
    Vector2,
    CustomBlending,
    DoubleSide,
    Group,
    Mesh,
    OneFactor,
    OneMinusSrcAlphaFactor,
    OneMinusSrcColorFactor,
    ReplaceStencilOp,
    ShaderMaterial,
    ZeroFactor,
    type Texture,
} from 'three';
import { R3D_BRIDGE, R3D_STENCIL, R3D_UNIT } from '../../../constants/render3d';
import type { HexLayout } from '../../../types';
import type { DrapeMemberInfo } from '../../renderers/GroundDrape';
import type { RenderOp } from '../../renderers/RenderList';
import type { BridgeCapture } from '../../renderers/bridge/BridgeCapture';
import { DRAPE_HEX_PLANES, DRAPE_HEX_RADIUS, writeDrapeHexClip } from '../../renderers/bridge/BridgeDrape';
import { BRIDGE_PLANE_FLOATS, type BridgeFrame } from '../../renderers/bridge/BridgeFrame';
import type { LookState } from '../lighting/BiomeLook';
import { REVEAL_FRONT_MARGIN, REVEAL_MIN_OPACITY, RevealZones } from '../scene/units/RevealZones';
import type { AdditiveOverlap } from '../backend/AdditiveOverlap';
import type { BridgeAreaSource } from './BridgeAreaProbe';
import { BridgeGeometry } from './BridgeGeometry';
import { BRIDGE_FRAGMENT_SHADER, BRIDGE_VERTEX_SHADER } from './bridgeShader';
import { BRIDGE_INDICES_PER_QUAD } from './bridgeShared';
import type { BridgeTextures } from './BridgeTextures';

/**
 * 一段的 GL 狀態（混合、寫不寫深度）套到材質上：每幀的 sync 與著色器暖機都經這裡，不各寫一份。
 * 寫深度的段（障礙物）：丟掉透明的像素，畫到的像素把模板清回「沒有單位」（單位被它蓋住了，剪影才畫得出來）。
 */
function applyRunState(mat: ShaderMaterial, screen: boolean, writesDepth: boolean): void {
    const dst = screen ? OneMinusSrcColorFactor : OneMinusSrcAlphaFactor;
    mat.blendDst = dst;
    mat.uniforms.fxAll.value = Number(screen);
    mat.blendDstAlpha = dst;
    mat.depthWrite = writesDepth;
    mat.stencilWrite = writesDepth;
    mat.uniforms.alphaCut.value = writesDepth ? R3D_BRIDGE.OBSTACLE_ALPHA_CUT : 0;
}

/** 把一段的貼圖槽全部清空 */
function clearMaps(mat: ShaderMaterial): void {
    (mat.uniforms.maps.value as (Texture | null)[]).fill(null);
}

const SHADER_DEFINES = { BATCH_TEXTURES: R3D_BRIDGE.BATCH_TEXTURES };
/** 寫深度的段（障礙物）才有局部淡出：three 每一段都重送陣列參數，其他段帶著它是白送 */
const REVEAL_DEFINES = { ...SHADER_DEFINES, REVEAL: 1, MAX_REVEAL_ZONES: R3D_UNIT.REVEAL_MAX_ZONES };


/** 障礙物以外的段不染色 */
const UNTINTED = new Color(1, 1, 1);

interface GeometryGroup {
    start: number;
    count: number;
    materialIndex: number;
}

class DrapeUniforms {
    public readonly uDrapeTileStart: { value: number };
    public readonly uDrapeHex = { value: new Float32Array(DRAPE_HEX_PLANES * BRIDGE_PLANE_FLOATS) };
    public readonly uDrapeMargin = { value: new Vector2() };
    public readonly uDrapeMeta: BridgeGeometry['drapeMeta'];
    constructor(geom: BridgeGeometry) {
        this.uDrapeMeta = geom.drapeMeta;
        this.uDrapeTileStart = { value: geom.tileBase };
    }
}

function createBridgeMaterial(zones: RevealZones, quads: BridgeGeometry['uniforms'], writesDepth: boolean, drape: DrapeUniforms | null = null): ShaderMaterial {
    return new ShaderMaterial({
        vertexShader: BRIDGE_VERTEX_SHADER,
        fragmentShader: BRIDGE_FRAGMENT_SHADER,
        defines: drape ? { ...SHADER_DEFINES, DRAPE_SURFACE: 1 } : writesDepth ? REVEAL_DEFINES : SHADER_DEFINES,
        uniforms: {
            ...quads,
            ...drape,
            maps: { value: new Array<Texture | null>(R3D_BRIDGE.BATCH_TEXTURES).fill(null) },
            addGain: { value: R3D_BRIDGE.ADD_GAIN },
            fxAll: { value: 0 },
            alphaCut: { value: 0 },
            runTint: { value: new Color(1, 1, 1) },
            ...(writesDepth && {
                // 淡出的範圍與地面線直接用 RevealZones 的陣列（同一份參照，UnitLayer 每幀寫、這裡不複製）
                revealCount: { value: 0 },
                revealZones: { value: zones.ellipses },
                revealGroundZ: { value: zones.groundZ },
                revealMin: { value: REVEAL_MIN_OPACITY },
                revealCore: { value: R3D_UNIT.REVEAL_CORE_RATIO },
                revealMargin: { value: REVEAL_FRONT_MARGIN },
            }),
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

/**
 * 特效權重那一次繪製的材質（著色器的 FX_WEIGHT 變體）：顏色不動、緩衝的 alpha 乘上（1 − 權重）。
 * maps 直接用同一段顏色材質的貼圖槽陣列（同一份參照，不複製）。
 */
function createWeightMaterial(maps: (Texture | null)[], zones: RevealZones, quads: BridgeGeometry['uniforms'], drape: DrapeUniforms | null = null): ShaderMaterial {
    const mat = createBridgeMaterial(zones, quads, false, drape);
    mat.defines = { ...mat.defines, FX_WEIGHT: 1 };
    mat.uniforms.maps.value = maps;
    mat.blendSrc = ZeroFactor;
    mat.blendDst = OneFactor;
    mat.blendSrcAlpha = ZeroFactor;
    mat.blendDstAlpha = OneMinusSrcAlphaFactor;
    return mat;
}

/** 探針（window.__R3D__.info().bridge）與測試讀的統計；每次 sync 重算 */
export interface BridgeLayerInfo {
    /** 提交幾片四邊形（含實例、GPU 剔除前）、幾段（色彩繪製次數） */
    quads: number;
    runs: number;
    /** 記不下來的（照抄 BridgeFrame.stats；不是 0 就是畫面上少了東西） */
    nonBlit: number;
    badClip: number;
    badBlend: number;
    badState: number;
}

class BridgeBatch {
    /** 掛進場景的群組 */
    public readonly group = new Group();

    private readonly textures: BridgeTextures;
    private readonly reveal: RevealZones;
    private readonly geom: BridgeGeometry;
    /** 第 i 段現在用的材質；寫深度與不寫的是兩支著色器，各有一排備著 */
    private readonly materials: ShaderMaterial[] = [];
    private readonly plainMaterials: ShaderMaterial[] = [];
    private readonly depthMaterials: ShaderMaterial[] = [];
    private readonly groupPool: GeometryGroup[] = [];
    private readonly quadMesh: Mesh;
    private readonly drape: DrapeUniforms | null;
    /** 特效權重那一次：和 quadMesh 同一份幾何與 group；materialIndex 對到 weightMaterials（和 materials 一樣每段一個），沒有特效的段那一個是隱藏的 */
    private readonly weightMaterials: ShaderMaterial[] = [];
    private readonly weightMesh: Mesh;
    private fxWeightEnabled = true;
    private readonly obstacleTint = new Color(1, 1, 1);
    public readonly stats: BridgeLayerInfo = {
        quads: 0,
        runs: 0,
        nonBlit: 0,
        badClip: 0,
        badBlend: 0,
        badState: 0,
    };
    /** 這一幀有加法或 screen 的段數（BridgeGeometry.runHasFxBlend；每次 sync 重算） */
    private fxBlendRunCount = 0;

    /** @param reveal 單位的頭肩淡出範圍（Render3D 持有、UnitLayer.sync 每幀填；sync 時讀它的 count；沒給＝永遠沒有範圍） */
    constructor(
        textures: BridgeTextures,
        reveal: RevealZones = new RevealZones(),
        surface = false,
    ) {
        this.textures = textures;
        this.geom = new BridgeGeometry(surface);
        this.drape = surface ? new DrapeUniforms(this.geom) : null;
        this.reveal = reveal;
        this.quadMesh = new Mesh(this.geom.geometry, this.materials);
        this.quadMesh.frustumCulled = false;
        this.quadMesh.visible = false;
        this.group.add(this.quadMesh);
        // three 的透明排序會看包圍球深度，明確排在段色之後、標示之前。
        this.weightMesh = new Mesh(this.geom.geometry, this.weightMaterials);
        this.weightMesh.renderOrder = R3D_BRIDGE.FX_WEIGHT_ORDER;
        this.weightMesh.frustumCulled = false;
        this.weightMesh.visible = false;
        this.group.add(this.weightMesh);
    }

    public get hasAdditive(): boolean { return this.quadMesh.visible && this.geom.hasAdditive; }

    public bindOverlap(overlap: AdditiveOverlap, pass: ColorPass): void {
        this.quadMesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => {
            if (pass.first === this && material === this.materials[0]) overlap.begin(pass.enabled);
        };
        this.quadMesh.onAfterRender = (_renderer, _scene, _camera, _geometry, material) => {
            if (pass.last === this && material === this.materials[this.stats.runs - 1]) overlap.end();
        };
    }

    public setDrapeLayout(layout: HexLayout, margin: number | null): void {
        if (!this.drape) return;
        writeDrapeHexClip(this.drape.uDrapeHex.value, 0, 0, 0, DRAPE_HEX_RADIUS, layout);
        this.drape.uDrapeMargin.value.setScalar(margin ?? 0);
    }

    private setGroup(i: number, start: number, count: number): void {
        const g = this.groupPool[i] ??= { start: 0, count: 0, materialIndex: i };
        g.start = start * BRIDGE_INDICES_PER_QUAD;
        g.count = count * BRIDGE_INDICES_PER_QUAD;
        this.geom.geometry.groups[i] = g;
    }

    /** 那一個 Mesh（geometry 是 BridgeGeometry 的、material 是材質陣列；測試與探針讀） */
    public get mesh(): Mesh {
        return this.quadMesh;
    }

    /** 障礙物段的受光色（群系表 obstacleTint，BiomeLook 內插好的值） */
    public setLook(look: LookState): void {
        this.obstacleTint.copy(look.obstacleTint);
    }

    /** context 還原後呼叫 */
    public invalidate(): void {
        this.geom.invalidate();
    }

    /** 畫的第 i 筆第 c 個角的 2D 世界座標（量測探針讀） */
    public corner(i: number, c: number): { x: number; y: number } {
        return this.geom.corner(i, c);
    }

    /** 畫的第 i 筆是紀錄的第幾筆（BridgeGeometry.drawOrder；量測探針讀） */
    public drawOrder(): Uint32Array {
        return this.geom.drawOrder();
    }

    /**
     * cropMarginPx：帶裁切的四邊形收縮到裁切區域外框的外擴量（2D 世界 px；BridgeGeometry.build），null＝不收縮。
     * 照這一幀的紀錄更新場景：textures.beginFrame → 幾何 build → 每一段一個 group 與材質
     * （材質的貼圖槽＝textures.get(那一段的每張來源圖)）。沒有紀錄時什麼都不畫（mesh.visible false）。
     */
    public sync(frame: BridgeFrame, cropMarginPx: number | null, surface: readonly DrapeMemberInfo[] | null = null,
        tiles?: readonly Readonly<RenderOp>[]): void {
        this.geom.build(frame, cropMarginPx, surface, tiles);
        if (this.drape) this.drape.uDrapeTileStart.value = this.geom.tileBase;

        const instances = tiles?.length ?? 1;
        const runCount = instances > 0 ? this.geom.runCount : 0;
        this.stats.quads = this.geom.quadCount * instances;
        this.stats.runs = runCount;
        this.stats.nonBlit = frame.stats.nonBlit;
        this.stats.badClip = frame.stats.badClip;
        this.stats.badBlend = frame.stats.badBlend;
        this.stats.badState = frame.stats.badState;

        this.geom.geometry.groups.length = runCount;
        this.fxBlendRunCount = 0;

        for (let i = 0; i < runCount; i++) {
            const run = this.geom.runAt(i);
            const fxBlend = this.geom.runHasFxBlend(i);
            if (fxBlend) this.fxBlendRunCount++;
            this.setGroup(i, run.start, run.count);

            const writesDepth = this.geom.runWritesDepth(i);
            const mat = (writesDepth ? this.depthMaterials : this.plainMaterials)[i] ??= createBridgeMaterial(this.reveal, this.geom.uniforms, writesDepth, this.drape);
            if (this.materials[i] !== mat) {
                if (this.materials[i]) clearMaps(this.materials[i]);
                this.materials[i] = mat;
            }
            applyRunState(mat, run.screen, writesDepth);
            const maps = mat.uniforms.maps.value as (Texture | null)[];
            for (let k = 0; k < maps.length; k++) {
                const image = run.images[k];
                maps[k] = image && this.textures.get(image);
            }
            // 局部淡出只在障礙物那幾段（單位被它們擋住才需要露出來）
            (mat.uniforms.runTint.value as Color).copy(writesDepth ? this.obstacleTint : UNTINTED);
            if (writesDepth) mat.uniforms.revealCount.value = this.reveal.count;

            // 每一段都配一個（three 編譯與收集時不接受空格）；沒有特效的段隱藏＝不畫
            let weight = this.weightMaterials[i];
            if (!weight) {
                weight = createWeightMaterial(maps, this.reveal, this.geom.uniforms, this.drape);
                this.weightMaterials.push(weight);
            }
            weight.uniforms.maps.value = maps;
            weight.visible = fxBlend;
            weight.uniforms.fxAll.value = run.screen ? 1 : 0;
        }
        for (let i = runCount; i < this.weightMaterials.length; i++) {
            this.weightMaterials[i].visible = false;
        }

        for (let i = runCount; i < this.materials.length; i++) {
            clearMaps(this.materials[i]);
        }

        this.quadMesh.visible = runCount > 0;
        this.weightMesh.visible = this.fxWeightEnabled && this.fxBlendRunCount > 0;
    }

    /** 特效權重那一次繪製畫不畫（畫面選項 fxTone 的開關；關＝HDR 緩衝的 alpha 不被橋往下寫） */
    public setFxWeight(enabled: boolean): void {
        this.fxWeightEnabled = enabled;
        this.weightMesh.visible = enabled && this.quadMesh.visible && this.fxBlendRunCount > 0;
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
        this.fxBlendRunCount = 0;
        this.quadMesh.visible = false;
        this.weightMesh.visible = false;
    }

    /**
     * 著色器暖機用：每種混合 × 寫不寫深度各建一個暫時四邊形（與 BridgeGeometry 相同頂點屬性）。
     * disposeGeometry 立即釋放暫時幾何並解除貼圖參照；disposeMaterials 留到 Render3D.dispose() 才叫，
     * 讓 three 的 WebGLPrograms 保持 program 參考計數 ≥ 1、不在開門前把剛編好的 program 刪掉。
     */
    public createWarmup(dummyTexture: Texture, withOverlap: boolean): BridgeWarmupBatch {
        const group = new Group();
        const warm = BridgeGeometry.createWarmup(this.drape !== null);
        const geo = warm.geometry;
        const drape = this.drape ? new DrapeUniforms(warm) : null;

        // 每種混合狀態 × 寫不寫深度都建一個（段的狀態由 applyRunState 設，和 sync 同一份）
        const variants: { screen: boolean; writesDepth: boolean }[] = [];
        for (const screen of [false, true]) {
            variants.push({ screen, writesDepth: false });
            if (!drape) variants.push({ screen, writesDepth: true });
        }
        const mats: ShaderMaterial[] = [];
        for (const variant of variants) {
            const mat = createBridgeMaterial(this.reveal, warm.uniforms, variant.writesDepth, drape);
            applyRunState(mat, variant.screen, variant.writesDepth);
            (mat.uniforms.maps.value as (Texture | null)[]).fill(dummyTexture);
            mats.push(mat);
        }
        const addMeshes = (order: number): Mesh[] => mats.map((mat) => {
            const mesh = new Mesh(geo, mat);
            mesh.frustumCulled = false;
            mesh.renderOrder = order;
            group.add(mesh);
            return mesh;
        });
        addMeshes(0);
        // 同時暖機單附件與 HDR 雙附件；後者的接拆由 BridgeLayer 統一安排。
        const hdr = withOverlap ? addMeshes(R3D_BRIDGE.FX_WEIGHT_ORDER / 2) : [];
        // 特效權重變體（一支 program；混合狀態不進編譯鍵）
        const weight = createWeightMaterial(new Array<Texture | null>(R3D_BRIDGE.BATCH_TEXTURES).fill(dummyTexture), this.reveal, warm.uniforms, drape);
        mats.push(weight);
        const weightMesh = new Mesh(geo, weight);
        weightMesh.frustumCulled = false;
        weightMesh.renderOrder = R3D_BRIDGE.FX_WEIGHT_ORDER;
        group.add(weightMesh);
        return {
            group, hdr,
            disposeGeometry: () => {
                group.clear();
                warm.dispose();
                for (const mat of mats) {
                    clearMaps(mat);
                }
            },
            disposeMaterials: () => {
                for (const mat of mats) {
                    clearMaps(mat);
                    mat.dispose();
                }
            },
        };
    }

    /** 釋放幾何與材質（貼圖屬於 BridgeTextures） */
    public dispose(): void {
        this.quadMesh.removeFromParent();
        this.weightMesh.removeFromParent();
        this.geom.dispose();
        // maps 是顏色材質的陣列，下面清；這裡只釋放材質本身
        for (const weight of this.weightMaterials) weight.dispose();
        this.weightMaterials.length = 0;
        for (const pool of [this.plainMaterials, this.depthMaterials]) {
            for (const mat of pool) mat?.dispose();
            pool.length = 0;
        }
        for (const mat of this.materials) clearMaps(mat);
        this.materials.length = 0;
        this.groupPool.length = 0;
        this.fxBlendRunCount = 0;
        this.stats.quads = 0;
        this.stats.runs = 0;
        this.stats.nonBlit = 0;
        this.stats.badClip = 0;
        this.stats.badBlend = 0;
        this.stats.badState = 0;
    }
}

interface BridgeWarmup {
    group: Group;
    disposeGeometry(): void;
    disposeMaterials(): void;
}

interface BridgeWarmupBatch extends BridgeWarmup { hdr: Mesh[] }

interface ColorPass { first: BridgeBatch | null; last: BridgeBatch | null; enabled: boolean }

export class BridgeLayer {
    public readonly group = new Group();
    private readonly live: BridgeBatch;
    private readonly tileOverlays: BridgeBatch;
    private readonly drape: BridgeBatch;
    private readonly raised: BridgeBatch;
    private readonly hazards: BridgeBatch;
    private readonly groundFx: BridgeBatch;
    private readonly overlays: BridgeBatch;
    private readonly batches: readonly BridgeBatch[];
    private readonly overlapMesh: Mesh | null;
    private readonly colorPass: ColorPass = { first: null, last: null, enabled: false };
    private capture: BridgeCapture | null = null;

    constructor(private readonly textures: BridgeTextures, reveal = new RevealZones(),
        private readonly overlap: AdditiveOverlap | null = null) {
        this.tileOverlays = new BridgeBatch(textures, reveal);
        this.drape = new BridgeBatch(textures, reveal, true);
        this.raised = new BridgeBatch(textures, reveal);
        this.hazards = new BridgeBatch(textures, reveal);
        this.groundFx = new BridgeBatch(textures, reveal);
        this.overlays = new BridgeBatch(textures, reveal);
        this.live = new BridgeBatch(textures, reveal);
        this.batches = [this.tileOverlays, this.drape, this.raised, this.hazards, this.groundFx, this.overlays, this.live];

        // 環境落花在 renderOrder 0；所有橋色彩都在它之後，且在權重之前。
        const step = R3D_BRIDGE.FX_WEIGHT_ORDER / (this.batches.length + 1);
        for (let i = 0; i < this.batches.length; i++) {
            const batch = this.batches[i];
            batch.mesh.renderOrder = (i + 1) * step;
            this.group.add(batch.group);
            if (overlap) batch.bindOverlap(overlap, this.colorPass);
        }
        this.overlapMesh = overlap?.createMesh() ?? null;
        if (this.overlapMesh) {
            this.overlapMesh.renderOrder = R3D_BRIDGE.ADD_OVERLAP_ORDER;
            this.group.add(this.overlapMesh);
        }
    }

    public get mesh(): Mesh { return this.live.mesh; }
    public setLook(look: LookState): void { this.live.setLook(look); }

    /** 只在面積探針被叫時組合普通幾何；貼頂面由探針另外量實例。 */
    public areaSources(frame: BridgeFrame, capture: BridgeCapture): BridgeAreaSource[] {
        return [
            this.areaSource(this.tileOverlays, capture.tileOverlays),
            this.areaSource(this.raised, capture.raised),
            this.areaSource(this.hazards, capture.hazards),
            this.areaSource(this.groundFx, capture.groundFx),
            this.areaSource(this.overlays, capture.overlays),
            this.areaSource(this.live, frame),
        ];
    }

    private areaSource(batch: BridgeBatch, frame: BridgeFrame): BridgeAreaSource {
        return { frame, order: batch.drawOrder(), corner: (i, c) => batch.corner(i, c) };
    }

    public invalidate(): void {
        for (const batch of this.batches) batch.invalidate();
        this.capture?.invalidate();
    }

    public sync(frame: BridgeFrame, crop: number | null = null, capture?: BridgeCapture, layout?: HexLayout): void {
        this.textures.beginFrame();
        if (capture && layout) {
            this.capture = capture;
            this.textures.retainedSources = capture.sources;
            if (capture.retainedChanged) {
                this.tileOverlays.sync(capture.tileOverlays, crop);
                this.hazards.sync(capture.hazards, crop);
                this.overlays.sync(capture.overlays, crop);
            }
            this.drape.setDrapeLayout(layout, crop);
            this.drape.sync(capture.surface, null, capture.surfaceMembers, capture.surfaceTiles);
            this.raised.sync(capture.raised, crop);
            this.groundFx.sync(capture.groundFx, crop);
        }
        this.live.sync(frame, crop);
        const pass = this.colorPass;
        pass.first = pass.last = null;
        pass.enabled = false;
        for (const batch of this.batches) {
            if (!batch.mesh.visible) continue;
            pass.first ??= batch;
            pass.last = batch;
            pass.enabled ||= batch.hasAdditive;
        }
        if (this.overlapMesh) this.overlapMesh.visible = pass.enabled;
        this.textures.endFrame();
    }

    public info(): BridgeLayerInfo {
        const total: BridgeLayerInfo = { quads: 0, runs: 0, nonBlit: 0, badClip: 0, badBlend: 0, badState: 0 };
        for (const { stats } of this.batches) {
            total.quads += stats.quads; total.runs += stats.runs;
            total.nonBlit += stats.nonBlit; total.badClip += stats.badClip;
            total.badBlend += stats.badBlend; total.badState += stats.badState;
        }
        return total;
    }

    public setFxWeight(enabled: boolean): void {
        for (const batch of this.batches) batch.setFxWeight(enabled);
    }

    public setDrawn(drawn: boolean): void {
        this.group.traverse((o) => { o.layers.mask = drawn ? 1 : 0; });
    }

    public setActive(active: boolean): void {
        this.group.visible = active;
        for (const batch of this.batches) batch.setActive(active);
        if (active) return;
        this.capture?.invalidate();
        this.colorPass.first = this.colorPass.last = null;
        this.colorPass.enabled = false;
        if (this.overlapMesh) this.overlapMesh.visible = false;
    }

    public createWarmup(dummyTexture: Texture): BridgeWarmup {
        const overlap = this.overlap;
        const ordinary = this.live.createWarmup(dummyTexture, overlap !== null);
        const surface = this.drape.createWarmup(dummyTexture, overlap !== null);
        const group = new Group();
        // 暖機的兩組放在同一獨立 groupOrder，避免和場景正常繪製交錯。
        group.renderOrder = ordinary.group.renderOrder = surface.group.renderOrder = R3D_BRIDGE.ADD_OVERLAP_ORDER;
        group.add(ordinary.group, surface.group);
        if (overlap) {
            ordinary.hdr[0].onBeforeRender = () => overlap.begin(true);
            surface.hdr[surface.hdr.length - 1].onAfterRender = () => overlap.end();
            const settle = overlap.createMesh();
            settle.visible = true;
            settle.renderOrder = R3D_BRIDGE.ADD_OVERLAP_ORDER;
            group.add(settle);
        }
        return {
            group,
            disposeGeometry: () => { ordinary.disposeGeometry(); surface.disposeGeometry(); group.clear(); },
            disposeMaterials: () => { ordinary.disposeMaterials(); surface.disposeMaterials(); },
        };
    }

    public dispose(): void {
        this.capture?.invalidate();
        this.textures.retainedSources = null;
        for (const batch of this.batches) batch.dispose();
        this.group.clear();
    }
}
