// ╔══════════════════════════════════════════════════════════╗
// ║  UnitPose — 一隻單位這一幀要擺成什麼樣（純函式）           ║
// ║  職責：從 UnitFrame 與 Agent 算出：畫不畫、哪個動作播到    ║
// ║        哪裡、腳底離地多高、面向、不透明度、受擊閃白。      ║
// ║        UnitLayer 照它擺模型，不自己讀 Agent 的計時器。     ║
// ║  [ARCH] 由這一幀的模擬狀態與戰鬥時間導出，本檔沒有跨幀     ║
// ║  狀態：暫停、倍速、seek、回放都對得上，截圖可重現。        ║
// ║  動作不用 mixer 累加時間；換動作的過渡在 UnitLayer。       ║
// ║  放出去之後的跟隨、挨打的後仰讀 UnitBeats（只記時刻，      ║
// ║  seek 清空；ADR 0061、0070）。                             ║
// ║  面向：selectUnitDirection 自己記著上次                ║
// ║  換向的時間（南北向 120 ms 的滯後、死亡後鎖定），所以      ║
// ║  seek 之後的頭 120 ms 面向可能和連續播到那裡時不同         ║
// ║  （要改就改那一個函式）。                                  ║
// ║  [ARCH] 判定都讀既有的正本，不另寫一份：                   ║
// ║    拖曳預覽不畫本體 → isDragPreview（RenderSpec §4）；     ║
// ║    哪個動作 → selectUnitAnim；                             ║
// ║    面向 → selectUnitDirection（四個方向、含滯後與死亡      ║
// ║           鎖定），再查 R3D_UNIT.YAW_DEG；                  ║
// ║    死亡倒下、淡出、下沉 → computeDeathFade；               ║
// ║    擊飛彈跳的離地高度 → deathKnockOffset                   ║
// ║    （水平滑行已經在 UnitFrame 的腳點裡）；                 ║
// ║    墜落淡出 → unitFallProgress／unitFallAlpha。            ║
// ║  [ARCH] 不 import three、不換算座標（位置由 UnitLayer 把   ║
// ║  airPx 交給 WorldSpace.fromUnitFrame）；node 測試直接跑。  ║
// ║  [ARCH] 純繪製動態（高速前傾、奧義脈動、出生               ║
// ║  下落、墜落翻滾與縮小）                                    ║
// ║  的公式正本在 data/units/appearance/bodyMotion.ts；         ║
// ║  換向由 selectUnitDirection                                ║
// ║  的舊面向與換向時刻在 R3D_UNIT.TURN_S 秒內走最短弧導出。   ║
// ╚══════════════════════════════════════════════════════════╝

import { unitBeats, type BodyReaction } from '../../../presentation/vfx/UnitBeats';
import { UNIT_BODY } from '../../../../constants';
import { R3D_UNIT } from '../../../../constants/render3d';
import {
    unitFallScale,
    unitFallTumble,
    unitSpawnMotion,
    unitSpeedLean,
    unitUltPulseScale,
    type SpawnMotion,
} from '../../../../data/units/appearance/bodyMotion';
import { computeDeathFade, deathKnockOffset, type DeathFade } from '../../../../data/units/appearance/deathMotion';
import { unitFallAlpha, unitFallProgress } from '../../../../data/units/appearance/fallMotion';
import {
    getAgentPhaseOffset,
    getSpriteDirectionState,
    selectUnitDirection,
    selectUnitAnim,
    type UnitAnimName,
    type UnitAnimSelection,
    type UnitBeatInput,
} from '../../../../data/units/appearance/unitAnim';
import type { SwingClock } from '../../../../data/units/appearance/swing';
import { UNIT_DB } from '../../../../data/units';
import { UNIT_MODEL_CLIPS } from '../../../../data/units/appearance/unitModels';
import type { Agent } from '../../../core/Agent';
import { isDragPreview, type UnitFrame } from '../../../renderers/frame/UnitFrame';

export interface UnitPose {
    /** 這一幀畫不畫本體 */
    visible: boolean;
    anim: UnitAnimName;
    /** 一次性動作播到 clip 的幾成（0～1）；循環動作是 null，改讀 loopTime */
    progress: number | null;
    /** 已經放出去（跟隨與收刀）：和前搖是同一個 clip 的後半 */
    released: boolean;
    /** 正在出手（前搖或放出去之後）時，這次出手的時間軸；刀光用。沒在出手時 swinging 是 false */
    swinging: boolean;
    readonly clock: SwingClock;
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
    // ── 純繪製的身體動態（公式的正本在 data/units/appearance/bodyMotion.ts）──
    /** 只套在模型本體上的上下位移（世界像素，往上為正）：出生下落（待機的呼吸在動作裡，腳不離地）。影子、棋座、血條的錨點不跟著動（airPx 不含它） */
    bodyLiftPx: number;
    /** 高速移動的前傾（弧度，正＝朝面向前傾；反向移動、煞車時為負） */
    leanRad: number;
    /** 整體縮放倍率：奧義詠唱的脈動 × 墜落縮小 */
    scale: number;
    /** 墜落翻滾（弧度，朝面向） */
    tumbleRad: number;
    /** 挨打的反應：往被打的反方向倒（地面方向，腳底是支點），只套在模型本體上；沒有是全 0、scaleY 1 */
    readonly reaction: BodyReaction;
}

