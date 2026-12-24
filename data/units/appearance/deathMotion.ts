// ╔══════════════════════════════════════════════════════════╗
// ║ [ARCH] 屍體滑行封頂從固定初速方向求終點，禁止逐幀重正規化 ║
// ║ 座標協議：RenderSpec §3；純繪製，不寫回模擬狀態。        ║
// ╚══════════════════════════════════════════════════════════╝
/**
 * 死亡擊飛位移（純函式）。
 * 渲染器無狀態：位移完全由「死亡後經過時間 t」與 Ragdoll 軀幹的初速（impact 方向）決定，
 * 不需任何額外的狀態或物理積分。
 *  - 水平：指數衰減滑行（先快後慢，距離有上限）
 *  - 垂直：拋物線彈跳，每次彈跳高度依恢復係數遞減，彈跳次數用盡後貼地
 */
import { DEATH_KNOCKBACK, PHYSICS, UNIT_BODY } from '../../../constants';
import type { Agent } from '../../../types';

/** 死亡淡出時間差下限（秒，避免除以零） */
const MIN_FADE_SPAN_S = 0.01;

/**
 * 死亡動畫的進度（純函式，只由死亡經過時間 deathTimer 與總長 duration 導出；deathTimer 的唯一寫入者是 AgentManager）。
 * 姿勢（UnitPose）與屍體腳下的暗影（ContactShadows）都讀這裡，不各自算。
 */
export interface DeathFade {
    /** 倒下動畫（UNIT_BODY.deathFallDuration）的進度 0→1 */
    fall: number;
    /** 本體不透明度：倒下播完、且剩 deathFadeDuration 時才從 1 降到 0 */
    alpha: number;
    /** 淡出時往下沉的距離（與 alpha 同一段時間） */
    sink: number;
}

export function computeDeathFade(deathTimer: number, duration: number, out: DeathFade = { fall: 0, alpha: 1, sink: 0 }): DeathFade {
    const fallTime = UNIT_BODY.deathFallDuration;
    const fadeStart = Math.max(fallTime, duration - UNIT_BODY.deathFadeDuration);
    out.fall = Math.min(1, Math.max(0, deathTimer) / fallTime);
    out.alpha = 1;
    out.sink = 0;
    if (deathTimer > fadeStart) {
        const fadeProg = Math.min(1.0, (deathTimer - fadeStart) / Math.max(MIN_FADE_SPAN_S, duration - fadeStart));
        out.alpha = 1.0 - fadeProg;
        out.sink = fadeProg * UNIT_BODY.deathSinkDistance;
    }
    return out;
}

export interface DeathOffset {
    /** 水平位移（世界座標單位） */
    x: number;
    y: number;
    /** 離地高度（螢幕上為往上；>= 0） */
    lift: number;
}

export function computeDeathOffset(vx: number, vy: number, vz: number, t: number): DeathOffset {
    if (!(t > 0)) return { x: 0, y: 0, lift: 0 };
    const k = DEATH_KNOCKBACK.SLIDE_DECAY;

    // 水平：s(t) = v/k * (1 - e^{-kt})，總位移（長度）限制於 MAX_SLIDE
    const slide = (1 - Math.exp(-k * t)) / k;
    let x = vx * DEATH_KNOCKBACK.SPEED_SCALE * slide;
    let y = vy * DEATH_KNOCKBACK.SPEED_SCALE * slide;
    const len = Math.hypot(x, y);
    if (len > DEATH_KNOCKBACK.MAX_SLIDE) {
        // 封頂終點只依初速方向；不能用隨 t 變化的 x/y 再正規化，
        // 末位誤差會使格界腳點交替取到正常格／塌落格的高度。
        const speed = Math.hypot(vx, vy);
        x = (vx / speed) * DEATH_KNOCKBACK.MAX_SLIDE;
        y = (vy / speed) * DEATH_KNOCKBACK.MAX_SLIDE;
    }

    // 垂直：連續彈跳
    const g = DEATH_KNOCKBACK.GRAVITY;
    let v = Math.max(0, vz) * DEATH_KNOCKBACK.VZ_SCALE;
    let remaining = t;
    let lift = 0;
    for (let i = 0; i <= DEATH_KNOCKBACK.BOUNCES && v > 0; i++) {
        const airTime = (2 * v) / g;
        if (remaining < airTime) {
            lift = v * remaining - 0.5 * g * remaining * remaining;
            break;
        }
        remaining -= airTime;
        v *= DEATH_KNOCKBACK.RESTITUTION;
    }

    return { x, y, lift: Math.max(0, lift) };
}

