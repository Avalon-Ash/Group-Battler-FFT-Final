// ╔══════════════════════════════════════════════════════════╗
// ║  instanceUpload — 實例資料沒變就不重送                     ║
// ║  職責：每幀重寫的實例屬性，內容和上次送的一樣時不標記更新。║
// ║  上游：TerrainMesh、GroundCover、ObstacleLayer、UnitBatches║
// ║        、HeadMarks、AmbientFall 每幀寫完陣列之後呼叫。     ║
// ║  [ARCH] 比對的底本是上次整份送出去的內容（不只用到的前段），║
// ║        所以筆數先減後增也不會讀到顯示卡上沒有的資料。      ║
// ╚══════════════════════════════════════════════════════════╝

import type { BufferAttribute } from 'three';

const sent = new WeakMap<BufferAttribute, Float32Array>();

/**
 * @param count 這一幀用到幾個實例（後面的不比）
 * @returns 有沒有標記更新
 */
export function uploadIfChanged(attribute: BufferAttribute, count: number): boolean {
    const now = attribute.array as Float32Array;
    const used = count * attribute.itemSize;
    let last = sent.get(attribute);
    if (last) {
        let i = 0;
        while (i < used && last[i] === now[i]) i++;
        if (i === used) return false;
    } else {
        last = new Float32Array(now.length);
        sent.set(attribute, last);
    }
    last.set(now);
    attribute.needsUpdate = true;
    return true;
}
