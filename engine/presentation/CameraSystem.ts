
// ╔══════════════════════════════════════════════════════════╗
// ║  CameraSystem — 鏡頭控制系統                             ║
// ║  職責：viewport 平移、縮放、目標追蹤、跟隨平滑           ║
// ║  取景在 DirectorFight／DirectorShot，這裡只追導播目標    ║
// ║  [ARCH] 震動位移只有 getViewCenter 一個出口（RenderSpec §15）║
// ╚══════════════════════════════════════════════════════════╝

import { UI_SETTINGS, CAMERA_PARAM, CAMERA_SHAKE_PARAM } from '../../constants';
import type { Camera, CameraSafeFrame } from '../../types';

export type { Camera };

export class CameraSystem {
    // Current State
    public x: number = 0;
    public y: number = 0;
    public zoom: number = 1.0;

    // Target State (Where the director or physics wants to go)
    private targetX: number = 0;
    private targetY: number = 0;
    private targetZoom: number = 1.0;
    private directorZoom: number = 1.0;
    private manualZoom: boolean = false;

    public getTargetZoom(): number { return this.targetZoom; }

    /** 使用者自己調的縮放目標；導播控制縮放時是 null（reset 之後也是） */
    public getManualZoom(): number | null { return this.manualZoom ? this.targetZoom : null; }

    private clampZoom(zoom: number): number {
        return Math.max(UI_SETTINGS.CAMERA_ZOOM.min, Math.min(UI_SETTINGS.CAMERA_ZOOM.max, zoom));
    }

    public resetZoomControl(): void {
        this.manualZoom = false;
        this.targetZoom = this.directorZoom;
    }

    // Physics Parameters (Exposed for UI)
    // Lower stiffness = Heavier, slower camera (Cinematic)
    // Higher stiffness = Snappy, responsive camera (Arcade)
    public followStiffness: number = UI_SETTINGS.CAMERA_STIFFNESS.followDefault;
    public zoomStiffness: number = UI_SETTINGS.CAMERA_STIFFNESS.zoomDefault;
    
    // Mode Control
    private manualOverrideTimer: number = 0; // 手動操作後的冷卻時間

    /** 玩家單位的安全框（導播每幀給；null＝不限制）。見 types.ts CameraSafeFrame */
    private safeFrame: CameraSafeFrame | null = null;

    public setSafeFrame(frame: CameraSafeFrame | null): void {
        this.safeFrame = frame;
    }

    /**
     * 把鏡頭位置夾進「安全框容許的範圍」：框裡的那個世界點在畫面上離有效區域中心不超過半寬、半高。
     * 目標位置一起夾，平滑才不會往框外拉。手動拖鏡頭（applyPanOffset）與每幀平滑之後（update）都呼叫。
     */
    private constrainToSafeFrame(): void {
        const f = this.safeFrame;
        if (!f || !(this.zoom > 0)) return;
        const loX = f.x - (f.shiftX + f.halfW) / this.zoom, hiX = f.x - (f.shiftX - f.halfW) / this.zoom;
        const loY = f.y - (f.shiftY + f.halfH) / this.zoom, hiY = f.y - (f.shiftY - f.halfH) / this.zoom;
        this.x = Math.min(hiX, Math.max(loX, this.x));
        this.y = Math.min(hiY, Math.max(loY, this.y));
        this.targetX = Math.min(hiX, Math.max(loX, this.targetX));
        this.targetY = Math.min(hiY, Math.max(loY, this.targetY));
    }

    private trauma: number = 0;
    private shakeTime: number = 0;
    private readonly DECAY_RATE = CAMERA_PARAM.SHAKE_DECAY_RATE;

    constructor() {}

    // 初始化或瞬間跳轉
    public snapTo(x: number, y: number, zoom: number) {
        this.x = this.targetX = x;
        this.y = this.targetY = y;
        if (!this.manualZoom) this.zoom = this.targetZoom = this.clampZoom(zoom);
    }

    public reset() { 
        this.trauma = 0;
        this.shakeTime = 0;
        this.manualOverrideTimer = 0;
        this.safeFrame = null;
        this.resetZoomControl();
    }

    // 外部 ref 僅為引擎鏡頭快照，不能把舊倍率寫回引擎。
    public sync(camera: Camera) {
        camera.x = this.x;
        camera.y = this.y;
        camera.zoom = this.zoom;
    }

