// ╔══════════════════════════════════════════════════════════╗
// ║  AdditiveOverlap — 在畫家橋結束時壓縮已累積的加法光      ║
// ║  [ARCH] 輔色附件與場景共用深度、模板與多重取樣。它記    ║
// ║  加法中性光的總量與冪次和；彩色分量沿用原本的加法。   ║
// ║  扣回 RGB 的超額中性光，依扣除比例衰減特效權重。║
// ╚══════════════════════════════════════════════════════════╝
import {
    AddEquation, CustomBlending, HalfFloatType, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ReverseSubtractEquation, RGFormat, RGBAFormat,
    ShaderMaterial, Uniform, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { R3D_BRIDGE } from '../../../constants/render3d';

const EMPTY_LIGHT = new Float32Array([1, 0, 0, 0]);

export const ADDITIVE_LOSS = /* glsl */ `
uniform sampler2D overlapLight;
uniform float minShoulder;
uniform float headroom;
float additiveLoss(vec2 fields) {
    float total = 1.0 - fields.r;
    float powers = max(-fields.g, 0.0) / ${R3D_BRIDGE.ADD_OVERLAP_POWER_SCALE.toExponential()};
    float shoulder = max(minShoulder, pow(powers, ${(1 / R3D_BRIDGE.ADD_OVERLAP_POWER).toExponential()}) + ${R3D_BRIDGE.ADD_OVERLAP_PRECISION.toExponential()});
    float excess = max(total - shoulder, 0.0);
    return excess * (excess / (headroom + excess));
}
`;

interface SceneFramebuffer {
    __webglFramebuffer: WebGLFramebuffer;
    __webglMultisampledFramebuffer?: WebGLFramebuffer;
}

export class AdditiveOverlap {
    private readonly resolved = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    private readonly geometry = new PlaneGeometry(2, 2);
    public readonly uniforms = {
        overlapLight: new Uniform(this.resolved.texture),
        minShoulder: new Uniform(R3D_BRIDGE.ADD_OVERLAP_FLOOR),
        headroom: new Uniform(R3D_BRIDGE.ADD_OVERLAP_HEADROOM),
        overlapReady: new Uniform(0),
    };
    private readonly material = new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: ADDITIVE_LOSS + /* glsl */ `
void main() {
    vec2 fields = texelFetch(overlapLight, ivec2(gl_FragCoord.xy), 0).rg;
    float loss = additiveLoss(fields);
    if (loss <= 0.0) discard;
    gl_FragColor = vec4(vec3(loss), loss / (1.0 - fields.r));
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
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
    });
    private readonly gl: WebGL2RenderingContext;
    private buffer: WebGLRenderbuffer | null = null;
    private samples = -1;
    private source: WebGLFramebuffer | null = null;
    private complete = false;

    constructor(private readonly renderer: WebGLRenderer) {
        this.gl = renderer.getContext() as WebGL2RenderingContext;
    }

    public createMesh(): Mesh {
        const mesh = new Mesh(this.geometry, this.material);
        mesh.frustumCulled = false;
        mesh.visible = false;
        return mesh;
    }

    public begin(enabled: boolean): void {
        this.material.colorWrite = false;
        const { gl, renderer } = this;
        const target = renderer.getRenderTarget();
        if (!enabled || !target || target.texture.type !== HalfFloatType) return;
        const { width, height, samples } = target;
        const state = renderer.state;
        // three r187: Backend excludes implicit resolves; the explicit MSAA FBO is distinct.
        const properties = renderer.properties.get(target) as SceneFramebuffer;
        const source: WebGLFramebuffer = properties.__webglMultisampledFramebuffer ?? properties.__webglFramebuffer;
        const resized = width !== this.resolved.width || height !== this.resolved.height || samples !== this.samples;
        if (resized) {
            this.samples = samples;
            const actualSamples = gl.getParameter(gl.SAMPLES) as number;
            const twoChannels = renderer.extensions.has('EXT_color_buffer_float') && (actualSamples === 0 ||
                (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RG16F, gl.SAMPLES) as Int32Array).includes(actualSamples));
            this.resolved.texture.format = twoChannels ? RGFormat : RGBAFormat;
            this.resolved.setSize(width, height);
            renderer.initRenderTarget(this.resolved);
            state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, source);
            if (samples > 0) {
                this.buffer ??= gl.createRenderbuffer();
                gl.bindRenderbuffer(gl.RENDERBUFFER, this.buffer);
                gl.renderbufferStorageMultisample(gl.RENDERBUFFER, actualSamples, twoChannels ? gl.RG16F : gl.RGBA16F, width, height);
                gl.bindRenderbuffer(gl.RENDERBUFFER, null);
            }
        }
        if (!resized && !this.complete) return;
        if (samples > 0) {
            gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, this.buffer);
        } else {
            gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D,
                (renderer.properties.get(this.resolved.texture) as { __webglTexture: WebGLTexture }).__webglTexture, 0);
        }
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        if (resized) this.complete = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        if (!this.complete) {
            this.detach();
            return;
        }
        state.buffers.color.setMask(true);
        state.setScissorTest(false);
        gl.clearBufferfv(gl.COLOR, 1, EMPTY_LIGHT);
        state.setScissorTest(target.scissorTest);
        this.source = source;
    }

    public end(): void {
        if (!this.source) return;
        const { gl, renderer, source } = this;
        this.source = null;
        if (this.samples > 0) {
            const state = renderer.state;
            const { width, height } = this.resolved;
            state.setScissorTest(false);
            state.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
            state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, (renderer.properties.get(this.resolved) as SceneFramebuffer).__webglFramebuffer);
            gl.readBuffer(gl.COLOR_ATTACHMENT1);
            gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            gl.readBuffer(gl.COLOR_ATTACHMENT0);
            state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
            state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, source);
            state.setScissorTest(renderer.getRenderTarget()!.scissorTest);
        }
        this.detach();
        this.material.colorWrite = true;
        this.uniforms.overlapReady.value = 1;
    }

    private detach(): void {
        const { gl } = this;
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
        if (this.samples > 0) {
            gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, null);
        } else {
            gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0);
        }
    }

    public invalidate(): void {
        this.buffer = null;
        this.samples = -1;
        this.source = null;
    }

    public dispose(): void {
        this.gl.deleteRenderbuffer(this.buffer);
        this.resolved.dispose();
        this.geometry.dispose();
        this.material.dispose();
    }
}
