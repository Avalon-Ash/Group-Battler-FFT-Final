// ╔══════════════════════════════════════════════════════════╗
// ║  LightDesign：打光設計步驟（網址 ?lightv）的唯一解析點     ║
// ║  職責：把網址換成 R3D_LIGHT_DESIGN.STEPS 的一列，並把那一  ║
// ║    列換掉的群系表欄位、天空併成整張表。                    ║
// ║  上游：R3D_LIGHT_DESIGN、R3D_BIOMES、R3D_SKY。             ║
// ║  [ARCH] 讀的人（SceneLighting、UnitPools、FxPools、        ║
// ║    EventLights、BiomeLook、Backdrop3D、TerrainShading、    ║
// ║    Render3D）只收解析好的值，不自己看網址；群系表與天空    ║
// ║    經 lookBiomes／lookSky 讀，不直接讀 R3D_BIOMES／R3D_SKY。║
// ║  [ARCH] 一頁只解析一次（模組載入時）：著色器字串在載入時   ║
// ║    就照這一步組好，沒有執行期分支。沒有 window（node 測    ║
// ║    試）或沒寫 lightv＝第 0 步，和沒有這個檔時逐位元相同。  ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_BIOMES, R3D_LIGHT_DESIGN, R3D_SKY, type R3dBiome, type R3dLightDesign, type R3dSky } from '../../../constants/render3d';
import type { SceneTheme } from '../../../types';

type BiomeKey = SceneTheme['textureType'];

/** 網址寫的是第幾步；沒寫、不是整數、超出範圍＝第 0 步（現在的畫面） */
export function resolveLightDesign(search: string): R3dLightDesign {
    const step = Number(new URLSearchParams(search).get(R3D_LIGHT_DESIGN.QUERY_KEY));
    return R3D_LIGHT_DESIGN.STEPS[Number.isInteger(step) && step > 0 && step < R3D_LIGHT_DESIGN.STEPS.length ? step : 0];
}

/** 這一步的群系表：沒有換掉任何欄位時就是 R3D_BIOMES 本身 */
export function biomesOf(design: R3dLightDesign): Record<BiomeKey, R3dBiome> {
    const keys = Object.keys(design.BIOMES) as BiomeKey[];
    if (keys.length === 0) return R3D_BIOMES;
    const out = { ...R3D_BIOMES };
    for (const key of keys) out[key] = { ...R3D_BIOMES[key], ...design.BIOMES[key] };
    return out;
}

/** 這一步的天空表 */
export function skyOf(design: R3dLightDesign): Record<BiomeKey, R3dSky> {
    return { ...R3D_SKY, ...design.SKY };
}

/** 這一頁的打光設計、群系表、天空表 */
export const lightDesign = resolveLightDesign(typeof location === 'undefined' ? '' : location.search);
export const lookBiomes = biomesOf(lightDesign);
export const lookSky = skyOf(lightDesign);