    // 當玩家拖曳畫面時呼叫
    public applyPanOffset(dx: number, dy: number) {
        this.manualOverrideTimer = 2.0; // 手動操作後，暫停導播 2 秒

        const factor = 1.0 / this.zoom;
        const worldDx = dx * factor;
        const worldDy = dy * factor;

        // 直接操縱：立即更新位置以達到跟手感
        this.x -= worldDx;
        this.y -= worldDy;
        this.targetX = this.x;
        this.targetY = this.y;
        this.constrainToSafeFrame();
    }

    public applyZoom(targetZoom: number) {
        if (!Number.isFinite(targetZoom) || targetZoom <= 0) return;
        this.targetZoom = this.clampZoom(targetZoom);
        this.manualZoom = true;
    }

    // 導播系統的輸入接口
    public setDirectorTarget(x: number, y: number, zoom: number) {
        this.directorZoom = this.clampZoom(zoom);
        // 只有在非手動模式下，導播系統才能控制目標點
        if (this.manualOverrideTimer <= 0) {
            // 導播給的位置是照它自己的倍率算的（讓開 UI 的位移、離主角多遠都除過 zoom）。使用者自己縮放時照實際倍率換算，
            // 主角在螢幕上的位置才不變；不換的話放大兩倍，主角就偏兩倍，被推到框邊
            const f = this.safeFrame;
            const k = f && this.manualZoom && this.zoom > 0 ? zoom / this.zoom : 1;
            this.targetX = f && k !== 1 ? f.x + (x - f.x) * k : x;
            this.targetY = f && k !== 1 ? f.y + (y - f.y) * k : y;
            if (!this.manualZoom) {
                this.targetZoom = this.directorZoom;
            }
        }
    }

    public addTrauma(amount: number) {
        this.trauma = Math.min(1.0, Math.max(this.trauma, amount));
    }

    public getTrauma(): number {
        return this.trauma;
    }

    public update(dt: number) {
        this.shakeTime += dt;
        // 1. Trauma Decay
        if (this.trauma > 0) {
            this.trauma = Math.max(0, this.trauma - dt * this.DECAY_RATE);
        }

        // 2. Manual Timer Decay
        if (this.manualOverrideTimer > 0) {
            this.manualOverrideTimer -= dt;
        }

        // 3. Cinematic Smoothing (Exponential Interpolation)
        // 使用 dt 相關的 Lerp 公式: Current += (Target - Current) * (1 - exp(-speed * dt))
        // 這保證了 Frame Rate 獨立性且極度平滑

        // Position Smoothing
        // 使用 this.followStiffness 參數控制速度
        const panFactor = 1.0 - Math.exp(-this.followStiffness * dt);
        this.x += (this.targetX - this.x) * panFactor;
        this.y += (this.targetY - this.y) * panFactor;

        // Zoom Smoothing (Slower)
        const stiffness = this.manualZoom ? UI_SETTINGS.CAMERA_ZOOM.manualStiffness : this.zoomStiffness;
        const zoomFactor = 1.0 - Math.exp(-stiffness * dt);
        this.zoom += (this.targetZoom - this.zoom) * zoomFactor;
        this.constrainToSafeFrame();
    }

    /**
     * 這一幀畫面中心對到的世界點（鏡頭位置加震動位移，世界像素）。
     * 震動公式只在這裡：applyTransform（主畫布的疊層與 HUD）與場景相機（engine/render3d/WorldSpace）都讀它。
     */
    public getViewCenter(out: { x: number; y: number }): { x: number; y: number } {
        out.x = this.x;
        out.y = this.y;
        if (this.trauma > 0) {
            const p = this.trauma * this.trauma;
            const maxShake = CAMERA_PARAM.MAX_SHAKE_PX * this.zoom; 

            out.x += Math.sin(this.shakeTime * CAMERA_SHAKE_PARAM.FREQ_X) * maxShake * p;
            out.y += Math.sin(this.shakeTime * CAMERA_SHAKE_PARAM.FREQ_Y + CAMERA_SHAKE_PARAM.PHASE_Y) * maxShake * p;
        }
        return out;
    }

    private readonly viewCenterScratch = { x: 0, y: 0 };

    public applyTransform(ctx: CanvasRenderingContext2D, width: number, height: number) {
        const cx = width / 2;
        const cy = height / 2;
        const center = this.getViewCenter(this.viewCenterScratch);

        const targetTx = cx - center.x * this.zoom;
        const targetTy = cy - center.y * this.zoom;
        
        ctx.translate(targetTx, targetTy); 
        ctx.scale(this.zoom, this.zoom);
    }
}
