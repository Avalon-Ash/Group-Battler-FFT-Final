// ╔══════════════════════════════════════════════════════════╗
// ║ StatusArtPainter — 判斷本體要不要做暈眩搖晃               ║
// ║ UnitPose 讀它；變羊時不搖。                               ║
// ╚══════════════════════════════════════════════════════════╝
import type { Agent } from '../../../core/Agent';
import { isStatusVisible } from '../StatusActivity';

export const StatusArtPainter = {
    stunned(a: Agent): boolean {
        return a.view.visualStatus !== 'POLYMORPH' && (isStatusVisible('STUN', a) || isStatusVisible('CC_INTERRUPT', a));
    },
};
