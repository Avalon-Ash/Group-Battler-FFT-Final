// ╔══════════════════════════════════════════════════════════╗
// ║  RenderPipeline — 每幀渲染流程（提交→排序→分發→剪影→HUD） ║
// ║  職責：建立「繪製用地面高度」＝模擬高度－該格漂浮位移，    ║
// ║        傳給特效與 UnitFrameStore；drawWorld 開頭建一次     ║
// ║        UnitFrame，單位、HUD、狀態、剪影、選取連線都讀它    ║
// ║  [ARCH] 座標協議見 engine/renderers/RenderSpec.ts §4、§5、§11；║
// ║  奧義命中光爆畫在後製之後、overlay 與 HUD 之前（世界座標）。║
// ║  模擬端永遠不讀繪製用高度。每幀 begin 貼地鋪設層（§9），    ║
// ║  VFXRenderer 登記、RenderDispatcher 逐格繪製。             ║
// ║  轉場進度 T：進場在 TRANSITION_IN_MS − SETTLE 走到 1，IDLE  ║
// ║  邊界不跳變；進入 IN 時 TerrainRenderer.forgetTileHistory。 ║
// ║  剪影只畫在擋住單位的地塊柱與障礙物上（SilhouetteMask，§13）。║
// ║  轉場黑幕：最上層、只在轉場中（OUT 漸黑、IN 漸亮）。         ║
// ║  [ARCH] 毒材質在 update 排程準備，draw 只登記活躍頁。     ║
// ║  [ARCH] 打光通道（lighting/LightingGate，ADR 0029）啟用時  ║
// ║  drawWorld 畫進它的世界畫布（同尺寸、同變換），畫完貼回主  ║
// ║  畫布；背景、後製、疊層、HUD 照舊畫主畫布。座標不變。      ║
// ║  啟用時不跑 applyToneGrade（通道自己做色調映射）。         ║
// ║  [ARCH] statusOrchestrator.draw 另收 mapConfig 算狀態方向。║
// ║  [ARCH] prepareWorld（建 UnitFrame 與 RenderList，不畫）與  ║
// ║  drawOverlays、drawBlackout 是公開的：新渲染器             ║
// ║  （engine/render3d/Render3D，RenderSpec §15）也呼叫它們，   ║
// ║  自己畫世界；draw 是舊管線的完整流程，行為不變。           ║
// ║  [ARCH] worldOps：prepareWorld 排好的 op 的唯讀視圖；新     ║
// ║  渲染器的地塊讀 TERRAIN op（位置、轉場、漂浮、崩塌）。      ║
// ║  [ARCH] 資產就緒閘門（ADR 0041 第 7 條 L3）：新渲染器       ║
// ║  （isRender3DRequested()）只等畫家橋會畫到的舊 store        ║
// ║  （obstacleSpriteStore、statusArtStore、ccBodyStore），不   ║
// ║  等不載的 spriteAtlasStore 與 terrainTextureStore；舊管線   ║
// ║  照舊等全部五個，行為不變。                                 ║
// ║  [ARCH] 遠景背景（background.ts）只有舊管線畫，不隨主程式檔 ║
// ║  下載：舊管線啟動時才載，載完（或失敗）前閘門不開。        ║
// ╚══════════════════════════════════════════════════════════╝


