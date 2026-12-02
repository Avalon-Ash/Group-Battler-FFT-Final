/**
 * SpriteAtlasStore — 2.5D 單位預渲染精靈圖集快取與 Mip / 剪影預烘焙器
 * -----------------------------------------------------------------------------
 * 說明：
 *  - 載入 public/assets/units/manifest.json 與各單位圖集。
 *  - 依目前陣容載入，最多兩張同時解碼；換隊釋放不用的圖集。展示換場時 prefetchRoster 先載下一批（單位還沒生成），
 *    isPrefetchReady 讓生成端等圖集載好。
 *  - 解碼走 fetch → createImageBitmap，烘完 close()；不用 <img>，瀏覽器不會依網址留著解碼點陣（換隊不累積）。
 *  - 預烘焙「受擊白閃」剪影版本（source-in 填白，執行期零消耗直接 blit）。
 *  - 換色變體（三個陣營以上，hue 不是 null）要讀回原圖像素逐點換色；同一基底還有別的換色變體在等著烘焙時，
 *    原圖像素只讀一次留到那批烘完（retintSources），省掉重複的 getImageData 緩衝（要等 GC 才還，canvas-workset.md §6 P2）。
 *  - 預烘焙 UNIT_SPRITE.mipLevels 列出的縮小層級（目前只有 0.5：選層級的縮放 screenScale 約 0.37，
 *    從來選不到 1.0 與 0.25），原圖與全尺寸暫存畫布烘完即釋放。
 *  - 純衍生資源快取，不含遊戲狀態；提供 readyPromise 與 window.__UNIT_ASSETS_READY__。
 *  - 新渲染器（isRender3DRequested()，ADR 0041 第 7 條 L3）的單位改由 UnitModelStore 載入 3D 模型，
 *    本快取不抓 manifest 與圖集、不預載、不建換色／剪影畫布；readyPromise 立即完成、isPrefetchReady 回 true。
 */

import { UNIT_SPRITE } from '../../../constants';
import type { Team, Role, BodyTypeId, FactionLook } from '../../../types';
import { splitVariantKey, variantKey, retintRgb } from '../../../data/units/factionTint';
import { lookupSpriteAppearance } from '../../../data/units/appearance/sprite';
import { resolveBodyType } from '../../../data/units/appearance/bodyTypes';
import { getFactionSkinByAtlasKey } from '../../../data/units/factionSkin';
import { isRender3DRequested } from '../../render3d/Render3DGate';

/** 換色每次讀回／寫回的列數（一段的緩衝 = 寬 × 列 × 4 位元組） */
const RETINT_CHUNK_ROWS = 256;
/** RGBA 一個像素的位元組數與 alpha 的位移 */
const RGBA_BYTES = 4;
const ALPHA_OFFSET = 3;

/** 前 len 位元組（RGBA）裡不透明像素的藍色系換成 hue（retintRgb），就地改 */
function retintPixels(data: Uint8ClampedArray, len: number, hue: number): void {
    for (let i = 0; i < len; i += RGBA_BYTES) {
        if (data[i + ALPHA_OFFSET] > 0) {
            const [nr, ng, nb] = retintRgb(data[i], data[i + 1], data[i + 2], hue);
            data[i] = nr;
            data[i + 1] = ng;
            data[i + 2] = nb;
        }
    }
}

export interface UnitFrameDef {
    x: number;
    y: number;
    w: number;
    h: number;
    ox: number;
    oy: number;
}

interface UnitAnimDef {
    fps: number;
    loop: boolean;
    frames: Record<string, UnitFrameDef[]>;
}

interface UnitAtlasDef {
    file: string;
    atlas: { w: number; h: number };
    idleHeightPx: number;
    anims: Record<string, UnitAnimDef>;
}

export interface UnitManifest {
    version: number;
    cellPx: number;
    anchor: { x: number; y: number };
    pxPerWorldUnit: number;
    elevationDeg: number;
    directions: string[];
    referenceHeightPx: number;
    /** Delivery pixel scale; frame rectangles remain in full logical coordinates. */
    atlasScale?: number;
    units: Record<string, UnitAtlasDef>;
}

