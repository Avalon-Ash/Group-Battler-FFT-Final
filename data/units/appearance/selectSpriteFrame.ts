/**
 * selectSpriteFrame — 單位現在做哪個動作、面向哪一邊（純函式，SSOT）
 * -----------------------------------------------------------------------------
 *  - 動作只由 selectUnitAnim 判定，優先序：死亡 > 受擊 > 施法/攻擊 > 移動(walk) > idle；沒有 cast 動作時退回 attack
 *  - 面向：依 agent.facing（+1 右、-1 左）與垂直相對方向選 SE/SW/NE/NW；
 *    垂直方向有滯後（Hysteresis），目標位置微動時不會來回翻
 *  - idle / walk 的相位依 agent.id 偏移，避免整隊同步（getAgentPhaseOffset）
 *  - 讀它的是 3D 模型（engine/render3d/scene/units）
 */

/** 選動作與面向的參數 */
const SPRITE_FRAME_PARAM = {
    /** 方向遲滯距離（px） */
    DIRECTION_THRESHOLD_PX: 6,
    /** 受擊選格計時門檻（秒） */
    HIT_THRESHOLD_S: 0.05,
} as const;

import { Agent } from '../../../engine/core/Agent';
import { AnimState, ActionState, Role } from '../../../types';
import { UNIT_SPRITE } from '../../../constants';
import { getCastProgress } from '../../../engine/renderers/units/utils';

export type SpriteDirection = 'SE' | 'SW' | 'NE' | 'NW';

export interface SpriteDirectionState {
    readonly dir: SpriteDirection;
    readonly prevDir: SpriteDirection;
    readonly lastSwitchTime: number;
}

// 避免 Agent 污染之外部方向狀態暫存（WeakMap 自動 GC）
interface DirState {
    dir: SpriteDirection;
    prevDir: SpriteDirection;
    lastSwitchTime: number;
}
const agentDirMap = new WeakMap<Agent, DirState>();

/** 讀取 selectSpriteDirection 記下的面向狀態（含舊面向與上次換向時刻，供 3D 轉向平滑導出用） */
export function getSpriteDirectionState(agent: Agent): SpriteDirectionState | undefined {
    return agentDirMap.get(agent);
}

/**
 * 依 Agent ID 計算確定性雜湊偏移（0.0 ~ 1.0），用於錯開步頻與呼吸相位
 */
export function getAgentPhaseOffset(agentId: string): number {
    let hash = 0;
    for (let i = 0; i < agentId.length; i++) {
        hash = (hash * 31 + agentId.charCodeAt(i)) & 0xffffffff;
    }
    return Math.abs(hash % 1000) / 1000;
}

/**
 * 依據水平面向與垂直目標/路徑判斷原生四向（SE / SW / NE / NW）
 */
export function selectSpriteDirection(
    agent: Agent,
    currentTime: number = 0,
    hysteresisThresholdPx: number = SPRITE_FRAME_PARAM.DIRECTION_THRESHOLD_PX
): SpriteDirection {
    const isFacingEast = agent.facing > 0;
    let wantsNorth = false;

    // 垂直方向只在存活時由目標／路徑推導；單位一死就鎖定在死亡前最後的方向（死亡動畫期間不再重新推導）。
    // 否則屍體仍掛著還活著的 target，目標一移動，屍體就在 NE/SE（NW/SW）之間來回翻面。
    const isDying = agent.hp <= 0 || agent.fullyDead || agent.deathTimer > 0;
    if (isDying) {
        const held = agentDirMap.get(agent);
        if (held) return held.dir;
        const dir: SpriteDirection = isFacingEast ? 'SE' : 'SW';
        agentDirMap.set(agent, { dir, prevDir: dir, lastSwitchTime: currentTime });
        return dir;
    }

    // 1. 若在移動中，依下一個路徑點之 screen Y 判斷
    if (agent.isMoving && agent.path && agent.path.length > 0) {
        const nextHex = agent.path[0];
        // 平頂六角格中，r 較小通常在畫面上方 (North)
        if (nextHex.r < agent.r) {
            wantsNorth = true;
        } else if (nextHex.r > agent.r) {
            wantsNorth = false;
        }
    } else if (agent.target) {
        // 2. 若有鎖定目標，依目標 py 判斷
        const diffY = agent.target.py - agent.py;
        if (diffY < -hysteresisThresholdPx) {
            wantsNorth = true;
        } else if (diffY > hysteresisThresholdPx) {
            wantsNorth = false;
        }
    }

    // 3. 滯後（Hysteresis）防抖檢驗
    const desiredDir: SpriteDirection = isFacingEast
        ? (wantsNorth ? 'NE' : 'SE')
        : (wantsNorth ? 'NW' : 'SW');

    const state = agentDirMap.get(agent);
    if (!state) {
        agentDirMap.set(agent, { dir: desiredDir, prevDir: desiredDir, lastSwitchTime: currentTime });
        return desiredDir;
    }

    const hysteresisSec = UNIT_SPRITE.facingHysteresisMs / 1000;
    const isHorizontalFlip = (state.dir.endsWith('E') && !desiredDir.endsWith('E')) ||
                             (state.dir.endsWith('W') && !desiredDir.endsWith('W'));

    // 水平轉向立即響應（facing 改變），垂直轉向套用滯後防抖
    if (isHorizontalFlip || (currentTime - state.lastSwitchTime >= hysteresisSec)) {
        if (state.dir !== desiredDir) {
            state.prevDir = state.dir;
            state.dir = desiredDir;
            state.lastSwitchTime = currentTime;
        }
    }

    return state.dir;
}

