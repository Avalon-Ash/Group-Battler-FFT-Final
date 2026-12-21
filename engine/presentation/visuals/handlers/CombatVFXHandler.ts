import { CONTACT } from "../../../../data/vfx/ult_contact";
import { GameEvent, ImpactKind } from "../../../../types";
import { isDotSkill } from "../../../core/SkillQueries";
import { VFXSystem } from "../../vfx";
import type { CameraImpactSink } from "../../ShakeDirector";
import { Point3D } from "../../../math/VisualMath";
import { COMBAT_PARAM, COMBAT_VFX, DAMAGE_TEXT_COLORS } from "../../../../constants";

export class CombatVFXHandler {
    public static handle(event: GameEvent, vfx: VFXSystem, impacts: CameraImpactSink, target: Point3D, groundZ: number, hexKey?: string) {
        if (event.type === 'HIT_FX') {
            const hitFX = event.text || 'FX_HIT_BLUE_LIGHTNING';
            const hitDamage = event.value || 0;
            const shieldAbsorb = event.absorbed || 0;
            const hitX = target.x;
            const hitY = target.y;
            const hitZ = groundZ;

            if (shieldAbsorb > 0) {
                // 與一般命中同一套錨點：看板在身體高度、貼地漣漪落在格子地面
                vfx.playEffect('FX_HIT_SHIELD_SPARK', hitX, hitY, target.z, undefined, hitZ, undefined, hexKey);
            } else {
                // 零件特效：看板貼在受擊者身體高度，貼地零件（衝擊環）落在格子地面
                const scale = event.skill?.tag === 'ULT' ? (event.skill.hits ? CONTACT.flurrySpark : CONTACT.spark) : 1;
                vfx.playEffect(hitFX, hitX, hitY, target.z, undefined, hitZ, undefined, hexKey, scale);
                if (hitDamage >= COMBAT_PARAM.HIT_MEDIUM_THRESHOLD) {
                    vfx.playEffect(hitFX, hitX + COMBAT_PARAM.HIT_FX_OFFSET, hitY - COMBAT_PARAM.HIT_FX_OFFSET, target.z, undefined, hitZ, undefined, hexKey, scale);
                }
            }

            return;
        }

        const damage = Math.abs(event.value || 0);
        const isCrit = damage > COMBAT_VFX.CRIT_DAMAGE;
        const isMassive = damage > COMBAT_VFX.MASSIVE_DAMAGE;
        let intensity = isMassive ? COMBAT_VFX.MASSIVE_INTENSITY : (isCrit ? COMBAT_VFX.CRIT_INTENSITY : 1.0);

        if (event.type === 'HEAL') {
            if (event.text === 'VAMP') {
                vfx.playEffect('FX_VAMP_BURST', target.x, target.y, target.z, event.color || DAMAGE_TEXT_COLORS.VAMP, undefined, undefined, hexKey);
            } else if (event.text === 'MP') {
                vfx.playEffect('FX_MANA_RESTORE', target.x, target.y, target.z, event.color || DAMAGE_TEXT_COLORS.MANA_RESTORE, undefined, undefined, hexKey);
            } else {
                vfx.playEffect('FX_HEAL_BURST', target.x, target.y, target.z, event.color || DAMAGE_TEXT_COLORS.HEAL, undefined, undefined, hexKey);
            }
            return;
        }

        if (event.type === 'DAMAGE') {
            if (event.text === 'SACRIFICE') {
                vfx.playEffect('FX_SELF_DAMAGE', target.x, target.y, target.z, event.color, undefined, undefined, hexKey);
                impacts.reportImpact('SACRIFICE', COMBAT_VFX.SACRIFICE_TRAUMA, event.targetId);
            } else if (event.text === 'BURN') {
                vfx.playEffect('FX_MANA_BURN', target.x, target.y, target.z, event.color || DAMAGE_TEXT_COLORS.MANA_BURN, undefined, undefined, hexKey);
            } else if (!event.skill?.projectileSpeed && !(event.skill && isDotSkill(event.skill))) {
                // Impact VFX now handled in SkillExecutor.resolveHit
                const kind: ImpactKind = isMassive ? 'MASSIVE' : (isCrit ? 'CRIT' : 'HIT');
                const trauma = isMassive ? COMBAT_VFX.MASSIVE_TRAUMA : (isCrit ? COMBAT_VFX.CRIT_TRAUMA : COMBAT_VFX.HIT_TRAUMA);
                impacts.reportImpact(kind, trauma, event.targetId);
            }
            // DOT（BURN／POISON）的持續視覺由 StatusPartPainter 依 effects.DOT.tag 逐幀繪製狀態零件；
            // 這裡曾在每一跳再播 FX_STATUS_BURN_LOOP，燒傷因此畫兩次、毒也冒火花（docs/VFX_PIPELINE_MAP.md §4.1）。
            return;
        }


        if (event.type === 'PROJECTILE_HIT') {
            // Impact VFX now handled in SkillExecutor.resolveHit
            impacts.reportImpact('PROJECTILE', COMBAT_VFX.PROJECTILE_TRAUMA * intensity, event.targetId);
            return;
        }

        if (event.type === 'IMPACT_AOE') {
            // Impact VFX now handled in SkillExecutor.resolveHit for each target
            impacts.reportImpact('AOE', COMBAT_VFX.AOE_TRAUMA * intensity, event.targetId);
        }
    }
}
