import { AnimationClip, Bone, Group, MeshToonMaterial, NumberKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import { HeroActor } from '../engine/render3d/preview/HeroActor';
import type { UnitPrototype } from '../engine/render3d/scene/units/UnitModelSource';
import { followSeconds, releaseOf, SWING } from '../data/units/appearance/swing';
import { factorySkills } from '../engine/core/MatchSnapshot';
import type { Skill } from '../types';

/** 每個動作把同一根骨頭放在不同的高度：看高度就知道在演哪個；出手另外讓 z 跟著播到幾成走 */
const AT = { idle: 0, attack: 10, cast: 20 } as const;
const CLIP_S = 2;
const clip = (name: keyof typeof AT): AnimationClip => new AnimationClip(name, CLIP_S, [
    new NumberKeyframeTrack('hand.position[y]', [0, CLIP_S], [AT[name], AT[name]]),
    new NumberKeyframeTrack('hand.position[z]', [0, CLIP_S], [0, name === 'idle' ? 0 : 1]),
]);
function actorWith(...names: (keyof typeof AT)[]) {
    const root = new Group();
    const bone = new Bone();
    bone.name = 'hand';
    root.add(bone);
    const prototype: UnitPrototype = { root, clips: Object.fromEntries(names.map((n) => [n, clip(n)])), material: new MeshToonMaterial(), kept: 0, triangles: 0 };
    const actor = new HeroActor(prototype, 0);
    const hand = actor.body.getObjectByName('hand')!;
    return { actor, at: (s: number) => { actor.update(s); return hand.position; } };
}
const skillWith = (tag: Skill['tag'], test: (s: Skill) => boolean = () => true): Skill => factorySkills().find((s) => s.tag === tag && s.cast > 0.3 && test(s))!;
const START = 5;

describe('HeroActor：選主角畫面的出手示範', () => {
    it('普攻揮武器、其他招施法；沒有施法動作的職業都揮武器', () => {
        const mage = actorWith('idle', 'attack', 'cast');
        const ult = skillWith('ULT'), basic = skillWith('BASIC');
        mage.at(START);
        mage.actor.play(ult, START);
        expect(mage.at(START + ult.cast).y).toBeCloseTo(AT.cast);
        const other = actorWith('idle', 'attack', 'cast');
        other.at(START);
        other.actor.play(basic, START);
        expect(other.at(START + basic.cast).y).toBeCloseTo(AT.attack);
        const tank = actorWith('idle', 'attack');
        tank.at(START);
        tank.actor.play(ult, START);
        expect(tank.at(START + ult.cast).y).toBeCloseTo(AT.attack);
    });

    it('前搖走完剛好是打到的那一格，收完招回待機', () => {
        const { actor, at } = actorWith('idle', 'attack');
        const ult = skillWith('ULT', (s) => s.hits !== undefined);
        at(START);
        actor.play(ult, START);
        expect(at(START + ult.cast).z).toBeCloseTo(SWING.CONTACT);
        const follow = START + ult.cast + followSeconds(releaseOf(ult, false));
        expect(at(follow - 0.01).y).toBeCloseTo(AT.attack);
        at(follow + 1);
        expect(at(follow + 2).y).toBeCloseTo(AT.idle);
    });

    it('起手中再點同一招不從頭來；換一招會從現在的姿勢接過去', () => {
        const { actor, at } = actorWith('idle', 'attack', 'cast');
        const ult = skillWith('ULT'), basic = skillWith('BASIC');
        at(START);
        actor.play(ult, START);
        const half = START + ult.cast / 2;
        const before = at(half).z;
        actor.play(ult, half);
        expect(at(half).z).toBeCloseTo(before);
        actor.play(basic, half);
        expect(at(half).y).toBeCloseTo(AT.cast);
        expect(at(half + basic.cast).y).toBeCloseTo(AT.attack);
    });
});
