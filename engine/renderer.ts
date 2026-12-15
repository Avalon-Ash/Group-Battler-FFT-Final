
// ╔══════════════════════════════════════════════════════════╗
// ║  GameRenderer — 渲染器根節點（Facade）                   ║
// ║  職責：持有 VFXSystem、RenderPipeline、HUD 的實例        ║
// ║  [ARCH] 視覺主體 SSOT：data/units/appearance/ (Profile)  ║
// ║  [ARCH] engine.vfx getter 指向此處的 this.vfx            ║
// ║  [ARCH] draw 依 ?r3d=1 選用舊的 RenderPipeline 或新的    ║
// ║  engine/render3d/Render3D（ADR 0037）；update 不分新舊。 ║
// ╚══════════════════════════════════════════════════════════╝

import { Agent, GameEngine } from "./game";
import { Hex, GameEvent, Skill, EventMap, UICommand } from "../types";
import { UI_SETTINGS } from "../constants";
import { UnitShatter } from "./presentation/visuals/effects/UnitShatter";
import { GridSystem } from "./systems/grid";
import { VFXSystem } from "./presentation/vfx";
import { VFXRenderer } from "./presentation/vfx/render";
import { UnitRenderSystem } from "./presentation/unit";
import { HUDSystem } from "./presentation/hud";
import { CameraSystem } from "./presentation/CameraSystem";
import type { Camera, CameraSafeFrame } from "../types";
import { VisualSystem } from "./presentation/VisualSystem";
import { RenderPipeline } from "./renderers/RenderPipeline";
import { StatusOrchestrator } from "./renderers/status/StatusOrchestrator"; 
import { SequenceSystem } from "./presentation/visuals/SequenceSystem"; 
import { TacticalRenderer } from "./renderers/tactical";

import { PointerProjector } from "./math/PointerProjector";
import { HexUtils } from "./utils";
import { effectiveTimeScale } from "./core/FixedStep";
import { getRender3D, isRender3DRequested, setRender3DHost } from "./render3d/Render3DGate";

export { Camera };

export class GameRenderer {
    public tactical: TacticalRenderer = new TacticalRenderer();
    public grid: GridSystem = new GridSystem();
    public vfx: VFXSystem = new VFXSystem();
    public vfxRenderer: VFXRenderer = new VFXRenderer();
    public unit: UnitRenderSystem = new UnitRenderSystem();
    public statusOrchestrator: StatusOrchestrator = new StatusOrchestrator(); 
    public hud: HUDSystem = new HUDSystem();
    public camera: CameraSystem = new CameraSystem();
    public sequences: SequenceSystem = new SequenceSystem();
    private visualSystem: VisualSystem = new VisualSystem();
    private pipeline: RenderPipeline;
    /**
     * 世界是不是畫在主畫布下面的另一張畫布（新渲染器）。是的話主畫布要建成透明的，
     * 並且要有一個宿主元素交給 attachWorldHost。
     */
    public readonly worldBehind: boolean = isRender3DRequested();
    
    constructor() {
        this.grid.spatialCache = this.tactical.gridCache;
        this.pipeline = new RenderPipeline(this);
    }
    
    private boundEngine: GameEngine | null = null;

    // Decoupling: Explicit binding allows us to subscribe to events
    public bind(engine: GameEngine) {
        if (this.boundEngine === engine) return;
        
        // Unbind previous if exists
        if (this.boundEngine) {
            this.boundEngine.bus.off('GAME_RESET', this.handleReset);
            this.boundEngine.bus.off('GAME_CLEAR', this.handleReset);
            this.boundEngine.bus.off('ENV_UPDATE', this.handleReset);
            this.boundEngine.bus.off('REPLAY_SEEKED', this.handleResync);
            this.boundEngine.bus.off('CAMERA_SHAKE', this.handleShake);
            this.boundEngine.bus.off('CAMERA_MOVE', this.handleCameraMove);
            this.boundEngine.bus.off('AGENT_RESET', this.handleAgentReset);
            this.boundEngine.bus.off('AGENT_DIED', this.handleAgentDied);
            this.boundEngine.bus.off('UI_COMMAND', this.handleUICommand);
            this.vfx.unbind();
        }

        this.boundEngine = engine;
        
        // Bind new
        this.boundEngine.bus.on('GAME_RESET', this.handleReset);
        this.boundEngine.bus.on('GAME_CLEAR', this.handleReset);
        this.boundEngine.bus.on('ENV_UPDATE', this.handleReset);
        this.boundEngine.bus.on('REPLAY_SEEKED', this.handleResync);
        this.boundEngine.bus.on('CAMERA_SHAKE', this.handleShake);
        this.boundEngine.bus.on('CAMERA_MOVE', this.handleCameraMove);
        this.boundEngine.bus.on('AGENT_RESET', this.handleAgentReset);
        this.boundEngine.bus.on('AGENT_DIED', this.handleAgentDied);
        this.boundEngine.bus.on('UI_COMMAND', this.handleUICommand);
        this.vfx.bind(this.boundEngine);
    }

