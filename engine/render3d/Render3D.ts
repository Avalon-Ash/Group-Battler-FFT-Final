// ╔══════════════════════════════════════════════════════════╗
// ║  Render3D — 渲染器的根（ADR 0037、0038、0041）             ║
// ║  職責：持有 GL 畫布、後端、記憶體帳本與載入排程器、場景、  ║
// ║        相機、光、地塊、單位；每幀依序建這一幀的資料 → 擺相 ║
// ║        機 → 畫 3D 場景 → 把主畫布清成透明、畫疊層與 HUD。  ║
// ║  上游：engine/renderer.ts（Facade）每幀呼叫 draw；         ║
// ║        由 Render3DGate 延後載入，three.js 不進進入點。     ║
// ║  [ARCH] 只讀不寫：模擬狀態、GameRenderer 持有的表現層系統  ║
// ║  （camera、grid、tactical…）都只讀；它們的 update 仍由     ║
// ║  Facade 呼叫，這裡只換「畫」。                             ║
// ║  [ARCH] 這一幀的資料（UnitFrame、RenderList）與疊層來自    ║
// ║  RenderPipeline.prepareWorld／drawOverlays，不另寫一份。   ║
// ║  [ARCH] 座標只經 WorldSpace（RenderSpec §15）。GL 緩衝的   ║
// ║  寬高＝主畫布的 width／height × worldScale（各自取整），   ║
// ║  CSS 尺寸抄主畫布的 style；相機與疊層讀同一次              ║
// ║  CameraSystem.getViewCenter。worldScale 一般是 1；受限     ║
// ║  裝置（觸控）上世界的 DPR 壓在 R3D_RESOLUTION 的上限，     ║
// ║  緩衝比主畫布小、由瀏覽器放大，相機照邏輯尺寸擺所以對位    ║
// ║  不變（runtime-smoke 另開一頁觸控的驗）；算出 sourceScale  ║
// ║  時同步交給 vfxPartStore.setBakeScale，讓零件圖直接以目標  ║
// ║  倍率烘焙，不存原尺寸再縮圖。                              ║
// ║  [ARCH] 載入與記憶體治理（ADR 0041）：持有 LoadLedger 與   ║
// ║  LoadScheduler；把 BridgeTextures 與 vfxPartStore 接上帳本 ║
// ║  並依序登記淘汰函式（先清橋貼圖再清零件），經              ║
// ║  vfxPartStore.onRelease 讓橋隨來源釋放立刻丟貼圖；         ║
// ║  UnitModelStore 圖集記進同一本帳、上傳完關閉 ImageBitmap， ║
// ║  context 還原時經 invalidateAtlases 只重抓場上所需圖集；   ║
// ║  preload() 預載必備清單（unitModelManifest）經             ║
// ║  settleWithTimeout 等完或逾時，做 ShaderWarmup、           ║
// ║  CanvasWarmup，等顯示卡做完才開門（ADR 0067；開門前 draw   ║
// ║  只同步資料、不畫），供                                    ║
// ║  load() 與探針回報；監聽 pagehide（persisted＝false 時先停 ║
// ║  畫再 dispose 全部 GL 資源與丟棄 context、並經             ║
// ║  CanvasUtils.releaseAllCanvases 歸零全部 2D 畫布）。       ║
// ║  [ARCH] G1 配件與紋路跟隨地塊，在 WorldGate 一起暖機。   ║
// ║  [ARCH] G2 全螢幕背景在不透明物之後畫，隨場景暖機。     ║
// ║  [ARCH] G3 畫家橋候選更新場景內固定點光；換地圖清空。    ║
// ║  [ARCH] 接著畫地塊（讀 pipeline.worldOps 的 TERRAIN op）、║
// ║  單位（UNIT／CORPSE op，UnitLayer＋UnitModelStore＋衝刺    ║
// ║  拖曳光 UnitTrail）、畫家橋（ADR 0039：BridgeCapture 把    ║
// ║  特效、格線標示、棋座、核心、狀態外觀、障礙物記成紀錄，    ║
// ║  BridgeLayer 沿用沒變的紀錄，鋪設由 GPU 展開）。橋的來源圖只在第一次    ║
// ║  用到時、包在載入窗裡上傳。                                ║
// ║  [ARCH] 單位的頭肩淡出範圍（RevealZones）由 UnitLayer.sync    ║
// ║  每幀填、BridgeLayer 的著色器讀；探針 setRevealVisible 只給    ║
// ║  量測工具用（關＝這一幀不收範圍）。                           ║
// ║  [ARCH] 主角輪廓群組掛進 GL 場景，在剪影後畫（§15）。      ║
// ║  有輪廓時每幀傳入畫布 CSS 寬高，粗細和緩衝大小無關。         ║
// ║  [ARCH] 外觀（背景、霧、光、曝光、地塊配色）只由 BiomeLook  ║
// ║  照 engine.currentScene.textureType 套用。                 ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Group, Mesh, MeshBasicMaterial, OrthographicCamera, Scene, SphereGeometry, Vector3, type InstancedMesh, type Texture } from 'three';
import { RENDER_QUALITY } from '../../constants';
import { R3D_FAILURE, overridingOption, type DisplayOptionValues } from '../../constants/displayOptions';
import { getDisplayOptions, onDisplayOptionsChange } from '../settings/DisplayOptions';
import { R3D_ATMOSPHERE, R3D_BIOMES, R3D_BRIDGE, R3D_GRADE, R3D_SKY, R3D_LOAD, R3D_MARKER, R3D_POST_PROPOSALS, R3D_RESOLUTION, R3D_STATS, R3D_TILE } from '../../constants/render3d';
import { unitModelManifest } from '../../data/units/appearance/unitModels';
import type { Hex } from '../../types';
import { LiveUlts } from './fx/LiveUlts';
import { ImpactFx } from './fx/ImpactFx';
import type { Agent, GameEngine } from '../game';
import { createRawCanvas, releaseAllCanvases } from '../graphics/CanvasUtils';
import type { Camera, GameRenderer } from '../renderer';
import { BridgeCapture } from '../renderers/bridge/BridgeCapture';
import { BridgeFrame } from '../renderers/bridge/BridgeFrame';
import { readHazardDirectMode, type HazardCheckStats, type HazardDirectModeKind } from '../renderers/bridge/HazardEmit';
import type { RenderPipeline } from '../renderers/RenderPipeline';
import { getRenderDpr, isMemoryConstrainedDevice } from '../renderers/RenderQuality';
import { RenderStats } from '../renderers/RenderStats';
import { GROUND_DECOR_NAME } from './scene/terrain/GroundDecor';
import { obstacleSpriteStore } from '../renderers/grid/ObstacleSpriteStore';
import { PART_LEDGER_OWNER, vfxPartStore } from '../renderers/vfxparts/VFXPartStore';
import { createBackend, type Backend, type FrameInfo } from './backend/Backend';
import { readBackendKnobs } from './backend/BackendKnobs';
import { installUploadCounter, type UploadCounter, type UploadCounts } from './backend/UploadCounter';
import type { BridgeAreaReport } from './bridge/BridgeAreaProbe';
import { BridgeReuse } from '../renderers/bridge/BridgeReuse';
import { BridgeLayer, type BridgeLayerInfo } from './bridge/BridgeLayer';
import { BRIDGE_LEDGER_OWNER, BridgeTextures, type BridgeTextureStats } from './bridge/BridgeTextures';
import { BiomeLook } from './lighting/BiomeLook';
import { createEventLights } from './lighting/EventLights';
import { readLightMood } from './lighting/LightMood';
import { createAmbientFall } from './scene/AmbientFall';
import { setDirectorFraming } from '../presentation/DirectorShot';
import { SceneLighting } from './lighting/SceneLighting';
import { StaticShadows } from './lighting/StaticShadows';
import { LoadLedger, type LedgerStats } from './loading/LoadLedger';
import { LoadScheduler } from './loading/LoadScheduler';
import { warmupCanvas2D } from './loading/CanvasWarmup';
import { compileSceneShaders, warmupShaders } from './loading/ShaderWarmup';
import { settleWithTimeout, type WorldGateReport } from './loading/WorldGate';
import { createBackdrop3D } from './scene/Backdrop3D';
import { ObstacleLayer } from './scene/obstacles/ObstacleLayer';
import { SetDress } from './scene/setdress/SetDress';
import { TerrainTextures } from './scene/terrain/TerrainTextures';
import { TerrainMesh } from './scene/terrain/TerrainMesh';
import { RevealZones, type RevealInput } from './scene/units/RevealZones';
import { UnitBatches } from './scene/units/UnitBatches';
import { UnitLayer, type UnitLayerInfo } from './scene/units/UnitLayer';
import { setUnitExposure, unitShading } from './scene/units/UnitMaterial';
import { UnitModelStore } from './scene/units/UnitModelStore';
import { UnitTrail } from './scene/units/UnitTrail';
import { HeadMarks } from './scene/units/HeadMarks';
import { WorldSpace } from './WorldSpace';

