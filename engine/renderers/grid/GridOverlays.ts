// ╔══════════════════════════════════════════════════════════╗
// [ARCH] Upstream GroundPriority: fill budgets only; zone color uses the same faction skin as castColorAt.
// ║  GridOverlays — 地格疊層（背水一戰、地格狀態底色、區域、光源、║
// ║  預警、射程、滑過），逐格向量六角                            ║
// ║  [ARCH] 錨點＝getIsoVisualY(baseY, h) 再 applyLayerBias       ║
// ║  'OVERLAY'（RenderSpec §2、§3）；參數 GRID_OVERLAY。          ║
// ║  預警／射程／滑過是預烘焙的柔光格（SoftTile），不逐格描實線。║
// ╚══════════════════════════════════════════════════════════╝

import { getFactionSkin } from '../../../data/units/factionSkin';
import { ZoneRenderer } from "./ZoneRenderer";
import { HexGeometry } from "../../graphics/utils/HexGeometry";
import { HexLayout, ActiveZone } from "../../../types";
import { STATUS_VISUALS } from "../../../data/vfx/status_visuals";
import { HexUtils } from "../../utils";
import { VisualMath } from "../../math/VisualMath";
import { GRID_OVERLAY } from "../../../constants";
import { SoftTile, type SoftTileLook } from "./SoftTile";

import { groundPriority } from './GroundPriority';

const LOOK: SoftTileLook = { fill: '', edge: '', fillAlpha: 0, edgeAlpha: 0, coreAlpha: 0 };

type WarningShape = typeof GRID_OVERLAY.WARNING;
/** 預警格（下一次縮圈那一圈）的外觀，欄位同 GRID_OVERLAY.WARNING */
export type WarningLook = { readonly [K in keyof WarningShape]: WarningShape[K] extends string ? string : number };
/** 目前用的預警外觀：預設是 2D 的；GridRenderStrategy 每幀依地形設（2.5D 對齊版，TerrainAlign）；畫家橋記錄期間換成 3D 的（BridgeCapture，R3D_WARNING_LOOK），結束還原 */
let warningLook: WarningLook = GRID_OVERLAY.WARNING;

function drawTile(ctx: CanvasRenderingContext2D, fill: string, edge: string, fillAlpha: number, edgeAlpha: number, coreAlpha: number, size: number, layout: HexLayout): void {
    LOOK.fill = fill; LOOK.edge = edge; LOOK.fillAlpha = fillAlpha; LOOK.edgeAlpha = edgeAlpha; LOOK.coreAlpha = coreAlpha;
    SoftTile.draw(ctx, LOOK, size, layout);
}

