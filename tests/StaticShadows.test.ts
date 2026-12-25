import { describe, expect, it } from 'vitest';
import { BufferGeometry, DirectionalLight, Group, InstancedMesh, MeshBasicMaterial, Scene, type Material, type Mesh, type WebGLRenderer } from 'three';
import { StaticShadows } from '../engine/render3d/lighting/StaticShadows';
import { R3D_SHADOW } from '../constants/render3d';

function setup() {
    const sun = new DirectionalLight();
    const shadows = new StaticShadows(sun);
    const caster = new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial(), 4);
    caster.count = 4;
    new Group().add(caster);
    const paste = shadows.group.children[0] as Mesh;
    // 存檔要 GL；這裡只看狀態：blit 被叫到就當成功
    let saves = 0;
    const gl = { blitFramebuffer: () => { saves++; } };
    const renderer = {
        properties: { get: () => ({ __webglFramebuffer: {} }) }, state: { bindFramebuffer: () => undefined }, initRenderTarget: () => undefined, getContext: () => gl,
    } as unknown as WebGLRenderer;
    sun.shadow.map = {} as never;
    const frame = (clock = 0) => {
        shadows.update([caster], clock);
        paste.onBeforeShadow(renderer, new Scene(), sun.shadow.camera, sun.shadow.camera, paste.geometry, paste.material as Material, null as never);
        return { redraw: caster.castShadow, pasted: paste.geometry.drawRange.count > 0 };
    };
    return { frame, caster, shadows, sun, saves: () => saves };
}

const REDRAW = { redraw: true, pasted: false };
const PASTE = { redraw: false, pasted: true };

describe('StaticShadows：不動的影子只畫一次', () => {
    it('第一幀重畫並存檔，之後貼回；數量或陰影範圍一變當幀就重畫', () => {
        const s = setup();
        expect(s.frame()).toEqual(REDRAW);
        expect(s.frame()).toEqual(PASTE);
        expect(s.saves()).toBe(1);
        s.caster.count = 3;
        expect(s.frame()).toEqual(REDRAW);
        expect(s.frame()).toEqual(PASTE);
        s.sun.position.x += 1;
        expect(s.frame()).toEqual(REDRAW);
    });

    it(`微動（搖動的時鐘、實例矩陣重送）最多每 ${R3D_SHADOW.STATIC_EVERY} 幀重畫一次；停下來後補到最新`, () => {
        const s = setup();
        s.frame();
        const moving = Array.from({ length: R3D_SHADOW.STATIC_EVERY * 3 }, (_, i) => s.frame(i + 1).redraw);
        expect(moving.filter(Boolean)).toHaveLength(3);
        const still = Array.from({ length: R3D_SHADOW.STATIC_EVERY + 1 }, () => s.frame(99).redraw);
        expect(still.filter(Boolean)).toHaveLength(1);
        expect(s.frame(99)).toEqual(PASTE);
        s.caster.instanceMatrix.needsUpdate = true;
        expect(Array.from({ length: R3D_SHADOW.STATIC_EVERY }, () => s.frame(99).redraw).filter(Boolean)).toHaveLength(1);
    });

    it('context 還原後存的那份沒了：重畫', () => {
        const s = setup();
        s.frame();
        s.shadows.invalidate();
        expect(s.frame()).toEqual(REDRAW);
    });
});
