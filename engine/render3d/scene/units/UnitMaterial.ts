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
// ║  [ARCH] 陰影、霧、骨架動畫、色調映射都走 three 原本的       ║
// ║  路徑，只換兩段 chunk；遮蔽只影響單位，不碰地塊與畫家橋。   ║
// ║  [ARCH] 材質也在這裡設模板：單位畫到的像素寫 R3D_STENCIL.UNIT（剪影用）。║
// ║  [ARCH] 遮蔽強度 0＝和沒烘過一樣（頂點色不參與，        ║
// ║  不像 vertexColors 預設那樣把底色整個乘上去）。              ║
// ║  [ARCH] 每幀不配置：uniform 物件在模組載入時建一次。         ║
// ╚══════════════════════════════════════════════════════════╝

import { AlwaysStencilFunc, Color, ReplaceStencilOp, type MeshToonMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { R3D_STENCIL, R3D_UNIT } from '../../../../constants/render3d';

/** 全場共用的單位著色參數；探針與定調時改 .value 就會立刻套到所有單位（不必重編） */
export const unitShading = {
    aoStrength: { value: R3D_UNIT.AO_STRENGTH },
    rimStrength: { value: R3D_UNIT.RIM_STRENGTH },
    rimPower: { value: R3D_UNIT.RIM_POWER },
    rimColor: { value: new Color(R3D_UNIT.RIM_COLOR) },
};

const PROGRAM_KEY = 'unit-ao-rim';

const UNIFORM_DECLARATIONS = `
uniform float uAoStrength;
uniform float uRimStrength;
uniform float uRimPower;
uniform vec3 uRimColor;
`;

/** 取代 color_fragment：頂點遮蔽（紅通道）依強度混合成一個係數，不乘進底色 */
const AO_CHUNK = `
float unitAo = mix( 1.0, vColor.r, uAoStrength );
`;

/** 取代 outgoingLight 那一行：遮蔽乘在整個受光結果（含最低受光的自發光）上，再加邊緣光 */
const OUTGOING_CHUNK = `
vec3 outgoingLight = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance ) * unitAo;
float unitRim = pow( 1.0 - saturate( dot( normalize( vViewPosition ), normal ) ), uRimPower );
outgoingLight += uRimColor * ( uRimStrength * unitRim * unitAo );
`;

const AO_TARGET = '#include <color_fragment>';
const OUTGOING_TARGET = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';

function patchShader(shader: WebGLProgramParametersWithUniforms): void {
    shader.uniforms.uAoStrength = unitShading.aoStrength;
    shader.uniforms.uRimStrength = unitShading.rimStrength;
    shader.uniforms.uRimPower = unitShading.rimPower;
    shader.uniforms.uRimColor = unitShading.rimColor;
    // three 升級改了 chunk 的內容時，這兩個取代會落空：留一行警告、不丟例外（單位會變成 three 預設的頂點色乘底色）
    if (!shader.fragmentShader.includes(AO_TARGET) || !shader.fragmentShader.includes(OUTGOING_TARGET)) {
        console.warn('[UnitMaterial] toon fragment shader changed: ambient occlusion and rim light are not applied');
        return;
    }
    shader.fragmentShader = UNIFORM_DECLARATIONS + shader.fragmentShader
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
    material.onBeforeCompile = patchShader;
    material.customProgramCacheKey = () => PROGRAM_KEY;
}

/** 複製單位材質（Material.clone 不帶 onBeforeCompile 與 customProgramCacheKey，要重新套） */
export function cloneUnitMaterial(material: MeshToonMaterial): MeshToonMaterial {
    const copy = material.clone();
    applyUnitShading(copy);
    return copy;
}
