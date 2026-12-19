// ╔══════════════════════════════════════════════════════════╗
// ║  ShieldPainter — 護盾能量球（循環連續圖 st_shield）          ║
// ║  職責：把能量球縮放到貼合角色頭頂高度，濃淡隨剩餘護盾        ║
// ║  [ARCH] 錨點＝腳底（bodyCenterY − getVisualBodyCenterY 的反推，║
// ║  見 computeShieldGeometry），飛行單位的 bodyCenterY 已含升空， ║
// ║  護盾自動跟著升。投影烘在圖裡，不旋轉、不壓扁。              ║
// ╚══════════════════════════════════════════════════════════╝

import { Agent } from "../../../game";
import { SHIELD_VISUAL } from "../../../../constants";
import { VisualMath } from "../../../math/VisualMath";
import { SpriteUnitRenderer } from "../../units/factions/SpriteUnitRenderer";
import { vfxPartStore, drawPart, partFrameAt, type PartSprite, type DrawPartOptions } from "../../vfxparts/VFXPartStore";

export interface ShieldGeometry {
    /** 護盾球總高度（螢幕單位） */
    height: number;
    /** 球中心相對 body center Y 的垂直位移（正值＝往下），使底部貼齊腳底 */
    centerOffsetY: number;
}

/**
 * 依角色頭頂高度計算護盾幾何（純函式，便於測試）。
 * @param headHeight 腳底到頭頂的螢幕高度；null 表示圖集未就緒，退回 SHIELD_VISUAL.height
 */
export function computeShieldGeometry(headHeight: number | null): ShieldGeometry {
    const height = headHeight === null ? SHIELD_VISUAL.height : headHeight + SHIELD_VISUAL.headMargin;
    // body center 到腳底的距離：與 StatusOrchestrator 算 body center 用同一個 SSOT（VisualMath.getVisualBodyCenterY）
    const feetDropY = -VisualMath.getVisualBodyCenterY(0, 0);
    return { height, centerOffsetY: feetDropY - height / 2 };
}

const OPTS: DrawPartOptions = { frame: 0, scale: 1, ground: false, rotation: 0, alpha: 1 };
let sphere: PartSprite | null = null;

export const ShieldPainter = {
    /**
     * 繪製包裹單位的能量護盾
     * @param y 單位視覺中心 Y（UnitFrame.bodyCenterY，已含飛行升空）
     */
    draw(ctx: CanvasRenderingContext2D, agent: Agent, x: number, y: number, t: number) {
        if (agent.shield <= 0) return;
        const S = SHIELD_VISUAL;
        sphere ??= vfxPartStore.get({ kind: 'film', film: 'st_shield' });
        const geometry = computeShieldGeometry(SpriteUnitRenderer.getHeadHeight(agent));
        OPTS.frame = partFrameAt(sphere, t);
        OPTS.scale = geometry.height / S.height;
        OPTS.alpha = S.BASE_ALPHA + Math.min(1, agent.shield / (agent.maxShield || S.DEFAULT_MAX)) * S.STRENGTH_ALPHA;
        drawPart(ctx, sphere, x, y + geometry.centerOffsetY + geometry.height / 2, OPTS);
    },
};
