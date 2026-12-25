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

/** 一格多大（2D 世界 px）、遮罩幾欄（32 的倍數）幾列（2 的次方）：1280 × 768 px 內不繞回 */
const CELL_W = 10, CELL_H = 8;
const COLS = 128, ROWS = 96;
/** 一個字（Uint32）放幾欄 */
const WORD_BITS = 32;
const WORDS_PER_ROW = COLS / WORD_BITS;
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

export class BridgeOrder {
    private readonly batches: Batch[] = [];
    private masks = new Uint32Array(0);
    /** 同一批裡的下一筆（−1＝沒有） */
    private next = new Int32Array(0);
    /** 這一筆蓋到的格：每列用到的字與位元 */
    private readonly rowBits = new Uint32Array(WORDS_PER_ROW);
    private rowFrom = 0;
    private rowCount = 0;

    /**
     * @param boxes 每筆在 2D 世界座標的外框（BOX_SIZE 個數一筆；寬或高是 0＝不畫任何像素）
     * @param order 寫出：第 i 個畫的是紀錄的第幾筆
     */
    public arrange(frame: BridgeFrame, count: number, boxes: Float64Array, order: Uint32Array): void {
        if (this.next.length < count) this.next = new Int32Array(order.length);
        const { batches, next } = this;
        let used = 0;
        for (let i = 0; i < count; i++) {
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
        let at = 0;
        for (let b = 0; b < used; b++) {
            for (let i = batches[b].head; i >= 0; i = next[i]) order[at++] = i;
            batches[b].images.length = 0;
        }
    }

    /** 算出這筆外框蓋到哪些格（列的起點與數量、每列的位元） */
    private cover(boxes: Float64Array, o: number): void {
        const { rowBits } = this;
        rowBits.fill(0);
        const left = boxes[o + BOX.LEFT], top = boxes[o + BOX.TOP], right = boxes[o + BOX.RIGHT], bottom = boxes[o + BOX.BOTTOM];
        const c0 = Math.floor(left / CELL_W), c1 = Math.floor(right / CELL_W);
        const r0 = Math.floor(top / CELL_H), r1 = Math.floor(bottom / CELL_H);
        this.rowFrom = r0;
        this.rowCount = left === right || top === bottom ? 0 : Math.min(ROWS, r1 - r0 + 1);
        if (c1 - c0 + 1 >= COLS) {
            rowBits.fill(ALL_COLUMNS);
            return;
        }
        for (let c = c0; c <= c1; c++) {
            const col = ((c % COLS) + COLS) % COLS;
            rowBits[Math.floor(col / WORD_BITS)] |= 1 << (col % WORD_BITS);
        }
    }

    private overlaps(batch: number): boolean {
        const { masks, rowBits } = this;
        const base = batch * WORDS;
        for (let k = 0; k < this.rowCount; k++) {
            const row = base + ((((this.rowFrom + k) % ROWS) + ROWS) % ROWS) * WORDS_PER_ROW;
            for (let w = 0; w < WORDS_PER_ROW; w++) if ((masks[row + w] & rowBits[w]) !== 0) return true;
        }
        return false;
    }

    private mark(batch: number): void {
        const { masks, rowBits } = this;
        const base = batch * WORDS;
        for (let k = 0; k < this.rowCount; k++) {
            const row = base + ((((this.rowFrom + k) % ROWS) + ROWS) % ROWS) * WORDS_PER_ROW;
            for (let w = 0; w < WORDS_PER_ROW; w++) masks[row + w] |= rowBits[w];
        }
    }
}
