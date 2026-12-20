import { describe, it, expect } from 'vitest';
import { FX_REPLACED } from '../data/vfx/registry/skill_films';
import { VFX_FILMS } from '../data/vfx/parts/filmManifest';
import { VFX_REGISTRY } from '../data/vfx/VFXRegistry';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { fxFilmIds, skillFilmIds } from '../data/vfx/skillFilmIds';
import ults from '../engine/render3d/fx/eteru-ults/ults.json';

describe('登記特效換成連續圖（FX_REPLACED）', () => {
    it('每個被換掉的特效：連續圖在清單裡、有即時參數、資產真的用到它', () => {
        for (const [fx, r] of Object.entries(FX_REPLACED)) {
            expect(VFX_FILMS[r.film], fx).toBeDefined();
            expect((ults as Record<string, unknown>)[r.film], `${fx} 缺即時參數`).toBeDefined();
            expect(fxFilmIds(fx), fx).toEqual([r.film]);
        }
    });

    it('同一個參考特效最多給兩個登記特效用', () => {
        const uses = new Map<number, number>();
        for (const r of Object.values(FX_REPLACED)) {
            const fx = (ults as unknown as Record<string, { cfg: { id: number } }>)[r.film].cfg.id;
            uses.set(fx, (uses.get(fx) ?? 0) + 1);
        }
        for (const [fx, n] of uses) expect(n, `#${fx}`).toBeLessThanOrEqual(2);
    });

    it('預抓：技能用到的連續圖由資料查得到，影片 id 不必等於技能 id', () => {
        let covered = 0;
        for (const [fx, r] of Object.entries(FX_REPLACED)) {
            const users = DEFAULT_SKILL_DB.filter((s) => s.visualHitEffect === fx);
            for (const s of users) { expect(skillFilmIds(s), s.id).toContain(r.film); covered++; }
        }
        expect(covered).toBeGreaterThan(0);
    });
});
