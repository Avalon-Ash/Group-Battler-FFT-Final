// ╔══════════════════════════════════════════════════════════╗
// ║  UnitOutline — 3D 主角的金色實線與光暈                      ║
// ║  上游：UnitLayer 以 outlineKindOf 決定誰有；外觀讀 UNIT_OUTLINE。║
// ║  [ARCH] 沿用本體的世界矩陣、骨架與透明裁切。兩圈在正交投影後 ║
// ║  沿 UNIT_OUTLINE_SAMPLES 個方向實例化偏移，寬度用畫布 CSS px。║
// ║  [ARCH] 剪影之後依序畫本體遮罩、實線、光暈，都不測不寫深度。 ║
// ║  只讀寫 R3D_STENCIL.OUTLINE，已標記的像素不再上色（§15）。  ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AlwaysStencilFunc,
    type BufferGeometry,
    InstancedBufferGeometry,
    type Material,
    Mesh,
    MeshBasicMaterial,
    type MeshToonMaterial,
    NotEqualStencilFunc,
    type Object3D,
    ReplaceStencilOp,
    type SkinnedMesh,
    Vector2,
} from 'three';
import { UNIT_OUTLINE, UNIT_OUTLINE_SAMPLES } from '../../../../constants/hud';
import { R3D_STENCIL, R3D_UNIT } from '../../../../constants/render3d';
import type { outlineKindOf } from '../../../renderers/units/UnitOutlinePass';

type OutlineKind = NonNullable<ReturnType<typeof outlineKindOf>>;

interface OutlinePass {
    readonly material: Material;
    readonly renderOrder: number;
    readonly expanded: boolean;
}

const PROJECT_VERTEX = '#include <project_vertex>';
const SAMPLE_STEP_RAD = 2 * Math.PI / UNIT_OUTLINE_SAMPLES;

/** 裁切座標橫跨 2；正交相機的 w 是 1。 */
export function outlineOffsetNdc(widthCssPx: number, canvasCssSize: number): number {
    return canvasCssSize > 0 ? 2 * widthCssPx / canvasCssSize : 0;
}

export class UnitOutline {
    private readonly ndcPerCssPx = { value: new Vector2() };
    private readonly passes = new Map<MeshToonMaterial, Map<OutlineKind, readonly OutlinePass[]>>();
    private readonly expandedGeometries = new Map<BufferGeometry, InstancedBufferGeometry>();

    public setCanvasSize(width: number, height: number): void {
        this.ndcPerCssPx.value.set(outlineOffsetNdc(1, width), outlineOffsetNdc(1, height));
    }

    public addMeshes(
        body: Object3D, bodyMaterial: MeshToonMaterial, prototypeMaterial: MeshToonMaterial, kind: OutlineKind, parent: Object3D,
    ): Mesh[] {
        const meshes: Mesh[] = [];
        const passes = this.passesFor(prototypeMaterial, kind);
        body.traverse((source) => {
            if (!(source instanceof Mesh) || source.material !== bodyMaterial) return;
            for (const pass of passes) {
                const mesh = source.clone(false);
                if (pass.expanded) mesh.geometry = this.expandedGeometryFor(source.geometry);
                mesh.material = pass.material;
                mesh.layers.set(0);
                mesh.castShadow = false;
                mesh.receiveShadow = false;
                mesh.frustumCulled = false;
                mesh.renderOrder = pass.renderOrder;
                mesh.matrixWorldAutoUpdate = false;
                mesh.morphTargetInfluences = source.morphTargetInfluences;
                mesh.onBeforeRender = () => {
                    // 場景已更新本體的矩陣。沿用它的變換，也讓分開掛載的骨架網格使用同一個綁定反矩陣。
                    mesh.matrixWorld.copy(source.matrixWorld);
                    const skinned = mesh as SkinnedMesh;
                    if (skinned.isSkinnedMesh) skinned.bindMatrixInverse.copy((source as SkinnedMesh).bindMatrixInverse);
                };
                parent.add(mesh);
                meshes.push(mesh);
            }
        });
        return meshes;
    }

    public addWarmupMeshes(body: Object3D, bodyMaterial: MeshToonMaterial, prototypeMaterial: MeshToonMaterial, parent: Object3D): void {
        for (const kind of Object.keys(UNIT_OUTLINE) as OutlineKind[]) {
            this.addMeshes(body, bodyMaterial, prototypeMaterial, kind, parent);
        }
    }

