// ╔══════════════════════════════════════════════════════════╗
// ║ UltContact — 從實際直傷事件取首段、尾段與受擊者。           ║
// ║ 上游 VisualSystem 的施放編號、同 tick 的 DAMAGE。   ║
// ║ [ARCH] 只記表現狀態。姿勢繞原腳點，連續圖與即時特效共用   ║
// ║ 同一個不透明度包絡。由 VFXSystem.reset 清除。               ║
// ╚══════════════════════════════════════════════════════════╝
import type { Agent, GameEvent } from '../../../types';
import { COMBAT_PARAM } from '../../../constants';
import { CONTACT as C } from '../../../data/vfx/ult_contact';
import { ULT_VISUALS } from '../../../data/vfx/ult_visuals';
import { VisualMath } from '../../math/VisualMath';
import { hitOffset } from '../../math/HitCadence';
import type { GameEngine } from '../../game';
import type { Particle } from './state';
import { partAnimEase } from './partAnimEase';

interface Cast {
    run: number;
    skillId: string;
    origin?: number;
    first?: number;
    finished?: number;
}
interface Pose {
    at: number;
    hold: number;
    roll: number;
    squash: number;
}
interface Cut { run: number; life: number }

export class UltContact {
    private readonly casts = new Map<string, Cast>();
    private bodies = new WeakMap<Agent, Pose>();
    private cuts = new WeakMap<Particle, Cut>();
    private lastShake = -Infinity;
    private pending = 0;
    private focus?: string;

    reset() {
        this.casts.clear();
        this.bodies = new WeakMap();
        this.cuts = new WeakMap();
        this.lastShake = -Infinity;
        this.pending = 0;
        this.focus = undefined;
    }

    start(source: string, skillId: string, run: number) {
        this.casts.set(source, { run, skillId });
    }

    /** 多段第一下全閃避時，仍以實際落地或投射物抵達的 tick 推算末段。 */
    landed(event: GameEvent, now: number) {
        const cast = event.sourceId && this.casts.get(event.sourceId);
        if (cast && event.skill?.id === cast.skillId) cast.origin = now;
    }

    /** 同 tick 的多招取最大值，只發一個 ULT（同時驅動 RUMBLE）。 */
    flush(engine: GameEngine) {
        if (this.pending && engine.battleTime - this.lastShake >= C.cameraGap) {
            engine.bus.emit('CAMERA_IMPACT', { kind: 'ULT', intensity: this.pending, targetId: this.focus });
            // director.update 在傷害之前。這批事件已全部送完，當下消耗，不等下一個 tick。
            engine.director.flushShake(engine);
            this.lastShake = engine.battleTime;
        }
        this.pending = 0;
        this.focus = undefined;
    }

    /** 只有實扣血才有重音。AOE 同一刻共用重音，但每位受擊者各自反應。 */
    hit(event: GameEvent, now: number, agents: readonly Agent[], particles: readonly Particle[]): boolean {
        const { skill, sourceId, targetId } = event;
        if (event.type !== 'DAMAGE' || skill?.tag !== 'ULT' || !skill.id || !sourceId || !targetId ||
            event.text || event.periodicKind || (event.value ?? 0) <= 0) return false;
        const cast = this.casts.get(sourceId);
        if (!cast || cast.skillId !== skill.id) return false;
        const hits = skill.hits;
        const first = cast.first === undefined;
        cast.first ??= now;
        const opening = now === cast.first;
        const final = hits && !opening && now - (cast.origin ?? cast.first) >= hitOffset(hits, hits.count - 1) - COMBAT_PARAM.HIT_TIME_EPSILON_S;
        const last = final && cast.finished === undefined;
        if (last) cast.finished = now;
        const style = ULT_VISUALS[skill.id]?.contact;
        const heavy = !hits && (skill.power ?? 0) >= C.heavyPower;
        const initial = style ? C[style] : heavy ? C.heavy : C.normal;
        const beat = opening ? initial : now === cast.finished ? C.finish : C.middle;
        if (first || last) {
            const film = particles.find(p => p.seqRun === cast.run && p.part?.filmId === skill.id);
            if (film) this.cuts.set(film, { run: cast.run, life: film.life });
            if (beat.shake > this.pending) {
                this.pending = beat.shake;
                this.focus = targetId;
            }
        }
        const target = agents.find(a => a.id === targetId);
        if (!target) return true;
        const prev = this.bodies.get(target);
        if (prev && now - prev.at < C.bodyGap) {
            // 同一格只留壓縮量最大的姿勢。跨格的重音可打斷中段，不能延長另一個重音。
            if (now === prev.at ? prev.squash >= beat.squash : prev.hold > 0 || beat.hold === 0) return true;
        }
        const source = agents.find(a => a.id === sourceId);
        const direction = source && target.px !== source.px ? Math.sign(source.px - target.px) : target.facing;
        this.bodies.set(target, { at: now, hold: beat.hold, squash: beat.squash, roll: beat.roll * direction });
        return true;
    }

    flashGain(agent: Agent, t: number): number {
        const pose = this.bodies.get(agent);
        return pose && t >= pose.at && t - pose.at < C.bodyGap ? C.flash : 1;
    }

    outlined(agent: Agent, t: number): boolean {
        const pose = this.bodies.get(agent);
        return !!pose && pose.hold > 0 && t >= pose.at && t - pose.at < C.outline;
    }

    /** 借用既有的暈眩姿勢輸出，縮放與旋轉在腳底合成。 */
    apply(agent: Agent, t: number, out: { scaleY: number; rollRad: number }) {
        const pose = this.bodies.get(agent);
        if (!pose) return;
        const age = t - pose.at;
        const release = age - pose.hold;
        if (age < 0 || release >= C.rebound + C.settle) return;
        const k = release <= 0 ? 1 : release < C.rebound
            ? 1 - (1 + C.overshoot) * partAnimEase(release / C.rebound, 'out')
            : -C.overshoot * (1 - partAnimEase((release - C.rebound) / C.settle, 'out'));
        out.scaleY *= 1 - k * pose.squash;
        out.rollRad += k * pose.roll;
    }

    filmGain(p: Particle): number {
        const cut = this.cuts.get(p);
        if (!cut || p.seqRun !== cut.run) return 1;
        const elapsed = cut.life - p.life;
        const u = VisualMath.smoothstep(C.filmHold, C.filmHold + C.filmReturn, elapsed);
        return C.filmMin + (1 - C.filmMin) * u;
    }
}