const DEG_TO_RAD = Math.PI / 180;
const FULL_TURN = Math.PI * 2;
const animScratch: UnitAnimSelection = { anim: 'idle', progress: null, released: false };
const beatScratch: UnitBeatInput = { swing: null, hurt: null, shove: null };
const shoveScratch = { progress: 0, ahead: false };
const fadeScratch: DeathFade = { fall: 0, alpha: 1, sink: 0 };
const spawnScratch: SpawnMotion = { dropOffset: 0, alpha: 1 };

function computeSmoothedYaw(agent: Agent, t: number): number {
    const dir = selectUnitDirection(agent, t);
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

function calm(r: BodyReaction): void {
    r.tiltX = r.tiltY = 0;
    r.scaleY = 1;
}

export function createUnitPose(): UnitPose {
    return { visible: false, anim: 'idle', progress: null, released: false, swinging: false, clock: { tau: 0, windup: 0, release: null }, loopTime: 0, airPx: 0, yawRad: 0, alpha: 1, flash: 0, bodyLiftPx: 0, leanRad: 0, scale: 1, tumbleRad: 0, reaction: { tiltX: 0, tiltY: 0, scaleY: 1 } };
}

/**
 * @param frame 這一幀的單位快照（UNIT／CORPSE op 帶的 op.unitFrame）
 * @param t 戰鬥時間（op.time）
 */
export function computeUnitPose(frame: UnitFrame, t: number, out: UnitPose): UnitPose {
    const agent = frame.agent;
    const z = Number.isFinite(agent.physics.z) ? agent.physics.z : 0;
    // 型錄裡沒有 cast 的職業退回 attack（判定在 selectUnitAnim）
    beatScratch.swing = unitBeats.swings.at(agent, t);
    beatScratch.hurt = unitBeats.bodies.hurt(agent, t);
    out.yawRad = computeSmoothedYaw(agent, t);
    const shove = unitBeats.bodies.shove(agent, t);
    if (shove) {
        shoveScratch.progress = shove.progress;
        shoveScratch.ahead = shove.x * Math.sin(out.yawRad) + shove.y * Math.cos(out.yawRad) > 0;      // 模型面對自己的 +Z
    }
    beatScratch.shove = shove && shoveScratch;
    const sel = selectUnitAnim(agent, UNIT_MODEL_CLIPS[agent.role].cast !== undefined, animScratch, beatScratch);
    out.anim = sel.anim;
    out.released = sel.released;
    out.swinging = sel.anim === 'attack' || sel.anim === 'cast';
    if (out.swinging && sel.released && beatScratch.swing) Object.assign(out.clock, beatScratch.swing.clock);
    else if (out.swinging) {
        out.clock.tau = -agent.castTimer;
        out.clock.windup = Math.max(agent.skills[agent.castingSkillIdx]?.cast ?? 0, agent.castTimer);
        out.clock.release = null;
    }
    calm(out.reaction);
    out.flash = Math.min(1, Math.max(0, agent.view.hitFlashTimer / UNIT_BODY.hitFlashDuration));
    out.visible = frame.visible && !agent.banished && !isDragPreview(agent);

    if (sel.anim === 'death') {
        const fade = computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION, fadeScratch);
        out.progress = fade.fall;
        out.loopTime = 0;
        out.airPx = z + deathKnockOffset(agent).lift - fade.sink;
        out.alpha = fade.alpha;
        out.flash = 0;
        out.bodyLiftPx = 0;
        out.leanRad = 0;
        out.scale = 1;
        out.tumbleRad = 0;
        if (fade.alpha <= 0) out.visible = false;
        return out;
    }

    out.progress = sel.progress;
    // 循環的待機與走路依單位錯開相位
    // PLAY 的走路速度倍率整場固定，腳步照同一個倍率加快，腳才不會滑
    const stride = sel.anim === 'walk' ? agent.moveSpeed / UNIT_DB[agent.role].moveSpeed : 1;
    out.loopTime = (t + getAgentPhaseOffset(agent.id)) * R3D_UNIT.LOOP_RATE * stride;
    out.airPx = z;
    const fall = unitFallProgress(z);
    const spawn = unitSpawnMotion(agent.spawnTimer, spawnScratch);
    const fallAlpha = fall > 0 ? unitFallAlpha(fall) : 1;
    out.alpha = fallAlpha * Math.max(0, Math.min(1, spawn.alpha));
    out.bodyLiftPx = -spawn.dropOffset;
    out.leanRad = unitSpeedLean(agent.physics.vx, agent.physics.vy, agent.facing);
    out.scale = unitUltPulseScale(agent.animState, agent.castTimer, agent.castingAnimationTimer) * unitFallScale(fall);
    out.tumbleRad = unitFallTumble(fall, agent.facing);
    unitBeats.bodies.react(agent, t, out.reaction);
    return out;
}
