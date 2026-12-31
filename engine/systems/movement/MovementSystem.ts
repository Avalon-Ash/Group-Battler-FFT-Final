// ╔══════════════════════════════════════════════════════════╗
// ║  MovementSystem — 單位移動路徑執行                      ║
// ║  職責：路徑排程（沿用／換路／堵住）、脫困強制步、        ║
// ║        背水一戰向心牽引。逐 tick 推進與座標插值在        ║
// ║        MotionEngine，同格排解在 StackingResolver。       ║
// ╚══════════════════════════════════════════════════════════╝
import { BT_RULES, COMBAT_PARAM, MOVEMENT_RULES, GRID_OVERLAY, PATH_RULES } from '../../../constants';

import { Agent } from "../../core/Agent";
import { HexUtils } from "../../utils";
import { Hex, NodeState, SpatialProvider, Skill, LogProvider } from "../../../types";
import { Pathfinder } from "../../ai/Pathfinder";
import { isGroundMeleeRange, isMeleeAttackCell } from "../../ai/MeleeAttack";
import { TargetingSystem } from "../../ai/TargetingSystem";
import { MotionEngine } from "./MotionEngine";
import { holdPosition, stopMovement } from "./MotionCommands";
import { PhysicsEngine } from "../../physics/PhysicsEngine";
import { VisualMath } from "../../math/VisualMath";
import { StackingResolver } from "./StackingResolver";
import type { GameEngine } from "../../game";
import { getHazardSpeedMult } from "../HazardSystem";
import { slowSpeedMult } from "../../core/Effects";
import { hexEventPos } from "../../events/EventPos";
import { sameSide } from '../../core/Allegiance';
import { hazardTolerable } from '../../ai/HazardRisk';

export class MovementSystem {
    public pathfinder: Pathfinder;
    public targeting: TargetingSystem;
    private stackingResolver: StackingResolver;

    constructor() {
        this.pathfinder = new Pathfinder();
        this.targeting = new TargetingSystem();
        this.stackingResolver = new StackingResolver();
    }

    public getEffectiveRange(a: Hex & { jump?: number }, targetQ: number, targetR: number, baseRange: number, spatial: SpatialProvider): number {
        return this.targeting.getEffectiveRange(a, targetQ, targetR, baseRange, spatial);
    }

    public updateTarget(a: Agent, spatial: SpatialProvider) {
        this.targeting.updateTarget(a, spatial);
    }

    public calculateOptimalTarget(source: Agent, skill: Skill, spatial: SpatialProvider) {
        return this.targeting.calculateOptimalTarget(source, skill, spatial);
    }

    public updateMovement(a: Agent, dt: number, spatial: SpatialProvider & Pick<GameEngine, 'state'>) {
        // 敵方危害與 SLOW 狀態的減速每 tick 重算（不寫進 Agent），取較慢的那個；moveSpeedMult 只代表 AI 要求的速度，由本檔寫入
        const hazardSpeedMult = getHazardSpeedMult(a, spatial.state.spatialHazards, spatial.getMapConfig());
        MotionEngine.updateMovement(a, dt, spatial, Math.min(hazardSpeedMult, slowSpeedMult(a)));
    }

    /** 現在逃跑的實際速度（格／秒）：敵方危害與 SLOW 會把 AI 要求的倍率壓低，重力場裡只剩三成。 */
    public escapeSpeed(a: Agent, spatial: SpatialProvider & Pick<GameEngine, 'state'>): number {
        const external = Math.min(getHazardSpeedMult(a, spatial.state.spatialHazards, spatial.getMapConfig()), slowSpeedMult(a));
        return a.moveSpeed * Math.min(BT_RULES.ESCAPE_SPEED_MULTIPLIER, external);
    }

    /** 格子上有別人站著不動（對方也在走就不算擋：走到時多半已經空了）。 */
    private isBlockedByStandingUnit(a: Agent, hex: Hex, spatial: SpatialProvider): boolean {
        const occ = spatial.getAgentHash(HexUtils.hash(hex.q, hex.r));
        return !!occ && occ !== a && occ.hp > 0 && !occ.isMoving;
    }

