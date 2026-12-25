// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShader — 畫家橋四邊形的頂點與片段著色器（ADR 0039）  ║
// ║  職責：把 BridgeGeometry 產出的場景座標、UV、染色與 2D     ║
// ║        世界座標畫進線性 HDR 緩衝；在片段著色器裡對         ║
// ║        裁切的半平面做每條邊一像素寬的反鋸齒；寫深度的     ║
// ║        段（障礙物）在單位的頭肩範圍內局部淡出。            ║
// ║  下游：BridgeLayer（所有段共用同一份原始碼，three 共用     ║
// ║        program）。                                         ║
// ║  [ARCH] 貼圖已在 BridgeTextures 設為 premultiplyAlpha 與   ║
// ║  sRGB，取樣到的 t 是預乘且線性的色；不做色調映射與色彩     ║
// ║  空間轉換（由後製負責）。                                  ║
// ║  [ARCH] 一段可以有多張來源圖（ADR 0042）：頂點 tag 帶貼圖槽 ║
// ║  與加法；取樣用 textureLod 0（貼圖沒有 mip），所以分支裡    ║
// ║  取樣不靠導數。加法與 OVER 共用混合狀態，加法 alpha 是 0。║
// ║  輔色附件同時累積加法光，供 AdditiveOverlap 合成。         ║
// ║  [ARCH] 特效權重變體（define FX_WEIGHT，ADR 0033 延伸到新   ║
// ║  渲染器）：同一份原始碼，顏色輸出 0、alpha 輸出這個片段的    ║
// ║  特效權重＝加法或 screen 片段預乘後的最大通道（截在 0～1），  ║
// ║  不透明度混合的片段是 0。混合狀態由 BridgeLayer 設成只把     ║
// ║  緩衝的 alpha 乘上（1 − 權重）。fxAll＝整段都是 screen。     ║
// ║  [ARCH] 頂點還原 3 個 vec4 的裁切距離；沒有上傳的組由原   ║
// ║  缺省距離補齊，內插與反鋸齒照舊。discard 在               ║
// ║  fwidth 之後。MAX_REVEAL_ZONES 經 defines 由 R3D_UNIT 傳入。║
// ║  [ARCH] 局部淡出（RenderSpec §15「單位」）：片段的 2D 世界   ║
// ║  座標在某隻單位的頭肩橢圓內，而且片段所在的地面線（頂點的   ║
// ║  場景 Z，直立面是常數）比單位的地面線更靠鏡頭一個身體厚度   ║
// ║  （revealMargin）以上＝擋在單位前面，才把整個片段（顏色與    ║
// ║  不透明度）乘上淡出係數；之後不透明度低於 alphaCut 的整個    ║
// ║  丟掉，所以深度與模板也讓出來。revealCount 是 0 的段（非      ║
// ║  障礙物、淡出關掉）整段不算。BridgeLayer 的群組在原點、不旋轉，║
// ║  所以 position.z 就是場景 Z。                              ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_BRIDGE } from '../../../constants/render3d';
import { BRIDGE_CLIP_GROUP_SIZES, BRIDGE_CLIP_INSIDE } from './bridgeShared';

/** 依槽號取樣的二分分支（葉子是常數索引） */
function sampleChain(lo: number = 0, hi: number = R3D_BRIDGE.BATCH_TEXTURES): string {
    if (hi - lo === 1) return `return textureLod(maps[${lo}], p, 0.0);`;
    const mid = (lo + hi) >> 1;
    return `if (slot < ${mid}) { ${sampleChain(lo, mid)} } else { ${sampleChain(mid, hi)} }`;
}

/** 由緩衝的分組還原成片段著色器原本的 vec4；缺席組不讀舊資料。 */
const CLIP_COMPONENTS = 'xyzw';
const clipAttributes = BRIDGE_CLIP_GROUP_SIZES.map((size, i) => `attribute vec${size} clip${i};`).join('\n');
const clipGroups = BRIDGE_CLIP_GROUP_SIZES.map((size, i) =>
    `vec${size} group${i} = tag.z > ${i}.0 ? clip${i} : vec${size}(${BRIDGE_CLIP_INSIDE.toFixed(1)});`,
).join('\n    ');
const clipComponents = BRIDGE_CLIP_GROUP_SIZES.flatMap((size, i) =>
    Array.from(CLIP_COMPONENTS.slice(0, size), (component) => `group${i}.${component}`),
);
const clipVaryings = Array.from({ length: clipComponents.length / CLIP_COMPONENTS.length }, (_, i) => {
    const start = i * CLIP_COMPONENTS.length;
    return `vClip${i} = vec4(${clipComponents.slice(start, start + CLIP_COMPONENTS.length).join(', ')});`;
}).join('\n    ');

