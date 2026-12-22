// 誰要標示、標哪一種（PLAY 主角、奧義直傷）：唯一判斷點。輪廓（engine/render3d/scene/units/UnitOutline）與
// 腳下的地塊光（GridRenderStrategy）都讀它；顏色與粗細在 UNIT_OUTLINE。
import { ultFeelStore } from '../../presentation/vfx/UltFeelStore';
import type { Agent } from '../../core/Agent';
import type { UNIT_OUTLINE } from '../../../constants';

type UnitOutlineKind = keyof typeof UNIT_OUTLINE;

/** 這個單位要不要標示、標哪一種；屍體不標 */
export function outlineKindOf(agent: Agent, t?: number): UnitOutlineKind | null {
    if (agent.hp <= 0) return null;
    if (agent.controller === 'PLAYER') return 'HERO';
    // 地塊標記沒有傳時間，保留給玩家。只有本體渲染需要受擊輪廓。
    return t !== undefined && ultFeelStore.contact.outlined(agent, t) ? 'CONTACT' : null;
}
