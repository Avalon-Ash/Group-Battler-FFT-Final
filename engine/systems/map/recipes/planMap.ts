// ╔══════════════════════════════════════════════════════════╗
// ║  planMap — 依配方算出一張地圖的層數、路、障礙物位置       ║
// ║  職責：純函式；不碰 MapSystem、不讀出生格。              ║
// ║  上游：MapGenerator.rebuild 抽配方後呼叫，再寫進 MapSystem ║
// ║  [ARCH] 亂數只從 input.rand 取；同一顆種子結果相同。      ║
// ╚══════════════════════════════════════════════════════════╝
import type { MapPlan, MapPlanInput } from '../../../../types/MapPlan';

export function planMap(input: MapPlanInput): MapPlan {
    throw new Error(`planMap: 配方 ${input.recipe} 尚未實作`);
}