/**
 * 貼圖槽與加法旗標：四個角同值，所以照常內插再四捨五入，不宣告 flat。flat 在 Metal（iPhone）上每次繪製都要先改寫索引（ADR 0074）。
 * FLAT_TAG 只給實機對照（R3D_BRIDGE.OLD_SEND_QUERY_KEY）。
 */
const TAG_VARYING = `#ifdef FLAT_TAG
#define TAG_TYPE ivec2
flat varying ivec2 vTag;
#else
#define TAG_TYPE vec2
varying vec2 vTag;
#endif`;

export const BRIDGE_VERTEX_SHADER = /* glsl */ `
attribute vec4 color;
attribute vec2 world;
attribute vec4 tag;
${clipAttributes}

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;
varying float vGroundZ;
varying vec4 vClip0;
varying vec4 vClip1;
varying vec4 vClip2;
${TAG_VARYING}

// 紀錄的顏色是 sRGB 編碼值（CSS 色）；場景緩衝是線性色
vec3 srgbToLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

void main() {
    vUv = uv;
    vColor = vec4(srgbToLinear(color.rgb), color.a);
    vWorld = world;
    vGroundZ = position.z;
    ${clipGroups}
    ${clipVaryings}
    vTag = TAG_TYPE(tag.xy);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BRIDGE_FRAGMENT_SHADER = /* glsl */ `
// 裁切邊的寬度下限（2D 世界 px）：fwidth 是 0 時不除以 0，邊變成硬邊
#define CLIP_MIN_WIDTH 0.000001
uniform sampler2D maps[BATCH_TEXTURES];
uniform float addGain;
// 1＝整段 screen，0＝加法和 OVER
uniform float fxAll;
#ifndef FX_WEIGHT
layout(location = 1) out vec4 lightRemaining;
#endif
// 這一段的受光色（障礙物＝群系表 obstacleTint；其他段白色）
uniform vec3 runTint;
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
varying vec4 vClip0;
varying vec4 vClip1;
varying vec4 vClip2;
${TAG_VARYING}

float clipCoverage(vec4 d) {
    vec4 edge = clamp(d / max(fwidth(d), vec4(CLIP_MIN_WIDTH)) + 0.5, 0.0, 1.0);
    return edge.x * edge.y * edge.z * edge.w;
}

// 著色器語言只准用常數索引貼圖陣列
vec4 sampleMap(int slot, vec2 p) {
    ${sampleChain()}
}

void main() {
    ivec2 tag = ivec2(vec2(vTag) + 0.5);
    float coverage = clipCoverage(vClip0) * clipCoverage(vClip1) * clipCoverage(vClip2);
    if (coverage <= 0.0) discard;
    float fade = 1.0;
    for (int i = 0; i < MAX_REVEAL_ZONES; i++) {
        if (i >= revealCount) break;
        vec4 zone = revealZones[i];
        float inside = 1.0 - smoothstep(revealCore, 1.0, length((vWorld - zone.xy) / zone.zw));
        float inFront = step(revealGroundZ[i] + revealMargin, vGroundZ);
        fade = min(fade, mix(1.0, revealMin, inside * inFront));
    }
    vec4 t = sampleMap(tag.x, vUv);
    float alpha = t.a * vColor.a * coverage * fade;
    if (alpha < alphaCut) discard;
    bool add = tag.y == 1;
    vec4 shaded = vec4(t.rgb * vColor.rgb * runTint * vColor.a * (add ? addGain : 1.0), add ? 0.0 : t.a * vColor.a) * coverage * fade;
#ifdef FX_WEIGHT
    float weight = (add || fxAll > 0.5) ? clamp(max(shaded.r, max(shaded.g, shaded.b)), 0.0, 1.0) : 0.0;
    gl_FragColor = vec4(0.0, 0.0, 0.0, weight);
#else
    gl_FragColor = shaded;
    // R 記 1 − 中性光。SCREEN 用最強通道做衰減，留下三通道都仍有的光。
    // G 記負的冪次和。SCREEN 保留這個較保守的肩點估計。
    float neutral = min(shaded.r, min(shaded.g, shaded.b));
    float cover = fxAll > 0.5 ? max(shaded.r, max(shaded.g, shaded.b)) : shaded.a;
    float power = add ? -${R3D_BRIDGE.ADD_OVERLAP_POWER_SCALE.toFixed(1)} * pow(neutral, ${R3D_BRIDGE.ADD_OVERLAP_POWER.toFixed(1)}) : 0.0;
    lightRemaining = vec4(add ? -neutral : cover, power, 0.0, shaded.a);
#endif
}
`;