interface BakedAtlasEntry {
    normalMips: Map<number, HTMLCanvasElement>;
    silhouetteMips: Map<number, HTMLCanvasElement>;
    /** 剪影只看透明度、不看顏色：同一個基底圖集的換色變體共用一份（SharedSilhouette），釋放時依參照數歸還 */
    baseKey: string;
}

interface SharedSilhouette {
    mips: Map<number, HTMLCanvasElement>;
    refs: number;
}

/**
 * resolveAssetUrl — 依據 Vite BASE_URL 解析相對資產路徑
 */
export function resolveAssetUrl(relativePath: string): string {
    const base = (typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string')
        ? import.meta.env.BASE_URL
        : './';
    const cleanRel = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
    return base.endsWith('/') ? `${base}${cleanRel}` : `${base}/${cleanRel}`;
}

/**
 * selectMipLevel — 純函式：依目標縮放比例選取最接近且不小於需求之 Mip 層級
 * @param desiredScale 實際在畫面上之整體縮放（例如 camera.zoom * spriteScale）
 * @param mipLevels 可用層級清單（預設 [1.0, 0.5, 0.25]）
 */
export function selectMipLevel(
    desiredScale: number,
    mipLevels: readonly number[] = UNIT_SPRITE.mipLevels
): number {
    if (!mipLevels || mipLevels.length === 0) return 1.0;
    // Same nearest-not-smaller rule, without a sorted copy on every unit draw.
    let largest = mipLevels[0], best = Infinity;
    for (const level of mipLevels) {
        largest = Math.max(largest, level);
        if (level >= desiredScale) best = Math.min(best, level);
    }
    return best === Infinity ? largest : best;
}

type AtlasImage = HTMLImageElement | ImageBitmap;

/**
 * 解碼圖集：優先 fetch → createImageBitmap，烘完由呼叫端 close()。
 * 不經 <img>，瀏覽器不會依網址留著解碼後的點陣；換隊時舊陣容的解碼記憶體立即歸還（2026-10-27 A→B→A 量測）。
 */
async function decodeAtlasImage(url: string): Promise<AtlasImage | null> {
    if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
        try {
            const res = await fetch(url);
            if (!res.ok) return null;
            return await createImageBitmap(await res.blob());
        } catch {
            return null;
        }
    }
    return new Promise<HTMLImageElement | null>(resolve => {
        const image = new Image();
        image.onload = () => { image.onload = image.onerror = null; resolve(image); };
        image.onerror = () => { image.onload = image.onerror = null; resolve(null); };
        image.src = url;
    });
}

function closeAtlasImage(img: AtlasImage | null): void {
    if (img && 'close' in img) img.close();
}

export class SpriteAtlasStore {
    private manifest: UnitManifest | null = null;
    private atlases: Map<string, BakedAtlasEntry> = new Map();
    private sharedSilhouettes: Map<string, SharedSilhouette> = new Map();
    private loadingPromises: Map<string, Promise<void>> = new Map();
    /** 新渲染器下停用（單位是 3D 模型，ADR 0041 第 7 條 L3）：不抓 manifest 與圖集、不建畫布。判斷只在這一處 */
    private readonly disabled = isRender3DRequested();
    private manifestPromise: Promise<UnitManifest | null>;
    private warnedAssets: Set<string> = new Set();
    private revision: number = 0;
    private wantedKeys = new Set<string>();
    private nextKeys = new Set<string>();
    private rosterKnown = false;
    /** 預載中的下一個陣容（展示換場時單位還沒生成，syncRoster 不能把它們當成多餘的釋放掉） */
    private prefetchKeys = new Set<string>();
    private failedKeys = new Set<string>();
    private activeLoads = 0;
    private queue: { key: string; finish: () => void }[] = [];
    private releaseListeners = new Set<(key: string) => void>();
    /** 換色用的原圖像素（基底鍵 → 讀回的 ImageData）：只在同一基底還有換色變體在等時留著 */
    private retintSources = new Map<string, ImageData>();
    /** 從 retintSources 換色時共用的一段工作緩衝（寬 × RETINT_CHUNK_ROWS），retintSources 空了就丟 */
    private retintWork: ImageData | null = null;

    constructor() {
        this.manifestPromise = this.loadManifest();
    }

