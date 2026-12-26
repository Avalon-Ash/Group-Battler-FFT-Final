// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeOrder — 特效四邊形的批次重排（ADR 0078）            ║
// ║  職責：決定畫的次序。同一種混合的盡量併成一批，省掉繪製與  ║
// ║        換貼圖；結果和照紀錄一筆一筆畫相同。                ║
// ║  上游：BridgeGeometry.build（已裁切的外框）。               ║
// ║  [ARCH] 只有兩種情形可以越過前面的批：畫面上沒有互相蓋到   ║
// ║  （先後不影響任何像素），或兩邊都是 screen（可交換）。      ║
// ║  [ARCH] 蓋不蓋得到用格子遮罩判斷，只會多算不會漏算：       ║
// ║  座標超出遮罩範圍時繞回來，頂多少併一點。                  ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_BRIDGE } from '../../../constants/render3d';
import { BridgeBlend, BridgeSegment, type BridgeFrame, type BridgeQuad } from '../../renderers/bridge/BridgeFrame';

/** 一格多大（2D 世界 px）、遮罩幾欄幾列（都是 2 的次方，繞回用位元與）：1280 × 1024 px 內不繞回 */
const CELL_W = 10, CELL_H = 8;
const COLS = 128, ROWS = 128;
/** 一個字（Uint32）放 2^WORD_SHIFT 欄 */
const WORD_SHIFT = 5;
const WORD_MASK = (1 << WORD_SHIFT) - 1;
const WORDS_PER_ROW = COLS >> WORD_SHIFT;
const ALL_COLUMNS = 0xffffffff;
/** 批次遮罩一次至少配幾批 */
const MIN_BATCHES = 16;
const WORDS = WORDS_PER_ROW * ROWS;
/** 每筆外框：左、上、右、下各在第幾個 */
const BOX = { LEFT: 0, TOP: 1, RIGHT: 2, BOTTOM: 3 } as const;
export const BOX_SIZE = Object.keys(BOX).length;

/** 寫第 i 筆的外框（2D 世界座標） */
export function writeBox(boxes: Float64Array, i: number, left: number, top: number, right: number, bottom: number): void {
    const o = i * BOX_SIZE;
    boxes[o + BOX.LEFT] = left;
    boxes[o + BOX.TOP] = top;
    boxes[o + BOX.RIGHT] = right;
    boxes[o + BOX.BOTTOM] = bottom;
}

/** 這筆寫不寫深度：障礙物的不透明度混合才寫（單位被它擋住的部分才有深度可比） */
export function bridgeWritesDepth(q: Pick<BridgeQuad, 'segment' | 'blend'>): boolean {
    return q.segment === BridgeSegment.OBSTACLE && q.blend === BridgeBlend.OVER;
}

interface Batch {
    screen: boolean;
    depth: boolean;
    images: CanvasImageSource[];
    head: number;
    tail: number;
}

/** 重排只在同一個畫序區間內進行（BridgeSequence）。 */
export class BridgeOrder {
    private readonly batches: Batch[] = [];
    private masks = new Uint32Array(0);
    /** 同一批裡的下一筆（−1＝沒有） */
    private next = new Int32Array(0);
    /** 這一筆蓋到的格：蓋到的字在遮罩一批裡的位置與位元（前 coverCount 個） */
    private readonly coverAt = new Uint16Array(WORDS);
    private readonly coverBits = new Uint32Array(WORDS);
    private readonly rowBits = new Uint32Array(WORDS_PER_ROW);
    private coverCount = 0;

