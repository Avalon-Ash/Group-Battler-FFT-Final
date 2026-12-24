// ╔══════════════════════════════════════════════════════════╗
// ║  LightDesign：打光設計步驟（網址 ?lightv）的唯一解析點     ║
// ║  職責：把網址換成 R3D_LIGHT_DESIGN.STEPS 的一列，並把那一  ║
// ║    列換掉的群系表欄位、天空併成整張表。                    ║
// ║  上游：R3D_LIGHT_DESIGN、R3D_BIOMES、R3D_SKY。             ║
// ║  [ARCH] 讀的人（SceneLighting、UnitPools、FxPools、        ║
// ║    EventLights、BiomeLook、Backdrop3D、TerrainShading、    ║
// ║    GroundCover 經 UnitPools、Render3D）只收解析好的值，    ║
// ║    不自己看網址；群系表與天空經 lookBiomes／lookSky 讀，   ║
// ║    崖面保底經 sideFloorOf，不直接讀原表。                  ║
// ║  [ARCH] 補光換了方向或顏色、而那一步沒有直接給強度時，    ║
// ║    強度照「補光照在頂面的亮度不變」重算（biomesOf）：主光  ║
// ║    只轉方位、天光不動，所以每一步頂面的總照度和現在相同。  ║
// ║  [ARCH] 一頁只解析一次（模組載入時）：著色器字串在載入時   ║
// ║    就照這一步組好，沒有執行期分支。沒有 window（node 測    ║
// ║    試）或沒寫 lightv＝第 0 步，和沒有這個檔時逐位元相同。  ║
// ╚══════════════════════════════════════════════════════════╝

import { Color } from 'three';
import { R3D_BIOMES, R3D_FLOOR_MATERIAL, R3D_LIGHT_DESIGN, R3D_LUMA_709, R3D_SKY, type R3dBiome, type R3dLightDesign, type R3dSky } from '../../../constants/render3d';
import type { SceneTheme, TerrainAmbienceBiome } from '../../../types';

type BiomeKey = SceneTheme['textureType'];
const NOW = R3D_LIGHT_DESIGN.STEPS[0];
const scratch = new Color();

/** 光的方向對朝上的面的餘弦 */
function topCosine([x, y, z]: readonly [number, number, number]): number {
    return Math.max(0, y) / Math.hypot(x, y, z);
}

/** sRGB 色碼的線性亮度 */
function luma(hex: number): number {
    const c = scratch.setHex(hex);
    return c.r * R3D_LUMA_709[0] + c.g * R3D_LUMA_709[1] + c.b * R3D_LUMA_709[2];
}

/** 網址寫的是第幾步；沒寫、不是整數、超出範圍＝第 0 步（現在的畫面） */
export function resolveLightDesign(search: string): R3dLightDesign {
    const step = Number(new URLSearchParams(search).get(R3D_LIGHT_DESIGN.QUERY_KEY));
    return R3D_LIGHT_DESIGN.STEPS[Number.isInteger(step) && step > 0 && step < R3D_LIGHT_DESIGN.STEPS.length ? step : 0];
}

/**
 * 這一步的群系表：沒有換掉任何欄位、補光方向也沒動時就是 R3D_BIOMES 本身。
 * 補光換了方向或顏色、而這一步沒有直接給 fillIntensity：強度＝原強度 × 頂面餘弦的比 × 光色亮度的比，補光照在頂面的亮度不變。
 */
export function biomesOf(design: R3dLightDesign): Record<BiomeKey, R3dBiome> {
    if (design.FILL_DIR === NOW.FILL_DIR && Object.keys(design.BIOMES).length === 0) return R3D_BIOMES;
    const turn = topCosine(NOW.FILL_DIR) / topCosine(design.FILL_DIR);
    const out = { ...R3D_BIOMES };
    for (const key of Object.keys(R3D_BIOMES) as BiomeKey[]) {
        const base = R3D_BIOMES[key], over = design.BIOMES[key];
        const merged = over ? { ...base, ...over } : base;
        const fillIntensity = over?.fillIntensity ?? base.fillIntensity * turn * (luma(base.fillColor) / luma(merged.fillColor));
        out[key] = fillIntensity === merged.fillIntensity ? merged : { ...merged, fillIntensity };
    }
    return out;
}

/** 這一步的崖面保底光色：side 是哪個地形的土崖斷面，就看這一步有沒有換掉它（沒換＝表上的 SIDE_FLOOR） */
export function sideFloorOf(side: { readonly SIDE_FLOOR: number }, design: R3dLightDesign = lightDesign): number {
    for (const key of Object.keys(design.SIDE_FLOOR) as TerrainAmbienceBiome[]) {
        if (R3D_FLOOR_MATERIAL.BIOMES[key]?.SIDE === side) return design.SIDE_FLOOR[key] ?? side.SIDE_FLOOR;
    }
    return side.SIDE_FLOOR;
}

/** 這一步的天空表 */
export function skyOf(design: R3dLightDesign): Record<BiomeKey, R3dSky> {
    return { ...R3D_SKY, ...design.SKY };
}

/** 很淡的零件算多少光（R3dLightDesign.FAINT_ALPHA）：不透明度在下限以下 0、上限以上 1，中間平滑；沒有設門檻時一律 1 */
export function faintGate(alpha: number, design: R3dLightDesign = lightDesign): number {
    const gate = design.FAINT_ALPHA;
    if (!gate) return 1;
    const t = Math.min(1, Math.max(0, (alpha - gate[0]) / (gate[1] - gate[0])));
    return t * t * (3 - 2 * t);
}

/** 這一頁的打光設計、群系表、天空表 */
export const lightDesign = resolveLightDesign(typeof location === 'undefined' ? '' : location.search);
export const lookBiomes = biomesOf(lightDesign);
export const lookSky = skyOf(lightDesign);
