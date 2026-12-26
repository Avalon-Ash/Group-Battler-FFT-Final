// ╔══════════════════════════════════════════════════════════╗
// ║  bridgeShader — 畫家橋四邊形的頂點與片段著色器（ADR 0039）  ║
// ║  職責：頂點照「第幾筆、哪個角」從 BridgeGeometry 的資料貼圖 ║
// ║        算出場景座標、UV、染色與裁切距離，畫進線性 HDR 緩衝；在片段著色器裡對         ║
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
// ║  貼地變體反算成員 UV，和一般變體共用混合輸出。輔色附件同時累積加法光，供 AdditiveOverlap 合成。         ║
// ║  [ARCH] 特效權重變體（define FX_WEIGHT，ADR 0033 延伸到新   ║
// ║  渲染器）：同一份原始碼，顏色輸出 0、alpha 輸出這個片段的    ║
// ║  特效權重＝加法或 screen 片段預乘後的最大通道（截在 0～1），  ║
// ║  不透明度混合的片段是 0。混合狀態由 BridgeLayer 設成只把     ║
// ║  緩衝的 alpha 乘上（1 − 權重）。fxAll＝整段都是 screen。     ║
// ║  [ARCH] 裁切：頂點查資料貼圖裡這一筆的半平面，算出最多 12  ║
// ║  個距離放進 3 個 vec4，沒用到的給很大的值；discard 在      ║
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

import { DRAPE_HEX_HALF_H, DRAPE_HEX_PLANES, DRAPE_HEX_RADIUS } from '../../renderers/bridge/BridgeDrape';
import { HEX_SIZE } from '../../../constants';
import { R3D_BRIDGE } from '../../../constants/render3d';
import { PROJECTED_GLSL } from '../WorldSpace';
import { CLIP_SIDES, DATA_TEX_WIDTH, QUAD_TEXELS, TAG_ADD } from './BridgeGeometry';

/** 依槽號取樣的二分分支（葉子是常數索引） */
function sampleChain(lo: number = 0, hi: number = R3D_BRIDGE.BATCH_TEXTURES): string {
    if (hi - lo === 1) return `return textureLod(maps[${lo}], p, 0.0);`;
    const mid = (lo + hi) >> 1;
    return `if (slot < ${mid}) { ${sampleChain(lo, mid)} } else { ${sampleChain(mid, hi)} }`;
}

/** 沒用到的半平面距離（2D 世界 px），片段著色器算出的覆蓋率是 1 */
const CLIP_INSIDE = 1e6;
const CLIP_COMPONENTS = 'xyzw';
/** 第 i 條半平面的距離寫進 vClip0..2 的哪一個分量 */
const clipDistances = Array.from({ length: R3D_BRIDGE.MAX_CLIP_PLANES }, (_, i) =>
    `if (sides > ${i}) vClip${Math.floor(i / CLIP_COMPONENTS.length)}.${CLIP_COMPONENTS[i % CLIP_COMPONENTS.length]} = dot(quadTexel(plane + ${i}).xyz, at);`).join('\n        ');

