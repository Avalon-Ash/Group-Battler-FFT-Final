
// ╔══════════════════════════════════════════════════════════╗
// ║  HazardSystem — 地形危害（毒地/火場/冰面）管理           ║
// ║  職責：spatialHazard tick / 傷害觸發 / 送視覺事件        ║
// ║  [ARCH] 本檔不播特效：生成時送 HAZARD_SPAWN 事件，粒子的 ║
// ║         hexKey 在表現層填（EventVFXMapper → VFXPlayer）。║
// ║  [ARCH] 減速不寫 Agent：getHazardSpeedMult 是純函式，     ║
// ║         由 MovementSystem 每 tick 算出再交給 MotionEngine ║
// ║  [ARCH] 週期事件補 HAZARD/kind/source，不偽裝身上 DOT。 ║
// ║  關聯：ZoneSystem（格子陷落時清除此系統資料）             ║
// ╚══════════════════════════════════════════════════════════╝

import { GameEngine, Agent } from "../game";
import { CCManager } from "./combat/CCManager";
import { MovementType, SpatialHazard } from "../../types";
import { HexUtils } from "../utils";
import type { MapConfig } from "../utils";
import { COMBAT_PARAM, HEX_SIZE, DAMAGE_TEXT_COLORS, HAZARD_RULES } from "../../constants";
import { applyDirectDamage } from "./combat/DirectDamage";
import { triggerHitFlash } from "../core/ViewCommands";
import { unitEventPos, hexEventPos } from "../events/EventPos";
import { sameSide } from '../core/Allegiance';

export type HazardRegisterContext = Pick<GameEngine, 'state' | 'getAgentAt' | 'mapConfig' | 'getTerrainHeight' | 'events'>;

/** 單位相對 GRAVITY 場中心的偏移；不在牽引半徑內（或貼著中心）回傳 null。牽引與減速共用這個判定。 */
function gravityOffset(agent: Agent, h: SpatialHazard, mapConfig: MapConfig): { dx: number; dy: number; dist: number } | null {
    if (h.type !== 'GRAVITY' || h.centerQ === undefined || h.centerR === undefined) return null;
    const radius = h.pullRadius || (HEX_SIZE * HAZARD_RULES.DEFAULT_PULL_RADIUS_FACTOR);
    const centerPx = HexUtils.toPx(h.centerQ, h.centerR, mapConfig);
    const dx = centerPx.x - agent.px, dy = centerPx.y - agent.py;
    const dist = Math.sqrt(dx * dx + dy * dy);
    return dist < radius && dist > COMBAT_PARAM.GRAVITY_MIN_DIST ? { dx, dy, dist } : null;
}

/**
 * 敵方危害造成的移動速度倍率（1 = 不減速）：站在 GRAVITY／ICE 格子內，或在 GRAVITY 場的牽引半徑內。
 * 純函式：沒有狀態，離開危害立刻恢復。取最小值（與 AI 要求的速度倍率取 min 由 MotionEngine 做）。
 */
export function getHazardSpeedMult(agent: Agent, hazards: readonly SpatialHazard[], mapConfig: MapConfig): number {
    let mult = 1;
    for (const h of hazards) {
        if (sameSide(h, agent)) continue;
        if (h.cells.some(c => c.q === agent.q && c.r === agent.r)) {
            if (h.type === 'GRAVITY') mult = Math.min(mult, COMBAT_PARAM.GRAVITY_SPEED_REDUCTION);
            else if (h.type === 'ICE') mult = Math.min(mult, COMBAT_PARAM.ICE_SPEED_REDUCTION);
        }
        if (gravityOffset(agent, h, mapConfig)) mult = Math.min(mult, COMBAT_PARAM.GRAVITY_SPEED_REDUCTION);
    }
    return mult;
}

export class HazardSystem {
    
    public registerHazard(hazard: SpatialHazard, engine: HazardRegisterContext) {
        engine.state.spatialHazards.push(hazard);
        
        // [PROACTIVE PUSH] If an agent is standing in any of the new tiles, force immediate AI tick
        hazard.cells.forEach(tile => {
            const victim = engine.getAgentAt(tile.q, tile.r);
            if (victim && victim.hp > 0 && !sameSide(victim, hazard)) {
                victim.forceAiUpdate = true;
            }
        });

        // Trigger decoupled visual spawn event
        hazard.cells.forEach(tile => {
            engine.events.push({
                type: 'HAZARD_SPAWN',
                pos: hexEventPos(tile.q, tile.r, engine),
                sourceId: hazard.sourceId,
                targetId: hazard.id,
                text: `FX_HAZARD_FIELD_${hazard.type}`,
                hazardKind: hazard.type,
                color: hazard.color
            });
        });
    }

