// ╔══════════════════════════════════════════════════════════╗
// ║  GradeEffect — 最後的調色（色調映射之後）                   ║
// ║  職責：拉開明暗（S 曲線）、影子偏冷亮部偏暖、提一點飽和、   ║
// ║        四周微微壓暗。參數 R3D_GRADE，每個地形可以不同。     ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Uniform, Vector4 } from 'three';
import { BlendFunction, Effect } from 'postprocessing';
import type { R3dGrade } from '../../../constants/render3d';

const FRAGMENT = /* glsl */ `
uniform vec4 grade;     // 對比、飽和、暗角、分色強度
uniform vec3 cool;
uniform vec3 warm;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    // 在接近眼睛感覺的空間調（這裡的輸入是線性）
    vec3 c = pow(clamp(inputColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
    vec3 curve = c * c * (3.0 - 2.0 * c);
    c = mix(c, curve, grade.x);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, grade.y), 0.0);
    c += (cool - 0.5) * grade.w * (1.0 - smoothstep(0.0, 0.45, l)) * smoothstep(0.0, 0.08, l);
    c += (warm - 0.5) * grade.w * smoothstep(0.35, 0.9, l);
    vec2 v = uv - 0.5;
    c *= 1.0 - grade.z * smoothstep(0.1, 0.62, dot(v, v) * 1.5);
    outputColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), inputColor.a);
}`;

export class GradeEffect extends Effect {
    constructor() {
        super('GradeEffect', FRAGMENT, {
            blendFunction: BlendFunction.SRC,
            uniforms: new Map<string, Uniform>([
                ['grade', new Uniform(new Vector4(0, 1, 0, 0))],
                ['cool', new Uniform(new Color(0.5, 0.5, 0.5))],
                ['warm', new Uniform(new Color(0.5, 0.5, 0.5))],
            ]),
        });
    }

    public set(g: R3dGrade): void {
        (this.uniforms.get('grade')!.value as Vector4).set(g.contrast, g.saturation, g.vignette, g.split);
        // 分色是在顯示空間加減，色碼不轉線性
        (this.uniforms.get('cool')!.value as Color).setRGB(...g.cool);
        (this.uniforms.get('warm')!.value as Color).setRGB(...g.warm);
    }
}
