// ╔══════════════════════════════════════════════════════════╗
// ║  constants/audio.ts — 音訊系統與重擊門檻常數 SSOT           ║
// ║  職責：定義音訊引擎音量、發聲數、重擊傷害判定門檻           ║
// ╚══════════════════════════════════════════════════════════╝

/** 重擊音效門檻：暴擊或單次傷害 ≥ 此值播 HIT_HEAVY（AudioSystem） */
export const AUDIO_HEAVY_HIT_DAMAGE = 80;

const PROTECTED_VOICE_CAP = 24;

/** targetDb、AUDIO_MIX 的 voicePeakDb 與 sub.gainDb 都是玩家用預設音量時聽到的分貝（engine/audio/cueLevel.ts 依預設音量換算） */
export const AUDIO_TIERS = {
    LEAD:      { bus: 'sfx', targetDb: -12, maxVoices: 2, highpassHz: 30, reverbSend: 0.14, duck: false },
    HEAVY:     { bus: 'sfx', targetDb: -18, maxVoices: 4, highpassHz: 60, reverbSend: 0.18, duck: true },
    // 留下弓臂、刀身與法術的中低頻，最低一層留給重擊和奧義。
    MID:       { bus: 'sfx', targetDb: -23, maxVoices: 4, highpassHz: 85, reverbSend: 0.08, duck: true },
    LIGHT:     { bus: 'sfx', targetDb: -26.5, maxVoices: 4, highpassHz: 105, reverbSend: 0, duck: true },
    UI_CLICK:  { bus: 'ui', legacyGain: 0.45, maxVoices: PROTECTED_VOICE_CAP, highpassHz: 0, reverbSend: 0, duck: false },
    UI_HOVER:  { bus: 'ui', legacyGain: 0.30, maxVoices: PROTECTED_VOICE_CAP, highpassHz: 0, reverbSend: 0, duck: false },
    UI_START:  { bus: 'ui', legacyGain: 0.75, maxVoices: PROTECTED_VOICE_CAP, highpassHz: 0, reverbSend: 0, duck: false },
    VICTORY:   { bus: 'ui', legacyGain: 0.85, maxVoices: PROTECTED_VOICE_CAP, highpassHz: 0, reverbSend: 0, duck: false },
    DEFEAT:    { bus: 'ui', legacyGain: 0.80, maxVoices: PROTECTED_VOICE_CAP, highpassHz: 0, reverbSend: 0, duck: false },
    ANNOUNCER: { bus: 'sfx', legacyGain: 0.90, maxVoices: 1, highpassHz: 0, reverbSend: 0, duck: false },
} as const;

export type AudioTier = keyof typeof AUDIO_TIERS;

export const AUDIO_MIX = {
    rmsWindowS: 0.15,
    levelFloor: 0.0001,
    voicePeakDb: -7,
    /** 一聲佔住層級名額多久（秒）：會互相蓋掉的是起音，尾音不佔，否則長檔會讓後面的重擊與死亡沒聲音 */
    voiceHoldS: 0.35,
    minIntensity: 0.75,
    maxIntensity: 1.25,
    secondaryLeadDb: -6,
    leadGapS: 0.8,
    duck: { battleDb: -10, musicDb: -6, attackS: 0.01, holdUntilS: 0.25, releaseTauS: 0.3, endS: 1.6, stepS: 0.05 },
    sub: { gainDb: -14, durationS: 0.45, startHz: 70, endHz: 38, sweepTauS: 0.08, decayTauS: 0.16, fadeInS: 0.004, fadeOutS: 0.01 },
    reverb: { seed: 7, highpassHz: 180, sendHighpassHz: 200, swapFadeS: 0.04 },
    /** makeupPower：DynamicsCompressor 會自動補「滿刻度增益倒數的這個次方」（Web Audio 規範定的 0.6），AudioMix 扣回去 */
    limiter: { thresholdDb: -1.5, ratio: 20, kneeDb: 0, attackS: 0.003, releaseS: 0.05, makeupPower: 0.6 },
} as const;

export const AUDIO_REVERB_DEFAULT = { durationS: 1.1, decayTauS: 0.22, lowpassHz: 3200 };
export const AUDIO_REVERB_BY_SCENE: Readonly<Partial<Record<string, typeof AUDIO_REVERB_DEFAULT>>> = {
    VOID: AUDIO_REVERB_DEFAULT,
    FOREST: { durationS: 0.65, decayTauS: 0.13, lowpassHz: 2400 },
    ICE: { durationS: 1.35, decayTauS: 0.27, lowpassHz: 4800 },
    MAGMA: { durationS: 0.95, decayTauS: 0.19, lowpassHz: 2800 },
    DESERT: { durationS: 0.55, decayTauS: 0.11, lowpassHz: 3800 },
};

/** 地圖環境音：fileDb 是檔案本身的平均響度（tools/assets/audio/build_sfx.py），levelDb 是預設音量時聽到的 */
export const AUDIO_AMBIENCE = { fileDb: -26, levelDb: -34, fadeS: 2 } as const;

/**
 * 音訊系統參數 SSOT
 */
