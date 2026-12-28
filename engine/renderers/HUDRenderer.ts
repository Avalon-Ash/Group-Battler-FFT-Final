
// ╔══════════════════════════════════════════════════════════╗
// ║  HUDRenderer — 血條、狀態圖示列、詠唱量表、浮動文字、       ║
// ║  上緣的戰況警告（位置由 hud/alertLayout.ts 決定）           ║
// ║  [ARCH] 座標規則見 engine/renderers/RenderSpec.ts §3、§4。   ║
// ╚══════════════════════════════════════════════════════════╝

import { Agent } from "../game";
import { HUDSystem } from "../presentation/hud";
import { UnitFrameStore } from "./frame/UnitFrame";
import { BarPainter } from "./hud/BarPainter";
import { GaugePainter } from "./hud/GaugePainter";
import { StatusStripPainter } from "./hud/StatusStripPainter";
import { TextPainter } from "./hud/TextPainter";
import { getRenderDpr } from "./RenderQuality";
import { GlowTextCache, quantizeDeviceScale } from "./hud/GlowTextCache";
import { alertFont, BATTLE_ALERT, LAST_STAND_BANNER } from "../../constants";
import { layoutAlert, type BattleAlertKind } from "./hud/alertLayout";
import type { ScreenRect } from "../math/insets";
import { unitFallProgress } from "../../data/units/appearance/fallMotion";

export class HUDRenderer {
    /** @returns 上緣的警告佔的範圍（CSS px）；沒有警告、或閃到暗的那一拍是 null */
    public draw(ctx: CanvasRenderingContext2D, hud: HUDSystem, frames: UnitFrameStore, highlight: Agent | null, time: number, alert: BattleAlertKind | null = null, topBar: ScreenRect | null = null): ScreenRect | null {
        const list = frames.list;
        // 血條 sprite 的烘焙縮放（相機縮放 × DPR，量化），每幀算一次
        const devScale = quantizeDeviceScale(ctx);
        // 狀態圖示列的放大倍率（相機縮放很小時放大，手機寬度才看得出中了什麼），每幀算一次
        const stripScale = StatusStripPainter.stripScale(ctx);
        for (let i = 0; i < list.length; i++) {
            const f = list[i];
            const a = f.agent;
            // 墜落中（縮圈塌陷）的單位已註定出局：血條與量表不跟著往下掉
            if (a.hp <= 0 || a.spawnTimer > 0 || unitFallProgress(a.physics.z) > 0) continue;

            // SSOT：與身體共用同一份腳下高度（UnitFrame：邏輯座標＋移動過渡；拖曳預覽跟著游標格）
            const isSelected = (a === highlight);
            BarPainter.drawUnitBars(ctx, a, f.footX, f.hudAnchorY, isSelected, devScale);
            const stripH = StatusStripPainter.draw(ctx, a, f.footX, f.hudAnchorY, stripScale);
            GaugePainter.drawCastGauge(ctx, a, f.footX, f.hudAnchorY, stripH);
        }
        TextPainter.drawFloatingText(ctx, hud);
        return alert && this.drawAlert(ctx, alert, topBar, time);
    }

    private drawAlert(ctx: CanvasRenderingContext2D, kind: BattleAlertKind, topBar: ScreenRect | null, time: number): ScreenRect | null {
        const isLastStand = kind === 'LAST_STAND';
        if (!isLastStand && Math.floor(performance.now() / BATTLE_ALERT.BLINK_MS) % 2 !== 0) return null;
        const dpr = getRenderDpr();
        const cw = ctx.canvas.width / dpr;
        const ch = ctx.canvas.height / dpr;

        ctx.save();
        ctx.resetTransform();
        ctx.scale(dpr, dpr);
        if (isLastStand) this.drawLastStandBackdrop(ctx, cw, ch, time);

        const { title, subtitle, box } = layoutAlert(kind, cw, topBar, (text, font) => {
            ctx.font = font;
            return ctx.measureText(text).width;
        });
        const x = cw / 2;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const spec = BATTLE_ALERT[kind];
        ctx.font = alertFont(title.px, spec.TITLE.IS_BOLD);
        if (isLastStand) {
            // 描邊＋預烘焙光暈文字
            const L = LAST_STAND_BANNER;
            ctx.strokeStyle = L.TITLE_STROKE;
            ctx.lineWidth = L.TITLE_STROKE_W;
            ctx.strokeText(spec.TITLE.TEXT, x, title.y);
            const glow = GlowTextCache.getText(spec.TITLE.TEXT, ctx.font, title.px, spec.TITLE.COLOR, spec.TITLE.COLOR, L.TITLE_GLOW_BLUR, dpr);
            ctx.drawImage(glow.canvas, x + glow.x, title.y + glow.y, glow.w, glow.h);
        } else {
            outlinedText(ctx, spec.TITLE.TEXT, x, title.y, spec.TITLE.COLOR);
        }
        ctx.font = alertFont(subtitle.px, spec.SUBTITLE.IS_BOLD);
        outlinedText(ctx, spec.SUBTITLE.TEXT, x, subtitle.y, spec.SUBTITLE.COLOR);
        ctx.restore();
        return box;
    }

    private drawLastStandBackdrop(ctx: CanvasRenderingContext2D, cw: number, ch: number, time: number) {
        const L = LAST_STAND_BANNER;
        const g = bannerGradients(ctx, cw, ch);

        // 1. 邊緣暗紅脈動（漸層快取在全強度，脈動只改 globalAlpha）
        const pulse = (Math.sin(time * L.PULSE_FREQ) + 1) / 2;
        ctx.globalAlpha = L.VIGNETTE_ALPHA + pulse * L.VIGNETTE_PULSE;
        ctx.fillStyle = g.vignette;
        ctx.fillRect(0, 0, cw, ch);
        ctx.globalAlpha = 1;

        // 2. 頂端底色
        ctx.fillStyle = g.banner;
        ctx.fillRect(0, 0, cw, L.BANNER_H * 2);
    }
}

function outlinedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
    ctx.strokeStyle = BATTLE_ALERT.OUTLINE;
    ctx.lineWidth = BATTLE_ALERT.OUTLINE_W;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

/** 橫幅漸層依畫布尺寸快取（尺寸改變才重建） */
let bannerCache: { cw: number; ch: number; vignette: CanvasGradient; banner: CanvasGradient } | null = null;
function bannerGradients(ctx: CanvasRenderingContext2D, cw: number, ch: number) {
    if (bannerCache && bannerCache.cw === cw && bannerCache.ch === ch) return bannerCache;
    const L = LAST_STAND_BANNER;
    const vignette = ctx.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, cw * L.VIGNETTE_REACH);
    vignette.addColorStop(0, 'transparent');
    vignette.addColorStop(1, L.COLOR);
    const banner = ctx.createLinearGradient(0, 0, 0, L.BANNER_H);
    banner.addColorStop(0, L.BANNER_TOP);
    banner.addColorStop(1, L.BANNER_BOTTOM);
    bannerCache = { cw, ch, vignette, banner };
    return bannerCache;
}
