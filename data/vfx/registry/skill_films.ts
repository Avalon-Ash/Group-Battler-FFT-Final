import { VFXAsset, EmitterConfig } from "../../../types/VFXSchema";
import { VFX_FILMS, type VFXFilmId } from "../parts/filmManifest";
import { ACTIVE_PART_VFX } from "./active_parts";
import { MELEE_PART_VFX } from "./melee_parts";
import { BASIC_PART_VFX } from "./basic_parts";
import { SHARED_PART_VFX } from "./shared_parts";
import { HAZARD_VFX } from "./hazards";
import { film } from "./ult_parts";

// ==========================================
// 小招（非奧義）換上參考包的連續圖（tools/assets/vfx-film，配方 recipes.mjs 的 wr_a3、wr_a4、sr_a3）。
// 做法：主體換成 film，貼地的環、法陣、裂紋照舊由原資產的 PART_GROUND 零件畫（排序與六角骨架不變）。
// film 的命中對齊資產時間 0（hitAt＝清單的 pre），所以貼地零件不必挪時間。
// 3D 走即時運算（配方 live: true，參數在 engine/render3d/fx/eteru-ults/ults.json），2.5D 與備援走每秒 ≥ 60 格的連續圖。
// 兩種接法：
//  1. 單招專用的新 FX（上面三個 _FILM／_ROAR／_TOTEM_FILM）：技能的 visualHitEffect 與 impactFx 指向新 id。
//  2. FX_REPLACED：整個登記特效就地換掉（id 不變，共用它的招一起換，技能資料不動）。
// 退回：1 改回舊的 FX id；2 刪掉 FX_REPLACED 的那一列。技能要預抓哪些連續圖，由 skillFilmIds（data/vfx/skillFilmIds.ts）從資料查。
// ==========================================

/** 命中對齊資產時間 0（hitAt＝清單的 pre）；flash＝保留原資產的命中爆閃（PART 的 burst／glow），命中當下就有東西 */
function withFilm(id: string, from: string, filmId: VFXFilmId, alpha: number, flash = false): VFXAsset {
    const old = ACTIVE_PART_VFX[from] ?? MELEE_PART_VFX[from] ?? BASIC_PART_VFX[from] ?? SHARED_PART_VFX[from] ?? HAZARD_VFX[from];
    if (!old) throw new Error(`skill_films: 找不到舊特效 ${from}`);
    const keep = (e: EmitterConfig) => e.particleType === 'PART_GROUND' || (flash && e.particleType === 'PART' && (e.part?.kind === 'burst' || e.part?.kind === 'glow'));
    return { id, emitters: [film(filmId, VFX_FILMS[filmId].pre, { fadeIn: 0.05, alpha }), ...old.emitters.filter(keep)] };
}

/** 整個登記特效就地換成連續圖：FX id → 連續圖、不透明度、是否保留舊的命中爆閃（命中那一刻就有東西） */
export const FX_REPLACED: Record<string, { film: VFXFilmId; alpha: number; flash?: boolean }> = {
    FX_ACTIVE_RED_WAR_STOMP: { film: 'fx_active_red_war_stomp', alpha: 0.85 },
    FX_ACTIVE_RED_HAMSTRING_STRIKE: { film: 'fx_active_red_hamstring_strike', alpha: 0.85 },
    FX_ACTIVE_RED_WHIRLWIND: { film: 'fx_active_red_whirlwind', alpha: 0.85 },
    FX_ACTIVE_RED_BLOOD_BARRIER: { film: 'fx_active_red_blood_barrier', alpha: 0.85 },
    FX_ACTIVE_RED_SHADOW_SCREAM: { film: 'fx_active_red_shadow_scream', alpha: 0.85 },
    FX_ACTIVE_BLUE_JUDGMENT_SLASH: { film: 'fx_active_blue_judgment_slash', alpha: 0.85 },
    FX_ACTIVE_BLUE_PRISM_REFLECT: { film: 'fx_active_blue_prism_reflect', alpha: 0.85 },
    FX_HIT_BLUE_LIGHTNING: { film: 'fx_hit_blue_lightning', alpha: 0.85 },
    FX_ACTIVE_BLUE_ARCANE_RIPPLE: { film: 'fx_active_blue_arcane_ripple', alpha: 0.85 },
    FX_ACTIVE_BLUE_RADIANT_BURST: { film: 'fx_active_blue_radiant_burst', alpha: 0.55 },
};

export const SKILL_FILM_VFX: Record<string, VFXAsset> = {
    ...Object.fromEntries(Object.entries(FX_REPLACED).map(([id, r]) => [id, withFilm(id, id, r.film, r.alpha, r.flash)])),
    FX_ACTIVE_RED_BLOOD_ROAR: withFilm('FX_ACTIVE_RED_BLOOD_ROAR', 'FX_ACTIVE_RED_WAR_STOMP', 'wr_a3', 0.6),
    FX_ACTIVE_RED_EXECUTE_SLASH_FILM: withFilm('FX_ACTIVE_RED_EXECUTE_SLASH_FILM', 'FX_ACTIVE_RED_EXECUTE_SLASH', 'wr_a4', 0.85, true),
    FX_ACTIVE_RED_BLOOD_TOTEM_FILM: withFilm('FX_ACTIVE_RED_BLOOD_TOTEM_FILM', 'FX_ACTIVE_RED_BLOOD_TOTEM', 'sr_a3', 0.9),
};