    /** 路徑的終點對 (target, range) 還算到位（遠程：終點在射程內就不必因目標動了一點而重算）。 */
    private isRangedGoalStillValid(goal: Hex, targetHex: Hex, range: number, spatial: SpatialProvider): boolean {
        if (range === 0) return goal.q === targetHex.q && goal.r === targetHex.r;
        return HexUtils.dist(goal, targetHex) <= this.targeting.getEffectiveRange(goal, targetHex.q, targetHex.r, range, spatial);
    }

    /** 解除尋路節流（ADR 0026：玩家新指令立即換路，不受 REPATH_MIN_S 限制；nextRepathAt 唯一寫入者）。 */
    public allowImmediateRepath(a: Agent): void {
        a.nextRepathAt = 0;
    }

    /**
     * 換上新路徑。走到半格、下一格又變了：從現在的位置走向新的下一格（不沿用舊進度，否則位置會瞬間跳到新的那條邊上；
     * 2026-12-16 量到玩家反向移動中位數跳 52 px）。進度設成「還差幾步長」，速度不變，離得遠就是負的。
     * 只給玩家操控的單位：AI 換路幾乎都在剛起步時（同一天量 12 局 42 次，最多 2.2 px），不動它，AI 對戰與固定回放逐位元不變。
     */
    private takePath(a: Agent, path: Hex[], spatial: SpatialProvider): void {
        const next = path[0];
        const prev = a.path[0];
        const isPlayer = a.controller === 'PLAYER';
        const cfg = spatial.getMapConfig();
        const heightAt = (q: number, r: number) => spatial.getTerrainHeight(q, r);
        const groundBefore = isPlayer ? VisualMath.getUnitGroundHeight(a, heightAt, cfg) : 0;
        // 玩家單位停在格子之間（或還在漂回格心）時起步，也從現在的位置出發
        const fromHere = isPlayer && (!a.isMoving || !prev || prev.q !== next.q || prev.r !== next.r);
        if (fromHere) {
            const c = HexUtils.toPx(a.q, a.r, cfg), n = HexUtils.toPx(next.q, next.r, cfg);
            a.stepFrom = { x: a.px, y: a.py };
            a.moveProgress = 1 - Math.hypot(n.x - a.px, n.y - a.py) / Math.hypot(n.x - c.x, n.y - c.y);
        } else if (!a.isMoving) {
            a.moveProgress = 0;
            a.stepFrom = null;
        }
        a.isMoving = true;
        a.path = path;
        a.trajectory = path;
        if (fromHere) PhysicsEngine.absorbGroundShift(a, groundBefore - VisualMath.getUnitGroundHeight(a, heightAt, cfg));
    }

    /** 脫困：朝鄰格走一步，不檢查爬升（只有 UNSTICK 用；一般移動一律走尋路）。 */
    public forceStep(a: Agent, cell: Hex): void {
        a.path = [cell];
        a.trajectory = a.path;
        a.isMoving = true;
        a.moveProgress = 0;
        a.stepFrom = null;
        a.moveSpeedMult = 1.0;
    }

    /** 格子上有「別人」的活單位（自己不算）。 */
    private isOccupiedByOther(a: Agent, hex: Hex, spatial: SpatialProvider): boolean {
        const occ = spatial.getAgentHash(HexUtils.hash(hex.q, hex.r));
        return !!occ && occ !== a && occ.hp > 0;
    }

    /**
     * 目前路徑的終點是否仍是可用的攻擊格（近戰沿用快取路徑的判準）：
     * 對目標現在的位置仍是同層合法攻擊格、沒被別人佔住，且路徑的下一格也沒被佔住。
     * 目標沒動、或只動了一格但這格仍合法時不重算；失效才重新挑格。
     */
    private isAttackCellStillValid(a: Agent, goal: Hex, targetHex: Hex, range: number, spatial: SpatialProvider): boolean {
        if (!isMeleeAttackCell(this.targeting, goal, targetHex.q, targetHex.r, range, spatial, a.jump)) return false;
        if (this.isOccupiedByOther(a, goal, spatial)) return false;
        return !this.isBlockedByStandingUnit(a, a.path[0], spatial);
    }

