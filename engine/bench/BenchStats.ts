// ╔══════════════════════════════════════════════════════════╗
// ║  BenchStats — 一段幀間隔的統計（純函式）                   ║
// ║  職責：把量到的幀間隔（毫秒）算成回報要的數字。定義寫在    ║
// ║        FrameStats 各欄位上，量測點 A、B 與之後的比較都用   ║
// ║        同一套定義（MEASUREMENT.md §2.1）。                 ║
// ║  [ARCH] 不碰 DOM、不讀時間；node 測試直接跑。              ║
// ╚══════════════════════════════════════════════════════════╝

export interface FrameStats {
    /** 幀數（＝間隔數） */
    frames: number;
    /** 這一段的總長（秒＝間隔加總 ÷ 1000） */
    seconds: number;
    /** 中位 FPS＝1000 ÷ 間隔的中位數（偶數個取中間兩個的平均） */
    medianFps: number;
    /** 第 95 百分位的幀間隔（毫秒；由小到大排，取第 ceil(0.95 × n) 個） */
    p95FrameMs: number;
    /** 1% low＝1000 ÷（最慢的 k 個間隔的平均），k＝max(1, floor(n × 0.01)) */
    low1Fps: number;
    /** 最長的一幀（毫秒） */
    maxFrameMs: number;
    /** 每 bucketMs 一筆的中位 FPS（依時間先後；一筆間隔算在它「開始」的那一桶）；最後一桶裡的間隔加總不到半桶就不列 */
    curve: number[];
}

/**
 * @param intervalsMs 依時間先後的幀間隔（毫秒），都要大於 0
 * @param bucketMs 曲線每一筆涵蓋多久（毫秒）
 * 沒有間隔時各欄位是 0、curve 是空的。
 */
export function frameStats(intervalsMs: readonly number[], bucketMs: number): FrameStats {
    void intervalsMs;
    void bucketMs;
    throw new Error('frameStats: not implemented');
}
