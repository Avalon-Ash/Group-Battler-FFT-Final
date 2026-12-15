
import { GameEvent } from "../../../../types";
import { GameEngine } from "../../../game";
import { VFXSystem } from "../../vfx";
import { Point3D } from "../../../math/VisualMath";
import { SequenceSystem } from "../SequenceSystem";
import { SKILL_SEQUENCES } from "../../../../data/vfx/SkillSequences";
import { VFX_PRESENTATION_PARAM } from "../../../../constants";

export class CinematicVFXHandler {

    public static handle(
        event: GameEvent, 
        engine: GameEngine, 
        vfx: VFXSystem, 
        origin: Point3D, 
        target: Point3D,
        sequences: SequenceSystem
    ) {
        const skill = event.skill;
        if (!skill) return;

        // 1. DATA-DRIVEN ECS LOOKUP
        const sequence = SKILL_SEQUENCES[skill.id!];
        
        if (sequence) {
            sequences.run(sequence, target, engine, vfx, event.sourceId);
            return;
        }

        // 2. MINIMAL FALLBACK (Prevents breaking if data entry is missing)
        vfx.playBeam('GENERIC_BEAM', origin, target, event.color || VFX_PRESENTATION_PARAM.FALLBACK_WHITE, VFX_PRESENTATION_PARAM.GENERIC_BEAM_DURATION_S);
    }
}