    public moveAgentToHex(a: Agent, targetHex: Hex, r: number, spatial: SpatialProvider, speedMult: number = 1.0, isEscaping: boolean = false): NodeState {
        const effRange = this.targeting.getEffectiveRange(a, targetHex.q, targetHex.r, r, spatial);
        const distToTarget = HexUtils.dist(a, targetHex);

        // 1. 如果已經在射程內，停止移動並返回成功 (使用與 AI 相同的容差)
        if (distToTarget <= effRange + COMBAT_PARAM.RANGE_TOLERANCE) {
            if (a.isMoving) holdPosition(a, spatial);
            return NodeState.SUCCESS;
        }

        // 2. 如果正在移動，檢查目的地是否需要更新
        if (a.isMoving && a.path.length > 0) {
            const currentGoal = a.path[a.path.length - 1];
            // 如果目標點沒變，繼續執行當前移動
            // 地面近戰的路徑終點是「攻擊格」而非目標本人：改看該格是否仍是合法攻擊格
            const goalUnchanged = isGroundMeleeRange(a, r)
                ? this.isAttackCellStillValid(a, currentGoal, targetHex, r, spatial)
                : this.isRangedGoalStillValid(currentGoal, targetHex, r, spatial);
            // 目的地變了也不要每次決策都重算：路徑還能走就先走，隔一小段時間才換路
            const mayKeepPath = goalUnchanged ||
                (!isEscaping && spatial.battleTime < a.nextRepathAt && !this.isBlockedByStandingUnit(a, a.path[0], spatial));
            if (mayKeepPath) {
                // [FIX] 深度檢測：檢查快取的路徑是否因為網格消失或變成警告區域而斷裂
                let pathValid = true;
                for (const hex of a.path) {
                    const hexKey = HexUtils.key(hex);
                    // 扛得住的敵方危害不讓路徑作廢（HazardRisk，ADR 0023 第二階段）
                    const intolerable = !hazardTolerable(a, spatial.getSpatialHazardsAt(hex.q, hex.r));
                    if (!spatial.isValid(hex.q, hex.r) || (!isEscaping && (spatial.isCollapsingSoon(hexKey) || intolerable))) {
                        pathValid = false;
                        break;
                    }
                }
                
                if (pathValid) {
                    a.moveSpeedMult = speedMult;
                    return NodeState.RUNNING;
                }
                // 如果路徑斷裂，放棄當前路徑，重新計算
            }
        }

        // 3. 尋找新路徑
        a.nextRepathAt = spatial.battleTime + PATH_RULES.REPATH_MIN_S;
        let path = this.pathfinder.findPath(a, targetHex.q, targetHex.r, r, false, spatial, this.targeting, isEscaping);
        if (path.length === 0 && distToTarget > effRange) {
            // 如果被單位堵住，嘗試無視單位尋路（擠過去）
            path = this.pathfinder.findPath(a, targetHex.q, targetHex.r, r, true, spatial, this.targeting, isEscaping);
        }

        if (path.length > 0) {
            const next = path[0];
            // 檢查下一格是否被地形完全阻擋
            if (spatial.isBlocked(next.q, next.r, a.id, a.movementType) || !spatial.isValid(next.q, next.r)) {
                let isBlockedByAlly = false;
                let isBlockedByObstacle = false;
                
                if (!spatial.isValid(next.q, next.r) || spatial.hasObstacleHash(HexUtils.hash(next.q, next.r))) {
                    isBlockedByObstacle = true;
                }
                
                // 1. 檢查是否被友軍實體擋住
                const occupant = spatial.getAgentHash(HexUtils.hash(next.q, next.r));
                if (occupant && occupant.hp > 0 && !occupant.banished && !occupant.outOfBounds && sameSide(occupant, a)) {
                    isBlockedByAlly = true;
                }
                
                // 2. 檢查是否被友軍的移動意圖 (Reservation) 擋住
                if (!isBlockedByAlly && !isBlockedByObstacle) {
                    const agents = spatial.getAgents();
                    for (const other of agents) {
                        if (other.id !== a.id && other.hp > 0 && other.isMoving && other.path.length > 0) {
                            const dest = other.path[0];
                            if (dest.q === next.q && dest.r === next.r && sameSide(other, a)) {
                                isBlockedByAlly = true;
                                break;
                            }
                        }
                    }
                }

                // [FIX] 如果是逃生狀態，不惜撞開敵人也要過去
                const canTrySqueeze = isBlockedByAlly || (isEscaping && !isBlockedByObstacle && occupant != null);

                if (canTrySqueeze) {
                    a.stuckTicks++;
                    if (a.stuckTicks > MOVEMENT_RULES.MAX_STUCK_TICKS) { // stuckTicks 每呼叫本函式一次加一（多半是一次 AI 決策），換算成秒數隨決策間隔而變
                        // [FIX] 卡住太久，放棄當前路徑，讓 AI 重新思考 (可能觸發背水一戰或重新尋路)
                        stopMovement(a);
                        a.stuckTicks = 0;
                        return NodeState.FAILURE;
                    }
                    
                    // [FIX] Must update path even if squeezing so MotionEngine can advance progress
                    this.takePath(a, path, spatial);
                    a.moveSpeedMult = speedMult;
                    
                    // 保持 RUNNING 狀態，嘗試擠過去
                    return NodeState.RUNNING;
                }
                
                a.stuckTicks = 0;
                // [FIX] 如果被敵人或地形擋住，回傳 FAILURE 讓 AI 觸發其他邏輯 (例如背水一戰或攻擊)
                stopMovement(a);
                return NodeState.FAILURE;
            }

            a.stuckTicks = 0;
            // 更新路徑，保留移動狀態
            this.takePath(a, path, spatial);
            a.moveSpeedMult = speedMult;
            return NodeState.RUNNING;
        }

        // [FIX] 如果找不到路徑，必須清除舊路徑，防止 AI 繼續走向已經消失的網格
        stopMovement(a);
        return NodeState.FAILURE;
    }

