// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeTextures — 畫家橋的貼圖快取（ADR 0037、0039、0041） ║
// ║  職責：來源圖（零件烘好的畫布、圖集圖片）→ three 的貼圖。  ║
// ║        一張來源圖只建一張貼圖、只上傳一次；VFX 零件畫布    ║
// ║        （isPartCanvas）不由閒置幀數丟，只在擁有者經        ║
// ║        onRelease 釋放（或帳本空間不足 evictBytes）時丟；   ║
// ║        其餘來源連續 R3D_BRIDGE.TEXTURE_IDLE_FRAMES 幀沒用  ║
// ║        到就釋放。                                          ║
// ║  [ARCH] engine/render3d 只有這個檔可以拿 2D 畫布當貼圖來源 ║
// ║  （tests/Render3DContract.test.ts）。上傳一律經建構子      ║
// ║  給的 upload：呼叫端（Render3D）把它包在 UploadCounter 的  ║
// ║  載入窗裡立刻上傳，所以算載入、不算穩態；穩態每幀上傳      ║
// ║  仍然是 0。第一次用到一張圖＝一次 miss（計數）。           ║
// ║  [ARCH] 貼圖設定：不翻轉（flipY false）、預乘 alpha、      ║
// ║  sRGB、不建 mip、線性取樣、邊緣夾住：避開 WebKit 上傳時    ║
// ║  的 CPU 轉換路徑，也不多佔 mip 的記憶體。                  ║
// ║  [ARCH] 世界解析度比主畫布低時（sourceScale < 1），大張的  ║
// ║  來源圖先在一張共用的暫存畫布（經 CanvasUtils.createRawCanvas ║
// ║  建立，受換頁釋放追蹤）上縮到世界解析度再上傳；            ║
// ║  已由 VFXPartStore 縮小烘焙的來源圖查 getPartSourceScale   ║
// ║  只補縮剩餘比例（同倍率不再縮）；上傳完暫存畫布就拿去給下  ║
// ║  一張用，所以這種貼圖不能靠 three 在 context 還原後自己    ║
// ║  重傳：還原時 Render3D 呼叫 invalidate，全部丟掉、下一幀   ║
// ║  照第一次用到重新上傳。                                    ║
// ║  [ARCH] 接上 LoadLedger 時：上傳前 makeRoom、完成 add、    ║
// ║  釋放（release／endFrame／evictBytes／dispose）時 remove； ║
// ║  快取 Map 維護最近使用順序（LRU），evictBytes 從最久沒用   ║
// ║  的開始丟，這一幀用過的不丟。                              ║
// ║  [ARCH] 來源圖的內容之後又被改寫的話貼圖不會跟著變：       ║
// ║  橋只收「畫一次就不變」的來源（量測見 bridge-measure.md）。║
// ╚══════════════════════════════════════════════════════════╝

import {
    ClampToEdgeWrapping,
    LinearFilter,
    SRGBColorSpace,
    Texture,
} from 'three';
import { R3D_BRIDGE } from '../../../constants/render3d';
import { createRawCanvas } from '../../graphics/CanvasUtils';
import { getPartSourceScale, isPartCanvas } from '../../renderers/vfxparts/VFXPartStore';
import type { LoadLedger } from '../loading/LoadLedger';
import { imageHeight, imageWidth } from '../../renderers/bridge/BridgeFrame';

const BYTES_PER_PIXEL = 4;
/** 畫家橋貼圖在帳本裡的擁有者名稱（ADR 0041） */
export const BRIDGE_LEDGER_OWNER = 'bridgeTextures';

type ScratchSurface = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

function defaultScratch(): ScratchSurface | null {
    if (typeof document === 'undefined') return null;
    const canvas = createRawCanvas();
    const ctx = canvas.getContext('2d');
    return ctx ? { canvas, ctx } : null;
}

/** 立刻把這張貼圖上傳（Render3D 傳進來：UploadCounter 的載入窗＋Backend.uploadTexture） */
export type BridgeTextureUpload = (texture: Texture) => void;

export interface BridgeTextureStats {
    /** 現在快取裡有幾張 */
    textures: number;
    /** 它們的大小加總（位元組＝寬 × 高 × 4） */
    bytes: number;
    /** 累計上傳了幾張（＝miss 次數；同一張圖釋放後再用到會再算一次） */
    uploads: number;
    /** 累計釋放了幾張 */
    evictions: number;
}

interface TextureEntry {
    readonly texture: Texture;
    readonly bytes: number;
    lastFrame: number;
}

export class BridgeTextures {
    private readonly upload: BridgeTextureUpload;
    private readonly sourceScale: () => number;
    private readonly createScratch: () => ScratchSurface | null;
    private readonly ledger: LoadLedger | null;
    /** 縮小用的共用暫存畫布（用到才建） */
    private scratch: HTMLCanvasElement | null = null;
    private scratchCtx: CanvasRenderingContext2D | null = null;
    private readonly cache = new Map<CanvasImageSource, TextureEntry>();
    private frame = 0;
    public retainedSources: ReadonlySet<CanvasImageSource> | null = null;
    private totalBytes = 0;
    private uploads = 0;
    private evictions = 0;

    /**
     * @param sourceScale 世界解析度 ÷ 主畫布解析度（Render3D 的 sourceScale）；1＝來源圖照原尺寸上傳
     * @param createScratch 建立縮小用暫存畫布的工廠（預設 DOM canvas；測試可注入假畫布）
     * @param ledger 記憶體帳本（ADR 0041）；null＝不記帳
     */
    constructor(
        upload: BridgeTextureUpload,
        sourceScale: () => number = () => 1,
        createScratch: () => ScratchSurface | null = defaultScratch,
        ledger: LoadLedger | null = null,
    ) {
        this.upload = upload;
        this.sourceScale = sourceScale;
        this.createScratch = createScratch;
        this.ledger = ledger;
    }

