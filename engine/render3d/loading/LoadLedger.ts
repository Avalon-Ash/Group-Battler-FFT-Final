// ╔══════════════════════════════════════════════════════════╗
// ║  LoadLedger — 渲染器的記憶體帳本（ADR 0041）               ║
// ║  職責：CPU 來源（零件畫布、解碼圖）與 GPU 副本（貼圖、     ║
// ║        renderbuffer）記在同一處；要配置前先 makeRoom：     ║
// ║        放得下直接過；放不下依註冊順序叫各擁有者淘汰，      ║
// ║        淘汰完還放不下就記一次降級、回 false（不硬塞）。    ║
// ║  [ARCH] 帳本是唯一的真相：擁有者淘汰時自己呼叫 remove，    ║
// ║  evictor 的回傳值只是參考；makeRoom 每叫一個 evictor 就    ║
// ║  重新看一次帳。                                            ║
// ║  [ARCH] 暫存（解碼中、上傳中的原始資料）用 beginTransient  ║
// ║  記，回傳的釋放函式呼叫兩次只算一次。峰值 peak 是          ║
// ║  resident ＋ transient 的歷史最大值。                      ║
// ║  [ARCH] 驗收在 tests/LoadLedger.test.ts。                  ║
// ╚══════════════════════════════════════════════════════════╝

import type { MemoryLedgerSink } from '../../renderers/vfxparts/VFXPartStore';

/** 擁有者的淘汰函式：被要求騰出 needBytes，淘汰後自己呼叫 ledger.remove；回傳實際騰出多少（參考用） */
export type LedgerEvictor = (needBytes: number) => number;

export interface LedgerStats {
    /** 常駐（add 減 remove）加總 */
    resident: number;
    /** 進行中的暫存加總 */
    transient: number;
    /** resident ＋ transient 的歷史最大值 */
    peak: number;
    /** makeRoom 叫了幾次 evictor */
    evictions: number;
    /** makeRoom 淘汰完仍放不下（回 false）的次數 */
    degraded: number;
    /** 各擁有者的常駐量 */
    byOwner: Record<string, number>;
}

export class LoadLedger implements MemoryLedgerSink {
    private readonly evictors: Array<{ owner: string; evict: LedgerEvictor }> = [];
    private readonly owners = new Map<string, number>();
    private resident = 0;
    private transient = 0;
    private peak = 0;
    private evictions = 0;
    private degraded = 0;

    /** @param peakBytes resident ＋ transient 的上限（R3D_LOAD.PEAK_BYTES） */
    constructor(public readonly peakBytes: number) {}

    /** 登記一個擁有者的淘汰函式；makeRoom 依登記順序叫 */
    public registerEvictor(owner: string, evict: LedgerEvictor): void {
        const idx = this.evictors.findIndex((e) => e.owner === owner);
        if (idx >= 0) this.evictors[idx] = { owner, evict };
        else this.evictors.push({ owner, evict });
    }

    /** 常駐量增加（配置完成後呼叫） */
    public add(owner: string, bytes: number): void {
        if (bytes < 0) throw new Error(`LoadLedger.add: negative bytes (${bytes}) for ${owner}`);
        if (bytes === 0) return;
        this.owners.set(owner, (this.owners.get(owner) ?? 0) + bytes);
        this.resident += bytes;
        this.recordPeak();
    }

    /** 常駐量減少（釋放後呼叫）；超過該擁有者目前的量是程式錯誤，丟例外 */
    public remove(owner: string, bytes: number): void {
        if (bytes < 0) throw new Error(`LoadLedger.remove: negative bytes (${bytes}) for ${owner}`);
        if (bytes === 0) return;
        const current = this.owners.get(owner) ?? 0;
        if (bytes > current) {
            throw new Error(`LoadLedger.remove: ${owner} tried to remove ${bytes} bytes, holds ${current}`);
        }
        this.owners.set(owner, current - bytes);
        this.resident -= bytes;
    }

    /** 要配置 bytes 之前呼叫：放得下回 true；放不下先淘汰，仍放不下記降級回 false */
    public makeRoom(bytes: number): boolean {
        if (this.resident + this.transient + bytes <= this.peakBytes) return true;
        for (const entry of this.evictors) {
            const need = this.resident + this.transient + bytes - this.peakBytes;
            if (need <= 0) return true;
            this.evictions++;
            entry.evict(need);
            if (this.resident + this.transient + bytes <= this.peakBytes) return true;
        }
        this.degraded++;
        return false;
    }

    /** 記一筆暫存，回傳釋放函式（呼叫兩次只算一次） */
    public beginTransient(bytes: number): () => void {
        if (bytes < 0) throw new Error(`LoadLedger.beginTransient: negative bytes (${bytes})`);
        this.transient += bytes;
        this.recordPeak();
        let released = false;
        return () => {
            if (released) return;
            released = true;
            this.transient -= bytes;
        };
    }

    public stats(): LedgerStats {
        const byOwner: Record<string, number> = {};
        for (const [owner, amount] of this.owners) byOwner[owner] = amount;
        return {
            resident: this.resident,
            transient: this.transient,
            peak: this.peak,
            evictions: this.evictions,
            degraded: this.degraded,
            byOwner,
        };
    }

    private recordPeak(): void {
        const total = this.resident + this.transient;
        if (total > this.peak) this.peak = total;
    }
}
