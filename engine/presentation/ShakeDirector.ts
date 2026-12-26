// ╔══════════════════════════════════════════════════════════╗
// ║  ShakeDirector — 鏡頭震動決策器                         ║
// ║  職責：彙整同 tick 鏡頭衝擊、焦點加權、取最大值與上限   ║
// ║  上游：DirectorSystem 轉發之 CAMERA_IMPACT 事件          ║
// ║  下游：DirectorSystem 讀取後發出 CAMERA_SHAKE            ║
// ║  參數：CAMERA_SHAKE；使用者的強度由 consume 的呼叫端給。   ║
// ╚══════════════════════════════════════════════════════════╝

import type { CameraImpact, ImpactKind } from '../../types';
import { CAMERA_SHAKE } from '../../constants';

export class ShakeDirector {
    private maxIntensity: number = 0;

    /** 記下一次衝擊（同一個 tick 取最大，不加總）。focusId＝鏡頭正在看的單位，沒有就是 null */
    public report(impact: CameraImpact, focusId: string | null): void {
        const offFocus = impact.targetId !== undefined && impact.targetId !== focusId && CAMERA_SHAKE.MINOR_KINDS.includes(impact.kind);
        this.maxIntensity = Math.max(this.maxIntensity, impact.intensity * (offFocus ? CAMERA_SHAKE.OFF_FOCUS_SCALE : 1));
    }

    /** 取走本 tick 的震動量：最大值 × 使用者的強度，不超過上限；沒有衝擊回 0 */
    public consume(strength: number): number {
        const value = this.maxIntensity;
        this.maxIntensity = 0;
        return Math.min(CAMERA_SHAKE.MAX_TRAUMA, value * strength);
    }

    public reset(): void {
        this.maxIntensity = 0;
    }
}

export interface CameraImpactSink {
    reportImpact(kind: ImpactKind, intensity: number, targetId?: string): void;
}
