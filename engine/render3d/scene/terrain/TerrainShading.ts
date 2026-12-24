// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainShading — 地塊三個材質的外觀著色（地層、圖樣、暗縫）║
// ║  職責：把 MeshLambertMaterial 補上幾件事，不增加材質、       ║
// ║        不增加繪製呼叫：① 側面沿深度分三層色帶（交界每根     ║
// ║        柱子抖動）；② 頂面疊程序圖樣（世界座標取樣，跨格連續）；║
// ║        ③ 格與格之間的暗縫（側面最上緣、格線外側）；④ 側面的   ║
// ║        保底亮度（有色的暗，往柱底與暗縫淡出）；⑤ 冰原的階緣霜  ║
// ║        （側面最上緣的霜帶、頂面沿有落差崖唇濃而往格心淡出）；  ║
// ║        ⑥ 熔岩的裂紋中線發光（壓在格線亮邊以下）；⑦ 頂面與     ║
// ║        格線的影內保底（群系表 shadowFloor）；⑧ 鄰格落差驅動   ║
// ║        的全地形頂面崖邊亮邊（cliffLip）與崖腳接觸暗部（側面   ║
// ║        貼較低鄰格的柱身下段與頂面貼較高鄰格牆腳，cliffAo）。  ║
// ║        G1 沙紋、冰面刮痕與反光、虛空刻紋只改頂面著色。    ║
// ║        ⑨ 火場焦痕（GroundScorch＋痕貼圖，只在頂面；低光檔）。║
// ║        ⑩ ?light=low 的外圈降光（GLOW_FALL_GLSL，地被共用）。 ║
// ║        ⑪ 手繪色塊三階＋暗斑深邊、無地被格的葉形筆觸、頂緣  ║
// ║        鋸齒草唇（docs/plans/floor-material.md；R3D_PAINT）。 ║
// ║        ⑫ 接地暗影（打光設計 ?lightv 有 CONTACT 的步驟）：    ║
// ║        頂面與格線在保底之後乘 r3dContactShadow，單位光池    ║
// ║        那一項拿掉（UnitPools）；側面不吃。⑬ 同一組步驟的    ║
// ║        RIM_GLOW_SHADOW：格線的自發光在主光被擋處扣掉（讀    ║
// ║        three 替主光算好的陰影項）；崖面保底讀 sideFloorOf。 ║
// ║  上游：群系表經 BiomeLook → TerrainMesh.setLook 送來的值；   ║
// ║        形狀的參數在 constants/render3d.ts 的 R3D_TILE。     ║
// ║  [ARCH] 受光仍是 three 的 Lambert（法線、主光、陰影、霧都    ║
// ║  走原本的路），這裡只改 diffuseColor、格線的自發光與輸出的   ║
// ║  下限（側面 sideFloor、頂面與格線 shadowFloor；都只是      ║
// ║  max，亮處不動、亮度預算不變）；                            ║
// ║  位置規則不動（RenderSpec §15「地塊」）。圖樣不取樣任何      ║
// ║  貼圖：沒有貼圖上傳、不用 2D 畫布（tests/Render3DContract）。║
// ║  [ARCH] aTile.xy 是層界抖動，z 的絕對值提供 G1 變體；      ║
// ║  紋路在格頂局部座標取樣。六向鄰格落差                       ║
// ║  走 aDropA／aDropB（TerrainMesh 由 GridCache.computeEdgeDrops ║
// ║  算好填進去），著色器不自己做亂數種子或查地形高度。          ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Vector2, Vector3, Vector4, type Material, type MeshLambertMaterial, type Texture } from 'three';
import { HEX_SIZE } from '../../../../constants';
import { R3D_FX_POOLS, R3D_GROUND_COVER, R3D_LIGHT_MOOD, R3D_PAINT, type R3dFloorMaterial, type R3dRelief, R3D_RAMP, R3D_MOOD_GLOW_FALL, R3D_SCORCH, R3D_SHADOW, type R3dLightMood, R3D_SIDE_ZONES, type R3dSideZones, R3D_GROUND_DECOR, R3D_GROUND_LIGHT_CAP, R3D_TILE, R3D_UNIT_POOLS } from '../../../../constants/render3d';
import { GRASS_DETAIL, ICE_SHEEN, SAND_RIPPLES, VOID_RUNES } from '../../../../data/vfx/terrainAmbience';
import type { TerrainAmbienceEntry } from '../../../../types';
import type { LookState } from '../../lighting/BiomeLook';
import { RAMP_GLSL, RAMP_NORMAL_VERTEX } from './tileRamp';
import { WorldSpace } from '../../WorldSpace';
import { lightDesign, sideFloorOf } from '../../lighting/LightDesign';
import { UNIT_CONTACT_SHADOW, UNIT_POOL_CAPPED_GLSL, UNIT_POOL_GLSL, UNIT_POOL_HEIGHT_SCALE, UNIT_POOL_STRIDE, type UnitPools } from '../../lighting/UnitPools';
import { FX_POOL_GLSL, type FxPools } from '../../lighting/FxPools';
import { SCORCH_GLSL, SCORCH_STRIDE, type GroundScorch } from '../../lighting/GroundScorch';
import { LIGHTING } from '../../../../constants/lighting';

/** 顏色比例的分母下限：底色接近黑時不除出非數值 */
const MIN_BASE = 1e-4;
/** 六角形的邊數（與 HexGeometry / GridCache.getEdgeTable 同序） */
const EDGE_COUNT = 6;
const NO_GLOW = [0, 0, 0] as const;
/** 展開成多段 GLSL 時的分隔（換行加縮排） */
const SEP = '\n    ';
/** 預設六角內切圓半徑（外接圓半徑＝1 時為 √3 ÷ 2）；setEdgeNormals 會以實際幾何覆寫 */
const DEFAULT_APOTHEM = Math.sqrt(3) / 2;

/** 材質的種類：決定補哪一段著色器 */
type TileMaterialKind = 'top' | 'rim' | 'side';

const GROUND_DETAIL_MODE = { NONE: 0, GRASS: 0, SAND_RIPPLES: 1, ICE_SHEEN: 2, RUNES: 3 } as const;
const { SURFACE } = R3D_GROUND_DECOR;
const glslFloat = (value: number): string => value.toExponential();
const glslPoint = (x: number, y: number): string => `vec2(${glslFloat(x)}, ${glslFloat(y)})`;
const runeEnds = Array.from({ length: VOID_RUNES.arms }, (_, i) => {
    const angle = i * (2 * Math.PI / VOID_RUNES.arms);
    return glslPoint(Math.cos(angle) * VOID_RUNES.armLength, Math.sin(angle) * VOID_RUNES.armLength);
});

