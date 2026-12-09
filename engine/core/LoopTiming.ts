// ╔══════════════════════════════════════════════════════════╗
// ║  LoopTiming — 主迴圈每幀的粗計時（模擬 tick、繪製回呼）    ║
// ║  職責：累計「這一幀的模擬步進花幾毫秒」與「整個繪製回呼    ║
// ║        花幾毫秒」，給自動量測頁（engine/bench/AutoBench）  ║
// ║        算平均。只做診斷，不影響模擬與畫面。                ║
// ║  上游：hooks/useGameLoop.ts 每幀呼叫 addSim／addDraw；      ║
// ║        AutoBench 在量測開始時 reset、結束時 read。          ║
// ║  [ARCH] 純計數器：不讀時鐘（時間由呼叫端量）、不碰 DOM。   ║
// ╚══════════════════════════════════════════════════════════╝

export interface LoopTimingMeans {
    frames: number;
    /** 每幀模擬步進的平均毫秒（沒有 tick 的幀算 0） */
    simMs: number;
    /** 每幀整個繪製回呼（renderer.update＋drawCallback）的平均毫秒 */
    drawMs: number;
}

class LoopTimingCounter {
    private frames = 0;
    private simMs = 0;
    private drawMs = 0;
    /** 呼叫端要不要量時間：預設關（正式版不多叫 performance.now），reset（量測開始）時才開 */
    public enabled = false;

    /** 記一幀：模擬步進與繪製回呼各花幾毫秒 */
    public addFrame(simMs: number, drawMs: number): void {
        this.frames++;
        this.simMs += simMs;
        this.drawMs += drawMs;
    }

    public reset(): void {
        this.enabled = true;
        this.frames = 0;
        this.simMs = 0;
        this.drawMs = 0;
    }

    public read(): LoopTimingMeans {
        const n = Math.max(1, this.frames);
        return { frames: this.frames, simMs: this.simMs / n, drawMs: this.drawMs / n };
    }
}

export const loopTiming = new LoopTimingCounter();
