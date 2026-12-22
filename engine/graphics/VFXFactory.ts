
import { createCanvas } from "./CanvasUtils";
import { VFX_RENDER, UNIT_SHADOW, VFX_FACTORY } from "../../constants";

const TEXTURE_SIZE = VFX_FACTORY.TEXTURE_SIZE;
const CENTER = TEXTURE_SIZE / 2;

/**
 * 程序化貼圖的型別（封閉清單）：呼叫端傳不支援的名稱會編譯失敗。
 * V5a 刪貼圖時 SMOKE／GLOW／ROCK／SHADOW_BLOB 仍有呼叫者，字串型別讓它們悄悄變成洋紅除錯方塊——這個型別就是為了擋那種回歸。
 */
export type VFXTextureType = 'SHADOW_BLOB' | 'DEBUG';

/** 非零件粒子用哪張貼圖：只剩 GENERIC_DEBUG＝除錯方塊（天氣 T4 已改零件） */
export function particleTexture(_particleType: string): VFXTextureType {
    return 'DEBUG';
}

class VFXTextureCache {
    private cache: Map<string, HTMLCanvasElement> = new Map();

    public reset() { this.cache.clear(); }

    /**
     * 程序化貼圖（快取）：SHADOW_BLOB（單位接地陰影）、DEBUG（洋紅除錯方塊）。
     */
    public getTexture(type: VFXTextureType, color: string): HTMLCanvasElement {
        const key = `T92_${type}_${color}`;
        if (this.cache.has(key)) return this.cache.get(key)!;

        const { canvas, ctx } = createCanvas(TEXTURE_SIZE, TEXTURE_SIZE);
        ctx.translate(CENTER, CENTER);
        const r = VFX_FACTORY.SHADOW_RADIUS;

        switch (type) {
            case 'SHADOW_BLOB': {
                // 單位腳下的接地陰影（UnitShadowPainter，multiply 疊在地面上）
                const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
                grad.addColorStop(0, color);
                grad.addColorStop(UNIT_SHADOW.MID_STOP, UNIT_SHADOW.MID_COLOR);
                grad.addColorStop(1, 'transparent');
                ctx.fillStyle = grad;
                ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
                break;
            }
            case 'DEBUG':
                ctx.fillStyle = VFX_RENDER.DEBUG_DOT_COLOR;
                ctx.fillRect(VFX_FACTORY.DEBUG_ORIGIN, VFX_FACTORY.DEBUG_ORIGIN, VFX_FACTORY.DEBUG_SIZE, VFX_FACTORY.DEBUG_SIZE);
                break;
        }

        this.cache.set(key, canvas);
        return canvas;
    }
}

export const VFXFactory = new VFXTextureCache();