/** 對位標記的位置：投影後的世界座標（px、py）與高度（世界像素） */
interface MarkerPoint {
    px: number;
    py: number;
    h: number;
}

/** window.__R3D__：量測與驗證工具讀的探針（tools/ui-e2e/runtime-smoke、ios-sim） */
interface Render3DProbe {
    /** 'active <後端與顯示卡字串>' */
    readonly state: string;
    /** GL 已經畫了幾幀 */
    readonly frames: number;
    info(): FrameInfo & {
        bufferW: number;
        bufferH: number;
        /** GL 緩衝相對主畫布的比例（1＝同尺寸；受限裝置上小於 1） */
        worldScale: number;
        cssW: number;
        cssH: number;
        hdr: boolean;
        /** 多重取樣樣本數 */
        msaa: number;
        /** 後製有沒有泛光 */
        bloom: boolean;
        /** 現在生效的受限裝置世界 DPR 上限（預設 R3D_RESOLUTION；量測可覆寫） */
        worldMaxDpr: number;
        contextLost: number;
        contextRestored: number;
        uploads: UploadCounts;
        /** 目前套用的地形與外觀內插進度（1＝已經是那個地形的樣子） */
        biome: string;
        lookBlend: number;
        /** 這一幀畫了幾根地塊柱 */
        tiles: number;
        /** 焦痕：塊數、最熱的熱度、最大半徑（場景單位）；?light=low 才有，沒開是 null */
        scorch: { count: number; maxHeat: number; maxRadius: number } | null;
        /** 這一幀的單位場景層統計與模型載入失敗檔數 */
        units: UnitLayerInfo & { batched: number; failed: number };
        /** 畫家橋：這一幀的四邊形與段數、記不下來的次數、貼圖快取（uploads＝miss 次數） */
        bridge: BridgeLayerInfo & BridgeTextureStats;
        /** 危害區直出的模式（HazardDirectMode）與檢查模式的累計比對結果 */
        hazardDirect: { mode: HazardDirectModeKind; check: HazardCheckStats };
    };
    /** 載入閘門的報告（ADR 0041，L2）；閘門還沒開始等是 null */
    load(): WorldGateReport | null;
    /** 開門後才編的 program：名字，以及和開門時最像的那支差在哪幾個編譯鍵欄位（r3d:load-check 紅時印出；閘門還沒開是空的） */
    lateProgramNames(): string[];
    /** 記憶體帳本的現況（ADR 0041；量測工具 r3d-load-check 的換場情況讀） */
    ledger(): LedgerStats;
    /** 每幀各段的平均耗時（毫秒；resetTiming 之後累計）：記錄端 capture、橋同步、three 提交 */
    timing(): { frames: number; captureMs: number; bridgeSyncMs: number; renderMs: number };
    resetTiming(): void;
    /** 危害區的記法（HazardDirectMode）；驗層序的工具在同一個畫面上交替開關直出用 */
    setHazardDirect(mode: HazardDirectModeKind): void;
    /** 場景相機把世界點投到主畫布的哪裡（邏輯像素）；驗 K2 用 */
    project(px: number, py: number, h: number): { x: number; y: number; depth: number };
    /** 這一幀場景裡每隻單位的腳底投到主畫布的位置（邏輯像素） */
    unitPoints(): { id: string; x: number; y: number }[];
    /** 在這些世界點放洋紅小球（不做深度測試）；傳空陣列清掉 */
    setMarkers(points: MarkerPoint[]): void;
    /** 畫家橋那一層畫不畫（只看地塊與單位的檢查用；預設畫） */
    setBridgeVisible(visible: boolean): void;
    /** 地表小物件畫不畫（量測用：r3d:shots 量影子穩定度時先藏起來；地圖重建後恢復顯示） */
    setDecorVisible(visible: boolean): void;
    /** 單柱影緣探針：固定地形，暫停裂光與地面小物，參考張只關主光投影。 */
    setShadowEdgeProbe(mode: 'shadow' | 'reference' | 'off'): void;
    /** 整層畫不畫（r3d:fidelity 用它確認障礙物與單位真的在畫面裡）；預設都畫 */
    setLayerVisible(layer: 'obstacles' | 'units' | 'bridge' | 'ults' | 'impact', visible: boolean): void;
    /** 畫家橋整個跑不跑：關＝跳過記錄端 capture、橋的 sync 與提交（和 setBridgeVisible 不同，那個記錄照跑）；量測關橋上限用，預設開 */
    setBridgeEnabled(enabled: boolean): void;
    /** 3D 場景緩衝的寬高再乘這個倍率（量測像素量 vs 繪製成本用，預設 1）；只動緩衝，不動特效密度、零件尺寸級、橋的四邊形或畫質階層 */
    setBufferScale(scale: number): void;
    /** 量測用：覆寫受限裝置的世界 DPR 上限（ `?bench=knobs`；sourceScale 跟著變） */
    setWorldMaxDpr(dpr: number): void;
    /**
     * 帶裁切的橋四邊形收縮到裁切區域外框（BridgeCrop）開不開，以及外擴多少個緩衝像素（預設 R3D_BRIDGE.CROP_MARGIN_BUFFER_PX，
     * 可以給負值驗證「裁小了逐像素比對會紅」）；驗畫面不變與量測前後對照用，預設開。
     */
    setBridgeCrop(enabled: boolean, marginBufferPx?: number): void;
    /** 這一幀橋每一段的光柵化面積表（BridgeAreaProbe；動態載入，不進入口 bundle）：before、after、visible、drawn */
    bridgeAreas(): Promise<BridgeAreaReport>;
    /** 被擋住的單位的剪影畫不畫（檢查拍開與關的同一幀用；預設畫） */
    setXrayVisible(visible: boolean): void;
    /** 障礙物擋住單位頭肩時局部淡出（RevealZones）開不開（檢查拍開與關的同一幀用；預設開） */
    setRevealVisible(visible: boolean): void;
    /** 事件光每個槽這一幀的強度與位置（場景單位）；null＝事件光關閉（?evlights=0） */
    eventLights(): { intensity: number; x: number; y: number; z: number }[] | null;
    /** 執行時改單位直接光的照度上限（R3D_UNIT.DIRECT_LIGHT_CAP；檢查在同一個凍結幀拍有上限與沒上限用） */
    setUnitLightCap(cap: number): void;
    simulateLoss(): boolean;
}

