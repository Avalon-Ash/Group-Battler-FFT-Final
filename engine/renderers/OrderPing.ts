// OrderPing — 玩家點下移動或攻擊當下，落點收縮的一圈。高度規則見 RenderSpec §4。
import type { GameEngine } from '../game';
import { TACTICAL_COLORS, TACTICAL_DRAW } from '../../constants';
import { VisualMath } from '../math/VisualMath';
import { hexEventPos, unitEventPos } from '../events/EventPos';

/** at：按下的時間（performance.now，ms）。攻擊時圈跟著目標走 */
export interface OrderPing {
    readonly at: number;
    readonly q: number;
    readonly r: number;
    readonly targetId: string | null;
}

/** 呼叫端先把 ctx 轉到世界座標；播完或目標不在了就不畫。 */
export function drawOrderPing(ctx: CanvasRenderingContext2D, engine: GameEngine, ping: OrderPing, nowMs: number): void {
    const t = (nowMs - ping.at) / TACTICAL_DRAW.ORDER_PING_MS;
    if (t < 0 || t >= 1) return;
    const foe = ping.targetId !== null ? engine.agents.find((a) => a.id === ping.targetId) : undefined;
    if (ping.targetId !== null && !foe) return;
    const p = foe ? unitEventPos(foe, engine) : hexEventPos(ping.q, ping.r, engine);
    const shrink = 1 - (1 - t) * (1 - t);
    ctx.save();
    ctx.translate(p.x, VisualMath.getIsoVisualY(p.y, p.z ?? 0));
    ctx.scale(1, TACTICAL_DRAW.DESTINATION_SQUASH);
    ctx.beginPath();
    ctx.arc(0, 0, TACTICAL_DRAW.ORDER_PING_FROM + (TACTICAL_DRAW.ORDER_PING_TO - TACTICAL_DRAW.ORDER_PING_FROM) * shrink, 0, Math.PI * 2);
    ctx.strokeStyle = foe ? TACTICAL_COLORS.TARGET_ENEMY : TACTICAL_COLORS.TARGET_ALLY;
    ctx.lineWidth = TACTICAL_DRAW.ORDER_PING_WIDTH;
    ctx.globalAlpha = 1 - t * t;
    ctx.stroke();
    ctx.restore();
}
