/**
 * VFXPartStore — 特效零件的烘焙快取與執行期繪製（ART_SPEC §7、§8；ADR 0041）
 * -----------------------------------------------------------------------------
 *  - get(spec)：參數量化 → 依品質階層決定影格數 → 快取命中直接回傳；未命中時先算新零件位元組、
 *    先淘汰到放得下（並向已接上的記憶體帳本 makeRoom）再建畫布烘焙，快取至少留一筆。
 *  - 淘汰、clear()、setBakeScale 釋放的每張畫布先通知 onRelease（每張一次）、再把寬高設 0；
 *    被淘汰但仍被持有的 sprite 讀 frames 時透明重取（必要時重烘），各 painter 不變。
 *  - 快取鍵只含參數與影格數，不含時間；觸控裝置的上限至少取 CONSTRAINED_MIN_LIMIT_TIER（影格數仍跟實際階層）。
 *  - drawPart：執行期只用 drawImage／globalAlpha／globalCompositeOperation／平移縮放旋轉。
 *  - 貼地或直立由 DrawPartOptions.ground 明確標記（ADR 0039）：貼地零件的壓扁（ISO_SCALE_Y）由它導出；
 *    scaleY 只表示直立零件的拉長。零件光是不是貼地、畫家橋落在哪個平面，都讀這個標記。
 *  - 仿光效零件（PartSpec.partLight）畫在畫家橋的記錄畫筆上時，drawPart 在同一筆貼圖附上它的光與錨點（partLightMark），貼圖照畫。
 *  - 畫法（PartBakers）延後載入：partBakersReady 之前烘的是空白，載完清一次快取重烘。
 *  - 連續圖（零件 film）不烘焙：第一次取用先給一張 1×1 的空白並開始解碼，解完換掉留白的條目（filmReady）；已經做好的格數版本不動。
 *  - 連續圖照原尺寸、原格數播時，解碼好的整張圖（ImageBitmap）直接當來源，不經 2D 畫布；要縮小或減格才切成畫布（ADR 0084）。
 *  - 有 sheet 的（原圖直接用的、循環的）只有一張圖：sheet 是排法，取某一格＝那張圖的來源矩形（placePart 給 srcX/srcY/srcW/srcH）；
 *    位元組、淘汰、onRelease 都以整張為單位。格數一律問 partFrameCount，不讀 frames.length。
 *  - 純衍生資源快取（不持遊戲狀態），可注入 createSurface 與 getTier 供測試。
 *  - 受限裝置由 Render3D 經 setBakeScale 設定烘焙倍率；倍率改變時清空快取重烘，
 *    並在 sourceBakeScales 登記每張縮小畫布的倍率（getPartSourceScale 是唯一查詢點，畫家橋讀它以免重複縮圖）。
 *  - 烘出的每張畫布皆登記進 partCanvases（WeakSet），由 isPartCanvas 回答；畫家橋據此不因閒置丟掉零件貼圖，只跟著 onRelease。
 */

import { ISO_SCALE_Y } from '../../../constants';
import { VFX_PARTS } from '../../../data/vfx/parts/partConfig';
import { VFX_FILMS, type VFXFilmId } from '../../../data/vfx/parts/filmManifest';
import { decodeFilm, filmReplaced, drawFilmFrame, filmLoop, filmSheet, filmSource, filmCellX, filmCellY, isUltFilm, type FilmSheet } from './FilmSheets';
import { createCanvas } from '../../graphics/CanvasUtils';
import { getQualityTier, isMemoryConstrainedDevice } from '../RenderQuality';
import { type PartSpec, type PartKind, type PartLight, normalizePartSpec, partKey, partBounds, partBlend, partBakeScale, partLight, frameCountForTier, baseFrameCount, emblemCounterRotation } from './PartSpec';
import { BridgePlane, UNMARKED_PLANE, bridgeLightContexts, partLightMark, planeMark } from '../bridge/PlaneMark';

