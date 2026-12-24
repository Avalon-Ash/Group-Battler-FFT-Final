// ╔══════════════════════════════════════════════════════════╗
// ║ 挨打的重音：奧義直傷、小招、普攻各一級。時間為戰鬥秒，     ║
// ║ 傾倒與縮放以腳底為支點，方向是被打的反方向。               ║
// ║ [ARCH] 只管外觀，不調整模擬時間或地面座標。                ║
// ╚══════════════════════════════════════════════════════════╝
import type { GameEvent } from '../../types';
import { ULT_VISUALS } from './ult_visuals';

/** 身體挨一下：hold 停住幾秒、squash 壓扁幾成、tilt 往後倒幾弧度（腳底是支點，不平移：腳滑動比不動更假） */
export interface BodyBeat { readonly hold: number; readonly squash: number; readonly tilt: number }

export const CONTACT = {
    heavyPower: 600,
    // hold 是本體保持壓縮的時間。中段不定格。
    heavy:   { hold: 0.050, squash: 0.33, tilt: 0.30, shake: 0.70 },
    normal:  { hold: 0.033, squash: 0.23, tilt: 0.24, shake: 0.59 },
    crush:   { hold: 0.050, squash: 0.42, tilt: 0.12, shake: 0.70 },
    cleave:  { hold: 0.050, squash: 0.26, tilt: 0.36, shake: 0.67 },
    middle:  { hold: 0,     squash: 0.11, tilt: 0.13, shake: 0 },
    finish:  { hold: 0.050, squash: 0.34, tilt: 0.36, shake: 0.69 },
    // 相鄰重音間留出回復時間，避免群攻持續定格或搖鏡。
    bodyGap: 0.15, cameraGap: 0.18,
    outline: 0.135,
} as const;

/** 不是奧義的直傷（不搖鏡頭、不描邊） */
const LESSER: Record<'BASIC' | 'ACTIVE' | 'MOBILITY', BodyBeat> = {
    BASIC:    { hold: 0.035, squash: 0.09, tilt: 0.17 },
    ACTIVE:   { hold: 0.045, squash: 0.15, tilt: 0.24 },
    MOBILITY: { hold: 0.045, squash: 0.15, tilt: 0.24 },
};

/** 停住之後回彈到另一邊、再回正 */
export const BODY_REBOUND = { rebound: 0.13, settle: 0.15, overshoot: 0.2 } as const;

/** 受擊動作：全長幾秒、先快後慢的冪次；還沒演完又被打時從第幾秒接 */
export const HURT = { SECONDS: 0.32, EASE: 1.7, AGAIN_S: 0.035 } as const;

/** 被推被拉：失衡、滑行、站穩一共幾秒（模擬裡滑行的中位數 0.33 秒，剩下的是站穩） */
export const SHOVE_S = 0.5;

/** 小招與普攻打到身上的那一下；奧義走 openingBeat，持續傷害與落空沒有 */
export function lesserBeat(event: GameEvent): BodyBeat | undefined {
    const { skill } = event;
    if (event.type !== 'DAMAGE' || !skill?.tag || skill.tag === 'ULT' || event.text || event.periodicKind || (event.value ?? 0) <= 0) return;
    return LESSER[skill.tag];
}

/** 只有這裡分類。配方排程與執行期落地共用，是否扣到血只控制受擊者。 */
export function openingBeat(skill: GameEvent['skill']) {
    if (skill?.tag !== 'ULT' || !skill.id || skill.power === undefined || skill.power <= 0) return;
    const style = ULT_VISUALS[skill.id]?.contact;
    return style ? CONTACT[style] : !skill.hits && skill.power >= CONTACT.heavyPower ? CONTACT.heavy : CONTACT.normal;
}
