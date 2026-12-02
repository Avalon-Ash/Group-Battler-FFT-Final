// ╔══════════════════════════════════════════════════════════╗
// ║  UnitModelStore — 單位 3D 模型的載入、合併與原型快取       ║
// ║  職責：實作 UnitModelSource：第一次被問到某個 glb 檔名時   ║
// ║        （或由 preload 批次預載必備清單）經 LoadScheduler   ║
// ║        排程（fetch 抓 ArrayBuffer、GLTFLoader.parseAsync   ║
// ║        解析並合併成單一 SkinnedMesh、換上即時卡通材質      ║
// ║        MeshToonMaterial、依型錄找齊動作 clip，並在載入窗內 ║
// ║        立刻上傳圖集；ADR 0041）。                          ║
// ║  上游：data/units/appearance/unitModels.ts（檔名目錄、     ║
// ║        職業動作表 UNIT_MODEL_CLIPS）；常數在               ║
// ║        constants/render3d.ts 的 R3D_UNIT、R3D_LOAD；合併在 ║
// ║        UnitMerge.ts；由 Render3D 建立並交給 UnitLayer。    ║
// ║  [ARCH] 載入排程與記帳（ADR 0041）：不用 loadAsync，拆成   ║
// ║  fetch 與 parseAsync 交給 LoadScheduler，確保同時只有一件  ║
// ║  在解碼與合併；暫存量取 R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES║
// ║  ，上傳後的圖集常駐量記進 LoadLedger。                     ║
// ║  [ARCH] 載入窗記帳：圖集由建構子傳入的 uploadTexture 立刻  ║
// ║  上傳（Render3D 包在 UploadCounter.beginLoad／endLoad 內），║
// ║  模型比第一幀晚到也不算穩態上傳（ADR 0037）。              ║
// ║  [ARCH] 材質建好後交給 UnitMaterial.applyUnitShading，加上 ║
// ║  頂點遮蔽與邊緣光（不整個換成自寫的 ShaderMaterial）。     ║
// ║  [ARCH] 即時材質不沿用 glb 的半透明混合設定，只讀 map、    ║
// ║  alphaTest、side，重建不透明的 MeshToonMaterial；每隻單位  ║
// ║  在 UnitLayer 各自 clone 材質、共用貼圖與幾何。            ║
// ║  [ARCH] 失敗不重試、不丟例外到渲染迴圈，記進 failed 並留   ║
// ║  一行警告；preload 回傳的 Promise 在失敗時 reject 供閘門   ║
// ║  計數；型錄裡查不到職業的檔也算失敗。                      ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AnimationClip,
    DataTexture,
    FrontSide,
    MeshToonMaterial,
    NearestFilter,
    RedFormat,
    type Mesh,
    type MeshStandardMaterial,
    type Object3D,
    type Side,
    type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { R3D_LOAD, R3D_UNIT } from '../../../../constants/render3d';
import type { UnitAnimName } from '../../../../data/units/appearance/selectSpriteFrame';
import { UNIT_MODEL_CLIPS, UNIT_MODEL_DIR, unitModelRole } from '../../../../data/units/appearance/unitModels';
import type { LoadLedger } from '../../loading/LoadLedger';
import type { LoadScheduler } from '../../loading/LoadScheduler';
import { mergeUnit } from './UnitMerge';
import { applyUnitShading } from './UnitMaterial';
import type { UnitModelSource, UnitPrototype } from './UnitModelSource';

const BYTES_PER_PIXEL = 4;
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

type StoreEntry =
    | { readonly state: 'loading'; readonly promise: Promise<UnitPrototype> }
    | { readonly state: 'failed'; readonly error: unknown }
    | { readonly state: 'ready'; readonly prototype: UnitPrototype };

function createToonGradient(): DataTexture {
    const tex = new DataTexture(new Uint8Array(R3D_UNIT.TOON_STEPS), R3D_UNIT.TOON_STEPS.length, 1, RedFormat);
    tex.minFilter = NearestFilter;
    tex.magFilter = NearestFilter;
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
    private readonly scheduler: LoadScheduler;
    private readonly ledger: LoadLedger | null;
    private readonly loader = new GLTFLoader();
    private readonly gradient = createToonGradient();
    private readonly entries = new Map<string, StoreEntry>();
    private atlasBytes = 0;
    private failedCount = 0;

    constructor(
        uploadTexture: (texture: Texture) => void,
        scheduler: LoadScheduler,
        ledger: LoadLedger | null = null,
    ) {
        this.uploadTexture = uploadTexture;
        this.scheduler = scheduler;
        this.ledger = ledger;
    }

    public get failed(): number {
        return this.failedCount;
    }

    public get(file: string): UnitPrototype | null {
        const entry = this.entries.get(file);
        if (entry) return entry.state === 'ready' ? entry.prototype : null;
        // 渲染迴圈觸發的載入：錯誤已由 load() 經 fail() 記帳與警告，這裡轉成 null 不讓 rejection 外洩
        void this.ensureLoad(file).then(undefined, () => null);
        return null;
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
        for (const entry of this.entries.values()) {
            if (entry.state !== 'ready') continue;
            const proto = entry.prototype;
            proto.material.map?.dispose();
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
        try {
            if (!file) throw new Error('empty file name');
            // 型錄裡沒有這個檔就不知道播哪些 clip：先查型錄，沒列就不發網路請求
            const role = unitModelRole(file);
            if (!role) throw new Error('not in the unit model catalog');
            const baseDir = `${import.meta.env.BASE_URL}${UNIT_MODEL_DIR}`;
            const url = `${baseDir}${file}`;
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
                    const merged = mergeUnit(root, null);
                    if (!merged) throw new Error('no skinned mesh to merge');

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

                    const clips: Partial<Record<UnitAnimName, AnimationClip>> = {};
                    for (const [anim, name] of Object.entries(UNIT_MODEL_CLIPS[role]) as [UnitAnimName, string | undefined][]) {
                        if (!name) continue;
                        const clip = AnimationClip.findByName(gltf.animations, name);
                        if (clip) clips[anim] = clip;
                    }

                    if (look.map) {
                        const bytes = textureBytes(look.map);
                        if (bytes > 0) this.ledger?.makeRoom(bytes);
                        this.uploadTexture(look.map);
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
                    } satisfies UnitPrototype;
                },
            });
            this.entries.set(file, { state: 'ready', prototype });
            return prototype;
        } catch (error) {
            this.fail(file, error);
            throw error;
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
