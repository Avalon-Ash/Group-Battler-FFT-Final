// ╔══════════════════════════════════════════════════════════╗
// ║  UnitPose — 一隻單位這一幀要擺成什麼樣（純函式）           ║
// ║  職責：從 UnitFrame 與 Agent 算出：畫不畫、哪個動作播到    ║
// ║        哪裡、腳底離地多高、面向、不透明度、受擊閃白。      ║
// ║        UnitLayer 照它擺模型，不自己讀 Agent 的計時器。     ║
// ║  [ARCH] 由這一幀的模擬狀態與戰鬥時間導出，本檔沒有跨幀     ║
// ║  狀態：暫停、倍速、seek、回放都對得上，截圖可重現。        ║
// ║  動作不用 mixer 累加時間，也不做交叉淡入。                 ║
// ║  奧義直傷讀 UltContact（腳底支點，seek 清空，與精靈共用）。║
// ║  面向：selectSpriteDirection 自己記著上次              ║
// ║  換向的時間（南北向 120 ms 的滯後、死亡後鎖定），所以      ║
// ║  seek 之後的頭 120 ms 面向可能和連續播到那裡時不同         ║
// ║  （精靈也是這樣；要改就改那一個函式）。                    ║
// ║  [ARCH] 判定都讀既有的正本，不另寫一份：                   ║
// ║    哪個動作 → selectUnitAnim（精靈選格也讀它）；           ║
// ║    面向 → selectSpriteDirection（四個方向、含滯後與死亡    ║
// ║           鎖定），再查 R3D_UNIT.YAW_DEG；                  ║
// ║    死亡倒下、淡出、下沉 → computeDeathFade；               ║
// ║    擊飛彈跳的離地高度 → UnitDeathPainter.getKnockOffset    ║
// ║    （水平滑行已經在 UnitFrame 的腳點裡）；                 ║
// ║    墜落淡出 → unitFallProgress／unitFallAlpha。            ║
// ║  [ARCH] 不 import three、不換算座標（位置由 UnitLayer 把   ║
// ║  airPx 交給 WorldSpace.fromUnitFrame）；node 測試直接跑。  ║
// ║  [ARCH] 純繪製動態（待機浮動、高速前傾、奧義脈動、出生     ║
// ║  下落、墜落翻滾與縮小、受擊位移 visualOffset、暈眩搖晃）   ║
// ║  已帶過來，公式正本在 data/units/appearance/bodyMotion.ts  ║
// ║  （與 UnitBodyPainter 共用）；換向由 selectSpriteDirection ║
// ║  的舊面向與換向時刻在 R3D_UNIT.TURN_S 秒內走最短弧導出。   ║
// ╚══════════════════════════════════════════════════════════╝

import { ultFeelStore } from '../../../presentation/vfx/UltFeelStore';
import { UNIT_SCALE, UNIT_SPRITE } from '../../../../constants';
import { R3D_UNIT } from '../../../../constants/render3d';
import {
    unitBodyBob,
    unitFallScale,
    unitFallTumble,
    unitSpawnMotion,
    unitSpeedLean,
    unitStunMotion,
    unitUltPulseScale,
    type SpawnMotion,
    type StunMotion,
} from '../../../../data/units/appearance/bodyMotion';
import { computeDeathFade, type DeathFade } from '../../../../data/units/appearance/deathMotion';
import { unitFallAlpha, unitFallProgress } from '../../../../data/units/appearance/fallMotion';
import {
    getAgentPhaseOffset,
    getSpriteDirectionState,
    selectSpriteDirection,
    selectUnitAnim,
    type UnitAnimName,
    type UnitAnimSelection,
} from '../../../../data/units/appearance/selectSpriteFrame';
import { UNIT_MODEL_CLIPS } from '../../../../data/units/appearance/unitModels';
import type { Agent } from '../../../core/Agent';
import type { UnitFrame } from '../../../renderers/frame/UnitFrame';
import { StatusArtPainter } from '../../../renderers/status/painters/StatusArtPainter';
import { UnitDeathPainter } from '../../../renderers/units/painters/UnitDeathPainter';

export interface UnitPose {
    /** 這一幀畫不畫本體 */
    visible: boolean;
    anim: UnitAnimName;
    /** 一次性動作播到 clip 的幾成（0～1）；循環動作是 null，改讀 loopTime */
    progress: number | null;
    /** 循環動作播了幾秒（接收端對 clip 長度取餘數）；每隻單位有固定的相位差，整隊不同步 */
    loopTime: number;
    /** 腳底離腳下地面多高（世界像素，往上為正）：physics.z；屍體是彈跳高度減淡出時的下沉 */
    airPx: number;
    /** 繞 Y 軸的面向（弧度） */
    yawRad: number;
    /** 不透明度 0～1：屍體淡出、掉出場外時的淡出 */
    alpha: number;
    /** 受擊閃白 0～1（hitFlashTimer 佔 hitFlashDuration 的比例） */
    flash: number;
    // ── 純繪製的身體動態（舊管線在 UnitBodyPainter 的局部變換；公式的正本在 data/units/appearance/bodyMotion.ts）──
    /** 只套在模型本體上的上下位移（世界像素，往上為正）：待機浮動加出生下落。影子、棋座、血條的錨點不跟著動（airPx 不含它） */
    bodyLiftPx: number;
    /** 高速移動的前傾（弧度，正＝朝面向前傾；反向移動、煞車時為負） */
    leanRad: number;
    /** 整體縮放倍率：奧義詠唱的脈動 × 墜落縮小 */
    scale: number;
    /** 墜落翻滾（弧度，朝面向） */
    tumbleRad: number;
    /** 暈眩搖晃：繞腳底左右擺的角度（弧度）與高度壓縮（1＝不壓） */
    stunRollRad: number;
    stunScaleY: number;
    /** 受擊位移（agent.view.visualOffset，畫面像素）：只套在模型本體上 */
    offsetX: number;
    offsetY: number;
}

