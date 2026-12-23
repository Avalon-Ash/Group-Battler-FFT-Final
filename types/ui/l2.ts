import type { AudioBusType } from '../../data/audio/cues';
import type { DisplayOptionValues } from '../../constants/displayOptions';

// 這兩個用 type 不用 interface：SchemaForm 以欄位 id 查值，interface 不能指派給 Record<string, …>
export type DirectorSettingsViewModel = {
    readonly directorEnabled: boolean;
    readonly followStiffness: number;
    readonly zoomStiffness: number;
    readonly shakeStrength: number;
    readonly shakeOffFocus: number;
    readonly shakeMax: number;
};

export type GameplaySettingsViewModel = {
    readonly zoneEnabled: boolean;
    readonly initialRadius: number;
    readonly shrinkInterval: number;
    readonly minRadius: number;
    readonly battleFactions: number;
    readonly battleUnitsPerFaction: number;
    readonly battleFactionsMax?: number;
    readonly battleUnitsMax?: number;
};

export interface AudioSettingsViewModel {
    readonly master: number;
    readonly music: number;
    readonly sfx: number;
    readonly ui: number;
    readonly muted: boolean;
    readonly announcer: boolean;
}

/** SETTINGS 的 DISPLAY 分頁（ADR 0049） */
export interface DisplaySettingsViewModel {
    /** 已選的值（網址 > 已存 > 預設） */
    readonly values: Readonly<DisplayOptionValues>;
    /** 現在能不能重新載入頁面：PLAY 進行中不行（這一場會不見） */
    readonly canReload: boolean;
}