    public resolveStacking(spatial: SpatialProvider, logger: LogProvider) {
        this.stackingResolver.resolve(spatial, logger);
    }

    /**
     * [PROMPT] 向心牽引：施加瞬時向心脈衝，將外圍實體強制拖拽入中心網格
     */
    public applyLastStandPull(dt: number, engine: GameEngine) {
        if (!engine.state.isLastStand || !engine.state.finalHex) return;

        const targetHex = engine.state.finalHex;
        const targetPx = HexUtils.toPx(targetHex.q, targetHex.r, engine.mapConfig);

        for (const a of engine.agents) {
            if (a.hp <= 0 || a.banished || a.outOfBounds) continue;
            
            const distSq = (a.px - targetPx.x) ** 2 + (a.py - targetPx.y) ** 2;
            const arrivalThreshold = MOVEMENT_RULES.LAST_STAND_ARRIVAL_RADIUS; // Within 15px is "landed"

            // If already on the target hex or extremely close
            if ((a.q === targetHex.q && a.r === targetHex.r) || distSq < arrivalThreshold ** 2) {
                 // 1. One-time Ground EMP Shockwave on arrival
                 if (!a.hasLandedLastStand) {
                     a.hasLandedLastStand = true;
                     engine.events.push({
                         type: 'GROUND_IMPACT',
                         pos: hexEventPos(targetHex.q, targetHex.r, engine),
                         text: 'LOCKED',
                         color: GRID_OVERLAY.LAST_STAND.FILL, // Purple EMP
                     });
                 }

                 // Soft center pull to prevent units from hanging on the edges of the final hex
                 const dx = targetPx.x - a.px;
                 const dy = targetPx.y - a.py;
                 a.physics.vx += dx * dt * MOVEMENT_RULES.LAST_STAND_NEAR_PULL_GAIN;
                 a.physics.vy += dy * dt * MOVEMENT_RULES.LAST_STAND_NEAR_PULL_GAIN;
                 continue;
            }

            a.hasLandedLastStand = false;
        }
    }
}
