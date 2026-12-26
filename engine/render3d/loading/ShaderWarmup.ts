// ╔══════════════════════════════════════════════════════════╗
// ║  ShaderWarmup — 開門前著色器暖機（ADR 0041 第 7 條，L2）   ║
// ║  職責：在世界閘門開門前把戰鬥中會用到的全部 WebGL program  ║
// ║        編譯完：地塊三材質與實例陰影、每個已載單位原型的不  ║
// ║        透明與透明（出生／屍體淡出）卡通材質與骨架陰影、    ║
// ║        單位剪影（UnitXray）、主角輪廓（UnitOutline，§15）、 ║
// ║        單位合批（UnitBatches）、衝刺拖曳光（UnitTrail）、  ║
// ║        畫家橋各種混合、寫深度與 GPU 鋪設（BridgeLayer）、障礙物真模 ║
// ║        型（ObstacleLayer，開關開著才有）、對位標記球、即時 ║
// ║        奧義（LiveUlts，編譯在它的 preload，這裡只先畫過）  ║
// ║        以及後製合成鏈（泛光與色調映射）。                  ║
// ║  [ARCH] 正式場景的 G2 背景一起編譯；G3 點光數在開門前固定。║
// ║  上游：Render3D.preload() 呼叫兩次：第一隻單位到時、全部  ║
// ║        好時（ADR 0067 第 6 條）。                          ║
// ║  [ARCH] 異步編譯期（compileAsync）把暫時群組以 targetScene ║
// ║  方式編譯而不掛進正式場景，避免與 rAF 繪製互搶；編譯完成後 ║
// ║  在同一個同步回合內把暫時群組掛在畫面外（WARMUP_OFFSCREEN_Y║
// ║  、frustumCulled = false）跑一次陰影＋後製提交，結束立刻   ║
// ║  卸下並釋放暫時幾何、骨架與 1×1 DataTexture；暖機材質保留  ║
// ║  至回傳的 dispose()（Render3D.dispose 時呼叫），避免 three ║
// ║  因 usedTimes 歸零立刻刪掉剛編好的 WebGLProgram。          ║
// ║  [ARCH] 編好不等於準備好：每種實際會用的輸出狀態（緩衝接   ║
// ║  幾張附件）都要真的畫過一次（ADR 0067）。                  ║
// ╚══════════════════════════════════════════════════════════╝

import {
    DataTexture,
    Group,
    type InstancedMesh,
    Mesh,
    type MeshBasicMaterial,
    type MeshToonMaterial,
    type Object3D,
    type OrthographicCamera,
    type Scene,
    type SkinnedMesh,
    type SphereGeometry,
} from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { Backend } from '../backend/Backend';
import type { LiveUlts } from '../fx/LiveUlts';
import type { BridgeLayer } from '../bridge/BridgeLayer';
import type { SceneLighting } from '../lighting/SceneLighting';
import type { TerrainMesh } from '../scene/terrain/TerrainMesh';
import type { UnitBatches } from '../scene/units/UnitBatches';
import { cloneUnitMaterial } from '../scene/units/UnitMaterial';
import type { UnitPrototype } from '../scene/units/UnitModelSource';
import { UnitOutline } from '../scene/units/UnitOutline';
import type { UnitTrail } from '../scene/units/UnitTrail';
import { addXrayMeshes, createXrayMaterial } from '../scene/units/UnitXray';
import { WorldSpace } from '../WorldSpace';

/** 暫時暖機物件藏在畫面外的 Y 座標（場景單位；frustumCulled = false 仍會走完整編譯與繪製路徑） */
const WARMUP_OFFSCREEN_Y = -10000;
/** 透明單位變體測試用的不透明度（< 1 觸發 transparent 著色器變體） */
const WARMUP_TRANSPARENT_ALPHA = 0.5;
/** 暖機剪影材質的佔位色（各陣營色共用同一支著色器 program） */
const WARMUP_XRAY_COLOR = '#ffffff';
/** 暖機未曾繪製過主畫面時的預設相機參數 */
const WARMUP_CAMERA_SIZE = 1;
const WARMUP_LIGHT_MIN_RADIUS = 1;
/** 暖機提交幾次：見 warmupShaders 第 2 步的註解（陰影 depth 的燈數變體要第二次才編到） */
const WARMUP_RENDER_PASSES = 2;

export interface ShaderWarmupInputs {
    readonly scene: Scene;
    readonly camera: OrthographicCamera;
    readonly backend: Backend;
    readonly lighting: SceneLighting;
    readonly terrain: TerrainMesh;
    readonly bridge: BridgeLayer;
    readonly trails: UnitTrail;
    readonly unitBatches: UnitBatches;
    readonly prototypes: readonly UnitPrototype[];
    readonly markerGeometry: SphereGeometry;
    readonly markerMaterial: MeshBasicMaterial;
    /** 相機已經照這一場擺好（draw 同步過）；還沒就先擺一個最小的 */
    readonly cameraPlaced: boolean;
    readonly liveUlts: LiveUlts;
    /** 障礙物真模型的暖機實例（ObstacleLayer.createWarmupMesh；沒開就是 null），用完在這裡 dispose */
    readonly obstacleWarmup: InstancedMesh | null;
}

function attachUnitVariant(
    proto: UnitPrototype,
    transparent: boolean,
    parent: Group,
    disposableMaterials: MeshToonMaterial[],
    clonedBodies: Object3D[],
): { body: Object3D; material: MeshToonMaterial } {
    const body = cloneSkinned(proto.root);
    const material = cloneUnitMaterial(proto.material);
    if (transparent) {
        material.transparent = true;
        material.opacity = WARMUP_TRANSPARENT_ALPHA;
    }
    body.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        if (mesh.material === proto.material) mesh.material = material;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
    });
    parent.add(body);
    disposableMaterials.push(material);
    clonedBodies.push(body);
    return { body, material };
}

