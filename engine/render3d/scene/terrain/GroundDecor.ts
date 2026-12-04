// ╔══════════════════════════════════════════════════════════╗
// ║  GroundDecor — 地表小物件的直立小圖（RenderSpec §15，G1）  ║
// ║  職責：目前地形各變體的小圖合入一個 InstancedMesh。        ║
// ║  上游：TERRAIN_AMBIENCE 定義擺放；影格讀 ObstacleSpriteStore║
// ║  （舊版同一批圖）；貼圖向 BridgeTextures 借；TerrainMesh   ║
// ║  按 TERRAIN op 順序提供原本就上傳的矩陣、顏色與 aTile。    ║
// ║  [ARCH] 每個 instance 對應一格；頂點著色器只畫該格變體，  ║
// ║  並跳過障礙物格。只跟隨矩陣的格頂位移，不吃柱深縮放。    ║
// ║  [ARCH] 直立面站在小圖下緣那條地面線（不是錨點），不然    ║
// ║  錨點以下會被格頂的深度擋掉；投回螢幕和舊版同一點。      ║
// ║  [ARCH] 貼圖不歸本檔：每幀重新借，快取因此不會把它丟掉，  ║
// ║  context 還原後自動換成重傳的那張。                      ║
// ║  [ARCH] 吃場景光、測試深度，唯讀單位模板；不寫深度、      ║
// ║  不投影。同格由遠到近排好；釋放只放自己的幾何與材質。    ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshLambertMaterial, NotEqualStencilFunc, Vector3, type InstancedBufferAttribute, type Texture } from 'three';
import { R3D_GROUND_DECOR, R3D_STENCIL } from '../../../../constants/render3d';
import { TERRAIN_SKIN } from '../../../../constants/terrain';
import { MATERIAL_CONFIG } from '../../../../data/vfx/materialConfig';
import { TERRAIN_AMBIENCE } from '../../../../data/vfx/terrainAmbience';
import type { TerrainAmbienceBiome } from '../../../../types';
import type { obstacleSpriteStore } from '../../../renderers/grid/ObstacleSpriteStore';
import { WorldSpace } from '../../WorldSpace';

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

interface Placement { x: number; y: number; type: string; scale: number; frame: number }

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
    const variants: number[] = [];
    const point = new Vector3();
    let image: HTMLImageElement | null = null;
    for (let variant = 0; variant < MATERIAL_CONFIG.terrain.grain.variants; variant++) {
        // 不寫深度：同一格裡先畫遠的
        const spots = [...groundDecorPlacements(biome, variant)].sort((a, b) => a.y - b.y);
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
                variants.push(variant + 1);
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
    geometry.setAttribute('aDecorVariant', new Float32BufferAttribute(variants, 1));
    return { geometry, image };
}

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
            .replace('#include <common>', '#include <common>\nattribute vec3 aTile;\nattribute float aDecorVariant;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y /= instanceMatrix[1].y;')
            .replace('#include <project_vertex>', `#include <project_vertex>
                if (aTile.z != aDecorVariant) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            `);
        // 貼圖沒有 mip、手機上縮得很小：像素內取四點平均，鏡頭動時邊緣不閃。取樣已解碼成線性、仍是預乘的，除以 alpha 還原（同 bridgeShader 的假設）
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            vec2 decorDx = dFdx(vMapUv), decorDy = dFdy(vMapUv);
            vec4 decorTexel = 0.25 * (
                texture2D(map, vMapUv + 0.125 * decorDx + 0.375 * decorDy) +
                texture2D(map, vMapUv - 0.375 * decorDx + 0.125 * decorDy) +
                texture2D(map, vMapUv + 0.375 * decorDx - 0.125 * decorDy) +
                texture2D(map, vMapUv - 0.125 * decorDx - 0.375 * decorDy));
            decorTexel.rgb /= max(decorTexel.a, ${DECOR_MIN_ALPHA});
            diffuseColor *= decorTexel;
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

    public syncFrom(terrain: InstancedMesh, tileData: InstancedBufferAttribute): void {
        if (!this.mesh) return;
        this.bindTexture();
        this.mesh.borrow(terrain, tileData);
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