import { Agent, GameEngine, VICTORY_PHASE_DURATION } from "../game";
import { Camera, GameRenderer } from "../renderer"; 
import { Hex } from "../../types";
import type { BackgroundRenderer } from "./background";
import { TacticalRenderer } from "./tactical";
import { HUDRenderer } from "./HUDRenderer";
import { UnitFrameStore, type FrameInterpolation } from "./frame/UnitFrame";
import { PostProcessor } from "./PostProcessor"; 
import { RenderList, RenderOpType, type RenderOp, type RenderOpsView } from "./RenderList";
import { SilhouetteMask } from "./units/SilhouetteMask";
import { GroundDrapeLayer } from "./GroundDrape";
import { RenderDispatcher } from "./RenderDispatcher";
import { VisualMath } from "../math/VisualMath";
import { HexUtils } from "../utils";
import { RenderStats } from "./RenderStats";
import { getRenderDpr, isFrameInterpolationEnabled } from "./RenderQuality";
import { CtxOpCounter } from "./CtxOpCounter";
import { spriteAtlasStore } from "./units/SpriteAtlasStore";
import { terrainTextureStore } from "./grid/TerrainTextureStore";
import { TerrainRenderer } from "./grid/TerrainRenderer";
import { drawAlignedIslets } from "./grid/TerrainAlign";
import { UltWorldRenderer } from "./ult/UltWorldRenderer";
import { obstacleSpriteStore } from "./grid/ObstacleSpriteStore";
import { setAdditiveGain } from "./vfxparts/VFXPartStore";
import { poisonMaterialStore } from './status/PoisonMaterialStore';
import { UnitOutlinePass } from './units/UnitOutlinePass';
import { getLightingPass } from './lighting/LightingGate';
import type { LightingPass } from './lighting/LightingPass';
import { statusArtStore } from './status/StatusArtStore';
import { ccBodyStore } from './units/CcBodyStore';
import { isRender3DRequested } from '../render3d/Render3DGate';
import type { StatusOrchestrator } from './status/StatusOrchestrator';
import type { UnitRenderSystem } from '../presentation/unit/UnitSystem';
import { VFX_BIOME_GAIN, RENDER_QUALITY, GAME_APP_PARAM, RENDER_PIPELINE_PARAM, BACKGROUND_FX } from "../../constants";

let allAssetsReady = typeof Image === 'undefined';

/** 遠景背景的類別；新渲染器不載。載入失敗就沒有遠景，戰場照畫 */
let Background: typeof BackgroundRenderer | null = null;
let backgroundSettled = false;
const loadBackground = (): Promise<void> => import('./background')
    .then((m) => { Background = m.BackgroundRenderer; })
    .catch((e: unknown) => { console.error('[RenderPipeline] 遠景背景載入失敗', e); })
    .finally(() => { backgroundSettled = true; });

const requiredAssetPromises = isRender3DRequested()
    ? [
        obstacleSpriteStore.readyPromise,
        statusArtStore.readyPromise,
        ccBodyStore.readyPromise,
    ]
    : [
        spriteAtlasStore.readyPromise,
        terrainTextureStore.readyPromise,
        obstacleSpriteStore.readyPromise,
        statusArtStore.readyPromise,
        ccBodyStore.readyPromise,
        loadBackground(),
    ];

void Promise.all(requiredAssetPromises).then(() => {
    allAssetsReady = true;
    if (typeof window !== 'undefined') {
        (window as unknown as { __ASSETS_READY__?: boolean }).__ASSETS_READY__ = true;
    }
});

/** RenderPipeline.bridgeInputs 的回傳（畫家橋的記錄端讀） */
export interface BridgeInputs {
    readonly ops: RenderOpsView;
    readonly frames: UnitFrameStore;
    readonly drape: GroundDrapeLayer;
    readonly status: StatusOrchestrator;
    readonly ultWorld: UltWorldRenderer;
    readonly units: UnitRenderSystem;
    readonly isTileValid: ((q: number, r: number) => boolean) | null;
}

export class RenderPipeline {
    private renderer: GameRenderer;
    private background: BackgroundRenderer | null = null;
    private tactical: TacticalRenderer;
    private hud = new HUDRenderer();
    private ultWorld = new UltWorldRenderer();
    private post = new PostProcessor();
    private renderList = new RenderList();
    /** 本幀貼地鋪設特效（VFXRenderer 登記、RenderDispatcher 逐格繪製；RenderSpec §9） */
    private groundDrape = new GroundDrapeLayer();
    /** 每幀單位快照；唯一寫入者是 build（drawWorld 開頭），其餘只讀 */
    private frames = new UnitFrameStore();
    /** 屍體擊飛滑出已塌陷地塊就墜落用；與 _cachedTerrainH 同生命週期 */
    private _hasGround: ((q: number, r: number) => boolean) | null = null;
    private _isTileValid: ((q: number, r: number) => boolean) | null = null;