function disposeSkeletons(root: Object3D): void {
    root.traverse((o) => {
        const skinned = o as SkinnedMesh;
        if (skinned.isSkinnedMesh) skinned.skeleton.dispose();
    });
}

/** 什麼都還沒下載時就能先編的：場景自己的材質（天空、地塊、命中粒子）。最久的一支約 1 秒，和奧義一起編才不會排在後面 */
export async function compileSceneShaders({ backend, scene, camera, terrain }: Pick<ShaderWarmupInputs, 'backend' | 'scene' | 'camera' | 'terrain'>): Promise<void> {
    const restore = terrain.prepareWarmup();
    try {
        await backend.compileAsync(scene, camera);
    } finally {
        restore();
    }
}

/** 預編譯戰鬥中會用到的全部著色器 program；回傳釋放保留材質的函式（於 Render3D.dispose 呼叫） */
export async function warmupShaders(inputs: ShaderWarmupInputs): Promise<() => void> {
    const { scene, camera, backend, lighting, terrain, bridge, trails, unitBatches, prototypes, markerGeometry, markerMaterial, cameraPlaced, liveUlts, obstacleWarmup } = inputs;

    const warmupGroup = new Group();
    warmupGroup.position.set(0, WARMUP_OFFSCREEN_Y, 0);

    const dummyTex = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    dummyTex.needsUpdate = true;

    const unitMaterials: MeshToonMaterial[] = [];
    const clonedBodies: Object3D[] = [];
    const xrayMaterial = createXrayMaterial(WARMUP_XRAY_COLOR);
    const outlines = new UnitOutline();
    const bridgeWarmup = bridge.createWarmup(dummyTex);
    let succeeded = false;

    try {
        for (const proto of prototypes) {
            const opaque = attachUnitVariant(proto, false, warmupGroup, unitMaterials, clonedBodies);
            attachUnitVariant(proto, true, warmupGroup, unitMaterials, clonedBodies);
            const xrayMeshes = addXrayMeshes(opaque.body, opaque.material, xrayMaterial, warmupGroup);
            outlines.addWarmupMeshes(opaque.body, opaque.material, proto.material, warmupGroup);
            // 戰鬥中不透明的單位走合批（UnitBatches 持有材質）
            for (const mesh of unitBatches.warmupMeshes(proto)) warmupGroup.add(mesh);
            for (const mesh of xrayMeshes) {
                mesh.visible = true;
                mesh.frustumCulled = false;
            }
        }

        warmupGroup.add(trails.createWarmupMesh());
        warmupGroup.add(bridgeWarmup.group);
        if (obstacleWarmup) warmupGroup.add(obstacleWarmup);

        const markerMesh = new Mesh(markerGeometry, markerMaterial);
        markerMesh.frustumCulled = false;
        warmupGroup.add(markerMesh);

        if (!cameraPlaced) {
            WorldSpace.placeCamera(camera, 0, 0, WARMUP_CAMERA_SIZE, WARMUP_CAMERA_SIZE, WARMUP_CAMERA_SIZE);
        }

        // 1. 平行編譯暫時群組（以 targetScene＝scene 的燈光與霧狀態）與場景中的地塊材質
        const restoreTerrainCompile = terrain.prepareWarmup();
        try {
            await Promise.all([backend.compileAsync(scene, camera, warmupGroup), backend.compileAsync(scene, camera)]);
        } finally {
            restoreTerrainCompile();
        }

        // 2. 同一個同步回合內跑一次陰影＋後製提交，編齊陰影深度著色器（InstancedMesh／SkinnedMesh）與後製泛光／色調映射
        const restoreTerrainRender = terrain.prepareWarmup();
        const restoreUlts = liveUlts.prepareWarmup();
        lighting.fitTo(terrain.center, Math.max(WARMUP_LIGHT_MIN_RADIUS, terrain.radius));
        scene.add(warmupGroup);
        try {
            // 提交兩次：three 每次 render 先畫陰影圖、後設定燈光狀態，第一次的陰影 depth 材質是以「0 盞燈」編的；
            // 戰鬥中每一幀用的是帶燈的那個變體（three 的 depth 材質把燈數算進快取鍵），第二次才編得到
            for (let pass = 0; pass < WARMUP_RENDER_PASSES; pass++) {
                backend.requestShadowUpdate(lighting.sun);
                backend.warmupRender(scene, camera);
            }
        } finally {
            scene.remove(warmupGroup);
            restoreUlts();
            restoreTerrainRender();
        }
        succeeded = true;
    } finally {
        warmupGroup.clear();
        obstacleWarmup?.dispose();
        unitBatches.endWarmup();
        outlines.disposeGeometries();
        bridgeWarmup.disposeGeometry();
        for (const body of clonedBodies) disposeSkeletons(body);
        dummyTex.dispose();
        if (!succeeded) {
            bridgeWarmup.disposeMaterials();
            xrayMaterial.dispose();
            outlines.disposeMaterials();
            for (const mat of unitMaterials) mat.dispose();
        }
    }

    let disposed = false;
    return () => {
        if (disposed) return;
        disposed = true;
        bridgeWarmup.disposeMaterials();
        xrayMaterial.dispose();
        outlines.disposeMaterials();
        for (const mat of unitMaterials) mat.dispose();
    };
}
