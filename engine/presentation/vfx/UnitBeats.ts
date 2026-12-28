// ╔══════════════════════════════════════════════════════════╗
// ║  UnitBeats — 出手與挨打那一刻，單位身體的反應（表現狀態）  ║
// ║  職責：swings 記誰在什麼時候放出哪一招（跟隨、收刀從那一刻 ║
// ║        算）；bodies 記誰在什麼時候被從哪一邊打到（後仰、   ║
// ║        壓扁、回彈；腳釘在原地）。                          ║
// ║  上游：VisualSystem（放出去的事件、扣血事件）；奧義的節拍  ║
// ║        由 UltContact 決定後寫進 bodies。UnitPose 讀。      ║
// ║  [ARCH] 只記戰鬥時間，不寫 Agent、不用模擬亂數；時間倒回   ║
// ║  就當沒發生。VFXSystem.reset 清空（ADR 0061、0070）。      ║
// ╚══════════════════════════════════════════════════════════╝
import { ISO_SCALE_Y } from '../../../constants';
import { followSeconds, releaseOf, releaseProgress, strikeSeconds, swingsBlade, type Release, type SwingClock } from '../../../data/units/appearance/swing';
import { BODY_REBOUND, HURT, SHOVE_S, type BodyBeat } from '../../../data/vfx/ult_contact';
import type { GameEngine } from '../../game';
import type { Agent, GameEvent, Skill } from '../../../types';
import { partAnimEase } from './partAnimEase';

interface Swing { at: number; id?: string; tag?: Skill['tag']; windup: number; release: Release }

export interface SwingView {
    tag?: Skill['tag'];
    /** 攻擊／施法 clip 播到幾成 */
    progress: number;
    /** 揮到底了，之後只是收刀：走路可以蓋掉 */
    recovering: boolean;
    readonly clock: SwingClock;
}

class SwingStore {
    private swings = new WeakMap<Agent, Swing>();
    private striking = new WeakSet<Agent>();
    private readonly shown: { -readonly [K in keyof SwingView]: SwingView[K] } = { progress: 0, recovering: false, clock: { tau: 0, windup: 0, release: null } };

    reset(): void { this.swings = new WeakMap(); this.striking = new WeakSet(); }

    /** 每畫一幀呼叫：誰的刀剛開始往下揮，就在匯流排報一次（破風聲） */
    announce(engine: Pick<GameEngine, 'agents' | 'bus'>): void {
        for (const agent of engine.agents) {
            const skill = this.struck(agent);
            if (skill) engine.bus.emit('BLADE_SWUNG', { skill, worldX: agent.px });
        }
    }

    /** 剛開始揮的那一招；一次出手只回傳一次 */
    private struck(agent: Agent): Skill | null {
        const skill = agent.castingSkillIdx === -1 ? null : agent.skills[agent.castingSkillIdx];
        if (!skill || agent.castTimer > strikeSeconds(skill.cast ?? 0)) { this.striking.delete(agent); return null; }
        if (this.striking.has(agent) || !swingsBlade(skill)) return null;
        this.striking.add(agent);
        return skill;
    }

    /** 放出去的事件：普攻只有光束或飛行物事件，其他招有 CAST_FINISH。同一次施放收到兩個事件時同一刻寫同一筆。 */
    released(event: GameEvent, now: number, agents: readonly Agent[]): void {
        const { skill, sourceId, type } = event;
        if (!skill || !sourceId) return;
        const basic = skill.tag === 'BASIC';
        if (!(type === 'CAST_FINISH' || (basic && (type === 'VISUAL_BEAM' || type === 'PROJECTILE_SPAWN')))) return;
        const agent = agents.find((a) => a.id === sourceId);
        if (agent) this.swings.set(agent, { at: now, id: skill.id, tag: skill.tag, windup: skill.cast ?? 0, release: releaseOf(skill, false) });
    }

    /** 又起手了：上一招不管演到哪都作廢，不然這次被取消時會接回去演 */
    drop(agent: Agent): void { this.swings.delete(agent); }

    /** 同一刻真的扣到血：出手的人停一下 */
    landed(event: GameEvent, now: number, agents: readonly Agent[]): void {
        const { skill, sourceId } = event;
        const agent = skill && sourceId ? agents.find((a) => a.id === sourceId) : undefined;
        const swing = agent && this.swings.get(agent);
        if (skill && swing && swing.at === now && swing.id === skill.id) swing.release = releaseOf(skill, true);
    }

    /** 這隻現在放出去之後演到哪；沒有就是 null。回傳的物件重用。 */
    at(agent: Agent, t: number): SwingView | null {
        const swing = this.swings.get(agent);
        if (!swing || t < swing.at) return null;
        const progress = releaseProgress(t - swing.at, swing.release);
        if (progress === null) return null;
        this.shown.tag = swing.tag;
        this.shown.clock.tau = t - swing.at;
        this.shown.clock.windup = swing.windup;
        this.shown.clock.release = swing.release;
        this.shown.progress = progress;
        this.shown.recovering = t - swing.at >= followSeconds(swing.release);
        return this.shown;
    }
}

