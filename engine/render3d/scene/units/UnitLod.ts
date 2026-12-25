// ╔══════════════════════════════════════════════════════════╗
// ║  UnitLod — 單位的細節層級（ADR 0080）                       ║
// ║  職責：讀檔裡附的各級索引（mesh.extras.lods，               ║
// ║        tools/assets/units/lite.mjs 附的），接在原本的索引   ║
// ║        後面；每幀照螢幕上的大小挑「誤差不到幾個像素」的     ║
// ║        最粗一級，換的只是畫索引的哪一段。                   ║
// ║  上游：UnitModelStore 載入時建立；UnitLayer.sync 每幀挑。   ║
// ║  [ARCH] 頂點共用，所以骨架、合批、輪廓都不用知道有幾級：    ║
// ║  共用這份頂點的幾何（合批、剪影、輪廓）要共用同一個         ║
// ║  drawRange 物件（shareDetail），改一次全部跟著換。          ║
// ║  [ARCH] 相機是正交的，同一個檔的單位在畫面上一樣大，所以    ║
// ║  每個檔每幀只挑一次。影子照影子圖的解析度另挑一級。         ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferAttribute, type BufferGeometry, type Mesh } from 'three';
import type { GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { R3D_UNIT } from '../../../../constants/render3d';

/** 一級：索引的哪一段、和這個檔最細那級最多差多少（模型空間的長度） */
interface UnitLevel {
    readonly start: number;
    readonly count: number;
    readonly error: number;
}

const FULL: UnitLevel = { start: 0, count: Infinity, error: 0 };

/** 誤差在畫面上不到 R3D_UNIT.LOD_ERROR_PX 的最粗一級（levels 由細到粗） */
export function pickLevel(levels: readonly UnitLevel[], pxPerUnit: number): UnitLevel {
    for (let i = levels.length - 1; i > 0; i--) {
        if (levels[i].error * pxPerUnit <= R3D_UNIT.LOD_ERROR_PX) return levels[i];
    }
    return levels[0];
}

export class UnitDetail {
    private body: UnitLevel;
    private shadow: UnitLevel;

    /** @param levels 由細到粗，第一級是原本的索引 @param range 這份頂點的幾何共用的 drawRange */
    constructor(private readonly levels: readonly UnitLevel[], private readonly range: BufferGeometry['drawRange']) {
        this.body = this.shadow = levels[0];
        this.use(this.body);
    }

    /** @param viewPx 模型空間的 1 單位在畫面緩衝上是幾個像素 @param shadowPx 在影子圖上是幾個像素 */
    public select(viewPx: number, shadowPx: number): void {
        this.body = pickLevel(this.levels, viewPx);
        this.shadow = pickLevel(this.levels, shadowPx);
        this.use(this.body);
    }

    /** 這個網格投影子時換成影子那一級，投完換回來 */
    public castWithShadowLevel(mesh: Mesh): void {
        mesh.onBeforeShadow = () => this.use(this.shadow);
        mesh.onAfterShadow = () => this.use(this.body);
    }

    private use(level: UnitLevel): void {
        this.range.start = level.start;
        this.range.count = level.count;
    }
}

/** 借用 source 頂點的幾何跟著它換級 */
export function shareDetail(geometry: BufferGeometry, source: BufferGeometry): void {
    geometry.drawRange = source.drawRange;
}

/** 把檔裡附的各級索引接到 geometry（合併後的單位，頂點順序和檔裡相同）的索引後面；檔裡沒附就只有原本那一級 */
export async function loadUnitDetail(geometry: BufferGeometry, parser: GLTFParser): Promise<UnitDetail> {
    const extra = (parser.json as { meshes: { extras?: { lods?: { accessor: number; error: number }[] } }[] }).meshes[0].extras?.lods ?? [];
    const index = geometry.getIndex();
    if (!index || extra.length === 0) return new UnitDetail([FULL], geometry.drawRange);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    const parts = [index, ...await Promise.all(extra.map((l) => parser.getDependency('accessor', l.accessor) as Promise<BufferAttribute>))];
    const joined = new (index.array instanceof Uint16Array ? Uint16Array : Uint32Array)(parts.reduce((n, p) => n + p.count, 0));
    let at = 0;
    const levels = parts.map((part, i) => {
        joined.set(part.array, at);
        const level = { start: at, count: part.count, error: i === 0 ? 0 : extra[i - 1].error * size };
        at += part.count;
        return level;
    });
    geometry.setIndex(new BufferAttribute(joined, 1));
    return new UnitDetail(levels, geometry.drawRange);
}
