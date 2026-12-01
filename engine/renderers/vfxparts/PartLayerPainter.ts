// ╔══════════════════════════════════════════════════════════╗
// ║  PartLayerPainter — 共用零件層（data/vfx/parts/partLayer）  ║
// ║  職責：把一層解析成 PartSprite（resolvePartLayer，呼叫端快取）║
// ║        並在錨點畫出份數／繞行／上升／自轉／律動／抖動        ║
// ║        （drawPartLayer，每幀只做 drawImage 與變換，零配置）  ║
// ║  上游：StatusPartPainter、HazardPainter。                   ║
// ║  [ARCH] 一層怎麼展開成一個個零件實例（份數、繞行、上升、    ║
// ║  自轉…）只有 layoutPartLayer 一份；drawPartLayer 是它接上   ║
// ║  Canvas 2D 的那一個出口，直接提交（BridgeCapture 的 direct）║
// ║  接同一個 PartInstanceSink，不另算（。            ║
// ║  [ARCH] 錨點由呼叫端給（螢幕座標，已含漂浮與高度）；這裡只   ║
// ║  加相對偏移。flat 層在地面平面旋轉到版面方向（align）再壓扁 ║
// ║  ISO_SCALE_Y；prism（立體零件）的版面在解析時注入、不旋轉。  ║
// ║  有 orientAngle 時改用 orientAngle − nativeAngle 取代固定   ║
// ║  rotation，且 rise 改沿反方向（−orientAngle）飄移；未傳時   ║
// ║  與原輸出逐位元相同。                                        ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from "../../../types";
import { ISO_SCALE_Y } from "../../../constants";
import { VFX_PARTS } from "../../../data/vfx/parts/partConfig";
import type { PartLayer } from "../../../data/vfx/parts/partLayer";
import { HexGeometry } from "../../graphics/utils/HexGeometry";
import { vfxPartStore, drawPart, partFrameAt, type PartSprite, type DrawPartOptions } from "./VFXPartStore";
import type { PartSpec } from "./PartSpec";

const TAU = Math.PI * 2;

export interface ResolvedPartLayer<L extends PartLayer = PartLayer> {
    layer: L;
    sprite: PartSprite;
    /** 份數（至少 1） */
    count: number;
}

/** 每幀暫存（重用，不配置） */
const OPTS: DrawPartOptions = { frame: 0, scale: 1, ground: false, rotation: 0, alpha: 1 };

/** 貼地零件在這個版面要轉多少（FLAT 為 0） */
export function layoutAlign(layout: HexLayout): number {
    return HexGeometry.alignRotation(layout, VFX_PARTS.HEX.ANGLE_OFFSET_RAD);
}

/** 解析一層：紅隊色階覆寫、立體零件注入版面、貼地零件依版面烘焙圖騰方向。呼叫端負責快取結果。 */
export function resolvePartLayer<L extends PartLayer>(layer: L, team: number, layout: HexLayout): ResolvedPartLayer<L> {
    let spec: PartSpec = layer.spec;
    if (team === 1 && layer.rampRed && 'ramp' in spec) spec = { ...spec, ramp: layer.rampRed } as PartSpec;
    if (spec.kind === 'prism') spec = { ...spec, layout };
    return { layer, sprite: vfxPartStore.get(spec, layer.flat ? layoutAlign(layout) : 0), count: Math.max(1, layer.count ?? 1) };
}

/** 一層展開出來的每個零件實例的去處：Canvas 2D（drawPartLayer）或直接提交的紀錄 */
export interface PartInstanceSink {
    /** 一個零件實例；opts 是共用的暫存物件，呼叫端不得留著 */
    part(sprite: PartSprite, x: number, y: number, opts: DrawPartOptions): void;
}

/** 接上 Canvas 2D 的出口（每幀零配置：同一個物件換 ctx） */
const CTX_SINK = {
    ctx: null as unknown as CanvasRenderingContext2D,
    part(sprite: PartSprite, x: number, y: number, opts: DrawPartOptions): void {
        drawPart(this.ctx, sprite, x, y, opts);
    },
};