/** 量測用：late 的編譯鍵和 keys 裡最像的那支（逗號分欄、欄位最少不同）差在哪些欄（「第幾欄：開門時→之後」） */
function closestKeyDiff(late: string, keys: readonly string[]): string {
    const a = late.split(',');
    let best: string[] | null = null;
    let bestDiff = Infinity;
    for (const key of keys) {
        const b = key.split(',');
        if (b.length !== a.length) continue;
        const diff = a.reduce((n, v, i) => n + (v === b[i] ? 0 : 1), 0);
        if (diff < bestDiff) { bestDiff = diff; best = b; }
    }
    if (!best) return 'no same-length key at open';
    const open = best;
    return a.flatMap((v, i) => (v === open[i] ? [] : [`#${i}: ${open[i]} -> ${v}`])).join('; ');
}

/** 包圍盒的角數（移軸清楚帶量島的上下緣：三個軸各取兩端） */
const BOX_CORNERS = 2 * 2 * 2;

export class Render3D {
    private readonly canvas: HTMLCanvasElement;
    private readonly backend: Backend;
    private readonly uploads: UploadCounter;
    private readonly ledger = new LoadLedger(isMemoryConstrainedDevice() ? R3D_LOAD.PEAK_BYTES : R3D_LOAD.PEAK_BYTES_DESKTOP);
    /** 開門那一刻已編好的 program（找晚編的那一支用） */
    private programIdsAtOpen: Set<number> | null = null;
    private programKeysAtOpen: string[] = [];
    private readonly scheduler = new LoadScheduler({ maxFetch: isMemoryConstrainedDevice() ? R3D_LOAD.MAX_FETCH : R3D_LOAD.MAX_FETCH_DESKTOP, ledger: this.ledger });
    private readonly unbindPartRelease: () => void;
    private readonly unbindDisplayOptions: () => void;
    private readonly scene = new Scene();
    private readonly camera = new OrthographicCamera();
    private readonly lighting = new SceneLighting();
    private readonly staticShadows = new StaticShadows(this.lighting.sun);
    /** 不動的投影物（每幀重填，不重配） */
    private readonly casters: InstancedMesh[] = [];
    private readonly terrain = new TerrainMesh(typeof location === 'undefined' ? '' : location.search, {
        frames: obstacleSpriteStore,
        textureOf: (image) => this.bridgeTextures.get(image),
    }, this.ledger);
    private readonly obstacleModels = new ObstacleLayer(typeof location === 'undefined' ? '' : location.search, this.ledger);
    private readonly setDress = new SetDress(typeof location === 'undefined' ? '' : location.search);
    private readonly unitModels: UnitModelStore;
    private readonly units: UnitLayer;
    private readonly unitBatches = new UnitBatches();
    private readonly trails = new UnitTrail();
    private readonly headMarks: HeadMarks;
    private readonly liveUlts: LiveUlts;
    private readonly impactFx: ImpactFx;
    private readonly mist = new Color();
    private readonly mistHaze = new Color();
    private readonly mistDeep = new Color();
    private readonly bridgeCapture: BridgeCapture;
    /** 要不要量每幀各段耗時：預設關（正式版不多叫 performance.now），resetTiming（量測開始）時才開 */
    private timingEnabled = false;
    private readonly timingSum = { frames: 0, captureMs: 0, bridgeSyncMs: 0, renderMs: 0 };
    private readonly bridgeFrame = new BridgeFrame();
    private readonly bridgeReuse = new BridgeReuse();
    private bridgeLayout: GameEngine['mapConfig']['layout'] = 'FLAT';
    private readonly bridgeTextures: BridgeTextures;
    private readonly terrainTextures: TerrainTextures;
    private readonly bridge: BridgeLayer;
    /** 單位的頭肩淡出範圍：UnitLayer.sync 每幀填，BridgeLayer 的著色器讀；開關只給量測工具用 */
    private readonly reveal = new RevealZones();
    private revealEnabled = true;
    /** 畫家橋整個跑不跑（記錄端、sync、提交）；只給量測用，預設跑 */
    private bridgeEnabled = true;
    /** 帶裁切的橋四邊形收縮到裁切區域外框：開不開、外擴幾個緩衝像素（量測探針可改，預設開、R3D_BRIDGE.CROP_MARGIN_BUFFER_PX） */
    private bridgeCrop = true;
    private bridgeCropMarginBufferPx: number = R3D_BRIDGE.CROP_MARGIN_BUFFER_PX;
    /** 這一幀橋的收縮外擴（2D 世界 px；不論開不開都照目前的鏡頭與緩衝算，量測探針用它建模） */
    private bridgeCropMarginPx = 0;
    private readonly revealInput: RevealInput = { zones: this.reveal, centerX: 0, centerY: 0 };
    private readonly biomeLook: BiomeLook;
    private readonly backdrop: ReturnType<typeof createBackdrop3D>;
    private readonly eventLights: ReturnType<typeof createEventLights>;
    /** 空中飄落（畫面選項 ambientFall 關著時是 null） */
    private readonly ambientFall: ReturnType<typeof createAmbientFall> | null;
    private lightMap: GameEngine['map'] | null = null;
    private lightMapGeneration = -1;
    /** 上一幀的真實時間（秒）；外觀內插用 */
    private lastRealTime: number | null = null;
    /** 主畫布拿到正式尺寸（useGameLoop 設的 style）之後同步過一次；之前是瀏覽器預設的 300×150 */
    private sized = false;
    private onSized: (() => void) | null = null;
    private lastBattleTime: number | null = null;
    private readonly markers = new Group();
    private readonly markerGeometry = new SphereGeometry(WorldSpace.groundLength(R3D_MARKER.RADIUS_PX));
    private readonly markerMaterial = new MeshBasicMaterial({ color: R3D_MARKER.COLOR, depthTest: false, fog: false, transparent: true });

