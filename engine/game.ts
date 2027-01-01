
// ╔══════════════════════════════════════════════════════════════════╗
// ║  GameEngine — 引擎主控制器（核心入口）                           ║
// ║  職責：tick 主迴圈、系統初始化、Agent 生命週期派發               ║
// ║  [ARCH] engine.vfx 為 getter，指向 engine.renderer.vfx           ║
// ║                                                                  ║
// ║  [事件通道（ADR 0027）]                                          ║
// ║  1. 視覺事件 → engine.events[] / pushEvent（每次新建物件）:      ║
// ║     - tick 結尾批次交給表現層（HUD、VFX、序列）與音訊            ║
// ║     - 不帶任何模擬邏輯                                           ║
// ║  2. engine.bus（型別見 EventMap）只做通知:                       ║
// ║     - 訂閱者是表現層、音訊、UI；模擬層只收 UI_COMMAND            ║
// ║     - 改別的系統擁有的狀態，直接呼叫擁有者開的 API               ║
// ╚══════════════════════════════════════════════════════════════════╝

import { factorySkills } from "./core/MatchSnapshot";
import type { MatchFlowSystem } from "./systems/match/MatchFlowSystem";
import { SCENE_DB } from "../data/scenes";
import { LogEntry, NodeState, Role, Skill, Team, Projectile, GameEvent, GameEventType, SceneTheme, Hex, MovementType, LogActionType, GlobalSessionState, ZoneConfig, BattleSetup, SpatialHazard, SpatialProvider, Point, AimState } from "../types";
import { HexUtils, MapConfig } from "./utils";
import { AUDIO, BT_RULES, DEFAULT_HEX_LAYOUT, DEFAULT_ZONE_CONFIG, SCREEN_CONSTANTS, UI_SETTINGS } from "../constants";
import { Agent } from "./core/Agent";
import { resetAgent, saveAgentState } from "./core/AgentLifecycle";
import { MovementSystem } from "./systems/movement";
import { PhysicsSystem } from "./systems/PhysicsSystem"; 
import { CombatSystem } from "./systems/combat";
import { MapSystem } from "./systems/map";
import { seedSimulation } from "./math/rng";
import { HazardSystem } from "./systems/HazardSystem"; 
import { AISystem } from "./systems/ai";
import { AgentManager } from "./systems/agentManager";
import { AnnouncerSystem } from "./systems/AnnouncerSystem"; 
import { DirectorSystem } from "./presentation/DirectorSystem"; 
import { BattleLogger } from "./systems/BattleLogger"; 
import { TimeSystem } from "./systems/TimeSystem"; 
import { VictorySystem } from "./systems/VictorySystem"; 
import { ZoneSystem } from "./systems/ZoneSystem"; 
import { EventBus } from "./events/EventBus";
import { createGameEvent } from "./events/GameEventPool";
import type { GameEventOpts } from "./events/GameEventPool"; 
import { CooldownSystem } from "./systems/status/CooldownSystem";
import { EffectSystem } from "./systems/status/EffectSystem";
import { ControlSystem } from "./systems/status/ControlSystem";
import { AnimationSystem } from "./presentation/AnimationSystem";
import { validateAllVFXBindings } from "./systems/VFXValidator";
import { UICommandSystem } from "./systems/ui/UICommandSystem";
import { CommandQueue } from "./core/CommandQueue";
import { AudioSystem } from "./systems/audio/AudioSystem";
import { engineAudioField } from "./systems/audio/audioField";
import type { GameRenderer } from "./renderer";

export { Agent };

export const VICTORY_PHASE_DURATION = 0.5;

/** 建構選項。audio: false＝不建立 AudioSystem（無畫面工具、測試、回放用的第二顆引擎） */
export interface GameEngineOptions {
    audio?: boolean;
}

export class GameEngine implements SpatialProvider {
    public agents: Agent[] = [];
    public initialRoster: Agent[] = [];
    public projectiles: Projectile[] = [];
    
    private _entityCounter: number = 0;

