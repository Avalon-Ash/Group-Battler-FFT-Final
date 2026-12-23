import React from 'react';
import { DISPLAY_OPTIONS, DISPLAY_OPTION_KEYS, overridingOption, type DisplayOptionKey } from '../../../constants/displayOptions';
import { useCommands, useView } from '../../../hooks/useEnginePort';
import { refreshEngineViews } from '../../../hooks/useEngineView';
import { selectDisplaySettingsView } from '../../../engine/systems/ui/views/l2';
import { DISPLAY_RELOAD_LOCKED } from '../../../data/ui/labels/l2';
import { Icons } from '../icons';
import { Card, SettingRow, Switch, Tag } from '../primitives';

export interface DisplaySettingsWindowProps {
    engine?: unknown;
}

/**
 * 畫面選項（ADR 0049）：項目、圖示、短標、要不要重載都讀 constants/displayOptions.ts 的正本表。
 * 寫入只走 SET_DISPLAY_OPTION；要重載的項目送出後重新載入頁面，所以 PLAY 進行中鎖住（重載會丟掉這一場）。
 * 被另一項蓋過、切了沒有作用的不列（overridingOption）。
 */
export const DisplaySettingsWindow: React.FC<DisplaySettingsWindowProps> = () => {
    const view = useView(selectDisplaySettingsView);
    const { send } = useCommands();
    if (!view) return null;

    const toggle = (key: DisplayOptionKey, value: boolean) => {
        send({ type: 'SET_DISPLAY_OPTION', key, value });
        if (DISPLAY_OPTIONS[key].reload) {
            window.location.reload();
            return;
        }
        refreshEngineViews();
    };

    return (
        <div data-testid="display-settings-window" className="w-full max-w-2xl mx-auto p-4">
            <Card className="flex flex-col gap-3 p-3">
                {DISPLAY_OPTION_KEYS.filter((key) => overridingOption(key, view.values) === null).map((key) => {
                    const def = DISPLAY_OPTIONS[key];
                    const Icon = Icons[def.icon];
                    const locked = def.reload && !view.canReload;
                    return (
                        <SettingRow
                            key={key}
                            data-testid={`display-row-${key}`}
                            label={
                                <span className="flex items-center gap-2 font-mono">
                                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                                    {def.label}
                                    {def.reload && <Tag>RELOAD</Tag>}
                                </span>
                            }
                            description={locked ? DISPLAY_RELOAD_LOCKED : def.hint}
                        >
                            <Switch
                                checked={view.values[key]}
                                onChange={(next) => toggle(key, next)}
                                disabled={locked}
                                ariaLabel={def.label}
                                inputTestId={`display-toggle-${key}`}
                            />
                        </SettingRow>
                    );
                })}
            </Card>
        </div>
    );
};
