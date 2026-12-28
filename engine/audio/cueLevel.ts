import { AUDIO, AUDIO_MIX, AUDIO_TIERS, type AudioTier } from '../../constants';

type CueLevel = { rms: number; peak: number };
/** 振幅每差十倍是幾分貝 */
export const DB_PER_DECADE = 20;
/** 戰鬥音的目標響度是「玩家用預設音量聽到的」：後面還會乘預設的主音量與音效音量，這裡先除回來 */
const DEFAULT_SFX_GAIN = (AUDIO.DEFAULT_MASTER_VOLUME * AUDIO.DEFAULT_SFX_VOLUME) ** AUDIO.VOLUME_CURVE_EXPONENT;
const levels = new WeakMap<AudioBuffer, CueLevel>();

export function measureCueLevel(buffer: AudioBuffer): CueLevel {
    const cached = levels.get(buffer);
    if (cached) return cached;

    const window = Math.max(1, Math.floor(AUDIO_MIX.rmsWindowS * buffer.sampleRate));
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    let peak = 0;
    let energy = 0;
    let loudest = 0;
    for (let frame = 0; frame < buffer.length; frame++) {
        for (const samples of channels) {
            const sample = samples[frame];
            peak = Math.max(peak, Math.abs(sample));
            energy += sample * sample;
            if (frame >= window) energy -= samples[frame - window] ** 2;
        }
        if (frame >= window - 1) loudest = Math.max(loudest, energy);
    }
    // Short cues are zero-padded to the same measurement window as the prototype.
    if (buffer.length < window) loudest = energy;
    const result = { rms: Math.sqrt(loudest / (window * channels.length)), peak };
    levels.set(buffer, result);
    return result;
}

export function dbGain(db: number): number {
    return 10 ** (db / DB_PER_DECADE);
}

/** 預設音量下聽到這個分貝，節點要給多少增益 */
export function battleGain(db: number): number {
    return dbGain(db) / DEFAULT_SFX_GAIN;
}

export function cueGain(buffer: AudioBuffer, tier: AudioTier, variation = 1, secondaryLead = false): number {
    const profile = AUDIO_TIERS[tier];
    if ('legacyGain' in profile) return Math.max(0, profile.legacyGain * variation);
    const { rms, peak } = measureCueLevel(buffer);
    const target = battleGain(profile.targetDb) * variation / Math.max(AUDIO_MIX.levelFloor, rms);
    const ceiling = battleGain(AUDIO_MIX.voicePeakDb) / Math.max(AUDIO_MIX.levelFloor, peak);
    return Math.min(target, ceiling) * (secondaryLead ? dbGain(AUDIO_MIX.secondaryLeadDb) : 1);
}