    public state = {
        director: { targetId: null as string | null },
        spatialHazards: [] as SpatialHazard[],
        victory: { victoryTimer: 0, winningTeam: null as Team | null, winnerId: null as string | null, isFinishing: false },
        /** tick：已跑完的 tick 數（唯一寫入者 TimeSystem.tick；restart／clear 歸零），指令紀錄用它定位 */
        time: { battleTime: 0, tick: 0, timeScale: 1.0, targetTimeScale: 1.0 },
        /** [契約 P2] 正在選目標（ADR 0025）：唯一寫入者 UICommandSystem（SET_AIM；開新的一場、RESET_GAME 取消）。表現層讀它畫高亮，遊戲迴圈讀它放慢；不影響模擬結果 */
        aim: null as AimState | null,
        isLastStand: false,
        finalHex: null as Hex | null
    };

    public sessionState: GlobalSessionState = {
        killStreaks: new Map(),
        sideKills: new Map(),
        firstBloodTriggered: false
    };

    get spatialHazards(): SpatialHazard[] { return this.state.spatialHazards; }
    get battleTime(): number { return this.state.time.battleTime; }
    set battleTime(v: number) { this.state.time.battleTime = v; }
    get timeScale(): number { return this.state.time.timeScale; }
    set timeScale(v: number) { this.state.time.timeScale = v; }
    get targetTimeScale(): number { return this.state.time.targetTimeScale; }
    set targetTimeScale(v: number) { this.state.time.targetTimeScale = v; }
    get victory() { return this.state.victory; }
    get isLastStand(): boolean { return this.state.isLastStand; }
    get isFinalTileOnly(): boolean { return this.state.isLastStand && this.map.mapKeys.size === 1; }
    
    get directorTargetId(): string | null { return this.state.director.targetId; }
    get mapKeys(): Set<string> { return this.map.mapKeys; }
    get obstacles(): Map<string, string> { return this.map.obstacles; }
    get agentMap(): Map<number, Agent> { return this.map.agentMap; }
    get logs(): LogEntry[] { return this.logger.logs; }

    public events: GameEvent[] = [];
    public bus: EventBus = new EventBus();
    public renderer?: GameRenderer; 
    
    // SSOT: engine.vfx is engine.renderer.vfx (確認同一實例)
    public get vfx() { return this.renderer?.vfx; }

    public isRunning: boolean = false;
    /** 選主角技能試演中（唯一寫入者 UICommandSystem 的 SET_REHEARSAL_MODE）：不判勝負、不縮圈、不播報、不寫戰績與回放 */
    public isRehearsal: boolean = false;
    public mapVersion: number = 0; 
    
    public screenAspect: number = SCREEN_CONSTANTS.DEFAULT_ASPECT;
    public screenW: number = SCREEN_CONSTANTS.DEFAULT_WIDTH;
    public screenH: number = SCREEN_CONSTANTS.DEFAULT_HEIGHT;

    public mapConfig: MapConfig = { w: 12, h: 8, offsetX: 0, offsetY: 0, layout: DEFAULT_HEX_LAYOUT };
    public zoneConfig: ZoneConfig = { ...DEFAULT_ZONE_CONFIG };
    /** 開局陣營設定（唯一寫入者 UICommandSystem；useGameApp 生成單位時讀） */
    public battleSetup: BattleSetup = {
        factions: UI_SETTINGS.BATTLE_FACTIONS.default,
        unitsPerFaction: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.default,
    };
    public currentScene: SceneTheme = SCENE_DB[0];
    /** 這顆引擎自己的技能庫（出廠副本；UPDATE_SKILL 改這裡，不改出廠值也不影響別的引擎） */
    public skillDB: Skill[] = factorySkills();
    
