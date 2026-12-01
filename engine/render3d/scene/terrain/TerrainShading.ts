// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainShading — 地塊三個材質的外觀著色（地層、圖樣、暗縫）║
// ║  職責：把 MeshLambertMaterial 補上幾件事，不增加材質、       ║
// ║        不增加繪製呼叫：① 側面沿深度分三層色帶（交界每根     ║
// ║        柱子抖動）；② 頂面疊程序圖樣（世界座標取樣，跨格連續）；║
// ║        ③ 格與格之間的暗縫（側面最上緣、格線外側）；④ 側面的   ║
// ║        保底亮度（有色的暗，往柱底與暗縫淡出）；⑤ 冰原的階緣霜  ║
// ║        （側面最上緣的霜帶、頂面稀疏的大斑塊）；⑥ 熔岩的裂紋    ║
// ║        中線發光（壓在格線亮邊以下）。⑤⑥由群系表開關。         ║
// ║        ⑦ 頂面與格線的影內保底（群系表 shadowFloor：輸出不低於  ║
// ║        底色 × 偏冷的保底光色；影子裡仍看得出圖樣與格線）。     ║
// ║  上游：群系表經 BiomeLook → TerrainMesh.setLook 送來的值；   ║
// ║        形狀的參數在 constants/render3d.ts 的 R3D_TILE。     ║
// ║  [ARCH] 受光仍是 three 的 Lambert（法線、主光、陰影、霧都    ║
// ║  走原本的路），這裡只改 diffuseColor、格線的自發光與輸出的   ║
// ║  下限（側面 sideFloor、頂面與格線 shadowFloor；都只是      ║
// ║  max，亮處不動、亮度預算不變）；                            ║
// ║  位置規則不動（RenderSpec §15「地塊」）。圖樣不取樣任何      ║
// ║  貼圖：沒有貼圖上傳、不用 2D 畫布（tests/Render3DContract）。║
// ║  [ARCH] 每柱的層界抖動走 instance 屬性 aTile（TerrainMesh    ║
// ║  用 engine/math/hash 算好填進去），著色器不自己做亂數種子。  ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, type Material, type MeshLambertMaterial } from 'three';
import { R3D_TILE } from '../../../../constants/render3d';
import type { LookState } from '../../lighting/BiomeLook';

/** 顏色比例的分母下限：底色接近黑時不除出非數值 */
const MIN_BASE = 1e-4;

/** 材質的種類：決定補哪一段著色器 */
type TileMaterialKind = 'top' | 'rim' | 'side';

const COMMON_VERTEX = /* glsl */ `
#include <common>
attribute vec2 aTile;
attribute float aEdge;
uniform float uRimY;
varying vec3 vR3dPos;
varying float vR3dDepth;
varying vec2 vR3dTile;
varying float vR3dEdge;
varying float vR3dAbove;
varying float vR3dFade;
`;

const BEGIN_VERTEX = /* glsl */ `
#include <begin_vertex>
vR3dPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
vR3dDepth = (uRimY - transformed.y) * instanceMatrix[1].y;
vR3dTile = aTile;
vR3dEdge = aEdge;
vR3dAbove = (transformed.y + 1.0) * instanceMatrix[1].y;
#ifdef USE_INSTANCING_COLOR
vR3dFade = instanceColor.r;
#else
vR3dFade = 1.0;
#endif
`;

const COMMON_FRAGMENT = /* glsl */ `
#include <common>
varying vec3 vR3dPos;
varying float vR3dDepth;
varying vec2 vR3dTile;
varying float vR3dEdge;
varying float vR3dAbove;
varying float vR3dFade;
uniform vec3 uTintMid;
uniform vec3 uTintLow;
uniform vec2 uStrataEnds;
uniform float uStrataJitter;
uniform float uStrataSoft;
uniform float uSeamSide;
uniform float uSeamSideDepth;
uniform float uSeamRim;
uniform float uSeamRimFrom;
uniform vec3 uPatTint;
uniform float uPatScale;
uniform float uPatAmp;
uniform float uPatCells;
uniform float uPatGrain;
uniform float uGrainRatio;
uniform float uCrackWidth;
uniform float uCrackMean;
uniform vec3 uSideFloor;
uniform vec3 uShadowFloor;
uniform float uSideFloorFade;
uniform vec3 uFrostColor;
uniform float uFrostSide;
uniform float uFrostPatch;
uniform float uFrostSideDepth;
uniform float uFrostScale;
uniform vec2 uFrostRange;
uniform vec3 uCrackGlow;
uniform float uCrackCore;

float r3dHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float r3dValueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(r3dHash(i), r3dHash(i + vec2(1.0, 0.0)), f.x),
               mix(r3dHash(i + vec2(0.0, 1.0)), r3dHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float r3dBlotch(vec2 p) {
    return 0.6 * r3dValueNoise(p) + 0.4 * r3dValueNoise(p * 2.07 + 17.3);
}
// 到最近兩個格點的距離差（Voronoi 的邊上接近 0）：裂紋線與裂紋中線都由它切出來
float r3dCrackDist(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = vec2(r3dHash(i + g), r3dHash(i + g + 57.3));
            float d = length(g + o - f);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
        }
    }
    return d2 - d1;
}
`;

