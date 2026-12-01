/**
 * selectSpriteFrame — 單位精靈逐格動畫與原生四向選格純函式 (SSOT)
 * -----------------------------------------------------------------------------
 * 優先序：死亡 > 受擊 > 施法/攻擊 > 移動(walk) > idle
 * 映射規則：
 *  - 死亡/受擊/攻擊/施法：以時間/進度映射至 0..frames-1
 *  - 死亡播完停在最後一格 (frames - 1)
 *  - 缺少 cast 動畫時退回 attack
 *  - idle / walk 以 t * fps 循環，並依 agent.id 進行相位偏移避免整隊同步
 *  - 方向：依 agent.facing (+1 右, -1 左) 與垂直相對方向選取原生 SE/SW/NE/NW
 *  - 垂直方向滯後（Hysteresis）防止目標位置微動時來回閃爍
 *  - renderer 可傳入 out 重用選格物件；選格與時間規則不變。
 *  - 「現在是哪個動作」只由 selectUnitAnim 判定；精靈（本檔）與 3D 模型（engine/render3d/scene/units）都讀它。
 */

/** 動畫／序列參數 SSOT，保持原值。 */
const SPRITE_FRAME_PARAM = {
    /** 方向遲滯距離（px） */
    DIRECTION_THRESHOLD_PX: 6,
    /** 方向遲滯預設時長（毫秒） */
    FACING_HYSTERESIS_MS: 120,
    /** 一般動畫預設影格數（格） */
    DEFAULT_FRAMES: 6,
    /** 受擊動畫預設影格數（格） */
    HIT_FRAMES: 3,
    /** 死亡動畫預設影格率（fps） */
    DEATH_FPS: 8,
    /** 受擊選格計時門檻（秒） */
    HIT_THRESHOLD_S: 0.05,
    /** 受擊閃白預設長度（秒） */
    HIT_FLASH_S: 0.15,
    /** 攻擊動畫預設影格率（fps） */
    ATTACK_FPS: 12,
    /** 行走動畫預設影格率（fps） */
    WALK_FPS: 10,
    /** 待機動畫預設影格率（fps） */
    IDLE_FPS: 6,
} as const;

import { Agent } from '../../../engine/core/Agent';
import { AnimState, ActionState, Role } from '../../../types';
import { UNIT_SPRITE } from '../../../constants';
import { getCastProgress } from '../../../engine/renderers/units/utils';

export type SpriteDirection = 'SE' | 'SW' | 'NE' | 'NW';

export interface SpriteFrameSelection {
    anim: string;
    dir: SpriteDirection;
    frameIndex: number;
    isDeathFinished?: boolean;
}

function writeSelection(out: SpriteFrameSelection | undefined, anim: string, dir: SpriteDirection,
    frameIndex: number, isDeathFinished?: boolean): SpriteFrameSelection {
    const result = out ?? { anim, dir, frameIndex };
    result.anim = anim; result.dir = dir; result.frameIndex = frameIndex;
    if (isDeathFinished === undefined) delete result.isDeathFinished;
    else result.isDeathFinished = isDeathFinished;
    return result;
}

// 預設每種動畫之標準影格數（對齊 KayKit manifest）
export const DEFAULT_FRAME_COUNTS: Record<string, number> = {
    idle: 6,
    walk: 6,
    attack: 6,
    cast: 6,
    hit: 3,
    death: 6,
};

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

    const hysteresisSec = (UNIT_SPRITE.facingHysteresisMs || SPRITE_FRAME_PARAM.FACING_HYSTERESIS_MS) / 1000;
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

/** 單位的動作名（精靈圖集的列名；3D 模型的 clip 對應在 data/units/appearance/unitModels.ts） */
export type UnitAnimName = 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'death';

export interface UnitAnimSelection {
    anim: UnitAnimName;
    /**
     * 動作自己帶的進度 0～1：受擊（hitFlashTimer）、有計時器的施法與攻擊。
     * 沒有的是 null：循環動作（idle、walk、沒有計時器的 attack）與死亡
     * （死亡的進度讀 deathTimer：精靈照格數與 deathFps 算，其餘讀 deathMotion 的 computeDeathFade）。
     */
    progress: number | null;
}

const animScratch: UnitAnimSelection = { anim: 'idle', progress: null };