const TOP_DETAIL_FUNCTIONS = /* glsl */ `
${SCORCH_GLSL}
uniform int uGroundDetailMode;
uniform vec2 uGroundPixel;
uniform float uGroundSandPhases[${SAND_RIPPLES.variantPhases.length}];
uniform float uGroundRuneMask[${VOID_RUNES.variantMask.length}];

uniform vec3 uPaintShade;
uniform vec3 uPaintLight;
uniform float uPaintAmp;
uniform float uPaintScale;
uniform float uLeafAmp;
uniform vec3 uDirtTint;
uniform vec2 uDirt;

// 一片葉（畫布像素座標，基部在原點、朝畫面上方，往左右張 ang）：覆蓋率 0～1
float r3dLeaf(vec2 p, float ang, float len, float aa) {
    float c = cos(ang);
    float s = sin(ang);
    vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
    float y = -q.y;
    float w = ${glslFloat(R3D_PAINT.LEAF_WIDTH)} * sin(3.14159265 * clamp(y / len, 0.0, 1.0));
    float d = max(abs(q.x) - w, max(-y, y - len));
    return 1.0 - smoothstep(-aa, aa, d);
}
// 一叢三片葉
float r3dLeafTuft(vec2 p, float aa) {
    return max(r3dLeaf(p, 0.0, ${glslFloat(R3D_PAINT.LEAF_LENGTH)}, aa),
        max(r3dLeaf(p, ${glslFloat(-R3D_PAINT.LEAF_SPREAD)}, ${glslFloat(R3D_PAINT.LEAF_LENGTH * R3D_PAINT.LEAF_SIDE_RATIO)}, aa),
            r3dLeaf(p, ${glslFloat(R3D_PAINT.LEAF_SPREAD)}, ${glslFloat(R3D_PAINT.LEAF_LENGTH * R3D_PAINT.LEAF_SIDE_RATIO)}, aa)));
}
// 葉形筆觸：只在沒有地被的格（amt 已乘 1 − 草量），位置是 GRASS_DETAIL.tufts，每格雜湊決定畫哪幾叢、鏡像
void r3dLeaves(vec2 local, float seed, float amt, vec3 lightCol, vec3 shadeCol, inout vec3 col) {
    vec2 px = local / uGroundPixel;
    float aa = max(0.5 * length(fwidth(px)), ${glslFloat(SURFACE.MIN_AA_PX)});
    float leaf = 0.0;
    float shadow = 0.0;
    ${GRASS_DETAIL.tufts.map((t, i) => `{
        float h = r3dHash(vec2(seed * 57.0 + ${glslFloat(i + 1)}, ${glslFloat(R3D_PAINT.LEAF_SEED_STEP * (i + 1))}));
        if (h < ${glslFloat(R3D_PAINT.LEAF_KEEP)}) {
            float h2 = r3dHash(vec2(h * 91.7, seed * 13.3)) - 0.5;
            float tilt = h2 * ${glslFloat(2 * R3D_PAINT.LEAF_TILT)};
            vec2 p = (px - ${glslPoint(t.x, t.y)}) * vec2(h < ${glslFloat(R3D_PAINT.LEAF_KEEP / 2)} ? -1.0 : 1.0, 1.0);
            p = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p / (1.0 + h2 * ${glslFloat(2 * R3D_PAINT.LEAF_SIZE_JITTER)});
            leaf = max(leaf, r3dLeafTuft(p, aa));
            shadow = max(shadow, r3dLeafTuft(p - ${glslPoint(R3D_PAINT.LEAF_SHADOW_OFFSET[0], R3D_PAINT.LEAF_SHADOW_OFFSET[1])}, aa));
        }
    }`).join(SEP)}
    col = mix(col, shadeCol, shadow * (1.0 - leaf) * ${glslFloat(R3D_PAINT.LEAF_SHADOW)} * amt);
    col = mix(col, lightCol, leaf * ${glslFloat(R3D_PAINT.LEAF_LIGHT)} * amt);
}

float r3dGroundSegment(vec2 p, vec2 a, vec2 b) {
    vec2 v = b - a;
    return length(p - a - v * clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0));
}

vec3 r3dGroundDetail(vec3 base, vec2 local, int variant) {
    if (uGroundDetailMode == ${GROUND_DETAIL_MODE.NONE}) return base;
    vec2 px = local / uGroundPixel;
    float aa = max(0.5 * length(fwidth(px)), ${glslFloat(SURFACE.MIN_AA_PX)});
    if (uGroundDetailMode == ${GROUND_DETAIL_MODE.SAND_RIPPLES}) {
        // 舊沙紋使用未壓縮的局部 Y，畫出的線才沿著地面。
        px = local / uGroundPixel.x;
        float offset = ${glslFloat(SAND_RIPPLES.offsetAmplitude)} * uGroundSandPhases[variant % ${SAND_RIPPLES.variantPhases.length}];
        float wave = sin(px.x * ${glslFloat(SAND_RIPPLES.waveFrequency)} + offset) * ${glslFloat(SAND_RIPPLES.waveAmplitude)};
        float distanceToRow = abs(px.y - wave - offset -
            clamp(round((px.y - wave - offset) / ${glslFloat(SAND_RIPPLES.rowSpacing)}),
                ${glslFloat(SAND_RIPPLES.rowFrom)}, ${glslFloat(SAND_RIPPLES.rowTo)}) * ${glslFloat(SAND_RIPPLES.rowSpacing)});
        float line = 1.0 - smoothstep(0.0, aa, distanceToRow - ${glslFloat(SAND_RIPPLES.lineWidth / 2)});
        float ends = smoothstep(${glslFloat(SAND_RIPPLES.xFrom)} - aa, ${glslFloat(SAND_RIPPLES.xFrom)}, px.x) *
            (1.0 - smoothstep(${glslFloat(SAND_RIPPLES.xTo)}, ${glslFloat(SAND_RIPPLES.xTo)} + aa, px.x));
        return base * (1.0 - line * ends * ${glslFloat(SAND_RIPPLES.alpha * SURFACE.SAND_CONTRAST)});
    }
    if (uGroundDetailMode == ${GROUND_DETAIL_MODE.ICE_SHEEN}) {
        float scratch = 0.0;
        ${ICE_SHEEN.scratches.map(([x1, y1, x2, y2]) => `scratch = max(scratch,
            1.0 - smoothstep(0.0, aa, r3dGroundSegment(px, ${glslPoint(x1, y1)}, ${glslPoint(x2, y2)}) -
            ${glslFloat(ICE_SHEEN.scratchWidth / 2)}));`).join('\n        ')}
        float band = 0.5 + (px.x + px.y) / ${glslFloat(4 * HEX_SIZE * ICE_SHEEN.gradientSpan)};
        float sheen = 1.0 - smoothstep(0.0, ${glslFloat(ICE_SHEEN.bandHalfWidth * SURFACE.ICE_SHEEN_WIDTH_SCALE)}, abs(band - ${glslFloat(SURFACE.ICE_SHEEN_CENTER)}));
        float edge = 1.0 - smoothstep(${glslFloat(HEX_SIZE * ICE_SHEEN.radiusRatio)} - aa, ${glslFloat(HEX_SIZE * ICE_SHEEN.radiusRatio)}, length(local / uGroundPixel.x));
        return mix(base, uFrostColor * vR3dMeta.w,
            max(scratch * ${glslFloat(SURFACE.ICE_SCRATCH_ALPHA)}, sheen * edge * ${glslFloat(SURFACE.ICE_SHEEN_ALPHA)}));
    }
    if (uGroundRuneMask[variant % ${VOID_RUNES.variantMask.length}] == 0.0) return base;
    float rune = 0.0;
    ${runeEnds.map((end) => `rune = max(rune, 1.0 - smoothstep(0.0, aa,
        r3dGroundSegment(px, vec2(0.0), ${end}) - ${glslFloat(VOID_RUNES.lineWidth / 2)}));`).join('\n    ')}
    return mix(base, uRimColor * vR3dMeta.w, rune * ${glslFloat(VOID_RUNES.alpha * SURFACE.RUNE_CONTRAST)});
}
`;

/** 每格草量的 instance 屬性（TerrainMesh 寫、格線片段讀） */
export const TILE_COVER_ATTR = 'aTileCover';

const COMMON_VERTEX = /* glsl */ `
#include <common>
attribute vec3 aTile;
attribute float aEdge;
attribute float aFace;
attribute vec3 aDropA;
attribute vec3 aDropB;
attribute float ${TILE_COVER_ATTR};
uniform float uRimY;
varying float vR3dCover;
varying vec3 vR3dPos;
varying vec4 vR3dLocal;
varying vec4 vR3dMeta;
varying vec3 vR3dTile;
varying vec3 vR3dDropA;
varying vec3 vR3dDropB;
${RAMP_GLSL}
`;

const BEGIN_VERTEX = /* glsl */ `
#include <begin_vertex>
transformed = r3dRampPos;
vR3dPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
float r3dSideDrop = aFace < 0.5 ? aDropA.x
    : aFace < 1.5 ? aDropA.y
    : aFace < 2.5 ? aDropA.z
    : aFace < 3.5 ? aDropB.x
    : aFace < 4.5 ? aDropB.y
    : aDropB.z;
vR3dLocal = vec4(transformed.xz, aEdge, r3dSideDrop);
#ifdef USE_INSTANCING_COLOR
float r3dFade = instanceColor.r;
#else
float r3dFade = 1.0;
#endif
vR3dMeta = vec4(
    (uRimY - transformed.y) * instanceMatrix[1].y,
    -transformed.y * instanceMatrix[1].y,
    (transformed.y + 1.0) * instanceMatrix[1].y,
    r3dFade
);
vR3dTile = aTile;
vR3dCover = ${TILE_COVER_ATTR};
vR3dDropA = aDropA;
vR3dDropB = aDropB;
`;

/** 低環境光的外圈降光（R3D_MOOD_GLOW_FALL）：地塊與地被共用同一份 uniform（poolUniforms），自發光乘 r3dGlowFall(世界位置)；沒接 uniform 時全 0，回 1 */
export const GLOW_FALL_GLSL = /* glsl */ `
uniform vec4 uGlowFall;
uniform float uGlowFallMin;
// 0＝戰場內圈（FROM 以內）、1＝外圈（TO 以外）；沒接 uniform 時回 1
float r3dOuterT(vec3 p) {
    if (uGlowFall.w <= uGlowFall.z) return 1.0;
    return smoothstep(uGlowFall.z, uGlowFall.w, length(p.xz - uGlowFall.xy));
}
float r3dGlowFall(vec3 p) {
    if (uGlowFallMin >= 1.0) return 1.0;
    return mix(1.0, uGlowFallMin, r3dOuterT(p));
}
`;

const COMMON_FRAGMENT = /* glsl */ `
#include <common>
varying float vR3dRamp;
${UNIT_POOL_GLSL}
${UNIT_POOL_CAPPED_GLSL}
${FX_POOL_GLSL}
varying vec3 vR3dPos;
varying vec4 vR3dLocal;
varying vec4 vR3dMeta;
varying vec3 vR3dTile;
varying vec3 vR3dDropA;
varying vec3 vR3dDropB;
uniform vec3 uTintMid;
uniform vec3 uTintLow;
uniform vec2 uStrataEnds;
uniform float uStrataJitter;
uniform float uStrataSoft;
uniform float uSeamSide;
uniform float uSeamSideDepth;
uniform float uSeamRim;
uniform float uSeamRimFrom;
uniform float uRimCoverFade;
uniform float uRimCoverFadeCenter;
uniform vec3 uRimToTop;
uniform float uRimDropFade;
varying float vR3dCover;
uniform vec3 uPatTint;
uniform float uPatScale;
uniform float uPatAmp;
uniform float uPatCells;
uniform float uPatGrain;
uniform float uGrainRatio;
uniform float uCrackWidth;
uniform float uCrackMean;
uniform vec3 uSideFloor;
uniform vec4 uZoneJoint;
uniform vec4 uZoneShade;
uniform vec4 uZoneLip;
uniform vec3 uZoneGlow;
uniform vec2 uZoneTeeth;
uniform vec3 uSoilTint;
uniform vec4 uSoilBand;
uniform vec2 uSoilGroove;
uniform vec3 uSoilCorner;
uniform vec4 uSoilFace;
uniform vec3 uSoilMass;
uniform vec2 uSoilCap;
uniform vec4 uSoilCapColor;
${GLOW_FALL_GLSL}
// 草甸格的格線淡化量（草量 × RIM_FADE；內圈換 RIM_FADE_CENTER）
float r3dRimFade(vec3 p) { return vR3dCover * mix(uRimCoverFadeCenter, uRimCoverFade, r3dOuterT(p)); }
uniform vec2 uZoneQuoin;
uniform vec3 uSideToTop;
uniform vec3 uShadowFloor;
uniform float uSideFloorFade;
uniform vec3 uFrostColor;
uniform float uFrostSide;
uniform float uFrostPatch;
uniform float uFrostSideDepth;
uniform float uFrostScale;
uniform vec2 uFrostRange;
uniform vec3 uCrackGlow;
uniform vec4 uMelt;
uniform vec4 uMeltNet;
uniform vec3 uMeltColor;
uniform vec3 uMeltCrust;
uniform float uMeltTime;
uniform vec3 uTop2Tint;
uniform float uTop2Cover;
uniform float uTop2Scale;
uniform float uTop2Soft;
uniform float uTop2JointScale;
uniform float uTop2JointWidth;
uniform float uTop2JointDark;
uniform float uStrataLines;
uniform float uStrataLineStep;
uniform float uStrataLineWidth;
uniform float uStrataLineWobble;
uniform float uCrackCore;
uniform vec2 uEdgeN[6];
uniform float uTopEdgeScale;
uniform float uDropMin;
uniform float uDropFull;
uniform float uFrostLip;
uniform float uFrostLipFrom;
uniform float uFrostLipNoiseScale;
uniform float uFrostLipNoiseAmp;
uniform float uCliffLip;
uniform float uCliffLipFrom;
uniform vec3 uRimColor;
uniform float uCliffAo;
uniform float uCliffFootDepth;
uniform float uTopAoFrom;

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
// 累積單條邊對頂面這一點的崖唇霜、崖邊亮邊（鄰格較低 d > 0）與牆腳接觸暗部（鄰格較高 d < 0）
void r3dAccumEdge(vec2 p, vec2 n, float d, float noiseShift, inout float frostLip, inout float cliffLip, inout float topAo) {
    float prox = clamp(dot(p, n) * uTopEdgeScale, 0.0, 1.0);
    if (d > uDropMin) {
        float dropAmt = smoothstep(uDropMin, uDropFull, d);
        if (uFrostLip > 0.0) {
            float fNear = smoothstep(uFrostLipFrom + noiseShift, 1.0, prox);
            frostLip = max(frostLip, fNear * fNear * dropAmt);
        }
        if (uCliffLip > 0.0) {
            float cNear = smoothstep(uCliffLipFrom, 1.0, prox);
            cliffLip = max(cliffLip, cNear * dropAmt);
        }
    } else if (d < -uDropMin && uCliffAo > 0.0) {
        float riseAmt = smoothstep(uDropMin, uDropFull, -d);
        float aNear = smoothstep(uTopAoFrom, 1.0, prox);
        topAo = max(topAo, aNear * riseAmt);
    }
}
`;

