// ╔══════════════════════════════════════════════════════════╗
// ║  FxToneMapping — 新渲染器的色調映射（ADR 0033 延伸）       ║
// ║  職責：後製鏈最後一級的 ACES 色調映射；特效權重大於 0 的   ║
// ║        像素，亮部依權重換成保色相的版本（最大通道走 ACES、 ║
// ║        三通道同比例縮放），飽和的亮色不被壓成奶白。        ║
// ║  上游：Backend（取代 postprocessing 的 ToneMappingEffect）。║
// ║  [ARCH] 特效權重＝1 − HDR 場景緩衝的 alpha（BridgeLayer 的  ║
// ║  特效權重那一次繪製寫的），直接從 inputBuffer 取樣，不用    ║
// ║  泛光傳下來的 alpha；取出後截在 0～1（UnitTrail 的加法會把  ║
// ║  alpha 加到 1 以上）。                                     ║
// ║  [ARCH] 權重是 0 的像素只算 ACESFilmicToneMapping，和原本的 ║
// ║  ToneMappingEffect（ACES_FILMIC）同一個函式、同一個輸入。   ║
// ║  [ARCH] 換入的區間讀 LIGHTING.FX_TONE 的 HUE_FROM／HUE_TO   ║
// ║  （和 2D 的 COMPOSITE_FRAG 同一組常數、同一個形狀）；不做   ║
// ║  曝光正規化（FX_TONE.EXPOSURE 不用）：3D 的像素是受光的     ║
// ║  單位＋特效，整個除掉曝光會把單位壓暗。                    ║
// ║  [ARCH] 開關是 uniform（fxTone 0／1），不換 program。       ║
// ╚══════════════════════════════════════════════════════════╝

import { Uniform } from 'three';
import { BlendFunction, Effect } from 'postprocessing';
import { LIGHTING } from '../../../constants/lighting';

const FRAGMENT_SHADER = /* glsl */ `
#include <tonemapping_pars_fragment>
// 最大通道的下限：全黑的像素不除以 0
#define FX_MIN_PEAK 0.0001
uniform float fxTone;
// 1＝整幀都走保色相曲線（不讀特效權重；R3D_TONE_CURVE 的提案 P1 試看）
uniform float hueAll;
uniform float hueFrom;
uniform float hueTo;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 mapped = ACESFilmicToneMapping(inputColor.rgb);
    float weight = max(hueAll, fxTone * clamp(1.0 - texture2D(inputBuffer, uv).a, 0.0, 1.0));
    if (weight > 0.0) {
        vec3 x = max(inputColor.rgb, 0.0);
        float peak = max(x.r, max(x.g, x.b));
        float mappedPeak = ACESFilmicToneMapping(vec3(peak)).r;
        vec3 keep = x * (mappedPeak / max(peak, FX_MIN_PEAK));
        mapped = mix(mapped, mix(mapped, keep, smoothstep(hueFrom, hueTo, mappedPeak)), weight);
    }
    outputColor = vec4(mapped, inputColor.a);
}
`;

export class FxToneMapping extends Effect {
    constructor() {
        super('FxToneMapping', FRAGMENT_SHADER, {
            blendFunction: BlendFunction.SRC,
            uniforms: new Map<string, Uniform>([
                ['fxTone', new Uniform(1)],
                ['hueAll', new Uniform(0)],
                ['hueFrom', new Uniform(LIGHTING.FX_TONE.HUE_FROM)],
                ['hueTo', new Uniform(LIGHTING.FX_TONE.HUE_TO)],
            ]),
        });
    }

    /** 關＝每個像素都只走 ACES（不讀特效權重） */
    /** 開＝整幀都走保色相曲線（不讀特效權重、不需要橋多畫權重；R3D_TONE_CURVE） */
    public setHueCurve(on: boolean): void {
        this.uniforms.get('hueAll')!.value = on ? 1 : 0;
    }

    public setFxTone(on: boolean): void {
        this.uniforms.get('fxTone')!.value = on ? 1 : 0;
    }
}
