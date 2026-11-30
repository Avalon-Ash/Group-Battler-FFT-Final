// ╔══════════════════════════════════════════════════════════╗
// ║  UnitMerge — 把一隻角色的子網格併成一個骨架網格            ║
// ║  職責：KayKit 的角色是幾個骨架網格（身體各部）加幾個掛在   ║
// ║        骨頭上的剛性零件（武器、頭盔、披風），全部共用一個  ║
// ║        材質與貼圖，所以可以併成一個 SkinnedMesh：一隻一個  ║
// ║        draw call。                                         ║
// ║  上游：從試作頁 proto3d/unitMerge.ts 搬來，這裡是正本      ║
// ║        （描邊外殼 buildOutlineGeometry 不搬）。            ║
// ║  [ARCH] 頂點色（匯出管線烘的遮蔽，COLOR_0）一併帶過來；    ║
// ║  沒有頂點色的零件補白色（1＝不遮蔽），所以合併後每個網格    ║
// ║  都有 color 屬性，單位材質（UnitMaterial）才不會讀到 0。    ║
// ║  [ARCH] 只有「同一組骨頭、同一個材質」才併；不相容的留著   ║
// ║  不併並回報（開案書 §4.7）。前提是骨架在綁定姿勢           ║
// ║  （還沒播動作）。                                          ║
// ╚══════════════════════════════════════════════════════════╝