/** 畫法只在烘焙時用到，另成一包（約 12 kB gzip）不擋啟動；載到之前烘出來的是空白畫布 */
let bakePart: typeof import('./PartBakers').bakePart | null = null;
let bakedBlank = false;

/** 零件的來源圖：烘出來的畫布，或直接拿來用的連續圖原圖 */
export type PartImage = HTMLCanvasElement | ImageBitmap;

export interface PartSprite {
    /** 影格（靜態零件只有一張；有 sheet 時全部影格都在 frames[0]） */
    frames: PartImage[];
    /** 連續圖的排法；沒有就是一格一張畫布 */
    sheet?: FilmSheet | null;
    /** 世界單位尺寸與錨點 */
    width: number;
    height: number;
    anchorX: number;
    anchorY: number;
    blend: GlobalCompositeOperation;
    /** 立體罩子底面中心到貼地前緣的距離（世界像素，縮放前）：排序鍵往前推這麼多，前半面才不會被自己罩住的地面蓋掉（RenderSpec §2） */
    footReach?: number;
    /** 播一次的連續圖（奧義；循環的狀態連續圖沒有這個值，照 fps 循環）：影格依粒子壽命播一次、相鄰兩格淡接；值＝畫面的平均不透明度（淡接時兩格的權重要用） */
    film?: number;
    /** 連續圖是哪一張（3D 管線用它換成即時特效，LiveUlts） */
    filmId?: VFXFilmId;
    /** 仿光效零件的光（PartSpec.partLight）；null＝不是 */
    light: PartLight | null;
    /** 建議播放速率：影格數因品質階層減少時同步降低，循環週期不變 */
    fps: number;
    /** 估算記憶體（RGBA bytes，含全部影格） */
    bytes: number;
    key: string;
}

