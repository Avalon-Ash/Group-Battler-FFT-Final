// ╔══════════════════════════════════════════════════════════╗
// ║  HeadPoint — 模型的頭頂在頭骨座標的哪裡                    ║
// ║  職責：量一次「頭骨到頭頂（含頭髮、帽子）」的高度，給頭頂  ║
// ║        標記跟著頭走（HeadMarks）。                         ║
// ║  上游：原型的骨架；多半由頭骨帶動的頂點就是頭。            ║
// ║  [ARCH] 一個模型只算一次（第一次建實例時，在開門之前）。   ║
// ╚══════════════════════════════════════════════════════════╝
import { Vector3, type SkinnedMesh } from 'three';
import { R3D_HEAD_MARK } from '../../../../constants/render3d';
import type { UnitPrototype } from './UnitModelSource';

export const HEAD_BONE = 'head';
const tops = new WeakMap<UnitPrototype, number | null>();
const at = new Vector3();

/** 頭骨座標裡的頭頂高度（模型單位）；沒有頭骨回 null */
export function headTopOf(prototype: UnitPrototype): number | null {
    let top = tops.get(prototype);
    if (top === undefined) tops.set(prototype, top = measure(prototype));
    return top;
}

function measure(prototype: UnitPrototype): number | null {
    let mesh: SkinnedMesh | null = null;
    prototype.root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) mesh ??= o as SkinnedMesh; });
    const skinned = mesh as SkinnedMesh | null;
    const head = skinned ? skinned.skeleton.bones.findIndex((b) => b.name === HEAD_BONE) : -1;
    if (!skinned || head < 0) return null;
    const { position, skinIndex, skinWeight } = skinned.geometry.attributes, intoHead = skinned.skeleton.boneInverses[head];
    const heights: number[] = [];
    for (let i = 0; i < position.count; i++) {
        let owned = 0;
        for (let k = 0; k < skinIndex.itemSize; k++) if (skinIndex.getComponent(i, k) === head) owned += skinWeight.getComponent(i, k);
        if (owned < R3D_HEAD_MARK.HEAD_OWNED) continue;
        heights.push(at.fromBufferAttribute(position, i).applyMatrix4(skinned.bindMatrix).applyMatrix4(intoHead).y);
    }
    if (heights.length === 0) return null;
    // 不取最高的一點：一根翹起來的頭髮不算頭頂
    heights.sort((a, b) => a - b);
    return heights[Math.floor((heights.length - 1) * R3D_HEAD_MARK.TOP_QUANTILE)];
}
