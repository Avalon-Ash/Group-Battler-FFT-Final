import sharp from 'sharp';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { VFX_FILMS, type VFXFilmId } from '../data/vfx/parts/filmManifest';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';
import { filmCellX, filmCellY, filmLoop, filmSheet, filmSource, filmsSettled } from '../engine/renderers/vfxparts/FilmSheets';
import { frameCountForTier } from '../engine/renderers/vfxparts/PartSpec';
import { BUILD_ID } from '../engine/core/Replay';
import { createPartPlacement, createVFXPartStore, drawPart, drawPartLoop, isPartCanvas, partFrameAt, PART_LEDGER_OWNER, partFrameCount, placePart, type PartImage, type PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';

// 照原尺寸、原格數播的連續圖直接用解碼好的整張；減格或縮小的循環圖烘成一張畫布。兩種都是取某一格＝那張圖的來源矩形。
const LOOPS = (Object.keys(VFX_FILMS) as VFXFilmId[]).filter((id) => filmLoop(id) > 0);
const { GAP, MAX_SIDE } = VFX_PARTS.FILM_SHEET;
/** 邊緣最多可以有多不透明（0～255）：看不出來 */
const EDGE_ALPHA_MAX = 2;

/** 記下每一格畫到畫布的哪裡（setTransform 的平移＋目的矩形左上角） */
interface Cut { canvas: HTMLCanvasElement; x: number; y: number }
function recorder() {
    const cuts: Cut[] = [];
    const surface = (w: number, h: number) => {
        const canvas = { width: w, height: h } as HTMLCanvasElement;
        let m = [1, 0, 0, 1, 0, 0];
        const ctx = {
            setTransform: (...a: number[]) => { m = a; },
            drawImage: (_img: unknown, ...a: number[]) => { cuts.push({ canvas, x: m[4] + a[4] * m[0], y: m[5] + a[5] * m[3] }); },
        };
        return { canvas, ctx: ctx as unknown as CanvasRenderingContext2D };
    };
    return { cuts, surface };
}
const settle = async (): Promise<void> => { await filmsSettled(); await new Promise((r) => setTimeout(r, 0)); };

beforeEach(() => {
    // 假的 blob 就是檔名，解碼出來的圖照清單的大小；close 之後寬高歸零，和瀏覽器一樣
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, blob: async () => /(\w+)\.webp/.exec(url)![1] })));
    vi.stubGlobal('createImageBitmap', vi.fn(async (id: VFXFilmId) => {
        const { width, height } = filmSource(id);
        return { width, height, close() { this.width = this.height = 0; } };
    }));
});
afterEach(() => vi.unstubAllGlobals());

