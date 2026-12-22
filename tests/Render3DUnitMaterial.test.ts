/**
 * 單位的頂點遮蔽與邊緣光（開案書第 6 步 C）：
 * 合併要把 COLOR_0 帶過去（沒有頂點色的零件補白），材質的著色器修改要真的落在 three 內建的 toon 著色器上
 * （three 升級改了 chunk 時這裡會紅，而不是在畫面上悄悄失效）。
 */
import { describe, it, expect, vi } from 'vitest';
import {
    BoxGeometry, BufferAttribute, Bone, Color, Group, MeshToonMaterial, ShaderLib, Skeleton, SkinnedMesh,
    type WebGLProgramParametersWithUniforms,
} from 'three';
import { R3D_UNIT } from '../constants/render3d';
import { mergeUnit } from '../engine/render3d/scene/units/UnitMerge';
import { applyUnitShading, UNIT_NO_HUE, cloneUnitMaterial, setUnitHue, unitShading } from '../engine/render3d/scene/units/UnitMaterial';

const BOX_VERTS = 24;
const RGBA = 4;
const BAKED = 0.4;

function skinnedBox(color: 'rgba' | 'none'): { mesh: SkinnedMesh; bones: Bone[] } {
    const geo = new BoxGeometry(1, 1, 1);
    const idx = new Uint16Array(BOX_VERTS * 4);
    const wgt = new Float32Array(BOX_VERTS * 4);
    for (let i = 0; i < BOX_VERTS; i++) wgt[i * 4] = 1;
    geo.setAttribute('skinIndex', new BufferAttribute(idx, 4));
    geo.setAttribute('skinWeight', new BufferAttribute(wgt, 4));
    if (color === 'rgba') {
        const c = new Float32Array(BOX_VERTS * RGBA);
        for (let i = 0; i < BOX_VERTS; i++) c.set([BAKED, BAKED, BAKED, 1], i * RGBA);
        geo.setAttribute('color', new BufferAttribute(c, RGBA));
    }
    return { mesh: new SkinnedMesh(geo, new MeshToonMaterial()), bones: [new Bone()] };
}

describe('單位頂點色（遮蔽）的合併', () => {
    it('RGBA 的 COLOR_0 變成 RGB 帶過去；沒有頂點色的零件補白（1＝不遮蔽），每個網格都有 color', () => {
        const root = new Group();
        const bone = new Bone();
        root.add(bone);
        const material = new MeshToonMaterial();
        const a = skinnedBox('rgba').mesh;
        const b = skinnedBox('none').mesh;
        a.material = material;
        b.material = material;
        root.add(a, b);
        const skeleton = new Skeleton([bone]);
        a.bind(skeleton);
        b.bind(skeleton);
        root.updateMatrixWorld(true);
        const merged = mergeUnit(root, null);
        expect(merged).not.toBeNull();
        const color = merged!.mesh.geometry.getAttribute('color');
        expect(color.itemSize).toBe(3);
        expect(color.count).toBe(BOX_VERTS * 2);
        // 兩個零件的順序不保證：烘過的那一半是 BAKED、沒烘的那一半是 1
        const values = new Set<number>();
        for (let i = 0; i < color.count; i++) {
            values.add(Math.round(color.getX(i) * 1000) / 1000);
            expect(color.getY(i)).toBe(color.getX(i));
        }
        expect([...values].sort()).toEqual([BAKED, 1].sort());
    });
});

describe('單位材質的著色器修改', () => {
    const toon = () => ({
        uniforms: {} as Record<string, { value: unknown }>,
        vertexShader: ShaderLib.toon.vertexShader,
        fragmentShader: ShaderLib.toon.fragmentShader,
    }) as unknown as WebGLProgramParametersWithUniforms;

    it('三個 chunk 都在 three 內建的 toon 著色器上落得下去，uniform 是全場共用的那幾個物件', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const material = new MeshToonMaterial();
        applyUnitShading(material);
        expect(material.vertexColors).toBe(true);
        const shader = toon();
        material.onBeforeCompile(shader, null as never);
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
        expect(shader.fragmentShader).toContain('unitAo');
        expect(shader.fragmentShader).toContain('unitRim');
        // color_fragment 被換掉了：頂點色不會再整個乘進底色
        expect(shader.fragmentShader).not.toContain('#include <color_fragment>');
        expect(shader.uniforms.uAoStrength).toBe(unitShading.aoStrength);
        expect(shader.uniforms.uRimStrength).toBe(unitShading.rimStrength);
        expect(shader.uniforms.uRimPower).toBe(unitShading.rimPower);
        expect(shader.uniforms.uRimColor).toBe(unitShading.rimColor);
        // 材質分區：貼圖 alpha 決定金屬與發光，頂點色綠、藍決定柔高光與絨毛
        expect(shader.uniforms.uMetalSky).toBe(unitShading.metalSky);
        expect(shader.uniforms.uMetalGround).toBe(unitShading.metalGround);
        expect(shader.uniforms.uMetalGlint).toBe(unitShading.metalGlint);
        expect(shader.uniforms.uSoftGlint).toBe(unitShading.softGlint);
        expect(shader.uniforms.uFuzz).toBe(unitShading.fuzz);
        expect(shader.fragmentShader).toContain('1.0 - vColor.g');
        expect(shader.fragmentShader).toContain('1.0 - vColor.b');
    });

    it('起始值來自 R3D_UNIT；複製出來的材質仍帶著修改', () => {
        expect(unitShading.aoStrength.value).toBe(R3D_UNIT.AO_STRENGTH);
        expect(unitShading.rimStrength.value).toBe(R3D_UNIT.RIM_STRENGTH);
        expect(unitShading.rimPower.value).toBe(R3D_UNIT.RIM_POWER);
        expect(unitShading.rimColor.value.getHex()).toBe(new Color(R3D_UNIT.RIM_COLOR).getHex());
        const material = new MeshToonMaterial();
        applyUnitShading(material);
        const copy = cloneUnitMaterial(material);
        expect(copy).not.toBe(material);
        expect(copy.vertexColors).toBe(true);
        // 每份材質的換色色相是自己的：改一份不影響另一份（著色器 program 共用，快取鍵相同）
        const uniformsOf = (m: MeshToonMaterial) => { const s = toon(); m.onBeforeCompile(s, null as never); return s.uniforms; };
        setUnitHue(copy, 135);
        expect(uniformsOf(copy).uUnitHue.value).toBe(135);
        expect(uniformsOf(material).uUnitHue.value).toBe(UNIT_NO_HUE);
        expect(copy.customProgramCacheKey()).toBe(material.customProgramCacheKey());
    });
});
