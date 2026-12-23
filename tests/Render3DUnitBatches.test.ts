// 單位合批（engine/render3d/scene/units/UnitBatches，ADR 0043）：哪些單位進合批、骨頭資料寫對、容量長大、著色器取代對得上現在這版 three。
// 畫出來和逐隻畫一不一樣是實跑比的（docs/archive/plans/render-arch/unit-batch-compare.md）。
import { describe, it, expect } from 'vitest';
import {
    Bone, BoxGeometry, BufferAttribute, Color, Group, InstancedBufferGeometry, Mesh, MeshToonMaterial, ShaderLib, Skeleton, SkinnedMesh,
    type DataTexture, type Material, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three';
import { R3D_UNIT } from '../constants/render3d';
import { UnitBatches, type UnitBatchItem } from '../engine/render3d/scene/units/UnitBatches';
import { applyUnitShading } from '../engine/render3d/scene/units/UnitMaterial';
import type { UnitPrototype } from '../engine/render3d/scene/units/UnitModelSource';

function prototypeOf(): UnitPrototype {
    const geometry = new BoxGeometry(1, 2, 1);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(count * 4), 4));
    const weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) weight[i * 4] = 1;
    geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4));
    const material = new MeshToonMaterial();
    applyUnitShading(material);
    const bones = [new Bone(), new Bone()];
    bones[0].add(bones[1]);
    const mesh = new SkinnedMesh(geometry, material);
    const root = new Group();
    root.add(bones[0], mesh);
    mesh.bind(new Skeleton(bones));
    return { root, clips: {}, material, kept: 0, triangles: 12 };
}

function itemOf(proto: UnitPrototype, x: number): UnitBatchItem {
    const src = proto.root.children[1] as SkinnedMesh;
    const bones = [new Bone(), new Bone()];
    bones[0].add(bones[1]);
    bones[0].position.x = x;
    const mesh = new SkinnedMesh(src.geometry, proto.material.clone());
    mesh.bind(new Skeleton(bones, [src.matrixWorld.clone(), src.matrixWorld.clone()]));
    bones[0].updateMatrixWorld(true);
    return { prototype: proto, mesh, xray: new Mesh(src.geometry), opaque: true, light: 0.25, hue: 135, xrayOn: false, xrayColor: new Color(0.1, 0.2, 0.3) };
}

const sync = (b: UnitBatches, items: UnitBatchItem[]) => b.sync({ forEachBatchable: (visit) => items.forEach(visit) });
const meshes = (b: UnitBatches) => b.group.children as Mesh[];
const geo = (m: Mesh) => m.geometry as InstancedBufferGeometry;

function compiled(material: Material, lib: { vertexShader: string; fragmentShader: string }): WebGLProgramParametersWithUniforms {
    const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, null as unknown as WebGLRenderer);
    return shader;
}

describe('UnitBatches', () => {
    it('不透明的進合批、自己的網格退出相機的 layer；淡出中的照舊逐隻畫，回來時又進合批', () => {
        const proto = prototypeOf();
        const batches = new UnitBatches();
        const a = itemOf(proto, 1);
        const b = itemOf(proto, 2);
        b.opaque = false;
        sync(batches, [a, b]);
        expect(batches.count).toBe(1);
        expect(a.mesh.layers.mask).toBe(0);
        expect(a.xray.layers.mask).toBe(0);
        expect(b.mesh.layers.mask).toBe(1);
        const [body, xray] = meshes(batches);
        expect(geo(body).instanceCount).toBe(1);
        expect(xray.visible).toBe(false);
        b.opaque = true;
        sync(batches, [a, b]);
        expect(b.mesh.layers.mask).toBe(0);
        expect(geo(body).instanceCount).toBe(2);
        sync(batches, []);
        expect(batches.count).toBe(0);
        expect(body.visible).toBe(false);
    });

    it('骨頭矩陣依序寫進資料貼圖，實例屬性指到自己的起點；剪影只收要顯示的', () => {
        const proto = prototypeOf();
        const batches = new UnitBatches();
        const a = itemOf(proto, 3);
        const b = itemOf(proto, 7);
        b.xrayOn = true;
        sync(batches, [a, b]);
        const [body, xray] = meshes(batches);
        const unit = geo(body).getAttribute('aUnit');
        expect([unit.getX(0), unit.getX(1)]).toEqual([0, 2]);
        expect(unit.getY(0)).toBeCloseTo(0.25, 5);
        expect(geo(xray).instanceCount).toBe(1);
        expect(geo(xray).getAttribute('aUnit').getX(0)).toBe(2);
        expect(geo(xray).getAttribute('aTint').getZ(0)).toBeCloseTo(0.3, 5);
        const shader = compiled(body.material as Material, ShaderLib.toon);
        const tex = (shader.uniforms.uUnitBones as { value: DataTexture }).value;
        const data = tex.image.data as Float32Array;
        expect(data[12]).toBeCloseTo(3, 5);
        expect(data[2 * 16 + 12]).toBeCloseTo(7, 5);
    });

    it('同一個模型超過一次配置的容量：全部畫到、骨頭資料沒掉、不釋放和原型共用的幾何', () => {
        const proto = prototypeOf();
        const batches = new UnitBatches();
        const n = R3D_UNIT.BATCH_CAPACITY_STEP * 2 + 5;
        const items = Array.from({ length: n }, (_, i) => itemOf(proto, i));
        let disposed = 0;
        (proto.root.children[1] as SkinnedMesh).geometry.addEventListener('dispose', () => disposed++);
        sync(batches, items);
        const [body] = meshes(batches);
        expect(geo(body).instanceCount).toBe(n);
        const unit = geo(body).getAttribute('aUnit');
        const shader = compiled(body.material as Material, ShaderLib.toon);
        const data = (shader.uniforms.uUnitBones as { value: DataTexture }).value.image.data as Float32Array;
        for (let i = 0; i < n; i++) expect(data[unit.getX(i) * 16 + 12]).toBeCloseTo(i, 4);
        batches.dispose();
        expect(disposed).toBe(0);
        expect(batches.group.children.length).toBe(0);
    });

    it('暖機中場上沒有單位也留一個實例可畫；暖機後回到場上的隻數', () => {
        const proto = prototypeOf();
        const batches = new UnitBatches();
        const warm = batches.warmupMeshes(proto);
        expect(warm).toHaveLength(2);
        sync(batches, []); // 暖機那次 render 會先觸發 scene.onBeforeRender
        expect(warm.map((m) => geo(m).instanceCount)).toEqual([1, 1]);
        batches.endWarmup();
        expect(warm.map((m) => geo(m).instanceCount)).toEqual([0, 0]);
        sync(batches, [itemOf(proto, 1), itemOf(proto, 2)]);
        expect(warm.map((m) => geo(m).instanceCount)).toEqual([2, 0]);
    });

    it('三個著色器的取代在現在這版 three 都找得到目標（找不到會丟例外）', () => {
        const proto = prototypeOf();
        const batches = new UnitBatches();
        sync(batches, [itemOf(proto, 0)]);
        const [body, xray] = meshes(batches);
        const toon = compiled(body.material as Material, ShaderLib.toon);
        expect(toon.vertexShader).toContain('unitSkinMatrix');
        expect(toon.fragmentShader).toContain('vUnitLight');
        expect(toon.fragmentShader).toContain('unitAo');
        expect(compiled(body.customDepthMaterial!, ShaderLib.depth).vertexShader).toContain('unitSkin()');
        expect(compiled(xray.material as Material, ShaderLib.basic).fragmentShader).toContain('vUnitTint');
    });
});
