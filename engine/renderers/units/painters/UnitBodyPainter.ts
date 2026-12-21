
// ╔══════════════════════════════════════════════════════════╗
// ║  UnitBodyPainter — 存活單位的主體繪製                    ║
// ║  職責：hp > 0 單位的本體（精靈或替換本體）與衝刺殘影       ║
// ║  （血條在 HUDRenderer、狀態在 StatusOrchestrator）       ║
// ║  [ARCH] 陣營外觀來源：getAgentSkin (factionTint SSOT)     ║
// ║  [ARCH] hp <= 0 時 early return，死亡演出由 UnitDeathPainter ║
// ║  [ARCH] AnimState 由 AnimationSystem 寫入，此處唯讀       ║
// ║  [ARCH] 衝刺殘影：本體之前呼叫 UnitAfterimagePainter，偏移讀 ║
// ║  UnitFrame.ghosts（局部座標原點＝腳底繪製點，RenderSpec §10）║
// ║  [ARCH] 本體替換：變羊 → PolymorphPainter（取代精靈），畫在同 ║
// ║  一個局部座標，腳底貼 UNIT_SPRITE.footOffsetLocal             ║
// ║  [ARCH] 純繪製動態（浮動、傾斜、奧義脈動、出生下落）參數在  ║
// ║  UNIT_BODY_MOTION；只動局部座標，不進 UnitFrame／排序鍵，   ║
// ║  發射點不跟著浮動（RenderSpec §4）                          ║
// ║  [ARCH] 奧義直傷與暈眩共用腳底支點，排序與錨點不變。         ║
// ║  [ARCH] 身上的狀態特效不在這裡（StatusPartPainter 的循環連續  ║
// ║  圖）；暈眩繞腳底搖晃。3D 本體由 render3d 畫，不經此檔。║
// ╚══════════════════════════════════════════════════════════╝

import { ultFeelStore } from "../../../presentation/vfx/UltFeelStore";
import { Agent } from "../../../game";
import { AnimState } from "../../../../types";
import { UNIT_SCALE, UNIT_SPRITE } from "../../../../constants";
import { SpriteUnitRenderer } from "../factions/SpriteUnitRenderer";
import { PolymorphPainter } from "./PolymorphPainter";
import { VisualMath } from "../../../math/VisualMath";
import { getAgentSkin } from "../../../../data/units/factionTint";
import { UnitAfterimagePainter } from "./UnitAfterimagePainter";
import type { UnitFrame } from "../../frame/UnitFrame";
import { unitFallProgress } from "../../../../data/units/appearance/fallMotion";
import {
    unitBodyBob,
    unitFallScale,
    unitFallTumble,
    unitSpawnMotion,
    unitSpeedLean,
    unitStunMotion,
    unitUltPulseScale,
    type SpawnMotion,
    type StunMotion,
} from "../../../../data/units/appearance/bodyMotion";
import { StatusArtPainter } from '../../status/painters/StatusArtPainter';

const spawnScratch: SpawnMotion = { dropOffset: 0, alpha: 1 };
const stunScratch: StunMotion = { rollRad: 0, scaleY: 1 };

export const UnitBodyPainter = {
    draw(
        ctx: CanvasRenderingContext2D, 
        agent: Agent, 
        px: number, py: number, 
        t: number, 
        isSilhouette: boolean, 
        _isSelected: boolean,
        _scaleFactor: number,
        terrainHeight: number,
        frame: UnitFrame | null = null
    ) {
        if (agent.hp <= 0 || agent.banished || agent.outOfBounds) return;
        
        const tiltAngle = unitSpeedLean(agent.physics.vx, agent.physics.vy, agent.facing) * agent.facing;
        const finalRotation = agent.physics.angle + tiltAngle;
        const bodyFloat = unitBodyBob(agent.movementType, t);
        const polymorphed = agent.view.visualStatus === 'POLYMORPH';

        // 衝刺／高速移動殘影：本體之前、單位局部座標（原點＝腳底繪製點），偏移來自 UnitFrame（RenderSpec §10）
        if (frame && frame.ghostCount > 0 && !isSilhouette && !polymorphed) {
            UnitAfterimagePainter.draw(ctx, agent, frame, t, finalRotation, bodyFloat);
        }

        ctx.save(); 
        const pz = agent.physics.z;
        const bodyY = VisualMath.getVisualBodyCenterY(py, pz);
        ctx.translate(px + agent.view.visualOffset.x, bodyY + agent.view.visualOffset.y);

        // 墜落：繞身體中心翻滾並縮小（淡出由 UnitRenderSystem.drawAssembly 整組套用）
        const fall = unitFallProgress(pz);
        if (fall > 0) {
            ctx.rotate(unitFallTumble(fall, agent.facing));
            const fs = unitFallScale(fall);
            ctx.scale(fs, fs);
        }

        if (agent.animState === AnimState.CAST_ULT) {
            const ultPulse = unitUltPulseScale(agent.animState, agent.castTimer, agent.castingAnimationTimer);
            ctx.scale(ultPulse, ultPulse);
        }

        if (agent.spawnTimer > 0) {
            const spawn = unitSpawnMotion(agent.spawnTimer, spawnScratch);
            ctx.translate(0, spawn.dropOffset);
            ctx.globalAlpha *= spawn.alpha;
        }

        ctx.scale(UNIT_SCALE, UNIT_SCALE);
        ctx.rotate(finalRotation);

        ctx.translate(0, bodyFloat);

        ctx.save();
        const stun = unitStunMotion(StatusArtPainter.stunned(agent), t, stunScratch);
        ultFeelStore.contact.apply(agent, t, stun);
        if (stun.rollRad !== 0 || stun.scaleY !== 1) {
            ctx.translate(0, UNIT_SPRITE.footOffsetLocal);
            ctx.rotate(stun.rollRad);
            ctx.scale(1, stun.scaleY);
            ctx.translate(0, -UNIT_SPRITE.footOffsetLocal);
        }

        // 等圖集載好才換成羊
        const bodyReplaced = polymorphed && PolymorphPainter.draw(ctx, agent, t, isSilhouette);
        if (!bodyReplaced) {
            // Layer 2: Main Body (Sprite Atlas with 5-line team circle fallback on load failure)
            if (SpriteUnitRenderer.canRender(agent)) {
                SpriteUnitRenderer.draw(ctx, agent, t, isSilhouette);
            } else {
                ctx.fillStyle = isSilhouette ? UNIT_SPRITE.fallbackSilhouetteColor : getAgentSkin(agent).fallbackBodyColor;
                ctx.beginPath();
                ctx.arc(0, 0, UNIT_SPRITE.fallbackRadius, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
        
        ctx.restore(); 
    }
};
