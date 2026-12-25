// ╔══════════════════════════════════════════════════════════╗
// ║  UnitModelStore — 單位 3D 模型的載入、合併與原型快取       ║
// ║  職責：實作 UnitModelSource：第一次被問到某個 glb 檔名時   ║
// ║        （或由 preload 批次預載必備清單）經 LoadScheduler   ║
// ║        排程（fetch 抓 ArrayBuffer、GLTFLoader.parseAsync   ║
// ║        解析並合併成單一 SkinnedMesh、換上即時卡通材質      ║
// ║        MeshToonMaterial、依型錄找齊動作 clip，並在載入窗內 ║
// ║        立刻上傳圖集後關閉 ImageBitmap 不留 CPU 副本；      ║
// ║        ADR 0041）。WebGL context 還原後只重抓、解碼與重傳  ║
// ║        場上實際用到的圖集，不重建幾何與骨架。              ║
// ║  上游：data/units/appearance/unitModels.ts（檔名目錄、     ║
// ║        各檔的動作表 unitModelSpec(file).clips）；常數在    ║
// ║        constants/render3d.ts 的 R3D_UNIT、R3D_LOAD；合併在 ║
// ║        UnitMerge.ts；由 Render3D 建立並交給 UnitLayer。    ║
// ║  [ARCH] 載入排程與記帳（ADR 0041）：不用 loadAsync，拆成   ║
// ║  fetch 與 parseAsync 交給 LoadScheduler，確保同時只有一件  ║
// ║  在解碼與合併；暫存量取 R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES║
// ║  ，上傳後的圖集常駐量記進 LoadLedger。                     ║
// ║  [ARCH] 單位圖集單份保存：上傳完立即 close() ImageBitmap、 ║
// ║  清掉 texture.image 並歸零 texture.version，防止 three 重  ║
// ║  傳已關閉的圖；context 還原時由 Render3D 叫                ║
// ║  invalidateAtlases()，之後被 get() 問到的原型才經          ║
// ║  LoadScheduler 排程重抓重傳到原本的 Texture 實例並再關閉。 ║
// ║  [ARCH] 載入窗記帳：首次上傳走 uploadTexture（Render3D 包  ║
// ║  在 UploadCounter.beginLoad／endLoad 內），context 還原重  ║
// ║  傳走 uploadRestoredTexture（算在 restore、不算穩態或開門  ║
// ║  後上傳；ADR 0037）。                                      ║
// ║  [ARCH] 材質建好後交給 UnitMaterial.applyUnitShading，加上 ║
// ║  頂點遮蔽與邊緣光（不整個換成自寫的 ShaderMaterial）。     ║
// ║  [ARCH] 即時材質不沿用 glb 的半透明混合設定，只讀 map、    ║
// ║  alphaTest、side，重建不透明的 MeshToonMaterial；每隻單位  ║
// ║  在 UnitLayer 各自 clone 材質、共用貼圖與幾何。            ║
// ║  [ARCH] 失敗不重試、不丟例外到渲染迴圈，記進 failed 並留   ║
// ║  一行警告；preload 回傳的 Promise 在失敗時 reject 供閘門   ║
// ║  計數；型錄裡查不到規格的檔也算失敗。                      ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AnimationClip,
    DataTexture,
    FrontSide,
    LinearFilter,
    MeshToonMaterial,
    RedFormat,
    type Mesh,
    type MeshStandardMaterial,
    type Object3D,
    type Side,
    type Texture,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { R3D_LOAD, R3D_UNIT } from '../../../../constants/render3d';
import type { UnitAnimName } from '../../../../data/units/appearance/unitAnim';
import { UNIT_MODEL_DIR, unitModelPath, unitModelSpec } from '../../../../data/units/appearance/unitModels';
import { assetUrl } from '../../../renderers/assetUrl';
import { isMemoryConstrainedDevice } from '../../../renderers/RenderQuality';
import type { LoadLedger } from '../../loading/LoadLedger';
import type { LoadScheduler } from '../../loading/LoadScheduler';
import { loadUnitDetail } from './UnitLod';
import { mergeUnit } from './UnitMerge';
import { applyUnitShading } from './UnitMaterial';
import type { UnitModelSource, UnitPrototype } from './UnitModelSource';

