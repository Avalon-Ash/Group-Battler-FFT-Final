import { describe, expect, it } from 'vitest';
import { VFX_FILMS, type VFXFilmId } from '../data/vfx/parts/filmManifest';
import ults from '../engine/render3d/fx/eteru-ults/ults.json';
import { liveUltSeconds } from '../engine/render3d/fx/LiveUlts';

describe('3D 即時奧義（ADR 0059）', () => {
    const recipes = ults as unknown as Record<string, { from: number; hit: number; to: number; px: number }>;

    it('每張奧義連續圖都有即時參數；即時清單裡的都是連續圖，身上狀態不進', () => {
        const films = Object.keys(VFX_FILMS), live = Object.keys(recipes);
        expect(films.filter((id) => /^\w\w_u\d$/.test(id)).filter((id) => !live.includes(id))).toEqual([]);
        expect(live.filter((id) => !films.includes(id) || id.startsWith('st_'))).toEqual([]);
    });

    it('開頭、命中、結尾對到原特效的同一刻', () => {
        for (const [key, r] of Object.entries(recipes)) {
            const id = key as VFXFilmId;
            const { pre, post } = VFX_FILMS[id];
            expect(liveUltSeconds(id, r, 0), id).toBeCloseTo(pre > 0 ? r.from : r.hit);
            expect(liveUltSeconds(id, r, pre / (pre + post)), id).toBeCloseTo(r.hit);
            expect(liveUltSeconds(id, r, 1), id).toBeCloseTo(r.to);
            expect(r.px, id).toBeGreaterThan(0);
        }
    });
});
