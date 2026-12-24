// ╔══════════════════════════════════════════════════════════╗
// ║ CCManager — 控制、增減益、強制位移、撞擊傷害與驅散        ║
// ║ 職責：applyCC 寫效果槽、遞減層數、ccVisual、嘲諷／恐懼    ║
// ║ 來源；目標 hp <= 0 時什麼都不做。dispelEffects 清槽。     ║
// ║ 規則：拉扯無 origin 時止於施法者身邊、不出場；機動擊退停  ║
// ║ 在 EDGE 且不算撞擊；其他擊退可 ring-out。                 ║
// ║ 上游：SkillActions、HazardSystem。ForcedMove 裁決路徑，   ║
// ║ MotionCommands 寫位移，ControlSystem.endEffect 收附屬狀態。║
// ║ [ARCH] 成功寫入後附純量觀測（時間／強度／變體分開記），   ║
// ║ 不寫 view；觀測本身不改效果槽或 sourceId。                ║
// ║ [ARCH] STASIS 觀測依獨立槽舊時間分類；不改寫入規則。      ║
// ╚══════════════════════════════════════════════════════════╝
import { Agent, GameEngine } from "../../game";
import { Skill } from "../../../types";
import { Vector, HexUtils } from "../../utils";
import { COMBAT_PARAM, PHYSICS, VFX_PARAM, FORCED_MOVE, DAMAGE_TEXT_COLORS, CC_RULES } from "../../../constants";
import { STATUS_VISUALS } from "../../../data/vfx/status_visuals";
import { triggerHitFlash } from "../../core/ViewCommands";
import { applyDirectDamage } from "./DirectDamage";
import { unitEventPos } from "../../events/EventPos";
import { stopMovement, teleportTo } from "../movement/MotionCommands";
import { endEffect, syncBanished } from "../status/ControlSystem";
import { resolveForcedMove, isImpactBlock, computeImpactDamage } from "./ForcedMove";
import type { ForcedMoveKind, ForcedMoveBlock } from "./ForcedMove";
import { EFFECT_DEFS } from "../../../data/status/effect_defs";
import { EFFECT_KINDS } from "../../core/Effects";
import { STATUS_CHANGE, type EffectKind } from "../../../types";
import { sameSide } from '../../core/Allegiance';