    public update(dt: number, engine: GameEngine) {
        const spatialHazards = engine.state.spatialHazards;
        
        // 1. Lifecycle management
        for (let i = spatialHazards.length - 1; i >= 0; i--) {
            const h = spatialHazards[i];
            h.duration -= dt;
            if (h.duration <= 0) {
                spatialHazards.splice(i, 1);
            }
        }

        // 2. Logic Tick (AOE Damage & CC)
        engine.agents.forEach(agent => {
            if (agent.hp <= 0 || agent.banished || agent.outOfBounds) return;
            
            spatialHazards.forEach(h => {
                // Ignore friendly hazards
                if (sameSide(h, agent)) return;

                // Check if agent is inside this spatial hazard
                const isInside = h.cells.some(c => c.q === agent.q && c.r === agent.r);
                if (!isInside) return;

                // Flying units are immune to ground hazards like FIRE/POISON
                if (agent.movementType === MovementType.FLYING && (h.type === 'FIRE' || h.type === 'POISON')) return;

                if (h.onEnter && h.skill && !h.triggeredIds?.has(agent.id)) this.triggerTrap(agent, h, engine);

                // Damage Tick
                if (engine.battleTime >= h.lastTickTime + h.tickInterval) {
                     this.applyHazardEffect(agent, h, engine);
                }
            });
        });

        // 3. Update tick timestamps for all hazards if applicable
        spatialHazards.forEach(h => {
            if (engine.battleTime >= h.lastTickTime + h.tickInterval) {
                h.lastTickTime += h.tickInterval;
            }
        });

        // 4. Global Pulling (GRAVITY)
        this.updateGravityPull(dt, engine);
    }

    private triggerTrap(agent: Agent, hazard: SpatialHazard, engine: GameEngine) {
        hazard.triggeredIds?.add(agent.id);
        const source = engine.agents.find(a => a.id === hazard.sourceId);
        if (!source || !hazard.skill) return;
        for (const a of hazard.onEnter ?? []) {
            CCManager.applyCC(source, agent, hazard.skill, a.status, a.duration, a.force, undefined, engine);
        }
    }

    private applyHazardEffect(agent: Agent, hazard: SpatialHazard, engine: GameEngine) {
        const { absorbed, dealt: dmg } = applyDirectDamage(agent, hazard.power, false, hazard.sourceId || null, 'PERIODIC');

        if (absorbed > 0) {
            engine.events.push({ 
                type: 'DAMAGE', 
                pos: unitEventPos(agent, engine), 
                value: -Math.floor(absorbed), 
                color: DAMAGE_TEXT_COLORS.ABSORB, 
                text: "ABSORB",
                sourceId: hazard.sourceId,
                targetId: agent.id,
                periodicKind: 'HAZARD', hazardKind: hazard.type
            });
        }

        if (dmg > 0 || absorbed === 0) {
            engine.events.push({ 
                type: 'DAMAGE', 
                pos: unitEventPos(agent, engine), 
                value: -Math.floor(dmg > 0 ? dmg : hazard.power),
                color: hazard.color,
                skill: { color: hazard.color, onHit: [{ action: 'STATUS', status: 'DOT' }] },
                sourceId: hazard.sourceId,
                targetId: agent.id,
                periodicKind: 'HAZARD', hazardKind: hazard.type
            });
        }
        
        const source = engine.agents.find(a => a.id === hazard.sourceId) || null;
        engine.log(source, 'HAZARD', '地形傷害', agent.id, `受到 ${Math.floor(dmg)} 傷害 (${hazard.type})`);
        
        if (agent.hp <= 0) {
            engine.agentManager.handleDeadState(agent, engine);
        }

        triggerHitFlash(agent, COMBAT_PARAM.HIT_FLASH_DURATION);
    }

    private updateGravityPull(dt: number, engine: GameEngine) {
        const spatialHazards = engine.state.spatialHazards;
        
        spatialHazards.forEach(h => {
            if (h.type !== 'GRAVITY') return;

            engine.agents.forEach(agent => {
                if (agent.hp <= 0 || agent.banished || agent.outOfBounds || sameSide(agent, h)) return;

                const pull = gravityOffset(agent, h, engine.mapConfig);
                if (pull) {
                    agent.physics.vx += (pull.dx / pull.dist) * COMBAT_PARAM.GRAVITY_PULL_FORCE * dt;
                    agent.physics.vy += (pull.dy / pull.dist) * COMBAT_PARAM.GRAVITY_PULL_FORCE * dt;
                }
            });
        });
    }
}