    public movement: MovementSystem = new MovementSystem();
    public physics: PhysicsSystem = new PhysicsSystem(); 
    public combat: CombatSystem = new CombatSystem();
    public map: MapSystem = new MapSystem();
    public hazardSystem: HazardSystem = new HazardSystem();
    public ai: AISystem = new AISystem();
    public agentManager: AgentManager = new AgentManager();
    public announcer: AnnouncerSystem = new AnnouncerSystem(); 
    public director: DirectorSystem = new DirectorSystem();
    public logger: BattleLogger = new BattleLogger(); 
    public victorySystem: VictorySystem = new VictorySystem(); 
    /** 對局流程（契約 R2）。由組裝層建立，建構時自己掛上來；沒有流程（工具、多數測試）是 null */
    public matchFlow: MatchFlowSystem | null = null;
    public zones: ZoneSystem = new ZoneSystem(); 
    public cooldowns: CooldownSystem = new CooldownSystem();
    public effects: EffectSystem = new EffectSystem();
    public controls: ControlSystem = new ControlSystem();
    public animation: AnimationSystem = new AnimationSystem();
    public timeSystem: TimeSystem = new TimeSystem();
    /** 遊戲指令佇列與紀錄（唯一的寫入者 UICommandSystem） */
    public commands: CommandQueue = new CommandQueue();
    public uiCommands: UICommandSystem = new UICommandSystem(this);
    public audio?: AudioSystem;

    constructor(options: GameEngineOptions = {}) {
        validateAllVFXBindings(this.skillDB);
        this.director.bind(this);
        this.map.randomizeEnvironment(this);

        // [AUDIO] S0b: 遵守 ?mute 守則，靜音時完全不建立 AudioSystem / AudioEngine
        const loc = typeof window !== 'undefined' ? window.location : (typeof globalThis !== 'undefined' ? (globalThis as { location?: Location }).location : undefined);
        const isMuted = loc && loc.search ? new URLSearchParams(loc.search).has(AUDIO.QUERY_MUTE_KEY) : false;
        if (!isMuted && options.audio !== false) {
            this.audio = new AudioSystem(this.bus, { field: engineAudioField(this) });
        }
    }

    /** 重設模擬隨機流（與表現層的隨機流完全分離；工具／重播在每個場景前呼叫）。 */
    public seedSimulation(seed: number): void { seedSimulation(seed); }

    public nextId(prefix: string = 'ENT'): string {
        this._entityCounter++;
        return `${prefix}-${this._entityCounter.toString().padStart(4, '0')}`;
    }

    /** 實體流水號目前用到哪（開戰快照記下它，契約 S2） */
    public get entityCounter(): number { return this._entityCounter; }

    /** 還原開戰快照時把流水號接回去（唯一呼叫者 engine/core/MatchSnapshot.ts 的 restoreMatch） */
    public restoreEntityCounter(n: number): void { this._entityCounter = n; }

    public addAgent(team: Team, q: number, r: number, hpOverride?: number, roleOverride?: Role) { 
        return this.agentManager.addAgent(this, team, q, r, hpOverride, roleOverride); 
    }
    public isValid(q: number, r: number) { return this.map.isValid(q, r); }
    public isBlocked(q: number, r: number, ignoreId?: string, movementType: MovementType = MovementType.GROUND) { return this.map.isBlocked(q, r, this, ignoreId, movementType); }
    public isValidHash(h: number) { return this.map.isValidHash(h); }
    public hasObstacle(q: number, r: number) { return this.map.hasObstacle(q, r); }
    public hasObstacleHash(h: number) { return this.map.hasObstacleHash(h); }
    public getTerrainHeight(q: number, r: number) { 
        const key = `${q},${r}`;
        const collapsing = this.zones.collapsingTiles.get(key);
        if (collapsing) {
            return collapsing.h + collapsing.z; // Return dynamic height as it falls
        }
        return this.map.getTerrainHeight(q, r); 
    }
    public getObstacleTypeHash(h: number): string | undefined { return this.map.obstacles.get(HexUtils.key(HexUtils.unhash(h))); }
    public getAgentHash(h: number): Agent | undefined { return this.map.agentMap.get(h); }
    public getMapConfig(): MapConfig { return this.mapConfig; }
    public getAgents(): Agent[] { return this.agents; }
    public isWarningTile(key: string): boolean { return this.map.warningTiles.has(key); }
    public isCollapsingSoon(key: string): boolean {
        return this.map.warningTiles.has(key) && this.zones.shrinkTimer <= BT_RULES.WARNING_ENTER_MIN_S;
    }
    public getSpatialHazardsAt(q: number, r: number): SpatialHazard[] {
        return this.state.spatialHazards.filter(h => h.cells.some(c => c.q === q && c.r === r));
    }