const TOP_FRAGMENT = /* glsl */ `
#include <color_fragment>
float r3dCore = 0.0;
{
    vec2 wp = vR3dPos.xz * uPatScale;
    // 依地形早退（uniform 分支，整個繪製呼叫走同一邊）：裂紋的 Voronoi 只在 uPatCells > 0 的地形算、
    // 斑塊只在 uPatCells < 1 算、霜斑只在 uFrostPatch > 0 算。權重是 0 的那一項本來就乘 0，結果不變。
    float blotchTerm = 0.0;
    if (uPatCells < 1.0) blotchTerm = r3dBlotch(wp) - 0.5;
    float crackTerm = 0.0;
    if (uPatCells > 0.0) {
        float crackDist = r3dCrackDist(wp);
        crackTerm = 1.0 - smoothstep(0.0, uCrackWidth, crackDist) - uCrackMean;
        r3dCore = (1.0 - smoothstep(0.0, uCrackWidth * uCrackCore, crackDist)) * uPatCells;
    }
    float p = mix(blotchTerm, crackTerm, uPatCells);
    diffuseColor.rgb *= 1.0 + p * uPatAmp * (uPatTint - 1.0);
    diffuseColor.rgb *= 1.0 + (r3dHash(floor(wp * uGrainRatio)) - 0.5) * 2.0 * uPatGrain;
    if (uFrostPatch > 0.0) {
        float frost = smoothstep(uFrostRange.x, uFrostRange.y, r3dBlotch(vR3dPos.xz * uFrostScale + 91.7)) * uFrostPatch;
        diffuseColor.rgb = mix(diffuseColor.rgb, uFrostColor * vColor.rgb, frost);
    }
}
`;

const TOP_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += uCrackGlow * r3dCore * vR3dFade;
`;

const SIDE_FRAGMENT = /* glsl */ `
#include <color_fragment>
float r3dSideSeam = 1.0;
{
    float j1 = vR3dTile.x * uStrataJitter;
    float j2 = vR3dTile.y * uStrataJitter;
    float b1 = smoothstep(uStrataEnds.x + j1 - uStrataSoft, uStrataEnds.x + j1 + uStrataSoft, vR3dDepth);
    float b2 = smoothstep(uStrataEnds.y + j2 - uStrataSoft, uStrataEnds.y + j2 + uStrataSoft, vR3dDepth);
    diffuseColor.rgb *= mix(mix(vec3(1.0), uTintMid, b1), uTintLow, b2);
    float frostBand = uFrostSide * (1.0 - smoothstep(0.0, uFrostSideDepth, vR3dDepth));
    diffuseColor.rgb = mix(diffuseColor.rgb, uFrostColor * vColor.rgb, frostBand);
    r3dSideSeam = 1.0 - uSeamSide * (1.0 - smoothstep(0.0, uSeamSideDepth, vR3dDepth));
    diffuseColor.rgb *= r3dSideSeam;
}
`;

const SIDE_FLOOR = /* glsl */ `
outgoingLight = max(outgoingLight, uSideFloor * vR3dFade * r3dSideSeam * smoothstep(0.0, uSideFloorFade, vR3dAbove));
#include <envmap_fragment>
`;

/** 頂面與格線的影內保底：輸出不低於「底色 × 保底光色」（受光的地方一定比它亮，不受影響；影子裡的圖樣與格線因為乘了底色而保留） */
const SHADOW_FLOOR = /* glsl */ `
outgoingLight = max(outgoingLight, uShadowFloor * diffuseColor.rgb * vR3dFade);
#include <envmap_fragment>
`;

const RIM_FRAGMENT = /* glsl */ `
#include <color_fragment>
float r3dSeam = 1.0 - uSeamRim * smoothstep(uSeamRimFrom, 1.0, vR3dEdge);
diffuseColor.rgb *= r3dSeam;
`;

const RIM_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance *= r3dSeam;
`;

/** 三個材質共用的 uniform（值只在 setLook 與建構時寫） */
type Uniform<T> = { value: T };
interface TileUniforms {
    uRimY: Uniform<number>;
    uTintMid: Uniform<Color>;
    uTintLow: Uniform<Color>;
    uStrataEnds: Uniform<readonly number[]>;
    uStrataJitter: Uniform<number>;
    uStrataSoft: Uniform<number>;
    uSeamSide: Uniform<number>;
    uSeamSideDepth: Uniform<number>;
    uSeamRim: Uniform<number>;
    uSeamRimFrom: Uniform<number>;
    uPatTint: Uniform<Color>;
    uPatScale: Uniform<number>;
    uPatAmp: Uniform<number>;
    uPatCells: Uniform<number>;
    uPatGrain: Uniform<number>;
    uGrainRatio: Uniform<number>;
    uCrackWidth: Uniform<number>;
    uCrackMean: Uniform<number>;
    uSideFloor: Uniform<Color>;
    uShadowFloor: Uniform<Color>;
    uSideFloorFade: Uniform<number>;
    uFrostColor: Uniform<Color>;
    uFrostSide: Uniform<number>;
    uFrostPatch: Uniform<number>;
    uFrostSideDepth: Uniform<number>;
    uFrostScale: Uniform<number>;
    uFrostRange: Uniform<readonly number[]>;
    uCrackGlow: Uniform<Color>;
    uCrackCore: Uniform<number>;
}

