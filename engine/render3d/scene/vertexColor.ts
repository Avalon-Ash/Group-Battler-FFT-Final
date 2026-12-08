// ╔══════════════════════════════════════════════════════════╗
// ║  vertexColor — 模型頂點色的共用處理（純函式）              ║
// ║  職責：降彩度（往同亮度的灰拉）。障礙物模型（ObstacleLayer）║
// ║  與地被層（GroundCover）共用，判斷只在這裡。               ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_LUMA_709 } from '../../../constants/render3d';

/** rgb[i..i+2]（線性色）往同亮度的灰拉：chroma 1＝不變、0＝全灰（Rec.709 亮度權重） */
export function pullTowardLuma(rgb: Float32Array, i: number, chroma: number): void {
    if (chroma === 1) return;
    const y = rgb[i] * R3D_LUMA_709[0] + rgb[i + 1] * R3D_LUMA_709[1] + rgb[i + 2] * R3D_LUMA_709[2];
    rgb[i] = y + (rgb[i] - y) * chroma;
    rgb[i + 1] = y + (rgb[i + 1] - y) * chroma;
    rgb[i + 2] = y + (rgb[i + 2] - y) * chroma;
}
