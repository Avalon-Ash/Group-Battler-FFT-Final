// ╔══════════════════════════════════════════════════════════╗
// ║  RenderPipeline — 每幀的世界資料、疊層與 HUD               ║
// ║  職責：prepareWorld 建這一幀的 UnitFrame 與排好序的        ║
// ║        RenderList（只建資料，不畫）；drawOverlays 畫世界   ║
// ║        之上的疊層與 HUD；drawBlackout 畫轉場黑幕。         ║
// ║  上游：engine/render3d/Render3D 每幀依序呼叫，中間由它畫   ║
// ║        3D 場景（RenderSpec §15）；Facade 每幀呼叫 update。 ║
// ║  [ARCH] 座標協議見 engine/renderers/RenderSpec.ts §4、§5、§11。║
// ║  建立「繪製用地面高度」＝模擬高度－該格漂浮位移，傳給特效與 ║
// ║  UnitFrameStore；單位、HUD、狀態、選取連線都讀 UnitFrame。 ║
// ║  模擬端永遠不讀繪製用高度。每幀 begin 貼地鋪設層（§9），    ║
// ║  VFXRenderer 登記、BridgeDrape 記錄。                       ║
// ║  轉場進度 T：進場在 TRANSITION_IN_MS − SETTLE 走到 1，IDLE  ║
// ║  邊界不跳變。                                              ║
// ║  轉場黑幕：最上層、只在轉場中（OUT 漸黑、IN 漸亮）。         ║
// ║  [ARCH] worldOps：prepareWorld 排好的 op 的唯讀視圖；3D     ║
// ║  的地塊讀 TERRAIN op（位置、轉場、漂浮、崩塌）。            ║
// ║  [ARCH] window.__ASSETS_READY__：畫家橋會畫到的圖集          ║
// ║  （obstacleSpriteStore）載完設 true，量測工具等它。          ║
// ╚══════════════════════════════════════════════════════════╝

import { Agent, GameEngine } from "../game";
import { Camera, GameRenderer } from "../renderer"; 
import { Hex } from "../../types";
import { TacticalRenderer } from "./tactical";
import { HUDRenderer } from "./HUDRenderer";
import { activeAlert } from "./hud/alertLayout";
import { UnitFrameStore, type FrameInterpolation } from "./frame/UnitFrame";
import { RenderList, type RenderOpsView } from "./RenderList";
import { GroundDrapeLayer } from "./GroundDrape";
import { VisualMath } from "../math/VisualMath";
import { HexUtils } from "../utils";
import { RenderStats } from "./RenderStats";
import { isFrameInterpolationEnabled } from "./RenderQuality";
import { UltWorldRenderer } from "./ult/UltWorldRenderer";
import { obstacleSpriteStore } from "./grid/ObstacleSpriteStore";
import { setAdditiveGain } from "./vfxparts/VFXPartStore";
import type { StatusOrchestrator } from './status/StatusOrchestrator';
import type { UnitRenderSystem } from '../presentation/unit/UnitSystem';
import { VFX_BIOME_GAIN, GAME_APP_PARAM, TRANSITION_BLACKOUT } from "../../constants";

