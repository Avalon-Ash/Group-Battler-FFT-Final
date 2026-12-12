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
import { R3D_BRIDGE, R3D_LUMA_709 } from '../../../constants/render3d';
import { ADDITIVE_LOSS, type AdditiveOverlap } from './AdditiveOverlap';

const FRAGMENT_SHADER = /* glsl */ `
#include <tonemapping_pars_fragment>
// 最大通道的下限：全黑的像素不除以 0
#define FX_MIN_PEAK 0.0001
uniform float fxTone;
// 1＝整幀都走保色相曲線（不讀特效權重；畫面選項 hueCurve，提案 P1）
uniform float hueAll;
uniform float hueFrom;
uniform float hueTo;
#ifdef ADD_OVERLAP
uniform float overlapReady;
${ADDITIVE_LOSS}
#endif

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
    #ifdef ADD_OVERLAP
    if (overlapReady > 0.0) {
        float neutral = min(mapped.r, min(mapped.g, mapped.b));
        float knee = ${R3D_BRIDGE.ADD_OVERLAP_DISPLAY_KNEE.toExponential()};
        if (neutral > knee || fxTone * weight > 0.0) {
            vec2 fields = texture2D(overlapLight, uv).rg;
            float overlap = smoothstep(0.0, ${R3D_BRIDGE.ADD_OVERLAP_DISPLAY_FULL.toExponential()}, additiveLoss(fields));
            // The bright channel is often at the gamut boundary. Move luminance
            // from the lowest channels into the remaining headroom.
            float peak = max(mapped.r, max(mapped.g, mapped.b));
            const vec3 lumaWeights = vec3(${R3D_LUMA_709.join(", ")});
            vec3 low = 1.0 - step(vec3(neutral + FX_MIN_PEAK), mapped);
            vec3 room = (1.0 - low) * max(vec3(1.0) - mapped, 0.0);
            float roomLuma = dot(room, lumaWeights);
            float lowLuma = dot(low, lumaWeights);
            float boost = fxTone * weight * overlap * ${R3D_BRIDGE.ADD_OVERLAP_CHROMA.toExponential()};
            float shift = min(min(neutral, boost * (peak - neutral)), roomLuma / lowLuma);
            mapped += (room * (lowLuma / max(roomLuma, FX_MIN_PEAK)) - low) * shift;
            neutral = min(mapped.r, min(mapped.g, mapped.b));
            float excess = max(neutral - knee, 0.0);
            mapped -= vec3(overlap * excess * (excess / (${R3D_BRIDGE.ADD_OVERLAP_DISPLAY_HEADROOM.toExponential()} + excess)));
        }
    }
    #endif
    outputColor = vec4(mapped, inputColor.a);
}
`;

export class FxToneMapping extends Effect {
    constructor(overlap: AdditiveOverlap | null) {
        super('FxToneMapping', FRAGMENT_SHADER, {
            blendFunction: BlendFunction.SRC,
            defines: new Map(overlap ? [['ADD_OVERLAP', '1']] : []),
            uniforms: new Map<string, Uniform>([
                ['fxTone', new Uniform(1)],
                ['hueAll', new Uniform(0)],
                ['hueFrom', new Uniform(LIGHTING.FX_TONE.HUE_FROM)],
                ['hueTo', new Uniform(LIGHTING.FX_TONE.HUE_TO)],
                ...Object.entries(overlap?.uniforms ?? {}),
            ]),
        });
    }

    /** 關＝每個像素都只走 ACES（不讀特效權重） */
    /** 開＝整幀都走保色相曲線（不讀特效權重、不需要橋多畫權重；畫面選項 hueCurve） */
    public setHueCurve(on: boolean): void {
        this.uniforms.get('hueAll')!.value = on ? 1 : 0;
    }

    public setFxTone(on: boolean): void {
        this.uniforms.get('fxTone')!.value = on ? 1 : 0;
    }
}