/** 分量相除（顏色比例）：out＝num ÷ den，den 太小時用下限 */
function ratio(out: Color, num: Color, den: Color): void {
    out.setRGB(num.r / Math.max(den.r, MIN_BASE), num.g / Math.max(den.g, MIN_BASE), num.b / Math.max(den.b, MIN_BASE));
}

export class TerrainShading {
    private readonly uniforms: TileUniforms;

    /** @param rimY 單位柱裡格線外緣的高度（負值，頂面在 0）：層深從這裡算起 */
    constructor(rimY: number) {
        this.uniforms = {
            uRimY: { value: rimY },
            uTintMid: { value: new Color(1, 1, 1) },
            uTintLow: { value: new Color(1, 1, 1) },
            uStrataEnds: { value: R3D_TILE.STRATA_ENDS },
            uStrataJitter: { value: R3D_TILE.STRATA_JITTER },
            uStrataSoft: { value: R3D_TILE.STRATA_SOFT },
            uSeamSide: { value: R3D_TILE.SEAM_SIDE },
            uSeamSideDepth: { value: R3D_TILE.SEAM_SIDE_DEPTH },
            uSeamRim: { value: R3D_TILE.SEAM_RIM },
            uSeamRimFrom: { value: R3D_TILE.SEAM_RIM_FROM },
            uPatTint: { value: new Color(1, 1, 1) },
            uPatScale: { value: 1 },
            uPatAmp: { value: 0 },
            uPatCells: { value: 0 },
            uPatGrain: { value: 0 },
            uGrainRatio: { value: R3D_TILE.PATTERN_GRAIN_RATIO },
            uCrackWidth: { value: R3D_TILE.PATTERN_CRACK_WIDTH },
            uCrackMean: { value: R3D_TILE.PATTERN_CRACK_MEAN },
            uSideFloor: { value: new Color(0, 0, 0) },
            uShadowFloor: { value: new Color(0, 0, 0) },
            uSideFloorFade: { value: R3D_TILE.SIDE_FLOOR_FADE },
            uFrostColor: { value: new Color(0, 0, 0) },
            uFrostSide: { value: 0 },
            uFrostPatch: { value: 0 },
            uFrostSideDepth: { value: R3D_TILE.FROST_SIDE_DEPTH },
            uFrostScale: { value: R3D_TILE.FROST_PATCH_SCALE },
            uFrostRange: { value: [R3D_TILE.FROST_PATCH_FROM, R3D_TILE.FROST_PATCH_TO] },
            uCrackGlow: { value: new Color(0, 0, 0) },
            uCrackCore: { value: R3D_TILE.CRACK_CORE_RATIO },
        };
    }

    /** 把這一種材質補上對應的著色器片段；三個材質共用同一份 uniform */
    public patch(material: MeshLambertMaterial, kind: TileMaterialKind): void {
        const fragment = kind === 'top' ? TOP_FRAGMENT : kind === 'side' ? SIDE_FRAGMENT : RIM_FRAGMENT;
        material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, this.uniforms);
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', COMMON_VERTEX)
                .replace('#include <begin_vertex>', BEGIN_VERTEX);
            let frag = shader.fragmentShader
                .replace('#include <common>', COMMON_FRAGMENT)
                .replace('#include <color_fragment>', fragment);
            if (kind === 'rim') frag = frag.replace('#include <emissivemap_fragment>', RIM_EMISSIVE);
            if (kind === 'top') frag = frag.replace('#include <emissivemap_fragment>', TOP_EMISSIVE);
            frag = frag.replace('#include <envmap_fragment>', kind === 'side' ? SIDE_FLOOR : SHADOW_FLOOR);
            shader.fragmentShader = frag;
        };
        const cacheKey = `r3dTile:${kind}`;
        (material as Material).customProgramCacheKey = () => cacheKey;
    }

    /** 這一幀的外觀（BiomeLook 內插好的值）：層色與圖樣色換成相對底色的比例 */
    public setLook(look: LookState): void {
        const u = this.uniforms;
        ratio(u.uTintMid.value, look.tileSideMid, look.tileSide);
        ratio(u.uTintLow.value, look.tileSideLow, look.tileSide);
        ratio(u.uPatTint.value, look.tilePattern, look.tileTop);
        u.uPatScale.value = look.patScale;
        u.uPatAmp.value = look.patAmp;
        u.uPatCells.value = look.patCells;
        u.uPatGrain.value = look.patGrain;
        u.uSideFloor.value.copy(look.sideFloor);
        u.uShadowFloor.value.copy(look.shadowFloor);
        u.uFrostColor.value.copy(look.frostColor);
        u.uFrostSide.value = look.frostSide;
        u.uFrostPatch.value = look.frostPatch;
        u.uCrackGlow.value.copy(look.crackGlow);
    }
}
