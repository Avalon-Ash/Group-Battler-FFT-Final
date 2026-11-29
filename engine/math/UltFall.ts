// ╔══════════════════════════════════════════════════════════╗
// ║  UltFall — 天降類奧義的結算延遲                            ║
// ║  職責：詠唱結束後再過多久才結算（秒）＝等待＋自由落體時間。 ║
// ║  上游：CombatSystem 的延遲結算；畫面端經                    ║
// ║        data/vfx/ult_visuals.ts 讀同一個函式。               ║
// ║  [ARCH] 純函式，資料只讀 constants 的 ULT_FALL。            ║
// ╚══════════════════════════════════════════════════════════╝
import { PHYSICS, ULT_FALL } from '../../constants';

/** 天降類＝delay＋自由落體時間，其他＝0。 */
export function ultImpactDelay(skillId: string | undefined): number {
    const fall = skillId ? ULT_FALL[skillId] : undefined;
    return fall ? (fall.delay ?? 0) + Math.sqrt((2 * fall.height) / PHYSICS.GRAVITY) : 0;
}
