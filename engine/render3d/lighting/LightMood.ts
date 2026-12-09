// ╔══════════════════════════════════════════════════════════╗
// ║  LightMood：光的氣氛檔位（?light=low）的唯一解析點          ║
// ║  職責：從網址參數讀出這一場用哪一組倍率（R3D_LIGHT_MOOD）。 ║
// ║  上游：constants/render3d.ts 的 R3D_LIGHT_MOOD。            ║
// ║  [ARCH] 讀的人（SceneLighting、TerrainMesh、GroundCover）   ║
// ║    只收倍率，不自己看網址；預設 NORMAL 全為 1／關，         ║
// ║    畫面和沒有這個檔位時一樣。                               ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_LIGHT_MOOD, type R3dLightMood } from '../../../constants/render3d';

export function readLightMood(search: string): R3dLightMood {
    return new URLSearchParams(search).get(R3D_LIGHT_MOOD.QUERY_KEY) === R3D_LIGHT_MOOD.QUERY_LOW ? R3D_LIGHT_MOOD.LOW : R3D_LIGHT_MOOD.NORMAL;
}
