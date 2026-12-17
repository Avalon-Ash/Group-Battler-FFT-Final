import { AUDIO } from '../../constants';

export type AudioBusType = 'master' | 'music' | 'sfx' | 'ui';

export type SynthId =
    | 'HIT_LIGHT'
    | 'HIT_HEAVY'
    | 'SLASH'
    | 'BOW'
    | 'FIRE'
    | 'ICE'
    | 'HEAL'
    | 'DEATH'
    | 'SPAWN'
    | 'COLLAPSE'
    | 'RUMBLE'
    | 'STUN'
    | 'UI_CLICK'
    | 'UI_HOVER'
    | 'UI_START'
    | 'VICTORY'
    | 'DEFEAT'
    | 'BGM_PAD';

export type CueId =
    | 'KILL_SPREE_1'
    | 'KILL_SPREE_2'
    | 'KILL_SPREE_3'
    | 'KILL_SPREE_4'
    | 'KILL_SPREE_5'
    | 'KILL_SPREE_6'
    | 'KILL_SPREE_7'
    | 'HIT_LIGHT'
    | 'HIT_HEAVY'
    | 'SLASH'
    | 'BOW'
    | 'SPELL_CAST'
    | 'MAGIC_FIRE'
    | 'MAGIC_ICE'
    | 'MAGIC_HEAL'
    | 'DEATH'
    | 'SPAWN'
    | 'COLLAPSE'
    | 'RUMBLE'
    | 'IMPACT_GROUND'
    | 'CC_STUN'
    | 'UI_CLICK'
    | 'UI_HOVER'
    | 'UI_START'
    | 'VICTORY'
    | 'DEFEAT';

export interface CueDef {
    files: string[];
    bus: AudioBusType;
    gain: number;
    throttleMs?: number;
    priority: number; // 1 (low) - 10 (high)
    /** 音高隨機幅度；省略用 AUDIO.PITCH_JITTER */
    pitchJitter?: number;
    /** 檔案缺失或尚未載入時的程序化合成後備；省略則該次靜音 */
    synth?: SynthId;
    /** 播合成後備時的增益（檔案的 gain 是照檔案音量調的，合成音另有自己的音量）；省略用 gain */
    synthGain?: number;
    /** 檔案只放在本機 LOCAL_AUDIO_DIR（已 gitignore，不進 repo、不部署）：不列入 manifest，缺檔時靜音 */
    localOnly?: true;
    /** 互斥群組：同群組同一時間只播一條；rank 較高的打斷正在播的，相同或較低的丟掉 */
    exclusive?: { group: CueExclusiveGroup; rank: number };
}

export type CueExclusiveGroup = 'ANNOUNCER';

/** 本機音檔資料夾：版權素材由使用者自行放置，只供本機使用（見 docs/ASSET_LEDGER.md §7） */
export const LOCAL_AUDIO_DIR = 'assets/audio/local/';

/** KILL_SPREE 事件的 value（1＝全場首殺，2～7＝擊殺者本場累計擊殺數）→ 播報 Cue */
export const KILL_SPREE_CUE_BY_TIER: Readonly<Partial<Record<number, CueId>>> = {
    1: 'KILL_SPREE_1',
    2: 'KILL_SPREE_2',
    3: 'KILL_SPREE_3',
    4: 'KILL_SPREE_4',
    5: 'KILL_SPREE_5',
    6: 'KILL_SPREE_6',
    7: 'KILL_SPREE_7'
};

/** 累計擊殺播報：First Blood、Killing Spree、Rampage、Dominating、Unstoppable、Godlike、Massacre */
function killSpreeCue(tier: number): CueDef {
    return {
        files: [`${LOCAL_AUDIO_DIR}Kill/kill_${tier}.mp3`],
        bus: 'sfx',
        gain: 0.9,
        priority: 9,
        localOnly: true,
        exclusive: { group: 'ANNOUNCER', rank: tier }
    };
}

/** SFX Kit 的音檔：sfx-use 轉出的檔名就是 id（見 docs/ASSET_LEDGER.md §1） */
const kitFiles = (...ids: string[]): string[] => ids.map(id => `assets/audio/sfx/${id}.ogg`);

/**
 * 音訊 Cue 表 SSOT
 */