    public getTileDepth(q: number, r: number): number { return this.zones.getTileDepth(q, r); }
    public getCurrentShrinkLevel(): number { return this.zones.currentShrinkLevel; }

    public randomizeEnvironment() { 
        this.state.spatialHazards = []; 
        this.map.randomizeEnvironment(this); 
        this.bus.emit('ENV_UPDATE', {});
    }
    
    public rebuildMap() { 
        this.state.spatialHazards = [];
        this.map.rebuildMap(this); 
        this.bus.emit('ENV_UPDATE', {});
    }

    public removeAgent(q: number, r: number) {
        const agent = this.map.getAgentAt(q, r);
        if (agent) {
            this.agents = this.agents.filter(a => a !== agent);
            this.map.unregisterAgent(agent);
        }
    }

    public getAgentAt(q: number, r: number): Agent | undefined {
        return this.map.getAgentAt(q, r);
    }

    public updateAgentPosition(agent: Agent, newQ: number, newR: number) {
        this.map.updateAgentPosition(agent, newQ, newR, this);
    }

    /**
     * 視覺事件管線：將事件放入池化佇列，於 tick 結尾批次發送給 VisualSystem。
     * 系統間通知請走 this.bus.emit()。
     */
    public pushEvent(type: GameEventType, pos: Point, opts: GameEventOpts = {}) {
        const evt = createGameEvent(type, pos, opts);
        this.events.push(evt);
    }

    public play() {
        if (this.isRunning) return;
        // 暫停後繼續：只恢復運轉，不碰模擬狀態（契約 S3：暫停、繼續不影響模擬，回放時觀看者可以暫停）。
        // 以前這裡也會重跑開局重設：戰鬥時間歸零、清掉戰鬥紀錄、重建 AI。暫停中生成、換技能的單位由各自的指令備妥（battleStarted）
        if (this.battleStarted) {
            this.isRunning = true;
            return;
        }
        this.initialRoster = [...this.agents];
        this.agents.forEach(a => saveAgentState(a));
        this.state.time.battleTime = 0;
        this.logger.clear();
        this.victorySystem.reset(this);
        this.effects.reset();
        this.combat.reset(this);

        this.sessionState.killStreaks.clear();
        this.sessionState.sideKills.clear();
        this.sessionState.firstBloodTriggered = false;
        this.log(null, 'SYSTEM', '開始', null, '戰鬥分析開始');
        this.bus.emit('GAME_START', { sceneId: this.currentScene.id });
        this.map.clearAgents();
        this.agents.forEach(a => {
            AgentManager.prepareForBattle(a, this);
            if (a.hp > 0) this.map.registerAgent(a);
        });
        this.isRunning = true;
    }

    public stop() { this.isRunning = false; }

    public restart() {
        this.stop();
        this.agents = [...this.initialRoster];
        this.victorySystem.reset(this);
        this.effects.reset();
        this.combat.reset(this);
        this.zones.reset(this);
        this.state.isLastStand = false;
        this.state.finalHex = null;
        this.state.time.battleTime = 0;
        this.state.time.tick = 0;
        this.state.time.timeScale = 1.0;
        this.state.time.targetTimeScale = 1.0;
        this.map.clearAgents();
        this.state.spatialHazards = []; 
        this.map.rebuildMap(this); // Restore tiles removed by zone system
        this.director.reset(this);
        this.sessionState.killStreaks.clear();
        this.sessionState.sideKills.clear();
        this.sessionState.firstBloodTriggered = false;
        this.agents.forEach(a => {
            resetAgent(a, this.mapConfig);
            AgentManager.applyRoleStats(a, AgentManager.spawnHp(a.role, this), true, this.battleSetup);
            AgentManager.prepareForBattle(a, this, false);
            this.map.registerAgent(a);
        });
        
        this.log(null, 'SYSTEM', '重置', null, '戰場狀態已重置');
        this.bus.emit('GAME_START', { sceneId: this.currentScene.id }); // Use Game Start on restart
    }