/** 熔池內的底色倍率（池內不畫色塊，表面壓暗，顏色主要靠熔體自發光） */
const MELT_BASE = 0.75;

const TOP_FRAGMENT = /* glsl */ `
#include <color_fragment>
float r3dCore = 0.0;
float r3dMelt = 0.0;
float r3dMeltNet = 0.0;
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
    vec3 r3dPrePaint = diffuseColor.rgb;
    // 空地（R3dFloorMaterial.DIRT）：扭曲後的低頻斑，跨好幾格；空地內換泥色，色塊與葉都不畫
    float r3dDirt = 0.0;
    if (uDirt.x > 0.0) {
        vec2 dq = vR3dPos.xz * uDirt.y;
        float df = r3dBlotch(dq + (vec2(r3dBlotch(dq * 2.1 + 3.3), r3dBlotch(dq * 2.1 + 8.8)) - 0.5) * 0.8);
        float dsoft = max(0.02, fwidth(df));
        r3dDirt = smoothstep(1.0 - uDirt.x - dsoft, 1.0 - uDirt.x + dsoft, df + 0.25);
    }
    // 手繪色塊（R3D_PAINT）：扭曲後的低頻斑切成暗、底、亮三階，暗斑邊緣深一點；平均由群系表的兩色守恆
    if (uPaintAmp > 0.0) {
        vec2 q = vR3dPos.xz * uPaintScale;
        vec2 warp = vec2(r3dBlotch(q * ${glslFloat(R3D_PAINT.WARP_FREQ)} + 5.2), r3dBlotch(q * ${glslFloat(R3D_PAINT.WARP_FREQ)} + 11.9)) - 0.5;
        float f = r3dBlotch(q + warp * ${glslFloat(R3D_PAINT.WARP)});
        float fw = fwidth(f);
        float soft = max(${glslFloat(R3D_PAINT.EDGE_SOFT)}, fw);
        float shade = 1.0 - smoothstep(${glslFloat(R3D_PAINT.CUT_SHADE)} - soft, ${glslFloat(R3D_PAINT.CUT_SHADE)} + soft, f);
        float light = smoothstep(${glslFloat(R3D_PAINT.CUT_LIGHT)} - soft, ${glslFloat(R3D_PAINT.CUT_LIGHT)} + soft, f);
        float beadW = max(${glslFloat(R3D_PAINT.BEAD_WIDTH)}, fw);
        float bead = exp(-abs(f - ${glslFloat(R3D_PAINT.CUT_SHADE - R3D_PAINT.BEAD_WIDTH)}) / beadW);
        vec3 tone = mix(mix(vec3(1.0), uPaintShade, shade), uPaintLight, light) * (1.0 - bead * ${glslFloat(R3D_PAINT.BEAD_DARK)});
        diffuseColor.rgb *= mix(vec3(1.0), tone, uPaintAmp * (1.0 - r3dDirt));
    }
    if (uFrostPatch > 0.0) {
        float frost = smoothstep(uFrostRange.x, uFrostRange.y, r3dBlotch(vR3dPos.xz * uFrostScale + 91.7)) * uFrostPatch;
        diffuseColor.rgb = mix(diffuseColor.rgb, uFrostColor * vColor.rgb, frost);
    }
    int variant = max(0, int(round(abs(vR3dTile.z))) - 1);
    vec3 r3dPreDetail = diffuseColor.rgb;
    diffuseColor.rgb = r3dGroundDetail(diffuseColor.rgb, vR3dLocal.xy, variant);
    if (uLeafAmp > 0.0) {
        float leafAmt = uLeafAmp * (1.0 - clamp(vR3dCover, 0.0, 1.0)) * (1.0 - r3dDirt);
        if (leafAmt > 0.0) {
            r3dLeaves(vR3dLocal.xy, r3dHash(vR3dTile.xy * 113.0 + vR3dTile.z), leafAmt,
                r3dPrePaint * uPaintLight * ${glslFloat(R3D_PAINT.LEAF_LIFT)}, r3dPrePaint * uPaintShade * ${glslFloat(1 - R3D_PAINT.BEAD_DARK)}, diffuseColor.rgb);
        }
    }
    if (r3dDirt > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, r3dPreDetail * uDirtTint, r3dDirt);
    // 第二材質（R3D_TOP2，last-mile 包 4 的 B1）：世界座標的低頻斑塊，跨格成片；斑塊內是石板（換色＋石縫），蓋掉格內圖樣
    if (uTop2Cover > 0.0) {
        float m = smoothstep(1.0 - uTop2Cover - uTop2Soft, 1.0 - uTop2Cover + uTop2Soft, r3dBlotch(vR3dPos.xz * uTop2Scale + 113.7));
        if (m > 0.0) {
            float joint = 1.0 - smoothstep(0.0, uTop2JointWidth, r3dCrackDist(vR3dPos.xz * uTop2JointScale + 41.3));
            vec3 slab = r3dPreDetail * uTop2Tint * (1.0 - joint * uTop2JointDark);
            diffuseColor.rgb = mix(diffuseColor.rgb, slab, m);
        }
    }
    if (uFrostLip > 0.0 || uCliffLip > 0.0 || uCliffAo > 0.0) {
        float frostLip = 0.0;
        float cliffLip = 0.0;
        float topAo = 0.0;
        float noiseShift = uFrostLip > 0.0
            ? (r3dBlotch(vR3dPos.xz * uFrostLipNoiseScale + 37.1) - 0.5) * uFrostLipNoiseAmp
            : 0.0;
        vec2 lp = vR3dLocal.xy;
        r3dAccumEdge(lp, uEdgeN[0], vR3dDropA.x, noiseShift, frostLip, cliffLip, topAo);
        r3dAccumEdge(lp, uEdgeN[1], vR3dDropA.y, noiseShift, frostLip, cliffLip, topAo);
        r3dAccumEdge(lp, uEdgeN[2], vR3dDropA.z, noiseShift, frostLip, cliffLip, topAo);
        r3dAccumEdge(lp, uEdgeN[3], vR3dDropB.x, noiseShift, frostLip, cliffLip, topAo);
        r3dAccumEdge(lp, uEdgeN[4], vR3dDropB.y, noiseShift, frostLip, cliffLip, topAo);
        r3dAccumEdge(lp, uEdgeN[5], vR3dDropB.z, noiseShift, frostLip, cliffLip, topAo);
        if (frostLip > 0.0) {
            diffuseColor.rgb = mix(diffuseColor.rgb, uFrostColor * vR3dMeta.w, frostLip * uFrostLip);
        }
        if (cliffLip > 0.0) {
            diffuseColor.rgb = mix(diffuseColor.rgb, uRimColor * vR3dMeta.w, cliffLip * uCliffLip);
        }
        // 斜坡蓋住了牆腳：不再壓暗
        if (topAo > 0.0) {
            diffuseColor.rgb *= 1.0 - topAo * uCliffAo * (1.0 - vR3dRamp);
        }
    }
}
// 坡面蓋住了倒角：格線改畫在坡上
if (vR3dRamp > 0.0) {
    float toEdge = 0.0;
    for (int i = 0; i < ${EDGE_COUNT}; i++) toEdge = max(toEdge, dot(vR3dLocal.xy, uEdgeN[i]) * uTopEdgeScale * ${glslFloat(R3D_TILE.TOP_INSET)});
    diffuseColor.rgb = mix(diffuseColor.rgb, uRimColor * vR3dMeta.w, smoothstep(${glslFloat(R3D_RAMP.LINE_FROM - R3D_RAMP.LINE_SOFT)}, ${glslFloat(R3D_RAMP.LINE_FROM + R3D_RAMP.LINE_SOFT)}, toEdge) * ${glslFloat(R3D_RAMP.LINE)} * vR3dRamp);
}
// 熔池（R3dFloorMaterial.MELT；uMelt.x＝0 時整段不算）
if (uMelt.x > 0.0) {
    vec2 mq = vR3dPos.xz * uMelt.y;
    float mf = r3dBlotch(mq + (vec2(r3dBlotch(mq * 1.9 + 2.7), r3dBlotch(mq * 1.9 + 9.1)) - 0.5) * 0.7);
    float msoft = max(0.015, fwidth(mf));
    float cut = 1.0 - uMelt.x - 0.25;
    r3dMelt = smoothstep(cut - msoft, cut + msoft, mf);
    float crust = smoothstep(cut - uMeltCrust.x - msoft, cut - uMeltCrust.x + msoft, mf) * (1.0 - r3dMelt);
    diffuseColor.rgb *= 1.0 - crust * uMeltCrust.y;
    if (r3dMelt > 0.0) {
        vec2 np = vR3dPos.xz * uMeltNet.x;
        float t = uMeltTime * uMeltNet.z * uMeltNet.x;
        float d = min(r3dCrackDist(np + vec2(t, 0.37 * t)), r3dCrackDist(np * 1.31 + vec2(-0.61 * t, t) + 7.3));
        r3dMeltNet = (1.0 - smoothstep(0.0, uMeltNet.y + fwidth(d), d)) * r3dMelt;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uMeltCrust.z, r3dMelt);
        r3dCore *= 1.0 - r3dMelt;
    }
}
`;

