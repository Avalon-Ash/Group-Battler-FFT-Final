
import { Agent, GameEngine } from "../game";
import { MovementType } from "../../types";
import { HexUtils } from "../utils";
import { VisualMath } from "../math/VisualMath";
import { PHYSICS, DAMAGE_TEXT_COLORS } from "../../constants";
import { applyDirectDamage, applyLethal } from "../systems/combat/DirectDamage";
import { triggerHitFlash } from "../core/ViewCommands";
import { random } from "../math/rng";
import { unitEventPos } from "../events/EventPos";

/** 縮圈墜落的初速占「安全落地速度」的比例（向下）。 */
const VOID_FALL_START_SPEED_FACTOR = 0.6;

/** 物理子步上限（秒，約 60 fps）：高倍速時仍維持積分穩定。 */
const MAX_SUBSTEP = 0.016;

/**
 * [OWNER] Agent.physics 的位置與積分（z／vz 的直接改寫只在這裡）。
 * 其他模組只能：① 對速度／偏移做 +=／-=（衝量、牽引、瞬移補償），② 呼叫下列寫入 API。
 */
/** 沒在走的單位該站的位置：格心；玩家單位停在格子之間時是停下的地方（MotionCommands.holdPosition），被推到別格就失效。 */
function restingPoint(a: Agent, cfg: GameEngine['mapConfig']): { x: number; y: number } {
    if (a.stepFrom && a.controller === 'PLAYER') {
        const h = HexUtils.fromPx(a.stepFrom.x, a.stepFrom.y, cfg);
        if (h.q === a.q && h.r === a.r) return a.stepFrom;
    }
    return HexUtils.toPx(a.q, a.r, cfg);
}

export class PhysicsEngine {
    /** 失去地面而墜落（縮圈）：從地面高度起往下掉，之後由積分與虛空判定處理。 */
    public static startVoidFall(agent: Agent) {
        agent.physics.z = 0;
        agent.physics.vz = -(PHYSICS.SAFE_FALL_VELOCITY * VOID_FALL_START_SPEED_FACTOR);
    }

    /** 換格造成腳下地面高度改變時，由 physics.z 吸收差值，讓腳底世界高度連續（呼叫端是 MapSystem.updateAgentPosition）。 */
    public static absorbGroundShift(agent: Agent, deltaH: number) {
        agent.physics.z += deltaH;
    }

    /** 起跳（突進的拋物線）：向上速度提到 minVz；本來就更快則不動。呼叫端是 MotionCommands.dashTo。 */
    public static raiseVerticalVelocity(agent: Agent, minVz: number) {
        if (minVz > agent.physics.vz) agent.physics.vz = minVz;
    }

    public static applyImpulse(target: Agent, origin: {x: number, y: number}, force: number, randomness: number = 0) {
        const dx = target.px - origin.x;
        const dy = target.py - origin.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        const effectiveForce = Math.min(PHYSICS.TERMINAL_VELOCITY_IMPULSE, Math.max(PHYSICS.MIN_IMPULSE, force));
        let vx = 0, vy = 0;
        if (len <= PHYSICS.IMPULSE_RANDOM_DIRECTION_DISTANCE) {
            const ang = random() * Math.PI * 2;
            vx = Math.cos(ang) * effectiveForce;
            vy = Math.sin(ang) * effectiveForce;
        } else {
            vx = (dx / len) * effectiveForce;
            vy = (dy / len) * effectiveForce;
        }
        target.physics.vx += vx;
        target.physics.vy += vy;
        
        target.physics.vAngle += (random() - 0.5) * 10.0; 
        
        if (randomness > 0) target.physics.vAngle += (random() - 0.5) * randomness;
    }

    public update(a: Agent, dt: number, engine: GameEngine) {
        if (a.fullyDead || a.outOfBounds || (a.banished && engine.isValid(a.q, a.r))) return;
        
        // Sub-step physics to guarantee stability at high time scales
        let remainingDt = dt;
        
        while (remainingDt > 0) {
            const stepDt = Math.min(remainingDt, MAX_SUBSTEP);
            remainingDt -= stepDt;
            this.stepPhysics(a, stepDt, engine);
        }
    }