export type PartSurfaceFactory = (width: number, height: number) => { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

export interface DrawPartOptions {
    frame?: number;
    scale?: number;
    /**
     * 貼地零件（在地面上的法陣、環、光暈）：先在地面旋轉、再壓扁 ISO_SCALE_Y 投影到畫面。
     * 貼地的唯一標記（ADR 0039）：零件光是不是貼地、畫家橋落在水平面還是鉛直面，都讀它。設了就不看 scaleY。
     */
    ground?: boolean;
    /** 直立零件的垂直拉長（光柱依高度拉長；在旋轉之後套用）。貼地零件不用它，用 ground */
    scaleY?: number;
    /** 弧度 */
    rotation?: number;
    alpha?: number;
    /** 覆寫零件預設混合模式 */
    blend?: GlobalCompositeOperation;
}

function basePartFps(kind: PartKind): number {
    if (kind === 'flame') return VFX_PARTS.FPS.flame;
    if (kind === 'bolt') return VFX_PARTS.FPS.bolt;
    if (kind === 'beam') return VFX_PARTS.FPS.beam;
    return 0;
}

/** 畫布烘焙時套用的倍率（1 不登記）；「來源圖已是什麼倍率」的唯一來源，畫家橋讀它以免重複縮圖 */
const bakedScales = new WeakMap<CanvasImageSource, number>();
/** 零件快取擁有的來源圖（弱參照，不延長壽命）；isPartCanvas 的唯一真相 */
const partCanvases = new WeakSet<CanvasImageSource>();

/** 查詢來源圖烘焙時套用的解析度倍率（1＝原倍率；VFXPartStore 縮小烘焙的畫布回當時倍率） */
export function getPartSourceScale(image: CanvasImageSource): number {
    return bakedScales.get(image) ?? 1;
}

/**
 * 記憶體帳本在零件快取這一側看到的介面（ADR 0041；實作是 engine/render3d/loading/LoadLedger）。
 * 烘焙前 makeRoom(新零件的位元組)、烘完 add、淘汰或清空時 remove；owner 固定是 PART_LEDGER_OWNER。
 */
export interface MemoryLedgerSink {
    makeRoom(bytes: number): boolean;
    add(owner: string, bytes: number): void;
    remove(owner: string, bytes: number): void;
}

/** 零件快取在帳本裡的擁有者名稱 */
export const PART_LEDGER_OWNER = 'vfxParts';

/** 零件畫布被釋放（淘汰、清空、改倍率）時通知的對象；畫家橋用它立刻丟掉對應的貼圖（ADR 0041） */
export type PartReleaseListener = (image: PartImage) => void;

const BYTES_PER_PIXEL = 4;

/** 烘焙尺寸與位元組（先淘汰判斷與實際建畫布共用這一份，不寫兩處） */
function partMetrics(n: PartSpec, frameCount: number, scaleMul: number, constrained: boolean) {
    const b = partBounds(n);
    const s = partBakeScale(n) * scaleMul;
    const pw = Math.max(1, Math.ceil(b.width * s));
    const ph = Math.max(1, Math.ceil(b.height * s));
    /** 連續圖照原尺寸、原格數：解碼好的整張直接用。手機（記憶體受限）還沒在實機驗過，照舊切成畫布 */
    const direct = n.kind === 'film' && !constrained && scaleMul === 1 && frameCount === VFX_FILMS[n.film].frames;
    const sheet = n.kind !== 'film' ? null : direct ? filmSource(n.film) : filmLoop(n.film) ? filmSheet(frameCount, pw, ph) : null;
    return { b, s, pw, ph, direct, sheet, bytes: (sheet ? sheet.width * sheet.height : pw * ph * frameCount) * BYTES_PER_PIXEL };
}

interface CacheEntry {
    sprite: PartSprite;
    /** 還活著的影格；釋放（淘汰／清空／改倍率）後設為 null，不重複釋放 */
    frames: PartImage[] | null;
    readonly sheet: FilmSheet | null;
    readonly fps: number;
    /** 連續圖還沒解碼，影格是一張空白 */
    readonly waiting: boolean;
    readonly bytes: number;
}

/** 這張來源圖是不是零件快取烘出來的（由零件快取管生命週期，橋不因閒置丟它的貼圖） */
export function isPartCanvas(image: CanvasImageSource): boolean {
    return typeof image === 'object' && image !== null && partCanvases.has(image);
}

export function createVFXPartStore(createSurface: PartSurfaceFactory = createCanvas, getTier: () => number = getQualityTier, constrained: boolean = isMemoryConstrainedDevice()) {
    const cache = new Map<string, CacheEntry>();
    const stats = { hits: 0, misses: 0, evictions: 0 };
    /** 診斷用：依零件種類累計的未命中／擠出次數（tools/ui-e2e/lib/vfx-storm.mjs 讀） */
    const missesByKind: Record<string, number> = {};
    const evictionsByKind: Record<string, number> = {};
    let bytes = 0;
    let bakeScaleMul = 1;
    /** 解碼好、還沒有條目收下的連續圖（只在 filmReady 那一刻有值） */
    const filmSheets = new Map<VFXFilmId, ImageBitmap>();
    const releaseListeners = new Set<PartReleaseListener>();
    let ledger: MemoryLedgerSink | null = null;

    /** 延後釋放：記錄端先記下來源圖、稍後才上傳，所以淘汰的來源圖留到 flushReleased 且沒有跨幀引用才通知並釋放 */
    let deferRelease = false;
    const pending: PartImage[] = [];
    const retained = new WeakMap<CanvasImageSource, number>();
    let sourceRevision = 0;

    function releaseImage(image: PartImage): void {
        for (const listener of releaseListeners) listener(image);
        if ('close' in image) return image.close();
        image.width = 0;
        image.height = 0;
    }

    function flushReleased(): void {
        let kept = 0;
        for (let i = 0; i < pending.length; i++) {
            const image = pending[i];
            if (retained.has(image)) pending[kept++] = image;
            else releaseImage(image);
        }
        pending.length = kept;
    }

    function releaseEntry(entry: CacheEntry): void {
        const fs = entry.frames;
        if (!fs) return;
        entry.frames = null;
        bytes -= entry.bytes;
        ledger?.remove(PART_LEDGER_OWNER, entry.bytes);
        for (let i = 0; i < fs.length; i++) {
            if (deferRelease || retained.has(fs[i])) pending.push(fs[i]);
            else releaseImage(fs[i]);
        }
    }

    function evictOldest(): number {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) return 0;
        const old = cache.get(oldest)!;
        cache.delete(oldest);
        releaseEntry(old);
        stats.evictions++;
        const kind = /(?:^|\|)kind=([a-zA-Z]+)/.exec(oldest)?.[1] ?? '?';
        evictionsByKind[kind] = (evictionsByKind[kind] ?? 0) + 1;
        return old.bytes;
    }

    /** 給帳本的淘汰函式呼叫：由最舊開始淘汰，直到騰出 needBytes（至少留一筆） */
    function evictBytes(needBytes: number): number {
        let freed = 0;
        while (freed < needBytes && cache.size > 1) {
            const f = evictOldest();
            if (f <= 0) break;
            freed += f;
        }
        return freed;
    }

    function clear(): void {
        sourceRevision++;
        const entries = Array.from(cache.values());
        cache.clear();
        for (let i = 0; i < entries.length; i++) releaseEntry(entries[i]);
    }

    function setLedger(sink: MemoryLedgerSink | null): void {
        if (sink === ledger) return;
        if (ledger && bytes > 0) ledger.remove(PART_LEDGER_OWNER, bytes);
        ledger = sink;
        if (ledger && bytes > 0) ledger.add(PART_LEDGER_OWNER, bytes);
    }

    function setBakeScale(scale: number): void {
        if (!constrained) return;
        const next = scale > 0 ? Math.max(VFX_PARTS.MIN_BAKE_SCALE_MUL, Math.min(1, scale)) : 1;
        if (Math.abs(next - bakeScaleMul) <= VFX_PARTS.NORMALIZE.QUANTIZE_EPS) return;
        bakeScaleMul = next;
        clear();
    }

    /** 連續圖解碼完成：丟掉先前留白的條目（別的格數版本已經做好的留著），持有中的 sprite 下次讀 frames 會重做；沒有條目直接收下整張原圖就釋放它 */
    function filmReady(id: VFXFilmId, sheet: ImageBitmap): void {
        sourceRevision++;
        filmSheets.set(id, sheet);
        for (const [key, entry] of Array.from(cache)) {
            if (!entry.waiting || entry.sprite.filmId !== id) continue;
            cache.delete(key);
            releaseEntry(entry);
            void entry.sprite.frames;
        }
        if (filmSheets.delete(id)) sheet.close();
    }

    function bake(n: PartSpec, frameCount: number, key: string, emblemRotation: number, groundRotation: number, m: ReturnType<typeof partMetrics>): CacheEntry {
        const frames: PartImage[] = [];
        const film = n.kind === 'film' ? filmSheets.get(n.film) : undefined;
        const waiting = n.kind === 'film' && !film;
        const sheet = waiting ? null : m.sheet;
        const direct = m.direct && !!film;
        if (direct && n.kind === 'film') {
            // 這個條目收下原圖：之後由零件快取釋放，別的格數版本要用就再解碼一次
            filmSheets.delete(n.film);
            partCanvases.add(film);
            frames.push(film);
        }
        const addSurface = (w: number, h: number): CanvasRenderingContext2D => {
            const { canvas, ctx } = createSurface(w, h);
            partCanvases.add(canvas);
            if (bakeScaleMul !== 1) bakedScales.set(canvas, bakeScaleMul);
            frames.push(canvas);
            return ctx;
        };
        const sheetCtx = sheet && !direct ? addSurface(sheet.width, sheet.height) : null;
        for (let f = 0; f < (direct ? 0 : waiting ? 1 : frameCount); f++) {
            const ctx = sheetCtx ?? (waiting ? addSurface(1, 1) : addSurface(m.pw, m.ph));
            // 格子的原點是整數像素，取樣位置和單獨一張相同，只差座標的四捨五入（每個色版最多 2）。先畫在暫存畫布再搬可以完全相同，但縮小烘焙時一種狀態多約 7 ms（4070）
            const x = sheet ? filmCellX(sheet, f) : 0, y = sheet ? filmCellY(sheet, f) : 0;
            ctx.setTransform(m.s, 0, 0, m.s, x + m.b.anchorX * m.s, y + m.b.anchorY * m.s);
            if (n.kind === 'film') drawFilmFrame(ctx, n.film, f, frameCount, m.b, film);
            else if (bakePart) bakePart(ctx, n, f, frameCount, emblemRotation, m.s);
            else bakedBlank = true;
        }
        if (waiting && !filmReplaced(n.film)) decodeFilm(n.film, (image) => filmReady(n.film, image));
        const loop = n.kind === 'film' ? filmLoop(n.film) : 0;
        const fps = loop ? frameCount / loop : basePartFps(n.kind) * (frameCount / baseFrameCount(n.kind));
        const entry: CacheEntry = { sprite: null as unknown as PartSprite, frames, sheet, fps, waiting, bytes: waiting ? BYTES_PER_PIXEL : m.bytes };
        let current = entry;
        // 重取時品質階層可能已經變了：影格、排法、速率要出自同一個條目
        const live = (): CacheEntry => current.frames ? current : (current = resolveEntry(n, groundRotation));
        const sprite: PartSprite = {
            get frames(): PartImage[] { return live().frames!; },
            get sheet(): FilmSheet | null { return live().sheet; },
            get fps(): number { return live().fps; },
            width: m.b.width, height: m.b.height, anchorX: m.b.anchorX, anchorY: m.b.anchorY,
            blend: partBlend(n), footReach: n.kind === 'dome' ? n.radius * ISO_SCALE_Y : n.kind === 'film' ? m.b.height - m.b.anchorY : undefined,
            film: n.kind === 'film' && !loop ? VFX_FILMS[n.film].opacity : undefined, filmId: n.kind === 'film' ? n.film : undefined, light: partLight(n), bytes: m.bytes, key,
        };
        entry.sprite = sprite;
        return entry;
    }

    function resolveEntry(n: PartSpec, groundRotation: number): CacheEntry {
        const tier = Math.max(0, Math.min(VFX_PARTS.MAX_BYTES_BY_TIER.length - 1, getTier()));
        const frameCount = frameCountForTier(n.kind, tier, n.kind === 'film' ? VFX_FILMS[n.film].frames : undefined);
        const limitTier = constrained ? Math.max(tier, VFX_PARTS.CONSTRAINED_MIN_LIMIT_TIER) : tier;
        const emblemRotation = emblemCounterRotation(n, groundRotation);
        const key = emblemRotation === 0 ? partKey(n, frameCount) : `${partKey(n, frameCount)}|emblemRot=${emblemRotation.toFixed(4)}`;
        const hit = cache.get(key);
        if (hit) {
            stats.hits++;
            cache.delete(key);
            cache.set(key, hit);
            return hit;
        }
        stats.misses++;
        missesByKind[n.kind] = (missesByKind[n.kind] ?? 0) + 1;
        const m = partMetrics(n, frameCount, bakeScaleMul, constrained);
        const maxEntries = bakeScaleMul < 1 ? VFX_PARTS.SCALED_BAKE_MAX_ENTRIES : VFX_PARTS.MAX_ENTRIES_BY_TIER[limitTier];
        const maxBytes = VFX_PARTS.MAX_BYTES_BY_TIER[limitTier];
        while (cache.size > 0 && (cache.size + 1 > maxEntries || bytes + m.bytes > maxBytes)) {
            evictOldest();
        }
        ledger?.makeRoom(m.bytes);
        const entry = bake(n, frameCount, key, emblemRotation, groundRotation, m);
        cache.set(key, entry);
        bytes += entry.bytes;
        ledger?.add(PART_LEDGER_OWNER, entry.bytes);
        return entry;
    }

    /**
     * @param groundRotation 貼地零件繪製時會再轉的角度（HexGeometry.alignRotation，FLAT 地圖為 0）。
     *   有方向的法陣圖騰會另烘一張「圖騰反向轉」的版本，繪製旋轉後外框對齊格子、圖騰仍保持正向；其他零件忽略此參數。
     */
    function get(spec: PartSpec, groundRotation: number = 0): PartSprite {
        return resolveEntry(normalizePartSpec(spec), groundRotation).sprite;
    }

    return {
        get,
        size: () => cache.size,
        bytes: () => bytes,
        stats: () => ({ ...stats }),
        statsByKind: () => ({ misses: { ...missesByKind }, evictions: { ...evictionsByKind } }),
        /** 診斷用：目前條目（鍵與位元組），依位元組由大到小 */
        dump: () => Array.from(cache.values(), (e) => ({ key: e.sprite.key, bytes: e.bytes })).sort((a, b) => b.bytes - a.bytes),
        bakeScale: () => bakeScaleMul,
        onRelease: (listener: PartReleaseListener): (() => void) => { releaseListeners.add(listener); return () => { releaseListeners.delete(listener); }; },
        setLedger,
        /** 開關延後釋放；關掉時把還排著的立刻釋放 */
        setDeferRelease: (on: boolean): void => { deferRelease = on; if (!on) flushReleased(); },
        flushReleased,
        sourceRevision: (): number => sourceRevision,
        retainSource(image: CanvasImageSource): void {
            retained.set(image, (retained.get(image) ?? 0) + 1);
        },
        unretainSource(image: CanvasImageSource): void {
            const count = retained.get(image);
            if (count === 1) retained.delete(image);
            else if (count !== undefined) retained.set(image, count - 1);
        },
        evictBytes,
        setBakeScale,
        clear,
    };
}

