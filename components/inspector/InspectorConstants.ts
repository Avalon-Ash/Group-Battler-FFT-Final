// ╔══════════════════════════════════════════════════════════════════╗
// ║  InspectorConstants — Inspector 的 AI 狀態與動作狀態顯示名稱      ║
// ║  上游：UnitInspectorBody。                                        ║
// ║  技能編輯表單的欄位表在 tabs/SkillDbTab.tsx 的 FORM_GROUPS。       ║
// ╚══════════════════════════════════════════════════════════════════╝

import { AIState, ActionState } from '../../types';

const AI_STATE_NAME_MAP: Record<AIState, string> = {
    [AIState.IDLE]: '待機掃描',
    [AIState.WAITING]: '等待信號',
    [AIState.CC_INTERRUPTED]: '受控中斷',
    [AIState.DEAD]: '單位陣亡',
    [AIState.CASTING_ULT]: '施放奧義',
    [AIState.CASTING_ACTIVE]: '施放主動技',
    [AIState.CASTING_BASIC]: '執行普攻',
    [AIState.TRACKING]: '鎖定追蹤',
    [AIState.EVADING]: '規避危險區',
    [AIState.EVADING_URGENT]: '緊急避險',
    [AIState.LAST_STAND_PUSH]: '背水一戰(推)',
    [AIState.LAST_STAND_ATTACK]: '背水一戰(攻)',
    [AIState.COMBAT_LOCK]: '交戰鎖定',
};

const ACTION_STATE_MAP: Record<ActionState, string> = {
    [ActionState.IDLE]: '待機',
    [ActionState.WALKING]: '移動中',
    [ActionState.ATTACKING]: '攻擊中',
    [ActionState.CASTING]: '詠唱中',
    [ActionState.EVADING]: '閃避中',
    [ActionState.STUNNED]: '受控硬直',
    [ActionState.DYING]: '陣亡消散'
};

export const Helpers = {
    getAIStateLabel: (state: AIState) => AI_STATE_NAME_MAP[state] || '未知狀態',
    getActionStateLabel: (state: ActionState) => ACTION_STATE_MAP[state] || '未知動作'
};