    // [FIX] 避免每幀重建 closure，只在 engine 實例變更時重建
    private _cachedTerrainH: ((q: number, r: number) => number) | null = null;
    private _terrainHEngine: GameEngine | null = null;
    /** 本幀漂浮位移的時間；非漂浮地形為 null。繪製用地面高度讀它（見 drawWorld） */
    private _floatT: number | null = null;
    
    // Scratch structures to eliminate per-frame allocations
    /** 剪影 pass 的暫存：本幀 TERRAIN／OBSTACLE op 依格查找（key＝T/O 加 q,r） */
    private _opByKey = new Map<string, RenderOp>();
    private _tileOps: RenderOp[] = [];
    private _obstacleOps: RenderOp[] = [];
    private _viewportScratch: { width: number; height: number; camera: Camera } = {
        width: 0,
        height: 0,
        camera: { x: 0, y: 0, zoom: 1 },
    };

    // Transition State managed internally (SSOT)
    private transitionT: number = 0;
    private transitionPhase: 'IN' | 'OUT' | 'IDLE' = 'IDLE';
    /** 轉場黑幕不透明度 0～1：OUT 往 1、其他往 0，速度 1/BLACKOUT_FADE_S（唯一寫入者 update） */
    private blackout = 0;
    private lastDt: number = RENDER_PIPELINE_PARAM.INITIAL_DT_S;
    /** 畫面插值（契約 R1）：?interp=0 關；alpha 由 update 從遊戲迴圈收下，build 時配上目前的 tick */
    private readonly interpEnabled = isFrameInterpolationEnabled();
    private interpAlpha = 1;
    private readonly interpScratch: FrameInterpolation = { tick: 0, alpha: 1 };

    constructor(renderer: GameRenderer) { 
        this.renderer = renderer; 
        this.tactical = renderer.tactical;
    }

    /** 本幀交給 UnitFrameStore.build 的插值資訊；?interp=0 時不給（＝畫最新狀態） */
    private interpAt(tick: number): FrameInterpolation | undefined {
        if (!this.interpEnabled) return undefined;
        this.interpScratch.tick = tick;
        this.interpScratch.alpha = this.interpAlpha;
        return this.interpScratch;
    }

    public setTransitionPhase(phase: 'IN' | 'OUT' | 'IDLE') {
        if (this.transitionPhase !== phase) {
            this.transitionPhase = phase;
            // Reset progress when phase changes, unless going to IDLE
            if (phase !== 'IDLE') {
                this.transitionT = 0;
            }
            // 退場→進場就是換地圖：舊地圖同座標的 sprite 不能當新地圖的借用品
            if (phase === 'IN') TerrainRenderer.forgetTileHistory();
        }
    }

    public update(dt: number, engine: GameEngine, interpAlpha = 1) { 
        poisonMaterialStore.prepare();
        this.interpAlpha = interpAlpha;
        this.tactical.update(dt, engine); 
        this.lastDt = dt;

        // Animation Logic moved from GameCanvas to here
        if (this.transitionPhase !== 'IDLE') {
            // 進場：T 在「進場時間 − 定格時間」走到 1，之後 IDLE 邊界的暗角／色差／落地位移早已是 0，沒有跳變；
            // 退場維持較慢的節奏（它在 T 走完前就被計時器切成進場）。
            const speed = this.transitionPhase === 'IN'
                ? 1000 / (GAME_APP_PARAM.TRANSITION_IN_MS - GAME_APP_PARAM.TRANSITION_IN_SETTLE_MS)
                : GAME_APP_PARAM.TRANSITION_OUT_SPEED;
            this.transitionT = Math.min(1.0, this.transitionT + dt * speed);
        } else {
            this.transitionT = 0;
        }

        const blackoutTarget = this.transitionPhase === 'OUT' ? 1 : 0;
        const blackoutStep = dt / BACKGROUND_FX.BLACKOUT_FADE_S;
        this.blackout = blackoutTarget > this.blackout
            ? Math.min(blackoutTarget, this.blackout + blackoutStep)
            : Math.max(blackoutTarget, this.blackout - blackoutStep);
    }

