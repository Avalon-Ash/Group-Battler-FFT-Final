import { Agent } from "../../../game";
import { SpriteManager } from "../../../sprites";
import { UNIT_SCALE, PEDESTAL_HALF_PX } from "../../../../constants";
import { HexLayout } from "../../../../types";
import { VisualMath } from "../../../math/VisualMath";
import { resolveBodyType } from "../../../../data/units/appearance/bodyTypes";

/** 單位腳下的棋座（陣營色框＋職業字形）：一張烘焙好的圖，畫家橋的 PEDESTAL 段記它。影子由 3D 的陰影圖畫 */
export const UnitPedestalPainter = {
    /** @param ctx 已平移到單位腳底的繪製點 */
    draw(ctx: CanvasRenderingContext2D, agent: Agent, layout: HexLayout) {
        const assets = SpriteManager.getUnitImages(agent.role, agent.look ?? agent.team, resolveBodyType(agent), layout);
        ctx.save();
        ctx.translate(0, VisualMath.applyLayerBias(0, 'SHADOW'));
        ctx.scale(UNIT_SCALE, UNIT_SCALE);
        ctx.drawImage(assets.base, -PEDESTAL_HALF_PX, -PEDESTAL_HALF_PX);
        ctx.restore();
    }
};