/** 在錨點 (x, y) 畫一層。alphaMul 給整組淡入淡出用（危害快結束時）；orientAngle 非 null 時覆寫方向與 rise 飄移方向。 */
export function drawPartLayer(
    ctx: CanvasRenderingContext2D,
    r: ResolvedPartLayer,
    x: number,
    y: number,
    t: number,
    align: number,
    alphaMul: number = 1,
    orientAngle?: number | null,
    nativeAngle: number = 0
): void {
    CTX_SINK.ctx = ctx;
    layoutPartLayer(CTX_SINK, r, x, y, t, align, alphaMul, orientAngle, nativeAngle);
}

/** 展開一層：每個實例交給 sink（算法的唯一一份）。參數同 drawPartLayer */
export function layoutPartLayer(
    sink: PartInstanceSink,
    r: ResolvedPartLayer,
    x: number,
    y: number,
    t: number,
    align: number,
    alphaMul: number = 1,
    orientAngle?: number | null,
    nativeAngle: number = 0
): void {
    const L = r.layer;
    const C = VFX_PARTS.LAYER;
    const orbitR = L.orbitRadius ?? 0;
    const orbitSpd = L.orbitSpeed ?? 0;
    let scale = L.scale ?? 1;
    if (L.pulse) scale *= 1 + L.pulse.amp * Math.sin(t * TAU * L.pulse.hz);
    let lift = L.lift ?? 0;
    if (L.bob) lift += L.bob.amp * Math.sin(t * TAU * L.bob.hz);
    const hasOrient = orientAngle !== undefined && orientAngle !== null;
    let rotation = hasOrient ? (orientAngle - nativeAngle) : (L.rotation ?? 0);
    if (L.spin) rotation += t * L.spin;
    if (L.flat) rotation += align;
    const shakeX = L.shake ? Math.sin(t * TAU * C.SHAKE_HZ) * L.shake : 0;
    const shakeY = L.shake ? Math.cos(t * TAU * C.SHAKE_HZ * C.SHAKE_Y_HZ_MUL) * L.shake * C.SHAKE_Y_AMP : 0;
    const frame = partFrameAt(r.sprite, t);
    const baseAlpha = (L.alpha ?? 1) * alphaMul;
    // 沒有繞行也沒有上升：各份均分旋轉角（漩渦臂），否則疊在同一點毫無意義
    const fan = !L.rise && orbitR <= 0;
    const dirCos = hasOrient && L.rise ? Math.cos(orientAngle) : 0;
    const dirSin = hasOrient && L.rise ? Math.sin(orientAngle) : 0;
    const n = r.count;
    for (let i = 0; i < n; i++) {
        const phase = i / n;
        let ox = 0;
        let oy = 0;
        let alpha = baseAlpha;
        if (L.rise) {
            const p = (t / L.rise.period + phase) % 1;
            alpha *= Math.sin(p * Math.PI);
            const spread = Math.cos(phase * TAU * C.GOLDEN_ANGLE) * orbitR;
            if (hasOrient) {
                const dist = p * L.rise.height;
                ox = -dirCos * dist - dirSin * spread;
                oy = -dirSin * dist + dirCos * spread;
            } else {
                oy = -p * L.rise.height;
                ox = spread;
            }
        } else if (orbitR > 0) {
            const a = phase * TAU + t * orbitSpd;
            ox = Math.cos(a) * orbitR;
            oy = Math.sin(a) * orbitR * ISO_SCALE_Y;
        }
        OPTS.frame = frame;
        OPTS.scale = scale;
        OPTS.ground = !!L.flat;
        OPTS.rotation = fan ? rotation + phase * TAU : rotation;
        OPTS.alpha = alpha;
        OPTS.blend = L.blend;
        sink.part(r.sprite, x + ox + shakeX, y - lift + oy + shakeY, OPTS);
    }
}
