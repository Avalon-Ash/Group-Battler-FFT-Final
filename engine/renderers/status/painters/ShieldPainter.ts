// ╔══════════════════════════════════════════════════════════╗
// ║  ShieldPainter — 護盾能量球（循環連續圖 st_shield）          ║
// ║  職責：原尺寸貼在單位腳底，濃淡隨剩餘護盾                    ║
// ║  [ARCH] 錨點＝腳底＝bodyCenterY 反推回去的那一點（兩邊用同一個 ║
// ║  VisualMath.getVisualBodyCenterY）；飛行單位的 bodyCenterY    ║
// ║  已含升空，護盾自動跟著升。投影烘在圖裡，不旋轉、不壓扁。    ║
// ╚══════════════════════════════════════════════════════════╝

import { Agent } from "../../../game";
import { SHIELD_VISUAL } from "../../../../constants";
import { VisualMath } from "../../../math/VisualMath";
import { vfxPartStore, drawPartLoop, type PartSprite, type DrawPartOptions } from "../../vfxparts/VFXPartStore";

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
        OPTS.alpha = S.BASE_ALPHA + Math.min(1, agent.shield / (agent.maxShield || S.DEFAULT_MAX)) * S.STRENGTH_ALPHA;
        drawPartLoop(ctx, sphere, x, y - VisualMath.getVisualBodyCenterY(0, 0), t, OPTS);
    },
};