function writeAnim(out: UnitAnimSelection | undefined, anim: UnitAnimName, progress: number | null): UnitAnimSelection {
    const result = out ?? { anim, progress };
    result.anim = anim; result.progress = progress;
    return result;
}

/**
 * selectUnitAnim — 單位這一刻在做哪個動作（唯一的判定；精靈選格與 3D 模型都讀它）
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

    // 優先序 2：受擊（hitFlashTimer 從 flashDur 倒數至 0）
    const isHit = agent.view.hitFlashTimer > SPRITE_FRAME_PARAM.HIT_THRESHOLD_S || agent.animState === AnimState.HIT;
    if (isHit) {
        const flashDur = UNIT_SPRITE.hitFlashDuration || SPRITE_FRAME_PARAM.HIT_FLASH_S;
        return writeAnim(out, 'hit', Math.max(0, Math.min(1, 1 - (agent.view.hitFlashTimer / flashDur))));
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

/**
 * selectSpriteFrame — 核心選格純函式（動作由 selectUnitAnim 判定，這裡只把它換成格）
 * @param agent 單位資料實體
 * @param t 全域戰鬥時間 (battleTime)
 * @param hasCastAnim 是否具備 cast 專屬動畫（若為 false 且處於施法時退回 attack）
 * @param frameCounts 可自訂之每種動畫格數（預設 6 格，hit 3 格）
 */
export function selectSpriteFrame(
    agent: Agent,
    t: number,
    hasCastAnim?: boolean,
    frameCounts: Record<string, number> = DEFAULT_FRAME_COUNTS,
    out?: SpriteFrameSelection
): SpriteFrameSelection {
    const dir = selectSpriteDirection(agent, t);
    const sel = selectUnitAnim(agent, hasCastAnim, animScratch);
    const anim = sel.anim;

    if (anim === 'death') {
        const totalFrames = frameCounts[anim] ?? SPRITE_FRAME_PARAM.DEFAULT_FRAMES;
        const fps = UNIT_SPRITE.deathFps || SPRITE_FRAME_PARAM.DEATH_FPS;
        const animDuration = totalFrames / fps; // 例如 6 格 / 8 fps = 0.75 秒
        const tDead = Math.max(0, agent.deathTimer);
        const progress = animDuration > 0 ? tDead / animDuration : 1.0;
        // 死亡播完停在最後一格
        const frameIndex = Math.min(totalFrames - 1, Math.floor(progress * totalFrames));
        return writeSelection(out, anim, dir, frameIndex, progress >= 1.0);
    }

    if (anim === 'hit') {
        const totalFrames = frameCounts[anim] ?? SPRITE_FRAME_PARAM.HIT_FRAMES;
        const frameIndex = Math.min(totalFrames - 1, Math.floor((sel.progress ?? 0) * totalFrames));
        return writeSelection(out, anim, dir, frameIndex);
    }

    if (anim === 'attack' || anim === 'cast') {
        const totalFrames = frameCounts[anim] ?? SPRITE_FRAME_PARAM.DEFAULT_FRAMES;
        if (sel.progress === null) {
            // 無進度計時器時，沿用 t 循環
            const fps = UNIT_SPRITE.attackFps || SPRITE_FRAME_PARAM.ATTACK_FPS;
            const idx = Math.floor(t * fps) % totalFrames;
            return writeSelection(out, anim, dir, idx);
        }
        const frameIndex = Math.min(totalFrames - 1, Math.floor(sel.progress * totalFrames));
        return writeSelection(out, anim, dir, frameIndex);
    }

    // 循環動作（walk、idle）：以 t * fps 循環，依 agent.id 相位偏移避免整隊同步
    const totalFrames = frameCounts[anim] ?? SPRITE_FRAME_PARAM.DEFAULT_FRAMES;
    const fps = anim === 'walk'
        ? (UNIT_SPRITE.walkFps || SPRITE_FRAME_PARAM.WALK_FPS)
        : (UNIT_SPRITE.idleFps || SPRITE_FRAME_PARAM.IDLE_FPS);
    const phase = getAgentPhaseOffset(agent.id);
    const frameIndex = Math.floor((t + phase) * fps) % totalFrames;
    return writeSelection(out, anim, dir, frameIndex);
}
