import React from 'react';
import { useDirectorSettingsValues } from '../settings/SettingsWindows';
import { useCommands } from '../../../hooks/useEnginePort';
import { refreshEngineViews } from '../../../hooks/useEngineView';
import { UI_SETTINGS } from '../../../constants';
import { setShowcasePrefs, useShowcasePrefs, type LayoutPreset } from './showcasePrefs';
import { Button, Card, SectionHeading, SettingRow, Slider, Switch } from '../primitives';
import type { UICommand } from '../../../types';

const LAYOUT_OPTIONS: { value: LayoutPreset; label: string; testId: string }[] = [
    { value: 'CENTER', label: '中央', testId: 'showcase-layout-center' },
    { value: 'BOTTOM_CENTER', label: '中下', testId: 'showcase-layout-bottom_center' },
    { value: 'BOTTOM_LEFT', label: '左下', testId: 'showcase-layout-bottom_left' },
    { value: 'BOTTOM_RIGHT', label: '右下', testId: 'showcase-layout-bottom_right' },
];

/**
 * 展示模式的面板：自動鏡頭、輪播速度、標題版位，各只有一個開關。
 * 速度顯示玩家選的值、每一局都套用（showcasePrefs）；引擎自己的倍率在結算慢動作與換局時會變。
 * 鏡頭細調與玩法（陣營、縮圈）在手動模式的 DIRECTOR SETTINGS、GAMEPLAY，這裡不重複。
 */
export const ShowcaseSettings: React.FC = () => {
    const { layout, speed } = useShowcasePrefs();
    const { directorEnabled } = useDirectorSettingsValues();
    const speedRange = UI_SETTINGS.TIME_SCALE;
    const { send } = useCommands();

    // 設定指令當場套用；立刻刷新，不等下一次輪詢
    const apply = (cmd: UICommand) => {
        send(cmd);
        refreshEngineViews();
    };

    return (
        <div className="w-full max-w-2xl mx-auto p-3 flex flex-col gap-3 select-none">
            <Card className="flex flex-col gap-3 p-3">
                <SettingRow label="自動鏡頭" description="導播自己找戰況拍">
                    <Switch
                        checked={directorEnabled}
                        onChange={(enabled) => apply({ type: 'SET_DIRECTOR_ENABLED', enabled })}
                        ariaLabel="自動鏡頭"
                        inputTestId="showcase-toggle-director"
                    />
                </SettingRow>
                {/* 滑桿自己一行（和 DIRECTOR SETTINGS 同一種排法）：存過的窄視窗也不會折行 */}
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="text-ui-body text-fg-primary">輪播速度</div>
                        <span className="font-mono text-ui-num text-fg-secondary shrink-0">{speed.toFixed(1)}x</span>
                    </div>
                    <Slider
                        min={speedRange.min}
                        max={speedRange.max}
                        step={speedRange.step}
                        value={speed}
                        ariaLabel="輪播速度"
                        className="setting-slider"
                        inputTestId="showcase-slider-timescale"
                        onChange={(next) => { setShowcasePrefs({ speed: next }); apply({ type: 'SET_TIME_SCALE', timeScale: next }); }}
                    />
                </div>
            </Card>

            <Card className="showcase-title-position flex flex-col gap-3 p-3">
                <SectionHeading>TITLE POSITION</SectionHeading>
                <div className="grid grid-cols-4 gap-2">
                    {LAYOUT_OPTIONS.map((opt) => (
                        <Button
                            key={opt.value}
                            size="sm"
                            data-testid={opt.testId}
                            data-state={layout === opt.value ? 'on' : undefined}
                            onClick={() => setShowcasePrefs({ layout: opt.value })}
                        >
                            {opt.label}
                        </Button>
                    ))}
                </div>
            </Card>
        </div>
    );
};
