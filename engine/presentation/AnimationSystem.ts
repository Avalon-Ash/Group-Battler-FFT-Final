// ╔══════════════════════════════════════════════════════════╗
// ║  AnimationSystem — 單位動畫狀態機                        ║
// ║  職責：依 Agent 狀態推導 animState（DEAD／STUN／HIT／    ║
// ║        ATTACK／CAST_ULT／MOVE／COMBAT_IDLE／IDLE），     ║
// ║        衰減受擊閃光與視覺位移。                          ║
// ║  [ARCH] 逐 tick 的 animState 推導只在本檔，外部不得直改  ║
// ║        （重設與開戰準備另會歸回 IDLE）。                 ║
// ║  [ARCH] agent.view.visualStatus 逐 tick 只由本檔寫。     ║
// ╚══════════════════════════════════════════════════════════╝
import { ANIMATION_PARAM } from '../../constants';

import { Agent, GameEngine } from "../game";
import { AnimState, ActionState } from "../../types";



export class AnimationSystem {
    public update(dt: number, engine: GameEngine) {
        for (const agent of engine.agents) {
            // 1. Update Visual Timers
            if (agent.view.hitFlashTimer > 0) {
                agent.view.hitFlashTimer -= dt;
            }

            // 1.1 Decay Visual Offset (Damping)
            if (agent.view.visualOffset.x !== 0 || agent.view.visualOffset.y !== 0) {
                agent.view.visualOffset.x *= (1 - ANIMATION_PARAM.OFFSET_DAMPING * dt);
                agent.view.visualOffset.y *= (1 - ANIMATION_PARAM.OFFSET_DAMPING * dt);
                if (Math.abs(agent.view.visualOffset.x) < ANIMATION_PARAM.OFFSET_SNAP_PX) agent.view.visualOffset.x = 0;
                if (Math.abs(agent.view.visualOffset.y) < ANIMATION_PARAM.OFFSET_SNAP_PX) agent.view.visualOffset.y = 0;
            }

            // 2. Derive Animation State (Priority Based)
            // Priority: DEAD > STUN > HIT > ACTION_STATE > IDLE
            
            if (agent.hp <= 0) {
                agent.animState = AnimState.DEAD;
                agent.view.visualStatus = 'NONE';
                
                // [ARCH] deathTimer / fullyDead 的唯一寫入者是 AgentManager.updateDeathState（累加制）。
                // 這裡只衍生動畫狀態；先前在此遞減 deathTimer 會與累加互相抵銷，造成計時永遠停在 0。
                continue;
            }

            const isDisabled = agent.effects.STUN.remaining > 0 || agent.banished || agent.effects.FEAR.remaining > 0 || agent.effects.STASIS.remaining > 0;

            // [ARCH] visualStatus 的唯一寫入者（STATE_OWNERSHIP_DESIGN P1）：CC 外觀（ccVisual，狀態域擁有）優先，
            // 其次是逃生中的 DANGER。其他系統只寫自己的欄位，不得直接寫 visualStatus。
            agent.view.visualStatus = agent.ccVisual !== 'NONE'
                ? agent.ccVisual
                : (!isDisabled && agent.actionState === ActionState.EVADING ? 'DANGER' : 'NONE');

            if (isDisabled) {
                agent.animState = AnimState.STUN;
                continue;
            }

            // Hit reaction has high priority but short duration
            if (agent.view.hitFlashTimer > ANIMATION_PARAM.HIT_THRESHOLD_S) {
                agent.animState = AnimState.HIT;
                continue;
            }

            // Derive from ActionState
            switch (agent.actionState) {
                case ActionState.EVADING:
                    agent.animState = AnimState.MOVE;
                    break;
                case ActionState.WALKING:
                    agent.animState = AnimState.MOVE;
                    break;
                case ActionState.ATTACKING:
                case ActionState.CASTING:
                    agent.animState = AnimState.ATTACK;
                    break;
                case ActionState.IDLE:
                default:
                    agent.animState = agent.target ? AnimState.COMBAT_IDLE : AnimState.IDLE;
                    break;
            }

            // Override for casting specific skill types if needed
            if (agent.castingSkillIdx !== -1) {
                const castSkill = agent.skills[agent.castingSkillIdx];
                agent.animState = castSkill?.tag === 'ULT'
                    ? AnimState.CAST_ULT
                    : AnimState.ATTACK;
            }

            // Override for movement (only if not attacking or casting)
            if (agent.isMoving && agent.path.length > 0 && 
                agent.actionState !== ActionState.ATTACKING && 
                agent.actionState !== ActionState.CASTING) {
                agent.animState = AnimState.MOVE;
            }
        }
    }
}