    private stepPhysics(a: Agent, dt: number, engine: GameEngine) {
        if (a.hp <= 0) {
            const isGroundValid = engine.isValid(a.q, a.r);
            if (isGroundValid) return; // [SSOT] Dead units on valid ground: all physics frozen

            // [SSOT] Dead units that lost ground: allow vertical falling only
            a.physics.vz -= PHYSICS.GRAVITY * dt;
            a.physics.z += a.physics.vz * dt;

            if (a.physics.z < PHYSICS.VOID_DESPAWN_Z) {
                a.outOfBounds = true; // agentManager.updateDeathState 會在同一 tick 回收（fullyDead 唯一寫入者）
            }
            return;
        }

        // 以下只有活著的單位會走到（死者在上面已返回）
        const stiffness = PHYSICS.STIFFNESS_ALIVE * PHYSICS.STIFFNESS_FACTOR;
        const damping = PHYSICS.DAMPING_ALIVE * PHYSICS.DAMPING_FACTOR; 
        
        const fx = -stiffness * a.physics.x;
        const fy = -stiffness * a.physics.y;
        const fRot = -stiffness * a.physics.angle * PHYSICS.ROTATION_STIFFNESS_FACTOR; 

        // Analytical damping to prevent instability at high dt
        const dampFactor = Math.exp(-damping * dt);
        a.physics.vx *= dampFactor;
        a.physics.vy *= dampFactor;
        a.physics.vAngle *= dampFactor;

        a.physics.vx += fx * dt;
        a.physics.vy += fy * dt;
        a.physics.vAngle += fRot * dt;

        const isAirborne = a.physics.z > 0;
        const isFlying = a.movementType === MovementType.FLYING;
        // 模擬層讀狀態計時器而非視覺欄位（FROZEN 必伴隨 effects.STUN）。
        const isDisabled = a.effects.STUN.remaining > 0 || a.effects.POLYMORPH.remaining > 0;

        // Check if standing on valid ground
        const isGroundValid = engine.isValid(a.q, a.r);

        if (!isGroundValid) {
            // Free fall logic for everyone if ground is gone
            a.effects.STUN.remaining = Math.max(a.effects.STUN.remaining, PHYSICS.VOID_STUN_REFRESH); // Force out of control
            a.physics.vz -= PHYSICS.GRAVITY * dt;
        } else if (isFlying && !isDisabled) {
            const hoverHeight = PHYSICS.FLYING_HOVER_HEIGHT, hoverFreq = PHYSICS.FLYING_HOVER_FREQUENCY; 
            const targetZ = hoverHeight + Math.sin(engine.battleTime * hoverFreq) * PHYSICS.FLYING_HOVER_AMPLITUDE;
            const dz = targetZ - a.physics.z;
            a.physics.vz += dz * PHYSICS.FLYING_HOVER_GAIN * dt;
            a.physics.vz *= PHYSICS.FLYING_VERTICAL_DRAG;
        } else if (isAirborne || a.physics.z > PHYSICS.AIRBORNE_HEIGHT_THRESHOLD || a.physics.vz > 0) {
            a.physics.vz -= PHYSICS.GRAVITY * dt;
        }

        const shouldTrackGroundShift = isGroundValid && engine.mapConfig && (a.physics.x !== 0 || a.physics.y !== 0 || a.physics.vx !== 0 || a.physics.vy !== 0);
        const gBefore = shouldTrackGroundShift
            ? VisualMath.getUnitGroundHeight(a, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig)
            : 0;

        a.physics.x += a.physics.vx * dt;
        a.physics.y += a.physics.vy * dt;

        if (shouldTrackGroundShift) {
            const gAfter = VisualMath.getUnitGroundHeight(a, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig);
            if (gAfter < gBefore) {
                // 視覺腳點跨出較高格：高差轉入 physics.z 自然落下，腳底世界高度連續。
                // 這是地形落差的視覺過渡、不是墜落（ForcedMove：向下任意高度皆可、不受傷）：
                // 吸收量以「落地速度不超過 SAFE_FALL_VELOCITY」為上限（含一個子步的離散誤差），超出部分照舊直接落下。
                const vSafe = PHYSICS.SAFE_FALL_VELOCITY - PHYSICS.GRAVITY * MAX_SUBSTEP;
                const zAllowed = (vSafe * vSafe - a.physics.vz * a.physics.vz) / (2 * PHYSICS.GRAVITY);
                a.physics.z += Math.min(gBefore - gAfter, Math.max(0, zAllowed - Math.max(0, a.physics.z)));
            }
        }

        a.physics.z += a.physics.vz * dt;
        a.physics.angle += a.physics.vAngle * dt;

        // Note: Trail Logic moved to PhysicsSystem.ts to centralize history management

        if (a.physics.z < PHYSICS.VOID_DESPAWN_Z) {
            // 活著掉進虛空：當場判死（死者的墜落在上面處理）
            if (!a.outOfBounds) {
                applyLethal(a);
                engine.agentManager.handleDeadState(a, engine, '墜落', 'RING_OUT');
                a.outOfBounds = true; // Remove from battlefield rendering and logic; fullyDead 由 updateDeathState 回收
            }
        } else if (isGroundValid && a.physics.z < 0 && a.physics.vz <= 0) {
            if (a.physics.vz < 0) {
                a.physics.z = 0;
                if (a.physics.vz < -PHYSICS.SAFE_FALL_VELOCITY) {
                    const impactSpeed = Math.abs(a.physics.vz);
                    const velocityOverhead = impactSpeed - PHYSICS.SAFE_FALL_VELOCITY;
                    const scaling = PHYSICS.FATAL_FALL_VELOCITY - PHYSICS.SAFE_FALL_VELOCITY;
                    const pct = Math.min(1.0, velocityOverhead / scaling);
                    const rawDmg = Math.floor(a.maxHp * pct) + PHYSICS.FALL_DAMAGE_MIN;
                    applyDirectDamage(a, rawDmg, true); // 墜落為真實傷害（無視護盾）
                    engine.events.push({ type: 'DAMAGE', pos: unitEventPos(a, engine), value: -rawDmg, color: DAMAGE_TEXT_COLORS.RECOIL, text: "墜落" });
                    engine.log(a, 'HAZARD', '墜落', '地面', `受到墜落傷害 ${rawDmg}`);
                    
                    engine.bus.emit('CAMERA_IMPACT', { kind: 'FALL', intensity: pct * 0.5, targetId: a.id });

                    if (a.hp <= 0) {
                        engine.agentManager.handleDeadState(a, engine);
                    } else {
                        // SSOT: Set visual timer instead of imperative setAnim
                        triggerHitFlash(a, PHYSICS.FALL_HIT_FLASH_DURATION);
                    }
                    a.physics.vz = -a.physics.vz * PHYSICS.FALL_BOUNCE_FACTOR;
                    a.physics.vx *= 0.5; a.physics.vy *= 0.5; a.physics.vAngle *= 0.5;
                } else {
                    a.physics.vz = 0;
                }
            } else {
                a.physics.z *= dampFactor;
                if (a.physics.z > PHYSICS.GROUND_SNAP_Z) a.physics.z = 0;
            }
        }

        if (!a.isMoving) {
            const targetPos = restingPoint(a, engine.mapConfig);
            const dx = targetPos.x - a.px, dy = targetPos.y - a.py;
            const distSq = dx*dx + dy*dy;
            const speedSq = a.physics.vx * a.physics.vx + a.physics.vy * a.physics.vy;
            
            if (speedSq < PHYSICS.DRIFT_MAX_SPEED_SQ) {
                if (distSq > 0.5) {
                    const driftSpeed = Math.min(1.0, PHYSICS.DRIFT_SPEED * dt); 
                    a.px += dx * driftSpeed; a.py += dy * driftSpeed;
                    if (distSq < 2) { a.px = targetPos.x; a.py = targetPos.y; }
                } else {
                    a.px = targetPos.x; a.py = targetPos.y;
                }
            }
        }
    }
}
