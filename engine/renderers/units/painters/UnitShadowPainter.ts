
import { Agent } from "../../../game";
import { SpriteManager } from "../../../sprites";
import { VFXFactory } from "../../../graphics/VFXFactory";
import { UNIT_SCALE, ISO_SCALE_Y, UNIT_SHADOW } from "../../../../constants";
import { HexLayout } from "../../../../types";
import { VisualMath } from "../../../math/VisualMath";
import { resolveBodyType } from "../../../../data/units/appearance/bodyTypes";

export const UnitShadowPainter = {
    draw(ctx: CanvasRenderingContext2D, agent: Agent, px: number, py: number, t: number, isSilhouette: boolean, layout: HexLayout) {
        if (isSilhouette) return;

        const surfaceY = py;

        ctx.save();
        
        // Uses agent.physics.z directly (SSOT)
        const jumpHeight = agent.physics.z;
        
        // SSOT: Use centralized shadow formula
        const { scale: shadowScale, alpha: shadowAlpha } = VisualMath.getShadowProperties(jumpHeight);
        const shadowBlob = VFXFactory.getTexture('SHADOW_BLOB', UNIT_SHADOW.CORE_COLOR);
        
        ctx.save();
        ctx.translate(px, surfaceY); 
        ctx.scale(UNIT_SCALE, UNIT_SCALE); 
        ctx.scale(shadowScale, shadowScale);
        ctx.globalAlpha = shadowAlpha;
        ctx.globalCompositeOperation = 'multiply'; // Use multiply to blend with ground
        
        const w = UNIT_SHADOW.WIDTH;
        const h = w * ISO_SCALE_Y;
        ctx.drawImage(shadowBlob, -w/2, -h/2, w, h); 
        ctx.restore();

        UnitShadowPainter.drawBase(ctx, agent, px, py, layout);

        ctx.restore();
    },

    /**
     * 只畫棋座（陣營色框）：draw 的第二步。打光通道另外把它記進玩法標示遮罩（LightingPass.tag，LIGHTING.PEDESTAL_INFO），
     * 讓陣營色不被環境光壓暗、降彩。
     */
    drawBase(ctx: CanvasRenderingContext2D, agent: Agent, px: number, py: number, layout: HexLayout) {
        const assets = SpriteManager.getUnitImages(agent.role, agent.look ?? agent.team, resolveBodyType(agent), layout);
        ctx.save();
        ctx.translate(px, baseCenterY(py));
        ctx.scale(UNIT_SCALE, UNIT_SCALE);
        ctx.drawImage(assets.base, -UNIT_SHADOW.BASE_HALF, -UNIT_SHADOW.BASE_HALF);
        ctx.restore();
    },

    /**
     * 棋座貼圖佔的矩形（drawBase 的繪製範圍，同一個原點；貼圖邊長 2 × BASE_HALF，乘 UNIT_SCALE）。
     * 打光通道用它限定「之後畫的地塊柱從玩法標示遮罩挖掉棋座」的範圍（LightingPass.hidePedestalsBehind）。
     */
    baseRect(px: number, py: number, out: { x0: number; y0: number; x1: number; y1: number }) {
        const half = UNIT_SHADOW.BASE_HALF * UNIT_SCALE, cy = baseCenterY(py);
        out.x0 = px - half; out.x1 = px + half; out.y0 = cy - half; out.y1 = cy + half;
        return out;
    }
};

/** 棋座貼圖的中心 Y（drawBase、baseRect 共用）：腳底套上 SHADOW 層的偏移 */
function baseCenterY(py: number): number {
    return VisualMath.applyLayerBias(py, 'SHADOW');
}
