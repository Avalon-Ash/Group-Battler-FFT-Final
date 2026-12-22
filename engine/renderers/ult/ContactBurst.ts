// ╔══════════════════════════════════════════════════════════╗
// ║ ContactBurst — 受擊者外緣的定向破片，讀 UltContact 姿勢。  ║
// ║ [ARCH] RenderSpec §11，兩管線共用世界座標輪廓後、HUD 前。  ║
// ║ 只讀 UnitFrame.footX / bodyCenterY，不寫地面高度或深度。   ║
// ╚══════════════════════════════════════════════════════════╝
import { CONTACT } from '../../../data/vfx/ult_contact';
import { ultFeelStore } from '../../presentation/vfx/UltFeelStore';
import type { UnitFrame } from '../frame/UnitFrame';

const B = CONTACT.burst;
const shards = B.shards.map(([angle, length]) => ({ x: Math.cos(angle), y: Math.sin(angle), length }));

// 整段軌跡避開鄰居的身體，避免群攻時在另一個人的臉上畫線。
function crossesBody(frames: readonly UnitFrame[], origin: UnitFrame, x: number, y: number, length: number) {
    const reach = B.inner + Math.max(B.travel, length);
    for (const f of frames) {
        if (f === origin || !f.visible || f.isCorpse) continue;
        const dx = f.footX - origin.footX, dy = f.bodyCenterY - origin.bodyCenterY;
        const along = Math.min(reach, Math.max(B.inner, dx * x + dy * y));
        if ((dx - x * along) ** 2 + (dy - y * along) ** 2 < B.inner ** 2) return true;
    }
    return false;
}

export function drawContactBursts(ctx: CanvasRenderingContext2D, frames: readonly UnitFrame[], t: number) {
    for (const frame of frames) {
        if (!frame.visible || frame.isCorpse) continue;
        const pose = ultFeelStore.contact.burst(frame.agent, t);
        if (!pose) continue;
        const u = (t - pose.at) / B.life;
        const inner = B.inner + B.travel * u;
        ctx.save();
        ctx.translate(frame.footX, frame.bodyCenterY);
        const sign = pose.roll > 0 ? -1 : 1;
        ctx.scale(sign, 1);
        ctx.globalAlpha *= 1 - u * u;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = B.ink;
        ctx.lineWidth = B.border * 2;
        ctx.beginPath();
        let mask = 0;
        for (let i = 0; i < shards.length; i++) {
            const { x, y, length } = shards[i];
            if (crossesBody(frames, frame, x * sign, y, length)) continue;
            mask |= 1 << i;
            const tip = inner + length * (1 - u);
            const width = B.width * (1 - u);
            ctx.moveTo(inner * x - width * y, inner * y + width * x);
            ctx.lineTo(tip * x, tip * y);
            ctx.lineTo(inner * x + width * y, inner * y - width * x);
            ctx.closePath();
        }
        ctx.stroke();
        ctx.fillStyle = pose.red ? B.red : B.blue;
        ctx.fill();
        ctx.beginPath();
        for (let i = 0; i < shards.length; i++) {
            if (!(mask & (1 << i))) continue;
            const { x, y, length } = shards[i];
            const tip = inner + length * (1 - u) * B.coreRatio;
            ctx.moveTo(inner * x, inner * y);
            ctx.lineTo(tip * x, tip * y);
        }
        ctx.strokeStyle = B.core;
        ctx.lineWidth = B.width * (1 - u);
        ctx.stroke();
        ctx.restore();
    }
}
