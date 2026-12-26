import { describe, expect, it, vi } from 'vitest';
import { Group, InstancedMesh, OrthographicCamera, Scene } from 'three';
import { VFX_FILMS, type VFXFilmId } from '../data/vfx/parts/filmManifest';
import { film } from '../data/vfx/registry/ult_parts';
import { hitOffset } from '../engine/math/HitCadence';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { FILMS } from '../tools/assets/vfx-film/recipes.mjs';
import ults from '../engine/render3d/fx/eteru-ults/ults.json';
import { LiveUlts, liveUltSeconds } from '../engine/render3d/fx/LiveUlts';
import type { Backend } from '../engine/render3d/backend/Backend';
import { LoadLedger } from '../engine/render3d/loading/LoadLedger';
import { createVFX as legacyVFX } from '../engine/render3d/fx/eteru-ults';
import { createVFX as atlasVFX } from '../engine/render3d/fx/eteru-ults/atlas';

vi.mock('../engine/render3d/fx/eteru-ults', () => ({
    createVFX: vi.fn(() => ({ group: new Group(), update() {}, estimateBytes: () => 0, dispose() {} })),
}));
vi.mock('../engine/render3d/fx/eteru-ults/atlas', { spy: true });

describe('3D 即時奧義（ADR 0059）', () => {
    const recipes = ults as unknown as Record<string, { from: number; hit: number; to: number; px: number }>;

    it('每張奧義連續圖都有即時參數；即時清單裡的都是連續圖，身上狀態不進', () => {
        const films = Object.keys(VFX_FILMS), live = Object.keys(recipes);
        expect(films.filter((id) => /^\w\w_u\d$/.test(id)).filter((id) => !live.includes(id))).toEqual([]);
        expect(live.filter((id) => !films.includes(id) || id.startsWith('st_'))).toEqual([]);
    });

    it('預載兩包並編譯清單中的每一招，暖機實際啟用 Slagfall 的網格', async () => {
        const scene = new Scene();
        const compileAsync = vi.fn(async () => {});
        const live = new LiveUlts(scene, new OrthographicCamera(), { compileAsync } as unknown as Backend, new LoadLedger(Infinity), '');
        try {
            await live.preload();
            expect(live.stats().names.sort()).toEqual(Object.keys(ults).sort());
            expect(compileAsync).toHaveBeenCalledTimes(Object.keys(ults).length);
            expect(vi.mocked(atlasVFX).mock.calls.map(([cfg]) => cfg)).toEqual([expect.objectContaining({ id: FILMS.mr_u1.fx })]);
            const oldIds = Object.entries(ults).filter(([id]) => id !== 'mr_u1').map(([, recipe]) => recipe.cfg.id);
            expect(vi.mocked(legacyVFX).mock.calls.map(([cfg]) => (cfg as { id: number }).id).sort()).toEqual(oldIds.sort());
            expect(ults.mr_u1.hit / ults.mr_u1.cfg.duration).toBeCloseTo(FILMS.mr_u1.hit);

            const restore = live.prepareWarmup();
            try {
                const meshes: string[] = [];
                scene.traverseVisible((o) => {
                    if (o instanceof InstancedMesh && o.count > 0) meshes.push(o.name);
                });
                expect(meshes.sort()).toEqual(['Filaments', 'Medium', 'rock']);
            } finally {
                restore();
            }
        } finally {
            live.dispose();
        }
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

    it('傷害那一刻主特效已經淡入完，不會半透明地爆', () => {
        for (const id of Object.keys(recipes).filter((k) => /^\w\w_u\d$/.test(k)) as VFXFilmId[]) {
            const { pre, post } = VFX_FILMS[id], fadeIn = film(id, 1).partAnim?.fadeIn;
            expect(fadeIn, id).toBeGreaterThan(0);
            expect(fadeIn! * (pre + post), id).toBeLessThanOrEqual(pre + 1e-9);
        }
    });

    it('多段奧義：收尾爆炸落在最後一下（配方的 post 跟著技能的段數與間隔走）', () => {
        // 收尾爆炸在原特效的位置（佔長度比例），從 60 格密集連續圖逐格讀出來的
        const finale = { wb_u4: 0.76, rr_u5: 0.70, wr_u4: 0.68, rr_u3: 0.61, rb_u2: 0.69 } as const;
        for (const [key, at] of Object.entries(finale)) {
            const id = key as keyof typeof finale, r = FILMS[id], hits = DEFAULT_SKILL_DB.find((s) => s.id === id)!.hits!;
            const shown = (at - r.hit) / (r.to - r.hit) * r.post;
            expect(Math.abs(shown - hitOffset(hits, hits.count - 1)), id).toBeLessThan(0.03);
        }
    });
});