import {
    Bone,
    BufferAttribute,
    BufferGeometry,
    Matrix4,
    Mesh,
    Object3D,
    Skeleton,
    SkinnedMesh,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface MergedUnit {
    /** 角色的根（含骨架）；裡面只剩一個合併後的 SkinnedMesh，沒併的零件照原樣留著 */
    root: Object3D;
    mesh: SkinnedMesh;
    /** 併了幾個子網格、留下幾個沒併 */
    merged: number;
    kept: number;
    triangles: number;
}

const SKIN_ITEM_SIZE = 4;
/** 合併後的頂點色一律是 RGB 三個分量（來源是 RGBA 時丟掉 alpha：單位的透明度只來自材質） */
const COLOR_ITEM_SIZE = 3;
/** 來源沒有頂點色時補的值：1＝這個頂點沒有遮蔽 */
const COLOR_OPEN = 1;

/** 頂點色轉成 RGB 的 Float32；來源沒有就全補 COLOR_OPEN */
function plainColor(src: BufferGeometry): BufferAttribute {
    const count = src.getAttribute('position').count;
    const attr = src.getAttribute('color');
    const out = new Float32Array(count * COLOR_ITEM_SIZE);
    for (let i = 0; i < count; i++) {
        for (let c = 0; c < COLOR_ITEM_SIZE; c++) out[i * COLOR_ITEM_SIZE + c] = attr ? attr.getComponent(i, c) : COLOR_OPEN;
    }
    return new BufferAttribute(out, COLOR_ITEM_SIZE);
}

/** 取出只含合併需要的屬性的幾何副本（位置、法線、UV、頂點色、骨頭索引與權重都轉成一致的型別） */
function plainGeometry(src: BufferGeometry): BufferGeometry {
    const geo = new BufferGeometry();
    const copy = (name: string, itemSize: number) => {
        const attr = src.getAttribute(name);
        if (!attr) return false;
        const out = new Float32Array(attr.count * itemSize);
        for (let i = 0; i < attr.count; i++) {
            for (let c = 0; c < itemSize; c++) out[i * itemSize + c] = attr.getComponent(i, c);
        }
        geo.setAttribute(name, new BufferAttribute(out, itemSize));
        return true;
    };
    copy('position', 3);
    if (!copy('normal', 3)) geo.computeVertexNormals();
    if (!copy('uv', 2)) {
        geo.setAttribute('uv', new BufferAttribute(new Float32Array(src.getAttribute('position').count * 2), 2));
    }
    geo.setAttribute('color', plainColor(src));
    const index = src.getIndex();
    if (index) geo.setIndex(Array.from(index.array as ArrayLike<number>));
    return geo;
}

/** 兩個骨架是不是同一組骨頭（SkeletonUtils.clone 會給每個網格各一個 Skeleton 物件，骨頭本身是共用的） */
function sameBones(a: Skeleton, b: Skeleton): boolean {
    return a.bones.length === b.bones.length && a.bones.every((bone, i) => bone === b.bones[i]);
}

/** 往上找最近的骨頭祖先 */
function parentBone(obj: Object3D): Bone | null {
    for (let p = obj.parent; p; p = p.parent) {
        if ((p as Bone).isBone) return p as Bone;
    }
    return null;
}

/**
 * @param root GLTFLoader 載入後的場景根（還沒播任何動作）
 * @param show 要留下的網格節點名；null＝檔案裡的網格全部留下（套皮膚的匯出檔）
 * @returns 沒有骨架網格、或合併失敗時回 null
 */
export function mergeUnit(root: Object3D, show: readonly string[] | null): MergedUnit | null {
    root.updateMatrixWorld(true);
    const wanted = show ? new Set(show) : null;
    const skinned: SkinnedMesh[] = [];
    const rigid: Mesh[] = [];
    const drop: Object3D[] = [];
    root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        if (wanted && !wanted.has(o.name)) drop.push(o);
        else if ((o as SkinnedMesh).isSkinnedMesh) skinned.push(o as SkinnedMesh);
        else rigid.push(mesh);
    });
    for (const o of drop) o.removeFromParent();
    const base = skinned[0];
    if (!base) return null;
    const skeleton = base.skeleton;
    const material = base.material;
    // 骨架網格的頂點在「綁定空間」：綁定空間 → 世界 = bindMatrix（綁定姿勢下）
    // （不讀 base.bindMatrixInverse：attached 模式下它每幀被改成世界矩陣的反矩陣）
    const worldToBind = base.bindMatrix.clone().invert();
    const xform = new Matrix4();

    const parts: BufferGeometry[] = [];
    const absorbed: Object3D[] = [];
    let kept = 0;

    for (const s of skinned) {
        if (!sameBones(s.skeleton, skeleton) || s.material !== material) {
            kept++;
            continue;
        }
        const geo = plainGeometry(s.geometry);
        // 各部位的 bindMatrix 可能不同：統一換到 base 的綁定空間
        geo.applyMatrix4(xform.multiplyMatrices(worldToBind, s.bindMatrix));
        const skinIndex = s.geometry.getAttribute('skinIndex');
        const skinWeight = s.geometry.getAttribute('skinWeight');
        const idx = new Uint16Array(skinIndex.count * SKIN_ITEM_SIZE);
        const wgt = new Float32Array(skinWeight.count * SKIN_ITEM_SIZE);
        for (let i = 0; i < skinIndex.count; i++) {
            for (let c = 0; c < SKIN_ITEM_SIZE; c++) {
                idx[i * SKIN_ITEM_SIZE + c] = skinIndex.getComponent(i, c);
                wgt[i * SKIN_ITEM_SIZE + c] = skinWeight.getComponent(i, c);
            }
        }
        geo.setAttribute('skinIndex', new BufferAttribute(idx, SKIN_ITEM_SIZE));
        geo.setAttribute('skinWeight', new BufferAttribute(wgt, SKIN_ITEM_SIZE));
        parts.push(geo);
        absorbed.push(s);
    }

    for (const r of rigid) {
        const bone = parentBone(r);
        const boneIndex = bone ? skeleton.bones.indexOf(bone) : -1;
        if (boneIndex < 0 || r.material !== material) {
            kept++;
            continue;
        }
        const geo = plainGeometry(r.geometry);
        // 綁定姿勢下的世界位置 → 綁定空間；之後跟著那根骨頭動
        geo.applyMatrix4(xform.multiplyMatrices(worldToBind, r.matrixWorld));
        const count = geo.getAttribute('position').count;
        const idx = new Uint16Array(count * SKIN_ITEM_SIZE);
        const wgt = new Float32Array(count * SKIN_ITEM_SIZE);
        for (let i = 0; i < count; i++) {
            idx[i * SKIN_ITEM_SIZE] = boneIndex;
            wgt[i * SKIN_ITEM_SIZE] = 1;
        }
        geo.setAttribute('skinIndex', new BufferAttribute(idx, SKIN_ITEM_SIZE));
        geo.setAttribute('skinWeight', new BufferAttribute(wgt, SKIN_ITEM_SIZE));
        parts.push(geo);
        absorbed.push(r);
    }

    const mergedGeo = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!mergedGeo) return null;

    const mesh = new SkinnedMesh(mergedGeo, material);
    mesh.name = 'UnitMerged';
    base.parent?.add(mesh);
    mesh.bind(skeleton, base.bindMatrix);
    for (const o of absorbed) o.removeFromParent();

    const index = mergedGeo.getIndex();
    const triangles = (index ? index.count : mergedGeo.getAttribute('position').count) / 3;
    return { root, mesh, merged: absorbed.length, kept, triangles };
}
