// ╔══════════════════════════════════════════════════════════╗
// ║ UltContact — 落地驅動鏡頭與音效，扣血驅動受擊者。           ║
// ║ 上游 VisualSystem 的施放編號、落地、同 tick 的 DAMAGE。   ║
// ║ [ARCH] 只記表現狀態，由 VFXSystem.reset 清除。身體的姿勢    ║
// ║ 寫進 UnitBeats.bodies（小招與普攻也寫那裡），本檔只決定     ║
// ║ 哪一下算重音。                                             ║
// ║ 主特效的爆點對齊落地由連續圖配方負責（recipes.mjs 的 hit），║
// ║ 這裡不調它的亮度。                                         ║
// ╚══════════════════════════════════════════════════════════╝
import type { Agent, GameEvent } from '../../../types';
import { COMBAT_PARAM } from '../../../constants';
import { BODY_REBOUND, CONTACT as C, openingBeat } from '../../../data/vfx/ult_contact';
import { impactColor, ultImpactDelay } from '../../../data/vfx/ult_visuals';
import { IMPACT_FX } from '../../../data/vfx/impact_fx';
import { HEX_SIZE } from '../../../constants';
import { hitOffset } from '../../math/HitCadence';
import type { GameEngine } from '../../game';
import type { ImpactStore } from './ImpactStore';
import { unitBeats, type Blow } from './UnitBeats';

interface Cast {
    skillId: string;
    /** 重音落在哪裡（範圍招＝落點格，單體＝目標） */
    pos?: GameEvent['pos'];
    origin?: number;
    victims: Set<string>;
    finished?: number;
}

export class UltContact {
    private readonly casts = new Map<string, Cast>();
    private readonly falls: { cast: Cast; at: number; intensity: number }[] = [];
    /** 奧義寫的最後一下；身體現在的那一下可能是普攻或小招的，不能拿來判斷重音間隔 */
    private blows = new WeakMap<Agent, Readonly<Blow>>();
    private lastShake = -Infinity;
    private pending = 0;
    private focus?: string;
    private landing?: string;

    constructor(private readonly impacts: ImpactStore) {}

    reset() {
        this.casts.clear();
        this.falls.length = 0;
        this.blows = new WeakMap();
        this.lastShake = -Infinity;
        this.pending = 0;
        this.focus = undefined;
        this.landing = undefined;
    }

    start(source: string, skillId: string) {
        this.casts.set(source, { skillId, victims: new Set() });
    }

    /** 單體瞬發沒有 IMPACT_AOE。天降單體從出手時計時，投射物等抵達。 */
    landed(event: GameEvent, now: number) {
        const { skill, sourceId } = event;
        const cast = sourceId && this.casts.get(sourceId);
        if (!cast || skill?.id !== cast.skillId || cast.origin !== undefined) return;
        const beat = openingBeat(skill);
        if (!beat) return;
        if (event.type === 'CAST_FINISH') {
            if (skill.type !== 'SINGLE' || skill.projectileSpeed) return;
            const delay = ultImpactDelay(skill.id);
            if (delay > 0) {
                this.falls.push({ cast, at: now + delay, intensity: beat.shake });
                return;
            }
        }
        if (event.type === 'IMPACT_AOE') cast.pos = { ...event.pos };
        this.open(cast, now, beat.shake, event.targetId);
        if (cast.pos) this.strike(cast, now, skill);
    }

    /** 場景反應（火花、塵浪、衝擊波）：首段與尾段各一次 */
    private strike(cast: Cast, now: number, skill: NonNullable<GameEvent['skill']>) {
        const reach = skill.type === 'AOE' ? (skill.aoeRadius ?? 1) * HEX_SIZE * Math.sqrt(3) : IMPACT_FX.ULT_SINGLE_REACH;
        this.impacts.record(cast.pos!, now, IMPACT_FX.ULT_FORCE, Math.min(reach, IMPACT_FX.ULT_REACH_MAX), impactColor(skill));
    }

