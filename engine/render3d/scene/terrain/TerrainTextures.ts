// ╔══════════════════════════════════════════════════════════╗
// ║  TerrainTextures — 地形手繪貼圖入口（ADR 0053）            ║
// ║  職責：地形素材圖（焦痕等，public/assets/terrain/）→ three ║
// ║    的貼圖。一個路徑只建一張、只上傳一次。                  ║
// ║  上游：呼叫端宣告這一場要哪些素材（require）；Render3D 給  ║
// ║    upload（UploadCounter 的載入窗）與記憶體帳本。          ║
// ║  [ARCH] 拿影像建貼圖的只有畫家橋的 BridgeTextures          ║
// ║    與這個檔（tests/Render3DContract.test.ts）。            ║
// ║  [ARCH] 只在宣告時（換場）載入；圖到了在載入窗裡上傳，戰鬥 ║
// ║    中不重傳。下一次宣告沒列到的素材釋放並從帳本扣掉。      ║
// ║  [ARCH] 貼圖設定：不翻轉、不當 sRGB（顏色是乘在地面上的    ║
// ║    比例，取原值）、不建 mip、線性取樣、邊緣夾住。素材是小  ║
// ║    圖（≤256²），不另縮。                                  ║
// ╚══════════════════════════════════════════════════════════╝

import { ClampToEdgeWrapping, LinearFilter, NoColorSpace, Texture } from 'three';
import type { LoadLedger } from '../../loading/LoadLedger';

const BYTES_PER_PIXEL = 4;
/** 地形素材在帳本裡的擁有者名稱（ADR 0041、0053） */
export const TERRAIN_TEXTURE_OWNER = 'terrainTextures';

/** 立刻把這張貼圖上傳（Render3D 傳進來：UploadCounter 的載入窗＋Backend.uploadTexture） */
export type TerrainTextureUpload = (texture: Texture) => void;
/** 載入一張圖（預設用 Image＋decode；測試可注入） */
export type TerrainImageLoader = (url: string) => Promise<HTMLImageElement>;

interface Entry {
    texture: Texture | null;
    bytes: number;
    released: boolean;
}

function defaultLoader(url: string): Promise<HTMLImageElement> {
    const img = new Image();
    img.src = url;
    return img.decode().then(() => img);
}

export class TerrainTextures {
    private readonly entries = new Map<string, Entry>();

    /**
     * @param baseUrl 素材網址的前綴（import.meta.env.BASE_URL）
     * @param ledger 記憶體帳本；null＝不記帳
     */
    constructor(
        private readonly upload: TerrainTextureUpload,
        private readonly baseUrl: string,
        private readonly ledger: LoadLedger | null = null,
        private readonly loadImage: TerrainImageLoader = defaultLoader,
    ) {}

    /** 換場時宣告這一場要的素材（相對 baseUrl 的路徑）：沒載過的開始載，不再要的釋放 */
    public require(paths: readonly string[]): void {
        for (const [path, entry] of this.entries) {
            if (!paths.includes(path)) this.release(path, entry);
        }
        for (const path of paths) {
            if (this.entries.has(path)) continue;
            const entry: Entry = { texture: null, bytes: 0, released: false };
            this.entries.set(path, entry);
            this.loadImage(`${this.baseUrl}${path}`).then((img) => {
                if (entry.released) return;
                const bytes = img.naturalWidth * img.naturalHeight * BYTES_PER_PIXEL;
                this.ledger?.makeRoom(bytes);
                const texture = new Texture(img);
                texture.flipY = false;
                texture.colorSpace = NoColorSpace;
                texture.generateMipmaps = false;
                texture.minFilter = LinearFilter;
                texture.magFilter = LinearFilter;
                texture.wrapS = ClampToEdgeWrapping;
                texture.wrapT = ClampToEdgeWrapping;
                texture.needsUpdate = true;
                this.upload(texture);
                entry.texture = texture;
                entry.bytes = bytes;
                this.ledger?.add(TERRAIN_TEXTURE_OWNER, bytes);
            }, () => {
                // 載不到就不畫（焦痕只是點綴）；留著 entry，同一場不重試
            });
        }
    }

    /** 這張素材的貼圖；還沒載好或沒宣告時 null */
    public get(path: string): Texture | null {
        return this.entries.get(path)?.texture ?? null;
    }

    /** 目前占的位元組（探針與測試用） */
    public bytes(): number {
        let n = 0;
        for (const e of this.entries.values()) n += e.bytes;
        return n;
    }

    /** GL context 還原後：已載好的貼圖照原圖重傳（Render3D 的還原處理呼叫；呼叫端記成還原，不算穩態） */
    public reupload(upload: TerrainTextureUpload): void {
        for (const e of this.entries.values()) {
            if (!e.texture) continue;
            e.texture.needsUpdate = true;
            upload(e.texture);
        }
    }

    public dispose(): void {
        for (const [path, entry] of this.entries) this.release(path, entry);
    }

    private release(path: string, entry: Entry): void {
        entry.released = true;
        if (entry.texture) {
            entry.texture.dispose();
            this.ledger?.remove(TERRAIN_TEXTURE_OWNER, entry.bytes);
        }
        this.entries.delete(path);
    }
}