export type VFXPartStore = ReturnType<typeof createVFXPartStore>;

/** 共用實例（遊戲內使用）。 */
export const vfxPartStore: VFXPartStore = createVFXPartStore();

/** 單位出場就解碼它的小招連續圖（奧義大、循環圖別處抓，不在此列），第一次施放命中那一刻就有影格；舊畫面上同一張圖要等到施放才開始解碼，短招的開頭會是空的 */
export function warmFilms(ids: readonly VFXFilmId[], store: VFXPartStore = vfxPartStore): void {
    if (typeof createImageBitmap === 'undefined') return; // 沒有解碼能力的環境（無頭測試）什麼都不備
    for (const id of ids) if (!filmReplaced(id) && !filmLoop(id) && !isUltFilm(id)) store.get({ kind: 'film', film: id });
}

/** 這個零件有幾格 */
export function partFrameCount(sprite: PartSprite): number {
    return sprite.sheet?.count ?? sprite.frames.length;
}

/**
 * 依經過秒數選影格（循環）；預設用 sprite.fps，品質降階時循環週期不變。
 * 呼叫端應持有 get() 回傳的 sprite，不要每幀每粒子重新 get()（get 會量化參數並組快取鍵）。
 */
export function partFrameAt(sprite: PartSprite, seconds: number, fps: number = sprite.fps): number {
    const n = partFrameCount(sprite);
    if (n <= 1 || fps <= 0) return 0;
    return ((Math.floor(seconds * fps) % n) + n) % n;
}

