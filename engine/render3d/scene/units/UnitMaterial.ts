// ╔══════════════════════════════════════════════════════════╗
// ║  UnitMaterial — 單位材質的遮蔽與邊緣光（開案書第 6 步 C） ║
// ║  職責：在 three 內建的 MeshToonMaterial 上，用               ║
// ║        onBeforeCompile 的小段修改加兩樣：頂點遮蔽（glb 的   ║
// ║        COLOR_0 紅通道，匯出管線烘進去）乘在整個受光結果上， ║
// ║        視角掠射處加一圈邊緣光。強度、顏色、冪次是全場共用   ║
// ║        的 uniform（unitShading），不是每隻各一份。          ║
// ║  上游：參數在 constants/render3d.ts 的 R3D_UNIT（AO_*、     ║
// ║        RIM_*）；頂點屬性由 UnitMerge 帶過來；材質由          ║
// ║        UnitModelStore 建、UnitLayer 每隻複製（複製要        ║
// ║        經 cloneUnitMaterial：clone 不帶 onBeforeCompile）。  ║
// ║  [ARCH] 底色貼圖的 alpha 是材質代碼（tools/assets/units/     ║
// ║  painting.py）：1＝霧面、0.5＝全金屬、0＝全發光；檔案裡存  ║
// ║  成 128～255（Safari 會把 alpha 接近 0 的顏色弄黑），讀完就   ║
// ║  設回 1，淡出仍只看材質的 opacity。金屬的反射是算出來的天空、║
// ║  地平線暗帶與主光高光（METAL_*），不取環境貼圖。             ║
// ║  [ARCH] 頂點色的綠＝1−柔高光、藍＝1−絨毛感（painting.py     ║
// ║  MATERIALS）：皮革與頭髮有寬高光，布與毛在掠射角 ║
// ║  被光擦亮、不壓墨邊。白色（1,1,1）＝都沒有。                 ║
// ║  [ARCH] 三個以上陣營的換色：底色貼圖取樣後轉 sRGB，照        ║
// ║  FACTION_TINT 的門檻換色相（factionTint.retintRgb 的著色器   ║
// ║  版），再轉回線性；色相是每隻的值（UNIT_NO_HUE＝不換），     ║
// ║  逐隻畫走材質自己的 uniform、合批走 UnitBatches 的 varying。 ║
// ║  最低受光用同一個換過色的底色，不再取樣一次 emissiveMap。    ║
// ║  [ARCH] 陰影、霧、骨架動畫、色調映射都走 three 原本的       ║
// ║  路徑，只換兩段 chunk；遮蔽只影響單位，不碰地塊與畫家橋。   ║
// ║  [ARCH] 材質也在這裡設模板：單位畫到的像素寫 R3D_STENCIL.UNIT（剪影用）。║
// ║  [ARCH] 遮蔽強度 0＝和沒烘過一樣（頂點色不參與，        ║
// ║  不像 vertexColors 預設那樣把底色整個乘上去）。              ║
// ║  [ARCH] 每幀不配置：uniform 物件在模組載入時建一次。         ║
// ╚══════════════════════════════════════════════════════════╝

