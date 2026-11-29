// ╔══════════════════════════════════════════════════════════╗
// ║  UnitMerge — 把一隻角色的子網格併成一個骨架網格            ║
// ║  職責：KayKit 的角色是幾個骨架網格（身體各部）加幾個掛在   ║
// ║        骨頭上的剛性零件（武器、頭盔、披風），全部共用一個  ║
// ║        材質與貼圖，所以可以併成一個 SkinnedMesh：一隻一個  ║
// ║        draw call。                                         ║
// ║  上游：從試作頁 proto3d/unitMerge.ts 搬來，這裡是正本      ║
// ║        （描邊外殼 buildOutlineGeometry 不搬）。            ║
// ║  [ARCH] 只有「同一組骨頭、同一個材質」才併；不相容的留著   ║
// ║  不併並回報（開案書 §4.7）。前提是骨架在綁定姿勢           ║
// ║  （還沒播動作）。                                          ║
// ╚══════════════════════════════════════════════════════════╝

import type { Object3D, SkinnedMesh } from 'three';

export interface MergedUnit {
    /** 角色的根（含骨架）；裡面只剩一個合併後的 SkinnedMesh，沒併的零件照原樣留著 */
    root: Object3D;
    mesh: SkinnedMesh;
    /** 併了幾個子網格、留下幾個沒併 */
    merged: number;
    kept: number;
    triangles: number;
}

/**
 * @param root GLTFLoader 載入後的場景根（還沒播任何動作）
 * @param show 要留下的網格節點名；null＝檔案裡的網格全部留下（套皮膚的匯出檔）
 * @returns 沒有骨架網格、或合併失敗時回 null
 */
export function mergeUnit(root: Object3D, show: readonly string[] | null): MergedUnit | null {
    void root;
    void show;
    throw new Error('mergeUnit: not implemented');
}