/** 單位的動作名（3D 模型的 clip 對應在 data/units/appearance/unitModels.ts） */
export type UnitAnimName = 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'death';

export interface UnitAnimSelection {
    anim: UnitAnimName;
    /**
     * 動作自己帶的進度 0～1：受擊（hitFlashTimer）、有計時器的施法與攻擊。
     * 沒有的是 null：循環動作（idle、walk、沒有計時器的 attack）與死亡（進度讀 deathMotion 的 computeDeathFade）。
     */
    progress: number | null;
}

function writeAnim(out: UnitAnimSelection | undefined, anim: UnitAnimName, progress: number | null): UnitAnimSelection {
    const result = out ?? { anim, progress };
    result.anim = anim; result.progress = progress;
    return result;
}

/**
 * selectUnitAnim — 單位這一刻在做哪個動作（唯一的判定）
 * 優先序：死亡 > 受擊 > 施法/攻擊 > 移動 > 待機。只讀 Agent，不看時間，沒有副作用。
 * @param hasCastAnim 有沒有 cast 專屬動作（沒有就退回 attack）；省略時照職業（MAGE、SUPPORT 有）
 */
export function selectUnitAnim(agent: Agent, hasCastAnim?: boolean, out?: UnitAnimSelection): UnitAnimSelection {
    // 自動判斷職業是否原生支援 cast（MAGE 與 SUPPORT 原生支援）
    const supportsCast = hasCastAnim !== undefined
        ? hasCastAnim
        : (agent.role === Role.MAGE || agent.role === Role.SUPPORT);

    // 優先序 1：死亡
    const isDead = agent.hp <= 0 || agent.animState === AnimState.DEAD || agent.fullyDead || agent.deathTimer > 0;
    if (isDead) return writeAnim(out, 'death', null);

    // 優先序 2：受擊（hitFlashTimer 從 hitFlashDuration 倒數至 0）
    const isHit = agent.view.hitFlashTimer > SPRITE_FRAME_PARAM.HIT_THRESHOLD_S || agent.animState === AnimState.HIT;
    if (isHit) {
        return writeAnim(out, 'hit', Math.max(0, Math.min(1, 1 - (agent.view.hitFlashTimer / UNIT_SPRITE.hitFlashDuration))));
    }

    // 優先序 3：施法或攻擊
    const isCasting = agent.castingSkillIdx !== -1 || agent.actionState === ActionState.CASTING;
    const isAttacking = agent.animState === AnimState.ATTACK ||
                        agent.animState === AnimState.CAST_ULT ||
                        agent.actionState === ActionState.ATTACKING;
    if (isCasting || isAttacking) {
        const anim: UnitAnimName = isCasting ? (supportsCast ? 'cast' : 'attack') : 'attack';
        if (agent.castingSkillIdx !== -1) return writeAnim(out, anim, getCastProgress(agent));
        if (agent.castingAnimationTimer > 0) {
            return writeAnim(out, anim, Math.max(0, Math.min(1, 1 - (agent.castTimer / agent.castingAnimationTimer))));
        }
        // 沒有進度計時器：循環播
        return writeAnim(out, anim, null);
    }

    // 優先序 4：移動
    const isMoving = agent.animState === AnimState.MOVE ||
                     agent.isMoving ||
                     agent.actionState === ActionState.WALKING ||
                     agent.actionState === ActionState.EVADING;
    if (isMoving) return writeAnim(out, 'walk', null);

    // 優先序 5：待機
    return writeAnim(out, 'idle', null);
}