export const GridOverlays = {
    /** 換預警格的外觀，回傳換之前的（呼叫端負責還原；同 RenderDispatcher.setSnapDisabled 的用法） */
    setWarningLook(look: WarningLook): WarningLook {
        const prev = warningLook;
        warningLook = look;
        return prev;
    },

    drawOverlays(
        ctx: CanvasRenderingContext2D,
        x: number, baseY: number, 
        height: number,
        size: number,
        specialStatus: string | undefined, 
        zoneInfo: ActiveZone | undefined,    
        lightColor: string | null,
        lightIntensity: number,
        isRange: boolean,
        rangeColor: string,
        isHover: boolean,
        isWarning: boolean,
        isLastStand: boolean,
        hasUnit: boolean,
        q: number, r: number,
        globalTime: number,
        layout: HexLayout
    ) {
        // SSOT: Calculate surface Y via projection formula
        const G = GRID_OVERLAY;
        const layers = groundPriority.at(q, r);
        const visualSurfaceY = VisualMath.getIsoVisualY(baseY, height);
        const drawY = VisualMath.applyLayerBias(visualSurfaceY, 'OVERLAY');

        if (isLastStand) {
            ctx.save();
            const L = G.LAST_STAND;
            ctx.translate(x, drawY - L.LIFT);
            const pulse = (Math.sin(globalTime * L.FREQ) + 1) / 2;
            ctx.fillStyle = L.FILL;
            ctx.globalAlpha = (L.FILL_ALPHA + pulse * L.FILL_PULSE) * layers.lastStand;
            HexGeometry.traceHex(ctx, 0, 0, size * L.RADIUS, true, layout);
            ctx.fill();

            ctx.strokeStyle = L.STROKE;
            ctx.lineWidth = L.LINE_W + pulse * L.LINE_PULSE;
            ctx.globalAlpha = L.STROKE_ALPHA + pulse * L.STROKE_PULSE;
            HexGeometry.traceHex(ctx, 0, 0, size * L.RADIUS, true, layout);
            ctx.stroke();
            ctx.restore();
        }

        if (specialStatus && specialStatus !== 'NONE') {
            const def = STATUS_VISUALS[specialStatus];
            if (def && def.floorColor) {
                ctx.save();
                ctx.translate(x, drawY);
                ctx.fillStyle = def.floorColor;
                ctx.globalAlpha = (def.floorOpacity || G.STATUS_FLOOR_ALPHA) * layers.status;
                HexGeometry.traceHex(ctx, 0, 0, size, true, layout);
                ctx.fill();
                ctx.restore();
            }
        }

        if (zoneInfo) {
            const dist = HexUtils.dist({q, r}, {q: zoneInfo.q, r: zoneInfo.r});
            ZoneRenderer.drawTileZoneEffect(
                ctx, x, drawY - G.ZONE_LIFT, size,
                dist,
                zoneInfo.radius,
                getFactionSkin(zoneInfo.team).fallbackBodyColor,
                zoneInfo.progress,
                layout, layers.zone
            );
        }

        if (lightColor && lightIntensity > 0 && layers.light > 0) {
            ctx.save();
            ctx.translate(x, drawY);
            ctx.globalCompositeOperation = 'screen'; 
            ctx.fillStyle = lightColor;
            ctx.globalAlpha = Math.min(G.LIGHT.MAX_ALPHA, lightIntensity * G.LIGHT.GAIN);
            HexGeometry.traceHex(ctx, 0, 0, size, true, layout);
            ctx.fill();
            ctx.restore();
        }

        if (isRange || isHover || hasUnit || isWarning) {
            ctx.save();
            // 預警／射程／滑過再多抬 MARK_LIFT，保證蓋在地格底色之上
            const overlayY = drawY - G.MARK_LIFT;
            ctx.translate(x, overlayY); 
            
            if (isWarning) {
                const W = warningLook;
                const pulse = (Math.sin(globalTime * W.FREQ) + 1) / 2;
                ctx.globalAlpha = W.ALPHA_MIN + pulse * W.ALPHA_PULSE;
                drawTile(ctx, W.FILL, W.EDGE, Math.min(W.FILL_ALPHA, G.PRIORITY.WARNING_FILL_MAX) * layers.warning, W.EDGE_ALPHA, W.CORE_ALPHA, size, layout);
                // 深色外框（3D 才有；2D 的 OUTLINE_ALPHA 是 0）：紅格的外緣和下方的崖拉開明度差
                if (W.OUTLINE_ALPHA > 0) {
                    ctx.save();
                    ctx.globalAlpha *= W.OUTLINE_ALPHA * layers.warning;
                    ctx.strokeStyle = W.OUTLINE;
                    ctx.lineWidth = W.OUTLINE_W;
                    HexGeometry.traceHex(ctx, 0, 0, size * G.TILE.FILL_RADIUS, true, layout);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = 1;
            if (isRange) {
                const R = G.RANGE;
                const castColor = groundPriority.castColorAt(q, r);
                if (castColor && layers.cast > 0) {
                    ctx.globalCompositeOperation = R.CAST_BLEND;
                    ctx.globalAlpha = layers.cast;
                    drawTile(ctx, castColor, castColor, R.FILL_ALPHA, R.EDGE_ALPHA, R.CORE_ALPHA, size, layout);
                    ctx.globalAlpha = 1;
                    ctx.globalCompositeOperation = 'screen';
                }
                if (layers.range > 0) drawTile(ctx, rangeColor, rangeColor, 0, R.EDGE_ALPHA, R.CORE_ALPHA, size, layout);
            }
            if (isHover) {
                const H = G.HOVER;
                drawTile(ctx, H.STROKE, H.STROKE, H.FILL_ALPHA, H.EDGE_ALPHA, H.CORE_ALPHA, size, layout);
            }
            ctx.restore();
        }
    }
};
