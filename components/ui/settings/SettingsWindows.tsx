import React from 'react';
import { SchemaForm } from './SchemaForm';
import {
    CAMERA_SETTINGS_SCHEMA,
    GAMEPLAY_SETTINGS_SCHEMA,
} from '../../../data/ui/settingsSchema';
import { useCommands, useView } from '../../../hooks/useEnginePort';
import {
    selectCameraSettingsView,
    selectGameplaySettingsView,
} from '../../../engine/systems/ui/views/l2';
import type {
    GameplaySettingsViewModel,
} from '../../../types/ui/l2';
import { CAMERA_USER_DEFAULTS, UI_SETTINGS } from '../../../constants';
import { refreshEngineViews } from '../../../hooks/useEngineView';
import { Card } from '../primitives';
import type { UICommand } from '../../../types';

const DEFAULT_GAMEPLAY_SETTINGS: GameplaySettingsViewModel = Object.freeze({
    zoneEnabled: true,
    initialRadius: UI_SETTINGS.ZONE_INITIAL_RADIUS.default,
    shrinkInterval: UI_SETTINGS.ZONE_SHRINK_INTERVAL.default,
    minRadius: UI_SETTINGS.ZONE_MIN_RADIUS.default,
    battleFactions: UI_SETTINGS.BATTLE_FACTIONS.default,
    battleUnitsPerFaction: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.default,
});

export function useGameplaySettingsValues(): GameplaySettingsViewModel {
    const view = useView(selectGameplaySettingsView);
    return view ?? DEFAULT_GAMEPLAY_SETTINGS;
}

/** SETTINGS 的 CAMERA 頁：使用者的鏡頭參數（CAMERA_USER）只在這裡調 */
export const CameraSettings: React.FC = () => {
    const values = useView(selectCameraSettingsView) ?? CAMERA_USER_DEFAULTS;
    const { send } = useCommands();
    // 拖滑桿時立刻反映，不等下一次輪詢
    const apply = (cmd: UICommand) => { send(cmd); refreshEngineViews(); };

    return (
        <div className="w-full max-w-2xl mx-auto p-4">
            <Card className="p-3">
                <SchemaForm fields={CAMERA_SETTINGS_SCHEMA} values={values} onChange={apply} className="pb-0" />
            </Card>
        </div>
    );
};

export const GameplaySettingsWindow: React.FC = () => {
    const values = useGameplaySettingsValues();
    const { send } = useCommands();

    return (
        <div className="w-full h-full p-4 overflow-y-auto ui-scroll select-none">
            <SchemaForm
                fields={GAMEPLAY_SETTINGS_SCHEMA}
                values={values}
                onChange={send}
            />
        </div>
    );
};
