// ╔══════════════════════════════════════════════════════════╗
// ║  UnitModelSource — 單位模型原型的介面（場景層與載入的接縫）║
// ║  職責：UnitLayer 只認這個介面：給檔名、拿原型（或還沒好）。║
// ║        真的載入與合併在 UnitModelStore（GLTFLoader，只在   ║
// ║        瀏覽器跑）；node 測試給假的原型就能驗場景層。       ║
// ║  [ARCH] 原型不進場景：每隻單位用 SkeletonUtils.clone 複製  ║
// ║  一份骨架（幾何共用），材質每隻各複製一份（貼圖共用），    ║
// ║  才能各自淡出、閃白。                                      ║
// ╚══════════════════════════════════════════════════════════╝

import type { AnimationClip, MeshToonMaterial, Object3D } from 'three';
import type { UnitAnimName } from '../../../../data/units/appearance/selectSpriteFrame';

export interface UnitPrototype {
    /** 原型的根：底下是骨架與合併好的 SkinnedMesh（合併成功時只有一個）。模型空間：腳底在原點、面向 +Z */
    readonly root: Object3D;
    /** 這個職業的動作 → clip（照型錄 UNIT_MODEL_CLIPS 從檔案裡找好的；找不到的動作不在表裡） */
    readonly clips: Readonly<Partial<Record<UnitAnimName, AnimationClip>>>;
    /** 原型的材質；單位各自複製一份 */
    readonly material: MeshToonMaterial;
    /** 合併時留下沒併的零件數（0＝整隻是一個網格） */
    readonly kept: number;
    readonly triangles: number;
}

export interface UnitModelSource {
    /**
     * 拿這個檔（型錄 resolveUnitModel 給的檔名）的原型。
     * 還沒載好回 null；第一次問就開始載，同一個檔不重複發請求。載入或合併失敗也回 null，並算進 failed。
     */
    get(file: string): UnitPrototype | null;
    /** 載入失敗的檔數（探針回報；不是 0 就代表有單位永遠畫不出來） */
    readonly failed: number;
}