    /**
     * 載入 manifest.json
     */
    private async loadManifest(): Promise<UnitManifest | null> {
        if (typeof window === 'undefined' || typeof fetch === 'undefined' || this.disabled) {
            return null;
        }
        try {
            const url = resolveAssetUrl(UNIT_SPRITE.manifestPath);
            const res = await fetch(url);
            if (!res.ok) {
                this.warnOnce(`Failed to fetch sprite manifest from ${url} (status: ${res.status})`);
                this.markReady();
                return null;
            }
            const data = (await res.json()) as UnitManifest;
            this.manifest = data;
            this.revision++;

            this.markReady();
            return data;
        } catch (err) {
            this.warnOnce(`Error loading sprite manifest: ${String(err)}`);
            this.markReady();
            return null;
        }
    }

    /** Keep only the current roster's derived resources; never mutate agents. */
    public syncRoster(agents: readonly { team: Team; role: Role; bodyType?: BodyTypeId; look?: FactionLook }[]): void {
        if (this.disabled) return;
        this.nextKeys.clear();
        for (const agent of agents) {
            const skinTeam = agent.look?.skinTeam ?? agent.team;
            const appearance = lookupSpriteAppearance(skinTeam, agent.role, resolveBodyType(agent));
            if (appearance) this.nextKeys.add(variantKey(appearance.manifestKey, agent.look?.hue ?? null));
        }
        for (const key of this.prefetchKeys) this.nextKeys.add(key);
        this.rosterKnown = true;
        for (const key of this.wantedKeys) {
            if (!this.nextKeys.has(key)) {
                this.failedKeys.delete(key);
                this.releaseAtlas(key);
            }
        }
        const previous = this.wantedKeys;
        this.wantedKeys = this.nextKeys;
        this.nextKeys = previous;
        for (const key of this.wantedKeys) {
            if (!this.atlases.has(key) && !this.loadingPromises.has(key) && !this.failedKeys.has(key)) void this.loadAtlas(key);
        }
        this.pruneRetintSources();
        this.markReady();
    }

    /**
     * 預載下一個陣容的圖集（展示換場：退場／進場期間先載，單位在 IDLE 之後才生成，生成當幀不再解碼與烘焙）。
     * 傳空陣列＝解除預載（單位生成後由 syncRoster 依實際陣容接手）。同一時間只有一組預載，舊的不在新陣容裡就釋放。
     */
    public prefetchRoster(entries: readonly { team: Team; role: Role; bodyType: BodyTypeId; look?: FactionLook }[]): void {
        if (this.disabled) return;
        this.prefetchKeys.clear();
        for (const e of entries) {
            const skinTeam = e.look?.skinTeam ?? e.team;
            const appearance = lookupSpriteAppearance(skinTeam, e.role, resolveBodyType(e));
            if (appearance) this.prefetchKeys.add(variantKey(appearance.manifestKey, e.look?.hue ?? null));
        }
        if (this.prefetchKeys.size === 0) return;
        // 立刻納入 wantedKeys（下一次 syncRoster 之前 pumpQueue 就可能開始處理）
        for (const key of this.prefetchKeys) {
            this.wantedKeys.add(key);
            this.failedKeys.delete(key);
            if (!this.atlases.has(key) && !this.loadingPromises.has(key)) void this.loadAtlas(key);
        }
        this.markReady();
    }

    /** 預載的圖集都已載好（或載入失敗放棄）；沒有預載時為 true */
    public isPrefetchReady(): boolean {
        for (const key of this.prefetchKeys) {
            if (!this.atlases.has(key) && !this.failedKeys.has(key)) return false;
        }
        return true;
    }

    public onRelease(listener: (key: string) => void): () => void {
        this.releaseListeners.add(listener);
        return () => { this.releaseListeners.delete(listener); };
    }

    private releaseAtlas(key: string): void {
        const entry = this.atlases.get(key);
        if (!entry) return;
        for (const canvas of entry.normalMips.values()) canvas.width = canvas.height = 0;
        entry.normalMips.clear();
        const shared = this.sharedSilhouettes.get(entry.baseKey);
        if (shared && shared.mips === entry.silhouetteMips) {
            if (--shared.refs <= 0) {
                for (const canvas of shared.mips.values()) canvas.width = canvas.height = 0;
                shared.mips.clear();
                this.sharedSilhouettes.delete(entry.baseKey);
            }
        } else {
            for (const canvas of entry.silhouetteMips.values()) canvas.width = canvas.height = 0;
            entry.silhouetteMips.clear();
        }
        this.atlases.delete(key);
        for (const listener of this.releaseListeners) listener(key);
        this.revision++;
    }

