import { VFXAsset, EmitterConfig } from "../../../types/VFXSchema";
import { VFX_FILMS, type VFXFilmId } from "../parts/filmManifest";
import { ACTIVE_PART_VFX } from "./active_parts";
import { MELEE_PART_VFX } from "./melee_parts";
import { film } from "./ult_parts";

// ==========================================
// 小招（非奧義）換上參考包的連續圖（tools/assets/vfx-film，配方 recipes.mjs 的 wr_a3、wr_a4、sr_a3）。
// 做法：主體換成 film，貼地的環、法陣、裂紋照舊由原資產的 PART_GROUND 零件畫（排序與六角骨架不變）。
// film 的命中對齊資產時間 0（hitAt＝清單的 pre），所以貼地零件不必挪時間。
// 小招只走連續圖、兩條管線共用，不進 3D 即時運算（engine/render3d/fx/eteru-ults 只收奧義）。
// 退回：ACTIVE_VISUALS 的 impactFx 改回舊的 FX id。
// ==========================================

/** 命中對齊資產時間 0（hitAt＝清單的 pre）；flash＝保留原資產的命中爆閃（PART 的 burst／glow），命中當下就有東西 */
function withFilm(id: string, from: string, filmId: VFXFilmId, alpha: number, flash = false): VFXAsset {
    const old = ACTIVE_PART_VFX[from] ?? MELEE_PART_VFX[from];
    const keep = (e: EmitterConfig) => e.particleType === 'PART_GROUND' || (flash && e.particleType === 'PART' && (e.part?.kind === 'burst' || e.part?.kind === 'glow'));
    return { id, emitters: [film(filmId, VFX_FILMS[filmId].pre, { fadeIn: 0.05, alpha }), ...old.emitters.filter(keep)] };
}

export const SKILL_FILM_VFX: Record<string, VFXAsset> = {
    FX_ACTIVE_RED_BLOOD_ROAR: withFilm('FX_ACTIVE_RED_BLOOD_ROAR', 'FX_ACTIVE_RED_WAR_STOMP', 'wr_a3', 0.6),
    FX_ACTIVE_RED_EXECUTE_SLASH_FILM: withFilm('FX_ACTIVE_RED_EXECUTE_SLASH_FILM', 'FX_ACTIVE_RED_EXECUTE_SLASH', 'wr_a4', 0.85, true),
    FX_ACTIVE_RED_BLOOD_TOTEM_FILM: withFilm('FX_ACTIVE_RED_BLOOD_TOTEM_FILM', 'FX_ACTIVE_RED_BLOOD_TOTEM', 'sr_a3', 0.9),
};