    public draw(rawCtx: CanvasRenderingContext2D, engine: GameEngine, camera: Camera, highlight: Agent | null, fps: number, hoveredHex: Hex | null, battleTime: number, realTime: number): void {
        poisonMaterialStore.beginFrame();
        spriteAtlasStore.syncRoster(engine.agents);
        const { width: pW, height: pH } = rawCtx.canvas;
        if (pW === 0 || pH === 0) return;

        // 資產載入閘門：載入完成前不進戰場主渲染（維持乾淨黑底），避免前幾幀閃過未載入殘影
        if (!allAssetsReady && !(spriteAtlasStore.isReady() && backgroundSettled)) {
            rawCtx.resetTransform();
            rawCtx.fillStyle = RENDER_PIPELINE_PARAM.CLEAR_COLOR;
            rawCtx.fillRect(0, 0, pW, pH);
            return;
        }

        const ctx = CtxOpCounter.wrapContext(rawCtx);
        CtxOpCounter.beginFrame();

        const dpr = getRenderDpr();
        const lW = pW / dpr;
        const lH = pH / dpr;
        const { mapConfig: cfg, currentScene: sc } = engine;
        
        // 1. Clear & Background
        RenderStats.begin('background');
        ctx.resetTransform(); 
        // 畫布改尺寸會重設 context 狀態，所以每幀設定（縮小取樣品質，RENDER_QUALITY.IMAGE_SMOOTHING）
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = RENDER_QUALITY.IMAGE_SMOOTHING;
        ctx.fillStyle = RENDER_PIPELINE_PARAM.CLEAR_COLOR; 
        ctx.fillRect(0, 0, pW, pH);
        ctx.scale(dpr, dpr);
        // Background uses RealTime for ambient effects (stars, fog) even when game paused
        if (!this.background && Background) this.background = new Background();
        CtxOpCounter.track('background', () => {
            this.background?.draw(ctx, lW, lH, sc, cfg, realTime, this.transitionPhase !== 'IDLE');
        });
        RenderStats.end('background');
        
        // 2. Main Scene (World Space)
        RenderStats.begin('world');
        // 地形烘焙預算每幀重置；轉場中地塊從畫面外落入，超過預算的延後一幀（RENDER_CACHE.TRANSITION_BAKE_BUDGET_MS）
        TerrainRenderer.beginFrame(this.transitionPhase !== 'IDLE');
        // 打光通道（ADR 0029）啟用時，世界畫進它的世界畫布，畫完由它處理後貼回主畫布；否則直接畫主畫布
        const lit = getLightingPass();
        const litCtx = lit ? lit.beginWorld(pW, pH, dpr) : null;
        const wctx = litCtx ? CtxOpCounter.wrapContext(litCtx) : ctx;
        wctx.save();
        this.renderer.camera.sync(camera);
        this.renderer.camera.applyTransform(wctx, lW, lH);
        // World objects use BattleTime to sync with logic
        this.drawWorld(wctx, engine, camera, highlight, hoveredHex, battleTime, this.lastDt, litCtx ? lit : null);
        // present 要讀世界畫布此刻的相機變換，所以在 restore 之前
        if (lit && litCtx) lit.present(rawCtx, sc.textureType);
        wctx.restore();
        RenderStats.end('world');

        // 3. Post Processing
        RenderStats.begin('post');
        CtxOpCounter.track('post', () => {
            let transAb = (this.transitionPhase !== 'IDLE') ? 4 * this.transitionT * (1 - this.transitionT) * 0.5 : 0;
            this.post.apply(ctx, pW, pH, this.renderer.camera.getTrauma(), transAb);
            // [MATERIAL UPGRADE] 色調分級：只作用於世界層，HUD/Overlay 之前
            // 打光通道自己做色調映射，不再疊一次色調分級
            if (!litCtx) this.post.applyToneGrade(ctx, pW, pH);
        });
        RenderStats.end('post');
        
        // 4. 奧義命中光爆（世界座標；新渲染器改由畫家橋記錄，所以不放進共用的 drawOverlays）
        ctx.save();
        this.renderer.camera.applyTransform(ctx, lW, lH);
        CtxOpCounter.track('ult-world', () => {
            this.ultWorld.draw(ctx, battleTime);
        });
        ctx.restore();

        // 5. Overlays (Screen/World Hybrid)
        this.drawOverlays(ctx, engine, camera, highlight, fps, hoveredHex, battleTime, realTime, lW, lH, dpr);

        // 6. Global Transition/Finish Blur
        let blur = engine.victory.isFinishing ? 1.0 - (engine.victory.victoryTimer / VICTORY_PHASE_DURATION) : (engine.victory.winningTeam !== null ? 1.0 : 0);
        if (this.transitionPhase === 'OUT') blur = 1.0;
        else if (this.transitionPhase === 'IN') blur = 1.0 - this.transitionT;
        if (blur > 0) this.post.applyFinishBlur(ctx, pW, pH, Math.max(0, Math.min(1, blur)));

        // 7. 轉場黑幕（最上層、只在轉場中）：OUT 漸黑、IN 漸亮，換場景的色相跳動藏在黑底下
        this.drawBlackout(ctx, pW, pH);

        if (CtxOpCounter.enabled) {
            CtxOpCounter.drawDebug(ctx);
        }
        CtxOpCounter.endFrame();
    }

