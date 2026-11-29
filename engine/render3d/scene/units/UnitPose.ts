// ╔══════════════════════════════════════════════════════════╗
// ║  UnitPose — 一隻單位這一幀要擺成什麼樣（純函式）           ║
// ║  職責：從 UnitFrame 與 Agent 算出：畫不畫、哪個動作播到    ║
// ║        哪裡、腳底離地多高、面向、不透明度、受擊閃白。      ║
// ║        UnitLayer 照它擺模型，不自己讀 Agent 的計時器。     ║
// ║  [ARCH] 由這一幀的模擬狀態與戰鬥時間導出，本檔沒有跨幀     ║
// ║  狀態：暫停、倍速、seek、回放都對得上，截圖可重現。        ║
// ║  動作不用 mixer 累加時間，也不做交叉淡入。                 ║
// ║  唯一的例外是面向：selectSpriteDirection 自己記著上次      ║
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
// ║  [ARCH] 舊管線有、這裡還沒帶過來的純繪製動態（待機浮動、   ║
// ║  高速前傾、奧義脈動、出生下落、墜落翻滾與縮小、受擊位移    ║
// ║  visualOffset、暈眩搖晃）列在 ARCHITECTURE.md §6。         ║
// ╚══════════════════════════════════════════════════════════╝

import { UNIT_SPRITE } from '../../../../constants';
import { R3D_UNIT } from '../../../../constants/render3d';
import { computeDeathFade, type DeathFade } from '../../../../data/units/appearance/deathMotion';
import { unitFallAlpha, unitFallProgress } from '../../../../data/units/appearance/fallMotion';
import { getAgentPhaseOffset, selectSpriteDirection, selectUnitAnim, type UnitAnimName, type UnitAnimSelection } from '../../../../data/units/appearance/selectSpriteFrame';
import { UNIT_MODEL_CLIPS } from '../../../../data/units/appearance/unitModels';
import type { UnitFrame } from '../../../renderers/frame/UnitFrame';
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
}

const DEG_TO_RAD = Math.PI / 180;
const animScratch: UnitAnimSelection = { anim: 'idle', progress: null };
const fadeScratch: DeathFade = { fall: 0, alpha: 1, sink: 0 };

export function createUnitPose(): UnitPose {
    return { visible: false, anim: 'idle', progress: null, loopTime: 0, airPx: 0, yawRad: 0, alpha: 1, flash: 0 };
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
    out.yawRad = R3D_UNIT.YAW_DEG[selectSpriteDirection(agent, t)] * DEG_TO_RAD;
    out.flash = Math.min(1, Math.max(0, agent.view.hitFlashTimer / UNIT_SPRITE.hitFlashDuration));
    out.visible = frame.visible && !agent.banished;

    if (sel.anim === 'death') {
        const fade = computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION, fadeScratch);
        out.progress = fade.fall;
        out.loopTime = 0;
        out.airPx = z + UnitDeathPainter.getKnockOffset(agent).lift - fade.sink;
        out.alpha = fade.alpha;
        out.flash = 0;
        if (fade.alpha <= 0) out.visible = false;
        return out;
    }

    out.progress = sel.progress;
    // 循環的待機與走路依單位錯開相位；沒有計時器的攻擊不錯開（和精靈選格同一個時間基準）
    const phase = sel.anim === 'idle' || sel.anim === 'walk' ? getAgentPhaseOffset(agent.id) : 0;
    out.loopTime = (t + phase) * R3D_UNIT.LOOP_RATE;
    out.airPx = z;
    const fall = unitFallProgress(z);
    out.alpha = fall > 0 ? unitFallAlpha(fall) : 1;
    return out;
}