import { AlwaysStencilFunc, Color, ReplaceStencilOp, type MeshToonMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { R3D_STENCIL, R3D_UNIT } from '../../../../constants/render3d';
import { FACTION_TINT } from '../../../../data/units/factionTint';

/** 不換色相（色相的有效值是 0～360 度） */
export const UNIT_NO_HUE = -1;

/** 全場共用的單位著色參數；探針與定調時改 .value 就會立刻套到所有單位（不必重編） */
export const unitShading = {
    aoStrength: { value: R3D_UNIT.AO_STRENGTH },
    rimStrength: { value: R3D_UNIT.RIM_STRENGTH },
    rimPower: { value: R3D_UNIT.RIM_POWER },
    rimColor: { value: new Color(R3D_UNIT.RIM_COLOR) },
    inkStrength: { value: R3D_UNIT.INK_STRENGTH },
    metalSky: { value: new Color(R3D_UNIT.METAL_SKY) },
    metalGround: { value: new Color(R3D_UNIT.METAL_GROUND) },
    metalGlint: { value: R3D_UNIT.METAL_GLINT },
    glowGain: { value: R3D_UNIT.GLOW_GAIN },
    softGlint: { value: R3D_UNIT.SOFT_GLINT },
    fuzz: { value: R3D_UNIT.FUZZ },
    lightCap: { value: R3D_UNIT.DIRECT_LIGHT_CAP },
    /** 這個地形的主光多亮，角色就收多少（setUnitExposure） */
    expose: { value: 1 },
};

const PROGRAM_KEY = 'unit-ao-rim';

/** 寫進著色器的數字（GLSL 的浮點字面值要有小數點） */
function glslFloat(n: number): string {
    return Number.isInteger(n) ? `${n}.0` : String(n);
}

const UNIFORM_DECLARATIONS = `
uniform float uAoStrength;
uniform float uRimStrength;
uniform float uRimPower;
uniform vec3 uRimColor;
uniform float uInkStrength;
uniform vec3 uMetalSky;
uniform vec3 uMetalGround;
uniform float uMetalGlint;
uniform float uGlowGain;
uniform float uLightCap;
uniform float uSoftGlint;
uniform float uFuzz;
uniform float uUnitExpose;
#ifdef UNIT_HUE_VARYING
varying float vUnitHue;
#define UNIT_HUE vUnitHue
#else
uniform float uUnitHue;
#define UNIT_HUE uUnitHue
#endif
vec3 unitToSrgb( const in vec3 c ) {
    return mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) );
}
vec3 unitToLinear( const in vec3 c ) {
    return mix( c / 12.92, pow( max( ( c + 0.055 ) / 1.055, vec3( 0.0 ) ), vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) );
}
// factionTint.retintRgb：只換藍色範圍的色相，飽和度與明度不動（HSV）
vec3 unitRetint( const in vec3 base, const in float hue ) {
    vec3 c = unitToSrgb( base );
    float mx = max( c.r, max( c.g, c.b ) );
    float d = mx - min( c.r, min( c.g, c.b ) );
    if ( d < 1e-5 ) return base;
    float s = mx == c.r ? ( c.g - c.b ) / d : ( mx == c.g ? ( c.b - c.r ) / d + 2.0 : ( c.r - c.g ) / d + 4.0 );
    float deg = mod( s * 60.0 + 360.0, 360.0 );
    float sat = d / mx;
    if ( deg < ${glslFloat(FACTION_TINT.SOURCE_HUE_MIN)} || deg > ${glslFloat(FACTION_TINT.SOURCE_HUE_MAX)} || sat < ${glslFloat(FACTION_TINT.MIN_SATURATION)} ) return base;
    vec3 k = abs( mod( hue / 60.0 + vec3( 0.0, 4.0, 2.0 ), 6.0 ) - 3.0 ) - 1.0;
    return unitToLinear( mx * mix( vec3( 1.0 ), clamp( k, 0.0, 1.0 ), sat ) );
}
`;

/** 取代 color_fragment：頂點遮蔽（紅通道）依強度混合成一個係數，不乘進底色 */
const AO_CHUNK = `
float unitAo = mix( 1.0, vColor.r, uAoStrength );
`;

/**
 * 取代 outgoingLight 那一行：直接光先過受光上限，遮蔽乘在整個受光結果（含最低受光的自發光）上；
 * 金屬換成反射；掠射角朝天的一側加天光邊、其餘的一側壓暗成墨邊；最後加發光。
 * 受光上限（R3D_UNIT.DIRECT_LIGHT_CAP）：直接光除以底色換回照度，最亮通道超過上限就整組等比例縮，
 * 色相與底色的明暗都不動（黑髮仍是黑的）。貼近單位的事件光是平方反比，沒有它會把單位洗成一團白。
 */
const OUTGOING_CHUNK = `
float unitAlbedoPeak = max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 1e-3 ) );
float unitLightPeak = max( reflectedLight.directDiffuse.r, max( reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b ) ) / ( unitAlbedoPeak * RECIPROCAL_PI );
vec3 unitDirect = reflectedLight.directDiffuse * min( 1.0, uLightCap / max( unitLightPeak, 1e-4 ) );
vec3 outgoingLight = ( unitDirect + reflectedLight.indirectDiffuse + totalEmissiveRadiance ) * unitAo * uUnitExpose;
vec3 unitView = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
float unitFacing = saturate( dot( unitView, normal ) );
vec3 unitReflect = reflect( - unitView, normal );
float unitUp = inverseTransformDirection( unitReflect, viewMatrix ).y;
vec3 unitEnv = mix( uMetalGround, uMetalSky, smoothstep( ${glslFloat(R3D_UNIT.METAL_HORIZON[0])}, ${glslFloat(R3D_UNIT.METAL_HORIZON[1])}, unitUp ) );
vec3 unitMetal = outgoingLight * ${glslFloat(R3D_UNIT.METAL_DIFFUSE)} + unitBase * unitEnv * unitAo;
#if NUM_DIR_LIGHTS > 0
float unitGlint = pow( saturate( dot( unitReflect, directionalLights[ 0 ].direction ) ), ${glslFloat(R3D_UNIT.METAL_GLINT_POWER)} );
unitMetal += directionalLights[ 0 ].color * uUnitExpose * ( uMetalGlint * unitGlint * unitAo );
float unitSoft = smoothstep( ${glslFloat(R3D_UNIT.SOFT_GLINT_EDGE[0])}, ${glslFloat(R3D_UNIT.SOFT_GLINT_EDGE[1])}, dot( unitReflect, directionalLights[ 0 ].direction ) );
outgoingLight += sqrt( unitBase ) * directionalLights[ 0 ].color * uUnitExpose * ( uSoftGlint * unitSoft * unitAo * ( 1.0 - vColor.g ) );
#endif
outgoingLight = mix( outgoingLight, unitMetal, unitMetalness );
float unitRim = pow( 1.0 - unitFacing, uRimPower );
float unitSkyward = saturate( inverseTransformDirection( normal, viewMatrix ).y * 2.0 );
float unitFuzz = ( 1.0 - vColor.b ) * ( 1.0 - unitMetalness );
outgoingLight *= 1.0 - uInkStrength * unitRim * ( 1.0 - unitSkyward ) * ( 1.0 - 0.6 * unitFuzz );
outgoingLight += unitBase * ( uFuzz * unitFuzz * ( 1.0 - unitFacing ) * ( 1.0 - unitFacing ) * uUnitExpose );
outgoingLight += uRimColor * ( uRimStrength * unitRim * unitSkyward * unitAo );
outgoingLight += unitBase * ( uGlowGain * unitGlow );
`;

/** 取代 map_fragment：取樣一次、換色相，記下來給最低受光用。alpha 是材質代碼，存在 128～255（pack.mjs 的 repaintAtlas：接近 0 的話 Safari 會把顏色弄黑） */
const MAP_CHUNK = `
vec3 unitBase = vec3( 1.0 );
float unitMetalness = 0.0;
float unitGlow = 0.0;
#ifdef USE_MAP
vec4 unitTexel = texture2D( map, vMapUv );
if ( UNIT_HUE >= 0.0 ) unitTexel.rgb = unitRetint( unitTexel.rgb, UNIT_HUE );
float unitCode = saturate( unitTexel.a * 255.0 / 127.0 - 128.0 / 127.0 );
unitMetalness = 1.0 - abs( unitCode * 2.0 - 1.0 );
unitGlow = saturate( 1.0 - unitCode * 2.0 );
unitTexel.a = 1.0;
unitBase = unitTexel.rgb;
diffuseColor *= unitTexel;
#endif
`;
/** 取代 emissivemap_fragment：emissiveMap 和 map 是同一張圖，用換過色的那一次取樣 */
const EMISSIVE_CHUNK = `
totalEmissiveRadiance *= unitBase;
`;

const MAP_TARGET = '#include <map_fragment>';
const EMISSIVE_TARGET = '#include <emissivemap_fragment>';
const AO_TARGET = '#include <color_fragment>';
const OUTGOING_TARGET = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';

function patchShader(shader: WebGLProgramParametersWithUniforms, hue: { value: number }): void {
    shader.uniforms.uUnitHue = hue;
    shader.uniforms.uAoStrength = unitShading.aoStrength;
    shader.uniforms.uRimStrength = unitShading.rimStrength;
    shader.uniforms.uRimPower = unitShading.rimPower;
    shader.uniforms.uRimColor = unitShading.rimColor;
    shader.uniforms.uInkStrength = unitShading.inkStrength;
    shader.uniforms.uMetalSky = unitShading.metalSky;
    shader.uniforms.uMetalGround = unitShading.metalGround;
    shader.uniforms.uMetalGlint = unitShading.metalGlint;
    shader.uniforms.uGlowGain = unitShading.glowGain;
    shader.uniforms.uSoftGlint = unitShading.softGlint;
    shader.uniforms.uFuzz = unitShading.fuzz;
    shader.uniforms.uLightCap = unitShading.lightCap;
    shader.uniforms.uUnitExpose = unitShading.expose;
    // three 升級改了 chunk 的內容時，這兩個取代會落空：留一行警告、不丟例外（單位會變成 three 預設的頂點色乘底色）
    if (![AO_TARGET, OUTGOING_TARGET, MAP_TARGET, EMISSIVE_TARGET].every((t) => shader.fragmentShader.includes(t))) {
        console.warn('[UnitMaterial] toon fragment shader changed: ambient occlusion, rim light and faction recolor are not applied');
        return;
    }
    shader.fragmentShader = UNIFORM_DECLARATIONS + shader.fragmentShader
        .replace(MAP_TARGET, MAP_CHUNK)
        .replace(EMISSIVE_TARGET, EMISSIVE_CHUNK)
        .replace(AO_TARGET, AO_CHUNK)
        .replace(OUTGOING_TARGET, OUTGOING_CHUNK);
}

/** 讓這個材質吃頂點遮蔽與邊緣光（要求幾何有 color 屬性：UnitMerge 保證合併後的網格有） */
export function applyUnitShading(material: MeshToonMaterial): void {
    material.vertexColors = true;
    // 畫到的像素在模板緩衝記成「有單位」：被擋住的單位的剪影（UnitXray）只畫沒有單位的像素
    material.stencilWrite = true;
    material.stencilFunc = AlwaysStencilFunc;
    material.stencilRef = R3D_STENCIL.UNIT;
    material.stencilZPass = ReplaceStencilOp;
    // 每個材質自己的色相（program 共用，uniform 各自的）
    const hue = { value: UNIT_NO_HUE };
    material.userData.unitHue = hue;
    material.onBeforeCompile = (shader) => patchShader(shader, hue);
    material.customProgramCacheKey = () => PROGRAM_KEY;
}

/** 設定逐隻畫時的目標色相（UNIT_NO_HUE＝不換） */
export function setUnitHue(material: MeshToonMaterial, hue: number): void {
    (material.userData.unitHue as { value: number }).value = hue;
}

/** 角色的亮度不跟著地形的主光與曝光走：每個地形都收到同一個受光水準，五官才看得清楚 */
export function setUnitExposure(sunTimesExposure: number): void {
    unitShading.expose.value = Math.min(1, R3D_UNIT.LIT_TARGET / sunTimesExposure);
}

/** 複製單位材質（Material.clone 不帶 onBeforeCompile 與 customProgramCacheKey，要重新套） */
export function cloneUnitMaterial(material: MeshToonMaterial): MeshToonMaterial {
    const copy = material.clone();
    applyUnitShading(copy);
    return copy;
}