    /**
     * 疊層與 HUD（世界之上）：戰術疊層、單位輪廓光、血條與文字、玩家箭頭、導播框、除錯字。
     * 舊管線的 draw 與新渲染器（engine/render3d/Render3D，畫在疊於 GL 畫布上的透明 2D 畫布）都呼叫這一段；
     * 進來時 ctx 的變換是「只乘過 dpr」，UnitFrame 已由 prepareWorld 建好。
     */
    public drawOverlays(ctx: CanvasRenderingContext2D, engine: GameEngine, camera: Camera, highlight: Agent | null, fps: number, hoveredHex: Hex | null, battleTime: number, realTime: number, lW: number, lH: number, dpr: number): void {
        RenderStats.begin('overlay+hud');
        ctx.save();
        this.renderer.camera.applyTransform(ctx, lW, lH);
        CtxOpCounter.track('tactical-overlay', () => {
            this.tactical.drawOverlay(ctx, engine, highlight, this.renderer.grid, realTime, this.frames, hoveredHex);
            // 單位輪廓光（PLAY 主角）：世界層之後、血條之前，壓在擋住主角的單位與障礙物上面（UnitOutlinePass）
            UnitOutlinePass.flush(ctx, dpr);
        });

        // this.frames 已由 drawWorld() 建立（先於此處執行）
        CtxOpCounter.track('hud', () => {
            this.hud.draw(ctx, this.renderer.hud, this.frames, highlight, battleTime, engine.state.isLastStand);
        });
        // 玩家單位頭上的箭頭畫在血條之上（契約 G3）；沒有玩家單位時不畫任何東西
        CtxOpCounter.track('player-arrows', () => {
            this.tactical.drawPlayerArrows(ctx, engine, realTime, this.frames);
        });
        ctx.restore(); 

        // 導播攝影機框（DIRECTOR_CAM_FEED、TRK_ID）是展示與手動觀戰的裝飾；PLAY 有自己的 HUD，不畫
        if (engine.directorTargetId && !engine.matchFlow?.isPlay) {
            CtxOpCounter.track('director-hud', () => {
                this.tactical.drawHUD(ctx, engine, lW, lH, camera, realTime);
            });
        }
        RenderStats.end('overlay+hud');
        this.tactical.drawDebug(ctx, fps, engine);
    }

    /** 轉場黑幕（最上層、只在轉場中）；舊管線與新渲染器共用 */
    public drawBlackout(ctx: CanvasRenderingContext2D, pW: number, pH: number): void {
        if (this.blackout <= 0) return;
        ctx.save();
        ctx.resetTransform();
        ctx.globalAlpha = this.blackout;
        ctx.fillStyle = BACKGROUND_FX.BLACKOUT_COLOR;
        ctx.fillRect(0, 0, pW, pH);
        ctx.restore();
    }

