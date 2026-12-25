// ╔══════════════════════════════════════════════════════════╗
// ║  VolumePass — 體積特效先畫進小圖，再放大貼回（ADR 0082）    ║
// ║  職責：奧義裡的火焰體積沿視線取樣幾十次，每個像素都很貴，   ║
// ║        但它本來就柔。先用原本的著色器畫進一張高度有上限的   ║
// ║        圖，主畫面同一個網格改成把那張圖貼回來。             ║
// ║  上游：LiveUlts 建特效時每個體積網格配一個，每幀在主畫面   ║
// ║        之前呼叫 draw。                                      ║
// ║  [ARCH] 網格、位置、畫序不變，換的只是它的材質；原特效每幀  ║
// ║  更新的參數兩邊共用同一份 uniforms。小圖存預乘的顏色，      ║
// ║  貼回時混合和原本相同，一樣不寫緩衝的 alpha（特效權重）。   ║
// ╚══════════════════════════════════════════════════════════╝

import { HalfFloatType, LinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, Scene, ShaderMaterial, SrcAlphaFactor, Vector2, WebGLRenderTarget, ZeroFactor, type Camera, type Object3D } from 'three';
import { R3D_LIVE_ULT } from '../../../constants/render3d';
import type { Backend } from '../backend/Backend';

const COMPOSITE = /* glsl */ `
uniform sampler2D uVolume;
uniform vec2 uVolumeScale;
void main() {
    gl_FragColor = texture2D(uVolume, gl_FragCoord.xy * uVolumeScale);
    if (gl_FragColor.a <= 0.0) discard;
}`;

export class VolumePass {
    private readonly scene = new Scene();
    private readonly twin: Mesh;
    private readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    private readonly scale = new Vector2(1, 1);
    private readonly composite: ShaderMaterial;

    constructor(private readonly mesh: Mesh) {
        const full = mesh.material as ShaderMaterial;
        this.composite = new ShaderMaterial({
            name: 'VolumeComposite',
            uniforms: { ...full.uniforms, uVolume: { value: this.target.texture }, uVolumeScale: { value: this.scale } },
            vertexShader: full.vertexShader, fragmentShader: COMPOSITE,
            side: full.side, transparent: true, forceSinglePass: true, depthTest: full.depthTest, depthWrite: false,
            blending: full.blending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
        });
        full.blendSrc = SrcAlphaFactor;
        full.blendDst = ZeroFactor;
        full.blendSrcAlpha = OneFactor;
        full.blendDstAlpha = ZeroFactor;
        mesh.material = this.composite;
        this.twin = new Mesh(mesh.geometry, full);
        this.twin.frustumCulled = false;
        this.twin.matrixAutoUpdate = this.twin.matrixWorldAutoUpdate = false;
        this.scene.add(this.twin);
    }

    /** 原本的著色器現在畫進小圖，和主畫面的材質分開編 */
    public compile(backend: Backend, main: Scene, camera: Camera): Promise<void> {
        return backend.compileAsync(main, camera, this.scene);
    }

    /** 這個網格會被畫到時才畫小圖；寬高是主畫面緩衝的 */
    public draw(backend: Backend, camera: Camera, width: number, height: number): void {
        for (let o: Object3D | null = this.mesh; o; o = o.parent) if (!o.visible) return;
        const k = Math.min(1, R3D_LIVE_ULT.VOLUME_MAX_HEIGHT / height);
        this.target.setSize(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
        this.scale.set(1 / width, 1 / height);
        this.mesh.updateWorldMatrix(true, false);
        this.twin.matrixWorld.copy(this.mesh.matrixWorld);
        backend.renderInto(this.target, this.scene, camera);
    }

    public dispose(): void {
        this.target.dispose();
        this.composite.dispose();
        (this.twin.material as ShaderMaterial).dispose();
    }
}