export const AUDIO = {
    CUE_THROTTLE_MS: 50,
    DEFAULT_MASTER_VOLUME: 0.8,
    DEFAULT_MUSIC_VOLUME: 0.6,
    DEFAULT_SFX_VOLUME: 0.8,
    DEFAULT_UI_VOLUME: 0.7,
    /** 擊殺播報（assets/audio/voice）預設關閉，從 SETTINGS 的 AUDIO 頁打開 */
    DEFAULT_ANNOUNCER_ENABLED: false,
    PAN_RANGE: 0.8,
    PITCH_JITTER: 0.08,
    VOLUME_JITTER: 0.05,
    PRNG_SEED: 133742,
    BGM_CROSSFADE_SEC: 1.5,
    PRELOAD_BATCH_SIZE: 8,
    SHOWCASE_SFX_GAIN: 0.2,
    STORAGE_KEY: 'tactical_audio_settings',
    QUERY_MUTE_KEY: 'mute',
    VOLUME_CURVE_EXPONENT: 2,
    SAMPLE_RATE: 44100,
    /** 解碼後的大小跟著取樣率走，192 kHz 的音效裝置會用到四倍記憶體；高過這個就改用它開（再高的部分人耳聽不到） */
    MAX_SAMPLE_RATE: 48000
} as const;

/** 具名參數：保持原值與運算次序。 */
export const AUDIO_ENGINE_PARAM = {
    /** 播放速率下限（倍） */
    MIN_PLAYBACK_RATE: 0.2,
    /** 淡化時間下限（秒） */
    MIN_FADE_S: 0.01,
    /** 淡化靜音端振幅（比例） */
    SILENT_GAIN: 0.0001,
    /** 淡化後清理餘量（毫秒） */
    FADE_CLEANUP_MARGIN_MS: 50,
    /** 留在記憶體的最近循環曲數（首）：一場用到該圖戰鬥曲＋緊張曲 */
    RECENT_LOOP_TRACKS: 2,
    /** 蓄力聲提早收掉時的淡出（秒）：短到像被切斷，長到不爆音 */
    OWNED_FADE_S: 0.06,
    /** 視窗焦點變動淡化長度（秒） */
    FOCUS_FADE_S: 0.5,
    /** 會試著喚醒音訊的手勢事件。觸控的 pointerdown 不算使用者手勢，pointerup、touchend、click 才算（HTML 規範） */
    GESTURE_EVENTS: ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'],
} as const;

/** 外部音訊檔載入失敗後的重試（有限次數、有間隔；用到時才觸發，不開背景計時器） */
export const AUDIO_ASSET_RETRY = {
    /** 同一個檔案最多嘗試幾次（含第一次）；用完就整場不再重試 */
    MAX_ATTEMPTS: 3,
    /** 同一個檔案兩次嘗試之間至少隔多久（毫秒） */
    MIN_INTERVAL_MS: 5000,
    /** 曲目重試計時器比間隔多等的餘量（毫秒）：避免計時器早於 performance.now 的間隔判斷而白跑一次 */
    TIMER_MARGIN_MS: 50,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const AUDIO_EVENT_PARAM = {
    /** 結算音樂淡化長度（秒） */
    RESULT_FADE_S: 0.2,
    /** 震動音效強度上限（倍） */
    SHAKE_MAX_GAIN: 1.5,
    /** 震動音效強度下限（倍） */
    SHAKE_MIN_GAIN: 0.4,
    /** 震動強度轉音量倍率（倍） */
    SHAKE_GAIN_MULT: 2,
    /** 塌陷與落地音效強度（倍） */
    IMPACT_GAIN: 1.1,
    /** 縮圈音效強度（倍） */
    SHRINK_GAIN: 0.9,
    /** 背水一戰音效強度（倍） */
    LAST_STAND_GAIN: 1.4,
    /** 擊殺音效強度（倍） */
    KILL_GAIN: 1.2,
    /** 蓄力檔的長度（秒，build_sfx.py 的 charge）：詠唱比它長就晚一點開始、比它短就從中間播，最高點都貼著落地 */
    CHARGE_S: 1.45,
    /** 施法音效強度（倍） */
    CAST_GAIN: 0.8,
    /** 奧義蓄力：畫面上東西正往下掉，要比小招聽得清楚 */
    CHARGE_GAIN: 1.2,
    /** 重擊音量上限（倍） */
    HEAVY_MAX_GAIN: 1.4,
    /** 重擊音量下限（倍） */
    HEAVY_MIN_GAIN: 0.9,
    /** 重擊音量標準傷害（HP） */
    HEAVY_DAMAGE_SCALE: 60,
    /** 輕擊音量上限（倍） */
    LIGHT_MAX_GAIN: 1.2,
    /** 輕擊音量下限（倍） */
    LIGHT_MIN_GAIN: 0.6,
    /** 輕擊音量標準傷害（HP） */
    LIGHT_DAMAGE_SCALE: 40,
    /** 範圍衝擊音效強度（倍） */
    AOE_GAIN: 1.2,
    /** 地面衝擊音效強度（倍） */
    GROUND_GAIN: 1.1,
    /** 揮刀的破風：墊在受擊前面，不搶切開的那一下 */
    SWING_GAIN: 0.8,
    /** 緊張音樂切入的存活數上限（人） */
    TENSE_AGENT_COUNT: 4,
    /** 開場氛圍音樂淡化長度（秒） */
    INITIAL_FADE_S: 0.5,
} as const;
