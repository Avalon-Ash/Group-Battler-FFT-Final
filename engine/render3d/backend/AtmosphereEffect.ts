// ╔══════════════════════════════════════════════════════════╗
// ║  AtmosphereEffect — 環境遮蔽與高度霧（後製，讀深度）        ║
// ║  職責：物件貼著地面、岩壁夾角、草叢底下自然變暗（AO）；      ║
// ║        柱底與島外佈景往下沉進雲海的顏色（高度霧）。         ║
// ║  上游：Backend（合成器給深度貼圖）；顏色與高度由 Render3D   ║
// ║        依地形給（R3D_ATMOSPHERE、R3D_SKY）。                ║
// ║  [ARCH] 只看深度，不管是誰畫的：單位、地形、樹換了模型      ║
// ║        也照樣有。正交相機：深度對視線距離是線性的。         ║
// ║  [ARCH] 亮部（特效）不吃遮蔽：依亮度淡掉。                  ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Matrix4, Uniform, Vector2, Vector4, type OrthographicCamera, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { R3D_ATMOSPHERE as A } from '../../../constants/render3d';

const FRAGMENT = /* glsl */ `
uniform vec4 frustum;       // 半寬、半高、近、遠
uniform vec2 pixel;
uniform mat4 viewToWorld;
uniform vec3 mist;
uniform vec3 abyss;
uniform vec4 mistRange;     // 開始、全滿的高度、最濃、AO 強度
float eyeZ(vec2 uv) { return mix(frustum.z, frustum.w, readDepth(uv)); }
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    outputColor = inputColor;
    if (depth >= 0.9999) return;
    float z = mix(frustum.z, frustum.w, depth);
    vec3 view = vec3((uv * 2.0 - 1.0) * frustum.xy, -z);
    // 遮蔽：繞一圈往外取樣，比自己近（擋在前上方）的算遮，差太多的不算（免得前景在背景上印一圈黑）
    float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.9;
    // 螢幕上同樣的斜率要扣掉，平的地面才不會自己遮自己
    // 左右（上下）取變化小的那一側：剛好在邊緣的像素才不會拿到跨過邊的假斜率
    float l = z - eyeZ(uv - vec2(pixel.x, 0.0)), r0 = eyeZ(uv + vec2(pixel.x, 0.0)) - z;
    float b = z - eyeZ(uv - vec2(0.0, pixel.y)), t = eyeZ(uv + vec2(0.0, pixel.y)) - z;
    vec2 slope = clamp(vec2(abs(l) < abs(r0) ? l : r0, abs(b) < abs(t) ? b : t), vec2(-0.2), vec2(0.2));
    float occ = 0.0;
    for (int i = 0; i < AO_SAMPLES; i++) {
        float k = (float(i) + 0.5) / float(AO_SAMPLES);
        float a = spin + float(i) * 2.3999632;
        float r = ${A.AO_RADIUS.toExponential()} * sqrt(k);
        vec2 off = vec2(cos(a), sin(a)) * r / (2.0 * frustum.xy);
        float flat_ = dot(off / pixel, slope);
        float d = z + flat_ - eyeZ(uv + off);
        occ += smoothstep(${A.AO_BIAS.toExponential()}, r * 0.9 + 0.05, d) * (1.0 - smoothstep(${A.AO_REACH.toExponential()}, ${(A.AO_REACH * 2).toExponential()}, d));
    }
    occ = occ / float(AO_SAMPLES);
    float light = max(outputColor.r, max(outputColor.g, outputColor.b));
    float ao = 1.0 - mistRange.w * occ * (1.0 - smoothstep(0.5, 1.4, light));
    // 遮蔽的地方偏冷，不是單純變灰
    outputColor.rgb *= mix(vec3(ao * ao, ao * mix(ao, 1.0, 0.25), ao), vec3(ao), 0.4);
    float height = (viewToWorld * vec4(view, 1.0)).y;
    float fog = mistRange.z * smoothstep(mistRange.x, mistRange.y, height);
    // 再往下就是天空的深處：柱底的切口融進去，不留一塊淡色的底
    outputColor.rgb = mix(outputColor.rgb, mix(mist, abyss, smoothstep(mistRange.y * 0.7, mistRange.y * 1.5, height)), fog);
}`;

export class AtmosphereEffect extends Effect {
    constructor(private readonly camera: OrthographicCamera, samples: number) {
        super('AtmosphereEffect', FRAGMENT, {
            blendFunction: BlendFunction.SRC,
            attributes: EffectAttribute.DEPTH,
            defines: new Map([['AO_SAMPLES', String(samples)]]),
            uniforms: new Map<string, Uniform>([
                ['frustum', new Uniform(new Vector4())],
                ['pixel', new Uniform(new Vector2())],
                ['viewToWorld', new Uniform(new Matrix4())],
                ['mist', new Uniform(new Color())],
                ['abyss', new Uniform(new Color())],
                ['mistRange', new Uniform(new Vector4(A.MIST_FROM, A.MIST_TO, A.MIST_MAX, A.AO_STRENGTH))],
            ]),
        });
    }

    /** 霧的顏色＝這個地形雲海的深色與霞色之間 */
    public setMist(color: Color, deep: Color): void {
        (this.uniforms.get('mist')!.value as Color).copy(color);
        (this.uniforms.get('abyss')!.value as Color).copy(deep).multiplyScalar(A.ABYSS);
    }

    public update(_renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget): void {
        const c = this.camera;
        (this.uniforms.get('frustum')!.value as Vector4).set((c.right - c.left) / 2, (c.top - c.bottom) / 2, c.near, c.far);
        (this.uniforms.get('pixel')!.value as Vector2).set(1 / inputBuffer.width, 1 / inputBuffer.height);
        (this.uniforms.get('viewToWorld')!.value as Matrix4).copy(c.matrixWorld);
    }
}
