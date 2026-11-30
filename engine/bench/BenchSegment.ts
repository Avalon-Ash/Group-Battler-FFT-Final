// ╔══════════════════════════════════════════════════════════╗
// ║  BenchSegment — 一組量測的暖機與收集（沒有 DOM 的狀態機）  ║
// ║  職責：每幀餵一次時間；暖機期間不收，之後收幀間隔，收滿    ║
// ║        就結束。中途分頁被切走（呼叫端說 hidden，或兩幀     ║
// ║        之間隔太久）就整段重來：切走的時間不算進統計，      ║
// ║        但那一段要重跑（MEASUREMENT.md §2.1）。             ║
// ║  [ARCH] 不讀時鐘、不碰 DOM：時間由呼叫端給，node 測試跑。  ║
// ╚══════════════════════════════════════════════════════════╝

export type BenchPhase = 'warming' | 'measuring' | 'done';

export class BenchSegment {
    /** 收到的幀間隔（毫秒，依先後）；重來時清空 */
    public readonly intervals: number[] = [];

    private readonly warmMs: number;
    private readonly measureMs: number;
    private readonly hiddenGapMs: number;
    private phase: BenchPhase = 'warming';
    private restartCount = 0;
    private started = false;
    private warmStartMs = 0;
    private lastMs = 0;
    private warmElapsedMs = 0;
    private measureElapsedMs = 0;

    /**
     * @param warmMs 暖機多久（毫秒）
     * @param measureMs 量多久（毫秒；收到的間隔加總達到就結束）
     * @param hiddenGapMs 兩幀之間超過這麼久就當成被切走過
     */
    constructor(warmMs: number, measureMs: number, hiddenGapMs: number) {
        this.warmMs = Math.max(0, warmMs);
        this.measureMs = Math.max(0, measureMs);
        this.hiddenGapMs = hiddenGapMs;
    }

    /**
     * 重來過幾次：暖機或量測「進行中」被切走才算一次。重來之後要等下一個不在背景的幀才重新開始暖機，
     * 那之前的背景幀不再算。
     */
    public get restarts(): number {
        return this.restartCount;
    }

    private restart(): void {
        this.restartCount++;
        this.started = false;
        this.phase = 'warming';
        this.intervals.length = 0;
        this.warmElapsedMs = 0;
        this.measureElapsedMs = 0;
    }

    /**
     * 每幀呼叫一次。第一個不在背景的幀開始暖機；暖機滿 warmMs 的那一幀起算量測（那一幀本身不收，之後每幀收一筆
     * 「和上一幀的間隔」）。被切走＝hidden 是 true，或和上一幀的間隔大於（不含等於）hiddenGapMs。
     * @param nowMs 這一幀的時間（毫秒，單調遞增，例如 rAF 給的時間）
     * @param hidden 這一幀時分頁是不是在背景
     * @returns 這一幀之後的階段。done 之後再呼叫都回 done、不再收。
     */
    public frame(nowMs: number, hidden: boolean): BenchPhase {
        if (this.phase === 'done') return 'done';

        if (hidden) {
            if (this.started) this.restart();
            return this.phase;
        }

        if (!this.started) {
            this.started = true;
            this.warmStartMs = nowMs;
            this.lastMs = nowMs;
            this.warmElapsedMs = 0;
            if (this.warmMs === 0) {
                this.phase = this.measureMs === 0 ? 'done' : 'measuring';
            }
            return this.phase;
        }

        const dt = nowMs - this.lastMs;
        if (dt > this.hiddenGapMs) {
            this.restart();
            return this.phase;
        }
        this.lastMs = nowMs;

        if (this.phase === 'warming') {
            const elapsed = nowMs - this.warmStartMs;
            if (elapsed >= this.warmMs) {
                this.warmElapsedMs = this.warmMs;
                this.phase = this.measureMs === 0 ? 'done' : 'measuring';
            } else {
                this.warmElapsedMs = Math.max(0, elapsed);
            }
            return this.phase;
        }

        if (dt > 0) {
            this.intervals.push(dt);
            this.measureElapsedMs += dt;
            if (this.measureElapsedMs >= this.measureMs) {
                this.phase = 'done';
            }
        }
        return this.phase;
    }

    /** 這一組的進度 0～1（暖機與量測合在一起算；重來就回到 0） */
    public progress(): number {
        if (this.phase === 'done') return 1;
        const total = this.warmMs + this.measureMs;
        if (total <= 0) return 0;
        const done = this.warmElapsedMs + this.measureElapsedMs;
        return Math.max(0, Math.min(1, done / total));
    }
}
