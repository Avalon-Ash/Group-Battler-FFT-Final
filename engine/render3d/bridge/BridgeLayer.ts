// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeLayer — 畫家橋的三份資料與單一畫序（ADR 0039）      ║
// ║  職責：把一般、跨幀與鋪設紀錄畫成有深度的四邊形：各有  ║
// ║        一份 BridgeGeometry。每段（run）是幾何的一個       ║
// ║        group，配一個材質（那一段的一組貼圖與混合）。       ║
// ║  上游：Render3D 每幀呼叫 sync（紀錄來自 BridgeCapture）。  ║
// ║  [ARCH] 先後（K3）：所有段都是透明物、做深度測試；只有    ║
// ║  障礙物的不透明度混合段寫深度（bridgeWritesDepth，片段     ║
// ║  不透明度 < OBSTACLE_ALPHA_CUT 丟掉）並把模板清回 NONE，   ║
// ║  單位被它擋住的部分剪影才畫得出來（UnitXray）。其餘段不寫。║
// ║  彼此的先後＝BridgeSequence 的區間順序（透明排序讀取段序號）。 ║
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
// ║  鋪設用實例索引查同一張資料貼圖的格高；暖機沿用頂點格式。                    ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AlwaysStencilFunc,
    Color,
    Vector2,
    Vector4,
    CustomBlending,
    DoubleSide,
    Group,
    InstancedBufferGeometry,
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
import { DRAPE_HEX_PLANES, DRAPE_HEX_RADIUS, DRAPE_HEX_HALF_H, writeDrapeHexClip } from '../../renderers/bridge/BridgeDrape';
import { BRIDGE_PLANE_FLOATS, type BridgeFrame } from '../../renderers/bridge/BridgeFrame';
import type { LookState } from '../lighting/BiomeLook';
import { REVEAL_FRONT_MARGIN, REVEAL_MIN_OPACITY, RevealZones } from '../scene/units/RevealZones';
import type { AdditiveOverlap } from '../backend/AdditiveOverlap';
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
    bridgeOrder: number;
    bridgeSortId: number;
    tileStart: number;
    tileCount: number;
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

/** three 的透明排序先照原有場景層；橋內三份幾何照同一個區間序號。 */
export function bridgeTransparentSort(a: RenderItem, b: RenderItem): number {
    const layer = a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder;
    if (layer) return layer;
    const ga = a.group as unknown as GeometryGroup | null;
    const gb = b.group as unknown as GeometryGroup | null;
    const oa = ga?.bridgeOrder, ob = gb?.bridgeOrder;
    if (ga && gb && oa !== undefined && ob !== undefined && ga.bridgeSortId === gb.bridgeSortId) return oa - ob;
    return b.z - a.z || (ga?.bridgeSortId ?? a.id) - (gb?.bridgeSortId ?? b.id);
}