export const CCManager = {
    
    applyCC(
        source: Agent, 
        target: Agent, 
        skill: Skill, 
        type: string | undefined, 
        dur: number | undefined, 
        force: number | undefined, 
        origin: {x: number, y: number} | undefined, 
        engine: GameEngine,
        /** 多段命中的第 2 段起：位移照做，但撞擊傷害不重複計算（拉進人堆不是一次次的碰撞）。 */
        repeatHit: boolean = false
    ) {
        if (!type || type === 'NONE') return;
        if (target.hp <= 0) return; // 死人不套任何狀態、位移或遞減層數

        const def = (type && type in EFFECT_DEFS) ? EFFECT_DEFS[type as EffectKind] : undefined;
        const isBuff = type === 'SHIELD' || def?.polarity === 'BUFF';
        const isDebuff = type === 'KNOCKBACK' || type === 'PULL' || def?.polarity === 'DEBUFF';

        if (isBuff && !sameSide(source, target)) return;
        if (isDebuff && sameSide(source, target)) return;
        
        const kind = def ? type as EffectKind : undefined;
        const previousRemaining = kind ? target.effects[kind].remaining : 0;
        const previousValue = kind ? target.effects[kind].value : 0;
        const previousVisual = target.ccVisual;
        const previousStasisRemaining = target.effects.STASIS.remaining;
        let changes = 0;
        const amount = force || CC_RULES.DEFAULT_SHIELD_AMOUNT;
        let isImmune = false;
        let effectiveDuration = dur || 0;

        // --- 1. Exclusion Table Logic ---
        if (def?.clearsOnApply && def.clearsOnApply.length > 0) {
            for (const clearedKind of def.clearsOnApply) {
                if (target.effects[clearedKind].remaining > 0) endEffect(target, clearedKind);
                target.effects[clearedKind].remaining = 0;
            }
            stopMovement(target);
            // Optional: clear DOTs? (The prompt says maintain "state purity")
            engine.log(target, 'CC', '狀態清洗', null, '進入放逐狀態，禁錮與恐懼已清除');
        }

        // DR only applies to Hard CCs (per category: stun / silence / disorient / root / banish / taunt)
        const isHardCC = def?.hardCC ?? false;
        let drMultiplier = 1.0;
        if (isHardCC) {
            const drResult = this.checkDR(target, type, dur || 0);
            effectiveDuration = drResult.effectiveDuration;
            isImmune = drResult.isImmune;
            
            // Calculate DR multiplier for display (dur might be 0, so guard)
            if (dur && dur > 0) drMultiplier = effectiveDuration / dur;
        }
        
        if (isImmune) {
            engine.events.push({ 
                type: 'CC_APPLIED', 
                pos: unitEventPos(target, engine), 
                text: STATUS_VISUALS.IMMUNE.label, 
                color: STATUS_VISUALS.IMMUNE.primaryColor,
                sourceId: source.id,
                targetId: target.id,
                effectKind: kind, skillId: skill.id, skillName: skill.name,
                sourceSide: source.side, element: skill.element,
                statusResult: 'IMMUNE', statusChanges: 0, statusNew: false,
                feedbackKind: 'IMMUNE', statusReason: 'DR',
            });
            return;
        }

        let statusText = "";
        let statusColor = STATUS_VISUALS.DEFAULT.primaryColor;
        let noDurationLog = false;

        switch (type) {
            case 'STUN':
                if (effectiveDuration > target.effects.STUN.remaining) {
                    target.effects.STUN.remaining = effectiveDuration;
                    target.effects.STUN.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                stopMovement(target);
                // SSOT: AnimState.STUN is derived from effects.STUN
                statusText = STATUS_VISUALS.STUN.label;
                statusColor = STATUS_VISUALS.STUN.primaryColor;
                
                if (skill.element === 'ICE') target.ccVisual = 'FROZEN';
                break;

            case 'SILENCE':
                if (effectiveDuration > target.effects.SILENCE.remaining) {
                    target.effects.SILENCE.remaining = effectiveDuration;
                    target.effects.SILENCE.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                statusText = STATUS_VISUALS.SILENCE.label;
                statusColor = STATUS_VISUALS.SILENCE.primaryColor;
                break;

            case 'BANISH':
                if (effectiveDuration > target.effects.BANISH.remaining) {
                    target.effects.BANISH.remaining = effectiveDuration;
                    target.effects.BANISH.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                syncBanished(target);
                stopMovement(target);
                // SSOT: AnimState.STUN is derived from banished state
                
                statusText = STATUS_VISUALS.BANISH.label;
                statusColor = STATUS_VISUALS.BANISH.primaryColor;
                
                if (skill.specialVisualStatus === 'STASIS') {
                    // STASIS 使用獨立槽位，不共用 effects.BANISH 語意
                    target.effects.STASIS.remaining = effectiveDuration;
                    target.effects.STASIS.max = effectiveDuration;
                    target.ccVisual = 'STASIS';
                } else if (skill.specialVisualStatus) {
                    target.ccVisual = skill.specialVisualStatus;
                }
                break;

            case 'ROOT':
                if (effectiveDuration > target.effects.ROOT.remaining) {
                    target.effects.ROOT.remaining = effectiveDuration;
                    target.effects.ROOT.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                stopMovement(target);
                statusText = STATUS_VISUALS.ROOT.label;
                statusColor = STATUS_VISUALS.ROOT.primaryColor;
                break;

            case 'FEAR':
                if (effectiveDuration > target.effects.FEAR.remaining) {
                    target.effects.FEAR.remaining = effectiveDuration;
                    target.effects.FEAR.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                    target.effects.FEAR.sourceId = source.id;
                }
                statusText = STATUS_VISUALS.FEAR.label;
                statusColor = STATUS_VISUALS.FEAR.primaryColor;
                break;

            case 'TAUNT':
                if (effectiveDuration > target.effects.TAUNT.remaining) {
                    target.effects.TAUNT.remaining = effectiveDuration;
                    target.effects.TAUNT.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                    target.effects.TAUNT.sourceId = source.id; 
                    
                    // --- 2. State Machine Overrides ---
                    // Target lock lives in TargetingSystem.updateTarget (BT HasTarget re-targets while effects.TAUNT.remaining > 0)
                    // Interrupt current action
                    engine.combat.breakCast(target, engine);
                    
                    // Force AI Decision next tick
                    target.forceAiUpdate = true;
                }
                statusText = STATUS_VISUALS.TAUNT.label;
                statusColor = STATUS_VISUALS.TAUNT.primaryColor;
                break;

            case 'BLIND':
                if (effectiveDuration > target.effects.BLIND.remaining) {
                    target.effects.BLIND.remaining = effectiveDuration;
                    target.effects.BLIND.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                statusText = STATUS_VISUALS.BLIND.label;
                statusColor = STATUS_VISUALS.BLIND.primaryColor;
                break;

            case 'POLYMORPH':
                if (effectiveDuration > target.effects.POLYMORPH.remaining) {
                    target.effects.POLYMORPH.remaining = effectiveDuration;
                    target.effects.POLYMORPH.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                stopMovement(target);
                statusText = STATUS_VISUALS.POLYMORPH.label;
                statusColor = STATUS_VISUALS.POLYMORPH.primaryColor;
                if (skill.specialVisualStatus) target.ccVisual = skill.specialVisualStatus;
                break;

            case 'INVINCIBLE':
                if (effectiveDuration > target.effects.INVINCIBLE.remaining) {
                    target.effects.INVINCIBLE.remaining = effectiveDuration;
                    target.effects.INVINCIBLE.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                statusText = STATUS_VISUALS.INVINCIBLE.label;
                statusColor = STATUS_VISUALS.INVINCIBLE.primaryColor;
                if (skill.specialVisualStatus) target.ccVisual = skill.specialVisualStatus;
                break;

            case 'VULNERABLE':
                if (effectiveDuration > target.effects.VULNERABLE.remaining) {
                    target.effects.VULNERABLE.remaining = effectiveDuration;
                    target.effects.VULNERABLE.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                statusText = STATUS_VISUALS.VULNERABLE.label;
                statusColor = STATUS_VISUALS.VULNERABLE.primaryColor;
                break;

            case 'HASTE':
                if (effectiveDuration > target.effects.HASTE.remaining) {
                    target.effects.HASTE.remaining = effectiveDuration;
                    target.effects.HASTE.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                    target.effects.HASTE.value = force || 0;
                    changes |= STATUS_CHANGE.VALUE;
                }
                statusText = STATUS_VISUALS.HASTE.label;
                statusColor = STATUS_VISUALS.HASTE.primaryColor;
                break;

            case 'REFLECT':
                if (effectiveDuration > target.effects.REFLECT.remaining) {
                    target.effects.REFLECT.remaining = effectiveDuration;
                    target.effects.REFLECT.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                    target.effects.REFLECT.value = force || 0;
                    changes |= STATUS_CHANGE.VALUE;
                }
                statusText = STATUS_VISUALS.REFLECT.label;
                statusColor = STATUS_VISUALS.REFLECT.primaryColor;
                break;

            case 'LIFESTEAL':
                if (effectiveDuration > target.effects.LIFESTEAL.remaining) {
                    target.effects.LIFESTEAL.remaining = effectiveDuration;
                    target.effects.LIFESTEAL.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                    target.effects.LIFESTEAL.value = force || 0;
                    changes |= STATUS_CHANGE.VALUE;
                }
                statusText = STATUS_VISUALS.LIFESTEAL.label;
                statusColor = STATUS_VISUALS.LIFESTEAL.primaryColor;
                break;

            case 'SHIELD':
                target.shield += amount;
                target.maxShield = Math.max(target.maxShield, target.shield);
                statusText = STATUS_VISUALS.SHIELD.label;
                statusColor = STATUS_VISUALS.SHIELD.primaryColor;
                noDurationLog = true;
                break;

            case 'KNOCKBACK':
            case 'PULL':
                const result = this.calculateKnockback(target, force || 0, source, origin, type, engine, skill, repeatHit);
                if (result.applied) {
                    const visual = type === 'PULL' ? STATUS_VISUALS.PULL : STATUS_VISUALS.KNOCKBACK;
                    statusText = visual.label;
                    statusColor = visual.primaryColor;
                    // SSOT: Trigger hit flash to cause reaction
                    if (target.hp > 0) triggerHitFlash(target, CC_RULES.KNOCKBACK_HIT_FLASH_DURATION);
                    target.physics.vz += PHYSICS.VISUAL_JUMP_KNOCKBACK; 
                    noDurationLog = true;
                    engine.bus.emit('CAMERA_IMPACT', { kind: 'KNOCKBACK', intensity: VFX_PARAM.SHAKE_INTENSITY_KNOCKBACK, targetId: target.id });
                }
                break;

            case 'SLOW': {
                // 續約取較長時間與較大減速（不吃遞減、不算硬控）；已過期的舊值不留
                const slow = target.effects.SLOW;
                slow.value = Math.max(slow.remaining > 0 ? slow.value : 0, force || 0);
                if (previousRemaining <= 0 || slow.value !== previousValue) changes |= STATUS_CHANGE.VALUE;
                if (effectiveDuration > slow.remaining) {
                    slow.remaining = effectiveDuration;
                    slow.max = effectiveDuration;
                    changes |= STATUS_CHANGE.DURATION;
                }
                slow.sourceId = source.id;
                statusText = STATUS_VISUALS.SLOW.label;
                statusColor = STATUS_VISUALS.SLOW.primaryColor;
                break;
            }

            case 'DOT':
                changes |= STATUS_CHANGE.DURATION | STATUS_CHANGE.VALUE | STATUS_CHANGE.VARIANT;
                target.effects.DOT.remaining = effectiveDuration;
                target.effects.DOT.max = effectiveDuration;
                target.effects.DOT.value = force || 10;
                target.effects.DOT.sourceId = source.id;
                if (skill.element === 'FIRE') {
                    target.effects.DOT.tag = 'BURN';
                    statusText = STATUS_VISUALS.BURN.label;
                    statusColor = STATUS_VISUALS.BURN.primaryColor;
                } else {
                    target.effects.DOT.tag = 'POISON';
                    statusText = STATUS_VISUALS.POISON.label;
                    statusColor = STATUS_VISUALS.POISON.primaryColor;
                }
                break;

            case 'HOT':
                changes |= STATUS_CHANGE.DURATION | STATUS_CHANGE.VALUE | STATUS_CHANGE.VARIANT;
                target.effects.HOT.remaining = effectiveDuration;
                target.effects.HOT.max = effectiveDuration;
                target.effects.HOT.value = force || 10;
                statusText = STATUS_VISUALS.REGEN.label;
                statusColor = STATUS_VISUALS.REGEN.primaryColor;
                break;
        }

        if (target.ccVisual !== previousVisual) changes |= STATUS_CHANGE.VARIANT;
        if (kind && previousRemaining <= 0 && target.effects[kind].remaining > 0) changes |= STATUS_CHANGE.VARIANT;
        if (statusText) {
            // Append DR info if applicable
            let displayEffectText = statusText;
            if (drMultiplier < CC_RULES.DR_LABEL_UPPER_BOUND && drMultiplier > CC_RULES.DR_LABEL_LOWER_BOUND) {
                const pct = Math.round(drMultiplier * 100);
                displayEffectText = `${statusText} (${pct}% DR)`;
            }

            engine.events.push({ 
                type: 'CC_APPLIED', 
                pos: unitEventPos(target, engine), 
                text: displayEffectText, 
                color: statusColor,
                sourceId: source.id,
                targetId: target.id,
                effectKind: kind, skillId: skill.id, skillName: skill.name,
                sourceSide: source.side, element: skill.element,
                statusResult: kind ? (changes === 0 ? 'UNCHANGED' : previousRemaining > 0 ? 'REFRESHED' : 'APPLIED') : undefined,
                statusChanges: changes, statusNew: previousRemaining <= 0,
                grantedAmount: type === 'SHIELD' ? amount : undefined,
                shoved: (type === 'KNOCKBACK' || type === 'PULL') || undefined,
            });
            // STASIS has a separate live slot, written unconditionally by the BANISH branch.
            if (type === 'BANISH' && skill.specialVisualStatus === 'STASIS') {
                engine.pushEvent('STATUS_OBSERVATION', unitEventPos(target, engine), {
                    targetId: target.id, sourceId: source.id, sourceSide: source.side,
                    skillId: skill.id, skillName: skill.name, element: skill.element,
                    effectKind: 'STASIS', statusResult: previousStasisRemaining > 0 ? 'REFRESHED' : 'APPLIED',
                    statusNew: previousStasisRemaining <= 0,
                    statusChanges: STATUS_CHANGE.DURATION | STATUS_CHANGE.VARIANT,
                });
            }
            if (noDurationLog) {
                engine.log(source, 'CC', type, target.id, `施加 ${statusText}`);
            } else {
                engine.log(source, 'CC', type, target.id, `施加 ${statusText} (${effectiveDuration.toFixed(1)}s)`);
            }
        }
    },

    /**
     * WoW 式遞減：同一遞減類別（EFFECT_DEFS.drCategory）內連續套用依序 100% → 50% → 25% → 免疫。
     * 層數歸零的倒數從該類別的控制「結束」才開始（ControlSystem 在控制生效中把 drTimers 維持在 DR_RESET_TIME）。
     * 位移與緩速沒有遞減類別，不經過這裡。
     */
    checkDR(target: Agent, type: string, baseDuration: number) {
        const category = (type in EFFECT_DEFS) ? EFFECT_DEFS[type as EffectKind].drCategory : null;
        if (!category) return { effectiveDuration: baseDuration, isImmune: false };
        
        // 1. Base Resilience (Future-proofing for items/buffs)
        const resilience = COMBAT_PARAM.BASE_CC_RESILIENCE; 
        
        // 2. Diminishing Returns Stacks
        const stacks = target.drStacks[category] || 0;
        
        // Formula: Duration * (0.5 ^ stacks) * (1 - resilience)
        let multiplier = Math.pow(0.5, stacks) * (1 - resilience);
        
        // Immunity once the multiplier falls to the threshold (the 4th application: 100% / 50% / 25% / immune)
        if (multiplier <= CC_RULES.DR_IMMUNITY_THRESHOLD) return { effectiveDuration: 0, isImmune: true };
        
        target.drStacks[category] = stacks + 1;
        target.drTimers[category] = COMBAT_PARAM.DR_RESET_TIME; 
        
        return { effectiveDuration: baseDuration * multiplier, isImmune: false };
    },

    calculateKnockback(target: Agent, force: number, source: Agent, origin: {x: number, y: number} | undefined, type: string, engine: GameEngine, skill: Pick<Skill, 'tag'>, repeatHit: boolean = false) {
        const rawForce = Math.max(1, force);
        let tilesToPush = Math.max(rawForce >= FORCED_MOVE.MIN_ONE_TILE_FORCE ? 1 : 0, rawForce - target.weight);
        // 拉向一個點（AOE 牽引的中心）最多拉到那一格，不會穿過去；已經在中心就不動（多段牽引每段都拉）
        if (type === 'PULL') {
            const limit = origin
                ? HexUtils.dist(target, HexUtils.fromPx(origin.x, origin.y, engine.mapConfig))
                : Math.max(0, HexUtils.dist(target, source) - 1);
            tilesToPush = Math.min(tilesToPush, limit);
        }
        if (tilesToPush === 0) return { applied: false };

        const originPx = origin ? origin : {x: source.px, y: source.py};
        const dir = Vector.normalize(Vector.sub({x: target.px, y: target.py}, originPx));
        const vector = type === 'KNOCKBACK' ? dir : Vector.mult(dir, -1); 
        const kind: ForcedMoveKind = type === 'PULL' ? 'PULL' : 'KNOCKBACK';

        // 高度／障礙／單位的判定全在 ForcedMove（與 Pathfinder 共用爬高規則）
        // 單體鉤子沿六角直線拉，才會正好停在施法者身邊；像素方向會滑到旁邊的格
        const pullPath = type === 'PULL' && !origin
            ? HexUtils.line(target, source).slice(1, tilesToPush + 1).map(h => ({ q: h.q || 0, r: h.r || 0 }))
            : null;
        const ringOut = kind === 'KNOCKBACK' && skill.tag !== 'MOBILITY';
        const { finalHex: finalH, blocked } = resolveForcedMove(target, pullPath ?? vector, tilesToPush, kind, engine, ringOut);

        const moved = finalH.q !== target.q || finalH.r !== target.r;
        if (moved) {
            teleportTo(target, finalH.q, finalH.r, engine);
            if (target.isMoving) stopMovement(target);
        }

        // 撞擊傷害（Tactics Ogre 式）：拉扯停在施法者身邊是目的，不算撞擊
        if (!repeatHit && isImpactBlock(blocked, kind) && !(kind === 'PULL' && blocked.otherAgentId === source.id)) {
            this.applyImpact(target, source, blocked, engine);
        }
        return { applied: moved };
    },

    /** 撞擊傷害：走 applyDirectDamage（先扣護盾），撞到單位時雙方各吃一部分。 */
    applyImpact(target: Agent, source: Agent, block: ForcedMoveBlock, engine: GameEngine) {
        const damage = computeImpactDamage(target.maxHp, block);
        const victims: { agent: Agent; amount: number }[] = [{ agent: target, amount: damage }];
        if (block.reason === 'UNIT' && block.otherAgentId) {
            const other = engine.agents.find(a => a.id === block.otherAgentId);
            if (other && other.hp > 0) {
                victims.push({ agent: other, amount: Math.max(FORCED_MOVE.IMPACT_MIN, Math.floor(damage * FORCED_MOVE.IMPACT_UNIT_SHARE)) });
            }
        }

        for (const { agent, amount } of victims) {
            const { absorbed } = applyDirectDamage(agent, amount, false, source.id);
            if (absorbed > 0) {
                engine.pushEvent('DAMAGE', unitEventPos(agent, engine), {
                    value: -Math.floor(absorbed), color: DAMAGE_TEXT_COLORS.ABSORB, text: 'ABSORB',
                    sourceId: source.id, targetId: agent.id
                });
            }
            engine.pushEvent('DAMAGE', unitEventPos(agent, engine), {
                value: -amount, color: DAMAGE_TEXT_COLORS.RECOIL, text: FORCED_MOVE.IMPACT_TEXT,
                sourceId: source.id, targetId: agent.id
            });
            engine.pushEvent('HIT_FX', unitEventPos(agent, engine), {
                value: amount, text: FORCED_MOVE.IMPACT_FX, sourceId: source.id, targetId: agent.id
            });
            engine.log(source, 'CC', FORCED_MOVE.IMPACT_TEXT, agent.id, `${agent.id} 撞擊${block.reason} 受到 ${amount} 傷害`);
            if (agent.hp <= 0) {
                engine.agentManager.handleDeadState(agent, engine, FORCED_MOVE.IMPACT_TEXT);
            } else {
                triggerHitFlash(agent, COMBAT_PARAM.HIT_FLASH_DURATION);
            }
        }
        engine.bus.emit('CAMERA_IMPACT', { kind: 'KNOCKBACK', intensity: FORCED_MOVE.IMPACT_SHAKE });
    },

    dispelEffects(target: Agent, polarity: 'BUFF' | 'DEBUFF'): number {
        let removedKindMask = 0;
        for (let i = 0; i < EFFECT_KINDS.length; i++) {
            const kind = EFFECT_KINDS[i];
            if (EFFECT_DEFS[kind].polarity === polarity) {
                if (target.effects[kind].remaining > 0) {
                    removedKindMask |= 1 << i;
                    endEffect(target, kind);
                }
                target.effects[kind].remaining = 0;
                target.effects[kind].max = 0;
            }
        }
        return removedKindMask;
    }
};
