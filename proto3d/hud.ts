// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/hud — 疊在 GL 畫布上面的透明 2D 畫布（血條、飄字）      ║
// ║  職責：量「HUD 用另一張 2D 畫布、由瀏覽器合成」的成本            ║
// ║        （開案書 §4.8）。這張畫布不上傳到 GL。                    ║
// ╚══════════════════════════════════════════════════════════════════╝

import * as THREE from 'three';
import { DPR } from './config';
import type { UnitAnchor } from './units';

const BAR = {
    WIDTH: 46,
    HEIGHT: 6,
    BORDER: 1,
    BACK: 'rgba(8, 10, 16, 0.85)',
    BLUE: '#4c8dff',
    RED: '#ff5a4c',
    TEXT: '#ffe9a8',
    TEXT_STROKE: 'rgba(0, 0, 0, 0.85)',
    FONT: '700 13px system-ui, sans-serif',
    /** 飄字：每隻單位每隔幾秒冒一個數字，往上飄的距離與時間 */
    FLOAT_PERIOD_S: 2.2,
    FLOAT_RISE: 26,
} as const;

export interface Hud {
    canvas: HTMLCanvasElement;
    resize(width: number, height: number): void;
    /** 回傳這一幀畫 HUD 花的毫秒 */
    draw(anchors: readonly UnitAnchor[], camera: THREE.Camera, timeS: number): number;
    dispose(): void;
}

export function createHud(parent: HTMLElement): Hud {
    const canvas = document.createElement('canvas');
    canvas.className = 'proto-hud';
    parent.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const v = new THREE.Vector3();
    let cssW = 1;
    let cssH = 1;
    let ratio = 1;

    return {
        canvas,
        resize(width, height) {
            cssW = width;
            cssH = height;
            ratio = Math.min(window.devicePixelRatio || 1, DPR.HUD_CAP);
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
        },
        draw(anchors, camera, timeS) {
            if (!ctx) return 0;
            const t0 = performance.now();
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.clearRect(0, 0, cssW, cssH);
            ctx.font = BAR.FONT;
            ctx.textAlign = 'center';
            ctx.lineWidth = 3;
            for (let i = 0; i < anchors.length; i++) {
                const a = anchors[i];
                v.copy(a.head).project(camera);
                const x = (v.x * 0.5 + 0.5) * cssW;
                const y = (-v.y * 0.5 + 0.5) * cssH;
                ctx.fillStyle = BAR.BACK;
                ctx.fillRect(x - BAR.WIDTH / 2 - BAR.BORDER, y - BAR.BORDER, BAR.WIDTH + BAR.BORDER * 2, BAR.HEIGHT + BAR.BORDER * 2);
                ctx.fillStyle = a.blue ? BAR.BLUE : BAR.RED;
                ctx.fillRect(x - BAR.WIDTH / 2, y, BAR.WIDTH * a.hp, BAR.HEIGHT);
                const phase = ((timeS + i * 0.31) % BAR.FLOAT_PERIOD_S) / BAR.FLOAT_PERIOD_S;
                if (phase < 0.6) {
                    const k = phase / 0.6;
                    ctx.globalAlpha = 1 - k;
                    const text = String(12 + ((i * 7) % 60));
                    ctx.strokeStyle = BAR.TEXT_STROKE;
                    ctx.strokeText(text, x, y - 8 - k * BAR.FLOAT_RISE);
                    ctx.fillStyle = BAR.TEXT;
                    ctx.fillText(text, x, y - 8 - k * BAR.FLOAT_RISE);
                    ctx.globalAlpha = 1;
                }
            }
            return performance.now() - t0;
        },
        dispose() {
            canvas.remove();
        },
    };
}