    private drawWorld(ctx: CanvasRenderingContext2D, engine: GameEngine, camera: Camera, highlight: Agent | null, hoveredHex: Hex | null, t: number, dt: number, lit: LightingPass | null) {
        const dpr = getRenderDpr();
        this.prepareWorld(engine, camera, highlight, hoveredHex, t, ctx.canvas.width / dpr, ctx.canvas.height / dpr);

        // 島外小浮島（只在 2.5D 對齊 3D 時有）：不進 RenderList，一律在島後面（RenderSpec §15）
        drawAlignedIslets(ctx, engine);
        // 單一渲染 pass：依據深度排序後的順序進行繪製（包含存活單位與死亡布娃娃）
        RenderDispatcher.setDeviceGrid(ctx);
        for (let i = 0; i < this.renderList.count; i++) {
            const op = this.renderList.ops[i];
            if (CtxOpCounter.enabled) {
                const scope = op.type === RenderOpType.TERRAIN ? 'terrain' :
                              op.type === RenderOpType.UNIT || op.type === RenderOpType.CORPSE || op.type === RenderOpType.AURA ? 'units' :
                              op.type === RenderOpType.VFX ? 'vfx' :
                              op.type === RenderOpType.PROJECTILE ? 'projectile' :
                              op.type === RenderOpType.HAZARD ? 'hazard' :
                              op.type === RenderOpType.OBSTACLE ? 'obstacle' :
                              op.type === RenderOpType.OVERLAY ? 'overlay' : 'other';
                CtxOpCounter.setScope(scope);
            }
            RenderDispatcher.dispatch(ctx, op, engine.mapConfig.layout, t, this.renderer.unit, this.groundDrape);
            lit?.tag(op, engine.mapConfig.layout, t, this.renderer.unit, this.groundDrape);
        }

        this.drawWorldTail(ctx, engine, t);
    }

    /**
     * prepareWorld 排好序的這一幀 op（唯讀）。新渲染器的地塊讀其中的 TERRAIN op：位置、轉場位移、漂浮、崩塌
     * 都已經在 op 裡（GridRenderStrategy），不另外算（RenderSpec §15）。下一次 prepareWorld 會覆寫。
     */
    /**
     * 畫家橋（engine/renderers/bridge/BridgeCapture，新渲染器才載入）要的這一幀的東西：prepareWorld 排好的 op、
     * 單位快照、這一幀登記好的貼地鋪設、狀態零件層、單位的繪製入口、格子還在不在。唯讀；下一次 prepareWorld 會覆寫。
     */
    public bridgeInputs(): BridgeInputs {
        return {
            ops: this.renderList,
            frames: this.frames,
            drape: this.groundDrape,
            status: this.renderer.statusOrchestrator,
            ultWorld: this.ultWorld,
            units: this.renderer.unit,
            isTileValid: this._isTileValid,
        };
    }

    public get worldOps(): RenderOpsView {
        return this.renderList;
    }

