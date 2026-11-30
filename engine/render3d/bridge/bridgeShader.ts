// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShader — 畫家橋四邊形的頂點與片段著色器（ADR 0039）  ║
// ║  職責：把 BridgeGeometry 產出的場景座標、UV、染色與 2D     ║
// ║        世界座標畫進線性 HDR 緩衝；在片段著色器裡對         ║
// ║        clipPlanes 做每條邊一像素寬的反鋸齒裁切；寫深度的   ║
// ║        段（障礙物）在單位的頭肩範圍內局部淡出。            ║
// ║  下游：BridgeLayer（所有段共用同一份原始碼，three 共用     ║
// ║        program）。                                         ║
// ║  [ARCH] 貼圖已在 BridgeTextures 設為 premultiplyAlpha 與   ║
// ║  sRGB，取樣到的 t 是預乘且線性的色；不做色調映射與色彩     ║
// ║  空間轉換（由後製負責）。                                  ║
// ║  [ARCH] MAX_CLIP_PLANES、MAX_REVEAL_ZONES 經               ║
// ║  ShaderMaterial.defines 由 R3D_BRIDGE、R3D_UNIT 傳入，不寫  ║
// ║  死上限。裁切迴圈只依 uniform clipCount 提早結束（一致控制  ║
// ║  流），discard 放在迴圈外，避免影響多邊形轉角的 fwidth 導數。║
// ║  [ARCH] 局部淡出（RenderSpec §15「單位」）：片段的 2D 世界   ║
// ║  座標在某隻單位的頭肩橢圓內，而且片段所在的地面線（頂點的   ║
// ║  場景 Z，直立面是常數）比單位的地面線更靠鏡頭一個身體厚度   ║
// ║  （revealMargin）以上＝擋在單位前面，才把整個片段（顏色與    ║
// ║  不透明度）乘上淡出係數；之後不透明度低於 alphaCut 的整個    ║
// ║  丟掉，所以深度與模板也讓出來。revealCount 是 0 的段（非      ║
// ║  障礙物、淡出關掉）整段不算。BridgeLayer 的群組在原點、不旋轉，║
// ║  所以 position.z 就是場景 Z。                              ║
// ╚══════════════════════════════════════════════════════════╝

export const BRIDGE_VERTEX_SHADER = /* glsl */ `
attribute vec4 color;
attribute vec2 world;

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;
varying float vGroundZ;

// 紀錄的顏色是 sRGB 編碼值（CSS 色）；場景緩衝是線性色
vec3 srgbToLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

void main() {
    vUv = uv;
    vColor = vec4(srgbToLinear(color.rgb), color.a);
    vWorld = world;
    vGroundZ = position.z;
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
// 局部淡出：這一幀有幾個單位的頭肩橢圓（0＝這一段不淡出）、每個橢圓（xy 中心、zw 半寬半高，2D 世界 px）、
// 單位的地面線（場景 Z）、淡出到最低時的不透明度倍數、橢圓內全淡的半徑比例、要比單位近多少才算擋在前面（場景單位）
uniform int revealCount;
uniform vec4 revealZones[MAX_REVEAL_ZONES];
uniform float revealGroundZ[MAX_REVEAL_ZONES];
uniform float revealMin;
uniform float revealCore;
uniform float revealMargin;

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;
varying float vGroundZ;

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
    float fade = 1.0;
    for (int i = 0; i < MAX_REVEAL_ZONES; i++) {
        if (i >= revealCount) break;
        vec4 zone = revealZones[i];
        float inside = 1.0 - smoothstep(revealCore, 1.0, length((vWorld - zone.xy) / zone.zw));
        float inFront = step(revealGroundZ[i] + revealMargin, vGroundZ);
        fade = min(fade, mix(1.0, revealMin, inside * inFront));
    }
    vec4 t = texture2D(map, vUv);
    float alpha = t.a * vColor.a * coverage * fade;
    if (alpha < alphaCut) discard;
    gl_FragColor = vec4(t.rgb * vColor.rgb * vColor.a * gain, t.a * vColor.a) * coverage * fade;
}
`;