    public resetAgent(a: Agent) {
        resetAgent(a, this.mapConfig);
        AgentManager.applyRoleStats(a, AgentManager.spawnHp(a.role, this), true, this.battleSetup);
    }

    public clear(keepScene: boolean = false, skipRebuild: boolean = false) {
        this.stop();
        this._entityCounter = 0; 
        this.agents = [];
        this.initialRoster = [];
        this.combat.reset(this);
        this.map.clearAgents();
        this.state.spatialHazards = []; 
        this.map.obstacles.clear();
        this.map.obstaclesHash.clear();
        this.director.reset(this);
        this.zones.reset(this);
        this.state.isLastStand = false;
        this.state.finalHex = null;
        this.logger.clear();
        this.victorySystem.reset(this); 
        this.effects.reset();
        this.state.time.battleTime = 0;
        this.state.time.tick = 0;
        this.state.time.timeScale = 1.0;
        this.state.time.targetTimeScale = 1.0;
        this.sessionState.killStreaks.clear();
        this.sessionState.sideKills.clear();
        this.sessionState.firstBloodTriggered = false;
        this.commands.resetLog();
        
        if (!skipRebuild) {
            if (!keepScene) this.map.randomizeEnvironment(this); 
            else this.map.rebuildMap(this); 
        }
        this.bus.emit('GAME_CLEAR', {});
    }

    public tick(dt: number) {
        if (!this.isRunning) return;
        // 上一個 tick 的事件已在結尾送完；先清空，指令套用時推進來的事件（例如玩家取消詠唱的 CAST_CANCEL）才會留到這個 tick 結尾送出
        this.events.length = 0;
        // 戰鬥中收到的遊戲指令在 tick 開頭依序套用（engine/core/CommandQueue.ts）；套用後可能已停機
        this.uiCommands.flushQueued();
        if (!this.isRunning) return;
        
        const deadCountBefore = this.agents.length;
        if (deadCountBefore > 0) {
            this.agents = this.agents.filter(a => !a.fullyDead);
        }

        this.timeSystem.update(dt, this);
        // 回放快轉（匯流排靜音）時不跑導播、不送表現層事件；快轉結束由表現層重新同步一次（engine/core/Replay.ts）
        if (!this.fastForwarding) this.director.update(this, dt);
        if (!this.isRehearsal) {
            this.zones.update(dt, this); 
            if (this.victorySystem.check(this)) {
                this.victorySystem.updateFinishing(dt, this);
                this.updateEntities(dt);
                this.flushVisualEvents();
                this.timeSystem.tick(dt, this); // D13: battleTime advances AFTER all systems (matches the old external `battleTime += sdt`)
                return;
            }
        }
        this.updateEntities(dt);
        this.flushVisualEvents();
        this.timeSystem.tick(dt, this); // D13: see above
    }

    /**
     * 這一場已經開戰（運轉中，或跑過 tick 後暫停）。「開戰前／開戰後」只用這一個判斷：
     * 開戰後生成或換技能的單位要當場備妥技能與 AI（開戰前由 play 的 prepareForBattle 統一做）。
     */
    public get battleStarted(): boolean { return this.isRunning || this.state.time.tick > 0; }

    /** 回放快轉中（契約 S3）。狀態只存在匯流排的靜音裡，這裡只讀 */
    public get fastForwarding(): boolean { return this.bus.muted; }

    private flushVisualEvents() {
        // P1: Visual events should be processed at the end of tick
        if (this.events.length > 0 && !this.fastForwarding) {
            for (let i = 0; i < this.events.length; i++) {
                this.bus.emit('GAME_EVENT', this.events[i]);
            }
            if (this.renderer) {
                this.renderer.processVisualEvents(this.events);
            }
        }
    }