describe('循環連續圖排成一張', () => {
    it('每種狀態、每個品質階層、各種烘焙倍率：格子不重疊、彼此留空隙、單張邊長不超過上限', () => {
        expect(LOOPS.length).toBeGreaterThan(0);
        for (const id of LOOPS) for (let tier = 0; tier < VFX_PARTS.TIER_FRAME_RATIO.length; tier++) for (const scale of [1, 0.45, VFX_PARTS.MIN_BAKE_SCALE_MUL]) {
            const f = VFX_FILMS[id];
            const w = Math.ceil(f.fw * scale), h = Math.ceil(f.fh * scale), count = frameCountForTier('film', tier, f.frames);
            const s = filmSheet(count, w, h);
            expect(Math.max(s.width, s.height), id).toBeLessThanOrEqual(MAX_SIDE);
            expect(s.cols * Math.ceil(count / s.cols), id).toBeGreaterThanOrEqual(count);
            // 格距＝格子＋空隙，最後一格還在圖裡
            expect(s.cols * (w + GAP), id).toBe(s.width);
            expect(Math.ceil(count / s.cols) * (h + GAP), id).toBe(s.height);
        }
    });

    it('原尺寸、原格數：解碼好的整張直接當來源，不畫任何畫布；播一次的也一樣', async () => {
        for (const id of ['st_burn', 'fx_active_blue_radiant_burst'] as const) {
            const { cuts, surface } = recorder();
            const store = createVFXPartStore(surface, () => 0);
            const sprite = store.get({ kind: 'film', film: id });
            await settle();
            const f = VFX_FILMS[id];
            expect(sprite.frames).toHaveLength(1);
            expect('close' in sprite.frames[0]).toBe(true);
            expect(isPartCanvas(sprite.frames[0])).toBe(true);
            expect(partFrameCount(sprite)).toBe(f.frames);
            expect(cuts).toEqual([]);
            const at = createPartPlacement();
            for (let i = 0; i < f.frames; i++) {
                placePart(sprite, 0, 0, { frame: i }, 1, 1, at);
                expect([at.srcX, at.srcY, at.srcW, at.srcH]).toEqual([(i % f.cols) * f.fw, Math.floor(i / f.cols) * f.fh, f.fw, f.fh]);
                expect(at.srcY + at.srcH).toBeLessThanOrEqual(sprite.frames[0].height);
            }
        }
    });

    it('每張原圖的大小和清單對得上，而且每一格的邊緣都是透明的（格子緊鄰，取樣才不會沾到隔壁格）', async () => {
        await Promise.all((Object.keys(VFX_FILMS) as VFXFilmId[]).map(async (id) => {
            const { data, info } = await sharp(`public/assets/vfx/${id}.webp`).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
            const s = filmSource(id);
            expect([info.width, info.height], id).toEqual([s.width, s.height]);
            let edge = 0;
            for (let i = 0; i < s.count; i++) {
                const x = filmCellX(s, i), y = filmCellY(s, i);
                for (let k = 0; k < s.w; k++) edge = Math.max(edge, data[y * info.width + x + k], data[(y + s.h - 1) * info.width + x + k]);
                for (let k = 0; k < s.h; k++) edge = Math.max(edge, data[(y + k) * info.width + x], data[(y + k) * info.width + x + s.w - 1]);
            }
            expect(edge, id).toBeLessThanOrEqual(EDGE_ALPHA_MAX);
        }));
    }, 30_000);

    it('減格時：烘的時候畫到哪，畫的時候就從哪取；格序和減格前的時間對得上', async () => {
        for (const tier of [2, 3]) {
            const { cuts, surface } = recorder();
            const store = createVFXPartStore(surface, () => tier);
            const sprite = store.get({ kind: 'film', film: 'st_burn' });
            expect(sprite.sheet).toBeNull(); // 還沒解碼：一張 1×1 的空白
            await settle();
            const count = frameCountForTier('film', tier, VFX_FILMS.st_burn.frames);
            expect(sprite.frames).toHaveLength(1);
            expect(isPartCanvas(sprite.frames[0])).toBe(true);
            expect(sprite.sheet?.count).toBe(count);
            expect(cuts).toHaveLength(count);
            const at = createPartPlacement();
            for (let i = 0; i < count; i++) {
                placePart(sprite, 0, 0, { frame: i }, 1, 1, at);
                expect(at.img).toBe(sprite.frames[0]);
                expect([at.srcX, at.srcY]).toEqual([cuts[i].x, cuts[i].y].map((v) => expect.closeTo(v, 6)));
                expect([at.srcW, at.srcH]).toEqual([sprite.sheet!.w, sprite.sheet!.h]);
            }
            // 減格後一圈還是同樣長
            expect(count / sprite.fps).toBeCloseTo(filmLoop('st_burn'));
            expect(partFrameAt(sprite, filmLoop('st_burn') * 1.5)).toBe(Math.floor(count / 2));
        }
    });

    it('頭尾相接：最後一格和第一格從同一張圖取', async () => {
        const store = createVFXPartStore(recorder().surface, () => 0);
        const sprite = store.get({ kind: 'film', film: 'st_burn' });
        await settle();
        const calls: unknown[][] = [];
        const ctx = { globalAlpha: 1, globalCompositeOperation: 'source-over', drawImage: (...a: unknown[]) => calls.push(a) } as unknown as CanvasRenderingContext2D;
        const n = sprite.sheet!.count;
        drawPartLoop(ctx, sprite, 0, 0, (n - 0.5) / sprite.fps, {});
        const last = createPartPlacement(), first = createPartPlacement();
        placePart(sprite, 0, 0, { frame: n - 1 }, 1, 1, last);
        placePart(sprite, 0, 0, { frame: 0 }, 1, 1, first);
        expect(calls.map((c) => c.slice(0, 5))).toEqual([last, first].map((p) => [sprite.frames[0], p.srcX, p.srcY, p.srcW, p.srcH]));
    });

    it('一格一張的零件照舊用五個參數貼整張', () => {
        const calls: unknown[][] = [];
        const ctx = { globalAlpha: 1, globalCompositeOperation: 'source-over', drawImage: (...a: unknown[]) => calls.push(a) } as unknown as CanvasRenderingContext2D;
        const img = { width: 4, height: 4 } as HTMLCanvasElement;
        const sprite: PartSprite = { frames: [img], width: 2, height: 2, anchorX: 1, anchorY: 1, blend: 'source-over', light: null, fps: 0, bytes: 64, key: 'k' };
        drawPart(ctx, sprite, 5, 5);
        expect(calls).toEqual([[img, 4, 4, 2, 2]]);
    });
});

