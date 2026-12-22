// ╔══════════════════════════════════════════════════════════╗
// ║  ShockwaveEffect — 命中的空氣衝擊波（後製）                 ║
// ║  職責：一圈往外推的折射：把畫面往外擠、紅藍稍微錯開、       ║
// ║        波峰帶一點亮。併在同一個 EffectPass，不多一次繪製。  ║
// ║  上游：ImpactFx.screenWaves 經 Backend.setWaves。           ║
// ║  [ARCH] 只改世界那一層；血條、數字在主畫布上，不會被扭。    ║
// ║  [ARCH] 沒有波時迴圈不跑，畫面一個位元都不變。              ║
// ╚══════════════════════════════════════════════════════════╝

import { Uniform, Vector4, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { BlendFunction, Effect } from 'postprocessing';
import { IMPACT_FX } from '../../../data/vfx/impact_fx';
import type { ScreenWave } from '../fx/ImpactFx';

const W = IMPACT_FX.WAVE;

const FRAGMENT = /* glsl */ `
uniform vec4 waves[${W.MAX}];   // 中心 xy、半徑、寬
uniform float powers[${W.MAX}];
uniform int waveCount;
uniform float viewAspect;
// 往外推的位移（uv）與波峰強度；波是貼著地面往外滾的半球，上下壓扁一點
vec3 shock(vec2 uv) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${W.MAX}; i++) {
        if (i >= waveCount) break;
        vec2 p = (uv - waves[i].xy) * vec2(viewAspect, 1.35);
        float d = length(p);
        float x = (d - waves[i].z) / waves[i].w;
        float crest = exp(-x * x) * powers[i];
        sum += vec3(p / max(d, 0.0001) / vec2(viewAspect, 1.35) * crest, crest);
    }
    return sum;
}
void mainUv(inout vec2 uv) {
    if (waveCount > 0) uv -= shock(uv).xy;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    outputColor = inputColor;
    if (waveCount == 0) return;
    vec3 s = shock(uv);
    if (s.z < 0.0004) return;
    // 加上錯位的差，不整個換掉：前面的大氣、景深已經改過顏色
    vec3 here = texture2D(inputBuffer, uv).rgb;
    outputColor.r = max(0.0, outputColor.r + texture2D(inputBuffer, uv - s.xy * ${W.SPLIT.toExponential()}).r - here.r);
    outputColor.b = max(0.0, outputColor.b + texture2D(inputBuffer, uv + s.xy * ${W.SPLIT.toExponential()}).b - here.b);
    outputColor.rgb *= 1.0 + s.z * 60.0 * ${W.GLOW.toExponential()};
}`;

export class ShockwaveEffect extends Effect {
    constructor() {
        super('ShockwaveEffect', FRAGMENT, {
            blendFunction: BlendFunction.SRC,
            uniforms: new Map<string, Uniform>([
                ['waves', new Uniform(Array.from({ length: W.MAX }, () => new Vector4()))],
                ['powers', new Uniform(new Float32Array(W.MAX))],
                ['waveCount', new Uniform(0)],
                ['viewAspect', new Uniform(1)],
            ]),
        });
    }

    public set(waves: readonly ScreenWave[]): void {
        const at = this.uniforms.get('waves')!.value as Vector4[], power = this.uniforms.get('powers')!.value as Float32Array;
        waves.forEach((w, i) => { at[i].set(w.x, w.y, w.radius, w.width); power[i] = w.power; });
        this.uniforms.get('waveCount')!.value = waves.length;
    }

    public update(_renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget): void {
        this.uniforms.get('viewAspect')!.value = inputBuffer.width / inputBuffer.height;
    }
}
