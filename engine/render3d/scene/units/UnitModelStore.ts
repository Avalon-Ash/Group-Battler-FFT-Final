// ╔══════════════════════════════════════════════════════════╗
// ║  UnitModelStore — 單位 3D 模型的載入、合併與原型快取       ║
// ║  職責：實作 UnitModelSource：第一次被問到某個 glb 檔名時   ║
// ║        以 GLTFLoader 非同步載入，合併成單一 SkinnedMesh，  ║
// ║        換上即時卡通材質（MeshToonMaterial）、依型錄找齊    ║
// ║        動作 clip，並在載入窗內立刻上傳圖集。               ║
// ║  上游：data/units/appearance/unitModels.ts（檔名目錄、     ║
// ║        職業動作表 UNIT_MODEL_CLIPS）；常數在               ║
// ║        constants/render3d.ts 的 R3D_UNIT；合併在           ║
// ║        UnitMerge.ts；由 Render3D 建立並交給 UnitLayer。    ║
// ║  [ARCH] 載入窗記帳：圖集由建構子傳入的 uploadTexture 立刻  ║
// ║  上傳（Render3D 包在 UploadCounter.beginLoad／endLoad 內），║
// ║  模型比第一幀晚到也不算穩態上傳（ADR 0037）。              ║
// ║  [ARCH] 材質建好後交給 UnitMaterial.applyUnitShading，加上 ║
// ║  頂點遮蔽與邊緣光（不整個換成自寫的 ShaderMaterial）。     ║
// ║  [ARCH] 即時材質不沿用 glb 的半透明混合設定，只讀 map、    ║
// ║  alphaTest、side，重建不透明的 MeshToonMaterial；每隻單位  ║
// ║  在 UnitLayer 各自 clone 材質、共用貼圖與幾何。            ║
// ║  [ARCH] 失敗不重試、不丟例外到渲染迴圈，記進 failed 並留   ║
// ║  一行警告；型錄裡查不到職業的檔也算失敗。                  ║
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
import { R3D_UNIT } from '../../../../constants/render3d';
import type { UnitAnimName } from '../../../../data/units/appearance/selectSpriteFrame';
import { UNIT_MODEL_CLIPS, UNIT_MODEL_DIR, unitModelRole } from '../../../../data/units/appearance/unitModels';
import { mergeUnit } from './UnitMerge';
import { applyUnitShading } from './UnitMaterial';
import type { UnitModelSource, UnitPrototype } from './UnitModelSource';

interface SourceLook {
    map: Texture | null;
    alphaTest: number;
    side: Side;
}

type StoreEntry =
    | { readonly state: 'loading' }
    | { readonly state: 'failed' }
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
    private readonly loader = new GLTFLoader();
    private readonly gradient = createToonGradient();
    private readonly entries = new Map<string, StoreEntry>();
    private failedCount = 0;

    constructor(uploadTexture: (texture: Texture) => void) {
        this.uploadTexture = uploadTexture;
    }

    public get failed(): number {
        return this.failedCount;
    }

    public get(file: string): UnitPrototype | null {
        const entry = this.entries.get(file);
        if (entry) return entry.state === 'ready' ? entry.prototype : null;
        this.entries.set(file, { state: 'loading' });
        void this.load(file);
        return null;
    }

    private async load(file: string): Promise<void> {
        try {
            if (!file) {
                this.fail(file, 'empty file name');
                return;
            }
            const url = `${import.meta.env.BASE_URL}${UNIT_MODEL_DIR}${file}`;
            const gltf = await this.loader.loadAsync(url);
            const root = cloneSkinned(gltf.scene);
            const look = readSourceLook(root);
            const merged = mergeUnit(root, null);
            if (!merged) {
                this.fail(file, 'no skinned mesh to merge');
                return;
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

            // 型錄裡沒有這個檔就不知道播哪些 clip：算失敗，不交出一個沒有動作的原型
            const role = unitModelRole(file);
            if (!role) {
                this.fail(file, 'not in the unit model catalog');
                return;
            }
            const clips: Partial<Record<UnitAnimName, AnimationClip>> = {};
            for (const [anim, name] of Object.entries(UNIT_MODEL_CLIPS[role]) as [UnitAnimName, string | undefined][]) {
                if (!name) continue;
                const clip = AnimationClip.findByName(gltf.animations, name);
                if (clip) clips[anim] = clip;
            }

            if (look.map) this.uploadTexture(look.map);

            const prototype: UnitPrototype = {
                root: merged.root,
                clips,
                material,
                kept: merged.kept,
                triangles: merged.triangles,
            };
            this.entries.set(file, { state: 'ready', prototype });
        } catch (error) {
            this.fail(file, error);
        }
    }

    /** 每個檔最多記一次；留一行警告（載入路徑，不在渲染迴圈裡），探針的 failed 會不是 0 */
    private fail(file: string, reason: unknown): void {
        if (this.entries.get(file)?.state === 'failed') return;
        this.entries.set(file, { state: 'failed' });
        this.failedCount++;
        console.warn(`[UnitModelStore] ${file || '(none)'}: ${reason instanceof Error ? reason.message : String(reason)}`);
    }
}
