// ╔══════════════════════════════════════════════════════════╗
// ║  audioSettings — 使用者音訊設定的讀寫                      ║
// ║  職責：預設值、夾值、localStorage（唯一碰 STORAGE_KEY 處）  ║
// ║  上游：AudioEngine；沒有音訊系統（?mute）時 UICommandSystem ║
// ║  [ARCH] UI 不直接讀寫儲存：讀走 views/l2 的 selector，     ║
// ║  寫走 SET_AUDIO_* 指令                                    ║
// ╚══════════════════════════════════════════════════════════╝

import { AUDIO } from '../../constants';
import type { AudioBusType } from '../../data/audio/cues';

export interface AudioSettings {
    master: number;
    music: number;
    sfx: number;
    ui: number;
    muted: boolean;
    /** 擊殺播報（CueDef.exclusive 群組 ANNOUNCER）是否播放 */
    announcer: boolean;
}

/** 改設定的介面：AudioEngine 實作（改完即時套到播放）；storedAudioControls 只寫儲存 */
export interface AudioControls {
    setVolume(bus: AudioBusType, volume: number): void;
    setMuted(muted: boolean): void;
    setAnnouncerEnabled(enabled: boolean): void;
}

type StorageErrorHandler = (context: string, err: unknown) => void;

/** 儲存不能用（私密模式、配額、內容壞掉）時沿用預設值 */
const ignoreStorageError: StorageErrorHandler = () => undefined;

export function clampVolume(volume: number): number {
    return Math.max(0, Math.min(1, volume));
}

export function loadAudioSettings(onError: StorageErrorHandler = ignoreStorageError): AudioSettings {
    const defaults: AudioSettings = {
        master: AUDIO.DEFAULT_MASTER_VOLUME,
        music: AUDIO.DEFAULT_MUSIC_VOLUME,
        sfx: AUDIO.DEFAULT_SFX_VOLUME,
        ui: AUDIO.DEFAULT_UI_VOLUME,
        muted: false,
        announcer: AUDIO.DEFAULT_ANNOUNCER_ENABLED,
    };

    if (typeof window === 'undefined' || !window.localStorage) return defaults;

    try {
        const raw = window.localStorage.getItem(AUDIO.STORAGE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        const volume = (value: unknown, fallback: number) => (typeof value === 'number' ? clampVolume(value) : fallback);
        const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
        return {
            master: volume(parsed.master, defaults.master),
            music: volume(parsed.music, defaults.music),
            sfx: volume(parsed.sfx, defaults.sfx),
            ui: volume(parsed.ui, defaults.ui),
            muted: flag(parsed.muted, defaults.muted),
            announcer: flag(parsed.announcer, defaults.announcer),
        };
    } catch (err: unknown) {
        onError('loadSettings', err);
        return defaults;
    }
}

export function saveAudioSettings(settings: AudioSettings, onError: StorageErrorHandler = ignoreStorageError): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
        window.localStorage.setItem(AUDIO.STORAGE_KEY, JSON.stringify(settings));
    } catch (err: unknown) {
        onError('saveSettings', err);
    }
}

function patchStored(patch: Partial<AudioSettings>): void {
    saveAudioSettings({ ...loadAudioSettings(), ...patch });
}

export const storedAudioControls: AudioControls = {
    setVolume: (bus, volume) => patchStored({ [bus]: clampVolume(volume) }),
    setMuted: (muted) => patchStored({ muted }),
    setAnnouncerEnabled: (announcer) => patchStored({ announcer }),
};
