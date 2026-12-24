/**
 * unitAnim — 單位現在做哪個動作、面向哪一邊（純函式，SSOT）
 * -----------------------------------------------------------------------------
 *  - 動作只由 selectUnitAnim 判定，優先序：死亡 > 前搖 > 放出去之後的跟隨 > 受擊 > 移動(walk) > idle；
 *    普攻用 attack，其他招用 cast，沒有 cast 動作的職業都用 attack。兩次出手之間站著，不空揮（ADR 0070）
 *  - 面向：依 agent.facing（+1 右、-1 左）與垂直相對方向選 SE/SW/NE/NW；
 *    垂直方向有滯後（Hysteresis），目標位置微動時不會來回翻
 *  - idle / walk 的相位依 agent.id 偏移，避免整隊同步（getAgentPhaseOffset）
 *  - 讀它的是 3D 模型（engine/render3d/scene/units）
 */

/** 選動作與面向的參數 */
const ANIM_SELECT = {
    /** 方向遲滯距離（px） */
    DIRECTION_THRESHOLD_PX: 6,
    /** 受擊選格計時門檻（秒） */
    HIT_THRESHOLD_S: 0.05,
    /** 冰凍時停在被推開那個動作的幾成：腳張開、手甩出去，冰裡看得出是動到一半 */
    FROZEN_AT: 0.4,
} as const;

import { Agent } from '../../../engine/core/Agent';
import { AnimState, ActionState, Role } from '../../../types';
import { UNIT_BODY } from '../../../constants';
import type { SwingView } from '../../../engine/presentation/vfx/UnitBeats';
import { windupProgress } from './swing';

export type UnitDirection = 'SE' | 'SW' | 'NE' | 'NW';

export interface SpriteDirectionState {
    readonly dir: UnitDirection;
    readonly prevDir: UnitDirection;
    readonly lastSwitchTime: number;
}

// 避免 Agent 污染之外部方向狀態暫存（WeakMap 自動 GC）
interface DirState {
    dir: UnitDirection;
    prevDir: UnitDirection;
    lastSwitchTime: number;
}
const agentDirMap = new WeakMap<Agent, DirState>();

