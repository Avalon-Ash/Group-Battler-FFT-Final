import React from 'react';
import { DISPLAY_OPTIONS, DISPLAY_OPTION_KEYS, overridingOption, type DisplayOptionKey } from '../../../constants/displayOptions';
import { useCommands, useView } from '../../../hooks/useEnginePort';
import { refreshEngineViews } from '../../../hooks/useEngineView';
import { selectDisplaySettingsView } from '../../../engine/systems/ui/views/l2';
import { Icons } from '../icons';
import { Card, SettingRow, Switch, Tag } from '../primitives';

export interface DisplaySettingsWindowProps {
    engine?: unknown;
}

/**
 * 畫面選項（ADR 0049）：項目、圖示、短標、要不要重載都讀 constants/displayOptions.ts 的正本表。
 * 寫入只走 SET_DISPLAY_OPTION；要重載的項目送出後重新載入頁面。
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
        <div data-testid="display-settings-window" className="w-full max-w-2xl mx-auto p-4 flex flex-col gap-4 ui-scroll overflow-y-auto select-none">
            {view.fallback && (
                <div data-testid="r3d-fallback-notice" className="card flex items-center gap-3 p-3 text-fg-primary">
                    <Icons.Warning className="h-5 w-5 shrink-0 text-text-warn" />
                    <span className="text-ui-label text-fg-secondary">
                        3D 無法使用（{view.fallback}），這個分頁改用 2.5D；關掉分頁重開會再試一次。
                        {view.fallbackDetail && (
                            <span data-testid="r3d-fallback-detail" className="mt-1 block break-all font-mono text-fg-muted">
                                {view.fallbackDetail}
                            </span>
                        )}
                    </span>
                </div>
            )}
            <Card className="flex flex-col gap-3 p-3">
                {DISPLAY_OPTION_KEYS.map((key) => {
                    const def = DISPLAY_OPTIONS[key];
                    const Icon = Icons[def.icon];
                    const wrongPipeline = (def.only === '3d' && !view.active3d) || (def.only === '2d' && view.active3d);
                    const overridden = overridingOption(key, view.values);
                    const disabled = wrongPipeline || overridden !== null;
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
                            description={wrongPipeline ? (def.only === '3d' ? '3D ONLY' : '2.5D ONLY') : overridden !== null ? `${DISPLAY_OPTIONS[overridden].label} ON` : def.hint}
                        >
                            <Switch
                                checked={view.values[key]}
                                onChange={(next) => toggle(key, next)}
                                disabled={disabled}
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
