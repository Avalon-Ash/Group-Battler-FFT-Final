// ╔══════════════════════════════════════════════════════════╗
// ║  BenchWakeLock — 量測頁的螢幕喚醒鎖                        ║
// ║  職責：量測期間不讓手機螢幕自己鎖上（鎖上＝分頁進背景＝    ║
// ║        那一段重跑）。載入、每次回到前景、鎖被系統收走時    ║
// ║        重新取得；取不到時給進度框一行提示文字。            ║
// ║  上游：engine/bench/AutoBench.ts 啟動時呼叫 start。        ║
// ║  [ARCH] 只用 navigator.wakeLock（Screen Wake Lock API；    ║
// ║  iOS Safari 16.4 起支援，需要 HTTPS 或 localhost）；沒有、 ║
// ║  被拒絕都不丟錯，只換提示文字。                            ║
// ╚══════════════════════════════════════════════════════════╝

interface WakeLockSentinelLike {
    addEventListener(type: 'release', listener: () => void): void;
}

interface WakeLockHost {
    wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
}

/** 進度框上的提示文字（全英文，符合專案 UI 規則） */
const WAKE_TEXT = {
    HELD: 'WAKE LOCK: ON',
    PENDING: 'WAKE LOCK: REQUESTING',
    UNSUPPORTED: 'WAKE LOCK: UNSUPPORTED - set Auto-Lock to Never',
    DENIED: 'WAKE LOCK: DENIED - set Auto-Lock to Never',
} as const;

/** 鎖被系統釋放後最多自動重取幾次（授權後立刻被釋放的環境不致無限重試；回到前景的重取不算） */
const WAKE_REACQUIRE_MAX = 5;

export class BenchWakeLock {
    private text: string = WAKE_TEXT.PENDING;
    private pending = false;
    private held = false;
    private releaseRetries = 0;

    /** 進度框顯示的一行 */
    public get status(): string {
        return this.text;
    }

    /** 立刻取一次，之後每次回到前景再取（鎖在分頁進背景時會被系統釋放）。重新載入後新頁面要再呼叫一次 start */
    public start(): void {
        void this.acquire();
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.releaseRetries = 0;
                void this.acquire();
            }
        });
    }

    private async acquire(): Promise<void> {
        const host = navigator as unknown as WakeLockHost;
        if (!host.wakeLock || typeof host.wakeLock.request !== 'function') {
            this.text = WAKE_TEXT.UNSUPPORTED;
            return;
        }
        if (this.pending || this.held) return;
        this.pending = true;
        try {
            const sentinel = await host.wakeLock.request('screen');
            this.held = true;
            this.text = WAKE_TEXT.HELD;
            sentinel.addEventListener('release', () => {
                this.held = false;
                this.text = WAKE_TEXT.PENDING;
                if (document.visibilityState === 'visible' && this.releaseRetries < WAKE_REACQUIRE_MAX) {
                    this.releaseRetries++;
                    void this.acquire();
                }
            });
        } catch {
            this.text = WAKE_TEXT.DENIED;
        } finally {
            this.pending = false;
        }
    }
}