    private handleReset = () => {
        this.reset();
    }

    /** 回放快轉結束（REPLAY_SEEKED）：丟掉暫態、依目前模擬狀態重建；鏡頭留在原地，每次 undo 才不會跳 */
    private handleResync = () => {
        this.resync();
    }

    private handleShake = (data: { intensity: number }) => {
        this.camera.addTrauma(data.intensity);
    }

    private handleCameraMove = (data: { x: number, y: number, zoom: number, safe?: CameraSafeFrame }) => {
        this.camera.setSafeFrame(data.safe ?? null);
        this.camera.setDirectorTarget(data.x, data.y, data.zoom);
    }

    private handleUICommand = (cmd: UICommand) => {
        if (cmd.type === 'SET_CAMERA_TUNING') {
            if (typeof cmd.followStiffness === 'number' && Number.isFinite(cmd.followStiffness)) {
                this.camera.followStiffness = Math.max(UI_SETTINGS.CAMERA_STIFFNESS.min, Math.min(UI_SETTINGS.CAMERA_STIFFNESS.max, cmd.followStiffness));
            }
            if (typeof cmd.zoomStiffness === 'number' && Number.isFinite(cmd.zoomStiffness)) {
                this.camera.zoomStiffness = Math.max(UI_SETTINGS.CAMERA_STIFFNESS.min, Math.min(UI_SETTINGS.CAMERA_STIFFNESS.max, cmd.zoomStiffness));
            }
        } else if (cmd.type === 'CAMERA_ZOOM') {
            if (typeof cmd.zoom === 'number' && Number.isFinite(cmd.zoom)) {
                this.camera.applyZoom(cmd.zoom);
            }
        } else if (cmd.type === 'SET_DIRECTOR_ENABLED') {
            // 導播關掉就不再送 CAMERA_MOVE：安全框不留在舊位置把鏡頭鎖住
            if (!cmd.enabled) this.camera.setSafeFrame(null);
        } else if (cmd.type === 'CAMERA_RESET_ZOOM') {
            this.camera.resetZoomControl();
        } else if (cmd.type === 'CAMERA_PAN') {
            if (typeof cmd.dx === 'number' && Number.isFinite(cmd.dx) && typeof cmd.dy === 'number' && Number.isFinite(cmd.dy)) {
                this.camera.applyPanOffset(cmd.dx, cmd.dy);
            }
        } else if (cmd.type === 'CAMERA_SNAP') {
            if (typeof cmd.x === 'number' && Number.isFinite(cmd.x) && typeof cmd.y === 'number' && Number.isFinite(cmd.y)) {
                const z = (typeof cmd.zoom === 'number' && Number.isFinite(cmd.zoom)) ? cmd.zoom : this.camera.zoom;
                this.camera.snapTo(cmd.x, cmd.y, z);
            }
        } else if (cmd.type === 'SET_VIEWPORT') {
            if (typeof cmd.width === 'number' && Number.isFinite(cmd.width) && typeof cmd.height === 'number' && Number.isFinite(cmd.height) && cmd.height > 0) {
                if (this.boundEngine) {
                    this.boundEngine.screenW = cmd.width;
                    this.boundEngine.screenH = cmd.height;
                    this.boundEngine.screenAspect = cmd.width / cmd.height;
                }
            }
        }
    }

    private handleAgentDied = (data: EventMap['AGENT_DIED']) => {
        UnitShatter.spawn(this.vfx, data.agent, data.groundZ, data.impactX, data.impactY);
    }

    private handleAgentReset = (data: { agentId: string }) => {
        if (this.vfx) {
            this.vfx.agentVFX.clearAgent(data.agentId);
            const particles = this.vfx.state.particles;
            for (let i = particles.length - 1; i >= 0; i--) {
                if (particles[i].ownerId === data.agentId) {
                    particles[i].life = -1;
                }
            }
        }
    }

    public reset() {
        this.resync();
        this.camera.reset();
    }

    /** reset 除了鏡頭以外的部分：特效、HUD、視覺狀態、地塊快取、戰術層、序列 */
    public resync() {
        this.vfx.reset();
        this.hud.reset();
        this.visualSystem.reset();
        this.grid.reset(); 
        this.tactical.reset();
        this.sequences.clear();
    }


    
    public getTerrainHeight(q: number, r: number, engine: GameEngine): number { return this.grid.getTerrainHeight(q, r, engine); }
    
