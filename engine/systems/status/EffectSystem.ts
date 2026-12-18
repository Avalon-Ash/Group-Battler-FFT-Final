// ╔══════════════════════════════════════════════════════════╗
// ║ EffectSystem — 持續傷害／治療逐 tick 結算與 0.5s 回饋。  ║
// ║ [ARCH] 持續傷害的擊殺算 DOT.sourceId；致死當下交給       ║
// ║        handleDeadState。                                 ║
// ╚══════════════════════════════════════════════════════════╝
import { Agent, GameEngine } from "../../game";
import { DOT_COLORS, DAMAGE_TEXT_COLORS, COMBAT_PARAM } from "../../../constants";
import { applyDirectDamage, applyHeal } from "../combat/DirectDamage";
import { triggerHitFlash } from "../../core/ViewCommands";
import { unitEventPos } from "../../events/EventPos";

export class EffectSystem {
    private feedbackTimers = new Map<string, number>();

    public reset() {
        this.feedbackTimers.clear();
    }

    public update(agent: Agent, dt: number, engine: GameEngine) {
        if (agent.hp <= 0 || agent.banished || agent.outOfBounds) return;

        const dotKey = agent.id + '_dot';
        const hotKey = agent.id + '_hot';
        let dotTimer = this.feedbackTimers.get(dotKey) || 0;
        let hotTimer = this.feedbackTimers.get(hotKey) || 0;
        dotTimer -= dt;
        hotTimer -= dt;

        // 1. Damage over Time (DoT)
        // Mathematically apply damage per second
        if (agent.effects.DOT.remaining > 0) {
            agent.effects.DOT.remaining = Math.max(0, agent.effects.DOT.remaining - dt);
            
            const damagePerSec = agent.effects.DOT.value;
            const { absorbed, dealt: frameDamage } = applyDirectDamage(agent, damagePerSec * dt, false, agent.effects.DOT.sourceId, 'PERIODIC');

            // Periodic Visual Feedback
            if (dotTimer <= 0 && agent.effects.DOT.value > 0) { 
                // 事件與紀錄寫這一拍（PERIODIC_FEEDBACK_SEC）的量，不是每秒速率：一秒發兩次，寫速率會看起來加倍
                const beatDamage = Math.round(damagePerSec * COMBAT_PARAM.PERIODIC_FEEDBACK_SEC);
                const beatAbsorb = Math.round(absorbed / dt * COMBAT_PARAM.PERIODIC_FEEDBACK_SEC);
                
                if (beatAbsorb > 0) {
                    engine.events.push({ 
                        type: 'DAMAGE', 
                        pos: unitEventPos(agent, engine), 
                        value: -beatAbsorb, 
                        color: DAMAGE_TEXT_COLORS.ABSORB, 
                        text: "ABSORB",
                        targetId: agent.id,
                        periodicKind: 'DOT', rate: damagePerSec,
                        dotVariant: agent.effects.DOT.tag === 'BURN' ? 'BURN' : 'DOT'
                    });
                }
                
                if (frameDamage > 0 || absorbed === 0) {
                    const dotColor = (agent.effects.DOT.tag && DOT_COLORS[agent.effects.DOT.tag]) || DOT_COLORS.POISON;
                    engine.events.push({ 
                        type: 'DAMAGE', 
                        pos: unitEventPos(agent, engine), 
                        value: -beatDamage, 
                        color: dotColor, 
                        skill: { onHit: [{ action: 'STATUS', status: 'DOT' }], dotType: agent.effects.DOT.tag ?? undefined },
                        targetId: agent.id,
                        periodicKind: 'DOT', rate: damagePerSec,
                        dotVariant: agent.effects.DOT.tag === 'BURN' ? 'BURN' : 'DOT'
                    });
                }
                engine.log(null, 'HAZARD', '持續傷害', agent.id, `受到 ${beatDamage} 傷害 (護盾抵擋 ${beatAbsorb}) (${agent.effects.DOT.tag})`);
                triggerHitFlash(agent, COMBAT_PARAM.HIT_FLASH_DURATION);
                dotTimer = COMBAT_PARAM.PERIODIC_FEEDBACK_SEC; // 無論有無 HoT 都先 reset
                this.feedbackTimers.set(dotKey, dotTimer);
            }

            // 持續傷害致死：這個 tick 就走死亡流程，後面的持續治療不能把人救回來
            if (agent.hp <= 0) {
                engine.agentManager.handleDeadState(agent, engine);
                return;
            }
        }

        // 2. Heal over Time (HoT)
        if (agent.effects.HOT.remaining > 0) {
            agent.effects.HOT.remaining = Math.max(0, agent.effects.HOT.remaining - dt);
            
            const healPerSec = agent.effects.HOT.value;
            const frameHeal = healPerSec * dt;
            
            applyHeal(agent, frameHeal);
            
            // Periodic Visual Feedback
            if (hotTimer <= 0 && agent.effects.HOT.value > 0) { 
                engine.events.push({ 
                    type: 'HEAL', 
                    pos: unitEventPos(agent, engine), 
                    value: healPerSec * COMBAT_PARAM.PERIODIC_FEEDBACK_SEC, // 這一拍的量；不取整，飄字累加才不會越加越偏
                    color: DAMAGE_TEXT_COLORS.HEAL,
                    targetId: agent.id,
                    periodicKind: 'HOT', rate: healPerSec
                });
                engine.log(null, 'HEAL', '持續治療', agent.id, `回復 ${Math.round(healPerSec * COMBAT_PARAM.PERIODIC_FEEDBACK_SEC)} HP (再生)`);
                // Reset timer now
                hotTimer = COMBAT_PARAM.PERIODIC_FEEDBACK_SEC;
                this.feedbackTimers.set(hotKey, hotTimer);
            }
        }
        
        // Update timer if we didn't reset it in either block
        if (dotTimer > 0 && dotTimer !== COMBAT_PARAM.PERIODIC_FEEDBACK_SEC) {
            this.feedbackTimers.set(dotKey, dotTimer);
        } else if (dotTimer <= 0) {
            this.feedbackTimers.set(dotKey, COMBAT_PARAM.PERIODIC_FEEDBACK_SEC);
        }

        if (hotTimer > 0 && hotTimer !== COMBAT_PARAM.PERIODIC_FEEDBACK_SEC) {
            this.feedbackTimers.set(hotKey, hotTimer);
        } else if (hotTimer <= 0) {
            this.feedbackTimers.set(hotKey, COMBAT_PARAM.PERIODIC_FEEDBACK_SEC);
        }
    }
}
