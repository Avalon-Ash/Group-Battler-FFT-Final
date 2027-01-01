import { applyCameraUser } from '../../settings/cameraUser';
import { GameEngine } from '../../game';
import { UICommand, Role, Team } from '../../../types';
import type { GameCommand, Order } from '../../../types';
import { isDeferredWhileRunning, isSimNeutral, isViewCommand } from '../../core/CommandQueue';
import { UI_SETTINGS } from '../../../constants';
import { HexUtils } from '../../utils';
import { SCENE_DB } from '../../../data/scenes';
import { AgentManager } from '../agentManager';
import { sanitizeInsets, sanitizeRect } from '../../math/insets';
import { saveAgentState } from '../../core/AgentLifecycle';
import { buildSkillUpdate, isSkillEditableField } from '../../../data/ui/skillEditor';
import { querySpawnableHexes } from './editorQueries';
import { isCastTarget } from './castTargeting';
import { captureMatch, restoreMatch } from '../../core/MatchSnapshot';
import { clearOrder, orderInterrupts } from '../../core/Orders';
import { applyOrder } from '../orders/OrderIntake';
import { sameSide } from '../../core/Allegiance';
import { stopMovement } from '../movement/MotionCommands';
import { playerCastRefusal } from '../combat/SkillStateMachine';
import { UINT32_RANGE } from '../../math/rng';
import { DISPLAY_OPTIONS } from '../../../constants/displayOptions';
import { setDisplayOption } from '../../settings/DisplayOptions';
import { AudioControls, storedAudioControls } from '../../audio/audioSettings';

type NumericRange = { readonly min: number; readonly max: number };

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clampToRange = (v: number, range: NumericRange): number =>
    Math.max(range.min, Math.min(range.max, v));

/**
 * 新的一場的模擬流種子（uint32）。全專案唯一允許用 crypto／Math.random 取模擬種子的地方（契約 S2）：
 * 種子寫回 START_GAME 指令再記錄，之後的一切都由它決定。
 */
function freshSeed(): number {
    const c = globalThis.crypto;
    if (c && typeof c.getRandomValues === 'function') return c.getRandomValues(new Uint32Array(1))[0];
    return Math.floor(Math.random() * UINT32_RANGE) >>> 0;
}

/**
 * UICommandSystem — Single Mutation Gate for UI -> Engine writes.
 * Subscribes to UI_COMMAND events on engine.bus, validates parameters,
 * and applies state changes or emits corresponding engine events.
 */
export class UICommandSystem {
    private engine: GameEngine;

    constructor(engine: GameEngine) {
        this.engine = engine;
        this.engine.bus.on('UI_COMMAND', this.handleCommand);
    }

    public destroy(): void {
        this.engine.bus.off('UI_COMMAND', this.handleCommand);
    }

    /**
     * 匯流排入口。ViewCommand 立即套用、不記錄；GameCommand 在戰鬥中排到下一個 tick 開頭（flushQueued），
     * 其餘情況立即套用。立即套用前先清掉佇列，保持指令的先後順序（engine/core/CommandQueue.ts）。
     */
    public handleCommand = (cmd: UICommand): void => {
        if (!cmd || typeof cmd !== 'object') return;
        if (isViewCommand(cmd)) {
            this.apply(cmd);
            return;
        }
        // 回放進行中只吃紀錄裡的指令；暫停、繼續、倍率照常（契約 S3，engine/core/Replay.ts）
        if (this.engine.commands.blocksExternal && !isSimNeutral(cmd)) return;
        if (this.engine.isRunning && isDeferredWhileRunning(cmd)) {
            this.engine.commands.enqueue(cmd);
            return;
        }
        this.flushQueued();
        this.applyGame(cmd);
    };