const BYTES_PER_PIXEL = 4;
/** 用減面版的單位（R3D_UNIT.LITE_QUERY_KEY；一頁只看一次） */
const LITE = (() => {
    const flag = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(R3D_UNIT.LITE_QUERY_KEY);
    return flag === null ? isMemoryConstrainedDevice() : flag === '1';
})();
/** 單位模型圖集在帳本裡的擁有者名稱（ADR 0041） */
const UNIT_ATLAS_LEDGER_OWNER = 'unitAtlases';

function textureBytes(tex: Texture): number {
    const img = tex.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number } | undefined;
    if (!img) return 0;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    return w * h * BYTES_PER_PIXEL;
}

interface SourceLook {
    map: Texture | null;
    alphaTest: number;
    side: Side;
}

type ReadyEntry = {
    readonly state: 'ready';
    readonly prototype: UnitPrototype;
    atlasLost: boolean;
    restoring: boolean;
    /** 這次還原已經重抓幾次（R3D_LOAD.ATLAS_RESTORE_TRIES 為上限） */
    tries: number;
};

type StoreEntry =
    | { readonly state: 'loading'; readonly promise: Promise<UnitPrototype> }
    | { readonly state: 'failed'; readonly error: unknown }
    | ReadyEntry;

/** 上傳後關閉 ImageBitmap 並清空來源與 version，避免 CPU 留副本或 three 重傳已關閉的圖 */
function releaseTextureBitmap(tex: Texture): void {
    const img: unknown = tex.image;
    if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
        img.close();
    }
    tex.image = null;
    tex.version = 0;
}

/** 釋放 glb 解析出來的其餘貼圖的 ImageBitmap（保留 keep 這張，直到它自己上傳完） */
function releaseUnusedGltfBitmaps(root: Object3D, keep: Texture | null): void {
    const seen = new Set<Texture>();
    root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
            if (!mat || typeof mat !== 'object') continue;
            for (const val of Object.values(mat)) {
                if (val && typeof val === 'object' && (val as Texture).isTexture) {
                    const tex = val as Texture;
                    if (tex === keep || seen.has(tex)) continue;
                    seen.add(tex);
                    releaseTextureBitmap(tex);
                    tex.dispose();
                }
            }
        }
    });
}

/** 釋放 context 還原時暫時解析出來的整個 glb 場景（幾何、材質、剩餘貼圖與其 ImageBitmap） */
function disposeTempGltfScene(root: Object3D): void {
    const seenGeo = new Set<object>();
    const seenMat = new Set<object>();
    const seenTex = new Set<Texture>();
    root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        if (mesh.geometry && !seenGeo.has(mesh.geometry)) {
            seenGeo.add(mesh.geometry);
            mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
            if (!mat || typeof mat !== 'object' || seenMat.has(mat)) continue;
            seenMat.add(mat);
            for (const val of Object.values(mat)) {
                if (val && typeof val === 'object' && (val as Texture).isTexture) {
                    const tex = val as Texture;
                    if (seenTex.has(tex)) continue;
                    seenTex.add(tex);
                    releaseTextureBitmap(tex);
                    tex.dispose();
                }
            }
            mat.dispose();
        }
    });
}

function createToonGradient(): DataTexture {
    const tex = new DataTexture(new Uint8Array(R3D_UNIT.TOON_STEPS), R3D_UNIT.TOON_STEPS.length, 1, RedFormat);
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.needsUpdate = true;
    return tex;
}

function readSourceLook(root: Object3D): SourceLook {
    let found: SourceLook = { map: null, alphaTest: 0, side: FrontSide };
    root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        const m = mesh.material as MeshStandardMaterial | undefined;
        if (m && m.map && !found.map) {
            found = { map: m.map, alphaTest: m.alphaTest, side: m.side };
        }
    });
    return found;
}

export class UnitModelStore implements UnitModelSource {
    private readonly uploadTexture: (texture: Texture) => void;
    private readonly uploadRestoredTexture: (texture: Texture) => void;
    private readonly scheduler: LoadScheduler;
    private readonly ledger: LoadLedger | null;
    private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    private readonly gradient = createToonGradient();
    private readonly entries = new Map<string, StoreEntry>();
    private atlasBytes = 0;
    private failedCount = 0;
    private contextGen = 0;
    private disposed = false;

    constructor(
        uploadTexture: (texture: Texture) => void,
        scheduler: LoadScheduler,
        ledger: LoadLedger | null = null,
        uploadRestoredTexture: (texture: Texture) => void = uploadTexture,
    ) {
        this.uploadTexture = uploadTexture;
        this.uploadRestoredTexture = uploadRestoredTexture;
        this.scheduler = scheduler;
        this.ledger = ledger;
    }

