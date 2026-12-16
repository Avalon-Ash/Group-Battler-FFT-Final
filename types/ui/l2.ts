import type { AudioBusType } from '../../data/audio/cues';
import type { DisplayOptionValues } from '../../constants/displayOptions';
import type { R3dFallbackReason } from '../../engine/render3d/RendererChoice';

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

type ShowcaseTabKey = 'SYSTEM' | 'CAMERA' | 'VISUAL' | 'GAMEPLAY';

/** 畫面選項視窗（ADR 0049） */
export interface DisplaySettingsViewModel {
    /** 已選的值（網址 > 已存 > 預設） */
    readonly values: Readonly<DisplayOptionValues>;
    /** 這一頁實際在用 3D */
    readonly active3d: boolean;
    /** 要 3D 卻退回 2.5D 的原因；沒退回是 null */
    readonly fallback: R3dFallbackReason | null;
    /** 退回時記下的錯誤訊息；沒有是 null */
    readonly fallbackDetail: string | null;
}