it('連續圖的網址帶建置版本（同名換內容時不會拿舊快取切錯格）', async () => {
    const store = createVFXPartStore(recorder().surface, () => 0);
    store.get({ kind: 'film', film: 'st_regen' });
    await settle();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((u) => u.includes('st_regen'))).toEqual([expect.stringMatching(new RegExp(`\\?v=${BUILD_ID}$`))]);
});

describe('釋放與格數版本', () => {
    it('整張只通知釋放一次、寬高歸零，快取與帳本回到 0；記的位元組就是畫布大小', async () => {
        const store = createVFXPartStore(recorder().surface, () => 0);
        const book: Record<string, number> = {};
        store.setLedger({ makeRoom: () => true, add: (o, b) => { book[o] = (book[o] ?? 0) + b; }, remove: (o, b) => { book[o] -= b; } });
        const sprite = store.get({ kind: 'film', film: 'st_poison' });
        await settle();
        const canvas = sprite.frames[0];
        expect(store.bytes()).toBe(canvas.width * canvas.height * 4);
        expect(sprite.bytes).toBe(store.bytes());
        expect(book[PART_LEDGER_OWNER]).toBe(store.bytes());
        const released: PartImage[] = [];
        store.onRelease((c) => released.push(c));
        store.clear();
        store.clear();
        expect(released).toEqual([canvas]);
        expect([canvas.width, canvas.height, store.bytes(), book[PART_LEDGER_OWNER]]).toEqual([0, 0, 0, 0]);
    });

    it('換到別的格數版本時，還在用的那一套不丟；被丟掉的重切後速度跟著格數走', async () => {
        let tier = 0;
        const store = createVFXPartStore(recorder().surface, () => tier);
        const spec = { kind: 'film', film: 'st_shield' } as const;
        const held = store.get(spec);
        await settle();
        const canvas = held.frames[0];
        const released: PartImage[] = [];
        store.onRelease((c) => released.push(c));

        tier = 2;
        const fewer = store.get(spec);
        await settle();
        expect(fewer.sheet!.count).toBeLessThan(held.sheet!.count);
        expect(released).not.toContain(canvas);
        expect(held.frames[0]).toBe(canvas);

        // 快取清掉後，手上那個 sprite 換成現在階層的格數：一圈的長度不能變
        store.clear();
        void held.frames;
        await settle();
        expect(held.sheet!.count).toBe(fewer.sheet!.count);
        expect(held.sheet!.count / held.fps).toBeCloseTo(filmLoop('st_shield'));
    });
});