/**
 * 淡接兩格連續圖：先畫第 i 格、再把第 j 格疊上去。權重照平均不透明度算，疊完的不透明度和單獨一格相同，
 * 淡接途中不會忽明忽暗。opts 的 frame、alpha 會被改寫，畫完還原 alpha。
 */
export function drawFramePair(ctx: CanvasRenderingContext2D, sprite: PartSprite, x: number, y: number, i: number, j: number, f: number, opts: DrawPartOptions): void {
    const alpha = opts.alpha ?? 1;
    const opacity = sprite.filmId ? VFX_FILMS[sprite.filmId].opacity : 0;
    opts.frame = i;
    opts.alpha = alpha * (1 - f) / (1 - f * opacity);
    drawPart(ctx, sprite, x, y, opts);
    if (f > 0) {
        opts.frame = j;
        opts.alpha = alpha * f;
        drawPart(ctx, sprite, x, y, opts);
    }
    opts.alpha = alpha;
}

/** 循環播放的零件：連續圖相鄰兩格淡接（最後一格接回第一格），其他零件照 partFrameAt 選一格 */
export function drawPartLoop(ctx: CanvasRenderingContext2D, sprite: PartSprite, x: number, y: number, seconds: number, opts: DrawPartOptions): void {
    const n = partFrameCount(sprite);
    if (!sprite.filmId || n <= 1) {
        opts.frame = partFrameAt(sprite, seconds);
        drawPart(ctx, sprite, x, y, opts);
        return;
    }
    const pos = (((seconds * sprite.fps) % n) + n) % n;
    const i = Math.floor(pos) % n;
    drawFramePair(ctx, sprite, x, y, i, (i + 1) % n, pos - Math.floor(pos), opts);
}

