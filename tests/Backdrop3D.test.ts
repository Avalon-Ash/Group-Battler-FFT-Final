import { describe, expect, it } from 'vitest';
import { Color, Scene } from 'three';
import { R3D_BIOME_PARAM, R3D_SKY } from '../constants/render3d';
import { SCENE_DB } from '../data/scenes';
import { createBackdrop3D } from '../engine/render3d/scene/Backdrop3D';

describe('Backdrop3D', () => {
    it('每個地形都有自己的天空；轉場中換地形直接套用', () => {
        const backdrop = createBackdrop3D(new Scene(), '')!;
        for (const theme of SCENE_DB) {
            backdrop.setTheme(theme, 0, true);
            const want = R3D_SKY[theme.textureType];
            expect(backdrop.mesh.material.uniforms.uHaze.value).toEqual(new Color(want.haze));
            expect(backdrop.mesh.material.uniforms.uSky.value.toArray()).toEqual([...want.sky]);
        }
        backdrop.dispose();
    });

    it('改尺寸、移鏡頭不重建；畫在不透明物件之後，不寫深度與模板', () => {
        const backdrop = createBackdrop3D(new Scene(), '')!;
        const { geometry, material } = backdrop.mesh;
        backdrop.setSize(800, 450);
        backdrop.setView(3, 4, 5);
        expect(material.uniforms.uSize.value.toArray()).toEqual([800, 450]);
        expect(material.uniforms.uPan.value.toArray()).toEqual([3, 4]);
        expect(backdrop.mesh.geometry).toBe(geometry);
        expect(backdrop.mesh.renderOrder).toBeGreaterThan(0);
        expect(material.depthTest).toBe(true);
        expect(material.depthWrite || material.stencilWrite || material.fog || material.transparent || backdrop.mesh.castShadow).toBe(false);
        backdrop.dispose();
    });

    it('換地形時顏色照群系的時鐘內插', () => {
        const backdrop = createBackdrop3D(new Scene(), '')!;
        const [from, to] = SCENE_DB;
        backdrop.setTheme(from, 0, false);
        backdrop.setTheme(to, 0, false);
        backdrop.setTheme(to, R3D_BIOME_PARAM.BLEND_S / 2, false);
        const mid = new Color(R3D_SKY[from.textureType].deep).lerp(new Color(R3D_SKY[to.textureType].deep), 0.5);
        expect(backdrop.mesh.material.uniforms.uDeep.value).toEqual(mid);
        backdrop.dispose();
    });

    it('keeps the existing background when disabled and disposes both resources', () => {
        const scene = new Scene();
        const background = scene.background;
        expect(createBackdrop3D(scene, '?backdrop=0')).toBeNull();
        expect(scene.children).toHaveLength(0);
        expect(scene.background).toBe(background);

        const backdrop = createBackdrop3D(scene, '')!;
        const released: string[] = [];
        backdrop.mesh.geometry.addEventListener('dispose', () => released.push('geometry'));
        backdrop.mesh.material.addEventListener('dispose', () => released.push('material'));
        backdrop.dispose();
        expect(released).toEqual(['geometry', 'material']);
        expect(scene.children).toHaveLength(0);
    });
});
