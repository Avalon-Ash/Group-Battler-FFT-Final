import React from 'react';
import { useDirectorSettingsValues } from '../settings/SettingsWindows';
import { useCommands, useView } from '../../../hooks/useEnginePort';
import { refreshEngineViews } from '../../../hooks/useEngineView';
import { selectGamePlaybackView } from '../../../engine/systems/ui/selectors';
import { UI_SETTINGS } from '../../../constants';
import { setShowcaseLayout, useShowcaseLayout, type LayoutPreset } from './showcaseLayout';
import { Button, Card, SectionHeading, SettingRow, Slider, Switch } from '../primitives';
import type { UICommand } from '../../../types';

const LAYOUT_OPTIONS: { value: LayoutPreset; label: string; testId: string }[] = [
    { value: 'CENTER', label: '中央', testId: 'showcase-layout-center' },
    { value: 'BOTTOM_CENTER', label: '中下', testId: 'showcase-layout-bottom_center' },
    { value: 'BOTTOM_LEFT', label: '左下', testId: 'showcase-layout-bottom_left' },
    { value: 'BOTTOM_RIGHT', label: '右下', testId: 'showcase-layout-bottom_right' },
];

/**
 * 展示模式的面板：自動鏡頭、輪播速度、標題版位，各只有一個開關，值都讀引擎。
 * 鏡頭細調與玩法（陣營、縮圈）在手動模式的 DIRECTOR SETTINGS、GAMEPLAY，這裡不重複。
 */
export const ShowcaseSettings: React.FC = () => {
    const layout = useShowcaseLayout();
    const { directorEnabled } = useDirectorSettingsValues();
    const speed = UI_SETTINGS.TIME_SCALE;
    // 讀目標倍率：實際倍率在緩動，滑桿跟著它會自己滑動
    const timeScale = useView(selectGamePlaybackView)?.targetTimeScale ?? speed.default;
    const { send } = useCommands();

    // 設定指令當場套用；立刻刷新，不等下一次輪詢
    const apply = (cmd: UICommand) => {
        send(cmd);
        refreshEngineViews();
    };

    return (
        <div className="w-full max-w-2xl mx-auto p-4 flex flex-col gap-4 select-none">
            <Card className="flex flex-col gap-3 p-3">
                <SettingRow label="自動鏡頭" description="導播自己找戰況拍">
                    <Switch
                        checked={directorEnabled}
                        onChange={(enabled) => apply({ type: 'SET_DIRECTOR_ENABLED', enabled })}
                        ariaLabel="自動鏡頭"
                        inputTestId="showcase-toggle-director"
                    />
                </SettingRow>
                <SettingRow label="輪播速度">
                    <div className="flex items-center gap-2 w-36 max-w-full">
                        <Slider
                            min={speed.min}
                            max={speed.max}
                            step={speed.step}
                            value={timeScale}
                            ariaLabel="輪播速度"
                            className="setting-slider"
                            inputTestId="showcase-slider-timescale"
                            onChange={(next) => apply({ type: 'SET_TIME_SCALE', timeScale: next })}
                        />
                        <span className="w-10 text-right font-mono text-ui-num text-fg-secondary shrink-0">
                            {timeScale.toFixed(1)}x
                        </span>
                    </div>
                </SettingRow>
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
                            onClick={() => setShowcaseLayout(opt.value)}
                        >
                            {opt.label}
                        </Button>
                    ))}
                </div>
            </Card>
        </div>
    );
};