    public getHexAtScreenPoint(
        canvasX: number, 
        canvasY: number, 
        canvasWidth: number, 
        canvasHeight: number, 
        camera: Camera, 
        engine: GameEngine
    ): Hex | null {
        const worldPt = PointerProjector.canvasToWorld(
            canvasX, canvasY, canvasWidth, canvasHeight, camera
        );
        return this.grid.getHexAtWorldPoint(worldPt.x, worldPt.y, engine);
    }

    /**
     * @param interpAlpha 畫面插值（契約 R1）：這一幀落在最後一個模擬 tick 之後的比例（遊戲迴圈的累加餘量／步長）。
     * 省略＝1＝畫最新狀態（工具、保真基準）。
     */
    public update(dt: number, engine: GameEngine, externalCameraRef?: { current: { x: number; y: number; zoom: number } | null }, interpAlpha = 1): void {
        // 轉場階段由對局流程持有（契約 R2），每幀從引擎讀；沒有流程（工具、測試）就是 IDLE
        this.pipeline.setTransitionPhase(engine.matchFlow?.transition ?? 'IDLE');

        // 1. Camera Update (Always RealTime for smoothness)
        this.camera.update(dt);
        
        if (externalCameraRef?.current) {
            externalCameraRef.current.x = this.camera.x;
            externalCameraRef.current.y = this.camera.y;
            externalCameraRef.current.zoom = this.camera.zoom;
        }

        // 2. SSOT Time Calculation
        // Simulation Time Delta = Real DT * TimeScale (0 if paused)
        // 表現層拆時間和固定步長用同一個倍率（瞄準中放慢，ADR 0025），特效才會跟著變慢
        const simDt = engine.isRunning ? dt * effectiveTimeScale(engine.state) : 0;
        const battleTime = engine.battleTime; // SSOT from Logic

        // 3. Sequence System (Logic Driven)
        this.sequences.update(engine, this.vfx);

        // 4. Render Pipeline (Transitions)
        this.pipeline.update(dt, engine, interpAlpha);
        
        // 5. VFX System (Time Dilation Applied)
        // Ambience and Particles now move in sync with game speed (Bullet Time ready)
        // NEW: Pass 'engine' so VFXSystem can read Agent states for dust/status effects
        this.vfx.update(
            simDt, 
            battleTime, 
            engine.currentScene.ambientType, 
            (x, y) => {
                // (x, y) 是粒子在地面的足跡（VFXPhysics 傳 p.y * ISO_SCALE_Y），直接依足跡取格。
                // 不用 getHexAtWorldPoint：那是螢幕點選，會沿高度找「視覺上蓋住該點」的格子，
                // 目標站在高台時會取到前方較低的格子，地面特效因此落在目標前下方。
                const hex = HexUtils.fromPx(x, y, engine.mapConfig);
                
                // [FIX] 特效打穿網格掉下去問題：
                // 如果該地塊正在崩塌，它的 isValid 會是 false，導致特效直接穿透。
                // 這裡我們攔截崩塌中的地塊，將其視為 valid，並回傳其動態高度 (h + z)
                const key = `${hex.q},${hex.r}`;
                const collapsing = engine.zones.collapsingTiles.get(key);
                if (collapsing) {
                    return {
                        height: collapsing.h + collapsing.z,
                        isValid: true
                    };
                }

                return {
                    height: this.grid.getTerrainHeight(hex.q, hex.r, engine),
                    isValid: engine.map.isValid(hex.q, hex.r)
                };
            },
            engine 
        );

        // 6. HUD System (Always RealTime, UI should not freeze)
        this.hud.update(dt, engine);
    }

    public processVisualEvents(events: GameEvent[]): void {
        if (!this.boundEngine) return;
        this.visualSystem.flush(events, this.boundEngine, this.vfx, this.hud, this.grid, this.camera, this.sequences);
    }

    public processEventsWithEngine(events: GameEvent[], engine: GameEngine): void { 
        this.visualSystem.flush(events, engine, this.vfx, this.hud, this.grid, this.camera, this.sequences); 
    }
    
    /** 新渲染器的 GL 畫布放進這個元素（疊在主畫布下面）；元素被拿掉時傳 null */
    public attachWorldHost(el: HTMLElement | null): void {
        setRender3DHost(el);
    }

    public draw(ctx: CanvasRenderingContext2D, engine: GameEngine, camera: Camera, highlight: Agent | null, fps: number, hoveredHex: Hex | null, hoveredSkill: Skill | null, battleTime: number, realTime: number): void {
        const r3d = getRender3D();
        if (r3d === null) {
            this.pipeline.draw(ctx, engine, camera, highlight, fps, hoveredHex, hoveredSkill, battleTime, realTime);
        } else if (r3d === 'pending') {
            // 新渲染器還在載入：主畫布保持透明，不閃過舊世界
            ctx.resetTransform();
            ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        } else {
            r3d.draw(ctx, this, this.pipeline, engine, camera, highlight, fps, hoveredHex, hoveredSkill, battleTime, realTime);
        }
    }
}
