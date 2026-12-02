// ╔══════════════════════════════════════════════════════════╗
// ║  LoadLedger — 新渲染器的記憶體帳本（ADR 0041）             ║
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
// ║  L0：只有型別與殼，實作是 L1（tests/LoadLedger.test.ts）。 ║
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

const NOT_YET = 'LoadLedger：L1 實作';

export class LoadLedger implements MemoryLedgerSink {
    /** @param peakBytes resident ＋ transient 的上限（R3D_LOAD.PEAK_BYTES） */
    constructor(public readonly peakBytes: number) {}

    /** 登記一個擁有者的淘汰函式；makeRoom 依登記順序叫 */
    public registerEvictor(_owner: string, _evict: LedgerEvictor): void {
        throw new Error(NOT_YET);
    }

    /** 常駐量增加（配置完成後呼叫） */
    public add(_owner: string, _bytes: number): void {
        throw new Error(NOT_YET);
    }

    /** 常駐量減少（釋放後呼叫）；超過該擁有者目前的量是程式錯誤，丟例外 */
    public remove(_owner: string, _bytes: number): void {
        throw new Error(NOT_YET);
    }

    /** 要配置 bytes 之前呼叫：放得下回 true；放不下先淘汰，仍放不下記降級回 false */
    public makeRoom(_bytes: number): boolean {
        throw new Error(NOT_YET);
    }

    /** 記一筆暫存，回傳釋放函式（呼叫兩次只算一次） */
    public beginTransient(_bytes: number): () => void {
        throw new Error(NOT_YET);
    }

    public stats(): LedgerStats {
        throw new Error(NOT_YET);
    }
}
