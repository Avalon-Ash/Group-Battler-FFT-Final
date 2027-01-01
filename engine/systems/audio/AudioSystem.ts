import { KILL_SPREE_CUE_BY_TIER } from '../../../data/audio/cues';
import { AUDIO_EVENT_PARAM, AUDIO, AUDIO_HEAVY_HIT_DAMAGE } from '../../../constants';
import { ULT_SEQUENCE } from '../../../data/vfx/ult_visuals';
import { GameEvent, Team, UICommand } from '../../../types';
import {
    AudioEngine,
    PlayCueOptions,
    acquireSharedAudioEngine,
    releaseSharedAudioEngine
} from '../../audio/AudioEngine';
import { EventBus } from '../../events/EventBus';
import { isWatchedSide } from '../../core/Allegiance';
import { WINNER_TO_VICTORY_TRACK, battleTrackForScene } from '../../../data/audio/music';
import { ultImpactDelay } from '../../math/UltFall';
import type { AudioField } from './audioField';
import { areaCue, castCue, hazardCue, hitCues, isSpell, isStruck, projectileCue, statusCue, ultCue, ultVariant } from './skillCues';

/**
 * AudioSystem — 音訊系統控制器（事件驅動橋接器）
 * 遵守 AGENTS.md §1.2 與 §1.3 核心架構約束：
 * 1. 僅透過 EventBus 訂閱遊戲事件，絕不直接呼叫其他系統的方法；戰場現況（存活數、鏡頭投影）
 *    讀建構時注入的唯讀查詢 AudioField。
 * 2. 嚴禁在 tick() 迴圈或事件處理內分配大量新物件。
 * 3. 負責事件至音效 Cue 對映、左右聲像計算、戰鬥張力與 BGM 交叉淡化調度。
 */
export class AudioSystem {
    private bus: EventBus;
    private audioEngine: AudioEngine;
    private ownerToken: symbol;
    private usesSharedEngine: boolean;
    private isDestroyed: boolean = false;
    private field: AudioField;

    // 戰鬥狀態追蹤（僅用於決定音樂張力層切換）
    private isBattleActive: boolean = false;
    private isTenseActive: boolean = false;
    private isShowcase: boolean = true;
    private isRehearsal: boolean = false;
    /** 觀看陣營（DirectorSystem 的 WATCH_SIDE）；擊殺播報只播這個陣營，null＝不播 */
    private watchSide: number | null = null;

    // 儲存事件取消訂閱用之引用
    private unsubscribers: (() => void)[] = [];

    constructor(bus: EventBus, options: { field: AudioField; audioEngine?: AudioEngine; ownerToken?: symbol }) {
        this.bus = bus;
        this.field = options.field;
        this.ownerToken = options.ownerToken ?? Symbol('AudioSystemOwner');
        if (options.audioEngine) {
            this.audioEngine = options.audioEngine;
            this.usesSharedEngine = false;
        } else {
            this.audioEngine = acquireSharedAudioEngine(this.ownerToken);
            this.usesSharedEngine = true;
        }
        this.bindEvents();
        this.audioEngine.setScene(this.field.sceneId());

        // 預設為展示模式（與 UI session 初始狀態一致）：氛圍 BGM + 壓低的 SFX
        this.audioEngine.setShowcaseMix(true);
        this.audioEngine.playMusic('SHOWCASE_AMBIENT', AUDIO_EVENT_PARAM.INITIAL_FADE_S);
    }

    /** 取得底層 AudioEngine 實例（供 UI 設定或測試使用） */
    public getEngine(): AudioEngine {
        return this.audioEngine;
    }

    /** 銷毀並清理所有監聽器與音訊資源（共享單例僅在最後一個擁有者離開時才真正 close AudioContext） */
    public destroy(): void {
        if (this.isDestroyed) return;
        this.isDestroyed = true;
        for (const unsub of this.unsubscribers) {
            unsub();
        }
        this.unsubscribers.length = 0;

        if (this.usesSharedEngine) {
            releaseSharedAudioEngine(this.ownerToken);
        } else {
            this.audioEngine.destroy();
        }
    }