    private markReady(): void {
        if (typeof window !== 'undefined') {
            const win = window as unknown as { __UNIT_ASSETS_READY__?: boolean };
            let ready = !!this.manifest && this.rosterKnown;
            for (const key of this.wantedKeys) if (!this.atlases.has(key)) { ready = false; break; }
            win.__UNIT_ASSETS_READY__ = ready;
        }
    }

    public loadAtlas(manifestKey: string): Promise<void> {
        if (this.disabled) return Promise.resolve();
        if (this.atlases.has(manifestKey) || this.failedKeys.has(manifestKey)) return Promise.resolve();
        const existing = this.loadingPromises.get(manifestKey);
        if (existing) return existing;
        if (typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve();
        let finish!: () => void;
        const promise = new Promise<void>(resolve => { finish = resolve; });
        this.loadingPromises.set(manifestKey, promise);
        this.queue.push({ key: manifestKey, finish });
        void this.manifestPromise.then(() => this.pumpQueue());
        return promise;
    }

    private pumpQueue(): void {
        while (this.activeLoads < UNIT_SPRITE.maxConcurrentLoads && this.queue.length) {
            const job = this.queue.shift()!;
            const { baseKey } = splitVariantKey(job.key);
            if (!this.manifest?.units[baseKey] || (this.rosterKnown && !this.wantedKeys.has(job.key))) {
                if (this.wantedKeys.has(job.key)) this.failedKeys.add(job.key);
                this.loadingPromises.delete(job.key);
                job.finish();
                continue;
            }
            this.activeLoads++;
            void this.decodeAtlas(job.key).catch(error => {
                if (!this.rosterKnown || this.wantedKeys.has(job.key)) this.failedKeys.add(job.key);
                this.warnOnce(`Error loading ${job.key}: ${String(error)}`);
            }).finally(() => {
                this.activeLoads--;
                this.loadingPromises.delete(job.key);
                job.finish();
                this.pruneRetintSources();
                this.markReady();
                this.pumpQueue();
            });
        }
    }

    private async decodeAtlas(key: string): Promise<void> {
        const { baseKey, hue } = splitVariantKey(key);
        const unit = this.manifest!.units[baseKey];
        const imgPath = resolveAssetUrl(`assets/units/${unit.file}`);
        const img = await decodeAtlasImage(imgPath);
        // A roster may change while decoding. Do not bake or retain obsolete assets.
        if (this.rosterKnown && !this.wantedKeys.has(key)) { closeAtlasImage(img); return; }
        if (!img) {
            this.failedKeys.add(key);
            this.warnOnce(`Failed to load unit atlas image at ${imgPath}`);
            return;
        }
        this.atlases.set(key, this.bakeAtlas(img, getFactionSkinByAtlasKey(baseKey)?.sprite.tint ?? null, hue, baseKey));
        closeAtlasImage(img);
        this.revision++;
    }

    /**
     * 預烘焙單張圖集：只留 UNIT_SPRITE.mipLevels 列出的層級（彩色＋白閃剪影）。
     * 原圖與染色用的全尺寸暫存畫布烘完即釋放，不留在記憶體（2026-10-26：全尺寸從未被畫到螢幕上，
     * 10 張圖集的全尺寸副本與原圖佔約 240 MB，iPhone 長跑因此被系統回收分頁）。
     */
    private bakeAtlas(sourceImg: AtlasImage, tint: { color: string; strength: number } | null, hue: number | null = null, baseKey: string = ''): BakedAtlasEntry {
        const w = 'naturalWidth' in sourceImg ? sourceImg.naturalWidth || sourceImg.width : sourceImg.width;
        const h = 'naturalHeight' in sourceImg ? sourceImg.naturalHeight || sourceImg.height : sourceImg.height;

        const normalMips = new Map<number, HTMLCanvasElement>();
        const shared = this.sharedSilhouettes.get(baseKey);
        const silhouetteMips = shared ? shared.mips : new Map<number, HTMLCanvasElement>();
        if (shared) shared.refs++;

        // 陣營皮膚染色槽（FACTION_SKINS.sprite.tint）：烘焙期一次性疊色，執行期零成本
        let src: AtlasImage | HTMLCanvasElement = sourceImg;
        let retintedCanvas: HTMLCanvasElement | null = null;
        if (hue !== null && typeof document !== 'undefined') {
            retintedCanvas = document.createElement('canvas');
            retintedCanvas.width = w;
            retintedCanvas.height = h;
            const rctx = retintedCanvas.getContext('2d', { willReadFrequently: true });
            if (rctx) {
                this.retintInto(rctx, sourceImg, w, h, hue, baseKey);
                src = retintedCanvas;
            }
        }
        let tinted: HTMLCanvasElement | null = null;
        if (tint && tint.strength > 0) {
            tinted = document.createElement('canvas');
            tinted.width = w;
            tinted.height = h;
            const tctx = tinted.getContext('2d');
            if (tctx) {
                tctx.drawImage(src, 0, 0);
                tctx.globalCompositeOperation = 'source-atop';
                tctx.globalAlpha = tint.strength;
                tctx.fillStyle = tint.color;
                tctx.fillRect(0, 0, w, h);
                src = tinted;
            }
        }

        for (const level of UNIT_SPRITE.mipLevels) {
            const mw = Math.max(1, Math.round(w * level / (this.manifest?.atlasScale ?? 1)));
            const mh = Math.max(1, Math.round(h * level / (this.manifest?.atlasScale ?? 1)));

            // 彩色層級
            const normCanvas = document.createElement('canvas');
            normCanvas.width = mw;
            normCanvas.height = mh;
            const normCtx = normCanvas.getContext('2d');
            if (normCtx) {
                normCtx.imageSmoothingEnabled = true;
                normCtx.imageSmoothingQuality = 'high';
                if (level === (this.manifest?.atlasScale ?? 1)) normCtx.drawImage(src, 0, 0);
                else normCtx.drawImage(src, 0, 0, mw, mh);
            }
            normalMips.set(level, normCanvas);

            // 白閃剪影：同層級的彩色圖直接 source-in 填白（不另建全尺寸剪影）。同基底的變體已有就共用
            if (shared) continue;
            const silCanvas = document.createElement('canvas');
            silCanvas.width = mw;
            silCanvas.height = mh;
            const silCtx = silCanvas.getContext('2d');
            if (silCtx) {
                silCtx.drawImage(normCanvas, 0, 0);
                silCtx.globalCompositeOperation = 'source-in';
                silCtx.fillStyle = UNIT_SPRITE.silhouetteFill;
                silCtx.fillRect(0, 0, mw, mh);
            }
            silhouetteMips.set(level, silCanvas);
        }

        // 寬高設 0 立刻還回點陣記憶體；原圖由呼叫端丟掉參照後回收
        if (retintedCanvas) {
            retintedCanvas.width = 0;
            retintedCanvas.height = 0;
        }
        if (tinted) {
            tinted.width = 0;
            tinted.height = 0;
        }
        if (!shared && baseKey !== '') this.sharedSilhouettes.set(baseKey, { mips: silhouetteMips, refs: 1 });
        return { normalMips, silhouetteMips, baseKey };
    }

    /**
     * 把原圖換色（藍色系換成 hue）寫進 rctx（willReadFrequently、w×h）。
     * 這一批沒有同基底的換色變體在等：照舊分段讀回、就地換色、寫回。有：原圖整張讀一次留在 retintSources，
     * 各變體從它複製一段到 retintWork、換色、寫回（不再讀回）。兩條路的輸入是同一份讀回的像素、同一個 retintPixels，
     * 寫進畫布的值相同（tests/AtlasRetintShare.test.ts）。
     */
    private retintInto(rctx: CanvasRenderingContext2D, sourceImg: AtlasImage, w: number, h: number, hue: number, baseKey: string): void {
        let source = this.retintSources.get(baseKey);
        if (source && (source.width !== w || source.height !== h)) {
            this.retintSources.delete(baseKey);
            source = undefined;
        }
        if (!source && !this.hasPendingRetint(baseKey, variantKey(baseKey, hue))) {
            rctx.drawImage(sourceImg, 0, 0);
            for (let y = 0; y < h; y += RETINT_CHUNK_ROWS) {
                const rows = Math.min(RETINT_CHUNK_ROWS, h - y);
                const imgData = rctx.getImageData(0, y, w, rows);
                retintPixels(imgData.data, imgData.data.length, hue);
                rctx.putImageData(imgData, 0, y);
            }
            return;
        }
        if (!source) {
            rctx.drawImage(sourceImg, 0, 0);
            source = rctx.getImageData(0, 0, w, h);
            this.retintSources.set(baseKey, source);
        }
        let work = this.retintWork;
        if (!work || work.width !== w) work = this.retintWork = new ImageData(w, RETINT_CHUNK_ROWS);
        const rowBytes = w * RGBA_BYTES;
        for (let y = 0; y < h; y += RETINT_CHUNK_ROWS) {
            const rows = Math.min(RETINT_CHUNK_ROWS, h - y);
            work.data.set(source.data.subarray(y * rowBytes, (y + rows) * rowBytes));
            retintPixels(work.data, rows * rowBytes, hue);
            rctx.putImageData(work, 0, y, 0, 0, w, rows);
        }
    }

    /** 陣容裡還有同基底、還沒烘好也沒失敗的換色變體（selfKey 除外） */
    private hasPendingRetint(baseKey: string, selfKey: string): boolean {
        for (const key of this.wantedKeys) {
            if (key === selfKey || this.atlases.has(key) || this.failedKeys.has(key)) continue;
            const v = splitVariantKey(key);
            if (v.hue !== null && v.baseKey === baseKey) return true;
        }
        return false;
    }

    /** 沒有換色變體在等的基底，丟掉留著的原圖像素（每張烘完、換陣容時呼叫） */
    private pruneRetintSources(): void {
        for (const baseKey of this.retintSources.keys()) {
            if (!this.hasPendingRetint(baseKey, '')) this.retintSources.delete(baseKey);
        }
        if (this.retintSources.size === 0) this.retintWork = null;
    }

    private warnOnce(msg: string): void {
        if (!this.warnedAssets.has(msg)) {
            this.warnedAssets.add(msg);
            console.warn(`[SpriteAtlasStore] ${msg}`);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 公開查詢 API
    // ─────────────────────────────────────────────────────────────

    public get readyPromise(): Promise<void> {
        return this.manifestPromise.then(() => Promise.all(this.loadingPromises.values())).then(() => undefined);
    }

    public isReady(manifestKey?: string): boolean {
        if (!this.manifest) return false;
        if (manifestKey) {
            return this.atlases.has(manifestKey);
        }
        return true;
    }

    public getRevision(): number {
        return this.revision;
    }

    public getManifest(): UnitManifest | null {
        return this.manifest;
    }

    public getUnitDef(manifestKey: string): UnitAtlasDef | null {
        const { baseKey } = splitVariantKey(manifestKey);
        return this.manifest?.units[baseKey] ?? null;
    }

    public getAtlas(manifestKey: string, mipScale: number = UNIT_SPRITE.mipLevels[0]): CanvasImageSource | null {
        const entry = this.atlases.get(manifestKey);
        if (!entry) return null;
        return entry.normalMips.get(mipScale) ?? entry.normalMips.get(UNIT_SPRITE.mipLevels[0]) ?? null;
    }

    public getSilhouette(manifestKey: string, mipScale: number = UNIT_SPRITE.mipLevels[0]): CanvasImageSource | null {
        const entry = this.atlases.get(manifestKey);
        if (!entry) return null;
        return entry.silhouetteMips.get(mipScale) ?? entry.silhouetteMips.get(UNIT_SPRITE.mipLevels[0]) ?? null;
    }

    public getFrame(
        manifestKey: string,
        animName: string,
        direction: string,
        frameIndex: number
    ): UnitFrameDef | null {
        const unit = this.getUnitDef(manifestKey);
        if (!unit) return null;
        const anim = unit.anims[animName];
        if (!anim) return null;
        const dirFrames = anim.frames[direction];
        if (!dirFrames || dirFrames.length === 0) return null;
        const idx = Math.max(0, Math.min(frameIndex, dirFrames.length - 1));
        return dirFrames[idx] ?? null;
    }

    /**
     * 測試輔助：手動設定 Manifest 與烘焙 Entry（供無網環境單元測試使用）
     */
    public setManifestForTesting(manifest: UnitManifest): void {
        this.manifest = manifest;
        this.revision++;
    }
}

export const spriteAtlasStore = new SpriteAtlasStore();
