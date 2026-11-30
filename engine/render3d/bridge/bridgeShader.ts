// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShader — 畫家橋四邊形的頂點與片段著色器（ADR 0039）  ║
// ║  職責：把 BridgeGeometry 產出的場景座標、UV、染色與 2D     ║
// ║        世界座標畫進線性 HDR 緩衝；在片段著色器裡對         ║
// ║        clipPlanes 做每條邊一像素寬的反鋸齒裁切。           ║
// ║  下游：BridgeLayer（所有段共用同一份原始碼，three 共用     ║
// ║        program）。                                         ║
// ║  [ARCH] 貼圖已在 BridgeTextures 設為 premultiplyAlpha 與   ║
// ║  sRGB，取樣到的 t 是預乘且線性的色；不做色調映射與色彩     ║
// ║  空間轉換（由後製負責）。                                  ║
// ║  [ARCH] MAX_CLIP_PLANES 經 ShaderMaterial.defines 由       ║
// ║  R3D_BRIDGE.MAX_CLIP_PLANES 傳入，不寫死上限。裁切迴圈只   ║
// ║  依 uniform clipCount 提早結束（一致控制流），discard 放   ║
// ║  在迴圈外，避免影響多邊形轉角的 fwidth 導數。              ║
// ╚══════════════════════════════════════════════════════════╝

export const BRIDGE_VERTEX_SHADER = /* glsl */ `
attribute vec4 color;
attribute vec2 world;

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;

// 紀錄的顏色是 sRGB 編碼值（CSS 色）；場景緩衝是線性色
vec3 srgbToLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

void main() {
    vUv = uv;
    vColor = vec4(srgbToLinear(color.rgb), color.a);
    vWorld = world;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BRIDGE_FRAGMENT_SHADER = /* glsl */ `
// 裁切邊的寬度下限（2D 世界 px）：fwidth 是 0 時不除以 0，邊變成硬邊
#define CLIP_MIN_WIDTH 0.000001
uniform sampler2D map;
uniform float gain;
uniform int clipCount;
uniform vec3 clipPlanes[MAX_CLIP_PLANES];
// 大於 0＝這一段寫深度：不透明度低於它的片段丟掉（不畫、不寫深度、不寫模板）
uniform float alphaCut;

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;

void main() {
    float coverage = 1.0;
    for (int i = 0; i < MAX_CLIP_PLANES; i++) {
        if (i >= clipCount) break;
        vec3 plane = clipPlanes[i];
        float d = dot(plane.xy, vWorld) + plane.z;
        float w = fwidth(d);
        float edge = clamp(d / max(w, CLIP_MIN_WIDTH) + 0.5, 0.0, 1.0);
        coverage *= edge;
    }
    if (coverage <= 0.0) discard;
    vec4 t = texture2D(map, vUv);
    float alpha = t.a * vColor.a * coverage;
    if (alpha < alphaCut) discard;
    gl_FragColor = vec4(t.rgb * vColor.rgb * vColor.a * gain, t.a * vColor.a) * coverage;
}
`;
