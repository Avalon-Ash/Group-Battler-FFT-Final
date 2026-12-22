// ╔══════════════════════════════════════════════════════════╗
// ║ backdropShader — 島外的天空與雲海（RenderSpec §15）         ║
// ║ 島飄在雲海上：畫面上緣是遠方的地平線與霞光，往下是腳下的   ║
// ║ 深處。雲是一張往遠處收的平面（程序雜訊，兩層不同高度），    ║
// ║ 朝太陽的一側亮、背側沉進影色，慢慢飄；鏡頭移動有視差。      ║
// ║ [ARCH] 全部在片段算，不讀貼圖；線性顏色交給既有後製。       ║
// ║ [ARCH] 畫在不透明物件之後、深度 1：被島擋住的像素不算。     ║
// ╚══════════════════════════════════════════════════════════╝

export const backdropVertex = /* glsl */`
varying vec2 vScreen;
void main() {
    vScreen = position.xy * vec2(0.5, -0.5) + 0.5;
    gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

export const backdropFragment = /* glsl */`
uniform vec2 uSize;
uniform vec2 uPan;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uHaze;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uGlow;
uniform vec4 uSky;   // 雲量、星、極光、地火（雲底透出來的紅光）
varying vec2 vScreen;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < SKY_OCTAVES; i++) { s += a * noise(p); p = TURN * p + 7.3; a *= 0.5; }
    return s;
}
/** 一層雲：回傳（濃度、受光） */
vec2 clouds(vec2 q, float cover) {
    vec2 warp = vec2(noise(q * 0.9 + 3.1), noise(q * 0.9 + 9.7)) * 0.8;
    float d = fbm(q + warp);
    float toSun = fbm(q + warp + vec2(-0.28, -0.2));
    float dense = smoothstep(0.78 - cover * 0.7, 0.78 - cover * 0.7 + 0.16, d);
    return vec2(dense, clamp(0.42 + (d - toSun) * 4.6, 0.0, 1.0));
}

void main() {
    float aspect = uSize.x / uSize.y;
    vec2 s = vec2((vScreen.x - 0.5) * aspect, vScreen.y);
    // 上緣亮的霞光往下沉進深處；太陽在左上
    float sun = exp(-dot(s - vec2(-0.55 * aspect, -0.12), s - vec2(-0.55 * aspect, -0.12)) * 1.5);
    vec3 col = mix(uHaze, uDeep, smoothstep(-0.1, 0.75, s.y));
    col += uGlow * sun;

    if (uSky.y > 0.0) {
        vec2 g = s * 46.0 + uPan * 0.35;
        vec2 id = floor(g);
        float h = hash(id);
        vec2 c = fract(g) - 0.5 - (vec2(hash(id + 3.7), hash(id + 8.1)) - 0.5) * 0.7;
        float star = step(0.82, h) * exp(-dot(c, c) * mix(260.0, 90.0, hash(id + 1.3)));
        col += uSky.y * star * (0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 40.0)) * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), hash(id + 5.5)) * (1.0 - s.y * 0.6);
    }
    if (uSky.z > 0.0) {
        // 極光：直立的簾，上緣散開
        float x = s.x * 1.4 + noise(vec2(s.x * 1.7, uTime * 0.05)) * 1.3 + uPan.x * 0.03;
        float fold = pow(noise(vec2(x * 3.0, uTime * 0.08)), 2.0);
        float rays = 0.55 + 0.45 * noise(vec2(x * 34.0, uTime * 0.25));
        float band = smoothstep(0.62, 0.12, s.y) * smoothstep(-0.05, 0.12, s.y);
        col += uSky.z * fold * rays * band * mix(vec3(0.10, 0.85, 0.55), vec3(0.45, 0.25, 0.95), smoothstep(0.4, 0.0, s.y));
    }
    // 往遠處收的雲面：低層密、高層薄而快
    float depth = 1.0 / (s.y * 0.8 + 0.3);
    vec2 plane = vec2(s.x * depth, depth * 1.5);
    vec2 low = clouds(plane * 2.6 + uPan * 0.05 + vec2(uTime * 0.012, 0.0), uSky.x);
    float far = smoothstep(2.9, 1.0, depth);
    vec3 lowCol = mix(uCloudShade, uCloudLit, low.y * (0.6 + 0.4 * sun));
    lowCol += uGlow * low.y * sun * 0.5;
    lowCol += vec3(1.0, 0.24, 0.05) * uSky.w * pow(1.0 - low.y, 2.0) * smoothstep(0.1, 0.9, s.y);
    col = mix(col, mix(uHaze, lowCol, mix(0.45, 1.0, far)), low.x * 0.92);
    vec2 high = clouds(plane * 1.25 + uPan * 0.11 + vec2(uTime * 0.03, 4.0), uSky.x * 0.72);
    col = mix(col, mix(uCloudShade, uCloudLit, high.y), high.x * 0.38);
    // 畫面四周沉下去，視線留在島上
    vec2 v = vScreen - 0.5;
    col *= 1.0 - 0.55 * smoothstep(0.12, 0.62, dot(v, v) * 1.6);
    gl_FragColor = vec4(col, 1.0);
}
`;
