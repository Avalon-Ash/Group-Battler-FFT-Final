// ╔══════════════════════════════════════════════════════════╗
// ║  bodyMotion — 單位本體的純繪製動態（公式的正本）           ║
// ║  職責：高速前傾、奧義脈動、出生下落、墜落翻滾              ║
// ║        與縮小的純函式。UnitPose 讀這裡。                   ║
// ║  [ARCH] 只讀這一幀的模擬欄位與戰鬥時間，沒有跨幀狀態。    ║
// ╚══════════════════════════════════════════════════════════╝

import { UNIT_BODY_MOTION, UNIT_BODY, VFX_PARAM } from '../../../constants';
import { AnimState } from '../../../types';

/** 高速移動的前傾角（弧度，正＝朝面向前傾、負＝反向移動煞車，靜止為 0） */
export function unitSpeedLean(vx: number, vy: number, facing: number): number {
    const speedSq = vx * vx + vy * vy;
    if (!(speedSq > VFX_PARAM.SPEED_TRAIL_THRESHOLD_SQ)) return 0;
    const speed = Math.sqrt(speedSq);
    const dirX = vx / speed;
    const dot = dirX * facing;
    const tiltFactor = Math.min(1.0, speed / VFX_PARAM.SPEED_MAX_TILT_REF) * UNIT_BODY_MOTION.maxTilt;
    return dot > 0 ? tiltFactor : -tiltFactor * UNIT_BODY_MOTION.brakeTiltMult;
}

/** 奧義詠唱的脈動縮放倍率（非 CAST_ULT 回傳 1） */
export function unitUltPulseScale(animState: AnimState, castTimer: number, castingAnimationTimer: number): number {
    if (animState !== AnimState.CAST_ULT) return 1;
    const progress = 1 - (castTimer / (castingAnimationTimer || 1));
    return 1 + UNIT_BODY_MOTION.ultPulseAmp * Math.abs(Math.sin(progress * Math.PI * UNIT_BODY_MOTION.ultPulseCycles));
}

export interface SpawnMotion {
    /** 出生下落偏移（世界像素，負值＝從上方落下，與 Canvas 2D translate Y 一致） */
    dropOffset: number;
    /** 出生淡入不透明度倍率（0～1） */
    alpha: number;
}

/** 出生下落與淡入（spawnTimer <= 0 時回傳 { dropOffset: 0, alpha: 1 }） */
export function unitSpawnMotion(spawnTimer: number, out: SpawnMotion = { dropOffset: 0, alpha: 1 }): SpawnMotion {
    if (spawnTimer > 0) {
        const progress = 1 - (spawnTimer / UNIT_BODY.spawnDuration);
        const eased = 1 - Math.pow(1 - progress, UNIT_BODY_MOTION.spawnEasePow);
        out.dropOffset = (1 - eased) * UNIT_BODY_MOTION.spawnDrop;
        out.alpha = eased;
    } else {
        out.dropOffset = 0;
        out.alpha = 1;
    }
    return out;
}

/** 墜落翻滾角（弧度，正負隨 facing；fall 為 unitFallProgress(z)） */
export function unitFallTumble(fall: number, facing: number): number {
    return fall > 0 ? fall * UNIT_BODY_MOTION.fallTumble * facing : 0;
}

/** 墜落縮小倍率（fall 為 unitFallProgress(z)；未墜落為 1） */
export function unitFallScale(fall: number): number {
    return fall > 0 ? 1 - fall * UNIT_BODY_MOTION.fallShrink : 1;
}