export interface Blow { at: number; beat: BodyBeat; x: number; y: number; recoveryRate: number }

/** 往地面哪個方向（世界像素座標的 x、未投影的 y） */
interface Shove { at: number; x: number; y: number }

export interface BodyReaction {
    /** 往哪邊倒、倒幾弧度：地面方向（世界像素座標的 x、未投影的 y）乘角度 */
    tiltX: number;
    tiltY: number;
    scaleY: number;
}

class BodyStore {
    private blows = new WeakMap<Agent, Blow>();
    private hurts = new WeakMap<Agent, number>();
    private shoves = new WeakMap<Agent, Shove>();
    private readonly shown = { progress: 0, x: 0, y: 0 };

    constructor(private readonly swings: SwingStore) {}

    reset(): void { this.blows = new WeakMap(); this.hurts = new WeakMap(); this.shoves = new WeakMap(); }

    blow(agent: Agent): Readonly<Blow> | undefined { return this.blows.get(agent); }

    /** 從 source 那一側打到 agent。沒有來源就朝自己背後倒。 */
    hit(agent: Agent, source: Agent | undefined, beat: BodyBeat, now: number, recoveryRate = 1): void {
        const dx = source ? agent.px - source.px : 0, dy = source ? (agent.py - source.py) / ISO_SCALE_Y : 0, far = Math.hypot(dx, dy);
        this.blows.set(agent, { at: now, beat, x: far > 1 ? dx / far : -agent.facing, y: far > 1 ? dy / far : 0, recoveryRate });
        if (agent.castingSkillIdx !== -1 || this.swings.at(agent, now)) return;       // 出手中只後仰；記成受擊動作的話，揮完會倒回來演它的後半
        const was = this.hurts.get(agent);
        // 還在受擊動作裡又被打：從已經縮起來的那一格再來，不先站直
        this.hurts.set(agent, was !== undefined && now >= was && now - was < HURT.SECONDS ? now - HURT.AGAIN_S : now);
    }

    /** 受擊動作播到幾成（先快後慢）；沒有就是 null */
    hurt(agent: Agent, t: number): number | null {
        const at = this.hurts.get(agent);
        if (at === undefined || t < at || t - at >= HURT.SECONDS) return null;
        return 1 - (1 - (t - at) / HURT.SECONDS) ** HURT.EASE;
    }

    /** 被推走或拉過來：格子已經換了，physics 還留著離新位置多遠，往回指的就是移動的方向 */
    shoved(agent: Agent, now: number): void {
        const x = -agent.physics.x, y = -agent.physics.y / ISO_SCALE_Y, far = Math.hypot(x, y);
        if (far > 1) this.shoves.set(agent, { at: now, x: x / far, y: y / far });
    }

    /** 失衡到幾成、往地面哪個方向去；沒有就是 null。回傳的物件重用。 */
    shove(agent: Agent, t: number): Readonly<{ progress: number; x: number; y: number }> | null {
        const shove = this.shoves.get(agent);
        if (!shove || t < shove.at || t - shove.at >= SHOVE_S) return null;
        this.shown.progress = (t - shove.at) / SHOVE_S;
        this.shown.x = shove.x;
        this.shown.y = shove.y;
        return this.shown;
    }

    /** 這一刻身體歪多少（腳底是支點）；沒有反應回 false，out 不動 */
    react(agent: Agent, t: number, out: BodyReaction): boolean {
        const blow = this.blows.get(agent);
        if (!blow) return false;
        const { beat } = blow, age = t - blow.at, release = (age - beat.hold) * blow.recoveryRate;
        if (age < 0 || release >= BODY_REBOUND.rebound + BODY_REBOUND.settle) return false;
        const k = release <= 0 ? 1 : release < BODY_REBOUND.rebound
            ? 1 - (1 + BODY_REBOUND.overshoot) * partAnimEase(release / BODY_REBOUND.rebound, 'out')
            : -BODY_REBOUND.overshoot * (1 - partAnimEase((release - BODY_REBOUND.rebound) / BODY_REBOUND.settle, 'out'));
        out.tiltX = blow.x * beat.tilt * k;
        out.tiltY = blow.y * beat.tilt * k;
        out.scaleY = 1 - k * beat.squash;
        return true;
    }
}

class UnitBeats {
    readonly swings = new SwingStore();
    readonly bodies = new BodyStore(this.swings);

    reset(): void {
        this.swings.reset();
        this.bodies.reset();
    }
}

export const unitBeats = new UnitBeats();