export const BRIDGE_VERTEX_SHADER = /* glsl */ `
// position＝第幾筆、s、t
uniform highp sampler2D uQuads;
#ifdef DRAPE_SURFACE
// x、頂面繪製 y、高度、格半徑（coversTile）。
uniform int uDrapeTileStart;
uniform vec3 uDrapeHex[${DRAPE_HEX_PLANES}];
uniform vec2 uDrapeMargin;
uniform int uDrapeMeta;
varying vec2 vDrapeUv;
varying vec4 vHexA;
varying vec2 vHexB;
#endif

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;
varying float vGroundZ;
varying vec4 vClip0;
varying vec4 vClip1;
varying vec4 vClip2;
varying vec2 vTag;

// 紀錄的顏色是 sRGB 編碼值（CSS 色）；場景緩衝是線性色
vec3 srgbToLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec4 quadTexel(int i) {
    return texelFetch(uQuads, ivec2(i % ${DATA_TEX_WIDTH}, i / ${DATA_TEX_WIDTH}), 0);
}
${PROJECTED_GLSL}
void main() {
    int first = int(position.x) * ${QUAD_TEXELS};
    vec4 a = quadTexel(first), b = quadTexel(first + 1), c = quadTexel(first + 2), d = quadTexel(first + 3);
    vec2 w = a.xy + position.y * a.zw + position.z * b.xy;
    vec2 st = position.yz;
    vec2 atClip = w;
#ifdef DRAPE_SURFACE
    vec4 tile = quadTexel(uDrapeTileStart + gl_InstanceID);
    vec4 member = quadTexel(uDrapeMeta + int(position.x));
    vec2 foot = tile.xy + vec2(0.0, tile.z);
    vec2 distance = r3dUnprojectFootDelta(foot - member.xy);
    float reach = member.z + float(${HEX_SIZE});
    float determinant = a.z * b.y - a.w * b.x;
    // 退化或未涵蓋這格：整片移出裁切空間，不做除法。
    // tile.w＝這格只准詠唱圖案，member.w＝這個成員是詠唱圖案。
    if (determinant == 0.0 || tile.w > member.w || dot(distance, distance) > reach * reach) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    vec2 extent = vec2(float(${DRAPE_HEX_RADIUS}), float(${DRAPE_HEX_HALF_H}));
    vec2 quadMin = a.xy + min(vec2(0.0), a.zw) + min(vec2(0.0), b.xy);
    vec2 quadMax = a.xy + max(vec2(0.0), a.zw) + max(vec2(0.0), b.xy);
    if (any(lessThan(quadMax, foot - extent)) || any(greaterThan(quadMin, foot + extent))) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    vec2 low = max(quadMin, foot - extent - uDrapeMargin);
    vec2 high = min(quadMax, foot + extent + uDrapeMargin);
    atClip = mix(low, high, position.yz);
    vec2 delta = atClip - a.xy;
    st = vec2(delta.x * b.y - delta.y * b.x, a.z * delta.y - a.w * delta.x) / determinant;
    vDrapeUv = st;
    vec3 hexAt = vec3(atClip - foot, 1.0);
    vHexA = vec4(dot(uDrapeHex[0], hexAt), dot(uDrapeHex[1], hexAt), dot(uDrapeHex[2], hexAt), dot(uDrapeHex[3], hexAt));
    vHexB = vec2(dot(uDrapeHex[4], hexAt), dot(uDrapeHex[5], hexAt));
    w = atClip - vec2(0.0, tile.z);
    b.z = tile.z + float(${R3D_BRIDGE.GROUND_LIFT_PX});
#endif
    vUv = c.xy + st * c.zw;
    vWorld = w;
    vec3 rgb = vec3(floor(d.x / 65536.0), mod(floor(d.x / 256.0), 256.0), mod(d.x, 256.0)) / 255.0;
    vColor = vec4(srgbToLinear(rgb), d.y);
    vTag = d.z >= ${TAG_ADD}.0 ? vec2(d.z - ${TAG_ADD}.0, 1.0) : vec2(d.z, 0.0);
    // 貼地：高度固定，地面點在畫的 Y 下方那麼多；直立：地面線固定，高度是地面線減畫的 Y
    vec3 scene = b.w > 0.5 ? r3dFromProjected(vec2(w.x, w.y + b.z), b.z) : r3dFromProjected(vec2(w.x, b.z), b.z - w.y);
    vGroundZ = scene.z;
    vClip0 = vClip1 = vClip2 = vec4(${CLIP_INSIDE.toFixed(1)});
    int clip = int(d.w);
    if (clip > 0) {
        int plane = clip / ${CLIP_SIDES}, sides = clip % ${CLIP_SIDES};
        vec3 at = vec3(atClip, 1.0);
        ${clipDistances}
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(scene, 1.0);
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
#ifdef REVEAL
uniform int revealCount;
uniform vec4 revealZones[MAX_REVEAL_ZONES];
uniform float revealGroundZ[MAX_REVEAL_ZONES];
uniform float revealMin;
uniform float revealCore;
uniform float revealMargin;
#endif

varying vec2 vUv;
varying vec4 vColor;
varying vec2 vWorld;
varying float vGroundZ;
varying vec4 vClip0;
varying vec4 vClip1;
varying vec4 vClip2;
#ifdef DRAPE_SURFACE
varying vec2 vDrapeUv;
varying vec4 vHexA;
varying vec2 vHexB;
#endif
// 貼圖槽、是不是加法：四個角同值，內插後四捨五入
varying vec2 vTag;

float clipCoverage(vec4 d) {
    vec4 edge = clamp(d / max(fwidth(d), vec4(CLIP_MIN_WIDTH)) + 0.5, 0.0, 1.0);
    return edge.x * edge.y * edge.z * edge.w;
}

// 著色器語言只准用常數索引貼圖陣列
vec4 sampleMap(int slot, vec2 p) {
    ${sampleChain()}
}

void main() {
    ivec2 tag = ivec2(vTag + 0.5);
    float coverage = clipCoverage(vClip0) * clipCoverage(vClip1) * clipCoverage(vClip2);
#ifdef DRAPE_SURFACE
    coverage *= clipCoverage(vHexA) * clipCoverage(vec4(vHexB, vec2(${CLIP_INSIDE.toFixed(1)})));
    if (any(lessThan(vDrapeUv, vec2(0.0))) || any(greaterThan(vDrapeUv, vec2(1.0)))) discard;
#endif
    if (coverage <= 0.0) discard;
    float fade = 1.0;
#ifdef REVEAL
    for (int i = 0; i < MAX_REVEAL_ZONES; i++) {
        if (i >= revealCount) break;
        vec4 zone = revealZones[i];
        float inside = 1.0 - smoothstep(revealCore, 1.0, length((vWorld - zone.xy) / zone.zw));
        float inFront = step(revealGroundZ[i] + revealMargin, vGroundZ);
        fade = min(fade, mix(1.0, revealMin, inside * inFront));
    }
#endif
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
