// ╔══════════════════════════════════════════════════════════╗
// ║  BladePath — 刀在攻擊動作裡走過的路（ADR 0070）            ║
// ║  職責：每個模型的出手 clip 各取樣一次，記下刀根與刀尖在模型 ║
// ║        空間的位置；給刀光用（UnitTrail）。                 ║
// ║  上游：原型的骨架與 clip；右手插槽（handslot.r）上的頂點   ║
// ║        就是武器；插槽的 +Y 朝刀尖、杖頭，最遠的一點就是它。║
// ║  [ARCH] 一個模型的一個動作只算一次（第一次建實例時，在開門 ║
// ║  之前）；揮擊只有 6 個畫面，刀光要圓就得照動作取樣，       ║
// ║  不能照畫面。                                              ║
// ╚══════════════════════════════════════════════════════════╝
import { AnimationMixer, Vector3, type AnimationClip, type SkinnedMesh } from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { R3D_TRAIL, R3D_UNIT } from '../../../../constants/render3d';
import type { UnitAnimName } from '../../../../data/units/appearance/unitAnim';
import type { UnitPrototype } from './UnitModelSource';

const WEAPON_SLOT = /^handslot\.?r$/;
/** 每一格：刀根 xyz、刀尖 xyz */
const TIP_OFFSET = 3;
const STRIDE = TIP_OFFSET + TIP_OFFSET;
/** 頂點跟著插槽這麼多才算武器的一部分 */
const OWNED = 0.9;
const paths = new WeakMap<UnitPrototype, Partial<Record<UnitAnimName, Float32Array | null>>>();
const at = new Vector3();
const next = new Vector3();

/** from：從握把到尖端的幾成算刀根（unitModels 的 BLADE_FROM） */
export function bladePathOf(prototype: UnitPrototype, anim: UnitAnimName, from: number): Float32Array | null {
    let known = paths.get(prototype);
    if (!known) paths.set(prototype, known = {});
    const clip = prototype.clips[anim];
    return known[anim] ??= clip ? sample(prototype, clip, from) : null;
}

function sample(prototype: UnitPrototype, clip: AnimationClip, from: number): Float32Array | null {
    const root = cloneSkinned(prototype.root);
    let mesh: SkinnedMesh | null = null;
    root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) mesh ??= o as SkinnedMesh; });
    const skinned = mesh as SkinnedMesh | null;
    const slot = skinned ? skinned.skeleton.bones.findIndex((b) => WEAPON_SLOT.test(b.name)) : -1;
    if (!skinned || slot < 0) return null;

    const { position, skinIndex, skinWeight } = skinned.geometry.attributes;
    const intoSlot = skinned.skeleton.boneInverses[slot];
    const tip = new Vector3();
    for (let i = 0; i < position.count; i++) {
        if (skinIndex.getX(i) !== slot || skinWeight.getX(i) < OWNED) continue;
        at.fromBufferAttribute(position, i).applyMatrix4(skinned.bindMatrix).applyMatrix4(intoSlot);
        if (at.y > tip.y) tip.copy(at);
    }
    if (tip.y === 0) return null;

    const steps = R3D_TRAIL.BLADE.STEPS, path = new Float32Array((steps + 1) * STRIDE), bone = skinned.skeleton.bones[slot];
    const mixer = new AnimationMixer(root), action = mixer.clipAction(clip).play();
    for (let i = 0; i <= steps; i++) {
        action.time = clip.duration * Math.min(i / steps, R3D_UNIT.CLIP_END);
        mixer.update(0);
        root.updateMatrixWorld(true);
        at.copy(tip).multiplyScalar(from).applyMatrix4(bone.matrixWorld).toArray(path, i * STRIDE);
        at.copy(tip).applyMatrix4(bone.matrixWorld).toArray(path, i * STRIDE + TIP_OFFSET);
    }
    mixer.uncacheRoot(root);
    skinned.skeleton.dispose();
    return path;
}

/** clip 播到幾成時的刀根與刀尖（模型空間） */
export function bladeAt(path: Float32Array, progress: number, base: Vector3, tip: Vector3): void {
    const last = path.length / STRIDE - 1, x = Math.max(0, Math.min(last, progress * last)), i = Math.min(last - 1, Math.floor(x)), a = i * STRIDE, b = a + STRIDE;
    base.fromArray(path, a).lerp(next.fromArray(path, b), x - i);
    tip.fromArray(path, a + TIP_OFFSET).lerp(next.fromArray(path, b + TIP_OFFSET), x - i);
}