    public get failed(): number {
        return this.failedCount;
    }

    public get(file: string): UnitPrototype | null {
        const entry = this.entries.get(file);
        if (entry) {
            if (entry.state !== 'ready') return null;
            if (entry.atlasLost && !entry.restoring && entry.tries < R3D_LOAD.ATLAS_RESTORE_TRIES && entry.prototype.material.map && !this.disposed) {
                void this.restoreAtlas(file, entry);
            }
            return entry.prototype;
        }
        // 渲染迴圈觸發的載入：錯誤已由 load() 經 fail() 記帳與警告，這裡轉成 null 不讓 rejection 外洩
        void this.ensureLoad(file).then(undefined, () => null);
        return null;
    }

    /** WebGL context 還原時呼叫：標記既有原型的圖集已失，之後被 get() 問到的才經排程器重抓重傳 */
    public invalidateAtlases(): void {
        this.contextGen++;
        for (const [file, entry] of this.entries) {
            if (entry.state !== 'ready' || !entry.prototype.material.map) continue;
            entry.atlasLost = true;
            entry.restoring = false;
            entry.tries = 0;
            this.scheduler.forget(`unit-atlas:${file}`);
        }
    }

    /** 必備清單預載（ADR 0041 第 7 條）：把這批檔排進排程器，回傳每個檔對應的 Promise（失敗會 reject） */
    public preload(files: readonly string[]): Promise<UnitPrototype>[] {
        return files.map((file) => this.ensureLoad(file));
    }

    /** 目前已載好的全部原型（著色器暖機用） */
    public prototypes(): UnitPrototype[] {
        const out: UnitPrototype[] = [];
        for (const entry of this.entries.values()) {
            if (entry.state === 'ready') out.push(entry.prototype);
        }
        return out;
    }

    private ensureLoad(file: string): Promise<UnitPrototype> {
        const entry = this.entries.get(file);
        if (entry) {
            if (entry.state === 'ready') return Promise.resolve(entry.prototype);
            if (entry.state === 'loading') return entry.promise;
            return Promise.reject(entry.error);
        }
        let resolve!: (proto: UnitPrototype) => void;
        let reject!: (reason: unknown) => void;
        const promise = new Promise<UnitPrototype>((res, rej) => {
            resolve = res;
            reject = rej;
        });
        this.entries.set(file, { state: 'loading', promise });
        void this.load(file).then(resolve, reject);
        return promise;
    }

    public dispose(): void {
        this.disposed = true;
        for (const entry of this.entries.values()) {
            if (entry.state !== 'ready') continue;
            const proto = entry.prototype;
            if (proto.material.map) {
                releaseTextureBitmap(proto.material.map);
                proto.material.map.dispose();
            }
            proto.material.dispose();
            proto.root.traverse((o) => {
                const mesh = o as Mesh;
                if (mesh.isMesh) mesh.geometry.dispose();
            });
        }
        this.entries.clear();
        this.gradient.dispose();
        if (this.atlasBytes > 0) {
            this.ledger?.remove(UNIT_ATLAS_LEDGER_OWNER, this.atlasBytes);
            this.atlasBytes = 0;
        }
    }