void obstacleSpriteStore.readyPromise.then(() => {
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
    private tactical: TacticalRenderer;
    private hud = new HUDRenderer();
    private ultWorld = new UltWorldRenderer();
    private renderList = new RenderList();
    /** 本幀貼地鋪設特效（VFXRenderer 登記、BridgeDrape 記錄成員；RenderSpec §9） */
    private groundDrape = new GroundDrapeLayer();
    /** 每幀單位快照；唯一寫入者是 build（prepareWorld），其餘只讀 */
    private frames = new UnitFrameStore();
    /** 屍體擊飛滑出已塌陷地塊就墜落用；與 _cachedTerrainH 同生命週期 */
    private _hasGround: ((q: number, r: number) => boolean) | null = null;
    private bridgeView: (Omit<BridgeInputs, 'isTileValid'> & { isTileValid: BridgeInputs['isTileValid'] }) | null = null;
    private _isTileValid: ((q: number, r: number) => boolean) | null = null;

    // [FIX] 避免每幀重建 closure，只在 engine 實例變更時重建
    private _cachedTerrainH: ((q: number, r: number) => number) | null = null;
    private _terrainHEngine: GameEngine | null = null;
    /** 本幀漂浮位移的時間；非漂浮地形為 null。繪製用地面高度讀它（見 prepareWorld） */
    private _floatT: number | null = null;
    
    // Scratch structures to eliminate per-frame allocations
    private _viewportScratch: { width: number; height: number; camera: Camera } = {
        width: 0,
        height: 0,
        camera: { x: 0, y: 0, zoom: 1 },
    };

    // Transition State managed internally (SSOT)
    private transitionT: number = 0;
    private transitionPhase: 'IN' | 'OUT' | 'IDLE' = 'IDLE';
    /** 轉場黑幕不透明度 0～1：OUT 往 1、其他往 0，速度 1/TRANSITION_BLACKOUT.FADE_S（唯一寫入者 update） */
    private blackout = 0;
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
        }
    }

    public update(dt: number, interpAlpha = 1) { 
        this.interpAlpha = interpAlpha;

        // Animation Logic moved from GameCanvas to here
        if (this.transitionPhase !== 'IDLE') {
            // 進場：T 在「進場時間 − 定格時間」走到 1，之後 IDLE 邊界的落地位移早已是 0，沒有跳變；
            // 退場維持較慢的節奏（它在 T 走完前就被計時器切成進場）。
            const speed = this.transitionPhase === 'IN'
                ? 1000 / (GAME_APP_PARAM.TRANSITION_IN_MS - GAME_APP_PARAM.TRANSITION_IN_SETTLE_MS)
                : GAME_APP_PARAM.TRANSITION_OUT_SPEED;
            this.transitionT = Math.min(1.0, this.transitionT + dt * speed);
        } else {
            this.transitionT = 0;
        }

        const blackoutTarget = this.transitionPhase === 'OUT' ? 1 : 0;
        const blackoutStep = dt / TRANSITION_BLACKOUT.FADE_S;
        this.blackout = blackoutTarget > this.blackout
            ? Math.min(blackoutTarget, this.blackout + blackoutStep)
            : Math.max(blackoutTarget, this.blackout - blackoutStep);
    }

    /**
     * 疊層與 HUD（世界之上）：戰術疊層、血條與文字、玩家箭頭、導播框、除錯字。
     * 畫在疊於 GL 畫布上的透明 2D 畫布；進來時 ctx 的變換是「只乘過 dpr」，UnitFrame 已由 prepareWorld 建好。
     */
    public drawOverlays(ctx: CanvasRenderingContext2D, engine: GameEngine, camera: Camera, highlight: Agent | null, fps: number, hoveredHex: Hex | null, battleTime: number, realTime: number, lW: number, lH: number): void {
        RenderStats.begin('overlay+hud');
        ctx.save();
        this.renderer.camera.applyTransform(ctx, lW, lH);
        this.tactical.drawOverlay(ctx, engine, highlight, this.renderer.grid, realTime, this.frames, hoveredHex);
        const alertBox = this.hud.draw(ctx, this.renderer.hud, this.frames, highlight, battleTime, activeAlert(engine.state.isLastStand, engine.battleTime), engine.director.topBar);
        // 玩家單位頭上的箭頭畫在血條之上（契約 G3）；沒有玩家單位時不畫任何東西
        this.tactical.drawPlayerArrows(ctx, engine, realTime, this.frames);
        ctx.restore(); 

        // 導播攝影機框（DIRECTOR_CAM_FEED、TRK_ID）是展示與手動觀戰的裝飾；PLAY 有自己的 HUD，不畫
        if (engine.directorTargetId && !engine.matchFlow?.isPlay) {
            this.tactical.drawHUD(ctx, engine, lW, lH, realTime, alertBox);
        }
        RenderStats.end('overlay+hud');
        this.tactical.drawDebug(ctx, fps);
    }

    /** 轉場黑幕（最上層、只在轉場中） */
    public drawBlackout(ctx: CanvasRenderingContext2D, pW: number, pH: number): void {
        if (this.blackout <= 0) return;
        ctx.save();
        ctx.resetTransform();
        ctx.globalAlpha = this.blackout;
        ctx.fillStyle = TRANSITION_BLACKOUT.COLOR;
        ctx.fillRect(0, 0, pW, pH);
        ctx.restore();
    }

    /**
     * 畫家橋（engine/renderers/bridge/BridgeCapture，和 Render3D 一起延後載入）要的這一幀的東西：prepareWorld 排好的 op、
     * 單位快照、這一幀登記好的貼地鋪設、狀態零件層、單位的繪製入口、格子還在不在。唯讀；下一次 prepareWorld 會覆寫。
     */
    public get isTransitioning(): boolean { return this.transitionPhase !== 'IDLE'; }

    public bridgeInputs(): BridgeInputs {
        const inputs = this.bridgeView ??= {
            ops: this.renderList,
            frames: this.frames,
            drape: this.groundDrape,
            status: this.renderer.statusOrchestrator,
            ultWorld: this.ultWorld,
            units: this.renderer.unit,
            isTileValid: null,
        };
        inputs.isTileValid = this._isTileValid;
        return inputs;
    }

    /**
     * prepareWorld 排好序的這一幀 op（唯讀）。3D 的地塊讀其中的 TERRAIN op：位置、轉場位移、漂浮、崩塌
     * 都已經在 op 裡（GridRenderStrategy），不另外算（RenderSpec §15）。下一次 prepareWorld 會覆寫。
     */
    public get worldOps(): RenderOpsView {
        return this.renderList;
    }

    /**
     * 這一幀的世界資料：繪製用地面高度、UnitFrame、排好序的 RenderList、貼地鋪設登記。只建資料，不畫。
     * 每一幀從這裡開始；lW、lH 是畫布的邏輯尺寸。
     */
    public prepareWorld(engine: GameEngine, camera: Camera, hoveredHex: Hex | null, t: number, lW: number, lH: number): void {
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

        this.frames.build(engine.agents, terrainH, engine.mapConfig, this.transitionT, this.transitionPhase, this._hasGround ?? undefined, t, this.interpAt(engine.state.time.tick));
        this.tactical.submitRenderables(this.renderList, engine, hoveredHex, this.transitionT, this.transitionPhase, t);
        this._viewportScratch.width = lW;
        this._viewportScratch.height = lH;
        this._viewportScratch.camera = camera;
        this.renderer.vfxRenderer.submitRenderables(this.renderList, engine, this.renderer.vfx, this.groundDrape, terrainH, engine.mapConfig, this.transitionT, this.transitionPhase, this._viewportScratch);
        this.renderer.unit.submitRenderables(this.renderList, this.frames, t, this.groundDrape);
        this.renderList.sort();
    }
}