    private frames = 0;
    private lastInfo: FrameInfo = { calls: 0, triangles: 0 };
    private bufferW = 0;
    private bufferH = 0;
    private logicalW = 0;
    private logicalH = 0;
    /** 受限裝置（觸控）：世界的 DPR 有自己的上限 */
    private readonly constrained = isMemoryConstrainedDevice();
    private worldScale = 1;
    /** 移軸景深（畫面選項 tiltShift）：每幀把清楚帶對到島 */
    private tiltShift = false;
    private readonly tiltCorner = new Vector3();
    /** 量測用的緩衝倍率（?bench=pixels 經探針設定；預設 1）。只乘在 GL 緩衝的寬高上，sourceScale 與品質階層都不讀它 */
    private bufferScale = 1;
    /** 受限裝置的世界 DPR 上限；量測探針可覆寫 */
    private worldMaxDpr: number = R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED;
    /** 世界的 DPR ÷ 零件圖烘焙用的 DPR（裝置的 DPR，上限 RENDER_QUALITY.MAX_DPR，不含品質降階）：畫家橋的大張來源圖照這個比例縮 */
    private sourceScale = 1;
    private readonly viewCenter = { x: 0, y: 0 };
    private readonly scratch = new Vector3();
    /** 在載入窗內上傳（UploadCounter 記成載入，不算穩態） */
    private uploadInLoadWindow(texture: Texture): void {
        this.uploads.beginLoad();
        try {
            this.backend.uploadTexture(texture);
        } finally {
            this.uploads.endLoad();
        }
    }

    /** 世界閘門狀態（ADR 0041 第 7 條，L2）：preload() 啟動一次、同一頁共等同一個 Promise */
    private preloadPromise: Promise<WorldGateReport> | null = null;
    private gateStartMs: number | null = null;
    private gateRequired = 0;
    private gateOpen = false;
    private requiredUploadsAfterOpen = 0;
    private gateOpenSnapshot: Omit<WorldGateReport, 'state' | 'programsNow' | 'requiredUploadsAfterOpen'> | null = null;
    private disposeWarmupMaterials: (() => void) | null = null;
    private disposed = false;
    private readonly handlePageHide = (e: PageTransitionEvent): void => {
        if (e.persisted) return;
        this.dispose();
        releaseAllCanvases();
    };

    /** context 遺失後等還原的計時器（R3D_FAILURE.RESTORE_WAIT_MS） */
    private lossTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly handleContextLost = (): void => {
        if (this.lossTimer !== null || !this.onContextGiveUp) return;
        const giveUp = this.onContextGiveUp;
        this.lossTimer = setTimeout(() => {
            this.lossTimer = null;
            if (!this.disposed) giveUp();
        }, R3D_FAILURE.RESTORE_WAIT_MS);
    };
    private readonly handleContextRestored = (): void => {
        if (this.lossTimer !== null) clearTimeout(this.lossTimer);
        this.lossTimer = null;
    };
    /** context 遺失了、還在等還原 */
    public get awaitingContext(): boolean {
        return this.lossTimer !== null;
    }