    private async load(file: string): Promise<UnitPrototype> {
        // 載入途中 context 還原過：上傳的那張可能已經沒了，當成遺失、用到時重抓
        const gen = this.contextGen;
        try {
            if (!file) throw new Error('empty file name');
            // 型錄裡沒有這個檔就不知道播哪些 clip：先查型錄，沒列就不發網路請求
            const spec = unitModelSpec(file);
            if (!spec) throw new Error('not in the unit model catalog');
            const baseDir = `${import.meta.env.BASE_URL}${UNIT_MODEL_DIR}`;
            const url = assetUrl(unitModelPath(file, LITE));
            const prototype = await this.scheduler.run({
                key: `unit:${file}`,
                transientBytes: R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES,
                fetch: async () => {
                    const res = await fetch(url);
                    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
                    return res.arrayBuffer();
                },
                process: async (buffer) => {
                    const gltf = await this.loader.parseAsync(buffer, baseDir);
                    const root = cloneSkinned(gltf.scene);
                    const look = readSourceLook(root);
                    releaseUnusedGltfBitmaps(gltf.scene, look.map);
                    const merged = mergeUnit(root, null);
                    if (!merged) {
                        if (look.map) releaseTextureBitmap(look.map);
                        throw new Error('no skinned mesh to merge');
                    }

                    const material = new MeshToonMaterial({
                        map: look.map,
                        emissive: R3D_UNIT.MIN_LIGHT_COLOR,
                        emissiveMap: look.map,
                        emissiveIntensity: R3D_UNIT.MIN_LIGHT,
                        alphaTest: look.alphaTest,
                        side: look.side,
                        gradientMap: this.gradient,
                    });
                    applyUnitShading(material);
                    merged.mesh.material = material;
                    merged.mesh.castShadow = true;
                    merged.mesh.receiveShadow = true;
                    merged.mesh.frustumCulled = false;
                    // three 排序時要這顆球；沒給的話每隻複製出來的單位第一次畫都用 CPU 逐頂點算一次骨架（一隻約 10 毫秒）。
                    // 只拿球心排遠近，用綁定姿勢的就夠；複製時會跟著帶走
                    merged.mesh.geometry.computeBoundingSphere();
                    merged.mesh.boundingSphere = merged.mesh.geometry.boundingSphere!.clone();
                    const detail = await loadUnitDetail(merged.mesh.geometry, gltf.parser);

                    const clips: Partial<Record<UnitAnimName, AnimationClip>> = {};
                    for (const [anim, name] of Object.entries(spec.clips) as [UnitAnimName, string | undefined][]) {
                        if (!name) continue;
                        const clip = AnimationClip.findByName(gltf.animations, name);
                        if (clip) clips[anim] = clip;
                    }

                    if (look.map) {
                        const bytes = textureBytes(look.map);
                        if (bytes > 0) this.ledger?.makeRoom(bytes);
                        try {
                            this.uploadTexture(look.map);
                        } finally {
                            releaseTextureBitmap(look.map);
                        }
                        if (bytes > 0) {
                            this.ledger?.add(UNIT_ATLAS_LEDGER_OWNER, bytes);
                            this.atlasBytes += bytes;
                        }
                    }

                    return {
                        root: merged.root,
                        clips,
                        material,
                        kept: merged.kept,
                        triangles: merged.triangles,
                        detail,
                    } satisfies UnitPrototype;
                },
            });
            this.entries.set(file, { state: 'ready', prototype, atlasLost: gen !== this.contextGen, restoring: false, tries: 0 });
            return prototype;
        } catch (error) {
            this.fail(file, error);
            throw error;
        }
    }

    /** context 還原後只重抓、解碼並重傳這一份圖集到原本的 Texture（不重建幾何與骨架），傳完再關掉 ImageBitmap */
    private async restoreAtlas(file: string, entry: ReadyEntry): Promise<void> {
        entry.restoring = true;
        entry.tries++;
        const gen = this.contextGen;
        const baseDir = `${import.meta.env.BASE_URL}${UNIT_MODEL_DIR}`;
        const url = assetUrl(unitModelPath(file, LITE));
        const key = `unit-atlas:${file}`;
        try {
            this.scheduler.forget(key);
            await this.scheduler.run({
                key,
                transientBytes: R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES,
                fetch: async () => {
                    const res = await fetch(url);
                    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
                    return res.arrayBuffer();
                },
                process: async (buffer) => {
                    if (this.disposed || gen !== this.contextGen) return;
                    const gltf = await this.loader.parseAsync(buffer, baseDir);
                    try {
                        const look = readSourceLook(gltf.scene);
                        const target = entry.prototype.material.map;
                        if (look.map && target && !this.disposed && gen === this.contextGen) {
                            const img = look.map.image;
                            look.map.image = null;
                            target.image = img;
                            target.needsUpdate = true;
                            try {
                                this.uploadRestoredTexture(target);
                            } finally {
                                releaseTextureBitmap(target);
                            }
                            entry.atlasLost = false;
                        }
                    } finally {
                        disposeTempGltfScene(gltf.scene);
                    }
                },
            });
        } catch (error) {
            console.warn(`[UnitModelStore] restore ${file}: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            if (gen === this.contextGen) entry.restoring = false;
        }
    }

    /** 每個檔最多記一次；留一行警告（載入路徑，不在渲染迴圈裡），探針的 failed 會不是 0 */
    private fail(file: string, reason: unknown): void {
        if (this.entries.get(file)?.state === 'failed') return;
        this.entries.set(file, { state: 'failed', error: reason });
        this.failedCount++;
        console.warn(`[UnitModelStore] ${file || '(none)'}: ${reason instanceof Error ? reason.message : String(reason)}`);
    }
}
