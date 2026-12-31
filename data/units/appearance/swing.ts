// ╔══════════════════════════════════════════════════════════╗
// ║  swing — 一次出手的快慢（純函式，ADR 0070）                ║
// ║  職責：把「前搖走了幾秒」「放出去之後過了幾秒」換成攻擊／  ║
// ║        施法 clip 播到幾成。                                ║
// ║  上游：swingPhases.json 是五段的正本：每段在 clip 裡佔幾   ║
// ║        格（tools/assets/units/stance.py 照它擺）、在戰鬥中 ║
// ║        幾秒。改格數要重做單位模型，改秒數不用。            ║
// ║  [ARCH] 打到（放出去）永遠是前搖走完那一刻，由模擬決定；   ║
// ║  前搖有長有短（0.2～1.5 秒），揮擊那一段的秒數不跟著變，   ║
// ║  多出來的時間留在蓄力。放出去之後只是表現，不影響模擬。    ║
// ╚══════════════════════════════════════════════════════════╝
import { Role, type Skill } from '../../../types';
import PHASES from './swingPhases.json';

const { raise, hold, strike, follow, recover } = PHASES;
const HELD = raise.frames + hold.frames;
const CONTACT = HELD + strike.frames;
const FOLLOWED = CONTACT + follow.frames;
const FRAMES = FOLLOWED + recover.frames;

export const SWING = {
    /** 打到（放出去）的那一格在 clip 的幾成 */
    CONTACT: CONTACT / FRAMES,
    /** 前搖很短時揮擊最多佔它的幾成，其餘給抬手 */
    STRIKE_SHARE: 0.45,
    /** 前搖很長時抬手跟著慢一點：佔揮擊以外的幾成 */
    RAISE_SHARE: 0.3,
    /** 打到的那一下姿勢停多久（秒）：近戰才有，越重的招越久；停住時仍慢慢往前走 STOP_CREEP 格，完全不動像當機 */
    STOP_S: { BASIC: 0.05, ACTIVE: 0.07, MOBILITY: 0.06, ULT: 0.1 },
    STOP_CREEP: 0.8,
    /** 連打：每一下從揮到底退回揮擊的哪一格、一下最短幾秒（段數間隔更密時隔著打） */
    FLURRY: { BACK: 5, MIN_BEAT_S: 0.1, OUT: 0.35, RETURN: 0.4 },
} as const;

/** 前搖全長 total 秒時，最後幾秒是揮擊（刀光與破風聲從這裡開始） */
export function strikeSeconds(total: number): number {
    return Math.min(strike.seconds, total * SWING.STRIKE_SHARE);
}

/** 這一招會揮刀：坦克與戰士、沒有飛行物。不看射程：突進的射程很長，全場法術的射程是 0 */
export function swingsBlade(skill: Partial<Pick<Skill, 'role' | 'projectileSpeed'>>): boolean {
    return (skill.role === Role.TANK || skill.role === Role.WARRIOR) && !(skill.projectileSpeed ?? 0);
}

/** 出手用哪個動作：普攻揮武器，其他招施法；模型沒有施法動作的職業都揮武器 */
export function swingAnimOf(tag: Skill['tag'] | undefined, hasCastAnim: boolean): 'attack' | 'cast' {
    return hasCastAnim && tag !== 'BASIC' ? 'cast' : 'attack';
}

/** 前搖走了 elapsed 秒（全長 total）時，clip 播到幾成。elapsed＝total 時剛好是打到的那一格。 */
export function windupProgress(elapsed: number, total: number): number {
    if (!(total > 0) || elapsed >= total) return SWING.CONTACT;
    const strikeS = strikeSeconds(total);
    const before = total - strikeS;
    const raiseS = Math.min(before, Math.max(raise.seconds, before * SWING.RAISE_SHARE));
    const t = Math.max(0, elapsed);
    if (t >= before) return (HELD + strike.frames * (t - before) / strikeS) / FRAMES;
    if (t < raiseS) return raise.frames * t / raiseS / FRAMES;
    return (raise.frames + hold.frames * (t - raiseS) / (before - raiseS)) / FRAMES;
}

/** 放出去之後怎麼演：停多久、連打多久 */
export interface Release {
    stop: number;
    /** 連打的一下幾秒、總共幾秒；不是連打的是 0 */
    beat: number;
    span: number;
}

/** landed：近戰真的打到人了（落空不停頓） */
export function releaseOf(skill: Partial<Pick<Skill, 'tag' | 'role' | 'projectileSpeed' | 'hits'>>, landed: boolean): Release {
    const gap = skill.hits ? skill.hits.interval : 0;
    const beat = gap > 0 ? gap * Math.max(1, Math.ceil(SWING.FLURRY.MIN_BEAT_S / gap - 1e-9)) : 0;
    return { stop: landed && swingsBlade(skill) ? SWING.STOP_S[skill.tag ?? 'BASIC'] : 0, beat, span: beat > 0 && skill.hits ? Math.floor((skill.hits.count - 1) * gap / beat + 1e-9) * beat : 0 };
}

/** 揮到底要幾秒（連打與停頓算在內）；這之前不讓走路蓋掉 */
export function followSeconds(r: Release): number {
    return r.span + r.stop + follow.seconds;
}

/** 一次出手的時間軸：放出去那一刻是 0，之前是負的 */
export interface SwingClock {
    tau: number;
    /** 前搖全長幾秒 */
    windup: number;
    /** 還沒放出去是 null */
    release: Release | null;
}

/** 時間軸上 tau 那一刻 clip 播到幾成（刀光回頭取前幾十毫秒用） */
export function swingProgress(tau: number, clock: SwingClock): number {
    return tau < 0 || !clock.release ? windupProgress(clock.windup + tau, clock.windup) : releaseProgress(tau, clock.release) ?? 1;
}

/** 放出去之後 since 秒，clip 播到幾成；收完是 null。 */
export function releaseProgress(since: number, r: Release): number | null {
    let t = Math.max(0, since);
    if (t < r.span) {
        const { OUT, RETURN, BACK } = SWING.FLURRY, u = (t % r.beat) / r.beat, low = CONTACT - BACK;
        const at = u < OUT ? CONTACT + follow.frames * u / OUT
            : u < OUT + RETURN ? FOLLOWED + (low - FOLLOWED) * (u - OUT) / RETURN
                : low + BACK * (u - OUT - RETURN) / (1 - OUT - RETURN);
        return at / FRAMES;
    }
    t -= r.span;
    if (t < r.stop) return (CONTACT + SWING.STOP_CREEP * t / r.stop) / FRAMES;
    t -= r.stop;
    const crept = r.stop > 0 ? SWING.STOP_CREEP : 0;
    if (t < follow.seconds) return (CONTACT + crept + (follow.frames - crept) * t / follow.seconds) / FRAMES;
    t -= follow.seconds;
    return t < recover.seconds ? (FOLLOWED + recover.frames * t / recover.seconds) / FRAMES : null;
}
