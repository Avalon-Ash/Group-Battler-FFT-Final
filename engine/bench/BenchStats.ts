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

const P95_QUANTILE = 0.95;
const LOW1_QUANTILE = 0.01;
const HALF_BUCKET_RATIO = 0.5;

function medianSorted(sorted: readonly number[]): number {
    const n = sorted.length;
    if (n === 0) return 0;
    const mid = Math.floor(n / 2);
    return n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * @param intervalsMs 依時間先後的幀間隔（毫秒），都要大於 0
 * @param bucketMs 曲線每一筆涵蓋多久（毫秒）
 * 沒有間隔時各欄位是 0、curve 是空的。
 */
export function frameStats(intervalsMs: readonly number[], bucketMs: number): FrameStats {
    const n = intervalsMs.length;
    if (n === 0) {
        return { frames: 0, seconds: 0, medianFps: 0, p95FrameMs: 0, low1Fps: 0, maxFrameMs: 0, curve: [] };
    }

    let totalMs = 0;
    for (let i = 0; i < n; i++) totalMs += intervalsMs[i];

    const sorted = [...intervalsMs].sort((a, b) => a - b);
    const medianMs = medianSorted(sorted);
    const p95Index = Math.min(n - 1, Math.max(0, Math.ceil(P95_QUANTILE * n) - 1));
    const lowCount = Math.max(1, Math.floor(n * LOW1_QUANTILE));
    let slowSum = 0;
    for (let i = n - lowCount; i < n; i++) slowSum += sorted[i];
    const slowMean = slowSum / lowCount;

    const curve: number[] = [];
    if (bucketMs > 0) {
        const buckets: { values: number[]; sum: number }[] = [];
        let elapsed = 0;
        for (let i = 0; i < n; i++) {
            const dt = intervalsMs[i];
            const idx = Math.floor(elapsed / bucketMs);
            while (buckets.length <= idx) buckets.push({ values: [], sum: 0 });
            buckets[idx].values.push(dt);
            buckets[idx].sum += dt;
            elapsed += dt;
        }
        for (let i = 0; i < buckets.length; i++) {
            const b = buckets[i];
            if (b.values.length === 0) continue;
            if (i === buckets.length - 1 && b.sum < bucketMs * HALF_BUCKET_RATIO) continue;
            b.values.sort((a, bVal) => a - bVal);
            const m = medianSorted(b.values);
            curve.push(m > 0 ? 1000 / m : 0);
        }
    }

    return {
        frames: n,
        seconds: totalMs / 1000,
        medianFps: medianMs > 0 ? 1000 / medianMs : 0,
        p95FrameMs: sorted[p95Index],
        low1Fps: slowMean > 0 ? 1000 / slowMean : 0,
        maxFrameMs: sorted[n - 1],
        curve,
    };
}
