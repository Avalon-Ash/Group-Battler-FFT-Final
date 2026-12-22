import { ultFeelStore } from "../../UltFeelStore";
import { Particle } from "../../state";
import { VFX_PRESENTATION_PARAM } from "../../../../../constants";
import { drawFramePair, drawPart, partFrameAt, type DrawPartOptions, type PartSprite } from "../../../../renderers/vfxparts/VFXPartStore";
import type { HexLayout } from "../../../../../types";
import { VFX_PARTS } from "../../../../../data/vfx/parts/partConfig";
import { HexGeometry } from "../../../../graphics/utils/HexGeometry";
import { quantizeSize } from "../../../../renderers/vfxparts/PartSpec";
import { BEAM_STYLES, type BeamStyleId } from "../../../../../data/vfx/beam_styles";
import { partAnimEase as ease } from "../../partAnimEase";

/**
 * 光砲（VFX_PARTS.LANCE）：前緣衝到目標 → 撐住 → 尾端流向目標。疊放順序：背面螺旋、本體、正面螺旋、兩端的盤與光。
 * 座標同 drawBeam：(x, y) 是起點的繪製位置，(dx, dy) 是起點到終點的螢幕向量。
 */
function drawLance(ctx: CanvasRenderingContext2D, p: Particle, x: number, y: number, dx: number, dy: number, dist: number, now: number): void {
    const body = p.part;
    const parts = p.beamLance;
    if (!body || !parts) return;
    const style = BEAM_STYLES[p.style as BeamStyleId]?.lance;
    if (!style) return;
    const C = VFX_PARTS.LANCE;
    const age = p.maxLife - p.life;
    const reach = Math.min(1, age / C.REACH_S);
    const close = Math.max(0, 1 - p.life / C.CLOSE_S);
    const kick = age < C.REACH_S ? 0 : Math.max(0, 1 - (age - C.REACH_S) / C.KICK_S);
    const hold = (1 + C.KICK * kick) * (1 + Math.sin(now * Math.PI * 2 * C.PULSE_HZ) * C.PULSE);
    const unit = p.size / quantizeSize(p.size);
    const sy = unit * hold * (1 - close);
    const h = body.height * sy;
    if (h < VFX_PARTS.BEAM.MIN_HEIGHT_PX) return;
    // 貫穿：打到之後前緣用同樣的時間再往目標身後衝
    const through = (style.pierce ?? 0) * Math.max(0, Math.min(1, age / C.REACH_S - 1));
    const head = dist * reach + through;
    const tail = head * close * close;
    const angle = Math.atan2(dy, dx);
    const blend = p.blendMode ?? body.blend;

    const strip = (sprite: typeof body, speed: number, shift: number, alpha: number) => {
        const tile = sprite.width;
        const img = sprite.frames[partFrameAt(sprite, age)];
        const top = -sprite.anchorY * sy;
        const x0 = ((now * speed + shift * tile) % tile) - tile;
        ctx.globalAlpha = alpha;
        for (let tx = x0; tx < head; tx += tile) if (tx + tile > tail) ctx.drawImage(img, tx, top, tile, h);
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalCompositeOperation = blend;
    // 尖端不到全長一半：上下緣縮成一個點時外形可能被算成不是凸的，3D 的畫家橋就整個不裁切
    const maxTip = (head - tail) * C.BLADE_TIP;
    const tip = style.blade ? maxTip : Math.min(maxTip, h * C.TIP);
    ctx.beginPath();
    ctx.moveTo(tail, 0);
    ctx.lineTo(tail + tip, -h / 2);
    ctx.lineTo(head - tip, -h / 2);
    ctx.lineTo(head, 0);
    ctx.lineTo(head - tip, h / 2);
    ctx.lineTo(tail + tip, h / 2);
    ctx.closePath();
    ctx.clip();
    if (parts.helix) strip(parts.helix, C.HELIX_SCROLL, 0.5, C.HELIX_BACK_ALPHA);
    strip(body, C.BODY_SCROLL, 0, 1);
    if (parts.helix) strip(parts.helix, C.HELIX_SCROLL, 0, 1);
    ctx.restore();

    /** 面向光束方向的圓盤：沿光束壓扁 */
    const disc = (sprite: typeof body, at: number, scale: number, spin: number, alpha = 1 - close) => {
        ctx.save();
        ctx.translate(x + (dx / dist) * at, y + (dy / dist) * at);
        ctx.rotate(angle);
        ctx.scale(C.DISC_SQUASH, 1);
        drawPart(ctx, sprite, 0, 0, { scale, rotation: spin, alpha, blend: p.blendMode });
        ctx.restore();
    };
    const gap = Math.min(dist / 2, p.size * C.DISC_GAP);
    const rings = style.rings ?? 0;
    for (let i = 1; i <= rings; i++) {
        const at = i / (rings + 1);
        const t = (age - at * C.REACH_S) / C.RING_S;
        if (parts.ring && t > 0 && t < 1) disc(parts.ring, dist * at, unit * (C.RING_FROM + (1 - C.RING_FROM) * t), 0, 1 - t);
    }
    if (style.seals) disc(parts.muzzle, gap, unit * reach, age * C.DISC_SPIN);
    const end = p.beamEnd;
    const alpha = VFX_PARTS.BEAM.END_ALPHA * (1 - close);
    // 刀光沒有砲口：起點不留光球
    if (end && !style.blade) drawPart(ctx, end, x, y, { scale: unit * hold * VFX_PARTS.BEAM.START_SCALE, alpha, blend: p.blendMode });
    // 前緣光頭：衝出去的途中帶著切口走，打到後停在命中點
    if (end) drawPart(ctx, end, x + dx * reach, y + dy * reach, { scale: unit * hold, alpha, blend: p.blendMode });
    if (reach < 1) return;
    if (style.seals) disc(parts.impact, dist - gap, unit * hold, -age * C.DISC_SPIN);
    drawPart(ctx, parts.rays, x + dx, y + dy, { scale: unit * hold, rotation: age * C.DISC_SPIN, alpha: C.RAYS_ALPHA * (1 - close), blend: p.blendMode });
}

const FILM_OPTS: DrawPartOptions = { frame: 0, scale: 1, alpha: 1 };

/** 連續圖：整段壽命播一次，相鄰兩格淡接 */
function drawFilm(ctx: CanvasRenderingContext2D, sprite: PartSprite, x: number, y: number, t: number, scale: number, alpha: number): void {
    const last = sprite.frames.length - 1;
    const pos = Math.max(0, Math.min(last, t * (last + 1) - 0.5));
    const i = Math.floor(pos);
    FILM_OPTS.scale = scale;
    FILM_OPTS.alpha = alpha;
    drawFramePair(ctx, sprite, x, y, i, Math.min(last, i + 1), pos - i, FILM_OPTS);
}

/** 這個進度的不透明度（含淡入淡出）；3D 的即時奧義（LiveUlts）讀同一份 */
export function partEnvelope(p: Particle, t: number): number {
    const a = p.partAnim;
    let alpha = a?.alpha ?? 1;
    const fadeIn = a?.fadeIn ?? 0;
    const fadeOut = a?.fadeOut ?? 0;
    if (fadeIn > 0 && t < fadeIn) alpha *= t / fadeIn;
    if (fadeOut > 0 && t > 1 - fadeOut) alpha *= (1 - t) / fadeOut;
    return p.part?.filmId ? alpha * ultFeelStore.contact.filmGain(p) : alpha;
}

/**
 * PartPainter — 以 V1 特效零件（預烘焙 PartSprite）繪製粒子（ART_SPEC §7、§8）。
 * 執行期只有 drawImage／alpha／混合模式／變換；外形與色階全在烘焙時決定，粒子 color 不參與。
 */
export const PartPainter = {
    /** 目前進度下的縮放（排序計算地面法陣範圍時也用同一公式） */
    scaleAt(p: Particle, progress: number): number {
        const a = p.partAnim;
        const t = Math.max(0, Math.min(1, progress));
        return ((a?.scaleFrom ?? 1) + ((a?.scaleTo ?? 1) - (a?.scaleFrom ?? 1)) * ease(t, a?.ease)) * (p.fxScale ?? 1);
    },

    draw(ctx: CanvasRenderingContext2D, p: Particle, drawX: number, drawY: number, progress: number, layout: HexLayout): void {
        const sprite = p.part;
        if (!sprite) return;
        const t = Math.max(0, Math.min(1, progress));
        const scale = PartPainter.scaleAt(p, progress);
        const alpha = partEnvelope(p, t);
        if (alpha <= 0) return;
        const ground = p.type === 'PART_GROUND';
        if (sprite.film !== undefined) return drawFilm(ctx, sprite, drawX, drawY, t, scale, alpha);
        drawPart(ctx, sprite, drawX, drawY, {
            frame: partFrameAt(sprite, p.maxLife - p.life),
            scale,
            ground,
            // 零件以 VFX_PARTS.HEX 的起始角（平頂）烘焙；貼地零件在地面平面轉到地圖版面方向（FLAT 為 0，POINTY 為 π/6）
            rotation: ground ? p.rotation + HexGeometry.alignRotation(layout, VFX_PARTS.HEX.ANGLE_OFFSET_RAD) : p.rotation,
            alpha,
            blend: p.blendMode,
        });
    },

    /**
     * 光束零件：把光管磚（kind 'beam'，錨點在左端中線）沿起點→終點平鋪，裁在 [0, 長度]。
     * 呼叫時 ctx 未平移；(drawX, drawY) 是起點的繪製位置（含起點格漂浮位移，RenderSpec §5）。
     * sx/sy/tx/ty 是螢幕座標、beamEndDy 是兩端漂浮位移差（VFXRenderer 每幀寫入，RenderSpec §5）。
     * 寬度隨進度收窄（死光 1.5→0.5，其餘 1→0），整排磚往終點捲動，兩端裁成尖頭。
     */
    drawBeam(ctx: CanvasRenderingContext2D, p: Particle, drawX: number, drawY: number, progress: number, now: number): void {
        const sprite = p.part;
        if (!sprite || p.sx === undefined || p.sy === undefined || p.tx === undefined || p.ty === undefined) return;
        const relX = p.tx - p.sx;
        const relY = (p.ty - (p.tz ?? 0)) - (p.sy - (p.sz ?? 0)) + (p.beamEndDy ?? 0);
        const dist = Math.sqrt(relX * relX + relY * relY);
        if (dist < 1) return;
        if (p.beamLance) return drawLance(ctx, p, drawX, drawY, relX, relY, dist, now);
        const t = Math.max(0, Math.min(1, progress));
        const widthMul = BEAM_STYLES[p.style as BeamStyleId]?.dashedEdges ? VFX_PRESENTATION_PARAM.BEAM_DASHED_WIDTH_MUL - t : 1 - t;
        if (widthMul <= 0) return;
        // 磚以量化後的寬度烘焙；縱向縮放回實際寬度再乘收窄係數
        const sy = (p.size / quantizeSize(p.size)) * widthMul;
        const tile = sprite.width;
        const h = sprite.height * sy;
        // 淡出最後一刻收窄到 0：裁切形狀變成一條線，畫布畫不出東西、記錄畫布也記不下來（會變成沒裁切）
        if (h < VFX_PARTS.BEAM.MIN_HEIGHT_PX) return;
        const top = -sprite.anchorY * sy;
        const img = sprite.frames[partFrameAt(sprite, p.maxLife - p.life)];
        const x0 = ((now * VFX_PARTS.BEAM.SCROLL_PX_S) % tile) - tile;
        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(Math.atan2(relY, relX));
        ctx.globalCompositeOperation = p.blendMode ?? sprite.blend;
        // 兩端尖頭：裁切成拉長的六邊形，避免光暈在終點留下直角方框
        const tip = Math.min(dist / 2, h * VFX_PARTS.BEAM.TIP_RATIO);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tip, top);
        ctx.lineTo(dist - tip, top);
        ctx.lineTo(dist, 0);
        ctx.lineTo(dist - tip, top + h);
        ctx.lineTo(tip, top + h);
        ctx.closePath();
        ctx.clip();
        for (let x = x0; x < dist; x += tile) ctx.drawImage(img, x, top, tile, h);
        ctx.restore();

        // 兩端光點：發射口（較小）與命中點，跟著光束收窄淡出
        const end = p.beamEnd;
        if (end) {
            const B = VFX_PARTS.BEAM;
            const pulse = 1 + Math.sin(now * Math.PI * 2 * B.END_PULSE_HZ) * B.END_PULSE;
            const alpha = B.END_ALPHA * Math.min(1, widthMul);
            const base = p.size * B.END_GLOW_RATIO / quantizeSize(p.size * B.END_GLOW_RATIO);
            drawPart(ctx, end, drawX, drawY, { scale: base * B.START_SCALE * pulse, alpha, blend: p.blendMode });
            drawPart(ctx, end, drawX + relX, drawY + relY, { scale: base * pulse, alpha, blend: p.blendMode });
        }
    },
};
