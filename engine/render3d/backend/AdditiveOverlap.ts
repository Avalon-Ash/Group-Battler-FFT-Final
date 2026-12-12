// ╔══════════════════════════════════════════════════════════╗
// ║  AdditiveOverlap — 在畫家橋結束時壓縮已累積的加法光      ║
// ║  [ARCH] 輔色附件與場景共用深度、模板與多重取樣。它記    ║
// ║  加法中性光的總量與冪次和；彩色分量沿用原本的加法。   ║
// ║  resolve 後只從場景 RGB 減去柔肩壓掉的部分，保留 alpha。║
// ╚══════════════════════════════════════════════════════════╝
import {
    AddEquation, CustomBlending, HalfFloatType, Mesh, OneFactor, PlaneGeometry, ReverseSubtractEquation, RGFormat, RGBAFormat,
    ShaderMaterial, WebGLRenderTarget, ZeroFactor, type WebGLRenderer,
} from 'three';
import { R3D_BRIDGE } from '../../../constants/render3d';

const EMPTY_LIGHT = new Float32Array([1, 0, 0, 0]);

export class AdditiveOverlap {
    private readonly resolved = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    private readonly material = new ShaderMaterial({
        uniforms: {
            light: { value: this.resolved.texture },
            minShoulder: { value: R3D_BRIDGE.ADD_OVERLAP_FLOOR },
            headroom: { value: R3D_BRIDGE.ADD_OVERLAP_HEADROOM },
        },
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `
uniform sampler2D light;
uniform float minShoulder;
uniform float headroom;
void main() {
    vec2 fields = texelFetch(light, ivec2(gl_FragCoord.xy), 0).rg;
    float total = 1.0 - fields.r;
    float powers = max(-fields.g, 0.0) / ${R3D_BRIDGE.ADD_OVERLAP_POWER_SCALE.toFixed(1)};
    // 單層的 p 次方開根回到原光量。MSAA 或遮擋只會提高肩點相對於光量的比例。
    float shoulder = max(minShoulder, pow(powers, ${1 / R3D_BRIDGE.ADD_OVERLAP_POWER}) + ${R3D_BRIDGE.ADD_OVERLAP_PRECISION});
    float excess = max(total - shoulder, 0.0);
    float loss = excess * (excess / (headroom + excess));
    gl_FragColor = vec4(vec3(loss), 0.0);
}
`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        colorWrite: false,
        toneMapped: false,
        blending: CustomBlending,
        blendEquation: ReverseSubtractEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendEquationAlpha: AddEquation,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
    });
    public readonly mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    private readonly gl: WebGL2RenderingContext;
    private buffer: WebGLRenderbuffer | null = null;
    private samples = -1;
    private active: WebGLRenderTarget | null = null;
    private complete = false;

    constructor(private readonly renderer: WebGLRenderer) {
        this.gl = renderer.getContext() as WebGL2RenderingContext;
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
    }

    public begin(): void {
        const { gl, renderer } = this;
        const target = renderer.getRenderTarget();
        if (!target || target.texture.type !== HalfFloatType) return;
        const { width, height } = target;
        const resized = width !== this.resolved.width || height !== this.resolved.height || target.samples !== this.samples;
        if (resized) {
            this.samples = target.samples;
            const samples = gl.getParameter(gl.SAMPLES) as number;
            const twoChannels = renderer.extensions.has('EXT_color_buffer_float') && (samples === 0 ||
                (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RG16F, gl.SAMPLES) as Int32Array).includes(samples));
            this.resolved.texture.format = twoChannels ? RGFormat : RGBAFormat;
            this.buffer ??= gl.createRenderbuffer();
            gl.bindRenderbuffer(gl.RENDERBUFFER, this.buffer);
            gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, twoChannels ? gl.RG16F : gl.RGBA16F, width, height);
            gl.bindRenderbuffer(gl.RENDERBUFFER, null);
            this.resolved.setSize(width, height);
        }
        if (!resized && !this.complete) return;
        gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, this.buffer);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        if (resized) this.complete = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        if (!this.complete) {
            this.detach();
            return;
        }
        renderer.state.buffers.color.setMask(true);
        gl.clearBufferfv(gl.COLOR, 1, EMPTY_LIGHT);
        this.active = target;
    }

    public end(): void {
        const target = this.active;
        this.material.colorWrite = target !== null;
        if (!target) return;
        this.active = null;
        const { gl, renderer } = this;
        const source = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer;
        const { width, height } = target;
        renderer.setRenderTarget(this.resolved);
        renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
        gl.readBuffer(gl.COLOR_ATTACHMENT1);
        gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        // three 不會隨 FRAMEBUFFER 重設 READ_FRAMEBUFFER 的快取鍵。
        renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        renderer.setRenderTarget(target);
        this.detach();
    }

    private detach(): void {
        const { gl } = this;
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
        gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, null);
    }

    public invalidate(): void {
        this.buffer = null;
        this.samples = -1;
        this.active = null;
    }

    public dispose(): void {
        this.gl.deleteRenderbuffer(this.buffer);
        this.resolved.dispose();
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.material.dispose();
    }
}