/** 讀取 selectUnitDirection 記下的面向狀態（含舊面向與上次換向時刻，供 3D 轉向平滑導出用） */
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
export function selectUnitDirection(
    agent: Agent,
    currentTime: number = 0,
    hysteresisThresholdPx: number = ANIM_SELECT.DIRECTION_THRESHOLD_PX
): UnitDirection {
    const isFacingEast = agent.facing > 0;
    let wantsNorth = false;

    // 垂直方向只在存活時由目標／路徑推導；單位一死就鎖定在死亡前最後的方向（死亡動畫期間不再重新推導）。
    // 否則屍體仍掛著還活著的 target，目標一移動，屍體就在 NE/SE（NW/SW）之間來回翻面。
    const isDying = agent.hp <= 0 || agent.fullyDead || agent.deathTimer > 0;
    if (isDying) {
        const held = agentDirMap.get(agent);
        if (held) return held.dir;
        const dir: UnitDirection = isFacingEast ? 'SE' : 'SW';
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
    const desiredDir: UnitDirection = isFacingEast
        ? (wantsNorth ? 'NE' : 'SE')
        : (wantsNorth ? 'NW' : 'SW');

    const state = agentDirMap.get(agent);
    if (!state) {
        agentDirMap.set(agent, { dir: desiredDir, prevDir: desiredDir, lastSwitchTime: currentTime });
        return desiredDir;
    }

    const hysteresisSec = UNIT_BODY.facingHysteresisMs / 1000;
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
export type UnitAnimName = 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'death' | 'stun' | 'pushed' | 'pulled' | 'root' | 'flee';

export interface UnitAnimSelection {
    anim: UnitAnimName;
    /**
     * 播到 clip 的幾成 0～1：受擊、攻擊、施法（快慢在 swing.ts）。
     * 沒有的是 null：循環動作（idle、walk）與死亡（進度讀 deathMotion 的 computeDeathFade）。
     */
    progress: number | null;
    /** 已經放出去，在跟隨與收刀（和下一次的前搖是同一個 clip，換過去要過渡） */
    released: boolean;
}

/** 表現層記著的反應（engine/presentation/vfx/UnitBeats）；沒有就是 null */
export interface UnitBeatInput {
    swing: SwingView | null;
    /** 受擊動作播到幾成 */
    hurt: number | null;
    /** 被推被拉：失衡的動作播到幾成；ahead＝往自己面對的方向去（被拉過去） */
    shove: { progress: number; ahead: boolean } | null;
}

function writeAnim(out: UnitAnimSelection | undefined, anim: UnitAnimName, progress: number | null, released = false): UnitAnimSelection {
    const result = out ?? { anim, progress, released };
    result.anim = anim; result.progress = progress; result.released = released;
    return result;
}

/**
 * selectUnitAnim — 單位這一刻在做哪個動作（唯一的判定）
 * 優先序：死亡 > 冰凍 > 失衡（被推被拉）> 恐懼 > 暈眩 > 前搖 > 跟隨 > 受擊 > 移動 > 待機（定身時是掙扎）。只讀 Agent 與 beats，不看時間，沒有副作用。
 * 出手中被打、被推都不換動作（模擬沒有打斷它），身體的後仰另外疊上去（UnitPose）。
 * 定身的人照樣能打、能放招，所以只換待機（ADR 0071）。
 * @param hasCastAnim 有沒有 cast 專屬動作（沒有就退回 attack）；省略時照職業（MAGE、SUPPORT 有）
 */
export function selectUnitAnim(agent: Agent, hasCastAnim?: boolean, out?: UnitAnimSelection, beats?: UnitBeatInput): UnitAnimSelection {
    // 自動判斷職業是否原生支援 cast（MAGE 與 SUPPORT 原生支援）
    const supportsCast = hasCastAnim !== undefined
        ? hasCastAnim
        : (agent.role === Role.MAGE || agent.role === Role.SUPPORT);

    // 優先序 1：死亡
    const isDead = agent.hp <= 0 || agent.animState === AnimState.DEAD || agent.fullyDead || agent.deathTimer > 0;
    if (isDead) return writeAnim(out, 'death', null);

    const animOf = (tag: string | undefined): UnitAnimName => supportsCast && tag !== 'BASIC' ? 'cast' : 'attack';

    const skill = agent.castingSkillIdx !== -1 ? agent.skills[agent.castingSkillIdx] : null;
    const isMoving = agent.animState === AnimState.MOVE ||
                     agent.isMoving ||
                     agent.actionState === ActionState.WALKING ||
                     agent.actionState === ActionState.EVADING;

    // 優先序 2：被控住。冰凍與時停定在失衡的那一格，連呼吸都停
    const { visualStatus } = agent.view;
    if (visualStatus === 'FROZEN' || visualStatus === 'STASIS') return writeAnim(out, 'pushed', ANIM_SELECT.FROZEN_AT);
    if (beats?.shove && !skill) return writeAnim(out, beats.shove.ahead ? 'pulled' : 'pushed', beats.shove.progress);
    if (agent.effects.FEAR.remaining > 0) return writeAnim(out, isMoving ? 'flee' : 'stun', null);
    // 只看計時：aiState 的 CC_INTERRUPTED 在控場結束後還會留著，人已經在出招了
    if (agent.effects.STUN.remaining > 0) return writeAnim(out, 'stun', null);

    // 優先序 3：前搖。actionState 停在 CASTING 但沒有在放招（等冷卻）不算
    if (skill) {
        const total = Math.max(skill.cast, agent.castTimer);
        return writeAnim(out, animOf(skill.tag), windupProgress(total - agent.castTimer, total));
    }

    // 優先序 4：放出去之後。什麼都不蓋它（被控住除外）；收刀時走路可以接手。挨打只有身體後仰，換成受擊動作會從跨步瞬間站直
    const swing = agent.animState === AnimState.STUN ? null : beats?.swing ?? null;
    if (swing && (!swing.recovering || !isMoving)) return writeAnim(out, animOf(swing.tag), swing.progress, true);

    // 優先序 5：受擊。沒有記到是誰打的（墜落、危險格、撞牆）就照閃白的計時器
    const hurt = beats?.hurt ?? null;
    if (hurt !== null) return writeAnim(out, 'hit', hurt);
    if (agent.view.hitFlashTimer > ANIM_SELECT.HIT_THRESHOLD_S || agent.animState === AnimState.HIT) {
        return writeAnim(out, 'hit', Math.max(0, Math.min(1, 1 - (agent.view.hitFlashTimer / UNIT_BODY.hitFlashDuration))));
    }

    if (isMoving) return writeAnim(out, 'walk', null);

    // 優先序 7：待機
    return writeAnim(out, agent.effects.ROOT.remaining > 0 ? 'root' : 'idle', null);
}