    /** 一幀開始（幀數加一） */
    public beginFrame(): void {
        this.frame++;
    }

    /**
     * 這張來源圖的貼圖。第一次用到：建貼圖（設定見檔頭）、呼叫 upload、uploads 加一。
     * 每次呼叫都把它標成「這一幀用過」。
     */
    public get(image: CanvasImageSource): Texture {
        const existing = this.cache.get(image);
        if (existing) {
            if (existing.lastFrame !== this.frame) {
                existing.lastFrame = this.frame;
                this.cache.delete(image);
                this.cache.set(image, existing);
            }
            return existing.texture;
        }

        const srcW = imageWidth(image);
        const srcH = imageHeight(image);
        const scaled = this.downscale(image, srcW, srcH);
        const texW = scaled ? scaled.width : srcW;
        const texH = scaled ? scaled.height : srcH;
        const bytes = texW * texH * BYTES_PER_PIXEL;
        if (bytes > 0) this.ledger?.makeRoom(bytes);
        const texture = new Texture((scaled ?? image) as TexImageSource);
        texture.flipY = false;
        texture.premultiplyAlpha = true;
        texture.colorSpace = SRGBColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.wrapS = ClampToEdgeWrapping;
        texture.wrapT = ClampToEdgeWrapping;
        texture.needsUpdate = true;

        this.upload(texture);

        this.uploads++;
        this.totalBytes += bytes;
        this.cache.set(image, { texture, bytes, lastFrame: this.frame });
        if (bytes > 0) this.ledger?.add(BRIDGE_LEDGER_OWNER, bytes);
        return texture;
    }

    /** 一幀結束：非零件來源連續 R3D_BRIDGE.TEXTURE_IDLE_FRAMES 幀沒用到就 dispose 並從快取拿掉；零件畫布只隨 onRelease／evictBytes 釋放；跨幀紀錄使用中的貼圖保留 */
    public endFrame(): void {
        for (const [image, entry] of this.cache) {
            if (isPartCanvas(image) || this.retainedSources?.has(image)) continue;
            if (this.frame - entry.lastFrame >= R3D_BRIDGE.TEXTURE_IDLE_FRAMES) {
                this.evictEntry(image, entry);
            }
        }
    }

    /**
     * 來源圖被它的擁有者釋放了（VFXPartStore.onRelease，ADR 0041）：立刻 dispose 對應的貼圖、算一次釋放；
     * 沒有對應的貼圖就什麼都不做。
     */
    public release(image: CanvasImageSource): void {
        const entry = this.cache.get(image);
        if (!entry) return;
        this.evictEntry(image, entry);
    }

    /** 帳本要空間：從最久沒用的開始丟，這一幀用過的不丟；回傳騰出的位元組 */
    public evictBytes(needBytes: number): number {
        if (needBytes <= 0) return 0;
        let freed = 0;
        for (const [image, entry] of this.cache) {
            if (freed >= needBytes) break;
            if (entry.lastFrame === this.frame || this.retainedSources?.has(image)) continue;
            this.evictEntry(image, entry);
            freed += entry.bytes;
        }
        return freed;
    }

    private evictEntry(image: CanvasImageSource, entry: TextureEntry): void {
        entry.texture.dispose();
        this.totalBytes -= entry.bytes;
        this.evictions++;
        this.cache.delete(image);
        if (entry.bytes > 0) this.ledger?.remove(BRIDGE_LEDGER_OWNER, entry.bytes);
    }

    /** context 還原後呼叫：全部丟掉（算釋放），下一幀照第一次用到重新上傳 */
    public invalidate(): void {
        this.evictions += this.cache.size;
        this.dispose();
    }

    /** 大張的來源圖縮到世界解析度：已由 VFXPartStore 縮小烘焙的來源圖只補縮剩餘比例（同倍率回 null）；不用縮或建不了畫布就回 null */
    private downscale(image: CanvasImageSource, w: number, h: number): HTMLCanvasElement | null {
        const scale = this.sourceScale() / getPartSourceScale(image);
        if (!(scale < 1 - R3D_BRIDGE.DOWNSCALE_EPS) || w * h < R3D_BRIDGE.DOWNSCALE_MIN_PIXELS) return null;
        if (!this.scratchCtx) {
            const s = this.createScratch();
            if (!s) return null;
            this.scratch = s.canvas;
            this.scratchCtx = s.ctx;
        }
        const canvas = this.scratch!;
        // 設寬高會清空畫布：上一張的內容不會留下來
        canvas.width = Math.max(1, Math.ceil(w * scale));
        canvas.height = Math.max(1, Math.ceil(h * scale));
        this.scratchCtx.drawImage(image, 0, 0, w, h, 0, 0, canvas.width, canvas.height);
        return canvas;
    }

    public stats(): BridgeTextureStats {
        return {
            textures: this.cache.size,
            bytes: this.totalBytes,
            uploads: this.uploads,
            evictions: this.evictions,
        };
    }

    /** 釋放全部貼圖（context 遺失後不需要呼叫：three 會自己重傳，重傳算在還原） */
    public dispose(): void {
        const removed = this.totalBytes;
        for (const entry of this.cache.values()) {
            entry.texture.dispose();
        }
        this.cache.clear();
        this.totalBytes = 0;
        if (removed > 0) this.ledger?.remove(BRIDGE_LEDGER_OWNER, removed);
    }
}
