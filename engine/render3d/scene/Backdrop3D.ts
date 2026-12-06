// ╔══════════════════════════════════════════════════════════╗
// ║ Backdrop3D — 新渲染器的靜態背景（RenderSpec §15）          ║
// ║ [ARCH] 場景最先畫的單一全螢幕三角形，跟 WorldGate 暖機。 ║
// ║ 顏色取群系表 background 與 R3D_BACKDROP_COLORS，跟       ║
// ║ BiomeLook 用同一過渡與頂面亮度。                         ║
// ║ 不吃霧、不寫深度或模板、不進陰影圖。                     ║
// ╚══════════════════════════════════════════════════════════╝

import {
    BufferGeometry, Color, ColorManagement, Float32BufferAttribute, Mesh, ShaderMaterial, Vector2, Vector3, Vector4, type Scene,
} from 'three';
import { BACKGROUND_COLORS, BACKGROUND_DRAW, BACKGROUND_FX, VISUAL_MATH_PARAM } from '../../../constants';
import { R3D_BACKDROP, R3D_BACKDROP_COLORS, R3D_BIOMES } from '../../../constants/render3d';
import { BackdropMode, STATIC_BACKGROUND_MODE } from '../../../data/scenes';
import type { SceneTheme } from '../../../types';
import { advanceBiomeBlend, easeBiomeBlend, type LookState } from '../lighting/BiomeLook';
import { backdropFragment, backdropVertex } from './backdropShader';

type Mode = typeof BackdropMode[keyof typeof BackdropMode];

const ST = BACKGROUND_FX.STATIC;
const PALETTE_KEYS = ['background', 'fogColor', 'horizon'] as const;
const LUMA = ColorManagement.getLuminanceCoefficients(new Vector3());
const alphaOf = (rgba: string) => parseFloat(rgba.split(',')[3]);

function rgba(style: string): Vector4 {
    // Color 轉到線性 RGB；alpha 仍是 Canvas 2D 原數值。
    const color = new Color(style.slice(0, style.lastIndexOf(',')).replace('rgba', 'rgb') + ')');
    return new Vector4(color.r, color.g, color.b, alphaOf(style));
}

function palette() {
    return { background: new Color(), fogColor: new Color(), horizon: new Color() };
}

export function createBackdrop3D(scene: Scene, search: string): Backdrop3D | null {
    return new URLSearchParams(search).get(R3D_BACKDROP.QUERY_KEY) === '0' ? null : new Backdrop3D(scene);
}

class Backdrop3D {
    private readonly from = palette();
    private readonly to = palette();
    private readonly current = palette();
    private readonly terrainReference = new Color();
    private theme: SceneTheme | null = null;
    private blend = 1;
    private readonly uniforms = {
        uSize: { value: new Vector2(1, 1) },
        uMode: { value: BackdropMode.STARS as Mode },
        uHorizonY: { value: VISUAL_MATH_PARAM.HORIZON_Y_PCT },
        uFogStop: { value: ST.BG_GRAD_FOG_STOP },
        uStarCount: { value: Number(ST.STARS_COUNT_DEFAULT) },
        uRiverStops: { value: new Vector2(BACKGROUND_DRAW.RIVER_FIRST_STOP, BACKGROUND_DRAW.RIVER_SECOND_STOP) },
        uVignetteAlpha: { value: alphaOf(BACKGROUND_COLORS.VIGNETTE_END) },
        uBackground: { value: this.current.background },
        uFog: { value: this.current.fogColor },
        uHorizon: { value: this.current.horizon },
        uStar: { value: new Color(BACKGROUND_COLORS.STAR_WHITE) },
        uRiverPrimary: { value: rgba(BACKGROUND_COLORS.SKY_RIVER_PRIMARY) },
        uRiverSecondary: { value: rgba(BACKGROUND_COLORS.SKY_RIVER_SECONDARY) },
        uLuminanceLimit: { value: 0 },
    };
    public readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

    constructor(scene: Scene) {
        const geometry = new BufferGeometry();
        // 一個超出裁切區的三角形，覆蓋 [-1, 1]²。
        geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        const material = new ShaderMaterial({
            uniforms: this.uniforms, vertexShader: backdropVertex, fragmentShader: backdropFragment,
            depthTest: false, depthWrite: false, stencilWrite: false, fog: false,
        });
        this.mesh = new Mesh(geometry, material);
        this.mesh.renderOrder = Number.NEGATIVE_INFINITY;
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
    }

    public setSize(width: number, height: number): void {
        this.uniforms.uSize.value.set(width, height);
    }

    public setTheme(theme: SceneTheme, dt: number, snap: boolean): void {
        if (this.theme !== theme) {
            this.blend = !this.theme || snap ? 1 : 0;
            this.theme = theme;
            // 背景色在群系表與 R3D_BACKDROP_COLORS（和地面分色相）；SceneTheme 的背景色是 2D 舊版的
            const low = R3D_BACKDROP_COLORS[theme.textureType];
            const colors = { background: R3D_BIOMES[theme.textureType].background, fogColor: low.low, horizon: low.horizon };
            for (const key of PALETTE_KEYS) {
                this.from[key].copy(this.current[key]);
                this.to[key].set(colors[key]);
            }
            const mode = STATIC_BACKGROUND_MODE[theme.bgFeature];
            this.uniforms.uMode.value = mode;
            this.uniforms.uStarCount.value = mode === BackdropMode.SKY_RIVER ? ST.STARS_COUNT_SKY_RIVER : ST.STARS_COUNT_DEFAULT;
        } else if (this.blend < 1) {
            this.blend = advanceBiomeBlend(this.blend, dt);
        } else {
            return;
        }
        const blend = easeBiomeBlend(this.blend);
        for (const key of PALETTE_KEYS) {
            if (blend === 1) this.current[key].copy(this.to[key]);
            else this.current[key].lerpColors(this.from[key], this.to[key], blend);
        }
    }

    public setTerrainLook(look: Pick<LookState, 'tileTop' | 'shadowFloor'>): void {
        const { r, g, b } = this.terrainReference.copy(look.tileTop).multiply(look.shadowFloor);
        this.uniforms.uLuminanceLimit.value = (LUMA.x * r + LUMA.y * g + LUMA.z * b) * R3D_BACKDROP.TOP_LUMINANCE_RATIO;
    }

    public dispose(): void {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