/**
 * 加法零件（'lighter'）的群系增益：亮地表（冰、沙）上加法會飽和成白，RenderPipeline 每幀依地圖設定
 * （VFX_BIOME_GAIN）。一般混合不受影響。
 */
let additiveGain = 1;
export function setAdditiveGain(gain: number): void {
    additiveGain = gain;
}

/**
 * 一個零件實例怎麼畫的結果（placePart 填、drawPart 與直接提交共用）：
 * 變換＝平移 (tx, ty) → 垂直壓扁 sy → 旋轉 rot（Canvas 2D 的 translate、scale(1, sy)、rotate 順序），
 * 之後在原點畫 (dx, dy, w, h)。transformed＝false 時沒有任何變換呼叫（tx、ty 是 0，dx、dy 已是世界座標）。
 * (srcX, srcY, srcW, srcH) 是 img 裡的來源矩形；srcW＝0 表示整張。
 */
export interface PartPlacement {
    img: PartImage;
    srcX: number;
    srcY: number;
    srcW: number;
    srcH: number;
    alpha: number;
    blend: GlobalCompositeOperation;
    transformed: boolean;
    tx: number;
    ty: number;
    sy: number;
    rot: number;
    dx: number;
    dy: number;
    w: number;
    h: number;
}

export function createPartPlacement(): PartPlacement {
    return { img: null as unknown as HTMLCanvasElement, srcX: 0, srcY: 0, srcW: 0, srcH: 0, alpha: 1, blend: 'source-over', transformed: false, tx: 0, ty: 0, sy: 1, rot: 0, dx: 0, dy: 0, w: 0, h: 0 };
}