const DEG_TO_RAD = Math.PI / 180;
const FULL_TURN = Math.PI * 2;
const animScratch: UnitAnimSelection = { anim: 'idle', progress: null };
const fadeScratch: DeathFade = { fall: 0, alpha: 1, sink: 0 };
const spawnScratch: SpawnMotion = { dropOffset: 0, alpha: 1 };
const stunScratch: StunMotion = { rollRad: 0, scaleY: 1 };

function computeSmoothedYaw(agent: Agent, t: number): number {
    const dir = selectSpriteDirection(agent, t);
    const toYaw = R3D_UNIT.YAW_DEG[dir] * DEG_TO_RAD;
    const state = getSpriteDirectionState(agent);
    if (!state || state.prevDir === state.dir || !(R3D_UNIT.TURN_S > 0)) return toYaw;
    const elapsed = t - state.lastSwitchTime;
    if (elapsed < 0 || elapsed >= R3D_UNIT.TURN_S) return toYaw;
    const fromYaw = R3D_UNIT.YAW_DEG[state.prevDir] * DEG_TO_RAD;
    let delta = toYaw - fromYaw;
    while (delta > Math.PI) delta -= FULL_TURN;
    while (delta < -Math.PI) delta += FULL_TURN;
    const u = elapsed / R3D_UNIT.TURN_S;
    const eased = u * u * (3 - 2 * u);
    return fromYaw + delta * eased;
}

export function createUnitPose(): UnitPose {
    return { visible: false, anim: 'idle', progress: null, loopTime: 0, airPx: 0, yawRad: 0, alpha: 1, flash: 0, bodyLiftPx: 0, leanRad: 0, scale: 1, tumbleRad: 0, stunRollRad: 0, stunScaleY: 1, offsetX: 0, offsetY: 0 };
}

/**
 * @param frame 這一幀的單位快照（UNIT／CORPSE op 帶的 op.unitFrame）
 * @param t 戰鬥時間（op.time）
 */
export function computeUnitPose(frame: UnitFrame, t: number, out: UnitPose): UnitPose {
    const agent = frame.agent;
    const z = Number.isFinite(agent.physics.z) ? agent.physics.z : 0;
    // 型錄裡沒有 cast 的職業退回 attack（和精靈「沒有 cast 動畫」同一條規則，判定在 selectUnitAnim）
    const sel = selectUnitAnim(agent, UNIT_MODEL_CLIPS[agent.role].cast !== undefined, animScratch);
    out.anim = sel.anim;
    out.yawRad = computeSmoothedYaw(agent, t);
    out.flash = Math.min(1, Math.max(0, agent.view.hitFlashTimer / UNIT_SPRITE.hitFlashDuration)) * ultFeelStore.contact.flashGain(agent, t);
    out.visible = frame.visible && !agent.banished;

    if (sel.anim === 'death') {
        const fade = computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION, fadeScratch);
        out.progress = fade.fall;
        out.loopTime = 0;
        out.airPx = z + UnitDeathPainter.getKnockOffset(agent).lift - fade.sink;
        out.alpha = fade.alpha;
        out.flash = 0;
        out.bodyLiftPx = 0;
        out.leanRad = 0;
        out.scale = 1;
        out.tumbleRad = 0;
        out.stunRollRad = 0;
        out.stunScaleY = 1;
        out.offsetX = 0;
        out.offsetY = 0;
        if (fade.alpha <= 0) out.visible = false;
        return out;
    }

    out.progress = sel.progress;
    // 循環的待機與走路依單位錯開相位；沒有計時器的攻擊不錯開（和精靈選格同一個時間基準）
    const phase = sel.anim === 'idle' || sel.anim === 'walk' ? getAgentPhaseOffset(agent.id) : 0;
    out.loopTime = (t + phase) * R3D_UNIT.LOOP_RATE;
    out.airPx = z;
    const fall = unitFallProgress(z);
    const spawn = unitSpawnMotion(agent.spawnTimer, spawnScratch);
    const fallAlpha = fall > 0 ? unitFallAlpha(fall) : 1;
    out.alpha = fallAlpha * Math.max(0, Math.min(1, spawn.alpha));
    out.bodyLiftPx = -unitBodyBob(agent.movementType, t) * UNIT_SCALE - spawn.dropOffset;
    out.leanRad = unitSpeedLean(agent.physics.vx, agent.physics.vy, agent.facing);
    out.scale = unitUltPulseScale(agent.animState, agent.castTimer, agent.castingAnimationTimer) * unitFallScale(fall);
    out.tumbleRad = unitFallTumble(fall, agent.facing);
    const stun = unitStunMotion(StatusArtPainter.stunned(agent), t, stunScratch);
    ultFeelStore.contact.apply(agent, t, stun);
    out.stunRollRad = stun.rollRad;
    out.stunScaleY = stun.scaleY;
    out.offsetX = agent.view.visualOffset.x;
    out.offsetY = agent.view.visualOffset.y;
    return out;
}
