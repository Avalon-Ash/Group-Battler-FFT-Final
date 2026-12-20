import { Agent, GameEvent } from "../../../../types";
import { GameEngine } from "../../../game";
import { VFXSystem } from "../../vfx";
import type { CameraImpactSink } from "../../ShakeDirector";
import { Point3D } from "../../../math/VisualMath";
import { HexUtils } from "../../../utils";
import { AOE_BREAK, aoeBreakFxId, castBreakFxId, castBreakBurstFxId } from "../../../../data/vfx/registry/cast_break";
import { VFX_PRESENTATION_PARAM } from "../../../../constants";
import { VFX_FILMS, type VFXFilmId } from "../../../../data/vfx/parts/filmManifest";
import { FACTION_VISUALS } from "../../../../data/vfx/faction_visuals";
import { fxFilmIds, skillFilmIds } from "../../../../data/vfx/skillFilmIds";
import { filmLoop, filmReplaced, preloadFilm } from "../../../renderers/vfxparts/FilmSheets";
import { warmFilms } from "../../../renderers/vfxparts/VFXPartStore";

export class UnitVFXHandler {
    /** 單位上場前先備好它會用到的連續圖：抓檔（奧義，和誰都可能中的身上狀態）、解碼小招。VisualSystem 對每個新單位呼叫一次——開戰前就放在場上的單位不會有 SPAWN 事件 */
    public static prepareFilms(agent: Agent, engine: GameEngine): void {
        const owned = new Set<string>((agent.skillIds ?? []).filter((x): x is string => !!x));
        for (const sid of agent.skillIds ?? []) { const sk = sid ? engine.skillDB.find((s) => s.id === sid) : undefined; if (sk) for (const f of skillFilmIds(sk)) owned.add(f); }
        for (const f of fxFilmIds(FACTION_VISUALS[agent.team].defaultHitEffect)) owned.add(f); // 技能沒指定命中特效時的陣營預設
        const ids = Object.keys(VFX_FILMS) as VFXFilmId[];
        for (const id of ids) if (!filmReplaced(id) && (filmLoop(id) || owned.has(id))) void preloadFilm(id).catch(() => {});
        warmFilms(ids.filter((id) => owned.has(id)));
    }

    public static handle(event: GameEvent, engine: GameEngine, vfx: VFXSystem, impacts: CameraImpactSink, origin: Point3D, groundZ: number, hexKey?: string) {
        
        if (event.type === 'DEATH') {
            impacts.reportImpact('DEATH', VFX_PRESENTATION_PARAM.DEATH_TRAUMA, event.targetId ?? event.sourceId);
            return;
        }

        if (event.type === 'SPAWN') {
            const agent = engine.agents.find(a => a.id === event.sourceId);
            if (agent) UnitVFXHandler.prepareFilms(agent, engine);
            const isRed = agent?.team === 1; // Team.RED is 1
            const fxId = isRed ? 'FX_SPAWN_RED' : 'FX_SPAWN_BLUE';
            vfx.playEffect(fxId, origin.x, origin.y, groundZ, event.color, groundZ, undefined, hexKey);
            return;
        }

        if (event.type === 'CAST_BREAK') {
            const progress = event.value || VFX_PRESENTATION_PARAM.CAST_BREAK_DEFAULT_PROGRESS;
            const powerScale = 0.5 + progress;

            vfx.playEffect(castBreakBurstFxId(event.team), origin.x, origin.y, origin.z, undefined, groundZ, undefined, hexKey);
            vfx.playEffect(castBreakFxId(event.team), origin.x, origin.y, groundZ, undefined, groundZ, undefined, hexKey);
            if (event.hexes && event.hexes.length > 0) UnitVFXHandler.playAoeBreak(event, engine, vfx);
            
            if (event.skill && event.skill.tag === 'ULT') {
                impacts.reportImpact('CAST_BREAK_ULT', 0.5 * powerScale, event.sourceId);
                vfx.playEffect('FX_HIT_GENERIC', origin.x, origin.y, origin.z, undefined, groundZ, undefined, hexKey);
            } else {
                impacts.reportImpact('CAST_BREAK', VFX_PRESENTATION_PARAM.CAST_BREAK_TRAUMA * powerScale, event.sourceId); 
            }
            return;
        }
    }

    /** AOE 預警崩解（ART_SPEC §13）：由最外圈往中心依序熄滅 */
    private static playAoeBreak(event: GameEvent, engine: GameEngine, vfx: VFXSystem) {
        const hexes = event.hexes!;
        let sq = 0, sr = 0;
        for (const h of hexes) { sq += h.q; sr += h.r; }
        const center = HexUtils.round(sq / hexes.length, sr / hexes.length);
        let maxDist = 0;
        for (const h of hexes) maxDist = Math.max(maxDist, HexUtils.dist(h, center));
        for (const h of hexes) {
            const band = Math.min(AOE_BREAK.BANDS - 1, maxDist - HexUtils.dist(h, center));
            const p = HexUtils.toPx(h.q, h.r, engine.mapConfig);
            const z = engine.getTerrainHeight(h.q, h.r);
            vfx.playEffect(aoeBreakFxId(event.team, band), p.x, p.y, z, undefined, z, undefined, `${h.q},${h.r}`);
        }
    }
}
