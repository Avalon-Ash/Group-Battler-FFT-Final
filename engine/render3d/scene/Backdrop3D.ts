// ╔══════════════════════════════════════════════════════════╗
// ║ Backdrop3D — 島外的天空與雲海（RenderSpec §15）             ║
// ║ [ARCH] 單一全螢幕三角形，深度 1，不透明物件都畫完才畫      ║
// ║ （被島擋住的像素不算），跟 WorldGate 暖機。                ║
// ║ 顏色取 R3D_SKY（經 LightDesign.lookSky：打光設計這一步換   ║
// ║ 掉的天空已併進去），和 BiomeLook 用同一段過渡。            ║
// ║ 不吃霧、不寫深度或模板、不進陰影圖。                     ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial, Vector2, Vector4, type Scene } from 'three';
import { R3D_BACKDROP } from '../../../constants/render3d';
import type { SceneTheme } from '../../../types';
import { isMemoryConstrainedDevice } from '../../renderers/RenderQuality';
import { advanceBiomeBlend, easeBiomeBlend } from '../lighting/BiomeLook';
import { lookSky } from '../lighting/LightDesign';
import { backdropFragment, backdropVertex } from './backdropShader';

const KEYS = ['deep', 'haze', 'cloudLit', 'cloudShade', 'glow'] as const;

function palette() {
    return { deep: new Color(), haze: new Color(), cloudLit: new Color(), cloudShade: new Color(), glow: new Color(), sky: new Vector4() };
}

export function createBackdrop3D(scene: Scene, search: string): Backdrop3D | null {
    return new URLSearchParams(search).get(R3D_BACKDROP.QUERY_KEY) === '0' ? null : new Backdrop3D(scene);
}

class Backdrop3D {
    private readonly from = palette();
    private readonly to = palette();
    private readonly current = palette();
    private theme: SceneTheme | null = null;
    private blend = 1;
    private readonly uniforms = {
        uSize: { value: new Vector2(1, 1) },
        uPan: { value: new Vector2() },
        uTime: { value: 0 },
        uDeep: { value: this.current.deep },
        uHaze: { value: this.current.haze },
        uCloudLit: { value: this.current.cloudLit },
        uCloudShade: { value: this.current.cloudShade },
        uGlow: { value: this.current.glow },
        uSky: { value: this.current.sky },
    };
    public readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

    constructor(scene: Scene) {
        const geometry = new BufferGeometry();
        // 一個超出裁切區的三角形，覆蓋 [-1, 1]²。
        geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        const material = new ShaderMaterial({
            name: 'Backdrop3D', uniforms: this.uniforms, vertexShader: backdropVertex, fragmentShader: backdropFragment,
            defines: { SKY_OCTAVES: isMemoryConstrainedDevice() ? R3D_BACKDROP.OCTAVES_CONSTRAINED : R3D_BACKDROP.OCTAVES },
            depthWrite: false, stencilWrite: false, fog: false,
        });
        this.mesh = new Mesh(geometry, material);
        this.mesh.renderOrder = R3D_BACKDROP.RENDER_ORDER;
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
    }

    public setSize(width: number, height: number): void {
        this.uniforms.uSize.value.set(width, height);
    }

    /** 雲慢慢飄；鏡頭移動時天空只跟一點（視差） */
    public setView(panX: number, panY: number, time: number): void {
        this.uniforms.uPan.value.set(panX, panY);
        this.uniforms.uTime.value = time;
    }

    public setTheme(theme: SceneTheme, dt: number, snap: boolean): void {
        if (this.theme !== theme) {
            this.blend = !this.theme || snap ? 1 : 0;
            this.theme = theme;
            const next = lookSky[theme.textureType];
            for (const key of KEYS) {
                this.from[key].copy(this.current[key]);
                this.to[key].set(next[key]);
            }
            this.from.sky.copy(this.current.sky);
            this.to.sky.set(...next.sky);
        } else if (this.blend < 1) {
            this.blend = advanceBiomeBlend(this.blend, dt);
        } else {
            return;
        }
        const t = easeBiomeBlend(this.blend);
        if (t === 1) {
            for (const key of KEYS) this.current[key].copy(this.to[key]);
            this.current.sky.copy(this.to.sky);
            return;
        }
        for (const key of KEYS) this.current[key].lerpColors(this.from[key], this.to[key], t);
        this.current.sky.lerpVectors(this.from.sky, this.to.sky, t);
    }

    public dispose(): void {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
