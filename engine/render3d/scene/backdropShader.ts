// ╔══════════════════════════════════════════════════════════╗
// ║ backdropShader — 全螢幕程序背景（RenderSpec §15）           ║
// ║ [ARCH] 舊背景的 CSS 像素參數；格線與星空用解析式取樣，   ║
// ║ 不讀貼圖、不跟鏡頭、線性顏色交給既有後製。               ║
// ╚══════════════════════════════════════════════════════════╝

import { BACKGROUND_DRAW as DRAW, BACKGROUND_FX } from '../../../constants';
import { BackdropMode } from '../../../data/scenes';

const ST = BACKGROUND_FX.STATIC;
const GLOW = BACKGROUND_FX.HORIZON_GLOW;
const RIVER = ST.SKY_RIVER;
const gl = (n: number) => Number.isInteger(n) ? n.toFixed(1) : String(n);
const floats = (ns: readonly number[]) => ns.map(gl).join(', ');

export const backdropVertex = /* glsl */`
varying vec2 vScreen;
void main() {
    vScreen = position.xy * vec2(0.5, -0.5) + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const backdropFragment = /* glsl */`
#include <common>
uniform vec2 uSize;
uniform vec2 uRiverStops;
uniform float uHorizonY;
uniform float uFogStop;
uniform float uStarCount;
uniform float uLuminanceLimit;
uniform float uVignetteAlpha;
uniform int uMode;
uniform vec3 uBackground;
uniform vec3 uFog;
uniform vec3 uHorizon;
uniform vec3 uStar;
uniform vec4 uRiverPrimary;
uniform vec4 uRiverSecondary;
varying vec2 vScreen;

float ramp(float a, float b, float x) {
    return clamp((x - a) / (b - a), 0.0, 1.0);
}

float lineCoverage(float x, float aa, float halfWidth) {
    return 1.0 - smoothstep(halfWidth - aa, halfWidth + aa, abs(x));
}

float stars(vec2 px) {
    vec2 sky = uSize * vec2(1.0, ${gl(ST.STARS_HEIGHT_PCT)});
    vec2 cells = max(vec2(1.0), round(sqrt(uStarCount / (sky.x * sky.y)) * sky));
    vec2 p = px / sky * cells;
    vec2 id = floor(p);
    vec2 cellSize = sky / cells;
    // 一格一顆，留出邊緣給圓與抗鋸齒，片段只需取樣自己那格。
    float seed = (id.x + cells.x * id.y) * ${gl(ST.STARS_SEED)};
    float pad = min(${gl(ST.STARS_MAX_SIZE)}, 0.5 * min(cellSize.x, cellSize.y));
    vec2 center = mix(vec2(pad), cellSize - pad,
        0.5 + 0.5 * vec2(sin(seed), cos(seed * ${gl(DRAW.STAR_Y_FREQUENCY)})));
    float radius = pad * rand(vec2(seed, ${gl(DRAW.STAR_SIZE_SEED)}));
    float alpha = ${gl(ST.STARS_MIN_ALPHA)} + ${gl(ST.STARS_ALPHA_RANGE)} *
        rand(vec2(seed, ${gl(DRAW.STAR_ALPHA_SEED)}));
    float aa = max(fwidth(px.x), fwidth(px.y)) * 0.5;
    return alpha * lineCoverage(length(fract(p) * cellSize - center), aa, radius) *
        ramp(0.0, aa, radius) * (1.0 - step(sky.y, px.y));
}

float curveY(float x, vec2 a, vec2 ctrl, vec2 b) {
    float dx = clamp(x, a.x, b.x) - a.x;
    float linear = 2.0 * (ctrl.x - a.x);
    float quadratic = b.x - a.x - linear;
    float t = 2.0 * dx / (linear + sqrt(max(0.0, linear * linear + 4.0 * quadratic * dx)));
    return mix(mix(a.y, ctrl.y, t), mix(ctrl.y, b.y, t), t);
}