/**
 * 算一個零件實例的影格、不透明度、混合與幾何，不碰任何 context。回 false＝這個實例不畫（不透明度或縮放 ≤ 0）。
 * @param prevAlpha 呼叫當下的 globalAlpha（直接提交給 1）
 */
export function placePart(sprite: PartSprite, x: number, y: number, opts: DrawPartOptions, scale: number, prevAlpha: number, out: PartPlacement): boolean {
    const n = partFrameCount(sprite);
    const alpha = opts.alpha ?? 1;
    if (alpha <= 0 || scale <= 0) return false;
    const frame = (((opts.frame ?? 0) % n) + n) % n;
    const blend = opts.blend ?? sprite.blend;
    const sheet = sprite.sheet;
    out.img = sprite.frames[sheet ? 0 : frame];
    out.srcX = sheet ? filmCellX(sheet, frame) : 0;
    out.srcY = sheet ? filmCellY(sheet, frame) : 0;
    out.srcW = sheet ? sheet.w : 0;
    out.srcH = sheet ? sheet.h : 0;
    out.blend = blend;
    out.alpha = prevAlpha * alpha * (blend === 'lighter' ? additiveGain : 1);
    out.w = sprite.width * scale;
    out.h = sprite.height * scale;
    out.sy = opts.ground ? ISO_SCALE_Y : (opts.scaleY ?? 1);
    out.rot = opts.rotation ?? 0;
    if (out.rot || out.sy !== 1) {
        out.transformed = true;
        out.tx = x;
        out.ty = y;
        out.dx = -sprite.anchorX * scale;
        out.dy = -sprite.anchorY * scale;
    } else {
        out.transformed = false;
        out.tx = 0;
        out.ty = 0;
        out.dx = x - sprite.anchorX * scale;
        out.dy = y - sprite.anchorY * scale;
    }
    return true;
}

