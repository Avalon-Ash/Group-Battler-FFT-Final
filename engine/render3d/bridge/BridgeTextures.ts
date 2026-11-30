// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeTextures — 畫家橋的貼圖快取（ADR 0037、0039）       ║
// ║  職責：來源圖（零件烘好的畫布、圖集圖片）→ three 的貼圖。  ║
// ║        一張來源圖只建一張貼圖、只上傳一次；連續            ║
// ║        R3D_BRIDGE.TEXTURE_IDLE_FRAMES 幀沒用到就釋放。     ║
// ║  [ARCH] 整個新渲染器只有這個檔可以拿 2D 畫布當貼圖來源     ║
// ║  （tests/Render3DContract.test.ts）。上傳一律經建構子      ║
// ║  給的 upload：呼叫端（Render3D）把它包在 UploadCounter 的  ║
// ║  載入窗裡立刻上傳，所以算載入、不算穩態；穩態每幀上傳      ║
// ║  仍然是 0。第一次用到一張圖＝一次 miss（計數）。           ║
// ║  [ARCH] 貼圖設定：不翻轉（flipY false）、預乘 alpha、      ║
// ║  sRGB、不建 mip、線性取樣、邊緣夾住：避開 WebKit 上傳時    ║
// ║  的 CPU 轉換路徑，也不多佔 mip 的記憶體。                  ║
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
import { getBridgeImageHeight, getBridgeImageWidth } from './bridgeShared';

const BYTES_PER_PIXEL = 4;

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
    private readonly cache = new Map<CanvasImageSource, TextureEntry>();
    private frame = 0;
    private totalBytes = 0;
    private uploads = 0;
    private evictions = 0;

    constructor(upload: BridgeTextureUpload) {
        this.upload = upload;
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
            existing.lastFrame = this.frame;
            return existing.texture;
        }

        const texture = new Texture(image as TexImageSource);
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

        const bytes = getBridgeImageWidth(image) * getBridgeImageHeight(image) * BYTES_PER_PIXEL;
        this.uploads++;
        this.totalBytes += bytes;
        this.cache.set(image, { texture, bytes, lastFrame: this.frame });
        return texture;
    }

    /** 一幀結束：連續 R3D_BRIDGE.TEXTURE_IDLE_FRAMES 幀沒用到的貼圖 dispose 並從快取拿掉 */
    public endFrame(): void {
        for (const [image, entry] of this.cache) {
            if (this.frame - entry.lastFrame >= R3D_BRIDGE.TEXTURE_IDLE_FRAMES) {
                entry.texture.dispose();
                this.totalBytes -= entry.bytes;
                this.evictions++;
                this.cache.delete(image);
            }
        }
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
        for (const entry of this.cache.values()) {
            entry.texture.dispose();
        }
        this.cache.clear();
        this.totalBytes = 0;
    }
}
