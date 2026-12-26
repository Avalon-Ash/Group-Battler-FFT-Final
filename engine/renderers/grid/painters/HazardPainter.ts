// ╔══════════════════════════════════════════════════════════╗
// [ARCH] 液面與貼地的層只有這格的底是危害時才畫（GroundPriority，§12）；直立的火焰、煙、冰晶照畫。
// ║  HazardPainter — 持續性空間危害（熔岩、毒沼、冰封、重力場）  ║
// ║  職責：依 HAZARD_VISUALS 在一格畫液面底＋零件層；中心格另畫  ║
// ║        centerLayers。執行期只有 drawImage／alpha／變換。      ║
// ║  [ARCH] 一格怎麼展開成液面加零件實例只有 layout 一份；       ║
// ║  draw 把它接上 Canvas 2D，直接提交（BridgeCapture，橋的 HAZARD 段）║
// ║  接另一個 HazardSink，不另算一次。                         ║
// ║  [ARCH] 錨點＝applyLayerBias(op.ty, 'HAZARD')（RenderSpec §2）；║
// ║  不做鋪設（§9），flat 層待在那格內（FLAT_MAX_RADIUS）。sprite  ║
// ║  依（危害、版面）快取，品質階層改變時重解；每幀零配置。       ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout, SpatialHazard } from "../../../../types";
import { HAZARD_VISUALS, HAZARD_RENDER, type HazardType } from "../../../../data/vfx/hazard_visuals";
import { SurfacePainter } from "../../../graphics/painters/SurfacePainter";
import { variantFor, tileHash01 } from "../../../graphics/materials/NoiseLib";
import { TERRAIN_LIQUID } from "../../../../data/vfx/terrainAmbience";
import { VisualMath } from "../../../math/VisualMath";
import { getQualityTier } from "../../RenderQuality";
import { resolvePartLayer, layoutPartLayer, layoutAlign, type PartInstanceSink, type ResolvedPartLayer } from "../../vfxparts/PartLayerPainter";
import { drawPart, type DrawPartOptions, type PartSprite } from "../../vfxparts/VFXPartStore";

import { groundPriority, GroundFlag } from '../GroundPriority';

interface ResolvedHazard {
    layers: ResolvedPartLayer[];
    center: ResolvedPartLayer[];
}

const HAZARD_TEAM = 0;
const cache = new Map<string, ResolvedHazard>();
let cacheTier = -1;

function resolve(type: HazardType, layout: HexLayout): ResolvedHazard {
    const tier = getQualityTier();
    if (tier !== cacheTier) { cache.clear(); cacheTier = tier; }
    const key = layout === 'POINTY' ? `${type}:P` : type;
    const hit = cache.get(key);
    if (hit) return hit;
    const def = HAZARD_VISUALS[type];
    const r: ResolvedHazard = {
        layers: def.layers.map((l) => resolvePartLayer(l, HAZARD_TEAM, layout)),
        center: (def.centerLayers ?? []).map((l) => resolvePartLayer(l, HAZARD_TEAM, layout)),
    };
    cache.set(key, r);
    return r;
}

/** 一格危害展開出來的每一個東西的去處 */
export interface HazardSink extends PartInstanceSink {
    /** 底讓給別的種類時，它的零件只送光、不畫 */
    lightOnly?: PartInstanceSink;
    /**
     * 液面底（一次一張循環影格）。實際不透明度＝呼叫端當下的 globalAlpha × fade（Canvas 2D 照這個乘；直接提交的 globalAlpha 是 1）。
     * 其餘參數同 SurfacePainter.drawLiquid
     */
    liquid(x: number, y: number, color: string, time: number, intensity: number, layout: HexLayout, variant: number, phase: number, fade: number): void;
}

/** 接上 Canvas 2D 的出口（每幀零配置：同一個物件換 ctx） */
const CTX_SINK = {
    ctx: null as unknown as CanvasRenderingContext2D,
    part(sprite: PartSprite, x: number, y: number, opts: DrawPartOptions): void {
        drawPart(this.ctx, sprite, x, y, opts);
    },
    liquid(x: number, y: number, color: string, time: number, intensity: number, layout: HexLayout, variant: number, phase: number, fade: number): void {
        const ctx = this.ctx;
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = prev * fade;
        SurfacePainter.drawLiquid(ctx, x, y, color, time, intensity, layout, variant, phase);
        ctx.globalAlpha = prev;
    },
};

/** 鋪在格面上的層；冰封的矮冰塊蓋滿整格，也算底 */
function isTileBase(layer: ResolvedPartLayer['layer']): boolean {
    return layer.flat === true || layer.spec.kind === 'prism';
}

function layoutLayers(sink: HazardSink, list: ResolvedPartLayer[], x: number, y: number, t: number, align: number, fade: number, cutDecor: boolean, base: boolean): void {
    for (let i = 0; i < list.length; i++) {
        if (cutDecor && list[i].layer.decor) continue;
        const to = base || !isTileBase(list[i].layer) ? sink : sink.lightOnly;
        if (to) layoutPartLayer(to, list[i], x, y, t, align, fade);
    }
}

export const HazardPainter = {
    /** (x, y)＝格子頂面中心；(q, r)＝這一格（判斷是不是危害中心格） */
    draw(ctx: CanvasRenderingContext2D, x: number, y: number, hazard: SpatialHazard, q: number, r: number, t: number, layout: HexLayout, isBase: boolean) {
        CTX_SINK.ctx = ctx;
        HazardPainter.layout(CTX_SINK, x, y, hazard, q, r, t, layout, isBase);
    },

    /** 這一格危害展開成液面加零件實例，交給 sink（算法的唯一一份）。參數同 draw；isBase＝同格幾個危害裡由它當底 */
    layout(sink: HazardSink, x: number, y: number, hazard: SpatialHazard, q: number, r: number, t: number, layout: HexLayout, isBase: boolean) {
        const type: HazardType = hazard.type;
        const def = HAZARD_VISUALS[type];
        const fade = hazard.duration < HAZARD_RENDER.FADE_SEC ? Math.max(0, hazard.duration / HAZARD_RENDER.FADE_SEC) : 1;
        const drawY = VisualMath.applyLayerBias(y, 'HAZARD');
        const base = isBase && groundPriority.topAt(q, r) === GroundFlag.Hazard;

        if (def.liquid && base) {
            sink.liquid(x, drawY + VisualMath.Z_LAYERS.LIQUID_OFFSET, def.liquid.color, t * def.liquid.speed, def.liquid.intensity, layout,
                variantFor(q, r, TERRAIN_LIQUID.variants), tileHash01(q, r, TERRAIN_LIQUID.crust.seed), fade * def.liquid.alpha);
        }

        const set = resolve(type, layout);
        const align = layoutAlign(layout);
        const cutDecor = getQualityTier() >= HAZARD_RENDER.DECOR_CUT_TIER;
        layoutLayers(sink, set.layers, x, drawY, t, align, fade, cutDecor, base);
        if (set.center.length > 0 && hazard.centerQ === q && hazard.centerR === r) {
            layoutLayers(sink, set.center, x, drawY, t, align, fade, cutDecor, base);
        }
    },
};