    private updateEntities(dt: number) {
        this.physics.update(dt, this);
        for (const a of this.agents) {
            if (a.hp <= 0) {
                this.agentManager.handleDeadState(a, this);
                this.agentManager.updateDeathState(a, dt);
                continue;
            }
            this.cooldowns.update(a, dt);
            this.effects.update(a, dt, this);
            if (a.hp <= 0) continue; // 這個 tick 被持續傷害打死：不再跑控制與移動
            this.controls.update(a, dt, this);
            if (a.isMoving && a.path.length > 0 && a.effects.STUN.remaining <= 0) {
                this.movement.updateMovement(a, dt, this);
            }
            if (a.bt && a.aiUpdateTimer > 0) {
                a.aiUpdateTimer -= dt;
            }
        }
        this.combat.update(dt, this);
        this.movement.applyLastStandPull(dt, this);

        // Run AI tick after combat update so and CD/Cast status is from the current frame
        for (const a of this.agents) {
            if (a.hp <= 0) {
                continue;
            }
            // 有指令的玩家單位每個 tick 都決策（契約 G3）：到了、目標沒了都要當下反應；AI 單位沒有指令，照決策間隔走
            // 試演中只有正在執行指令的主角跑決策：木樁不還手、主角放完也不自動接普攻
            if (a.bt && (!this.isRehearsal || a.order !== null) && (a.aiUpdateTimer <= 0 || a.forceAiUpdate || a.order !== null)) {
                const inDanger = this.isWarningTile(HexUtils.key(a));
                // 只在剛被縮圈預警叫醒時記一次（forceAiUpdate），不是每次決策都記
                if (inDanger && a.forceAiUpdate) {
                    this.log(a, 'SYSTEM', '危險決策', '', `單位處於塌陷區，啟動行為樹決策...`);
                }
                a.bt.tick(a);
                a.aiUpdateTimer = a.aiUpdateInterval;
                a.forceAiUpdate = false;
            }
            // [FIX] Decrement lockout timers after BT tick if needed, but CooldownSystem already does this.
            // Removing redundant decrements to avoid double-taxing the timers.
        }

        this.hazardSystem.update(dt, this); 

        this.movement.resolveStacking(this, this);
        if (!this.isRehearsal) this.announcer.update(dt, this);
        
        // SSOT Enforcement: Animation state is derived last
        this.animation.update(dt, this);
    }
    
    public log(agent: Agent | null, type: LogActionType, actionName: string, targetInfo: string | null, detail: string = '') {
        if (this.isRehearsal) return;
        this.logger.log(this.battleTime, this.battleTime * 10, agent, type, actionName, targetInfo, detail);
    }

    public getEffectiveRange(a: Hex & { jump?: number }, targetQ: number, targetR: number, baseRange: number): number {
        return this.movement.getEffectiveRange(a, targetQ, targetR, baseRange, this);
    }

    public getSkillRange(a: Hex & { jump?: number }, targetQ: number, targetR: number, skill: Pick<Skill, 'range' | 'tag'>): number {
        return this.movement.targeting.getSkillRange(a, targetQ, targetR, skill, this);
    }

    public calculateOptimalTarget(source: Agent, skill: Skill) {
        return this.movement.calculateOptimalTarget(source, skill, this);
    }

    public moveAgentToHex(a: Agent, targetHex: Hex, r: number, speedMult: number = 1.0, isEscaping: boolean = false): NodeState {
        return this.movement.moveAgentToHex(a, targetHex, r, this, speedMult, isEscaping);
    }

    public initiateCast(a: Agent, skillIdx: number): NodeState {
        return this.combat.initiateCast(a, skillIdx, this);
    }

    public updateTarget(a: Agent) {
        this.movement.updateTarget(a, this);
    }

    public destroy(): void {
        this.stop();
        this.matchFlow = null;
        this.uiCommands.destroy();
        if (this.audio) {
            this.audio.destroy();
            this.audio = undefined;
        }
    }
}