    public disposeGeometries(): void {
        for (const geometry of this.expandedGeometries.values()) {
            // 先解除借來的索引與頂點屬性，免得 three 連本體的 GPU 緩衝一起刪。
            geometry.setIndex(null);
            geometry.attributes = {};
            geometry.dispose();
        }
        this.expandedGeometries.clear();
    }

    public disposeMaterials(): void {
        for (const byKind of this.passes.values()) {
            for (const passes of byKind.values()) {
                for (const pass of passes) pass.material.dispose();
            }
        }
        this.passes.clear();
    }

    private expandedGeometryFor(source: BufferGeometry): InstancedBufferGeometry {
        const cached = this.expandedGeometries.get(source);
        if (cached) return cached;
        const geometry = new InstancedBufferGeometry();
        geometry.setIndex(source.getIndex());
        for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
        geometry.morphAttributes = source.morphAttributes;
        geometry.morphTargetsRelative = source.morphTargetsRelative;
        geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
        geometry.instanceCount = UNIT_OUTLINE_SAMPLES;
        this.expandedGeometries.set(source, geometry);
        return geometry;
    }

    private passesFor(body: MeshToonMaterial, kind: OutlineKind): readonly OutlinePass[] {
        let byKind = this.passes.get(body);
        if (!byKind) {
            byKind = new Map();
            this.passes.set(body, byKind);
        }
        const cached = byKind.get(kind);
        if (cached) return cached;
        const style = UNIT_OUTLINE[kind];
        const passes = [
            this.createPass(body, style.COLOR, style.ALPHA, null, R3D_UNIT.OUTLINE_MASK_RENDER_ORDER),
            this.createPass(body, style.COLOR, style.ALPHA, style.WIDTH_PX, R3D_UNIT.OUTLINE_LINE_RENDER_ORDER),
            this.createPass(body, style.COLOR, style.ALPHA * style.GLOW_ALPHA, style.GLOW_WIDTH_PX, R3D_UNIT.OUTLINE_GLOW_RENDER_ORDER),
        ];
        byKind.set(kind, passes);
        return passes;
    }

    private createPass(body: MeshToonMaterial, color: string, opacity: number, width: number | null, renderOrder: number): OutlinePass {
        const expanded = width !== null;
        const material = new MeshBasicMaterial({
            color,
            opacity,
            side: body.side,
            map: body.alphaTest > 0 ? body.map : null,
            alphaTest: body.alphaTest,
            transparent: true,
            forceSinglePass: true,
            colorWrite: expanded,
            depthTest: false,
            depthWrite: false,
            stencilWrite: true,
            stencilFunc: expanded ? NotEqualStencilFunc : AlwaysStencilFunc,
            stencilRef: R3D_STENCIL.OUTLINE,
            stencilFuncMask: R3D_STENCIL.OUTLINE,
            stencilWriteMask: R3D_STENCIL.OUTLINE,
            stencilZPass: ReplaceStencilOp,
            fog: false,
            toneMapped: false,
        });
        material.onBeforeCompile = (shader) => {
            if (material.alphaTest > 0) {
                // 裁切照本體的貼圖 alpha。通過裁切後才使用輪廓自己的顏色與不透明度。
                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <map_fragment>', `
                        diffuseColor.a = 1.0;
                        #ifdef USE_MAP
                            diffuseColor.a = texture2D(map, vMapUv).a;
                        #endif
                    `)
                    .replace('#include <alphatest_fragment>', '$&\n diffuseColor.a = opacity;');
            }
            if (width === null) return;
            if (!shader.vertexShader.includes(PROJECT_VERTEX)) throw new Error('UnitOutline: project_vertex missing');
            shader.uniforms.outlineNdcPerCssPx = this.ndcPerCssPx;
            shader.uniforms.outlineWidthCssPx = { value: width };
            shader.vertexShader = `
                uniform vec2 outlineNdcPerCssPx;
                uniform float outlineWidthCssPx;
            ` + shader.vertexShader.replace(PROJECT_VERTEX, `
                ${PROJECT_VERTEX}
                float angle = float(gl_InstanceID) * ${SAMPLE_STEP_RAD};
                gl_Position.xy += vec2(cos(angle), sin(angle)) * outlineNdcPerCssPx * outlineWidthCssPx;
            `);
        };
        material.customProgramCacheKey = () => expanded ? 'unit-outline-expanded' : 'unit-outline-mask';
        return { material, renderOrder, expanded };
    }
}
