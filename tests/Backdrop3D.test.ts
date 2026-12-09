import { describe, expect, it } from 'vitest';
import { Color, Scene } from 'three';
import { BACKGROUND_DRAW, BACKGROUND_FX } from '../constants';
import { R3D_BACKDROP_COLORS, R3D_BIOMES, R3D_BIOME_PARAM } from '../constants/render3d';
import { BackdropMode, SCENE_DB } from '../data/scenes';
import { createBackdrop3D } from '../engine/render3d/scene/Backdrop3D';

describe('Backdrop3D', () => {
    it('selects the static mode for every scene feature', () => {
        const scene = new Scene();
        const backdrop = createBackdrop3D(scene, '')!;
        const expected = {
            SKY_RIVER: BackdropMode.SKY_RIVER, DUNES: BackdropMode.DUNES,
            NONE: BackdropMode.STARS, CANOPY: BackdropMode.STARS,
            AURORA: BackdropMode.STARS, HEAT_WAVE: BackdropMode.STARS,
        };
        for (const theme of [...SCENE_DB, { ...SCENE_DB[0], bgFeature: 'NONE' as const }]) {
            backdrop.setTheme(theme, 0, true);
            expect(backdrop.mesh.material.uniforms.uMode.value).toBe(expected[theme.bgFeature]);
        }
        backdrop.dispose();
    });

    it('uses the shared drawing parameters and resizes without rebuilding', () => {
        const backdrop = createBackdrop3D(new Scene(), '')!;
        const { geometry, material } = backdrop.mesh;
        const u = material.uniforms;
        backdrop.setSize(800, 450);
        expect(u.uSize.value.toArray()).toEqual([800, 450]);
        expect(backdrop.mesh.geometry).toBe(geometry);
        expect(u.uFogStop.value).toBe(BACKGROUND_FX.STATIC.BG_GRAD_FOG_STOP);
        expect(u.uStarCount.value).toBe(BACKGROUND_FX.STATIC.STARS_COUNT_DEFAULT);
        expect(u.uRiverStops.value.toArray()).toEqual([BACKGROUND_DRAW.RIVER_FIRST_STOP, BACKGROUND_DRAW.RIVER_SECOND_STOP]);
        expect(material.depthWrite || material.stencilWrite || material.fog || backdrop.mesh.castShadow).toBe(false);
        backdrop.dispose();
    });

    it('blends the three scene colors on the biome clock', () => {
        const backdrop = createBackdrop3D(new Scene(), '')!;
        const [from, to] = SCENE_DB;
        backdrop.setTheme(from, 0, false);
        backdrop.setTheme(to, 0, false);
        backdrop.setTheme(to, R3D_BIOME_PARAM.BLEND_S / 2, false);
        const uniforms = backdrop.mesh.material.uniforms;
        const top = (theme: typeof from) => new Color(R3D_BIOMES[theme.textureType].background);
        const low = (theme: typeof from) => R3D_BACKDROP_COLORS[theme.textureType];
        expect(uniforms.uBackground.value).toEqual(top(from).lerp(top(to), 0.5));
        expect(uniforms.uFog.value).toEqual(new Color(low(from).low).lerp(new Color(low(to).low), 0.5));
        expect(uniforms.uHorizon.value).toEqual(new Color(low(from).horizon).lerp(new Color(low(to).horizon), 0.5));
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