const PLACEMENT = createPartPlacement();

function blit(ctx: CanvasRenderingContext2D, pl: PartPlacement): void {
    if (pl.srcW > 0) ctx.drawImage(pl.img, pl.srcX, pl.srcY, pl.srcW, pl.srcH, pl.dx, pl.dy, pl.w, pl.h);
    else ctx.drawImage(pl.img, pl.dx, pl.dy, pl.w, pl.h);
}

export function drawPart(ctx: CanvasRenderingContext2D, sprite: PartSprite, x: number, y: number, opts: DrawPartOptions = {}): void {
    const scale = opts.scale ?? 1;
    const prevAlpha = ctx.globalAlpha;
    const prevBlend = ctx.globalCompositeOperation;
    const pl = PLACEMENT;
    // 不透明度、混合、幾何只在 placePart 算一份
    if (!placePart(sprite, x, y, opts, scale, prevAlpha, pl)) return;
    ctx.globalAlpha = pl.alpha;
    ctx.globalCompositeOperation = pl.blend;
    // 貼圖的這一刻標明平面（記錄畫筆讀它，ADR 0039）；貼完清掉
    planeMark.current = opts.ground ? BridgePlane.GROUND : BridgePlane.UPRIGHT;
    const markLight = sprite.light && bridgeLightContexts.has(ctx);
    if (markLight) {
        partLightMark.light = sprite.light;
        partLightMark.u = sprite.anchorX / sprite.width;
        partLightMark.v = sprite.anchorY / sprite.height;
        partLightMark.scale = scale;
    }
    try {
        if (pl.transformed) {
            ctx.save();
            ctx.translate(pl.tx, pl.ty);
            if (pl.sy !== 1) ctx.scale(1, pl.sy);
            if (pl.rot) ctx.rotate(pl.rot);
            blit(ctx, pl);
            ctx.restore();
        } else blit(ctx, pl);
    } finally {
        if (markLight) partLightMark.light = null;
        planeMark.current = UNMARKED_PLANE;
        ctx.globalAlpha = prevAlpha;
        ctx.globalCompositeOperation = prevBlend;
    }
}

/** 畫法載完：先前留白的整批丟掉，持有中的 sprite 下次讀 frames 會自己重烘 */
export const partBakersReady: Promise<void> = import('./PartBakers').then((m) => {
    bakePart = m.bakePart;
    if (bakedBlank) vfxPartStore.clear();
}).catch((e) => console.error('[VFXPartStore] 零件畫法載入失敗，特效會是空白', e));
