// ╔══════════════════════════════════════════════════════════╗
// ║ 奧義直傷重音。時間為戰鬥秒，縮放以腳底為支點。             ║
// ║ [ARCH] 兩條管線共用，不調整模擬時間或地面座標。            ║
// ╚══════════════════════════════════════════════════════════╝
import type { GameEvent } from '../../types';
import { ULT_VISUALS } from './ult_visuals';

export const CONTACT = {
    heavyPower: 600,
    // hold 是本體保持壓縮的時間。中段不定格，不重啟主特效的淡出。
    heavy:   { hold: 0.050, squash: 0.33, roll: 0.24, shake: 0.70 },
    normal:  { hold: 0.033, squash: 0.23, roll: 0.18, shake: 0.59 },
    crush:   { hold: 0.050, squash: 0.42, roll: 0.09, shake: 0.70 },
    cleave:  { hold: 0.050, squash: 0.26, roll: 0.36, shake: 0.67 },
    middle:  { hold: 0,     squash: 0.11, roll: 0.13, shake: 0 },
    finish:  { hold: 0.050, squash: 0.34, roll: 0.34, shake: 0.69 },
    rebound: 0.085, settle: 0.105, overshoot: 0.25,
    // 受擊者身體周圍的破片，輪廓層使用世界 px。尖端與最短碎片各自離開中心。
    burst: {
        life: 0.125, inner: 24, travel: 26, width: 4.5, border: 1.4, coreRatio: 0.5,
        ink: '#210d27', core: '#fff6cd', blue: '#38cdff', red: '#ff6934',
        // 朝遠離施法者的一側噴出，反側只留短片。
        shards: [
            [-1.34, 29], [-0.92, 47], [-0.76, 22], [-0.29, 58], [0.16, 37],
            [0.55, 48], [1.05, 23], [2.58, 16], [3.45, 22], [3.94, 13],
        ],
    },
    // 相鄰重音間留出回復時間，避免群攻持續定格或搖鏡。
    bodyGap: 0.15, cameraGap: 0.18,
    outline: 0.135, filmMin: 0.28, filmHold: 0.042, filmReturn: 0.14,
} as const;

/** 只有這裡分類。配方排程與執行期落地共用，是否扣到血只控制受擊者。 */
export function openingBeat(skill: GameEvent['skill']) {
    if (skill?.tag !== 'ULT' || !skill.id || skill.power === undefined || skill.power <= 0) return;
    const style = ULT_VISUALS[skill.id]?.contact;
    return style ? CONTACT[style] : !skill.hits && skill.power >= CONTACT.heavyPower ? CONTACT.heavy : CONTACT.normal;
}