    /**
     * [from, count) 是可在內部安全合批的區間；不跨其他資料緩衝的畫序。
     * @param boxes 每筆在 2D 世界座標的外框（BOX_SIZE 個數一筆；寬或高是 0＝不畫任何像素）
     * @param order 寫出：第 i 個畫的是紀錄的第幾筆
     */
    public arrange(frame: BridgeFrame, count: number, boxes: Float64Array, order: Uint32Array, from = 0): void {
        if (this.next.length < count) this.next = new Int32Array(order.length);
        const { batches, next } = this;
        let used = 0;
        for (let i = from; i < count; i++) {
            const q = frame.at(i);
            const screen = q.blend === BridgeBlend.SCREEN;
            const depth = bridgeWritesDepth(q);
            this.cover(boxes, i * BOX_SIZE);
            let pick = -1;
            for (let b = used - 1; b >= 0; b--) {
                const batch = batches[b];
                if (batch.screen === screen && batch.depth === depth) {
                    if (batch.images.includes(q.image)) { pick = b; break; }
                    if (pick < 0 && batch.images.length < R3D_BRIDGE.BATCH_TEXTURES) pick = b;
                }
                if (!(screen && batch.screen) && this.overlaps(b)) break;
            }
            if (pick < 0) {
                pick = used++;
                const batch = batches[pick] ??= { screen, depth, images: [], head: -1, tail: -1 };
                batch.screen = screen;
                batch.depth = depth;
                batch.images.length = 0;
                batch.head = batch.tail = -1;
                if (this.masks.length < used * WORDS) {
                    const grown = new Uint32Array(Math.max(used * 2, MIN_BATCHES) * WORDS);
                    grown.set(this.masks);
                    this.masks = grown;
                }
                this.masks.fill(0, pick * WORDS, used * WORDS);
            }
            const batch = batches[pick];
            if (!batch.images.includes(q.image)) batch.images.push(q.image);
            if (batch.tail < 0) batch.head = i;
            else next[batch.tail] = i;
            batch.tail = i;
            next[i] = -1;
            this.mark(pick);
        }
        let at = from;
        for (let b = 0; b < used; b++) {
            for (let i = batches[b].head; i >= 0; i = next[i]) order[at++] = i;
            batches[b].images.length = 0;
        }
    }

    /** 算出這筆外框蓋到哪些格；多數只有幾十 px 寬，一列只碰一兩個字 */
    private cover(boxes: Float64Array, o: number): void {
        const { rowBits, coverAt, coverBits } = this;
        const left = boxes[o + BOX.LEFT], top = boxes[o + BOX.TOP], right = boxes[o + BOX.RIGHT], bottom = boxes[o + BOX.BOTTOM];
        const c0 = Math.floor(left / CELL_W), c1 = Math.floor(right / CELL_W);
        const r0 = Math.floor(top / CELL_H), r1 = Math.floor(bottom / CELL_H);
        this.coverCount = 0;
        if (left === right || top === bottom) return;
        const all = c1 - c0 + 1 >= COLS;
        for (let w = 0; w < WORDS_PER_ROW; w++) rowBits[w] = all ? ALL_COLUMNS : 0;
        if (!all) for (let c = c0; c <= c1; c++) {
            const col = c & (COLS - 1);
            rowBits[col >> WORD_SHIFT] |= 1 << (col & WORD_MASK);
        }
        const last = Math.min(r1, r0 + ROWS - 1);
        let n = 0;
        for (let w = 0; w < WORDS_PER_ROW; w++) {
            const bits = rowBits[w];
            if (bits === 0) continue;
            for (let r = r0; r <= last; r++) {
                coverAt[n] = (r & (ROWS - 1)) * WORDS_PER_ROW + w;
                coverBits[n++] = bits;
            }
        }
        this.coverCount = n;
    }

    private overlaps(batch: number): boolean {
        const { masks, coverAt, coverBits, coverCount } = this;
        const base = batch * WORDS;
        for (let k = 0; k < coverCount; k++) if ((masks[base + coverAt[k]] & coverBits[k]) !== 0) return true;
        return false;
    }

    private mark(batch: number): void {
        const { masks, coverAt, coverBits, coverCount } = this;
        const base = batch * WORDS;
        for (let k = 0; k < coverCount; k++) masks[base + coverAt[k]] |= coverBits[k];
    }
}
