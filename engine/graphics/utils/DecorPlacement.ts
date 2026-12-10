// ╔══════════════════════════════════════════════════════════╗
// ║  DecorPlacement — 地表小物件的擺放與選圖（唯一一份規則）   ║
// ║  職責：純函式；依 variant 算出一格擺哪幾張圖、在哪、用哪格 ║
// ║        影格。座標原點＝頂面中心（canvas 單位，y 已等距壓縮）║
// ║  上游：TERRAIN_AMBIENCE 的 decor（靜態）與 GRASS_DETAIL    ║
// ║        （草叢）。                                          ║
// ║  下游：2.5D TerrainRenderer.paintStaticDecor（烘進地塊）、 ║
// ║        TerrainLoopAtlas.bakeGrassDecor（草叢循環影格）、   ║
// ║        3D GroundDecor.groundDecorPlacements（每變體一組）。║
// ║  [ARCH] 只回資料；缺圖時怎麼辦（停、跳過、整組不建）由各  ║
// ║  呼叫端決定。不 import 任何渲染器（2.5D 入口不拉進 three）。║
// ╚══════════════════════════════════════════════════════════╝
import { STATIC_DECOR_FRAME_STEP } from '../../../data/vfx/terrainAmbience';
import type { GrassDetailConfig, TerrainDecorConfig } from '../../../types';

/** 一個小物件：(x, y) 是錨點落在頂面的位置；type＋frame 向 ObstacleSpriteStore 取圖；scale 乘在圖集的 k 上 */
export interface DecorPlacement { x: number; y: number; type: string; scale: number; frame: number }

/** 靜態裝飾（碎石、冰渣、虛空碎塊）：擺前 countByVariant 個 spot，從 variant 起輪替位置 */
export function staticDecorPlacements(decor: TerrainDecorConfig, variant: number): DecorPlacement[] {
    const { spots, type, scale, countByVariant } = decor;
    const count = Math.min(spots.length, countByVariant[variant % countByVariant.length]);
    return Array.from({ length: count }, (_, i) => {
        const { x, y } = spots[(i + variant) % spots.length];
        return { x, y, type, scale, frame: variant + i * STATIC_DECOR_FRAME_STEP };
    });
}

/** 草叢：至少一叢，從 variant 起輪替位置（鄰格疏密不同）；影格由叢的 sprite、variant 與序號決定 */
export function grassDecorPlacements(detail: GrassDetailConfig, variant: number): DecorPlacement[] {
    const { tufts, decor: { type, scale, countByVariant, frameStep } } = detail;
    const count = Math.max(1, Math.min(tufts.length, countByVariant[variant % countByVariant.length]));
    return Array.from({ length: count }, (_, i) => {
        const { x, y, sprite } = tufts[(i + variant) % tufts.length];
        return { x, y, type, scale, frame: (sprite - 1) + variant * frameStep + i };
    });
}