    /** 依序套用排隊中的 GameCommand（GameEngine.tick 開頭呼叫）。瞄準的單位已倒下、換人控制或移除時，順便結束瞄準（不然觸控的慢動作會留到這一場打完） */
    public flushQueued(): void {
        const { state } = this.engine;
        if (state.aim && !this.playerUnit(state.aim.agentId)) state.aim = null;
        if (this.engine.commands.pendingCount === 0) return;
        for (const cmd of this.engine.commands.drain()) this.applyGame(cmd);
    }

    private applyGame(cmd: GameCommand): void {
        // 開新的一場沒給種子：在這裡產生並寫回指令，紀錄裡的 START_GAME 一定帶種子
        const applied: GameCommand = cmd.type === 'START_GAME' && cmd.seed === undefined && this.startsNewMatch()
            ? { ...cmd, seed: freshSeed() }
            : cmd;
        if (!this.engine.isRehearsal && applied.type !== 'SET_REHEARSAL_MODE') {
            this.engine.commands.record(this.engine.state.time.tick, applied);
        }
        this.apply(applied);
    }

    /**
     * START_GAME 是開新的一場（還沒跑過任何 tick），還是暫停後繼續（togglePlay 用 STOP／START 暫停）。
     * 只有開新的一場才擷取快照、播種；繼續只是恢復運轉。
     */
    private startsNewMatch(): boolean {
        return !this.engine.battleStarted;
    }

    /** 沒有音訊系統（?mute、無畫面工具）時，設定仍要存得下來 */
    private audioControls(): AudioControls {
        return this.engine.audio?.getEngine() ?? storedAudioControls;
    }

    /** 指令的對象：存在、活著、而且是玩家控制的單位（契約 G3）；否則 null（指令無效） */
    private playerUnit(agentId: string) {
        const agent = this.engine.agents.find((a) => a.id === agentId);
        return agent && agent.hp > 0 && agent.controller === 'PLAYER' ? agent : null;
    }

