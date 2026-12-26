// ╔══════════════════════════════════════════════════════════╗
// ║  CameraWindow — 跟著玩家主角時的視窗死區                   ║
// ║  焦點在視窗內鏡頭不動，超出邊緣才推，焦點剛好留在邊上。    ║
// ╚══════════════════════════════════════════════════════════╝

import { CAMERA_PLAYER } from '../../constants';

export class CameraWindow {
    private at: { x: number; y: number } | null = null;

    public reset(): void {
        this.at = null;
    }

    public update(fx: number, fy: number, zoom: number, w: number, h: number): { x: number; y: number } {
        const at = this.at ??= { x: fx, y: fy };
        const short = Math.min(w, h) / zoom;
        const halfW = CAMERA_PLAYER.WINDOW_X * short, halfH = CAMERA_PLAYER.WINDOW_Y * short;
        at.x = Math.max(fx - halfW, Math.min(fx + halfW, at.x));
        at.y = Math.max(fy - halfH, Math.min(fy + halfH, at.y));
        return { x: at.x, y: at.y };
    }
}