    /**
     * 這一幀的世界資料：繪製用地面高度、UnitFrame、排好序的 RenderList、貼地鋪設登記。只建資料，不畫。
     * 舊管線的 drawWorld 與新渲染器（engine/render3d/Render3D）都從這裡開始；lW、lH 是畫布的邏輯尺寸。
     */
    public prepareWorld(engine: GameEngine, camera: Camera, highlight: Agent | null, hoveredHex: Hex | null, t: number, lW: number, lH: number): void {
        this.renderList.reset();
        this.groundDrape.begin();

        if (this._terrainHEngine !== engine || !this._cachedTerrainH) {
            this._terrainHEngine = engine;
            // 繪製用地面高度＝地形高度－該格漂浮位移（位移往下為正）。單位、屍體、狀態、HUD、貼地特效都從這裡取高度，
            // 所以跟 GridRenderStrategy 用同一個 VisualMath.floatBobAt 畫的地塊一起浮動。模擬端用 engine.getTerrainHeight，不受影響。
            this._cachedTerrainH = (q: number, r: number) => {
                const h = this.renderer.grid.getTerrainHeight(q, r, engine);
                if (this._floatT === null) return h;
                const c = HexUtils.toPx(q, r, engine.mapConfig);
                return h - VisualMath.floatBobAt(c.x, c.y, this._floatT);
            };
            this._isTileValid = (q: number, r: number) => engine.map.isValid(q, r);
            this._hasGround = (q: number, r: number) => engine.map.isValid(q, r) || engine.zones.collapsingTiles.has(`${q},${r}`);
        }
        this._floatT = VisualMath.isFloatingBiome(engine.currentScene.textureType) ? t : null;
        // 加法零件在亮地表上的增益（冰、沙會飽和成白）
        setAdditiveGain(VFX_BIOME_GAIN[engine.currentScene.textureType] ?? 1);
        const terrainH = this._cachedTerrainH;

        CtxOpCounter.track('submit', () => {
            this.renderer.statusOrchestrator.setMapConfig(engine.mapConfig);
            this.frames.build(engine.agents, terrainH, engine.mapConfig, this.transitionT, this.transitionPhase, this._hasGround ?? undefined, t, this.interpAt(engine.state.time.tick));
            this.tactical.submitRenderables(this.renderList, engine, hoveredHex, this.transitionT, this.transitionPhase, t);
            this._viewportScratch.width = lW;
            this._viewportScratch.height = lH;
            this._viewportScratch.camera = camera;
            this.renderer.vfxRenderer.submitRenderables(this.renderList, engine, this.renderer.vfx, this.groundDrape, terrainH, engine.mapConfig, this.transitionT, this.transitionPhase, this._viewportScratch);
            this.renderer.unit.submitRenderables(this.renderList, this.frames, t, highlight, this.groundDrape);
        });
        
        CtxOpCounter.track('sort', () => {
            this.renderList.sort();
        });
    }

    /** drawWorld 的尾段：被遮擋單位的剪影、狀態零件層（都畫在世界畫布上） */
    private drawWorldTail(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
        // [FIX] 編輯模式（isRunning === false）下禁用 silhouette pass：
        // 地形高度被拖拉改變時，遮擋偵測會誤判，產生幽靈梯形。
        // Silhouette 只在戰鬥進行中有意義。
        // 剪影只畫在擋住單位的東西上（SilhouetteMask，RenderSpec §13）：前方高地塊柱、障礙物不透明像素。
        // 位置取本幀已排好的 TERRAIN／OBSTACLE op，和實際畫出來的地塊、障礙物同一個座標。
        if (engine.isRunning) {
            const sources = this.renderer.grid.getOcclusionSources(engine);
            if (sources.length > 0) {
                CtxOpCounter.track('silhouette', () => {
                    this._opByKey.clear();
                    for (let i = 0; i < this.renderList.count; i++) {
                        const op = this.renderList.ops[i];
                        if (op.type === RenderOpType.TERRAIN) this._opByKey.set(`T${op.tq},${op.tr}`, op);
                        else if (op.type === RenderOpType.OBSTACLE) this._opByKey.set(`O${op.tq},${op.tr}`, op);
                    }
                    const layout = engine.mapConfig.layout;
                    for (const src of sources) {
                        const frame = this.frames.get(src.agent);
                        if (!frame) continue;
                        this._tileOps.length = 0;
                        this._obstacleOps.length = 0;
                        for (const k of src.tiles) { const op = this._opByKey.get(`T${k}`); if (op) this._tileOps.push(op); }
                        for (const k of src.obstacles) { const op = this._opByKey.get(`O${k}`); if (op) this._obstacleOps.push(op); }
                        SilhouetteMask.draw(ctx, this._tileOps, this._obstacleOps, layout, t,
                            (c) => this.renderer.unit.drawSilhouette(c, frame, t, layout));
                    }
                });
            }
        }
        
        // [FIX] Pass layout, map validity and mapConfig to StatusOrchestrator
        CtxOpCounter.track('status', () => {
            this.renderer.statusOrchestrator.draw(ctx, this.frames, t, engine.mapConfig.layout, this._isTileValid ?? undefined, engine.mapConfig);
        });
    }
}
