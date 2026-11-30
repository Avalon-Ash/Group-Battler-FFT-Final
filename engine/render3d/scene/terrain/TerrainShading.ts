// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainShading — 地塊三個材質的外觀著色（地層、圖樣、暗縫）║
// ║  職責：把 MeshLambertMaterial 補上三件事，不增加材質、       ║
// ║        不增加繪製呼叫：① 側面沿深度分三層色帶（交界每根     ║
// ║        柱子抖動）；② 頂面疊程序圖樣（世界座標取樣，跨格連續）；║
// ║        ③ 格與格之間的暗縫（側面最上緣、格線外側）。         ║
// ║  上游：群系表經 BiomeLook → TerrainMesh.setLook 送來的值；   ║
// ║        形狀的參數在 constants/render3d.ts 的 R3D_TILE。     ║
// ║  [ARCH] 受光仍是 three 的 Lambert（法線、主光、陰影、霧都    ║
// ║  走原本的路），這裡只改 diffuseColor 與格線的自發光；        ║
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
`;

const BEGIN_VERTEX = /* glsl */ `
#include <begin_vertex>
vR3dPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
vR3dDepth = (uRimY - transformed.y) * instanceMatrix[1].y;
vR3dTile = aTile;
vR3dEdge = aEdge;
`;

const COMMON_FRAGMENT = /* glsl */ `
#include <common>
varying vec3 vR3dPos;
varying float vR3dDepth;
varying vec2 vR3dTile;
varying float vR3dEdge;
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
// 裂紋線：到最近兩個格點的距離差很小的地方（Voronoi 的邊）
float r3dCracks(vec2 p) {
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
    return 1.0 - smoothstep(0.0, uCrackWidth, d2 - d1);
}
`;

const TOP_FRAGMENT = /* glsl */ `
#include <color_fragment>
{
    vec2 wp = vR3dPos.xz * uPatScale;
    float p = mix(r3dBlotch(wp) - 0.5, r3dCracks(wp) - uCrackMean, uPatCells);
    diffuseColor.rgb *= 1.0 + p * uPatAmp * (uPatTint - 1.0);
    diffuseColor.rgb *= 1.0 + (r3dHash(floor(wp * uGrainRatio)) - 0.5) * 2.0 * uPatGrain;
}
`;

const SIDE_FRAGMENT = /* glsl */ `
#include <color_fragment>
{
    float j1 = vR3dTile.x * uStrataJitter;
    float j2 = vR3dTile.y * uStrataJitter;
    float b1 = smoothstep(uStrataEnds.x + j1 - uStrataSoft, uStrataEnds.x + j1 + uStrataSoft, vR3dDepth);
    float b2 = smoothstep(uStrataEnds.y + j2 - uStrataSoft, uStrataEnds.y + j2 + uStrataSoft, vR3dDepth);
    diffuseColor.rgb *= mix(mix(vec3(1.0), uTintMid, b1), uTintLow, b2);
    diffuseColor.rgb *= 1.0 - uSeamSide * (1.0 - smoothstep(0.0, uSeamSideDepth, vR3dDepth));
}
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
    }
}
