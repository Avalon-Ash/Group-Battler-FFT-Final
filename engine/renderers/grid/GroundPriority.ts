// ╔══════════════════════════════════════════════════════════╗
// ║ GroundPriority — 一格只畫一種底（ADR 0085）                ║
// ║ 職責：每格記下有哪幾種貼地的東西，回答「最高的是哪一種」。 ║
// ║ 上游：GridRenderStrategy 寫旗標。                           ║
// ║ [ARCH] painters 只問 topAt，不自己判斷別層；               ║
// ║ 直立的火焰、煙、冰晶不受限；不改座標（§12）。               ║
// ╚══════════════════════════════════════════════════════════╝
import type { Agent, Hex } from '../../../types';
import { getAgentSkin } from '../../../data/units/factionTint';

/** 位元由小到大＝優先權由高到低：最低的那個位元就是這一格唯一畫的種類 */
export const GroundFlag = { LastStand: 1, Warning: 2, Cast: 4, Hazard: 8, Status: 16, Light: 32 } as const;
const F = GroundFlag;

/** 優先權最高的種類（GroundFlag 的一個值）；0＝這一格沒有東西 */
export function topGround(flags: number): number { return flags & -flags; }

class GroundPriorityTable {
    private flags = new Uint8Array(0);
    private colors: (string | undefined)[] = [];
    /** 詠唱進度已經到這一格（1）；0＝只畫格框 */
    private filled = new Uint8Array(0);
    private minQ = 0;
    private minR = 0;
    private width = 0;
    private height = 0;

    /** 僅版面容量增加時配置；每幀清空重用，只有 GridRenderStrategy 呼叫。 */
    begin(tiles: readonly Hex[]): void {
        let minQ = Infinity, minR = Infinity, maxQ = -Infinity, maxR = -Infinity;
        for (const t of tiles) {
            minQ = Math.min(minQ, t.q); minR = Math.min(minR, t.r);
            maxQ = Math.max(maxQ, t.q); maxR = Math.max(maxR, t.r);
        }
        this.minQ = minQ; this.minR = minR;
        this.width = tiles.length ? maxQ - minQ + 1 : 0;
        this.height = tiles.length ? maxR - minR + 1 : 0;
        const size = this.width * this.height;
        if (size > this.flags.length) {
            this.flags = new Uint8Array(size);
            this.colors = new Array<string | undefined>(size);
            this.filled = new Uint8Array(size);
        }
        this.flags.fill(0); this.colors.fill(undefined);
    }
    private index(q: number, r: number): number {
        const x = q - this.minQ, y = r - this.minR;
        return x >= 0 && x < this.width && y >= 0 && y < this.height ? y * this.width + x : -1;
    }
    /** 補上旗標（begin 之後是 0） */
    mark(q: number, r: number, flags: number): void {
        const i = this.index(q, r);
        if (i >= 0) this.flags[i] |= flags;
    }
    flagsAt(q: number, r: number): number { return this.flags[this.index(q, r)] ?? 0; }
    topAt(q: number, r: number): number { return topGround(this.flagsAt(q, r)); }
    /** 詠唱範圍：同格先來的施法者決定顏色與填滿 */
    addCast(q: number, r: number, agent: Agent, filled: boolean): void {
        const i = this.index(q, r);
        if (i < 0) return;
        this.flags[i] |= F.Cast;
        if (this.colors[i] !== undefined) return;
        this.colors[i] = getAgentSkin(agent).fallbackBodyColor;
        this.filled[i] = filled ? 1 : 0;
    }
    castColorAt(q: number, r: number): string | undefined { return this.colors[this.index(q, r)]; }
    castFilledAt(q: number, r: number): boolean { return this.filled[this.index(q, r)] === 1; }
}
/** 同步的世界繪製使用一張表；不存模擬狀態，下一次 submit 完整重建。 */
export const groundPriority = new GroundPriorityTable();
