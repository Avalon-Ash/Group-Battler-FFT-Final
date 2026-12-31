/**
 * HeroActor — 選主角畫面的一隻角色：平常播待機；點技能時照那一招的前搖、連打與收招演一次出手，演完回待機。
 * 快慢和戰場同一套（data/units/appearance/swing.ts），動作之間的過渡秒數也同一張表（R3D_UNIT.BLEND_S）。
 */
import { AnimationClip, AnimationMixer, type AnimationAction, type Object3D } from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { R3D_UNIT } from '../../../constants/render3d';
import { releaseOf, swingAnimOf, swingProgress, type SwingClock } from '../../../data/units/appearance/swing';
import type { Skill } from '../../../types';
import type { UnitPrototype } from '../scene/units/UnitModelSource';

type SwingAnim = ReturnType<typeof swingAnimOf>;

export class HeroActor {
    public readonly body: Object3D;
    private readonly mixer: AnimationMixer;
    private readonly idle: AnimationAction | null;
    /** 同一個動作各兩份：出手到一半又點一招時，舊的停在那一格淡出、新的從頭演 */
    private readonly swings: Partial<Record<SwingAnim, readonly AnimationAction[]>> = {};
    private readonly hasCast: boolean;
    private readonly idleOffsetS: number;
    private swing: { readonly skill: Skill; readonly action: AnimationAction; readonly startS: number; readonly clock: SwingClock } | null = null;
    /** 正在過渡的動作 → 過渡開始時的權重；最後都讓給 target */
    private readonly from = new Map<AnimationAction, number>();
    private target: AnimationAction | null;
    private blendStartS = 0;
    private blendS = 0;

    constructor(prototype: UnitPrototype, idleOffsetS: number) {
        this.body = cloneSkinned(prototype.root);
        this.mixer = new AnimationMixer(this.body);
        this.idleOffsetS = idleOffsetS;
        const { idle, cast } = prototype.clips;
        this.hasCast = cast !== undefined;
        this.idle = idle ? this.mixer.clipAction(idle) : null;
        this.idle?.play();
        this.target = this.idle;
        for (const anim of ['attack', 'cast'] as const) {
            const clip = prototype.clips[anim];
            if (clip) this.swings[anim] = [clip, new AnimationClip(`${clip.name}:again`, clip.duration, clip.tracks)].map((c) => this.mixer.clipAction(c));
        }
    }

    public play(skill: Skill, nowS: number): void {
        // 滑鼠停著已經起手、接著點下去：同一招不從頭來
        if (this.swing?.skill === skill && nowS - this.swing.startS < skill.cast) return;
        const anim = swingAnimOf(skill.tag, this.hasCast);
        const action = this.swings[anim]?.find((a) => a !== this.swing?.action);
        if (!action) return;
        // 前面沒有人可打：照落空演，不停頓
        this.swing = { skill, action, startS: nowS, clock: { tau: 0, windup: skill.cast, release: releaseOf(skill, false) } };
        this.fadeTo(action, R3D_UNIT.BLEND_S[anim], nowS);
    }

    public update(nowS: number): void {
        if (this.swing) {
            const { action, startS, clock } = this.swing;
            const at = swingProgress(nowS - startS - clock.windup, clock);
            action.time = Math.min(at, R3D_UNIT.CLIP_END) * action.getClip().duration;
            if (at >= 1 && this.idle) {
                this.swing = null;
                this.fadeTo(this.idle, R3D_UNIT.BLEND_S.idle, nowS);
            }
        }
        if (this.idle) this.idle.time = ((nowS + this.idleOffsetS) * R3D_UNIT.LOOP_RATE) % this.idle.getClip().duration;
        if (this.from.size > 0) {
            const u = Math.min(1, (nowS - this.blendStartS) / this.blendS);
            const eased = u * u * (3 - 2 * u);
            for (const [action, weight] of this.from) {
                if (action === this.target) action.setEffectiveWeight(weight + (1 - weight) * eased);
                else if (u >= 1) action.stop();
                else action.setEffectiveWeight(weight * (1 - eased));
            }
            if (u >= 1) this.from.clear();
        }
        this.mixer.update(0);
    }

    public dispose(): void {
        this.mixer.stopAllAction();
    }

    private fadeTo(action: AnimationAction, seconds: number, nowS: number): void {
        if (this.target && this.from.size === 0) this.from.set(this.target, 1);
        for (const a of this.from.keys()) this.from.set(a, a.getEffectiveWeight());
        if (!this.from.has(action)) {
            this.from.set(action, 0);
            action.reset().play().setEffectiveWeight(0);
        }
        this.target = action;
        this.blendStartS = nowS;
        this.blendS = seconds;
    }
}