    private open(cast: Cast, now: number, intensity: number, targetId?: string) {
        if (cast.origin !== undefined) return;
        cast.origin = now;
        this.accent(intensity, cast.skillId, targetId);
    }

    private accent(intensity: number, skillId: string, targetId?: string) {
        if (intensity > this.pending) {
            this.pending = intensity;
            this.focus = targetId;
            this.landing = skillId;
        }
    }

    /** 同 tick 的多招取最大值，只發一個 ULT（同時驅動 RUMBLE）。 */
    flush(engine: GameEngine) {
        // 對齊 CombatSystem 的延後結算。全吸收時只有無技能欄的 ABSORB，目標消失時沒有事件。
        for (let i = this.falls.length - 1; i >= 0; i--) {
            const fall = this.falls[i];
            if (engine.battleTime < fall.at) continue;
            this.falls.splice(i, 1);
            this.open(fall.cast, engine.battleTime, fall.intensity);
        }
        if (this.pending && engine.battleTime - this.lastShake >= C.cameraGap) {
            engine.bus.emit('CAMERA_IMPACT', { kind: 'ULT', intensity: this.pending, targetId: this.focus, skillId: this.landing });
            // director.update 在傷害之前。這批事件已全部送完，當下消耗，不等下一個 tick。
            engine.director.flushShake(engine);
            this.lastShake = engine.battleTime;
        }
        this.pending = 0;
        this.focus = undefined;
        this.landing = undefined;
    }

    /** 投射物可能先送傷害再送 PROJECTILE_HIT，兩個入口共用同一次落地。 */
    hit(event: GameEvent, now: number, agents: readonly Agent[]): boolean {
        const { skill, sourceId, targetId } = event;
        if (event.type !== 'DAMAGE' || !skill?.id || !sourceId || !targetId ||
            event.text || event.periodicKind || (event.value ?? 0) <= 0) return false;
        const cast = this.casts.get(sourceId);
        if (!cast || cast.skillId !== skill.id) return false;
        const initial = openingBeat(skill);
        if (!initial) return false;
        this.open(cast, now, initial.shake, targetId);
        if (!cast.pos) {
            cast.pos = { ...event.pos };
            this.strike(cast, now, skill);
        }
        const hits = skill.hits;
        const end = hits ? (cast.origin ?? now) + hitOffset(hits, hits.count - 1) : Infinity;
        const last = now >= end - COMBAT_PARAM.HIT_TIME_EPSILON_S && cast.finished === undefined;
        if (last) {
            cast.finished = now;
            this.accent(C.finish.shake, cast.skillId, targetId);
            if (hits) this.strike(cast, now, skill);
        }
        const target = agents.find(a => a.id === targetId);
        if (!target) return true;
        const beat = now === cast.finished ? C.finish : cast.victims.has(targetId) ? C.middle : initial;
        cast.victims.add(targetId);
        const prev = this.blows.get(target);
        if (prev && now - prev.at < C.bodyGap) {
            if (now === prev.at ? prev.beat.squash >= beat.squash : prev.beat.hold > 0 || beat.hold === 0) return true;
        }
        // 尾擊前不足一個回彈行程時縮短中段，保留最後一個間隔回到原姿勢。
        const remaining = end - now;
        if (beat === C.middle && remaining <= BODY_REBOUND.rebound) return true;
        const recoveryRate = beat === C.middle ? Math.max(1, (BODY_REBOUND.rebound + BODY_REBOUND.settle) / remaining) : 1;
        unitBeats.bodies.hit(target, agents.find(a => a.id === sourceId), beat, now, recoveryRate);
        this.blows.set(target, unitBeats.bodies.blow(target)!);
        return true;
    }

    outlined(agent: Agent, t: number): boolean {
        const blow = this.blows.get(agent);
        return !!blow && blow.beat.hold > 0 && t >= blow.at && t - blow.at < C.outline;
    }
}