    private apply(cmd: UICommand): void {
        switch (cmd.type) {
            case 'SET_CAMERA_USER': {
                applyCameraUser(this.engine.director.user, cmd);
                break;
            }

            case 'SET_WATCH_AGENT': {
                // 記陣營而不是單位：單位死後仍算它的陣營，直到玩家改點
                const agent = typeof cmd.agentId === 'string'
                    ? this.engine.agents.find(a => a.id === cmd.agentId)
                    : undefined;
                this.engine.director.setPicked(agent ? agent.id : null, agent ? agent.side : null);
                break;
            }

            case 'SET_ZONE_CONFIG': {
                if (!cmd.config || typeof cmd.config !== 'object') break;
                if (typeof cmd.config.enabled === 'boolean') {
                    this.engine.zoneConfig.enabled = cmd.config.enabled;
                }
                if (isFiniteNumber(cmd.config.initialRadius)) {
                    this.engine.zoneConfig.initialRadius = clampToRange(
                        Math.round(cmd.config.initialRadius),
                        UI_SETTINGS.ZONE_INITIAL_RADIUS
                    );
                }
                if (isFiniteNumber(cmd.config.shrinkInterval)) {
                    this.engine.zoneConfig.shrinkInterval = clampToRange(
                        Math.round(cmd.config.shrinkInterval),
                        UI_SETTINGS.ZONE_SHRINK_INTERVAL
                    );
                }
                if (isFiniteNumber(cmd.config.minRadius)) {
                    this.engine.zoneConfig.minRadius = clampToRange(
                        Math.round(cmd.config.minRadius),
                        { min: UI_SETTINGS.ZONE_MIN_RADIUS.min, max: Math.min(UI_SETTINGS.ZONE_MIN_RADIUS.max, this.engine.zoneConfig.initialRadius) }
                    );
                }
                break;
            }

            case 'SET_BATTLE_SETUP': {
                if (!cmd.setup || typeof cmd.setup !== 'object') break;
                const setup = this.engine.battleSetup;
                // 沒帶就回到原速：離開 PLAY 時送來的設定不帶這一項
                if (isFiniteNumber(cmd.setup.pace) && cmd.setup.pace > 0) setup.pace = cmd.setup.pace;
                else delete setup.pace;
                const pool = Math.min(querySpawnableHexes(this.engine).length - 1, UI_SETTINGS.BATTLE_MAX_UNITS);
                if (isFiniteNumber(cmd.setup.factions)) {
                    setup.factions = Math.round(cmd.setup.factions);
                }
                setup.factions = clampToRange(setup.factions, {
                    min: UI_SETTINGS.BATTLE_FACTIONS.min,
                    max: Math.max(UI_SETTINGS.BATTLE_FACTIONS.min, pool),
                });
                if (isFiniteNumber(cmd.setup.unitsPerFaction)) {
                    setup.unitsPerFaction = Math.round(cmd.setup.unitsPerFaction);
                }
                setup.unitsPerFaction = clampToRange(setup.unitsPerFaction, {
                    min: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.min,
                    max: Math.max(UI_SETTINGS.BATTLE_UNITS_PER_FACTION.min, Math.floor(pool / setup.factions)),
                });
                break;
            }

            case 'APPLY_BATTLE_SETUP':
                this.engine.bus.emit('BATTLE_SETUP_APPLY', { ...this.engine.battleSetup });
                break;

            case 'EDIT_AGENT': {
                if (!cmd.agentId) break;
                const agent = this.engine.agents.find((a) => a.id === cmd.agentId);
                if (!agent) break;

                if (cmd.role && Object.values(Role).includes(cmd.role)) {
                    agent.role = cmd.role;
                    // 職業導出的血量、魔力上限與移動數值跟著換（同一指令另給的 maxHp／hp 在下面覆寫）；技能、體型（男女外觀，不由職業決定）維持原值
                    AgentManager.applyRoleChange(agent, this.engine);
                }
                if (
                    typeof cmd.maxHp === 'number' &&
                    Number.isFinite(cmd.maxHp) &&
                    cmd.maxHp > 0
                ) {
                    agent.maxHp = Math.round(cmd.maxHp);
                    if (agent.hp > agent.maxHp) {
                        agent.hp = agent.maxHp;
                    }
                }
                if (typeof cmd.hp === 'number' && Number.isFinite(cmd.hp)) {
                    agent.hp = Math.max(0, Math.min(agent.maxHp, Math.round(cmd.hp)));
                }
                if (
                    typeof cmd.maxMp === 'number' &&
                    Number.isFinite(cmd.maxMp) &&
                    cmd.maxMp >= 0
                ) {
                    agent.maxMp = Math.round(cmd.maxMp);
                    if (agent.mp > agent.maxMp) {
                        agent.mp = agent.maxMp;
                    }
                }
                if (typeof cmd.mp === 'number' && Number.isFinite(cmd.mp)) {
                    agent.mp = Math.max(0, Math.min(agent.maxMp, Math.round(cmd.mp)));
                }
                if (cmd.bodyType) {
                    agent.bodyType = cmd.bodyType;
                }
                break;
            }

            case 'SET_AGENT_SKILL': {
                const agent = this.engine.agents.find((a) => a.id === cmd.agentId);
                if (!agent || !Number.isInteger(cmd.slot) || cmd.slot < 0 || cmd.slot >= agent.skillIds.length) break;
                if (cmd.skillId !== null && !this.engine.skillDB.some((s) => s.id === cmd.skillId)) break;
                // 正在詠唱這一格時不換：計時與演出已依這一招排定（ULT-T01）
                if (agent.castingSkillIdx === cmd.slot) break;
                agent.skillIds[cmd.slot] = cmd.skillId;
                // 開戰後當下就換上技能物件（繼續不再重跑 prepareForBattle）；開戰前 skills 還是空的，開戰時才依 id 取
                if (this.engine.battleStarted) agent.skills[cmd.slot] = cmd.skillId === null ? null : this.engine.skillDB.find((s) => s.id === cmd.skillId) ?? null;
                break;
            }

            case 'UPDATE_SKILL': {
                const skill = this.engine.skillDB.find((s) => s.id === cmd.skillId);
                if (!skill || !isSkillEditableField(cmd.field)) break;
                // 有單位正在詠唱這一招時拒絕：計時、讀條與演出排程已依目前的 cast／序列排定（ULT-T01）
                if (this.engine.agents.some((a) => a.castingSkillIdx !== -1 && a.skills[a.castingSkillIdx]?.id === skill.id)) break;
                // 驗證欄位，並以完整候選技能套用奧義詠唱下限（data/ui/skillEditor.ts）
                const patch = buildSkillUpdate(skill, cmd.field, cmd.value);
                if (!patch) break;
                // 技能物件同時被單位的 skills 引用，改這裡即時生效（開戰時 prepareForBattle 也會依 id 重新取）
                Object.assign(skill, patch);
                break;
            }

            case 'REBUILD_AGENT_AI': {
                if (!cmd.agentId) break;
                const agent = this.engine.agents.find((a) => a.id === cmd.agentId);
                if (agent) {
                    agent.bt = this.engine.ai.buildAI(agent, this.engine);
                    this.engine.bus.emit('AGENT_RESET', { agentId: agent.id });
                }
                break;
            }

            case 'RESET_GAME': {
                // 瞄準不帶到重開後（ADR 0025：state.aim 只在這個系統寫）
                this.engine.state.aim = null;
                // 還原開戰快照：同一張地圖、同一批單位站回原位（契約 S2）。不播種，下一個 START_GAME 才播種
                const start = this.engine.commands.matchStart;
                if (start) {
                    restoreMatch(this.engine, start.snapshot);
                    this.engine.log(null, 'SYSTEM', '重置', null, '戰場狀態已重置');
                    this.engine.bus.emit('GAME_START', { sceneId: this.engine.currentScene.id });
                } else {
                    this.engine.restart();
                }
                this.engine.bus.emit('GAME_RESET', {});
                break;
            }

            case 'SET_TIME_SCALE': {
                // TimeSystem eases `timeScale` toward `targetTimeScale`; writing the target is the
                // same contract the existing playback controls use.
                if (isFiniteNumber(cmd.timeScale)) {
                    this.engine.state.time.targetTimeScale = clampToRange(
                        cmd.timeScale,
                        UI_SETTINGS.TIME_SCALE
                    );
                }
                break;
            }

            case 'PLACE_AGENT': {
                if (cmd.team !== Team.BLUE && cmd.team !== Team.RED) break;
                if (!isFiniteNumber(cmd.q) || !isFiniteNumber(cmd.r)) break;
                const q = Math.round(cmd.q);
                const r = Math.round(cmd.r);
                if (!this.engine.isValid(q, r)) break;
                if (this.engine.hasObstacle(q, r)) break;
                if (this.engine.getAgentAt(q, r)) break;

                let hpOverride: number | undefined = undefined;
                if (cmd.hp !== undefined) {
                    if (!isFiniteNumber(cmd.hp) || cmd.hp <= 0) break;
                    hpOverride = Math.round(cmd.hp);
                }

                let roleOverride: Role | undefined = undefined;
                if (cmd.role !== undefined) {
                    if (!Object.values(Role).includes(cmd.role)) break;
                    roleOverride = cmd.role;
                }

                let sideOverride: number | undefined = undefined;
                if (cmd.side !== undefined) {
                    if (!Number.isInteger(cmd.side)) break;
                    sideOverride = cmd.side;
                }

                const agent = this.engine.agentManager.addAgent(this.engine, cmd.team, q, r, hpOverride, roleOverride, cmd.bodyType, sideOverride, cmd.look);
                if (agent) {
                    if (roleOverride) {
                        agent.role = roleOverride;
                    }
                    if (cmd.bodyType) {
                        agent.bodyType = cmd.bodyType;
                    }
                    saveAgentState(agent);
                }
                break;
            }

            case 'REMOVE_AGENT_AT': {
                if (!isFiniteNumber(cmd.q) || !isFiniteNumber(cmd.r)) break;
                const q = Math.round(cmd.q);
                const r = Math.round(cmd.r);
                if (!this.engine.isValid(q, r)) break;
                this.engine.removeAgent(q, r);
                break;
            }

            case 'SET_OBSTACLE': {
                if (!isFiniteNumber(cmd.q) || !isFiniteNumber(cmd.r)) break;
                const q = Math.round(cmd.q);
                const r = Math.round(cmd.r);
                if (!this.engine.isValid(q, r)) break;
                if (this.engine.getAgentAt(q, r)) break;
                const obsType = typeof cmd.obstacleType === 'string' && cmd.obstacleType.trim().length > 0
                    ? cmd.obstacleType
                    : 'WALL';
                this.engine.map.setObstacle(q, r, obsType);
                break;
            }

            case 'REMOVE_OBSTACLE': {
                if (!isFiniteNumber(cmd.q) || !isFiniteNumber(cmd.r)) break;
                const q = Math.round(cmd.q);
                const r = Math.round(cmd.r);
                if (!this.engine.isValid(q, r)) break;
                this.engine.map.removeObstacle(q, r);
                break;
            }

            case 'MOVE_AGENT': {
                if (typeof cmd.agentId !== 'string' || !cmd.agentId) break;
                const agent = this.engine.agents.find((a) => a.id === cmd.agentId);
                if (!agent) break;

                if (!isFiniteNumber(cmd.q) || !isFiniteNumber(cmd.r)) {
                    const p = HexUtils.toPx(agent.q, agent.r, this.engine.mapConfig);
                    agent.px = p.x;
                    agent.py = p.y;
                    agent.dragOverQ = null;
                    agent.dragOverR = null;
                    break;
                }

                const targetQ = Math.round(cmd.q);
                const targetR = Math.round(cmd.r);
                const isValid = this.engine.isValid(targetQ, targetR);
                const isBlocked = isValid ? this.engine.isBlocked(targetQ, targetR, agent.id) : true;

                if (!isValid || isBlocked) {
                    const p = HexUtils.toPx(agent.q, agent.r, this.engine.mapConfig);
                    agent.px = p.x;
                    agent.py = p.y;
                    agent.dragOverQ = null;
                    agent.dragOverR = null;
                    break;
                }

                this.engine.updateAgentPosition(agent, targetQ, targetR);
                const p = HexUtils.toPx(targetQ, targetR, this.engine.mapConfig);
                agent.px = p.x;
                agent.py = p.y;
                agent.dragOverQ = null;
                agent.dragOverR = null;
                break;
            }

            case 'START_GAME': {
                if (this.engine.isRunning) break;
                if (this.startsNewMatch()) {
                    // 開新的一場：先記下起點（開戰快照＋種子），再用種子重設模擬流與體型鹽（契約 S2）
                    const seed = (cmd.seed ?? freshSeed()) >>> 0;
                    // 上一場的瞄準不帶進新的一場（ADR 0025）
                    this.engine.state.aim = null;
                    if (!this.engine.isRehearsal) {
                        this.engine.commands.beginMatch({ snapshot: captureMatch(this.engine), seed });
                    }
                    this.engine.agentManager.matchSalt = seed;
                    this.engine.seedSimulation(seed);
                }
                this.engine.play();
                break;
            }

            case 'STOP_GAME': {
                if (this.engine.isRunning) {
                    this.engine.stop();
                }
                break;
            }

            case 'CLEAR_BOARD': {
                this.engine.clear(Boolean(cmd.keepScene), Boolean(cmd.skipRebuild));
                this.engine.commands.endMatch();
                break;
            }

            case 'RANDOMIZE_MAP': {
                if (cmd.layout === 'FLAT' || cmd.layout === 'POINTY') {
                    this.engine.mapConfig.layout = cmd.layout;
                }
                if (typeof cmd.sceneId === 'string') {
                    const scene = SCENE_DB.find((s) => s.id === cmd.sceneId);
                    if (scene) {
                        this.engine.currentScene = scene;
                    }
                }
                if (cmd.randomizeScene !== false) {
                    this.engine.randomizeEnvironment();
                }
                let dimensionsChanged = false;
                if (isFiniteNumber(cmd.w)) {
                    this.engine.mapConfig.w = clampToRange(Math.round(cmd.w), UI_SETTINGS.MAP_WIDTH);
                    dimensionsChanged = true;
                }
                if (isFiniteNumber(cmd.h)) {
                    this.engine.mapConfig.h = clampToRange(Math.round(cmd.h), UI_SETTINGS.MAP_HEIGHT);
                    dimensionsChanged = true;
                }
                if (dimensionsChanged || cmd.sceneId || cmd.randomizeScene === false) {
                    this.engine.map.rebuildMap(this.engine);
                }
                break;
            }

            case 'SET_AUDIO_VOLUME': {
                if (isFiniteNumber(cmd.volume) && (cmd.bus === 'master' || cmd.bus === 'music' || cmd.bus === 'sfx' || cmd.bus === 'ui')) {
                    const clamped = clampToRange(cmd.volume, { min: 0, max: 1 });
                    this.audioControls().setVolume(cmd.bus, clamped);
                }
                break;
            }

            case 'SET_AUDIO_MUTED': {
                if (typeof cmd.muted === 'boolean') {
                    this.audioControls().setMuted(cmd.muted);
                }
                break;
            }

            // ADR 0049：畫面選項只在這裡寫入；要重載的項目由面板重新載入
            case 'SET_DISPLAY_OPTION': {
                if (Object.prototype.hasOwnProperty.call(DISPLAY_OPTIONS, cmd.key) && typeof cmd.value === 'boolean') {
                    setDisplayOption(cmd.key, cmd.value);
                }
                break;
            }

            case 'SET_AUDIO_ANNOUNCER': {
                if (typeof cmd.enabled === 'boolean') {
                    this.audioControls().setAnnouncerEnabled(cmd.enabled);
                }
                break;
            }

            // [契約 R3] 導播避讓：四邊被 UI 蓋住的寬度（負數與非有限值清成 0），唯一寫入處
            case 'SET_VIEW_INSETS':
                this.engine.director.viewInsets = sanitizeInsets(cmd);
                break;

            // 工具列的位置：畫布上緣的警告（SUDDEN DEATH、LAST STAND）讓位用，不影響取景
            case 'SET_TOP_BAR':
                this.engine.director.topBar = sanitizeRect(cmd.bar);
                break;

            // [契約 P2] 選目標：engine.state.aim 的唯一寫入者（ADR 0025）。只收玩家單位、有技能的槽，其他一律當取消
            case 'SET_AIM': {
                const aim = cmd.aim;
                const agent = aim ? this.playerUnit(aim.agentId) : null;
                const valid = aim !== null && agent !== null && Number.isInteger(aim.slot)
                    && aim.slot >= 0 && aim.slot < agent.skillIds.length && agent.skillIds[aim.slot] !== null;
                this.engine.state.aim = valid ? { agentId: aim.agentId, slot: aim.slot, ...(aim.slowmo === true && { slowmo: true }) } : null;
                break;
            }

            // [契約 G3] 玩家操控。這裡只驗證指令合不合法；套用在 engine/systems/orders/OrderIntake.ts，指令的寫入在 engine/core/Orders.ts，執行在玩家模式圖（PLAYER_MODE_GRAPH）
            case 'SET_CONTROLLER': {
                const agent = this.engine.agents.find((a) => a.id === cmd.agentId);
                if (!agent || (cmd.controller !== 'AI' && cmd.controller !== 'PLAYER') || agent.controller === cmd.controller) break;
                agent.controller = cmd.controller;
                clearOrder(agent);
                // 開戰後當場換圖（開戰前由 play 的 prepareForBattle 統一建）；交給玩家的單位先停下，等指令
                if (this.engine.battleStarted) {
                    AgentManager.rebuildAI(agent, this.engine);
                    if (cmd.controller === 'PLAYER' && agent.isMoving && agent.castingSkillIdx === -1) stopMovement(agent);
                    agent.forceAiUpdate = true;
                }
                break;
            }

            case 'SET_STANCE': {
                const agent = this.playerUnit(cmd.agentId);
                if (!agent || (cmd.stance !== 'HOLD' && cmd.stance !== 'COUNTER')) break;
                agent.stance = cmd.stance;
                break;
            }

            case 'ORDER_MOVE': {
                const agent = this.playerUnit(cmd.agentId);
                if (!agent || !Number.isInteger(cmd.q) || !Number.isInteger(cmd.r)) break;
                // 目的地要是地圖上的格子，而且不是障礙物（上面站了人也收：指令留著，走得過去時才走）
                if (!this.engine.map.isValid(cmd.q, cmd.r) || this.engine.hasObstacle(cmd.q, cmd.r)) break;
                applyOrder(this.engine, agent, { type: 'MOVE', q: cmd.q, r: cmd.r });
                break;
            }

            case 'ORDER_ATTACK': {
                const agent = this.playerUnit(cmd.agentId);
                const target = this.engine.agents.find((a) => a.id === cmd.targetId);
                if (!agent || !target || target.hp <= 0 || sameSide(target, agent)) break;
                applyOrder(this.engine, agent, { type: 'ATTACK', targetId: target.id });
                break;
            }

            case 'ORDER_CAST': {
                const agent = this.playerUnit(cmd.agentId);
                if (!agent || !Number.isInteger(cmd.slot) || cmd.slot < 0 || cmd.slot >= agent.skillIds.length || agent.skillIds[cmd.slot] === null) break;
                let order: Order;
                if (cmd.targetId !== undefined) {
                    const target = this.engine.agents.find((a) => a.id === cmd.targetId);
                    // 「這招能點誰」和 HUD、點擊同一個判斷（castTargeting，ADR 0025）
                    if (!target || !isCastTarget(this.engine, agent, cmd.slot, target)) break;
                    order = { type: 'CAST', slot: cmd.slot, targetId: target.id };
                } else if (cmd.q !== undefined || cmd.r !== undefined) {
                    if (cmd.q === undefined || cmd.r === undefined || !this.engine.map.isValid(cmd.q, cmd.r)) break;
                    order = { type: 'CAST', slot: cmd.slot, q: cmd.q, r: cmd.r };
                } else {
                    order = { type: 'CAST', slot: cmd.slot };
                }
                // ADR 0026：冷卻中或魔力不足在驗證時拒收（與 HUD 共用 playerCastRefusal），不寫入指令、不打斷前搖。
                // 會重開這一招前搖的指令用取消後的狀態判斷（終審 #1）；拒收時瞄準這一槽的也一併結束，免得瞄準卡住（終審 #2）
                const restartsWindup = agent.castingSkillIdx === cmd.slot && orderInterrupts(agent, order).cancelWindup;
                if (this.engine.battleStarted && playerCastRefusal(agent, cmd.slot, restartsWindup) !== null) {
                    const aim = this.engine.state.aim;
                    if (aim?.agentId === agent.id && aim.slot === cmd.slot) this.engine.state.aim = null;
                    break;
                }
                applyOrder(this.engine, agent, order);
                // 施放指令成立＝這次瞄準結束（ADR 0025：state.aim 只在這裡寫）
                if (this.engine.state.aim?.agentId === agent.id) this.engine.state.aim = null;
                break;
            }

            case 'SET_REHEARSAL_MODE': {
                this.engine.isRehearsal = Boolean(cmd.enabled);
                break;
            }

            case 'ORDER_STOP': {
                const agent = this.playerUnit(cmd.agentId);
                if (!agent) break;
                applyOrder(this.engine, agent, null);
                break;
            }

            default: {
                // Unknown command: ignore gracefully
                break;
            }
        }
    }
}