vec3 river(vec3 col, vec2 uv) {
    float y0 = curveY(uv.x, vec2(0.0, ${gl(RIVER.P0_Y_RATIO)}),
        vec2(${gl(RIVER.CP0_X_RATIO)}, ${gl(RIVER.CP0_Y_RATIO)}), vec2(${gl(RIVER.P1_X_RATIO)}, ${gl(RIVER.P1_Y_RATIO)}));
    float y1 = curveY(uv.x, vec2(${gl(RIVER.P3_X_RATIO)}, ${gl(RIVER.P3_Y_RATIO)}),
        vec2(${gl(RIVER.CP1_X_RATIO)}, ${gl(RIVER.CP1_Y_RATIO)}), vec2(${gl(RIVER.P2_X_RATIO)}, ${gl(RIVER.P2_Y_RATIO)}));
    vec2 gradient = uSize * vec2(1.0, ${gl(RIVER.HEIGHT_RATIO)});
    float g = dot(uv * uSize, gradient) / dot(gradient, gradient);
    vec4 tint = mix(uRiverSecondary, uRiverPrimary,
        min(ramp(uRiverStops.x, 0.5, g), 1.0 - ramp(0.5, uRiverStops.y, g)));
    float endFade = min(ramp(0.0, uRiverStops.x, g), 1.0 - ramp(uRiverStops.y, 1.0, g));
    float coverage = smoothstep(y0, y0 + fwidth(y0 - uv.y), uv.y) *
        (1.0 - smoothstep(y1 - fwidth(y1 - uv.y), y1, uv.y));
    return col + (1.0 - col) * tint.rgb * tint.a * endFade * coverage;
}

float grid(vec2 p, float horizon) {
    float range = uSize.y - horizon;
    float distanceY = p.y - horizon;
    float dist = distanceY / range;
    float converge = mix(${gl(ST.GRID_CONVERGE_RATIO)}, 1.0, max(0.0, dist));
    float columns = ((p.x - 0.5 * uSize.x) / converge + 1.5 * uSize.x) / ${gl(ST.GRID_STEP_X)};
    float columnAA = fwidth(columns);
    float width = ${gl(ST.GRID_LINE_WIDTH)} * 0.5;
    float vertical = lineCoverage(fract(columns + 0.5) - 0.5, columnAA * 0.5, columnAA * width);

    // d[n+1] = d[n] * (1 - decay) - step：解出連續索引再找最近一條。
    float decay = ${gl(ST.GRID_DECAY_RATE)};
    float shift = ${gl(ST.GRID_STEP_MIN)} / decay;
    float rows = log((max(0.0, distanceY) + shift) / (range + shift)) / log(1.0 - decay);
    float rowY = (range + shift) * pow(1.0 - decay, round(rows)) - shift;
    float horizontal = lineCoverage(distanceY - rowY, fwidth(p.y) * 0.5, width) *
        step(${gl(ST.GRID_MIN_DIST)}, dist) * pow(max(0.0, dist), ${gl(ST.GRID_DIST_POW)});
    return ${gl(ST.GRID_ALPHA)} * max(vertical, horizontal) * step(0.0, distanceY);
}

float ridgeY(float x, vec4 layer, bool dunes) {
    if (dunes) return layer.x + sin(x * layer.z + layer.w) * layer.y;
    return layer.x + sin(x * ${gl(ST.MOUNTAINS_FREQ_A)} + layer.z) * cos(x * ${gl(ST.MOUNTAINS_FREQ_B)}) * layer.y;
}

float ridge(vec2 p, float horizon, vec4 layer, bool dunes) {
    float stride = dunes ? ${gl(ST.DUNES_STEP)} : ${gl(ST.MOUNTAINS_STEP)};
    float a = floor(p.x / stride) * stride;
    float edge = horizon + mix(ridgeY(a, layer, dunes), ridgeY(a + stride, layer, dunes), (p.x - a) / stride);
    float aa = fwidth(p.y - edge) * 0.5;
    return smoothstep(edge - aa, edge + aa, p.y);
}

