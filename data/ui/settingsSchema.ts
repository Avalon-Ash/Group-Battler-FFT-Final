import { CAMERA_USER, UI_SETTINGS } from '../../constants';
import { UICommand } from '../../types';

type SettingFieldKind = 'heading' | 'toggle' | 'slider' | 'action';

interface BaseSettingField {
    id: string;
    label: string;
    description?: string;
    kind: SettingFieldKind;
}

export interface ToggleSettingField extends BaseSettingField {
    kind: 'toggle';
    createCommand: (val: boolean) => UICommand;
}

export interface SliderSettingField extends BaseSettingField {
    kind: 'slider';
    min: number;
    max: number;
    step: number;
    format?: (val: number) => string;
    /** 動態上限：取 values[maxValueId]（數字時）取代 max */
    maxValueId?: string;
    createCommand: (val: number) => UICommand;
}

/** 分類抬頭：只顯示標題，不對應任何設定值。 */
interface HeadingSettingField extends BaseSettingField {
    kind: 'heading';
}

/** 動作按鈕：按下送出一個指令，不對應設定值。 */
interface ActionSettingField extends BaseSettingField {
    kind: 'action';
    createCommand: () => UICommand;
}

export type SettingField = HeadingSettingField | ToggleSettingField | SliderSettingField | ActionSettingField;

const percent = (val: number) => `${Math.round(val * 100)}%`;

/** 使用者的鏡頭參數：字、範圍、步幅都讀 CAMERA_USER，這裡只決定順序與顯示格式 */
export const CAMERA_SETTINGS_SCHEMA: SettingField[] = [
    { id: 'auto', label: CAMERA_USER.auto.label, description: CAMERA_USER.auto.hint, kind: 'toggle', createCommand: (auto) => ({ type: 'SET_CAMERA_USER', auto }) },
    { id: 'closeness', kind: 'slider', ...CAMERA_USER.closeness, description: CAMERA_USER.closeness.hint, format: percent, createCommand: (closeness) => ({ type: 'SET_CAMERA_USER', closeness }) },
    { id: 'follow', kind: 'slider', ...CAMERA_USER.follow, description: CAMERA_USER.follow.hint, format: (val) => val.toFixed(1), createCommand: (follow) => ({ type: 'SET_CAMERA_USER', follow }) },
    { id: 'shake', kind: 'slider', ...CAMERA_USER.shake, description: CAMERA_USER.shake.hint, format: percent, createCommand: (shake) => ({ type: 'SET_CAMERA_USER', shake }) },
];

export const ZONE_SETTINGS_SCHEMA: SettingField[] = [
    {
        id: 'zoneEnabled',
        label: '縮圈開關',
        kind: 'toggle',
        createCommand: (enabled: boolean): UICommand => ({
            type: 'SET_ZONE_CONFIG',
            config: { enabled },
        }),
    },
    {
        id: 'initialRadius',
        label: '初始安全半徑',
        kind: 'slider',
        min: UI_SETTINGS.ZONE_INITIAL_RADIUS.min,
        max: UI_SETTINGS.ZONE_INITIAL_RADIUS.max,
        step: UI_SETTINGS.ZONE_INITIAL_RADIUS.step,
        format: (val: number) => String(Math.round(val)),
        createCommand: (initialRadius: number): UICommand => ({
            type: 'SET_ZONE_CONFIG',
            config: { initialRadius },
        }),
    },
    {
        id: 'shrinkInterval',
        label: '縮圈間隔',
        kind: 'slider',
        min: UI_SETTINGS.ZONE_SHRINK_INTERVAL.min,
        max: UI_SETTINGS.ZONE_SHRINK_INTERVAL.max,
        step: UI_SETTINGS.ZONE_SHRINK_INTERVAL.step,
        format: (val: number) => `${Math.round(val)} 秒`,
        createCommand: (shrinkInterval: number): UICommand => ({
            type: 'SET_ZONE_CONFIG',
            config: { shrinkInterval },
        }),
    },
    {
        id: 'minRadius',
        label: '極限圈半徑',
        kind: 'slider',
        min: UI_SETTINGS.ZONE_MIN_RADIUS.min,
        max: UI_SETTINGS.ZONE_MIN_RADIUS.max,
        step: UI_SETTINGS.ZONE_MIN_RADIUS.step,
        format: (val: number) => String(Math.round(val)),
        createCommand: (minRadius: number): UICommand => ({
            type: 'SET_ZONE_CONFIG',
            config: { minRadius },
        }),
    },
];

/** 遊戲玩法面板：開局陣營（下一局生效，按鈕立即重開）＋縮圈 */
export const GAMEPLAY_SETTINGS_SCHEMA: SettingField[] = [
    { id: 'headingFactions', label: 'FACTIONS', kind: 'heading' },
    {
        id: 'battleFactions',
        label: '陣營數量',
        kind: 'slider',
        min: UI_SETTINGS.BATTLE_FACTIONS.min,
        max: UI_SETTINGS.BATTLE_FACTIONS.max,
        maxValueId: 'battleFactionsMax',
        step: UI_SETTINGS.BATTLE_FACTIONS.step,
        format: (val: number) => `${Math.round(val)} 個`,
        createCommand: (factions: number): UICommand => ({
            type: 'SET_BATTLE_SETUP',
            setup: { factions },
        }),
    },
    {
        id: 'battleUnitsPerFaction',
        label: '每陣營人數（1＝大逃殺）',
        kind: 'slider',
        min: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.min,
        max: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.max,
        maxValueId: 'battleUnitsMax',
        step: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.step,
        format: (val: number) => `${Math.round(val)} 人`,
        createCommand: (unitsPerFaction: number): UICommand => ({
            type: 'SET_BATTLE_SETUP',
            setup: { unitsPerFaction },
        }),
    },
    {
        id: 'battleApply',
        label: '套用並重新開局',
        description: '不按的話，下一局才換成新設定',
        kind: 'action',
        createCommand: (): UICommand => ({ type: 'APPLY_BATTLE_SETUP' }),
    },
    { id: 'headingZone', label: 'ZONE', kind: 'heading' },
    ...ZONE_SETTINGS_SCHEMA,
];
