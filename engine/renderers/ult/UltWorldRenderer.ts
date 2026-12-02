import { ULT_IMPACT_COLORS } from "../../../data/vfx/parts/vfxPalette";
// ╔══════════════════════════════════════════════════════════╗
// ║  UltWorldRenderer — 奧義世界層共用演出繪製器 (UF A3)       ║
// ║  職責：命中點局部光爆                                     ║
// ║  [ARCH] 規則見 engine/renderers/RenderSpec.ts §11：       ║
// ║  表現層狀態，畫在後製之後、tactical overlay 與 HUD 之前     ║
// ║  （世界座標）。每幀零配置、sprite 一次性預烘焙。           ║
// ║  新渲染器不走 draw：BridgeCapture 逐顆叫 drawImpact，記成  ║
// ║  有深度的加法直立面（RenderSpec §15）。                    ║
// ║  詠唱暗場＋聚光已移除（詠唱太短，只見亮暗交替；c7df349）。║
// ╚══════════════════════════════════════════════════════════╝

import { ultFeelStore, type UltImpactRecord } from "../../presentation/vfx/UltFeelStore";
import { ULT_FEEL, HEX_SIZE } from "../../../constants";
import { createCanvas } from "../../graphics/CanvasUtils";
import { Team } from "../../../types";

/** 命中光爆中段漸層位置（比例） */
const MID_STOP = 0.25;
/** 命中光爆邊緣漸層位置（比例） */
const EDGE_STOP = 0.65;

export class UltWorldRenderer {
    /** 預烘焙命中光爆 sprite（藍方：聖光藍白） */
    private readonly impactSpriteBlue: HTMLCanvasElement;
    /** 預烘焙命中光爆 sprite（紅方：深紅暖橘） */
    private readonly impactSpriteRed: HTMLCanvasElement;
    /** 預烘焙命中光爆 sprite（中性：純白光暈） */
    private readonly impactSpriteNeutral: HTMLCanvasElement;

    constructor() {
        this.impactSpriteBlue = this.bakeImpactSprite(ULT_IMPACT_COLORS.BLUE_CORE, ULT_IMPACT_COLORS.BLUE_MID, ULT_IMPACT_COLORS.BLUE_EDGE);
        this.impactSpriteRed = this.bakeImpactSprite(ULT_IMPACT_COLORS.RED_CORE, ULT_IMPACT_COLORS.RED_MID, ULT_IMPACT_COLORS.RED_EDGE);
        this.impactSpriteNeutral = this.bakeImpactSprite(ULT_IMPACT_COLORS.NEUTRAL_CORE, ULT_IMPACT_COLORS.NEUTRAL_MID, ULT_IMPACT_COLORS.NEUTRAL_EDGE);
    }

    /** 一次性烘焙命中光爆（加法混合 lighter 使用） */
    private bakeImpactSprite(coreColor: string, midColor: string, edgeColor: string): HTMLCanvasElement {
        const r = ULT_FEEL.IMPACT_BURST_BAKE_RADIUS;
        const size = r * 2;
        const { canvas, ctx } = createCanvas(size, size);
        if (!ctx.createRadialGradient) return canvas;

        const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
        grad.addColorStop(0, coreColor);
        grad.addColorStop(MID_STOP, midColor);
        grad.addColorStop(EDGE_STOP, edgeColor);
        grad.addColorStop(1, 'transparent');

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        return canvas;
    }

    /**
     * 繪製 A3 命中光爆
     * 呼叫時機：在 post-processing 之後、tactical overlay 與 HUD 之前
     * 上下文：已套用 camera.applyTransform(ctx, lW, lH)
     */
    public draw(ctx: CanvasRenderingContext2D, battleTime: number): void {
        const impacts = this.activeImpacts(battleTime);
        if (impacts.length === 0) return;

        ctx.save();
        for (let i = 0; i < impacts.length; i++) this.drawImpact(ctx, impacts[i], battleTime);
        ctx.restore();
    }

    /** 這一刻進行中的命中光爆（下一次呼叫前有效） */
    public activeImpacts(battleTime: number): readonly UltImpactRecord[] {
        return ultFeelStore.getActiveImpacts(battleTime);
    }

    /** 這一顆這一刻的半徑（世界 px） */
    public impactRadius(imp: UltImpactRecord, battleTime: number): number {
        const t = this.progress(imp, battleTime);
        return ULT_FEEL.IMPACT_BURST_RADIUS_HEX * HEX_SIZE
            * (ULT_FEEL.IMPACT_BURST_SCALE_FROM + (ULT_FEEL.IMPACT_BURST_SCALE_TO - ULT_FEEL.IMPACT_BURST_SCALE_FROM) * t);
    }

    /** 畫一顆（加法；會改 ctx 的混合與不透明度，呼叫端自己 save／restore） */
    public drawImpact(ctx: CanvasRenderingContext2D, imp: UltImpactRecord, battleTime: number): void {
        const alpha = ULT_FEEL.IMPACT_BURST_MAX_ALPHA * (1 - this.progress(imp, battleTime));
        if (alpha <= 0) return;
        const r = this.impactRadius(imp, battleTime);
        const diam = r * 2;

        let sprite = this.impactSpriteNeutral;
        if (imp.team === Team.RED) sprite = this.impactSpriteRed;
        else if (imp.team === Team.BLUE) sprite = this.impactSpriteBlue;

        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, imp.x - r, imp.y - imp.z - r, diam, diam);
    }

    private progress(imp: UltImpactRecord, battleTime: number): number {
        return Math.min(1, Math.max(0, (battleTime - imp.time) / ULT_FEEL.IMPACT_BURST_DURATION));
    }
}