export const CUE_TABLE: Record<CueId, CueDef> = {
    KILL_SPREE_1: killSpreeCue(1),
    KILL_SPREE_2: killSpreeCue(2),
    KILL_SPREE_3: killSpreeCue(3),
    KILL_SPREE_4: killSpreeCue(4),
    KILL_SPREE_5: killSpreeCue(5),
    KILL_SPREE_6: killSpreeCue(6),
    KILL_SPREE_7: killSpreeCue(7),
    HIT_LIGHT: {
        files: kitFiles('impact-medium-hard', 'impact-medium-firm', 'impact-light-hard'),
        bus: 'sfx',
        gain: 1.15, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.65,
        throttleMs: AUDIO.CUE_THROTTLE_MS,
        priority: 4,
        synth: 'HIT_LIGHT'
    },
    HIT_HEAVY: {
        files: kitFiles('impact-heavy-hard', 'impact-heavy-firm', 'impact-heavy-soft'),
        bus: 'sfx',
        gain: 0.96, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.85,
        throttleMs: 60,
        priority: 7,
        synth: 'HIT_HEAVY'
    },
    SLASH: {
        files: kitFiles('zip-out-hard', 'zip-out-medium', 'foley-fabric-slide'),
        bus: 'sfx',
        gain: 1.17, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.65,
        throttleMs: 70,
        priority: 3,
        synth: 'SLASH'
    },
    BOW: {
        files: kitFiles('zip-out-soft', 'swipe-fast-firm'),
        bus: 'sfx',
        gain: 3.29, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.55,
        throttleMs: 80,
        priority: 4,
        synth: 'BOW'
    },
    SPELL_CAST: {
        files: kitFiles('transform-grow'),
        bus: 'sfx',
        gain: 4.27, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.75,
        throttleMs: 100,
        priority: 5,
        synth: 'HEAL'
    },
    MAGIC_FIRE: {
        files: [
            'assets/audio/sfx/magic_fire_1.ogg',
            'assets/audio/sfx/magic_fire_2.ogg',
            'assets/audio/sfx/magic_fire_3.ogg'
        ],
        bus: 'sfx',
        gain: 0.95,
        throttleMs: 90,
        priority: 6,
        synth: 'FIRE'
    },
    MAGIC_ICE: {
        files: kitFiles('shimmer-short-sparkle', 'foley-glass-touch', 'shimmer-short-bright'),
        bus: 'sfx',
        gain: 1.35, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.80,
        throttleMs: 90,
        priority: 6,
        pitchJitter: 0, // 有調過音的音（adapt.rate [1,1]），不變速
        synth: 'ICE'
    },
    MAGIC_HEAL: {
        files: kitFiles('shimmer-medium-soft', 'shimmer-short-soft', 'shimmer-long-soft'),
        bus: 'sfx',
        gain: 2.51, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.80,
        throttleMs: 120,
        priority: 6,
        pitchJitter: 0, // 有調過音的音（adapt.rate [1,1]），不變速
        synth: 'HEAL'
    },
    DEATH: {
        files: kitFiles('appear-poof', 'appear-dissolve', 'faller-1s-soft'),
        bus: 'sfx',
        gain: 3.97, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.80,
        throttleMs: 100,
        priority: 8,
        synth: 'DEATH'
    },
    SPAWN: {
        files: kitFiles('appear-materialise', 'pop-large-in', 'shimmer-medium-bright'),
        bus: 'sfx',
        gain: 1.53, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.65,
        throttleMs: 100,
        priority: 4,
        pitchJitter: 0, // 有調過音的音（adapt.rate [1,1]），不變速
        synth: 'SPAWN'
    },
    COLLAPSE: {
        files: kitFiles('impact-deep-hard', 'impact-deep-firm', 'boom-hit-medium'),
        bus: 'sfx',
        gain: 0.75, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.90,
        throttleMs: 150,
        priority: 8,
        synth: 'COLLAPSE'
    },
    RUMBLE: {
        files: kitFiles('bass-rumble-short', 'bass-sub-drop-short'),
        bus: 'sfx',
        gain: 0.87, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.80,
        throttleMs: 200,
        priority: 6,
        pitchJitter: 0.04,
        synth: 'RUMBLE'
    },
    IMPACT_GROUND: {
        files: kitFiles('impact-deep-soft', 'boom-hit-soft'),
        bus: 'sfx',
        gain: 1.08, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.80,
        throttleMs: 120,
        priority: 7,
        synth: 'COLLAPSE'
    },
    CC_STUN: {
        files: kitFiles('tone-ding-high'),
        bus: 'sfx',
        gain: 7.06, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.75,
        throttleMs: 100,
        priority: 6,
        pitchJitter: 0, // 有調過音的音（adapt.rate [1,1]），不變速
        synth: 'STUN'
    },
    UI_CLICK: {
        files: kitFiles('click-button-medium', 'click-mouse-medium', 'click-tap-medium'),
        bus: 'ui',
        gain: 1.00, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.45,
        throttleMs: 40,
        priority: 5,
        pitchJitter: 0.04,
        synth: 'UI_CLICK'
    },
    UI_HOVER: {
        files: [
            'assets/audio/sfx/ui_hover_1.ogg',
            'assets/audio/sfx/ui_hover_2.ogg',
            'assets/audio/sfx/ui_hover_3.ogg'
        ],
        bus: 'ui',
        gain: 0.30,
        throttleMs: 50,
        priority: 2,
        pitchJitter: 0.02,
        synth: 'UI_HOVER'
    },
    UI_START: {
        files: kitFiles('click-rocker-firm'),
        bus: 'ui',
        gain: 2.34, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.75,
        throttleMs: 300,
        priority: 9,
        pitchJitter: 0.02,
        synth: 'UI_START'
    },
    VICTORY: {
        files: [
            'assets/audio/sfx/victory_1.ogg'
        ],
        bus: 'ui',
        gain: 0.85,
        throttleMs: 500,
        priority: 10,
        pitchJitter: 0.0,
        synth: 'VICTORY'
    },
    DEFEAT: {
        files: kitFiles('notification-failure-low'),
        bus: 'ui',
        gain: 2.95, // SFX Kit：對齊換檔前的中位音量，單一聲部峰值不超過 -1 dBTP
        synthGain: 0.80,
        throttleMs: 500,
        priority: 10,
        pitchJitter: 0, // 有調過音的音（adapt.rate [1,1]），不變速
        synth: 'DEFEAT'
    }
};

