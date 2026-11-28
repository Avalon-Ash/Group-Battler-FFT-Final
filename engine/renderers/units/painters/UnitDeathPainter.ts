import { Agent } from "../../../../types";
import { UNIT_SPRITE, UNIT_SCALE } from "../../../../constants";
import { getAgentSkin } from "../../../../data/units/factionTint";
import { SpriteUnitRenderer } from "../factions/SpriteUnitRenderer";
import { VisualMath } from "../../../math/VisualMath";
import { computeDeathFade, computeDeathOffset, DeathOffset, type DeathFade } from "../../../../data/units/appearance/deathMotion";

const scratchFade: DeathFade = { fall: 0, alpha: 1, sink: 0 };

export class UnitDeathPainter {

    /**
     * 死亡擊飛位移：以 Ragdoll 軀幹的初速（受擊方向）與死亡經過時間推導（渲染層無狀態）。
     * x/y 供 UnitRenderSystem 併入繪製位置與深度排序；lift 由本繪製器套用。
     */
    public static getKnockOffset(agent: Agent): DeathOffset {
        const v = UnitDeathPainter.getKnockVelocity(agent);
        return computeDeathOffset(v.vx, v.vy, v.vz, agent.deathTimer);
    }

    /** Ragdoll 軀幹初速（擊飛滑行的唯一輸入） */
    public static getKnockVelocity(agent: Agent): { vx: number; vy: number; vz: number } {
        const bones = agent.ragdoll;
        if (bones) {
            for (let i = 0; i < bones.length; i++) {
                if (bones[i].id === 'torso') return { vx: bones[i].vx, vy: bones[i].vy, vz: bones[i].vz };
            }
        }
        return { vx: 0, vy: 0, vz: 0 };
    }

    /**
     * 繪製死亡中的單位（hp <= 0 且尚未 fullyDead）。淡出與下沉只讀 computeDeathFade（打光通道的屍體光也讀它）。
     * isSilhouette：只畫剪影形狀（打光幾何遮罩經 SpriteCapture 擷取；不畫備援圓形）
     */
    public static draw(
        ctx: CanvasRenderingContext2D,
        agent: Agent,
        visX: number,
        visY: number,
        alpha: number,
        t: number,
        isSilhouette = false,
    ): void {
        if (agent.fullyDead || agent.outOfBounds) return;

        const fade = computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION, scratchFade);
        const fadeAlpha = fade.alpha;
        const sinkY = fade.sink;

        if (fadeAlpha <= 0) return;

        const pz = agent.physics.z;
        const bodyY = VisualMath.getVisualBodyCenterY(visY, pz);

        // 擊飛的水平位移已在提交繪製時併入位置與深度排序（UnitRenderSystem），這裡只負責彈跳離地高度
        const knock = UnitDeathPainter.getKnockOffset(agent);

        ctx.save();
        ctx.globalAlpha = fadeAlpha * alpha;
        ctx.translate(visX, bodyY + sinkY - knock.lift);
        ctx.scale(UNIT_SCALE, UNIT_SCALE);
        if (SpriteUnitRenderer.canRender(agent)) {
            SpriteUnitRenderer.draw(ctx, agent, t, isSilhouette);
        } else if (!isSilhouette) {
            ctx.fillStyle = getAgentSkin(agent).fallbackBodyColor;
            ctx.beginPath();
            ctx.arc(0, 0, UNIT_SPRITE.fallbackRadius, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}
