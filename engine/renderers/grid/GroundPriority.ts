// ╔══════════════════════════════════════════════════════════╗
// ║ GroundPriority — 一格只畫一種底（ADR 0085）                ║
// ║ 職責：每格記下有哪幾種貼地的東西，回答「最高的是哪一種」。 ║
// ║ 上游：GridRenderStrategy 寫旗標；GroundDrapeLayer 補上      ║
// ║ 技能圖案蓋住的格。                                         ║
// ║ [ARCH] painters 只問 topAt／drapeAt，不自己判斷別層；       ║
// ║ 直立的火焰、煙、冰晶不受限；不改座標（§12）。               ║
// ╚══════════════════════════════════════════════════════════╝
import type { Agent, Hex, Skill } from '../../../types';
import { getAgentSkin } from '../../../data/units/factionTint';
import { castAim } from '../../systems/combat/SkillStateMachine';

/** 位元由小到大＝優先權由高到低：最低的那個位元就是這一格唯一畫的種類 */
export const GroundFlag = { LastStand: 1, Warning: 2, Cast: 4, Pattern: 8, Hazard: 16, Status: 32, Zone: 64, Light: 128 } as const;
const F = GroundFlag;

/** 優先權最高的種類（GroundFlag 的一個值）；0＝這一格沒有東西 */
export function topGround(flags: number): number { return flags & -flags; }

/** 貼地鋪設在一格能畫什麼：都不畫、只有詠唱圖案、都可以 */
export const DrapeAccess = { NONE: 0, CAST_ONLY: 1, ANY: 2 } as const;
export type DrapeAccessKind = typeof DrapeAccess[keyof typeof DrapeAccess];

/** Telegraph 是完整、未裁切的 AOE 圓之有效格；中心取座標平均不能處理地圖邊界。
 *  改用包圍範圍中點也不可靠；明確目標（與建立 telegraph 相同來源）為中心 SSOT。
 */
export function isCasterCenteredTelegraph(agent: Agent, skill: Skill): boolean {
    // 和 CombatSystem 建立 telegraph 讀同一個來源：地面格優先，否則是施法瞄準的單位（castAim，契約 G2）
    const center = agent.targetHex ?? castAim(agent) ?? agent;
    return (skill.aoeRadius ?? 0) > 0 && center.q === agent.q && center.r === agent.r;
}

class GroundPriorityTable {
    private flags = new Uint8Array(0);
    private colors: (string | undefined)[] = [];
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
    /**
     * 有詠唱底色的格不再鋪圖案；詠唱圖案自己的格（Cast 但沒有底色，isCasterCenteredTelegraph）只鋪詠唱圖案。
     * 圖案只擦到邊的格（沒有 Pattern）遇到危害或狀態就讓給它們。
     */
    drapeAt(q: number, r: number): DrapeAccessKind {
        const top = this.topAt(q, r);
        if (top === F.Cast) return this.castColorAt(q, r) === undefined ? DrapeAccess.CAST_ONLY : DrapeAccess.NONE;
        return top === F.LastStand || top === F.Warning || top === F.Hazard || top === F.Status ? DrapeAccess.NONE : DrapeAccess.ANY;
    }
    addCast(q: number, r: number, agent: Agent): void {
        const i = this.index(q, r);
        if (i < 0) return;
        this.flags[i] |= F.Cast;
        if (this.colors[i] === undefined) this.colors[i] = getAgentSkin(agent).fallbackBodyColor;
    }
    castColorAt(q: number, r: number): string | undefined { return this.colors[this.index(q, r)]; }
}
/** 同步的世界繪製使用一張表；不存模擬狀態，下一次 submit 完整重建。 */
export const groundPriority = new GroundPriorityTable();
