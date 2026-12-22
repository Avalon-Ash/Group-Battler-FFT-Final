// ╔══════════════════════════════════════════════════════════╗
// ║  RenderDispatcher — 一個 RenderOp 對應哪個 painter          ║
// ║  職責：把 op 交給對應的 painter，畫在 op 的繪製點          ║
// ║        （op.tx、op.ty）。                                   ║
// ║  上游：bridge/BridgeCapture 逐個 op 呼叫，ctx 是記錄畫布   ║
// ║        （ADR 0039）。                                       ║
// ║  [ARCH] TERRAIN 不在這裡：地塊由 render3d 的 TerrainMesh    ║
// ║  畫，它的疊層與貼地鋪設由 BridgeCapture 直接記。            ║
// ║  [ARCH] 規則見 engine/renderers/RenderSpec.ts §1、§3。      ║
// ║         OBSTACLE 錨點讀精靈本身（SpriteManager），不寫死。  ║
// ╚══════════════════════════════════════════════════════════╝

import { RenderOp, RenderOpType } from "./RenderList";
import { GridOverlays } from "./grid/GridOverlays";
import { HazardPainter } from "./grid/painters/HazardPainter";
import { SpriteManager } from "../sprites";
import { ParticleRenderer } from "../presentation/vfx/renderers/ParticleRenderer";
import { ProjectilePartPainter } from "../presentation/vfx/renderers/painters/ProjectilePartPainter";
import { HexLayout } from "../../types";
import { UnitRenderSystem } from "../presentation/unit";

export class RenderDispatcher {
    public static dispatch(
        ctx: CanvasRenderingContext2D, 
        op: RenderOp, 
        layout: HexLayout, 
        globalTime: number,
        unitRenderer: UnitRenderSystem
    ) {
        const x = op.tx;
        const y = op.ty;

        switch (op.type) {
            case RenderOpType.OVERLAY:
                // Draw indicators (range, hover, warning, last stand)
                GridOverlays.drawOverlays(ctx, x, y, op.th, op.tsize, undefined, undefined, null, 0, op.oRange, op.oRangeCol, op.oHover, op.oWarning, op.oLastStand, false, op.tq, op.tr, op.time, layout);
                break;

            case RenderOpType.HAZARD: 
                // [FIX] Pass layout to HazardPainter
                if (op.oHazard) HazardPainter.draw(ctx, x, y, op.oHazard, op.tq, op.tr, op.time, layout);
                break;

            case RenderOpType.OBSTACLE:
            {
                // 錨點＝格子中心地面點（ObstacleSpriteStore manifest；程序化退回 ENV_SPRITE）
                const ob = SpriteManager.getObstacleSprite(op.ttype, layout, op.tq, op.tr, globalTime);
                if (ob.sw !== undefined) ctx.drawImage(ob.image, ob.sx!, ob.sy!, ob.sw, ob.sh!, x - ob.anchorX, y - ob.anchorY, ob.width, ob.height);
                else ctx.drawImage(ob.image, x - ob.anchorX, y - ob.anchorY, ob.width, ob.height);
                const ov = ob.overlay;
                if (ov && ov.alpha > 0) {
                    const prevA = ctx.globalAlpha, prevOp = ctx.globalCompositeOperation;
                    ctx.globalAlpha = prevA * ov.alpha;
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.drawImage(ov.image, x + ov.x, y + ov.y, ov.width, ov.height);
                    ctx.globalAlpha = prevA;
                    ctx.globalCompositeOperation = prevOp;
                }
            }
                break;

            case RenderOpType.UNIT:
            case RenderOpType.CORPSE:
                // [ARCH] 統一分發至 UnitRenderSystem 進行狀態組裝（Alive Body 或 Death Ragdoll）
                if (op.agent) unitRenderer.drawAssembly(ctx, op.agent, x, y, op.time, op.uSelected, op.uSilhouette, layout, op.th, op.unitFrame);
                break;

            case RenderOpType.VFX:
                if (op.particle) {
                    ctx.save();
                    ctx.translate(x, y);
                    // Pass globalTime (BattleTime) to renderer to sync rotations
                    ParticleRenderer.drawSingleParticle(ctx, op.particle, 0, 0, op.vProgress, layout, globalTime);
                    ctx.restore();
                }
                break;

            case RenderOpType.PROJECTILE:
                ProjectilePartPainter.draw(ctx, op);
                break;
        }
    }
}