const TOP_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += uCrackGlow * r3dCore * vR3dMeta.w;
if (r3dMelt > 0.0) {
    // 熔體：池心自發光＋亮網；菲涅爾只在池內（法線是平的，朝上）
    float fres = pow(1.0 - clamp(dot(vec3(0.0, 1.0, 0.0), normalize(cameraPosition - vR3dPos)), 0.0, 1.0), 3.0);
    totalEmissiveRadiance += uMeltColor * (r3dMelt * uMelt.z * (1.0 + fres * uMelt.w) + r3dMeltNet * uMeltNet.w) * vR3dMeta.w;
}
totalEmissiveRadiance *= r3dGlowFall(vR3dPos);
`;

const SIDE_FRAGMENT = /* glsl */ `
#include <color_fragment>
// 土崖斷面的底色（R3dSoilSide.SOIL 上層 ÷ 群系表 tileSide；沒有斷面時是 1）
diffuseColor.rgb *= uSoilTint;
float r3dSideSeam = 1.0;
float r3dSideFoot = 1.0;
float r3dZoneJointAmt = 0.0;
// 縫的自發光用的覆蓋率：縫寬細於一像素時乘「縫寬 ÷ 像素寬」（守恆），不然 1 像素的平移就讓發光的縫一閃一閃（r3d:shots 平移項）
float r3dZoneGlowAmt = 0.0;
// 到柱角的距離（側面三區算；沒有三區時當作很遠）：土崖在柱角壓暗，一根根柱子才分得開
float r3dToCorner = 1e3;
// 這一面的水平法線（側面三區算）：土崖用它分受光面與背光面，一根根柱子才有前後
vec2 r3dFaceN = vec2(0.0);
// 側面三區（R3D_SIDE_ZONES）：中段砌石、轉角隅石、頂緣唇；參數全為 0 時不改顏色
if (uZoneLip.w > 0.0 || uZoneShade.x > 0.0 || uZoneShade.y > 0.0) {
    vec2 lp = vR3dLocal.xy;
    float apo = -1e9;
    vec2 fn = vec2(1.0, 0.0);
    for (int i = 0; i < ${EDGE_COUNT}; i++) {
        float d = dot(lp, uEdgeN[i]);
        if (d > apo) { apo = d; fn = uEdgeN[i]; }
    }
    float halfSide = apo * ${glslFloat(Math.tan(Math.PI / EDGE_COUNT))};
    float s = dot(lp, vec2(-fn.y, fn.x));
    float toCorner = max(halfSide - abs(s), 0.0);
    r3dToCorner = toCorner;
    r3dFaceN = fn;
    float course = uZoneJoint.x;
    float block = uZoneJoint.y;
    float row = floor(vR3dPos.y / course);
    float fy = fract(vR3dPos.y / course);
    float odd = mod(row, 2.0);
    float quoinLen = mix(uZoneQuoin.x, uZoneQuoin.y, odd) * block;
    bool inQuoin = uZoneShade.w > 0.0 && toCorner < quoinLen;
    float sx = (s + halfSide) / block + odd * uZoneJoint.z;
    float fx = fract(sx);
    float dV = inQuoin ? 1e3 : min(fx, 1.0 - fx) * block;
    if (uZoneShade.w > 0.0) dV = min(dV, abs(toCorner - quoinLen));
    float dH = min(fy, 1.0 - fy) * course;
    float aaS = max(fwidth(s), 0.0001);
    float aaY = max(fwidth(vR3dPos.y), 0.0001);
    float jH = 1.0 - smoothstep(uZoneJoint.w, uZoneJoint.w + aaY, dH);
    float jV = 1.0 - smoothstep(uZoneJoint.w, uZoneJoint.w + aaS, dV);
    r3dZoneJointAmt = max(jH * step(0.0001, uZoneShade.x), jV * step(0.0001, uZoneShade.y));
    r3dZoneGlowAmt = max(jH * step(0.0001, uZoneShade.x) * min(1.0, uZoneJoint.w / aaY), jV * step(0.0001, uZoneShade.y) * min(1.0, uZoneJoint.w / aaS));
    vec2 blockId = inQuoin ? vec2(row, sign(s) * 7.0) : vec2(row, floor(sx));
    float jitter = (fract(sin(dot(blockId + fn * 13.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 2.0 * uZoneShade.z;
    diffuseColor.rgb *= (1.0 + jitter + (inQuoin ? uZoneShade.w : 0.0)) * (1.0 - jH * uZoneShade.x) * (1.0 - jV * uZoneShade.y);
    // 頂緣唇：頂面色往下延，下緣沿水平起伏
    float wob = (r3dValueNoise(vR3dPos.xz * ${glslFloat(R3D_SIDE_ZONES.LIP_NOISE_FREQ)}) - 0.5) * 2.0 * uZoneLip.z;
    // 草皮垂苔（R3dFloorMaterial.TEETH）：沿面的雜訊三次方，少數幾處垂得長
    if (uZoneTeeth.x > 0.0) {
        float drip = r3dValueNoise(vec2(s * uZoneTeeth.y, fn.x * 7.3 + fn.y * 3.1 + vR3dTile.x * 11.0));
        wob += uZoneTeeth.x * drip * drip * drip;
    }
    float lip = (1.0 - smoothstep(uZoneLip.x + wob - uZoneLip.y, uZoneLip.x + wob + uZoneLip.y, vR3dMeta.x)) * uZoneLip.w;
    // 草皮帽下緣的陰影（R3dSoilSide.CAP_SHADOW）：唇的下緣往下一段壓暗，帽子讀成往外懸
    if (uSoilCap.x > 0.0) {
        float under = vR3dMeta.x - (uZoneLip.x + wob);
        diffuseColor.rgb *= 1.0 - uSoilCap.x * (1.0 - smoothstep(0.0, uSoilCap.y, under)) * step(0.0, under);
    }
    // 草皮帽的顏色（R3dSoilSide.CAP_COLOR）：唇從頂面色往苔綠拉，帽子才讀成草皮，不是頂面往下延的一條
    vec3 lipCol = mix(vColor.rgb * diffuse * uSideToTop, uSoilCapColor.rgb * vR3dMeta.w, uSoilCapColor.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, lipCol, lip);
    r3dZoneJointAmt *= 1.0 - lip;
    r3dZoneGlowAmt *= 1.0 - lip;
}
{
    float j1 = vR3dTile.x * uStrataJitter;
    float j2 = vR3dTile.y * uStrataJitter;
    float b1 = smoothstep(uStrataEnds.x + j1 - uStrataSoft, uStrataEnds.x + j1 + uStrataSoft, vR3dMeta.x);
    float b2 = smoothstep(uStrataEnds.y + j2 - uStrataSoft, uStrataEnds.y + j2 + uStrataSoft, vR3dMeta.x);
    diffuseColor.rgb *= mix(mix(vec3(1.0), uTintMid, b1), uTintLow, b2);
    // 土層與直溝（R3dSoilSide.BAND／GROOVE）：沿世界高度分層、每層明度不同，層界一條暗線；直溝用水平座標的雜訊（沿垂直方向不變）
    if (uSoilBand.x > 0.0) {
        float sy = vR3dPos.y / uSoilBand.y + (r3dValueNoise(vR3dPos.xz * 2.3) - 0.5) * uSoilBand.w / uSoilBand.y;
        float layer = floor(sy);
        float fy = fract(sy);
        float aaB = max(fwidth(sy), 0.0001);
        float tone = 1.0 + (r3dHash(vec2(layer, 7.7)) - 0.5) * 2.0 * uSoilBand.x;
        float line = 1.0 - smoothstep(0.0, aaB * 1.5 + 0.07, min(fy, 1.0 - fy));
        // 層界線隨機拿掉一部分（R3dSoilSide.MASS 的第三項）：層厚不再等距
        if (uSoilMass.z > 0.0) line *= step(uSoilMass.z, r3dHash(vec2(floor(sy + 0.5), 3.1)));
        // 跨柱的大塊侵蝕（R3dSoilSide.MASS）：沿島外圍與高度的低頻斑，暗斑跨好幾根柱子
        if (uSoilMass.x > 0.0) {
            vec2 mq = vec2(vR3dPos.x - vR3dPos.z, vR3dPos.y * 1.6) * uSoilMass.y;
            float m = r3dValueNoise(mq) * 0.65 + r3dValueNoise(mq * 2.3 + 4.1) * 0.35;
            tone *= 1.0 - uSoilMass.x * smoothstep(0.45, 0.72, m);
        }
        float groove = smoothstep(0.66, 0.74, r3dValueNoise(vR3dPos.xz * uSoilGroove.y + vec2(0.0, vR3dPos.y * 0.6)));
        float corner = 1.0 - smoothstep(0.0, uSoilCorner.y, r3dToCorner);
        tone *= 1.0 + (r3dHash(vR3dTile.xy * 71.3 + 5.1) - 0.5) * 2.0 * uSoilCorner.z;
        // 面光的法線往島的徑向拉（R3dSoilSide.FACE_ROUND）：相鄰兩面不再一亮一暗，整座島讀成一大塊受光的形，不是一根根柱子
        vec2 r3dRad = vR3dPos.xz - uGlowFall.xy;
        vec2 r3dLitN = dot(r3dRad, r3dRad) > 1e-6 ? normalize(mix(r3dFaceN, normalize(r3dRad), uSoilFace.w)) : r3dFaceN;
        tone *= 1.0 + uSoilFace.z * dot(r3dLitN, uSoilFace.xy);
        diffuseColor.rgb *= tone * (1.0 - line * uSoilBand.z) * (1.0 - groove * uSoilGroove.x) * (1.0 - corner * uSoilCorner.x);
    }
    float frostBand = uFrostSide * (1.0 - smoothstep(0.0, uFrostSideDepth, vR3dMeta.x));
    diffuseColor.rgb = mix(diffuseColor.rgb, uFrostColor * vColor.rgb, frostBand);
    // 岩層橫紋（R3D_TILE.STRATA_LINE_*，B2）：沿世界高度等距的暗線，沿水平方向微微起伏，相鄰柱子接得起來
    if (uStrataLines > 0.0) {
        float sy = vR3dPos.y + (r3dValueNoise(vR3dPos.xz * 1.7) - 0.5) * uStrataLineWobble;
        float d = abs(fract(sy / uStrataLineStep) - 0.5) * uStrataLineStep;
        float aaS = max(fwidth(sy), 0.0001);
        diffuseColor.rgb *= 1.0 - uStrataLines * (1.0 - smoothstep(uStrataLineWidth, uStrataLineWidth + aaS, d));
    }
    r3dSideSeam = 1.0 - uSeamSide * (1.0 - smoothstep(0.0, uSeamSideDepth, vR3dMeta.x));
    diffuseColor.rgb *= r3dSideSeam;
    float sDrop = vR3dLocal.w;
    if (uCliffAo > 0.0 && sDrop > uDropMin) {
        float dropAmt = smoothstep(uDropMin, uDropFull, sDrop);
        float aboveFoot = sDrop - vR3dMeta.y;
        float footProx = 1.0 - smoothstep(0.0, uCliffFootDepth, max(0.0, aboveFoot));
        r3dSideFoot = 1.0 - footProx * dropAmt * uCliffAo;
        diffuseColor.rgb *= r3dSideFoot;
    }
}
`;

/**
 * 焦痕（頂面）：火場留下的手繪痕貼圖（GroundScorch.SCORCH_GLSL，地被共用同一份；TerrainTextures；ADR 0053）。
 * 地面顏色往貼圖顏色拉（乘法：芯焦黑、外緣淺），多塊重疊取最暗。
 * 不發光（12-09 拿掉餘燼）。r3dScorchK 之後也乘進底色，影內保底跟著暗。
 */
const SCORCH = /* glsl */ `
vec3 r3dScorchK = uScorchCount > 0 ? r3dScorchMul(vR3dPos) : vec3(1.0);
outgoingLight *= r3dScorchK;
`;

/** 焦痕也壓影內保底（保底是 max，不壓的話影子裡的痕會被墊回來） */
const SCORCH_FLOOR = /* glsl */ `
diffuseColor.rgb *= r3dScorchK;
`;

/** 單位腳前的光池與特效光池：乘底色加進出射光（法線取幾何的面法線；格線材質的 normal 會往上拉，所以讀 vNormal） */
const POOL_LIGHT = /* glsl */ `
if (uPoolCount > 0 || uFxCount > 0) {
    vec3 r3dPoolN = transformNormalByInverseViewMatrix(normalize(vNormal), viewMatrix);
    outgoingLight += diffuseColor.rgb * (r3dUnitPoolsCapped(vR3dPos, r3dPoolN) + r3dFxPools(vR3dPos, r3dPoolN)) * vR3dMeta.w;
}
`;

/** 接地暗影的步驟（UNIT_CONTACT_SHADOW）：單位不加光，只剩特效光池那一圈 */
const POOL_LIGHT_FX_ONLY = /* glsl */ `
if (uFxCount > 0) {
    vec3 r3dPoolN = transformNormalByInverseViewMatrix(normalize(vNormal), viewMatrix);
    outgoingLight += diffuseColor.rgb * r3dFxPools(vR3dPos, r3dPoolN) * vR3dMeta.w;
}
`;

/**
 * 格線的自發光跟著主光（R3dLightDesign.RIM_GLOW_SHADOW < 1 的步驟；只有格線材質）。讀的是 three 替主光算好的陰影項，不另取陰影圖：
 * three 把陰影乘進 directLight.color 再交給 RE_Direct，這裡把 RE_Direct 換成一層轉手（RIM_SUN_TAP），方向和主光
 * （directionalLights[0]，唯一投影的光排第一，UnitMaterial 同一個前提）相同的那一次就把收到的顏色記下來；
 * 它對主光原色的比例＝這個片段的主光露出多少，和法線無關，所以背向太陽的倒角也照樣在影子裡變暗。
 * 放在光池與保底之前：影子裡的格線仍有影內保底。three 改了 chunk、接不上轉手時兩段都不放（自發光照舊），不留半套。
 */
const RIM_SUN_TAP_TARGET = '#include <lights_lambert_pars_fragment>';
const RIM_SUN_TAP = /* glsl */ `
#include <lights_lambert_pars_fragment>
vec3 r3dSunSeen = vec3(-1.0);
void r3dDirectLambert(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
#if NUM_DIR_LIGHTS > 0
    // 同一個方向＝主光那一次（點光的方向是逐片段算的，補光是另一個方向）
    if (dot(directLight.direction, directionalLights[0].direction) > 0.9999) r3dSunSeen = directLight.color;
#endif
    RE_Direct_Lambert(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#undef RE_Direct
#define RE_Direct r3dDirectLambert
`;
const RIM_GLOW_LIT = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
if (r3dSunSeen.r >= 0.0) {
    float r3dOpen = saturate(dot(r3dSunSeen, vec3(1.0)) / max(dot(directionalLights[0].color, vec3(1.0)), 1e-4));
    outgoingLight -= totalEmissiveRadiance * ((1.0 - r3dOpen) * ${(1 - lightDesign.RIM_GLOW_SHADOW).toFixed(3)});
}
#endif
`;

/** 接地暗影：乘在保底之後的出射光上（影子裡也看得到腳下那一塊；乘法，不會變負）。只給頂面與格線 */
const CONTACT_SHADOW = /* glsl */ `
if (uPoolCount > 0) outgoingLight *= 1.0 - r3dContactShadow(vR3dPos);
`;

const UNIT_POOLS = (UNIT_CONTACT_SHADOW ? POOL_LIGHT_FX_ONLY : POOL_LIGHT) + /* glsl */ `{
    // 地面受光的保色相壓縮（R3D_GROUND_LIGHT_CAP）：最亮的色頻超過 KNEE 後等比壓，三個色頻一起縮，色相不變；
    // 技能光池與事件點光疊在亮沙上不再被色調映射推成近白
    float r3dLitMax = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
    if (r3dLitMax > ${glslFloat(R3D_GROUND_LIGHT_CAP.KNEE)}) {
        outgoingLight *= (${glslFloat(R3D_GROUND_LIGHT_CAP.KNEE)} + (r3dLitMax - ${glslFloat(R3D_GROUND_LIGHT_CAP.KNEE)}) * ${glslFloat(R3D_GROUND_LIGHT_CAP.SLOPE)}) / r3dLitMax;
    }
}
`;

const SIDE_FLOOR = /* glsl */ `
outgoingLight = max(outgoingLight, uSideFloor * vR3dMeta.w * r3dSideSeam * r3dSideFoot * smoothstep(0.0, uSideFloorFade, vR3dMeta.z));
#include <envmap_fragment>
`;

/**
 * 頂面與格線的影內保底：輸出不低於「底色 × 保底光色」（影子裡的圖樣與格線因為乘了底色而保留）。
 * 接上保底的地方用軟膝（多項式平滑 max，寬度＝保底 × R3D_SHADOW.FLOOR_KNEE）：硬 max 會把影緣的暗端切平，
 * 保底高的地形（冰原）影緣因此變窄變硬。比保底亮超過膝寬的地方不受影響。
 */
const SHADOW_FLOOR = /* glsl */ `
vec3 r3dFloor = uShadowFloor * diffuseColor.rgb * vR3dMeta.w;
vec3 r3dKnee = max(r3dFloor * ${glslFloat(R3D_SHADOW.FLOOR_KNEE)} - abs(outgoingLight - r3dFloor), 0.0);
outgoingLight = max(outgoingLight, r3dFloor) + r3dKnee * r3dKnee / max(4.0 * ${glslFloat(R3D_SHADOW.FLOOR_KNEE)} * r3dFloor, vec3(1e-5));
#include <envmap_fragment>
`;

const RIM_FRAGMENT = /* glsl */ `
#include <color_fragment>
// 草甸格的格線退到背景（地被層的草量 × R3D_GROUND_COVER.RIM_FADE；只減格線那一項，崖腳暗角照舊）
float r3dCoverFade = r3dRimFade(vR3dPos);
diffuseColor.rgb *= mix(vec3(1.0), uRimToTop, r3dCoverFade);
float r3dSeam = 1.0 - uSeamRim * smoothstep(uSeamRimFrom, 1.0, vR3dLocal.z) * (1.0 - r3dCoverFade);
if (uCliffAo > 0.0 && vR3dLocal.w < -uDropMin) {
    float riseAmt = smoothstep(uDropMin, uDropFull, -vR3dLocal.w);
    r3dSeam *= 1.0 - riseAmt * uCliffAo;
}
diffuseColor.rgb *= r3dSeam;
// 崖邊（朝外是落差）的倒角往頂面色靠（R3dFloorMaterial.RIM_DROP_FADE）：島緣那條亮邊不再讀成一圈白頂緣；格間的格線不動
if (uRimDropFade > 0.0 && vR3dLocal.w > uDropMin) {
    diffuseColor.rgb *= mix(vec3(1.0), uRimToTop, smoothstep(uDropMin, uDropFull, vR3dLocal.w) * uRimDropFade);
}
`;

/** 草甸格的倒角：法線往世界正上方拉（受光的亮邊和格內一樣亮）；底色往頂面色靠、自發光淡掉見 RIM_FRAGMENT／RIM_EMISSIVE（草量 × RIM_FADE） */
const RIM_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), r3dRimFade(vR3dPos)));
`;

/** 側面縫的自發光（虛空的符文縫；R3D_SIDE_ZONES.GLOW） */
const SIDE_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += uZoneGlow * r3dZoneGlowAmt * vR3dMeta.w;
totalEmissiveRadiance *= r3dGlowFall(vR3dPos);
`;

const RIM_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance *= r3dSeam * (1.0 - r3dCoverFade) * r3dGlowFall(vR3dPos);
`;

/**
 * 起伏（R3D_RELIEF）：崖壁當成一層層岩塊，每塊凸出的量不同、塊與塊之間有縫；用有限差分算斜率改法線（不用螢幕導數，沒有 NaN）。
 * 座標沿世界的水平切線與高度，相鄰柱子的同一面接得起來。
 */
const RELIEF_GLSL = /* glsl */ `
uniform vec4 uRelief;       // 塊寬、層高、深度、細碎
uniform vec3 uReliefMore;   // 縫寬、明暗差、地面起伏
// x＝高度，y＝塊的亂數，z＝縫（1＝縫心）
// bend、jag：變化很慢的兩個雜訊，一個像素只算一次，差分的三點共用
vec3 r3dRock(vec2 p, float bend, float jag) {
    float sy = p.y / uRelief.y + bend;
    float layer = floor(sy), fy = fract(sy);
    float ledge = r3dHash(vec2(layer, 3.7));
    float w = uRelief.x * mix(0.65, 1.5, r3dHash(vec2(layer, 9.1)));
    float sx = p.x / w + ledge * 17.0 + jag;
    float cell = floor(sx), fx = fract(sx);
    float id = r3dHash(vec2(cell, layer * 1.7 + 0.3));
    float dx = min(fx, 1.0 - fx) * w, dy = min(fy, 1.0 - fy) * uRelief.y;
    float edge = min(dx * mix(1.0, 2.2, id), dy);
    float round_ = smoothstep(0.0, uReliefMore.x * 2.4, edge);
    float rough = (r3dValueNoise(p * 7.1 + id * 9.0) - 0.5) * uRelief.w;
    return vec3((0.35 + 0.65 * mix(ledge, id, 0.6)) * uRelief.z * round_ + rough, id, 1.0 - smoothstep(0.0, uReliefMore.x, edge));
}
`;

/** 崖壁：法線照岩塊的斜率傾，縫裡壓暗、塊與塊深淺不同 */
const SIDE_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
{
    vec3 wn = transformNormalByInverseViewMatrix(normalize(vNormal), viewMatrix);
    vec3 tangent = vec3(-wn.z, 0.0, wn.x);
    vec2 p = vec2(dot(vR3dPos, tangent) + dot(wn.xz, vec2(31.7, 17.3)), vR3dPos.y);
    const float e = 0.018;
    float bend = (r3dValueNoise(p * vec2(0.7, 0.5)) - 0.5) * 0.7, jag = (r3dValueNoise(p * 2.1) - 0.5) * 0.35;
    vec3 r0 = r3dRock(p, bend, jag);
    float gx = (r3dRock(p + vec2(e, 0.0), bend, jag).x - r0.x) / e;
    float gy = (r3dRock(p + vec2(0.0, e), bend, jag).x - r0.x) / e;
    // 頂緣的草皮、霜帶是蓋在石頭上的，不跟著凹凸
    float bare = smoothstep(0.02, 0.2, vR3dMeta.x);
    vec3 bent = normalize(wn - (tangent * gx + vec3(0.0, 1.0, 0.0) * gy) * bare);
    normal = normalize((viewMatrix * vec4(bent, 0.0)).xyz);
    diffuseColor.rgb *= 1.0 + (r0.y - 0.5) * 2.0 * uReliefMore.y * bare;
    diffuseColor.rgb *= 1.0 - r0.z * 0.55 * bare;
}
`;

/** 頂面：很緩的起伏，讓大片平地在斜光下有明暗 */
const TOP_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
if (uReliefMore.z > 0.0) {
    vec2 p = vR3dPos.xz * 1.6;
    const float e = 0.06;
    float h = r3dValueNoise(p);
    vec2 g = vec2(r3dValueNoise(p + vec2(e, 0.0)) - h, r3dValueNoise(p + vec2(0.0, e)) - h) / e * uReliefMore.z * 3.2;
    vec3 wn = transformNormalByInverseViewMatrix(normalize(vNormal), viewMatrix);
    normal = normalize((viewMatrix * vec4(normalize(wn + vec3(-g.x, 0.0, -g.y)), 0.0)).xyz);
}
`;

/** 三個材質共用的 uniform（值只在 setLook、setEdgeNormals 與建構時寫） */
type Uniform<T> = { value: T };
interface TileUniforms {
    uRelief: Uniform<Vector4>;
    uReliefMore: Uniform<Vector3>;
    uRimY: Uniform<number>;
    uApothem: Uniform<number>;
    uTintMid: Uniform<Color>;
    uTintLow: Uniform<Color>;
    uStrataEnds: Uniform<readonly number[]>;
    uStrataJitter: Uniform<number>;
    uStrataSoft: Uniform<number>;
    uSeamSide: Uniform<number>;
    uSeamSideDepth: Uniform<number>;
    uSeamRim: Uniform<number>;
    uSeamRimFrom: Uniform<number>;
    uRimCoverFade: Uniform<number>;
    uRimCoverFadeCenter: Uniform<number>;
    /** 頂面色 ÷ 倒角色（草甸格的倒角往頂面色靠） */
    uRimToTop: Uniform<Color>;
    uRimDropFade: Uniform<number>;
    uPatTint: Uniform<Color>;
    uPatScale: Uniform<number>;
    uPatAmp: Uniform<number>;
    uPatCells: Uniform<number>;
    uPatGrain: Uniform<number>;
    uGrainRatio: Uniform<number>;
    uCrackWidth: Uniform<number>;
    uCrackMean: Uniform<number>;
    uSideFloor: Uniform<Color>;
    uZoneJoint: Uniform<Vector4>;
    uZoneShade: Uniform<Vector4>;
    uZoneLip: Uniform<Vector4>;
    uZoneGlow: Uniform<Vector3>;
    uZoneTeeth: Uniform<Vector2>;
    uSoilTint: Uniform<Color>;
    uSoilBand: Uniform<Vector4>;
    uSoilGroove: Uniform<Vector2>;
    uSoilCorner: Uniform<Vector3>;
    uSoilFace: Uniform<Vector4>;
    uSoilMass: Uniform<Vector3>;
    uSoilCap: Uniform<Vector2>;
    uSoilCapColor: Uniform<Vector4>;
    uPaintShade: Uniform<Color>;
    uPaintLight: Uniform<Color>;
    uPaintAmp: Uniform<number>;
    uPaintScale: Uniform<number>;
    uLeafAmp: Uniform<number>;
    uDirtTint: Uniform<Color>;
    uDirt: Uniform<Vector2>;
    uGlowFall: Uniform<Vector4>;
    uGlowFallMin: Uniform<number>;
    uZoneQuoin: Uniform<Vector2>;
    uSideToTop: Uniform<Color>;
    uShadowFloor: Uniform<Color>;
    uSideFloorFade: Uniform<number>;
    uFrostColor: Uniform<Color>;
    uFrostSide: Uniform<number>;
    uFrostPatch: Uniform<number>;
    uFrostSideDepth: Uniform<number>;
    uFrostScale: Uniform<number>;
    uFrostRange: Uniform<readonly number[]>;
    uCrackGlow: Uniform<Color>;
    uMelt: Uniform<Vector4>;
    uMeltNet: Uniform<Vector4>;
    uMeltColor: Uniform<Color>;
    uMeltCrust: Uniform<Vector3>;
    uMeltTime: Uniform<number>;
    uTop2Tint: Uniform<Color>;
    uTop2Cover: Uniform<number>;
    uTop2Scale: Uniform<number>;
    uTop2Soft: Uniform<number>;
    uTop2JointScale: Uniform<number>;
    uTop2JointWidth: Uniform<number>;
    uTop2JointDark: Uniform<number>;
    uStrataLines: Uniform<number>;
    uStrataLineStep: Uniform<number>;
    uStrataLineWidth: Uniform<number>;
    uStrataLineWobble: Uniform<number>;
    uCrackCore: Uniform<number>;
    uEdgeN: Uniform<Vector2[]>;
    uTopEdgeScale: Uniform<number>;
    uDropMin: Uniform<number>;
    uDropFull: Uniform<number>;
    uFrostLip: Uniform<number>;
    uFrostLipFrom: Uniform<number>;
    uFrostLipNoiseScale: Uniform<number>;
    uFrostLipNoiseAmp: Uniform<number>;
    uCliffLip: Uniform<number>;
    uCliffLipFrom: Uniform<number>;
    uRimColor: Uniform<Color>;
    uCliffAo: Uniform<number>;
    uCliffFootDepth: Uniform<number>;
    uTopAoFrom: Uniform<number>;
    uGroundDetailMode: Uniform<number>;
    uGroundPixel: Uniform<Vector2>;
    uGroundSandPhases: Uniform<readonly number[]>;
    uGroundRuneMask: Uniform<number[]>;
    uPoolPos: Uniform<Float32Array>;
    uPoolCol: Uniform<Float32Array>;
    uPoolCount: Uniform<number>;
    uPoolKnee: Uniform<number>;
    uPoolHeightScale: Uniform<number>;
    uFxPos: Uniform<Float32Array>;
    uFxCol: Uniform<Float32Array>;
    uFxCount: Uniform<number>;
    uFxKnee: Uniform<number>;
    uScorchPos: Uniform<Float32Array>;
    uScorchCount: Uniform<number>;
    uScorchTex: Uniform<Texture | null>;
}

/** 光池的 uniform（TerrainShading.poolUniforms） */
export type PoolUniforms = Pick<TileUniforms, 'uPoolPos' | 'uPoolCol' | 'uPoolCount' | 'uPoolKnee' | 'uPoolHeightScale' | 'uFxPos' | 'uFxCol' | 'uFxCount' | 'uFxKnee' | 'uGlowFall' | 'uGlowFallMin' | 'uScorchPos' | 'uScorchCount' | 'uScorchTex'>;

/** 分量相除（顏色比例）：out＝num ÷ den，den 太小時用下限 */
function ratio(out: Color, num: Color, den: Color): void {
    out.setRGB(num.r / Math.max(den.r, MIN_BASE), num.g / Math.max(den.g, MIN_BASE), num.b / Math.max(den.b, MIN_BASE));
}

/**
 * 三階色塊的平均守恆：把暗階、亮階的比例各除以「三階的面積加權平均」（R3D_PAINT 量好的面積與深邊壓暗），
 * 頂面平均亮度和沒畫色塊時一樣（亮度預算取自頂面平均）。
 */
function paintNorm(shade: Color, light: Color): void {
    const { SHADE_AREA, LIGHT_AREA, BEAD_LOSS } = R3D_PAINT;
    const base = 1 - SHADE_AREA - LIGHT_AREA;
    const mean = (s: number, l: number) => base + SHADE_AREA * s + LIGHT_AREA * l - BEAD_LOSS;
    const r = mean(shade.r, light.r);
    const g = mean(shade.g, light.g);
    const b = mean(shade.b, light.b);
    shade.setRGB(shade.r / r, shade.g / g, shade.b / b);
    light.setRGB(light.r / r, light.g / g, light.b / b);
}

export class TerrainShading {
    private readonly uniforms: TileUniforms;
    private crackGlowEnabled = true;
    private mood: R3dLightMood = R3D_LIGHT_MOOD.NORMAL;
    private floor: R3dFloorMaterial | null = null;
    /** 上一次 setLook 的值（BiomeLook 的同一個物件）：換地板材質時拿來重算顏色比例 */
    private lastLook: LookState | null = null;
    /** setHex 用的暫存（setLook 每幀跑，不配置新物件） */
    private readonly floorShade = new Color();
    private readonly floorLight = new Color();

    /** @param rimY 單位柱裡格線外緣的高度（負值，頂面在 0）：層深從這裡算起 */
    constructor(rimY: number) {
        const pixel = WorldSpace.fromProjected(1, 1, 0, new Vector3());
        this.uniforms = {
            uRimY: { value: rimY },
            uApothem: { value: DEFAULT_APOTHEM },
            uRelief: { value: new Vector4(1, 1, 0, 0) },
            uReliefMore: { value: new Vector3(1, 0, 0) },
            uTintMid: { value: new Color(1, 1, 1) },
            uTintLow: { value: new Color(1, 1, 1) },
            uStrataEnds: { value: R3D_TILE.STRATA_ENDS },
            uStrataJitter: { value: R3D_TILE.STRATA_JITTER },
            uStrataSoft: { value: R3D_TILE.STRATA_SOFT },
            uSeamSide: { value: R3D_TILE.SEAM_SIDE },
            uSeamSideDepth: { value: R3D_TILE.SEAM_SIDE_DEPTH },
            uSeamRim: { value: R3D_TILE.SEAM_RIM },
            uSeamRimFrom: { value: R3D_TILE.SEAM_RIM_FROM },
            uRimCoverFade: { value: R3D_GROUND_COVER.RIM_FADE },
            uRimCoverFadeCenter: { value: R3D_GROUND_COVER.RIM_FADE_CENTER },
            uRimToTop: { value: new Color(1, 1, 1) },
            uRimDropFade: { value: 0 },
            uZoneJoint: { value: new Vector4(1, 1, 0, 0) },
            uZoneShade: { value: new Vector4() },
            uZoneLip: { value: new Vector4() },
            uZoneGlow: { value: new Vector3() },
            uZoneTeeth: { value: new Vector2() },
            uSoilTint: { value: new Color(1, 1, 1) },
            uSoilBand: { value: new Vector4() },
            uSoilGroove: { value: new Vector2() },
            uSoilCorner: { value: new Vector3(0, 1, 0) },
            uSoilFace: { value: new Vector4(0, 0, 0, 0) },
            uSoilMass: { value: new Vector3(0, 0, 0) },
            uSoilCap: { value: new Vector2(0, 0) },
            uSoilCapColor: { value: new Vector4(0, 0, 0, 0) },
            uPaintShade: { value: new Color(1, 1, 1) },
            uPaintLight: { value: new Color(1, 1, 1) },
            uPaintAmp: { value: 0 },
            uPaintScale: { value: 1 },
            uLeafAmp: { value: 0 },
            uDirtTint: { value: new Color(1, 1, 1) },
            uDirt: { value: new Vector2() },
            uGlowFall: { value: new Vector4() },
            uGlowFallMin: { value: 1 },
            uZoneQuoin: { value: new Vector2(R3D_SIDE_ZONES.QUOIN_SHORT, R3D_SIDE_ZONES.QUOIN_LONG) },
            uSideToTop: { value: new Color(1, 1, 1) },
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
            uMelt: { value: new Vector4(0, 1, 0, 0) },
            uMeltNet: { value: new Vector4(1, 0, 0, 0) },
            uMeltColor: { value: new Color(0, 0, 0) },
            uMeltCrust: { value: new Vector3(0, 0, 1) },
            uMeltTime: { value: 0 },
            uCrackCore: { value: R3D_TILE.CRACK_CORE_RATIO },
            uTop2Tint: { value: new Color(1, 1, 1) },
            uTop2Cover: { value: 0 },
            uTop2Scale: { value: 1 },
            uTop2Soft: { value: R3D_TILE.TOP2_SOFT },
            uTop2JointScale: { value: R3D_TILE.TOP2_JOINT_SCALE },
            uTop2JointWidth: { value: R3D_TILE.TOP2_JOINT_WIDTH },
            uTop2JointDark: { value: R3D_TILE.TOP2_JOINT_DARK },
            uStrataLines: { value: 0 },
            uStrataLineStep: { value: R3D_TILE.STRATA_LINE_STEP },
            uStrataLineWidth: { value: R3D_TILE.STRATA_LINE_WIDTH },
            uStrataLineWobble: { value: R3D_TILE.STRATA_LINE_WOBBLE },
            uEdgeN: { value: Array.from({ length: EDGE_COUNT }, () => new Vector2(1, 0)) },
            uTopEdgeScale: { value: 1 / (DEFAULT_APOTHEM * R3D_TILE.TOP_INSET) },
            uDropMin: { value: R3D_TILE.CLIFF_DROP_MIN },
            uDropFull: { value: R3D_TILE.CLIFF_DROP_FULL },
            uFrostLip: { value: 0 },
            uFrostLipFrom: { value: R3D_TILE.FROST_LIP_FROM },
            uFrostLipNoiseScale: { value: R3D_TILE.FROST_LIP_NOISE_SCALE },
            uFrostLipNoiseAmp: { value: R3D_TILE.FROST_LIP_NOISE_AMP },
            uCliffLip: { value: 0 },
            uCliffLipFrom: { value: R3D_TILE.CLIFF_LIP_FROM },
            uRimColor: { value: new Color(1, 1, 1) },
            uCliffAo: { value: 0 },
            uCliffFootDepth: { value: R3D_TILE.CLIFF_FOOT_DEPTH },
            uTopAoFrom: { value: R3D_TILE.CLIFF_TOP_AO_FROM },
            uGroundDetailMode: { value: GROUND_DETAIL_MODE.NONE },
            uGroundPixel: { value: new Vector2(pixel.x, pixel.z) },
            uGroundSandPhases: { value: SAND_RIPPLES.variantPhases },
            uGroundRuneMask: { value: VOID_RUNES.variantMask.map(Number) },
            uPoolPos: { value: new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE) },
            uPoolCol: { value: new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE) },
            uPoolCount: { value: 0 },
            uPoolKnee: { value: LIGHTING.UNIT_LIGHT.KNEE },
            uPoolHeightScale: { value: UNIT_POOL_HEIGHT_SCALE },
            uFxPos: { value: new Float32Array(R3D_FX_POOLS.MAX * UNIT_POOL_STRIDE) },
            uFxCol: { value: new Float32Array(R3D_FX_POOLS.MAX * UNIT_POOL_STRIDE) },
            uFxCount: { value: 0 },
            uFxKnee: { value: LIGHTING.PART_LIGHT.KNEE },
            uScorchPos: { value: new Float32Array(R3D_SCORCH.MAX * SCORCH_STRIDE) },
            uScorchCount: { value: 0 },
            uScorchTex: { value: null },
        };
    }

    /** 這一幀的單位光池（UnitPools.collect 之後；陣列是同一份，只換數量） */
    public setUnitPools(pools: UnitPools): void {
        this.uniforms.uPoolPos.value = pools.pos;
        this.uniforms.uPoolCol.value = pools.col;
        this.uniforms.uPoolCount.value = pools.count;
    }

    /** 這一幀的特效光池（FxPools.collect 之後；陣列是同一份，只換數量） */
    public setFxPools(pools: FxPools): void {
        this.uniforms.uFxPos.value = pools.pos;
        this.uniforms.uFxCol.value = pools.col;
        this.uniforms.uFxCount.value = pools.count;
    }

    /** 單位光池、特效光池與焦痕的 uniform（地被層 GroundCover 共用同一份物件，數值每幀只在這裡寫一次） */
    public poolUniforms(): PoolUniforms {
        const u = this.uniforms;
        return {
            uPoolPos: u.uPoolPos, uPoolCol: u.uPoolCol, uPoolCount: u.uPoolCount, uPoolKnee: u.uPoolKnee, uPoolHeightScale: u.uPoolHeightScale,
            uFxPos: u.uFxPos, uFxCol: u.uFxCol, uFxCount: u.uFxCount, uFxKnee: u.uFxKnee,
            uGlowFall: u.uGlowFall, uGlowFallMin: u.uGlowFallMin,
            uScorchPos: u.uScorchPos, uScorchCount: u.uScorchCount, uScorchTex: u.uScorchTex,
        };
    }

    /** 這一幀的焦痕（GroundScorch.update 之後；陣列是同一份，只換數量）。痕貼圖還沒載好時不畫 */
    public setScorch(scorch: GroundScorch, texture: Texture | null): void {
        this.uniforms.uScorchPos.value = scorch.pos;
        this.uniforms.uScorchTex.value = texture;
        this.uniforms.uScorchCount.value = texture ? scorch.count : 0;
    }

    /** 熔池的時間（戰鬥秒數，暫停不動；TerrainMesh.setCoverTime 同一個來源） */
    public setMeltTime(battleTime: number): void {
        this.uniforms.uMeltTime.value = battleTime;
    }

    /** 光的氣氛檔位（建構後設一次；保底光色的倍率在下一次 setLook 生效） */
    public setMood(mood: R3dLightMood): void {
        this.mood = mood;
        this.uniforms.uGlowFallMin.value = mood.OUTER_GLOW;
    }

    /** 外圈降光的圓心與半徑（場景單位；TerrainMesh.measure 換戰場範圍時寫） */
    public setGlowFallBounds(cx: number, cz: number, radius: number): void {
        this.uniforms.uGlowFall.value.set(cx, cz, radius * R3D_MOOD_GLOW_FALL.FROM, radius * R3D_MOOD_GLOW_FALL.TO);
    }

    public setGroundDetail(kind: TerrainAmbienceEntry['detail']['kind']): void {
        this.uniforms.uGroundDetailMode.value = GROUND_DETAIL_MODE[kind];
    }

    /** 六條邊在單位柱 XZ 平面的外法線與內切半徑（layout 換時由 TerrainMesh.rebuild 同步） */
    public setEdgeNormals(edges: readonly { nx: number; nz: number; apothem: number }[]): void {
        const dst = this.uniforms.uEdgeN.value;
        for (let i = 0; i < EDGE_COUNT && i < edges.length; i++) {
            dst[i].set(edges[i].nx, edges[i].nz);
        }
        if (edges.length > 0 && edges[0].apothem > 0) {
            this.uniforms.uApothem.value = edges[0].apothem;
            this.uniforms.uTopEdgeScale.value = 1 / (edges[0].apothem * R3D_TILE.TOP_INSET);
        }
    }

    /**
     * 地板材質換成這個地形的參數（null＝不畫，頂面與頂緣回到改前）。每幀都會被呼叫，只有換了才動。
     * 顏色比例依當時的底色算（在 setLook 裡）：BiomeLook 只在內插時才送 setLook，所以換材質時用上一次的 look 重算一次，
     * 否則內插先結束、材質後到時土色永遠套不上。
     */
    public setFloorMaterial(floor: R3dFloorMaterial | null): void {
        if (floor === this.floor) return;
        const u = this.uniforms;
        this.floor = floor;
        u.uPaintAmp.value = floor?.PAINT_AMP ?? 0;
        u.uPaintScale.value = floor?.PAINT_SCALE ?? 1;
        u.uLeafAmp.value = floor?.LEAF_AMP ?? 0;
        u.uDirt.value.set(floor?.DIRT?.[1] ?? 0, floor?.DIRT?.[2] ?? 1);
        u.uRimDropFade.value = floor?.RIM_DROP_FADE ?? 0;
        const melt = floor?.MELT;
        u.uMelt.value.set(melt?.COVER ?? 0, melt?.FREQ ?? 1, melt?.GLOW ?? 0, melt?.FRESNEL ?? 0);
        u.uMeltNet.value.set(melt?.NET_FREQ ?? 1, melt?.NET_WIDTH ?? 0, melt?.NET_SPEED ?? 0, melt?.NET_GLOW ?? 0);
        u.uMeltColor.value.set(melt?.COLOR ?? 0);
        // 池內的底色：熔體表面不畫色塊（往熔體色拉的底色倍率；池內顏色主要靠自發光）
        u.uMeltCrust.value.set(melt?.CRUST_WIDTH ?? 0, melt?.CRUST_DARK ?? 0, MELT_BASE);
        u.uZoneTeeth.value.set(floor?.TEETH[0] ?? 0, floor?.TEETH[1] ?? 0);
        const band = floor?.SIDE?.BAND;
        u.uSoilBand.value.set(band?.[0] ?? 0, band?.[1] ?? 1, band?.[2] ?? 0, band?.[3] ?? 0);
        u.uSoilGroove.value.set(floor?.SIDE?.GROOVE[0] ?? 0, floor?.SIDE?.GROOVE[1] ?? 1);
        u.uSoilCorner.value.set(floor?.SIDE?.CORNER[0] ?? 0, floor?.SIDE?.CORNER[1] ?? 1, floor?.SIDE?.COLUMN_JITTER ?? 0);
        const face = floor?.SIDE?.FACE;
        // 面光順著主光的水平方向：受光那面亮、背光那面暗（打光設計這一步的主光方向，場景座標，地塊局部平面同軸）
        const [sunX, , sunZ] = lightDesign.SUN_DIR;
        const sunLen = Math.hypot(sunX, sunZ);
        u.uSoilFace.value.set(sunX / sunLen, sunZ / sunLen, face ?? 0, floor?.SIDE?.FACE_ROUND ?? 0);
        const mass = floor?.SIDE?.MASS;
        u.uSoilMass.value.set(mass?.[0] ?? 0, mass?.[1] ?? 1, mass?.[2] ?? 0);
        const cap = floor?.SIDE?.CAP_SHADOW;
        u.uSoilCap.value.set(cap?.[0] ?? 0, cap?.[1] ?? 1);
        const capColor = floor?.SIDE?.CAP_COLOR;
        if (capColor) { this.floorShade.setHex(capColor[0]); u.uSoilCapColor.value.set(this.floorShade.r, this.floorShade.g, this.floorShade.b, capColor[1]); }
        else u.uSoilCapColor.value.set(0, 0, 0, 0);
        if (!floor?.SIDE) u.uSoilTint.value.setRGB(1, 1, 1);
        if (this.lastLook) this.setLook(this.lastLook);
    }

    /** 崖壁與地面的起伏換成這個地形的參數 */
    public setRelief(r: R3dRelief): void {
        this.uniforms.uRelief.value.set(r.WIDTH, r.HEIGHT, r.DEPTH, r.ROUGH);
        this.uniforms.uReliefMore.value.set(r.JOINT, r.TONE, r.GROUND);
    }

    /** 側面三區換成這個地形的參數（null＝關掉，側面回到改前） */
    public setSideZones(zones: R3dSideZones | null): void {
        const u = this.uniforms;
        if (!zones) {
            u.uZoneShade.value.set(0, 0, 0, 0);
            u.uZoneLip.value.set(0, 0, 0, 0);
            u.uZoneGlow.value.set(0, 0, 0);
            return;
        }
        u.uZoneJoint.value.set(zones.COURSE, zones.BLOCK, zones.STAGGER, zones.JOINT);
        u.uZoneShade.value.set(zones.JOINT_H, zones.JOINT_V, zones.JITTER, zones.QUOIN_LIFT);
        u.uZoneLip.value.set(zones.LIP, zones.LIP_SOFT, zones.LIP_WOBBLE, zones.LIP_STRENGTH);
        const glow = zones.GLOW ?? NO_GLOW;
        u.uZoneGlow.value.set(glow[0], glow[1], glow[2]);
    }

    /** 把這一種材質補上對應的著色器片段；三個材質共用同一份 uniform */
    public patch(material: MeshLambertMaterial, kind: TileMaterialKind): void {
        const fragment = kind === 'top' ? TOP_FRAGMENT : kind === 'side' ? SIDE_FRAGMENT : RIM_FRAGMENT;
        material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, this.uniforms);
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', COMMON_VERTEX)
                .replace('#include <beginnormal_vertex>', RAMP_NORMAL_VERTEX)
                .replace('#include <begin_vertex>', BEGIN_VERTEX);
            const common = COMMON_FRAGMENT + (kind === 'top' ? TOP_DETAIL_FUNCTIONS : '') + RELIEF_GLSL;
            let frag = shader.fragmentShader
                .replace('#include <common>', common)
                .replace('#include <color_fragment>', fragment);
            if (kind === 'rim') frag = frag.replace('#include <emissivemap_fragment>', RIM_EMISSIVE).replace('#include <normal_fragment_begin>', RIM_NORMAL);
            const rimGlowLit = kind === 'rim' && lightDesign.RIM_GLOW_SHADOW < 1 && frag.includes(RIM_SUN_TAP_TARGET);
            if (rimGlowLit) frag = frag.replace(RIM_SUN_TAP_TARGET, RIM_SUN_TAP);
            if (kind === 'top') frag = frag.replace('#include <emissivemap_fragment>', TOP_EMISSIVE).replace('#include <normal_fragment_begin>', TOP_NORMAL);
            if (kind === 'side') frag = frag.replace('#include <emissivemap_fragment>', SIDE_EMISSIVE).replace('#include <normal_fragment_begin>', SIDE_NORMAL);
            frag = frag.replace('#include <envmap_fragment>', (kind === 'top'
                ? SCORCH + UNIT_POOLS + SCORCH_FLOOR + SHADOW_FLOOR
                : (rimGlowLit ? RIM_GLOW_LIT : '') + UNIT_POOLS + (kind === 'side' ? SIDE_FLOOR : SHADOW_FLOOR)) + (UNIT_CONTACT_SHADOW && kind !== 'side' ? CONTACT_SHADOW : ''));
            shader.fragmentShader = frag;
        };
        const cacheKey = `r3dTile:${kind}`;
        (material as Material).customProgramCacheKey = () => cacheKey;
    }

    /** 影緣量測暫停裂紋自發光，保留材質底色與光照。 */
    public setCrackGlowEnabled(enabled: boolean): void {
        this.crackGlowEnabled = enabled;
        this.applyCrackGlow();
    }

    private applyCrackGlow(): void {
        const glow = this.uniforms.uCrackGlow.value;
        if (this.crackGlowEnabled && this.lastLook) glow.copy(this.lastLook.crackGlow);
        else glow.setScalar(0);
    }

    /** 這一幀的外觀（BiomeLook 內插好的值）：層色與圖樣色換成相對底色的比例 */
    public setLook(look: LookState): void {
        this.lastLook = look;
        const u = this.uniforms;
        ratio(u.uTintMid.value, look.tileSideMid, look.tileSide);
        ratio(u.uTintLow.value, look.tileSideLow, look.tileSide);
        ratio(u.uPatTint.value, look.tilePattern, look.tileTop);
        ratio(u.uRimToTop.value, look.tileTop, look.tileRim);
        ratio(u.uSideToTop.value, look.tileTop, look.tileSide);
        u.uPatScale.value = look.patScale;
        u.uPatAmp.value = look.patAmp;
        u.uPatCells.value = look.patCells;
        u.uPatGrain.value = look.patGrain;
        u.uSideFloor.value.copy(look.sideFloor).multiplyScalar(this.mood.SIDE_FLOOR);
        u.uShadowFloor.value.copy(look.shadowFloor).multiplyScalar(this.mood.SHADOW_FLOOR);
        u.uFrostColor.value.copy(look.frostColor);
        u.uFrostSide.value = look.frostSide;
        u.uFrostPatch.value = look.frostPatch;
        u.uFrostLip.value = look.frostLip;
        u.uCliffLip.value = look.cliffLip;
        u.uRimColor.value.copy(look.tileRim);
        u.uCliffAo.value = look.cliffAo;
        this.applyCrackGlow();
        ratio(u.uTop2Tint.value, look.top2, look.tileTop);
        u.uTop2Cover.value = look.top2Cover;
        u.uTop2Scale.value = look.top2Scale;
        u.uStrataLines.value = look.strataLines;
        const soil = this.floor?.SIDE;
        if (soil) {
            // 斷面換土色：上層對群系表側面的比例、中下層對上層的比例、保底光換成土的暗色（同一處覆寫，群系表的值不再用到）
            const [top, mid, low] = soil.SOIL;
            ratio(u.uSoilTint.value, this.floorShade.setHex(top), look.tileSide);
            ratio(u.uTintMid.value, this.floorShade.setHex(mid), this.floorLight.setHex(top));
            ratio(u.uTintLow.value, this.floorShade.setHex(low), this.floorLight.setHex(top));
            u.uSideFloor.value.setHex(sideFloorOf(soil)).multiplyScalar(this.mood.SIDE_FLOOR);
            // 土層（BAND）就是斷面的層線：群系表的岩層橫紋 strataLines 是同一個概念，斷面接手時關掉，不疊兩套
            u.uStrataLines.value = 0;
        }
        if (this.floor) {
            ratio(u.uPaintShade.value, this.floorShade.setHex(this.floor.PAINT_SHADE), look.tileTop);
            ratio(u.uPaintLight.value, this.floorLight.setHex(this.floor.PAINT_LIGHT), look.tileTop);
            paintNorm(u.uPaintShade.value, u.uPaintLight.value);
            if (this.floor.DIRT) ratio(u.uDirtTint.value, this.floorShade.setHex(this.floor.DIRT[0]), look.tileTop);
        }
    }
}