    /**
     * @param onContextGiveUp context 遺失後 R3D_FAILURE.RESTORE_WAIT_MS 內沒還原時呼叫（Render3DGate 重載或顯示失敗畫面）
     * @throws 建不起來時；Render3DGate 接住
     */
    constructor(private readonly onContextGiveUp: (() => void) | null = null) {
        this.uploads = installUploadCounter();
        this.canvas = createRawCanvas();
        this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
        this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
        // 不定位：宿主和主畫布在同一個 grid 格，主畫布有定位，所以這張畫在它下面（components/GameCanvas）
        this.canvas.style.display = 'block';
        this.backend = createBackend(this.canvas, () => {
            this.uploads.noteRestore();
            this.bridgeTextures.invalidate();
            this.bridge.invalidate();
            this.staticShadows.invalidate();
            this.unitModels.invalidateAtlases();
            const cover = this.terrain.coverTexture();
            if (cover) this.backend.uploadTexture(cover);
            const leaves = this.obstacleModels.leafTexture();
            if (leaves) this.backend.uploadTexture(leaves);
            this.terrainTextures.reupload((t) => this.backend.uploadTexture(t));
        }, readBackendKnobs());
        const uploadInLoadWindow = (texture: Texture): void => this.uploadInLoadWindow(texture);
        const uploadUnitAtlas = (texture: Texture): void => {
            if (this.gateOpen) this.requiredUploadsAfterOpen++;
            uploadInLoadWindow(texture);
        };
        const uploadRestoredUnitAtlas = (texture: Texture): void => {
            this.uploads.noteRestore();
            this.backend.uploadTexture(texture);
        };
        this.unitModels = new UnitModelStore(uploadUnitAtlas, this.scheduler, this.ledger, uploadRestoredUnitAtlas);
        this.units = new UnitLayer(this.unitModels);
        this.bridgeTextures = new BridgeTextures(uploadInLoadWindow, () => this.sourceScale, undefined, this.ledger);
        this.terrainTextures = new TerrainTextures(uploadInLoadWindow, import.meta.env.BASE_URL, this.ledger);
        this.terrain.attachTextures(this.terrainTextures);
        vfxPartStore.setLedger(this.ledger);
        this.ledger.registerEvictor(BRIDGE_LEDGER_OWNER, (need) => this.bridgeTextures.evictBytes(need));
        this.ledger.registerEvictor(PART_LEDGER_OWNER, (need) => vfxPartStore.evictBytes(need));
        // 橋在 capture 記下來源圖、sync 才上傳、render 才畫：這之間淘汰的零件圖到 render 之後才歸零（draw 裡的 flushReleased）
        vfxPartStore.setDeferRelease(true);
        this.unbindPartRelease = vfxPartStore.onRelease((c) => this.bridgeTextures.release(c));
        this.updateSourceScale(getRenderDpr());
        this.bridge = new BridgeLayer(this.bridgeTextures, this.reveal, this.backend.additiveOverlap);
        const search = typeof location === 'undefined' ? '' : location.search;
        this.lighting.setMood(readLightMood());
        // 畫面選項（constants/displayOptions.ts，ADR 0049）：鏡頭拉近、移軸景深、網點、特效保色相即時套用；飄落在建構時決定
        const display = getDisplayOptions();
        this.applyDisplayOptions(display);
        this.unbindDisplayOptions = onDisplayOptionsChange((values) => this.applyDisplayOptions(values));
        this.ambientFall = display.ambientFall ? createAmbientFall(this.scene) : null;
        this.backdrop = createBackdrop3D(this.scene, search);
        this.eventLights = createEventLights(this.scene, search);
        this.bridgeCapture = new BridgeCapture(this.eventLights?.candidates);
        this.biomeLook = new BiomeLook({
            scene: this.scene, lighting: this.lighting, terrain: this.terrain, backend: this.backend, obstacles: this.bridge,
        });
        this.liveUlts = new LiveUlts(this.scene, this.camera, this.backend, this.ledger, typeof location === 'undefined' ? '' : location.search);
        this.impactFx = new ImpactFx(this.scene);
        this.headMarks = new HeadMarks(this.scene);
        // 標記排進透明那一批、renderOrder 比橋大：畫在橋的四邊形之後，不會被蓋住
        this.markers.renderOrder = 1;
        this.scene.add(this.lighting.group, this.terrain.group, this.obstacleModels.group, this.staticShadows.group, this.units.group, this.units.xrayGroup, this.units.outlineGroup, this.unitBatches.group, this.bridge.group, this.trails.group, this.markers);
        // 世界矩陣更新完、還沒收集要畫的物件的那一刻：骨頭的矩陣是這一幀的
        this.scene.onBeforeRender = () => this.unitBatches.sync(this.units);
        this.bridgeCapture.setHazardMode(readHazardDirectMode(search));
        this.bridgeCapture.setObstacleSkip(this.obstacleModels.handles);
        this.bridgeCapture.setParticleSkip(this.liveUlts.handles);
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', this.handlePageHide);
        }
        (window as unknown as { __R3D__?: Render3DProbe }).__R3D__ = this.createProbe();
    }

    /** 不必重載的畫面選項（DISPLAY_OPTIONS 的 reload: false）：開場與每次切換各套一次 */
    private applyDisplayOptions(values: Readonly<DisplayOptionValues>): void {
        this.tiltShift = values.tiltShift;
        setDirectorFraming(values.camClose);
        this.backend.setPostExtras({ tiltShift: values.tiltShift, halftone: values.halftone });
        this.backend.setHueCurve(values.hueCurve);
        // 特效亮部保色相：橋寫不寫特效權重、色調映射讀不讀它，兩邊一起換。整幀保色相開著時權重沒有作用，都關
        const fxTone = values.fxTone && overridingOption('fxTone', values) === null;
        this.bridge.setFxWeight(fxTone);
        this.backend.setFxTone(fxTone);
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        // 導播的拉近下限是模組層級的設定：卸載後回到預設
        setDirectorFraming(false);
        if (typeof window !== 'undefined') {
            window.removeEventListener('pagehide', this.handlePageHide);
        }
        this.disposeWarmupMaterials?.();
        this.disposeWarmupMaterials = null;
        this.bridgeCapture.invalidate();
        vfxPartStore.setDeferRelease(false);
        this.unbindPartRelease();
        this.unbindDisplayOptions();
        if (this.lossTimer !== null) clearTimeout(this.lossTimer);
        this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
        this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
        vfxPartStore.setLedger(null);
        this.backdrop?.dispose();
        this.eventLights?.dispose();
        this.lightMap = null;
        this.bridge.dispose();
        this.bridgeTextures.dispose();
        this.terrainTextures.dispose();
        this.terrain.dispose();
        this.staticShadows.dispose();
        this.obstacleModels.dispose();
        this.trails.dispose();
        this.headMarks.dispose();
        this.liveUlts.dispose();
        this.impactFx.dispose();
        this.units.dispose();
        this.unitBatches.dispose();
        this.unitModels.dispose();
        this.markerGeometry.dispose();
        this.markerMaterial.dispose();
        this.backend.dispose();
        this.canvas.remove();
    }

    /** 世界閘門進度報告（Render3DGate 讀取頁與探針共用） */
    public load(): WorldGateReport | null {
        return this.readGateReport();
    }

    /** 把 GL 畫布放進宿主元素（重複呼叫、換宿主都可以；不釋放任何資源） */
    public mount(host: HTMLElement): void {
        if (this.canvas.parentElement !== host) host.appendChild(this.canvas);
    }

    /**
     * 世界閘門預載（ADR 0041 第 7 條，L2）：由 Render3DGate.whenWorldReady 呼叫。
     * 把必備清單（unitModelManifest）排進排程器，經 settleWithTimeout 等完或逾時，接著暖機全部著色器，
     * 開門時記下帳本峰值／常駐、已編 program 數與戰鬥時間。重複呼叫回同一個 Promise。
     */
    public preload(engine?: GameEngine): Promise<WorldGateReport> {
        if (this.preloadPromise) return this.preloadPromise;
        const manifest = unitModelManifest();
        const startMs = performance.now();
        this.gateStartMs = startMs;
        this.gateRequired = manifest.length;
        this.preloadPromise = (async () => {
            // 準備著色器疊在下載單位的時間裡：場景的東西和第一隻單位一到就先暖機，全部單位共用同一批著色器。
            // 奧義的編譯也同時跑，載不到就播連續圖
            const units = this.unitModels.preload(manifest);
            const unitsSettled = settleWithTimeout(units, R3D_LOAD.UNIT_GATE_TIMEOUT_MS);
            // 小物件的圖先好，暖機才編得到有貼圖的那支著色器；圖集卡住也照常開門（小物件不畫，載好後 revision 變了再建）
            const firstSettled = settleWithTimeout([units[0], obstacleSpriteStore.readyPromise, ...this.obstacleModels.preload(engine?.currentScene.textureType), ...this.terrain.preloadCover()], R3D_LOAD.GATE_TIMEOUT_MS);
            // 定好緩衝尺寸與來源圖倍率再送工作給顯示卡：改緩衝尺寸要等顯示卡把前面排的做完，排在後面就白等一秒。
            // 背景分頁不會有這一幀，所以有上限
            if (!this.sized) await new Promise<void>((resolve) => { this.onSized = resolve; setTimeout(resolve, R3D_LOAD.SIZED_MAX_MS); });
            const early = compileSceneShaders({ backend: this.backend, scene: this.scene, camera: this.camera, terrain: this.terrain });
            const ults = this.liveUlts.preload();
            // 2D 畫布的管線要佔住顯示卡行程的主執行緒約 1 秒：現在就排，不然後面送編的著色器全卡在它後面
            if (engine) warmupCanvas2D(engine.mapConfig, (canvas) => this.bridgeTextures.get(canvas));
            await firstSettled;
            const coverAtlas = this.terrain.coverTexture();
            if (coverAtlas) this.uploadInLoadWindow(coverAtlas);
            const leaves = this.obstacleModels.leafTexture();
            if (leaves) this.uploadInLoadWindow(leaves);
            if (engine) this.terrain.setGroundDecor(engine.currentScene.textureType, engine.map);
            const warmup = (): Promise<() => void> => warmupShaders({
                scene: this.scene,
                camera: this.camera,
                backend: this.backend,
                lighting: this.lighting,
                terrain: this.terrain,
                bridge: this.bridge,
                trails: this.trails,
                unitBatches: this.unitBatches,
                prototypes: this.unitModels.prototypes(),
                markerGeometry: this.markerGeometry,
                markerMaterial: this.markerMaterial,
                cameraPlaced: this.lastRealTime !== null,
                liveUlts: this.liveUlts,
                obstacleWarmup: this.obstacleModels.createWarmupMesh(),
            });
            await early;
            const disposeFirst = await warmup();
            const settled = await unitsSettled;
            await settleWithTimeout([ults], R3D_LOAD.GATE_TIMEOUT_MS);
            // 第二次：其餘單位的模型與貼圖、奧義都真的畫過一次；著色器大多編好了，很快
            const disposeRest = await warmup();
            this.disposeWarmupMaterials = () => { disposeFirst(); disposeRest(); };
            await this.backend.gpuIdle(R3D_LOAD.GPU_IDLE_TIMEOUT_MS);
            this.gateOpen = true;
            const ledgerStats = this.ledger.stats();
            const programsAtOpen = this.backend.programCount();
            const openPrograms = this.backend.programList();
            this.programIdsAtOpen = new Set(openPrograms.map((p) => p.id));
            this.programKeysAtOpen = openPrograms.map((p) => p.key);
            this.gateOpenSnapshot = {
                required: manifest.length,
                ready: settled.ready,
                failed: settled.failed,
                timedOut: settled.timedOut,
                waitedMs: Math.round(performance.now() - startMs),
                programsAtOpen,
                ledgerPeakAtOpen: ledgerStats.peak,
                ledgerResidentAtOpen: ledgerStats.resident,
                battleTimeAtOpen: engine?.battleTime ?? 0,
            };
            return this.readGateReport()!;
        })();
        return this.preloadPromise;
    }

    private readGateReport(): WorldGateReport | null {
        if (this.gateStartMs === null) return null;
        const programsNow = this.backend.programCount();
        if (this.gateOpenSnapshot) {
            return {
                state: 'open',
                ...this.gateOpenSnapshot,
                programsNow,
                requiredUploadsAfterOpen: this.requiredUploadsAfterOpen,
            };
        }
        return {
            state: 'loading',
            required: this.gateRequired,
            ready: this.unitModels.prototypes().length,
            failed: this.unitModels.failed,
            timedOut: false,
            waitedMs: Math.round(performance.now() - this.gateStartMs),
            programsAtOpen: 0,
            programsNow,
            requiredUploadsAfterOpen: 0,
            ledgerPeakAtOpen: 0,
            ledgerResidentAtOpen: 0,
            battleTimeAtOpen: 0,
        };
    }

    public draw(ctx: CanvasRenderingContext2D, renderer: GameRenderer, pipeline: RenderPipeline, engine: GameEngine, camera: Camera, highlight: Agent | null, fps: number, hoveredHex: Hex | null, battleTime: number, realTime: number): void {
        if (this.disposed) return;
        const main = ctx.canvas;
        const pW = main.width;
        const pH = main.height;
        if (pW === 0 || pH === 0) return;
        const dpr = getRenderDpr();
        const lW = pW / dpr;
        const lH = pH / dpr;

        // 1. 先同步 GL 緩衝與來源圖倍率（受限裝置下 VFXPartStore 照 sourceScale 烘焙，須在取零件前生效）
        this.matchMainCanvas(main, pW, pH, lW, lH, dpr);

        // 2. 這一幀的資料
        RenderStats.begin('world');
        renderer.camera.sync(camera);
        pipeline.prepareWorld(engine, camera, hoveredHex, battleTime, lW, lH);

        // 3. 3D 場景
        const center = renderer.camera.getViewCenter(this.viewCenter);
        WorldSpace.placeCamera(this.camera, center.x, center.y, renderer.camera.zoom, lW, lH);
        // 轉場中換場是在黑幕下換的：外觀直接套用，不內插
        const inTransition = (engine.matchFlow?.transition ?? 'IDLE') !== 'IDLE';
        const dt = this.lastRealTime === null ? 0 : realTime - this.lastRealTime;
        this.biomeLook.update(engine.currentScene.textureType, dt, inTransition);
        this.backdrop?.setTheme(engine.currentScene, dt, inTransition);
        this.backdrop?.setSize(lW, lH);
        this.backdrop?.setView(this.camera.position.x, this.camera.position.z, realTime);
        const biome = engine.currentScene.textureType;
        this.mistDeep.set(R3D_SKY[biome].deep);
        this.mist.copy(this.mistDeep).lerp(this.mistHaze.set(R3D_SKY[biome].haze), R3D_ATMOSPHERE.MIST_HAZE);
        this.backend.setLook(R3D_GRADE[biome], this.mist, this.mistDeep);
        setUnitExposure(this.lighting.sun.intensity * R3D_BIOMES[biome].exposure);
        this.lastRealTime = realTime;
        if (!this.sized && main.style.width) {
            this.sized = true;
            this.onSized?.();
        }
        // 局部光跟特效走遊戲時間：暫停時光與畫面一起停；回放倒退時 EventLights 把負值當 0
        const battleDt = this.lastBattleTime === null ? 0 : battleTime - this.lastBattleTime;
        this.lastBattleTime = battleTime;
        if (this.eventLights && (this.lightMap !== engine.map || this.lightMapGeneration !== engine.map.generation)) {
            this.eventLights.reset();
            this.terrain.resetTransient();
            this.lightMap = engine.map;
            this.lightMapGeneration = engine.map.generation;
        }
        const tiles = renderer.tactical.gridCache;
        tiles.ensure(engine);
        this.terrain.setGroundDecor(engine.currentScene.textureType, engine.map);
        this.terrain.setCoverTime(battleTime);
        this.terrain.sync(pipeline.worldOps, engine.mapConfig, tiles.tileList);
        this.ambientFall?.sync(engine.currentScene.textureType, this.terrain.center, this.terrain.radius, realTime);
        this.obstacleModels.setExtras(this.setDress.sync(engine.currentScene.textureType, engine.map, engine.mapConfig, lH > lW ? 'BACK_BEHIND' : 'BACK_SIDE', realTime, this.obstacleModels.isSettled));
        this.obstacleModels.setTime(battleTime);
        this.obstacleModels.sync(pipeline.worldOps, engine.mapConfig, engine.map);
        this.reveal.begin();
        this.revealInput.centerX = center.x;
        this.revealInput.centerY = center.y;
        this.units.sync(pipeline.worldOps, this.revealEnabled ? this.revealInput : null,
            this.bufferW * renderer.camera.zoom / lW / WorldSpace.groundLength(1), this.lighting.shadowPxPerUnit);
        this.obstacleModels.syncReveal(this.reveal);
        if (this.units.outlineGroup.children.length > 0) {
            this.units.setOutlineCanvasSize(lW, lH);
        }
        this.trails.sync(pipeline.worldOps, this.units);
        this.headMarks.sync(this.units, this.camera, battleTime);
        const timed = this.timingEnabled;
        const tCapture = timed ? performance.now() : 0;
        let tBridge = tCapture;
        let tSync = tCapture;
        // 橋關掉時整段跳過：記錄端 capture、橋的 sync 與提交都不跑（不是只把那一層藏起來）
        if (this.bridgeEnabled) {
            this.liveUlts.sync(pipeline.worldOps);
            this.impactFx.setGround(R3D_BIOMES[engine.currentScene.textureType].tileSide);
            this.impactFx.sync(battleTime);
            this.bridgeCropMarginPx = this.bridgeCropMarginBufferPx * (lW / renderer.camera.zoom) / this.bufferW;
            const crop = this.bridgeCrop ? this.bridgeCropMarginPx : null;
            const inputs = pipeline.bridgeInputs(), layout = this.bridgeLayout = engine.mapConfig.layout;
            const reuse = this.bridgeReuse.update(engine, inputs.ops, battleTime, hoveredHex, highlight,
                pipeline.isTransitioning, renderer.camera.zoom, crop, this.sourceScale);
            const capture = this.bridgeCapture.capture(inputs, layout, battleTime, this.bridgeFrame, reuse);
            if (timed) tBridge = performance.now();
            this.bridge.sync(capture, crop, this.bridgeCapture, layout);
            if (timed) tSync = performance.now();
        }
        if (this.eventLights) {
            // 即時特效與命中閃光不經畫家橋：在橋收完零件光之後補進同一份候選，地面、單位、障礙物一起受光
            if (this.bridgeEnabled) {
                this.liveUlts.emitLights(this.eventLights.candidates);
                this.impactFx.emitLights(this.eventLights.candidates, battleTime);
            }
            const hasBridge = this.bridgeEnabled && this.bridge.group.visible;
            this.eventLights.update(hasBridge ? this.eventLights.candidates : null, battleDt);
            // 只要記錄端有跑就收（setBridgeVisible(false) 只藏橋，探針藉此看橋底下的地面受光）
            this.terrain.setFxLights(this.bridgeEnabled ? this.eventLights.candidates : null);
        }
        this.terrain.setScorchSources(engine.spatialHazards, engine.mapConfig, battleDt);
        this.lighting.fitTo(this.terrain.center, this.terrain.radius);
        if (this.tiltShift) this.fitTiltBand();
        // 閘門沒開時讀取畫面蓋著：資料照樣同步（零件烘好、貼圖傳好），不畫。第一次畫由 warmupShaders 做
        if (this.gateOpen) {
            this.casters.length = 0;
            this.terrain.collectCasters(this.casters);
            this.obstacleModels.collectCasters(this.casters);
            this.staticShadows.update(this.casters, this.obstacleModels.swayClock);
            this.backend.requestShadowUpdate(this.lighting.sun);
            this.backend.setWaves(this.impactFx.screenWaves(battleTime, this.camera));
            this.liveUlts.drawVolumes(this.bufferW, this.bufferH);
            this.lastInfo = this.backend.render(this.scene, this.camera);
        }
        // 這一幀的貼圖都畫完了，才丟掉這段期間淘汰的零件圖（連同橋的貼圖）
        vfxPartStore.flushReleased();
        RenderStats.end('world');
        if (timed) {
            const sum = this.timingSum;
            sum.frames++;
            sum.captureMs += tBridge - tCapture;
            sum.bridgeSyncMs += tSync - tBridge;
            sum.renderMs += performance.now() - tSync;
        }
        // 第一幀畫完才算載入完成；之後以畫布為來源的貼圖上傳都算穩態
        if (this.gateOpen) {
            if (this.frames === 0) this.uploads.markSteady();
            this.frames++;
        }

        // 4. 主畫布：清成透明，只畫疊層與 HUD（由瀏覽器合成在 GL 畫布上面，不當貼圖來源）
        ctx.resetTransform();
        ctx.clearRect(0, 0, pW, pH);
        ctx.scale(dpr, dpr);
        pipeline.drawOverlays(ctx, engine, camera, highlight, fps, hoveredHex, battleTime, realTime, lW, lH);
        pipeline.drawBlackout(ctx, pW, pH);
    }

    /**
     * 移軸清楚帶跟著島（R3D_POST_PROPOSALS.TILT）：島的包圍盒（戰場中心 ± 半徑、最高頂面到柱底 BASE_DEPTH）
     * 八個角投到畫面，取上下緣；模糊倍率＝緩衝像素 ÷ CSS 像素。
     */
    private fitTiltBand(): void {
        const { center, radius, topY } = this.terrain;
        if (radius <= 0) return;
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = 0; i < BOX_CORNERS; i++) {
            this.tiltCorner.set(
                center.x + (i & 1 ? radius : -radius),
                i & 2 ? topY : -R3D_TILE.BASE_DEPTH,
                center.z + (i & 4 ? radius : -radius),
            ).project(this.camera);
            lo = Math.min(lo, this.tiltCorner.y);
            hi = Math.max(hi, this.tiltCorner.y);
        }
        const cover = R3D_POST_PROPOSALS.TILT.ISLAND_COVER;
        this.backend.setTiltBand((lo + hi) / 2, ((hi - lo) / 2) * cover, this.logicalW > 0 ? this.bufferW / this.logicalW : 1);
    }

    /** 依目前主畫布 DPR 算 worldScale 與 sourceScale，並同步告訴 VFXPartStore（受限裝置直接照此倍率烘焙） */
    private updateSourceScale(dpr: number): void {
        this.worldScale = this.constrained ? Math.min(1, this.worldMaxDpr / dpr) : 1;
        // 品質降階會把主畫布的 DPR 壓低（worldScale 回到 1），但零件圖仍是照裝置的 DPR 烘的：來源圖的縮放要對烘焙的 DPR 算
        const bakeDpr = Math.min(window.devicePixelRatio || 1, RENDER_QUALITY.MAX_DPR);
        this.sourceScale = this.constrained ? Math.min(1, (dpr * this.worldScale) / bakeDpr) : 1;
        vfxPartStore.setBakeScale(this.sourceScale);
    }

    /**
     * GL 的 CSS 尺寸跟主畫布一致；緩衝＝主畫布的實體像素 × worldScale。
     * worldScale＝世界的 DPR ÷ 主畫布的 DPR：一般是 1，受限裝置上世界的 DPR 不超過 R3D_RESOLUTION 的上限。
     */
    private matchMainCanvas(main: HTMLCanvasElement, pW: number, pH: number, lW: number, lH: number, dpr: number): void {
        this.logicalW = lW;
        this.logicalH = lH;
        this.updateSourceScale(dpr);
        const bW = Math.max(1, Math.round(pW * this.worldScale * this.bufferScale));
        const bH = Math.max(1, Math.round(pH * this.worldScale * this.bufferScale));
        if (this.bufferW !== bW || this.bufferH !== bH) {
            this.bufferW = bW;
            this.bufferH = bH;
            this.backend.setBufferSize(bW, bH);
        }
        const width = main.style.width || '100%';
        const height = main.style.height || '100%';
        if (this.canvas.style.width !== width) this.canvas.style.width = width;
        if (this.canvas.style.height !== height) this.canvas.style.height = height;
    }

    private createProbe(): Render3DProbe {
        const self = this;
        const setDecorVisible = (visible: boolean): void => {
            this.terrain.group.traverse((o) => { if (o.name === GROUND_DECOR_NAME) o.visible = visible; });
        };
        return {
            state: `active ${this.backend.describe()}`,
            get frames() {
                return self.frames;
            },
            load: () => this.readGateReport(),
            lateProgramNames: () => (this.programIdsAtOpen ? this.backend.programList().filter((p) => !this.programIdsAtOpen!.has(p.id)).map((p) => `${p.name} | ${closestKeyDiff(p.key, this.programKeysAtOpen)}`) : []),
            ledger: () => this.ledger.stats(),
            info: () => {
                const loss = this.backend.lossCounts();
                const look = this.biomeLook.describe();
                const rect = this.canvas.getBoundingClientRect();
                return {
                    ...this.lastInfo,
                    bufferW: this.canvas.width,
                    bufferH: this.canvas.height,
                    worldScale: this.worldScale,
                    cssW: rect.width,
                    cssH: rect.height,
                    hdr: this.backend.hdr,
                    msaa: this.backend.msaa,
                    bloom: this.backend.bloom,
                    worldMaxDpr: this.worldMaxDpr,
                    contextLost: loss.lost,
                    contextRestored: loss.restored,
                    uploads: this.uploads.read(),
                    biome: look.biome,
                    lookBlend: look.blend,
                    tiles: this.terrain.drawn,
                    cover: this.terrain.coverInfo(),
                    scorch: this.terrain.scorchInfo(),
                    obstacleModels: this.obstacleModels.info(),
                    units: { ...this.units.info(), batched: this.unitBatches.count, failed: this.unitModels.failed },
                    liveUlts: this.liveUlts.stats(),
                    impactFx: this.impactFx.info(),
                    bridge: { ...this.bridge.info(), ...this.bridgeTextures.stats() },
                    hazardDirect: { mode: this.bridgeCapture.getHazardMode(), check: { ...this.bridgeCapture.hazardCheck } },
                };
            },
            timing: () => {
                const t = this.timingSum;
                const n = Math.max(1, t.frames);
                return { frames: t.frames, captureMs: t.captureMs / n, bridgeSyncMs: t.bridgeSyncMs / n, renderMs: t.renderMs / n };
            },
            setHazardDirect: (mode) => this.bridgeCapture.setHazardMode(mode),
            resetTiming: () => {
                this.timingEnabled = true;
                const t = this.timingSum;
                t.frames = t.captureMs = t.bridgeSyncMs = t.renderMs = 0;
            },
            project: (px, py, h) => WorldSpace.toCanvas(
                WorldSpace.fromProjected(px, py, h, this.scratch), this.camera, this.logicalW, this.logicalH, { x: 0, y: 0, depth: 0 },
            ),
            unitPoints: () => {
                const out: { id: string; x: number; y: number }[] = [];
                const pt = { x: 0, y: 0, depth: 0 };
                this.units.forEach((agent, root) => {
                    WorldSpace.toCanvas(root.position, this.camera, this.logicalW, this.logicalH, pt);
                    out.push({ id: agent.id, x: pt.x, y: pt.y });
                });
                return out;
            },
            setMarkers: (points) => {
                this.markers.clear();
                for (const p of points) {
                    const ball = new Mesh(this.markerGeometry, this.markerMaterial);
                    WorldSpace.fromProjected(p.px, p.py, p.h, ball.position);
                    this.markers.add(ball);
                }
            },
            setBridgeVisible: (visible) => {
                this.bridge.group.visible = visible;
            },
            setDecorVisible,
            setShadowEdgeProbe: (mode) => {
                setDecorVisible(mode === 'off');
                this.terrain.setCrackGlowEnabled(mode === 'off');
                this.lighting.sun.castShadow = mode !== 'reference';
            },
            setLayerVisible: (layer, visible) => {
                // 只停顯示卡那一側，記錄、同步與它們發的光照舊（setBridgeEnabled 會連即時奧義、命中特效、事件光一起停）
                if (layer === 'bridge') return this.bridge.setDrawn(visible);
                if (layer === 'ults') return this.liveUlts.setDrawn(visible);
                if (layer === 'impact') return this.impactFx.setDrawn(visible);
                const groups = layer === 'obstacles' ? [this.obstacleModels.group]
                    : [this.units.group, this.units.xrayGroup, this.units.outlineGroup, this.unitBatches.group];
                for (const g of groups) g.visible = visible;
            },
            setBufferScale: (scale) => {
                this.bufferScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
            },
            setWorldMaxDpr: (dpr) => {
                this.worldMaxDpr = dpr > 0 ? dpr : R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED;
                this.updateSourceScale(getRenderDpr());
            },
            setBridgeEnabled: (enabled) => {
                this.bridgeEnabled = enabled;
                this.bridge.setActive(enabled);
            },
            setBridgeCrop: (enabled, marginBufferPx) => {
                this.bridgeCrop = enabled;
                this.bridgeCropMarginBufferPx = marginBufferPx ?? R3D_BRIDGE.CROP_MARGIN_BUFFER_PX;
            },
            bridgeAreas: async () => {
                const { measureBridgeAreas, measureBridgeSurface, mergeBridgeAreas } = await import('./bridge/BridgeAreaProbe');
                const kx = this.bufferW / this.logicalW;
                const ky = this.bufferH / this.logicalH;
                const o = WorldSpace.toCanvas(WorldSpace.fromProjected(0, 0, 0, this.scratch), this.camera, this.logicalW, this.logicalH, { x: 0, y: 0, depth: 0 });
                const ex = WorldSpace.toCanvas(WorldSpace.fromProjected(1, 0, 0, this.scratch), this.camera, this.logicalW, this.logicalH, { x: 0, y: 0, depth: 0 });
                const ey = WorldSpace.toCanvas(WorldSpace.fromProjected(0, 1, 0, this.scratch), this.camera, this.logicalW, this.logicalH, { x: 0, y: 0, depth: 0 });
                const input = {
                    frame: this.bridgeFrame,
                    order: this.bridge.drawOrder(),
                    corner: (i: number, c: number) => this.bridge.corner(i, c),
                    bufferW: this.bufferW,
                    bufferH: this.bufferH,
                    toBuffer: { ox: o.x * kx, oy: o.y * ky, ax: (ex.x - o.x) * kx, ay: (ex.y - o.y) * ky, bx: (ey.x - o.x) * kx, by: (ey.y - o.y) * ky },
                    marginPx: this.bridgeCropMarginPx,
                };
                const report = measureBridgeAreas(input);
                mergeBridgeAreas(report, measureBridgeAreas({ ...input, frame: this.bridgeCapture.retained,
                    order: this.bridge.drawOrder(true), corner: (i, c) => this.bridge.corner(i, c, true) }));
                measureBridgeSurface(input, this.bridgeCapture, this.bridgeLayout, this.bridgeCrop ? this.bridgeCropMarginPx : 0, report);
                return report;
            },
            setXrayVisible: (visible) => {
                this.units.setXrayEnabled(visible);
            },
            setRevealVisible: (visible) => {
                this.revealEnabled = visible;
            },
            eventLights: () => this.eventLights?.info() ?? null,
            setUnitLightCap: (cap) => { unitShading.lightCap.value = cap; },
            simulateLoss: () => this.backend.simulateLoss(R3D_STATS.LOSS_RESTORE_DELAY_MS),
        };
    }
}
