// ╔══════════════════════════════════════════════════════════╗
// ║  StaticShadows — 不會動的影子只畫一次（ADR 0076）          ║
// ║  職責：把地形與障礙物的陰影深度存一份；沒變的幀先把它貼回  ║
// ║        陰影圖，再只畫單位。                                ║
// ║  上游：Render3D 每幀在 requestShadowUpdate 之前呼叫 update。║
// ║  [ARCH] group 要排在場景裡「不動的投影物」之後、單位之前： ║
// ║  存檔那一幀靠這個先後，在單位畫進陰影圖之前把深度抄走。    ║
// ║  [ARCH] 結構變了（格數、模型、陰影範圍）當幀就重畫；只是   ║
// ║  微動（漂浮地形起伏 1 像素、樹葉搖）隔 EVERY 幀補一次。    ║
// ║  [ARCH] 貼回用的三角形只在陰影相機看得到的圖層，主畫面不畫。║
// ╚══════════════════════════════════════════════════════════╝

import {
    AlwaysDepth, BufferGeometry, DepthFormat, DepthTexture, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, NearestFilter, ShaderMaterial,
    UnsignedIntType, WebGLRenderTarget, type DirectionalLight, type InstancedMesh, type RenderTarget, type WebGLRenderer,
} from 'three';
import { R3D_SHADOW } from '../../../constants/render3d';

/** 只有陰影相機開的圖層 */
const SHADOW_ONLY_LAYER = 1;
/** 全螢幕三角形 */
const TRIANGLE = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
const TRIANGLE_VERTICES = 3;

const framebufferOf = (renderer: WebGLRenderer, target: RenderTarget): WebGLFramebuffer | undefined =>
    (renderer.properties.get(target) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer;

export class StaticShadows {
    public readonly group = new Group();
    private readonly store: WebGLRenderTarget;
    private readonly geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(TRIANGLE, 3));
    /** three 畫陰影時正反面對調：單面的三角形會被剔掉 */
    private readonly hidden = new MeshBasicMaterial({ side: DoubleSide });
    private readonly paste: ShaderMaterial;
    private shape = '';
    private motion = NaN;
    private waited = 0;
    private saving = true;
    private stored = false;

    constructor(private readonly sun: DirectionalLight) {
        const { x, y } = sun.shadow.mapSize;
        const depth = new DepthTexture(x, y, UnsignedIntType);
        depth.format = DepthFormat;
        depth.minFilter = depth.magFilter = NearestFilter;
        this.store = new WebGLRenderTarget(x, y, { depthTexture: depth });
        this.paste = new ShaderMaterial({
            uniforms: { stored: { value: depth } },
            vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: 'uniform highp sampler2D stored;\nvoid main() { gl_FragDepth = texelFetch(stored, ivec2(gl_FragCoord.xy), 0).r; gl_FragColor = vec4(1.0); }',
            depthFunc: AlwaysDepth,
        });
        const mesh = new Mesh(this.geometry, this.hidden);
        mesh.customDepthMaterial = this.paste;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        mesh.layers.set(SHADOW_ONLY_LAYER);
        mesh.onBeforeShadow = (renderer) => { if (this.saving) this.save(renderer); };
        sun.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
        this.group.add(mesh);
    }

    /**
     * 決定這一幀重畫還是貼回，並開關不動的投影物。
     * @param casters 不動的投影物（這一幀的實例已寫好）
     * @param clock 微動的時鐘（樹葉搖動的時間）
     */
    public update(casters: readonly InstancedMesh[], clock: number): void {
        const { position } = this.sun;
        let shape = `${this.sun.shadow.camera.right},${position.x},${position.y},${position.z}`;
        let motion = clock;
        for (const m of casters) {
            const count = m.parent?.visible === false ? 0 : m.count;
            shape += `|${m.id}:${count}`;
            if (count > 0) motion += m.instanceMatrix.version;
        }
        this.waited++;
        const moved = motion !== this.motion && this.waited >= R3D_SHADOW.STATIC_EVERY;
        this.saving = !this.stored || shape !== this.shape || moved;
        if (this.saving) {
            this.shape = shape;
            this.motion = motion;
            this.waited = 0;
        }
        for (const m of casters) m.castShadow = this.saving;
        this.geometry.setDrawRange(0, this.saving ? 0 : TRIANGLE_VERTICES);
    }

    /** context 還原後存的那份沒了：下一幀重畫 */
    public invalidate(): void {
        this.stored = false;
    }

    private save(renderer: WebGLRenderer): void {
        const map = this.sun.shadow.map;
        if (!map) return;
        renderer.initRenderTarget(this.store);
        const from = framebufferOf(renderer, map), to = framebufferOf(renderer, this.store);
        if (!from || !to) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const { state } = renderer;
        const { width, height } = this.store;
        state.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
        state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
        gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, from);
        this.stored = true;
    }

    public dispose(): void {
        this.store.dispose();
        this.geometry.dispose();
        this.hidden.dispose();
        this.paste.dispose();
    }
}
