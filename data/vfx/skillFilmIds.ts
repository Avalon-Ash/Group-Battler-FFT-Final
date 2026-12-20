import type { VFXFilmId } from "./parts/filmManifest";
import { VFX_REGISTRY } from "./VFXRegistry";
import { SKILL_SEQUENCES } from "./SkillSequences";

// 技能用到哪些連續圖：由資料查（技能的命中特效＋序列裡的特效 → 資產的 film 零件），單一定義處。
// 預抓（UnitVFXHandler）與測試都讀這裡；連續圖的 id 不必等於技能 id。

const cache = new Map<string, readonly VFXFilmId[]>();

/** 一個登記特效用到的連續圖 */
export function fxFilmIds(fxId: string | undefined): VFXFilmId[] {
    return ((fxId ? VFX_REGISTRY[fxId]?.emitters : undefined) ?? []).flatMap((e) => (e.part?.kind === 'film' ? [e.part.film as VFXFilmId] : []));
}

export function skillFilmIds(skill: { id: string; visualHitEffect?: string }): readonly VFXFilmId[] {
    let ids = cache.get(skill.id);
    if (!ids) {
        const fx = [skill.visualHitEffect, ...(SKILL_SEQUENCES[skill.id]?.actions ?? []).map((a) => a.id)];
        ids = [...new Set(fx.flatMap(fxFilmIds))];
        cache.set(skill.id, ids);
    }
    return ids;
}