float seam(float y, float horizon) {
    const float stops[] = float[](${floats(ST.SEAM_STOPS)});
    const float alphas[] = float[](${floats(ST.SEAM_ALPHAS)});
    float start = horizon - ${gl(ST.SEAM_HEIGHT * ST.SEAM_TOP_OFFSET_RATIO)};
    float end = horizon + ${gl(ST.SEAM_HEIGHT * ST.SEAM_BOTTOM_OFFSET_RATIO)};
    float t = ramp(start, end, y);
    for (int i = 1; i < stops.length(); i++) {
        if (t <= stops[i]) return mix(alphas[i - 1], alphas[i], ramp(stops[i - 1], stops[i], t));
    }
    return 0.0;
}

void main() {
    vec2 p = vScreen * uSize;
    float horizon = uSize.y * uHorizonY;
    vec3 bg = mix(uBackground, uFog, ramp(0.0, uFogStop, vScreen.y));
    bg = mix(bg, uHorizon, ramp(uFogStop, ${gl(ST.BG_GRAD_HORIZON_STOP)}, vScreen.y));
    if (uMode == ${BackdropMode.SKY_RIVER}) bg = river(bg, vScreen);
    bg = mix(bg, uStar, stars(p));
    bg = mix(bg, uHorizon, grid(p, horizon));

    if (uMode == ${BackdropMode.DUNES}) {
        bg = mix(bg, uHorizon, ${gl(ST.DUNES_FAR.alpha)} * ridge(p, horizon, vec4(${floats([ST.DUNES_FAR.yOffset, ST.DUNES_FAR.amp, ST.DUNES_FAR.freq, ST.DUNES_FAR.offset])}), true));
        bg = mix(bg, uFog, ${gl(ST.DUNES_NEAR.alpha)} * ridge(p, horizon, vec4(${floats([ST.DUNES_NEAR.yOffset, ST.DUNES_NEAR.amp, ST.DUNES_NEAR.freq, ST.DUNES_NEAR.offset])}), true));
    } else {
        bg = mix(bg, uHorizon, ${gl(ST.MOUNTAINS_FAR.alpha)} * ridge(p, horizon, vec4(${floats([ST.MOUNTAINS_FAR.yOffset, ST.MOUNTAINS_FAR.roughness, ST.MOUNTAINS_FAR.seedOffset, 0])}), false));
        bg = mix(bg, uFog, ${gl(ST.MOUNTAINS_NEAR.alpha)} * ridge(p, horizon, vec4(${floats([ST.MOUNTAINS_NEAR.yOffset, ST.MOUNTAINS_NEAR.roughness, ST.MOUNTAINS_NEAR.seedOffset, 0])}), false));
    }
    bg = mix(bg, uFog, seam(p.y, horizon));
    float glowRange = uSize.x * ${gl(GLOW.OUTER_RADIUS_RATIO)};
    vec2 delta = p - vec2(0.5 * uSize.x, horizon + ${gl(GLOW.Y_OFFSET)});
    float glow = 1.0 - ramp(uSize.x * ${gl(GLOW.INNER_RADIUS_RATIO)}, glowRange, length(delta));
    bg += (1.0 - bg) * uHorizon * glow * ${gl(GLOW.ALPHA)};
    float vignette = ramp(${gl(ST.VIGNETTE_INNER_RATIO)}, ${gl(ST.VIGNETTE_OUTER_RATIO)},
        length(p - 0.5 * uSize) / max(uSize.x, uSize.y));
    bg *= 1.0 - uVignetteAlpha * vignette;

    // 壓縮亮部，保留同一色相，也保留亮星和地平線之間的層次。
    float luma = luminance(bg);
    bg *= uLuminanceLimit / max(uLuminanceLimit + luma, EPSILON);
    gl_FragColor = vec4(bg, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;