interface RenderItem {
    groupOrder: number; renderOrder: number; z: number; id: number; group: unknown;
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
    private scheduled = 0;
    public scheduledQuads = 0;
    private readonly runBoxes: Vector4[] = [];
    public sortId = 0;
    /** 特效權重那一次：和 quadMesh 同一份幾何與 group；materialIndex 對到 weightMaterials（和 materials 一樣每段一個），沒有特效的段那一個是隱藏的 */
    private readonly weightMaterials: ShaderMaterial[] = [];
    private readonly weightMesh: Mesh;
    private fxWeightEnabled = true;
    private readonly obstacleTint = new Color(1, 1, 1);
    private readonly stats: BridgeLayerInfo = {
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

    public get hasAdditive(): boolean { return this.geom.hasAdditive; }

    public callbacks(overlap: AdditiveOverlap, enabled: () => boolean, last: () => number): void {
        this.quadMesh.onBeforeRender = (_renderer, _scene, _camera, _geom, _mat, group) => {
            if ((group as unknown as GeometryGroup).bridgeOrder === 0) overlap.begin(enabled());
            this.setDrapeTile(_mat as ShaderMaterial, group as unknown as GeometryGroup);
        };
        this.quadMesh.onAfterRender = (_renderer, _scene, _camera, _geom, _mat, group) => {
            if ((group as unknown as GeometryGroup).bridgeOrder === last()) overlap.end();
        };
    }

    public bindDrape(): void {
        const prepare: Mesh['onBeforeRender'] = (_renderer, _scene, _camera, _geometry, mat, group) => {
            this.setDrapeTile(mat as ShaderMaterial, group as unknown as GeometryGroup);
        };
        this.weightMesh.onBeforeRender = this.quadMesh.onBeforeRender = prepare;
    }

    private setDrapeTile(mat: ShaderMaterial, group: GeometryGroup): void {
        const geometry = this.geom.geometry;
        if (!this.drape || !(geometry instanceof InstancedBufferGeometry)) return;
        geometry.instanceCount = group.tileCount;
        this.drape.uDrapeTileStart.value = this.geom.tileBase + group.tileStart;
        mat.uniformsNeedUpdate = true;
    }

    public setDrapeLayout(layout: HexLayout, margin: number | null): void {
        if (!this.drape) return;
        writeDrapeHexClip(this.drape.uDrapeHex.value, 0, 0, 0, DRAPE_HEX_RADIUS, layout);
        this.drape.uDrapeMargin.value.setScalar(margin ?? 0);
    }

    public beginSchedule(): void {
        this.scheduled = this.scheduledQuads = 0;
    }

    /** 把記錄區間切到材質段邊界。頂點與材質和其他區間共用。 */
    public schedule(start: number, end: number, order: number, tile: Readonly<RenderOp> | null, tileIndex: number): number {
        let lo = 0, hi = this.geom.runCount;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1, run = this.geom.runAt(mid);
            if (run.start + run.count <= start) lo = mid + 1;
            else hi = mid;
        }
        while (start < end && lo < this.geom.runCount) {
            const run = this.geom.runAt(lo);
            const stop = Math.min(end, run.start + run.count);
            const b = this.runBoxes[lo];
            if (!tile || (tile.tx + DRAPE_HEX_RADIUS >= b.x && tile.y + DRAPE_HEX_HALF_H >= b.y &&
                tile.tx - DRAPE_HEX_RADIUS <= b.z && tile.y - DRAPE_HEX_HALF_H <= b.w)) {
                const prev = this.scheduled > 0 ? this.groupPool[this.scheduled - 1] : null;
                const count = stop - start;
                // 相鄰區間可共用同一次實例繪製，primitive 順序仍是格 → 片。
                if (tile && prev && prev.bridgeOrder === order - 1 && prev.tileStart + prev.tileCount === tileIndex &&
                    prev.start === start * BRIDGE_INDICES_PER_QUAD && prev.count === count * BRIDGE_INDICES_PER_QUAD) {
                    prev.tileCount++;
                } else {
                    this.setGroup(this.scheduled++, start, count, lo, order++, tileIndex);
                }
                this.scheduledQuads += count;
            }
            lo++;
            start = stop;
        }
        return order;
    }

    public finishSchedule(): void {
        this.geom.geometry.groups.length = this.scheduled;
        this.quadMesh.visible = this.scheduled > 0;
        this.weightMesh.visible = this.fxWeightEnabled && this.quadMesh.visible && this.fxBlendRunCount > 0;
    }

