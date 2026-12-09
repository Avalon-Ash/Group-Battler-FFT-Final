// ╔══════════════════════════════════════════════════════════╗
// ║  LightMood：光的氣氛檔位（畫面選項 lowLight）的唯一轉換點   ║
// ║  職責：把畫面選項換成這一場用哪一組倍率（R3D_LIGHT_MOOD）。 ║
// ║  上游：R3D_LIGHT_MOOD；engine/settings/DisplayOptions.ts。  ║
// ║  [ARCH] 讀的人（SceneLighting、TerrainMesh、GroundCover）   ║
// ║    只收倍率，不自己看網址；預設 NORMAL 全為 1／關，         ║
// ║    畫面和沒有這個檔位時一樣。                               ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_LIGHT_MOOD, type R3dLightMood } from '../../../constants/render3d';
import { getDisplayOptions } from '../../settings/DisplayOptions';

export function readLightMood(): R3dLightMood {
    return getDisplayOptions().lowLight ? R3D_LIGHT_MOOD.LOW : R3D_LIGHT_MOOD.NORMAL;
}