/** Ragdoll 軀幹初速（擊飛滑行的唯一輸入；死亡那一刻的快照，AgentManager 建立） */
export function deathKnockVelocity(agent: Agent): { vx: number; vy: number; vz: number } {
    const torso = agent.ragdoll?.find((bone) => bone.id === 'torso');
    return torso ? { vx: torso.vx, vy: torso.vy, vz: torso.vz } : { vx: 0, vy: 0, vz: 0 };
}

/** 屍體這一刻的擊飛位移：x／y 由 UnitFrame 併入腳點與深度排序，lift 由 UnitPose 抬模型 */
export function deathKnockOffset(agent: Agent): DeathOffset {
    const v = deathKnockVelocity(agent);
    return computeDeathOffset(v.vx, v.vy, v.vz, agent.deathTimer);
}

export interface DeathGroundQuery {
    /** 世界座標所在的格子 */
    hexAt(x: number, y: number): { q: number; r: number };
    /** 該格是否仍有地面（存在或正在墜落的地塊） */
    hasGround(q: number, r: number): boolean;
    /** 該格地面高度（SSOT：VisualMath.getUnitGroundHeight 的格高度來源） */
    heightAt(q: number, r: number): number;
}

/**
 * 屍體腳下的地面高度（純函式，渲染層無狀態）。
 * 擊飛滑行的終點是繪製位移，物理不知道屍體移動了。屍體滑到的格子：
 *  - 有地面：從死亡那一格的高度，跟著滑行進度平滑過渡到停下那一格的高度。中途經過哪幾格不看：
 *    沿著鋸齒狀的格界滑時，腳點會在高低兩格之間來回，照腳點取高度屍體就上下閃（使用者 2026-12-25）
 *  - 已塌陷（虛空）：從滑出地塊的那一刻起以重力墜落（`PHYSICS.GRAVITY`），回收仍走原本的死亡計時
 * 滑出地塊的時間用滑行軌跡以固定間隔取樣求得；只要軌跡曾經過虛空就視為已掉落。
 */
export function computeDeathGround(
    baseX: number, baseY: number,
    vx: number, vy: number, vz: number,
    t: number,
    q: DeathGroundQuery
): { height: number; fellAt: number | null } {
    const end = Math.min(t, DEATH_KNOCKBACK.GROUND_SCAN_END);
    let lastGround = 0;
    let haveGround = false;
    for (let ti = 0; ti <= end; ti += DEATH_KNOCKBACK.GROUND_SCAN_STEP) {
        const o = computeDeathOffset(vx, vy, vz, ti);
        const hex = q.hexAt(baseX + o.x, baseY + o.y);
        if (q.hasGround(hex.q, hex.r)) {
            lastGround = q.heightAt(hex.q, hex.r);
            haveGround = true;
        } else if (haveGround) {
            const fall = t - ti;
            return { height: lastGround - 0.5 * PHYSICS.GRAVITY * fall * fall, fellAt: ti };
        } else {
            // 死亡當下腳下就沒有地面（物理已讓它自由落體）：維持原樣，不另外處理
            return { height: 0, fellAt: null };
        }
    }
    const o = computeDeathOffset(vx, vy, vz, t);
    const rest = computeDeathOffset(vx, vy, vz, Infinity);
    const from = q.hexAt(baseX, baseY), to = q.hexAt(baseX + rest.x, baseY + rest.y);
    if (q.hasGround(from.q, from.r) && q.hasGround(to.q, to.r)) {
        const slide = Math.hypot(rest.x, rest.y);
        const p = slide > 0 ? Math.min(1, Math.hypot(o.x, o.y) / slide) : 1;
        const h0 = q.heightAt(from.q, from.r), h1 = q.heightAt(to.q, to.r);
        return { height: h0 + (h1 - h0) * p * p * (3 - 2 * p), fellAt: null };
    }
    const hex = q.hexAt(baseX + o.x, baseY + o.y);
    if (q.hasGround(hex.q, hex.r)) return { height: q.heightAt(hex.q, hex.r), fellAt: null };
    const fall = Math.max(0, t - end);
    return { height: lastGround - 0.5 * PHYSICS.GRAVITY * fall * fall, fellAt: end };
}
