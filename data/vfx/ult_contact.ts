// ╔══════════════════════════════════════════════════════════╗
// ║ 奧義直傷重音。時間為戰鬥秒，縮放以腳底為支點。             ║
// ║ [ARCH] 只管外觀，不調整模擬時間或地面座標。                ║
// ╚══════════════════════════════════════════════════════════╝
import type { GameEvent } from '../../types';
import { ULT_VISUALS } from './ult_visuals';

export const CONTACT = {
    heavyPower: 600,
    // hold 是本體保持壓縮的時間。中段不定格。
    heavy:   { hold: 0.050, squash: 0.33, roll: 0.24, shake: 0.70 },
    normal:  { hold: 0.033, squash: 0.23, roll: 0.18, shake: 0.59 },
    crush:   { hold: 0.050, squash: 0.42, roll: 0.09, shake: 0.70 },
    cleave:  { hold: 0.050, squash: 0.26, roll: 0.36, shake: 0.67 },
    middle:  { hold: 0,     squash: 0.11, roll: 0.13, shake: 0 },
    finish:  { hold: 0.050, squash: 0.34, roll: 0.34, shake: 0.69 },
    rebound: 0.085, settle: 0.105, overshoot: 0.25,
    // 相鄰重音間留出回復時間，避免群攻持續定格或搖鏡。
    bodyGap: 0.15, cameraGap: 0.18,
    outline: 0.135,
} as const;

/** 只有這裡分類。配方排程與執行期落地共用，是否扣到血只控制受擊者。 */
export function openingBeat(skill: GameEvent['skill']) {
    if (skill?.tag !== 'ULT' || !skill.id || skill.power === undefined || skill.power <= 0) return;
    const style = ULT_VISUALS[skill.id]?.contact;
    return style ? CONTACT[style] : !skill.hits && skill.power >= CONTACT.heavyPower ? CONTACT.heavy : CONTACT.normal;
}
