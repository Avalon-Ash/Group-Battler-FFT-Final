// ╔══════════════════════════════════════════════════════════╗
// ║  HalftoneEffect：全螢幕細網點（畫面選項 halftone）          ║
// ║  職責：色調映射之後疊一層螢幕座標的細網點（半徑隨暗度平方，║
// ║    幾乎只在暗部看得到），越暗網點越大，                     ║
// ║    網點處壓暗 STRENGTH（像印刷的墨點），亮部幾乎不動。      ║
// ║  上游：R3D_POST_PROPOSALS.DOTS；Backend.setPostExtras 開。  ║
// ║  [ARCH] 不用 postprocessing 的 DotScreenEffect：它輸出灰階  ║
// ║    網點圖，和泛光、色調映射併在同一個 EffectPass 時混合的    ║
// ║    不透明度沒生效，整幀被網點蓋掉（12-09 對照板）。         ║
// ╚══════════════════════════════════════════════════════════╝

import { Effect } from 'postprocessing';
import { Uniform } from 'three';

const FRAGMENT = /* glsl */ `
uniform float uCell;
uniform float uAngle;
uniform float uStrength;
uniform float uMaxRadius;
uniform float uSoft;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 p = uv * resolution;
    float s = sin(uAngle), c = cos(uAngle);
    vec2 q = mat2(c, -s, s, c) * p / uCell;
    float d = length(fract(q) - 0.5);
    float luma = dot(clamp(inputColor.rgb, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
    float r = (1.0 - luma) * (1.0 - luma) * uMaxRadius;
    float ink = 1.0 - smoothstep(r - uSoft, r + uSoft, d);
    outputColor = vec4(inputColor.rgb * (1.0 - uStrength * ink), inputColor.a);
}
`;

export class HalftoneEffect extends Effect {
    /**
     * @param cell 網點格寬（緩衝像素）
     * @param angle 網格角度（弧度）
     * @param strength 網點處壓暗多少（0～1）
     * @param maxRadius 全黑處的網點半徑（格寬的比例）
     * @param soft 網點邊緣的柔邊（格寬的比例）
     */
    constructor(cell: number, angle: number, strength: number, maxRadius: number, soft: number) {
        super('HalftoneEffect', FRAGMENT, {
            uniforms: new Map<string, Uniform<number>>([
                ['uCell', new Uniform(cell)],
                ['uAngle', new Uniform(angle)],
                ['uStrength', new Uniform(strength)],
                ['uMaxRadius', new Uniform(maxRadius)],
                ['uSoft', new Uniform(soft)],
            ]),
        });
    }
}
