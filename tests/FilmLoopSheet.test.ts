import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { VFX_FILMS, type VFXFilmId } from '../data/vfx/parts/filmManifest';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';
import { filmLoop, filmSheet, filmsSettled } from '../engine/renderers/vfxparts/FilmSheets';
import { frameCountForTier } from '../engine/renderers/vfxparts/PartSpec';
import { BUILD_ID } from '../engine/core/Replay';
import { createPartPlacement, createVFXPartStore, drawPart, drawPartLoop, isPartCanvas, partFrameAt, PART_LEDGER_OWNER, placePart, type PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';

// 循環連續圖的一個格數版本只烘一張畫布，取某一格＝那張圖的來源矩形。
const LOOPS = (Object.keys(VFX_FILMS) as VFXFilmId[]).filter((id) => filmLoop(id) > 0);
const { GAP, MAX_SIDE } = VFX_PARTS.FILM_SHEET;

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
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob() })));
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close() {} })));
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

    it('烘的時候畫到哪，畫的時候就從哪取；格序和減格前的時間對得上', async () => {
        for (const tier of [0, 2]) {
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
        const released: HTMLCanvasElement[] = [];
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
        const released: HTMLCanvasElement[] = [];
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
