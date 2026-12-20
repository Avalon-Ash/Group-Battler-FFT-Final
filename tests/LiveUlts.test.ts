import { describe, expect, it } from 'vitest';
import { VFX_FILMS, type VFXFilmId } from '../data/vfx/parts/filmManifest';
import ults from '../engine/render3d/fx/eteru-ults/ults.json';
import { liveUltSeconds } from '../engine/render3d/fx/LiveUlts';

describe('3D 即時奧義（ADR 0059）', () => {
    const recipes = ults as unknown as Record<string, { from: number; hit: number; to: number; px: number }>;

    it('每張奧義連續圖都有即時參數，反過來也是', () => {
        const films = Object.keys(VFX_FILMS).filter((id) => /^\w\w_u\d$/.test(id)) // 只有奧義進即時清單；狀態與小招只走連續圖;
        expect(Object.keys(recipes).sort()).toEqual(films.sort());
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
