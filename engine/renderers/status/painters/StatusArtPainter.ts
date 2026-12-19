// ╔══════════════════════════════════════════════════════════╗
// ║ StatusArtPainter — 判斷本體要不要做暈眩搖晃               ║
// ║ 2.5D（UnitBodyPainter）與 3D（UnitPose）共用同一個判斷。  ║
// ╚══════════════════════════════════════════════════════════╝
import type { Agent } from '../../../core/Agent';
import { isStatusVisible } from '../StatusActivity';

export const StatusArtPainter = {
    stunned(a: Agent): boolean {
        return a.view.visualStatus !== 'POLYMORPH' && (isStatusVisible('STUN', a) || isStatusVisible('CC_INTERRUPT', a));
    },
};