    private setGroup(index: number, start: number, count: number, material: number, order: number, tileStart: number): void {
        const g = this.groupPool[index] ??= { start: 0, count: 0, materialIndex: 0, bridgeOrder: 0, bridgeSortId: 0, tileStart: 0, tileCount: 1 };
        g.start = start * BRIDGE_INDICES_PER_QUAD;
        g.count = count * BRIDGE_INDICES_PER_QUAD;
        g.materialIndex = material;
        g.bridgeOrder = order;
        g.bridgeSortId = this.sortId;
        g.tileStart = tileStart;
        g.tileCount = 1;
        this.geom.geometry.groups[index] = g;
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
    public sync(frame: BridgeFrame, cropMarginPx: number | null, ranges: readonly number[] | null,
        surface: readonly DrapeMemberInfo[] | null, tiles?: readonly Readonly<RenderOp>[]): void {
        this.geom.build(frame, cropMarginPx, ranges, surface, tiles);

        const runCount = this.geom.runCount;
        this.stats.quads = this.geom.quadCount;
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
            this.setGroup(i, run.start, run.count, i, i, 0);
            if (surface) {
                const box = this.runBoxes[i] ??= new Vector4();
                box.set(Infinity, Infinity, -Infinity, -Infinity);
                for (let j = run.start; j < run.start + run.count; j++) {
                    const q = frame.at(j);
                    box.x = Math.min(box.x, q.ox + Math.min(0, q.ux) + Math.min(0, q.vx));
                    box.y = Math.min(box.y, q.oy + Math.min(0, q.uy) + Math.min(0, q.vy));
                    box.z = Math.max(box.z, q.ox + Math.max(0, q.ux) + Math.max(0, q.vx));
                    box.w = Math.max(box.w, q.oy + Math.max(0, q.uy) + Math.max(0, q.vy));
                }
            }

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

    public info(): BridgeLayerInfo {
        return { ...this.stats };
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
    public createWarmup(dummyTexture: Texture, overlap: AdditiveOverlap | null): { group: Group; disposeGeometry: () => void; disposeMaterials: () => void } {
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
        const addMeshes = (): Mesh[] => mats.map((mat) => {
            const mesh = new Mesh(geo, mat);
            mesh.frustumCulled = false;
            group.add(mesh);
            return mesh;
        });
        addMeshes();
        // 畫特效時場景緩衝多接一張附件（AdditiveOverlap），驅動程式要為那種輸出再編一次：兩種都先畫過，不然頓在開戰頭幾秒。
        // 同一個位置的透明物件照建立順序畫，所以頭尾兩個網格各接、拆一次，扣光的那一張排最後
        if (overlap) {
            const meshes = addMeshes();
            meshes[0].onBeforeRender = () => overlap.begin(true);
            meshes[meshes.length - 1].onAfterRender = () => overlap.end();
            const settle = overlap.createMesh();
            settle.visible = true;
            group.add(settle);
        }
        // 特效權重變體（一支 program；混合狀態不進編譯鍵）
        const weight = createWeightMaterial(new Array<Texture | null>(R3D_BRIDGE.BATCH_TEXTURES).fill(dummyTexture), this.reveal, warm.uniforms, drape);
        mats.push(weight);
        const weightMesh = new Mesh(geo, weight);
        weightMesh.frustumCulled = false;
        group.add(weightMesh);
        return {
            group,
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

const EMPTY_RANGES: readonly number[] = [];

export class BridgeLayer {
    public readonly group = new Group();
    private readonly live: BridgeBatch;
    private readonly retained: BridgeBatch;
    private readonly drape: BridgeBatch;
    private readonly overlapMesh: Mesh | null;
    private readonly ranges: number[] = [];
    private readonly surfaceTiles: Readonly<RenderOp>[] = [];
    private lastOrder = -1;
    private submitted = 0;
    private capture: BridgeCapture | null = null;

    constructor(private readonly textures: BridgeTextures, reveal = new RevealZones(),
        private readonly overlap: AdditiveOverlap | null = null) {
        this.live = new BridgeBatch(textures, reveal);
        this.retained = new BridgeBatch(textures, reveal);
        this.drape = new BridgeBatch(textures, reveal, true);
        this.drape.bindDrape();
        this.live.sortId = this.retained.sortId = this.drape.sortId = this.live.mesh.id;
        this.group.add(this.live.group, this.retained.group, this.drape.group);
        this.overlapMesh = overlap?.createMesh() ?? null;
        if (overlap && this.overlapMesh) {
            this.overlapMesh.renderOrder = R3D_BRIDGE.ADD_OVERLAP_ORDER;
            this.group.add(this.overlapMesh);
            const enabled = () => !!this.overlapMesh?.visible;
            const last = () => this.lastOrder;
            this.live.callbacks(overlap, enabled, last);
            this.retained.callbacks(overlap, enabled, last);
            this.drape.callbacks(overlap, enabled, last);
        }
    }

    public get mesh(): Mesh { return this.live.mesh; }
    public corner(i: number, c: number, retained = false): { x: number; y: number } {
        return (retained ? this.retained : this.live).corner(i, c);
    }
    public drawOrder(retained = false): Uint32Array { return (retained ? this.retained : this.live).drawOrder(); }
    public setLook(look: LookState): void { this.live.setLook(look); }

    public invalidate(): void {
        this.live.invalidate();
        this.retained.invalidate();
        this.drape.invalidate();
        this.capture?.invalidate();
    }

    public sync(frame: BridgeFrame, crop: number | null = null, capture?: BridgeCapture, layout?: HexLayout): void {
        this.textures.beginFrame();
        if (capture && layout) {
            this.capture = capture;
            this.textures.retainedSources = capture.sources;
            this.ranges.length = 0;
            this.surfaceTiles.length = 0;
            const seq = capture.sequence;
            for (let i = 0; i < seq.count; i++) {
                const span = seq.at(i);
                if (span.frame === frame) this.ranges.push(span.end);
                if (span.tile) this.surfaceTiles.push(span.tile);
            }
            this.live.sync(frame, crop, this.ranges, null);
            if (capture.retainedChanged) this.retained.sync(capture.retained, crop, EMPTY_RANGES, null);
            this.drape.setDrapeLayout(layout, crop);
            this.drape.sync(capture.surface, null, null, capture.surfaceMembers, this.surfaceTiles);
            this.live.beginSchedule();
            this.retained.beginSchedule();
            this.drape.beginSchedule();
            let order = 0, tileIndex = 0;
            for (let i = 0; i < seq.count; i++) {
                const span = seq.at(i);
                const batch = span.frame === frame ? this.live : span.tile ? this.drape : this.retained;
                order = batch.schedule(span.start, span.end, order, span.tile, span.tile ? tileIndex++ : 0);
            }
            this.lastOrder = order - 1;
            this.submitted = this.live.scheduledQuads + this.retained.scheduledQuads + this.drape.scheduledQuads;
            this.live.finishSchedule();
            this.retained.finishSchedule();
            this.drape.finishSchedule();
        } else {
            this.live.sync(frame, crop, null, null);
            this.lastOrder = this.live.mesh.geometry.groups.length - 1;
            this.submitted = frame.count;
        }
        if (this.overlapMesh) this.overlapMesh.visible = this.lastOrder >= 0 &&
            (this.live.hasAdditive || this.retained.hasAdditive || (this.drape.scheduledQuads > 0 && this.drape.hasAdditive));
        this.textures.endFrame();
    }

    public info(): BridgeLayerInfo {
        const info = this.live.info(), cached = this.retained.info();
        info.quads = this.submitted;
        info.runs = this.lastOrder + 1;
        info.nonBlit += cached.nonBlit;
        info.badClip += cached.badClip;
        info.badBlend += cached.badBlend;
        info.badState += cached.badState;
        return info;
    }

    public setFxWeight(enabled: boolean): void {
        this.live.setFxWeight(enabled);
        this.retained.setFxWeight(enabled);
        this.drape.setFxWeight(enabled);
    }

    public setDrawn(drawn: boolean): void {
        this.group.traverse((o) => { o.layers.mask = drawn ? 1 : 0; });
    }

    public setActive(active: boolean): void {
        this.group.visible = active;
        this.live.setActive(active);
        this.retained.setActive(active);
        this.drape.setActive(active);
        if (active) return;
        this.capture?.invalidate();
        this.submitted = 0;
        this.lastOrder = -1;
        if (this.overlapMesh) this.overlapMesh.visible = false;
    }

    public createWarmup(dummyTexture: Texture): ReturnType<BridgeBatch['createWarmup']> {
        const ordinary = this.live.createWarmup(dummyTexture, this.overlap);
        const surface = this.drape.createWarmup(dummyTexture, this.overlap);
        const group = new Group();
        surface.group.renderOrder = R3D_BRIDGE.FX_WEIGHT_ORDER;
        group.add(ordinary.group, surface.group);
        return {
            group,
            disposeGeometry: () => { ordinary.disposeGeometry(); surface.disposeGeometry(); },
            disposeMaterials: () => { ordinary.disposeMaterials(); surface.disposeMaterials(); },
        };
    }

    public dispose(): void {
        this.capture?.invalidate();
        this.textures.retainedSources = null;
        this.live.dispose();
        this.retained.dispose();
        this.drape.dispose();
        this.group.clear();
    }
}