    private bindEvents(): void {
        // 1. 遊戲核心視覺/音訊事件流
        this.subscribe('GAME_EVENT', (evt: GameEvent) => {
            this.handleGameEvent(evt);
        });
        this.subscribe('WATCH_SIDE', (data: { side: number | null }) => {
            this.watchSide = data.side;
        });

        // 2. 系統級事件
        this.subscribe('GAME_START', (data?: { sceneId?: string } | void) => {
            this.isBattleActive = true;
            this.isTenseActive = false;
            this.audioEngine.setScene((data && data.sceneId) || this.field.sceneId());
            if (this.isShowcase || this.isRehearsal) {
                this.audioEngine.playMusic('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);
                return;
            }
            this.audioEngine.playMusic(battleTrackForScene(data ? data.sceneId : undefined), AUDIO.BGM_CROSSFADE_SEC);
        });

        this.subscribe('GAME_OVER', (data: { winner: Team | null }) => {
            this.isBattleActive = false;
            this.isTenseActive = false;
            if (this.isShowcase) return;
            if (data.winner !== null) {
                // 勝利只播陣營勝利曲；VICTORY 音效檔與藍方勝利曲是同一首號角，紅方贏也會聽到藍方的，且音效換場切不掉
                this.audioEngine.playMusic(WINNER_TO_VICTORY_TRACK[data.winner], AUDIO_EVENT_PARAM.RESULT_FADE_S);
            } else {
                // 平手 / 同歸於盡：無勝方
                this.audioEngine.playCue('DEFEAT');
                this.audioEngine.playMusic('DEFEAT_STING', AUDIO_EVENT_PARAM.RESULT_FADE_S);
            }
        });

        this.subscribe('GAME_CLEAR', () => {
            this.isBattleActive = false;
            this.isTenseActive = false;
            this.audioEngine.playMusic('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);
        });

        this.subscribe('ENV_UPDATE', () => {
            this.audioEngine.setScene(this.field.sceneId());
            // 換場（只有玩家的 RANDOMIZE_MAP 會觸發）一律切回氛圍曲，結算曲不跨場延續
            if (!this.isBattleActive) {
                this.audioEngine.playMusic('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);
            }
        });

        this.subscribe('CAMERA_IMPACT', (data) => {
            if (data.kind === 'ULT' || data.kind === 'FALL' || data.kind === 'KNOCKBACK' || data.kind === 'DASH') {
                const intensity = Math.min(AUDIO_EVENT_PARAM.SHAKE_MAX_GAIN, Math.max(AUDIO_EVENT_PARAM.SHAKE_MIN_GAIN, data.intensity * AUDIO_EVENT_PARAM.SHAKE_GAIN_MULT));
                // 小招與多段領域的餘震也用 ULT 送，但都低於奧義落地的震動下限：播轟隆，不搶奧義的位置
                const isUltLanding = data.kind === 'ULT' && data.intensity >= ULT_SEQUENCE.MIN_SHAKE;
                const variant = isUltLanding ? ultVariant(data.skillId) : undefined;
                this.audioEngine.playCue(isUltLanding ? ultCue(data.skillId) : 'RUMBLE',
                    variant === undefined ? { intensity } : { intensity, variant });
            }
        });


        this.subscribe('TILE_COLLAPSED', (data) => {
            this.audioEngine.playCue('COLLAPSE', { x: this.panOf(data.worldX), intensity: AUDIO_EVENT_PARAM.IMPACT_GAIN });
        });

        this.subscribe('ZONE_SHRUNK', () => {
            this.audioEngine.playCue('COLLAPSE', { intensity: AUDIO_EVENT_PARAM.SHRINK_GAIN });
        });

        this.subscribe('LAST_STAND_TRIGGERED', (data) => {
            this.audioEngine.playCue('RUMBLE', { x: this.panOf(data.worldX), intensity: AUDIO_EVENT_PARAM.LAST_STAND_GAIN });
        });

        // 只管音樂張力層；死亡音效由同一次死亡的 GAME_EVENT 'DEATH' 播（帶位置）
        this.subscribe('AGENT_DIED', () => {
            if (this.isBattleActive && !this.isShowcase) {
                // 存活單位降到門檻時切換至緊張音樂層（與 BATTLE_NORMAL 嚴格互斥，僅切換一次）
                if (!this.isTenseActive && this.field.aliveCount() <= AUDIO_EVENT_PARAM.TENSE_AGENT_COUNT) {
                    this.isTenseActive = true;
                    this.audioEngine.playMusic('BATTLE_TENSE', AUDIO.BGM_CROSSFADE_SEC);
                }
            }
        });

        this.subscribe('BLADE_SWUNG', ({ skill, worldX }) => {
            if (skill.tag === 'ULT') return;        // 奧義有自己的蓄力聲接到落地
            this.audioEngine.playCue('SLASH', { x: this.panOf(worldX), intensity: AUDIO_EVENT_PARAM.SWING_GAIN });
        });

        this.subscribe('KILL', ({ killerId }) => {
            this.audioEngine.playCue(hitCues({ role: this.field.roleOf(killerId) }).heavy, { tier: 'HEAVY', intensity: AUDIO_EVENT_PARAM.KILL_GAIN });
        });

        this.subscribe('UI_COMMAND', (cmd: UICommand) => {
            if (!cmd) return;
            if (cmd.type === 'SET_SHOWCASE_MODE') {
                this.setShowcaseMode(cmd.enabled);
                return;
            }
            if (cmd.type === 'SET_REHEARSAL_MODE') {
                this.isRehearsal = cmd.enabled;
                this.audioEngine.setShowcaseMix(this.isShowcase && !this.isRehearsal);
                return;
            }
            // 回放快轉時匯流排只放行 UI_COMMAND（給模擬層套用紀錄），那不是使用者按的，不出聲
            if (this.isShowcase || this.isRehearsal || this.bus.muted) return;
            if (cmd.type === 'START_GAME') {
                this.audioEngine.playCue('UI_START');
            } else if (cmd.type === 'RESET_GAME' || cmd.type === 'CLEAR_BOARD') {
                this.audioEngine.playCue('UI_CLICK');
            }
        });
    }

    /** 展示模式：僅播放氛圍 BGM、壓低 SFX，不播戰鬥曲與結算曲（展示會不斷循環） */
    private setShowcaseMode(enabled: boolean): void {
        this.isShowcase = enabled;
        this.audioEngine.setShowcaseMix(enabled && !this.isRehearsal);
        if (enabled) {
            this.isBattleActive = false;
            this.isTenseActive = false;
            this.audioEngine.playMusic('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);
        }
    }

    private handleGameEvent(evt: GameEvent): void {
        const cueOpts: PlayCueOptions = { x: this.panOf(evt.pos.x) };

        switch (evt.type) {
            case 'KILL_SPREE': {
                if (!isWatchedSide(evt.side, this.watchSide)) break;
                const cue = evt.value !== undefined ? KILL_SPREE_CUE_BY_TIER[evt.value] : undefined;
                if (cue) this.audioEngine.playCue(cue, cueOpts);
                break;
            }

            case 'DAMAGE': {
                if (!isStruck(evt)) break;
                const val = evt.value ?? 0;
                // 打在護盾上的「吸收」不帶招式，改查打人的是誰
                const by = evt.text === 'ABSORB' ? { role: this.field.roleOf(evt.sourceId ?? ''), element: evt.element } : evt.skill ?? {};
                const cues = hitCues(by, evt.blocked);
                if (evt.crit === true || val >= AUDIO_HEAVY_HIT_DAMAGE) {
                    cueOpts.intensity = Math.min(AUDIO_EVENT_PARAM.HEAVY_MAX_GAIN, Math.max(AUDIO_EVENT_PARAM.HEAVY_MIN_GAIN, val / AUDIO_EVENT_PARAM.HEAVY_DAMAGE_SCALE));
                    // 箭、盾與法術的輕重是同一組檔。法術奧義的爆炸就是落地聲，每個人身上那一下不能再搶它；被盾擋下的比打在身上輕一級
                    cueOpts.tier = evt.skill?.tag === 'ULT' && isSpell(evt.skill) ? 'LIGHT' : evt.blocked ? 'MID' : 'HEAVY';
                    this.audioEngine.playCue(cues.heavy, cueOpts);
                } else {
                    cueOpts.intensity = Math.min(AUDIO_EVENT_PARAM.LIGHT_MAX_GAIN, Math.max(AUDIO_EVENT_PARAM.LIGHT_MIN_GAIN, val / AUDIO_EVENT_PARAM.LIGHT_DAMAGE_SCALE));
                    cueOpts.tier = 'LIGHT';
                    this.audioEngine.playCue(cues.light, cueOpts);
                }
                break;
            }

            case 'HEAL': {
                cueOpts.intensity = 1.0;
                this.audioEngine.playCue('MAGIC_HEAL', cueOpts);
                break;
            }

            case 'CC_APPLIED': {
                const cue = statusCue(evt);
                if (cue) this.audioEngine.playCue(cue, cueOpts);
                break;
            }

            case 'CAST_START': {
                cueOpts.intensity = AUDIO_EVENT_PARAM.CAST_GAIN;
                if (evt.skill?.tag === 'ULT') {
                    cueOpts.intensity = AUDIO_EVENT_PARAM.CHARGE_GAIN;
                    cueOpts.owner = evt.sourceId;
                    cueOpts.delayS = (evt.skill.cast ?? 0) + ultImpactDelay(evt.skill.id) - AUDIO_EVENT_PARAM.CHARGE_S;
                }
                const cue = castCue(evt.skill);
                if (cue) this.audioEngine.playCue(cue, cueOpts);
                break;
            }

            case 'CAST_FINISH': {
                // 天降類出手後東西還在往下掉，蓄力響到落地
                if (evt.sourceId && ultImpactDelay(evt.skill?.id) === 0) this.audioEngine.stopOwned(evt.sourceId);
                break;
            }

            case 'CAST_BREAK':
            case 'CAST_CANCEL': {
                if (evt.sourceId) this.audioEngine.stopOwned(evt.sourceId);
                break;
            }

            case 'PROJECTILE_SPAWN': {
                if (evt.skill?.tag === 'BASIC') cueOpts.tier = 'LIGHT';     // 普攻連發，不佔法術與蓄力的名額
                this.audioEngine.playCue(projectileCue(evt.skill), cueOpts);
                break;
            }

            case 'DEATH': {
                if (evt.targetId) this.audioEngine.stopOwned(evt.targetId);
                this.audioEngine.playCue(evt.targetId && this.field.bodyTypeOf(evt.targetId) === 'FEMALE' ? 'DEATH_FEMALE' : 'DEATH', cueOpts);
                break;
            }

            case 'SPAWN': {
                this.audioEngine.playCue('SPAWN', cueOpts);
                break;
            }

            case 'IMPACT_AOE': {
                cueOpts.intensity = AUDIO_EVENT_PARAM.AOE_GAIN;
                const cue = areaCue(evt.skill);
                if (cue) this.audioEngine.playCue(cue, cueOpts);
                break;
            }

            case 'HAZARD_SPAWN': {
                this.audioEngine.playCue(hazardCue(evt.hazardKind), cueOpts);
                break;
            }

            case 'GROUND_IMPACT': {
                cueOpts.intensity = AUDIO_EVENT_PARAM.GROUND_GAIN;
                this.audioEngine.playCue('IMPACT_GROUND', cueOpts);
                break;
            }

            default:
                break;
        }
    }

    /** 聲像位置（螢幕 X 比例）；事件沒帶位置、或沒有鏡頭時不偏左右 */
    private panOf(worldX: number | undefined): number | undefined {
        return worldX === undefined ? undefined : this.field.screenRatioX(worldX);
    }

    private subscribe<K extends keyof import('../../../types').EventMap>(
        event: K,
        handler: (data: import('../../../types').EventMap[K]) => void
    ): void {
        this.bus.on(event, handler);
        this.unsubscribers.push(() => {
            this.bus.off(event, handler);
        });
    }
}
