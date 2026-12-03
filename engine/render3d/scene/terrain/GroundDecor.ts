// ╔══════════════════════════════════════════════════════════╗
// ║  GroundDecor — 程序化地表小物件（RenderSpec §15，G1）     ║
// ║  職責：目前地形各變體的模型合入一個 InstancedMesh。        ║
// ║  上游：TERRAIN_AMBIENCE 定義擺放；TerrainMesh 按 TERRAIN  ║
// ║  op 順序提供原本就上傳的矩陣、顏色與 aTile。              ║
// ║  [ARCH] 每個 instance 對應一格；頂點著色器只畫該格變體，  ║
// ║  並跳過障礙物格。只跟隨矩陣的格頂位移，不吃柱深縮放。    ║
// ║  [ARCH] 吃場景光、測試深度，唯讀單位模板；不寫深度、      ║
// ║  不投影。配件無貼圖，重建只釋放自己持有的幾何與材質。    ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, MeshLambertMaterial, NotEqualStencilFunc, Vector3, type InstancedBufferAttribute } from 'three';
import { R3D_GROUND_DECOR, R3D_STENCIL } from '../../../../constants/render3d';
import { MATERIAL_CONFIG } from '../../../../data/vfx/materialConfig';
import { TERRAIN_AMBIENCE } from '../../../../data/vfx/terrainAmbience';
import type { TerrainAmbienceBiome } from '../../../../types';
import { floatXorHash2 } from '../../../math/hash';
import { WorldSpace } from '../../WorldSpace';

type Shape = (typeof R3D_GROUND_DECOR.SHAPES)[keyof typeof R3D_GROUND_DECOR.SHAPES];
const shapes: Readonly<Record<string, Shape | undefined>> = R3D_GROUND_DECOR.SHAPES;

export function groundDecorPlacements(biome: TerrainAmbienceBiome, variant: number): readonly { x: number; y: number; type: string; scale: number }[] {
    const { detail, decor } = TERRAIN_AMBIENCE[biome];
    const profile = detail.kind === 'GRASS' ? { ...detail.decor, spots: detail.tufts } : decor;
    if (!profile) return [];
    const { spots, countByVariant, type, scale } = profile;
    const start = variant % spots.length;
    const points = [...spots.slice(start), ...spots.slice(0, start)];
    return points.slice(0, countByVariant[variant % countByVariant.length]).map(({ x, y }) => ({ x, y, type, scale }));
}

function buildGeometry(biome: TerrainAmbienceBiome): BufferGeometry | null {
    const positions: number[] = [];
    const colors: number[] = [];
    const variants: number[] = [];
    const anchor = new Vector3();
    const point = new Vector3();
    const tint = new Color();
    for (let variant = 0; variant < MATERIAL_CONFIG.terrain.grain.variants; variant++) {
        for (const [slot, spot] of groundDecorPlacements(biome, variant).entries()) {
            const shape = shapes[spot.type];
            if (!shape) continue;
            const jitter = floatXorHash2(variant, slot, R3D_GROUND_DECOR.SIZE_SEED);
            const scale = spot.scale * R3D_GROUND_DECOR.SIZE_SCALE * (1 + R3D_GROUND_DECOR.SIZE_JITTER * (2 * jitter - 1));
            const root = new Color(shape.root);
            const tip = new Color(shape.tip);
            WorldSpace.fromProjected(spot.x, spot.y, R3D_GROUND_DECOR.LIFT_PX, anchor);
            for (const [x, z, halfWidth, height, halfDepth, lean] of shape.parts) {
                const rings = shape.rings.map(([level, radius]) => Array.from({ length: shape.facets }, (_, i) => {
                    const angle = (i + jitter) * 2 * Math.PI / shape.facets;
                    return WorldSpace.fromUnprojected(
                        (x + lean * level + Math.cos(angle) * radius * halfWidth) * scale,
                        (z + Math.sin(angle) * radius * halfDepth) * scale,
                        level * height * scale,
                        new Vector3(),
                    );
                }));
                const push = (ring: number, corner: number): void => {
                    point.copy(rings[ring][corner]).add(anchor);
                    positions.push(point.x, point.y, point.z);
                    tint.copy(root).lerp(tip, shape.rings[ring][0]);
                    colors.push(tint.r, tint.g, tint.b);
                    variants.push(variant + 1);
                };
                for (let ring = 1; ring < rings.length; ring++) {
                    for (let i = 0; i < shape.facets; i++) {
                        const next = (i + 1) % shape.facets;
                        push(ring - 1, i); push(ring, i); push(ring - 1, next);
                        if (shape.rings[ring][1] > 0) {
                            push(ring - 1, next); push(ring, i); push(ring, next);
                        }
                    }
                }
                const top = rings.length - 1;
                if (shape.rings[top][1] > 0) {
                    for (let i = 1; i < shape.facets - 1; i++) {
                        push(top, 0); push(top, i + 1); push(top, i);
                    }
                }
            }
        }
    }
    if (positions.length === 0) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('aDecorVariant', new Float32BufferAttribute(variants, 1));
    geometry.computeVertexNormals();
    return geometry;
}

function createMaterial(): MeshLambertMaterial {
    const material = new MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        stencilWrite: true,
        stencilWriteMask: 0,
        stencilFunc: NotEqualStencilFunc,
        stencilFuncMask: R3D_STENCIL.UNIT,
        stencilRef: R3D_STENCIL.UNIT,
    });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec3 aTile;\nattribute float aDecorVariant;')
            .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.y *= instanceMatrix[1].y;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y /= instanceMatrix[1].y;')
            .replace('#include <project_vertex>', `#include <project_vertex>
                if (aTile.z != aDecorVariant) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            `);
    };
    return material;
}

class GroundDecorMesh extends InstancedMesh<BufferGeometry, MeshLambertMaterial> {
    private readonly ownMatrix = this.instanceMatrix;

    public borrow(terrain: InstancedMesh, tileData: InstancedBufferAttribute): void {
        if (this.instanceMatrix !== terrain.instanceMatrix) {
            this.instanceMatrix = terrain.instanceMatrix;
            this.geometry.setAttribute('aTile', tileData);
        }
        this.instanceColor = terrain.instanceColor;
        this.count = terrain.count;
    }

    public override dispose(): void {
        // three 會刪除 dispose 時仍綁在 mesh / geometry 的緩衝；借來的由 TerrainMesh 管。
        this.instanceMatrix = this.ownMatrix;
        this.instanceColor = null;
        this.geometry.deleteAttribute('aTile');
        this.geometry.dispose();
        super.dispose();
    }
}

export class GroundDecor {
    private readonly material = createMaterial();
    private mesh: GroundDecorMesh | null = null;

    public rebuild(biome: TerrainAmbienceBiome): GroundDecorMesh | null {
        this.releaseMesh();
        const geometry = buildGeometry(biome);
        if (!geometry) return null;
        const mesh = new GroundDecorMesh(geometry, this.material, 0);
        mesh.name = 'groundDecor';
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.renderOrder = R3D_GROUND_DECOR.RENDER_ORDER;
        this.mesh = mesh;
        return mesh;
    }

    public syncFrom(terrain: InstancedMesh, tileData: InstancedBufferAttribute): void {
        this.mesh?.borrow(terrain, tileData);
    }

    private releaseMesh(): void {
        this.mesh?.removeFromParent();
        this.mesh?.dispose();
        this.mesh = null;
    }

    public dispose(): void {
        this.releaseMesh();
        this.material.dispose();
    }
}
