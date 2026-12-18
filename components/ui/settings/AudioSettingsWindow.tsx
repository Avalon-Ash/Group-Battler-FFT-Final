import React, { useEffect, useState } from 'react';
import { AUDIO } from '../../../constants';
import { useCommands, useView } from '../../../hooks/useEnginePort';
import { refreshEngineViews } from '../../../hooks/useEngineView';
import type { AudioBusType } from '../../../data/audio/cues';
import { checkAnnouncerAvailable, selectAudioSettingsView } from '../../../engine/systems/ui/views/l2';
import { AUDIO_BUS_SLIDERS } from '../../../data/ui/labels/l2';
import { LICENSE_URL, MUSIC_CREDITS } from '../../../data/audio/musicCredits';
import { Icons } from '../icons';
import { Card, SettingRow, Slider, Switch } from '../primitives';
import type { UICommand } from '../../../types';

export interface AudioSettingsWindowProps {
    engine?: unknown;
}

const VOLUME_STEP = 0.01;

export const AudioSettingsWindow: React.FC<AudioSettingsWindowProps> = () => {
    const settings = useView(selectAudioSettingsView);
    const { send } = useCommands();
    const [announcerAvailable, setAnnouncerAvailable] = useState(false);

    useEffect(() => {
        let alive = true;
        void checkAnnouncerAvailable().then((ok) => {
            if (alive) setAnnouncerAvailable(ok);
        });
        return () => {
            alive = false;
        };
    }, []);

    const isUrlMuted = typeof window !== 'undefined' && window.location
        ? new URLSearchParams(window.location.search).has(AUDIO.QUERY_MUTE_KEY)
        : false;

    if (!settings) return null;

    // 設定指令當場套用；立刻刷新，滑桿不等下一次輪詢
    const apply = (cmd: UICommand) => {
        send(cmd);
        refreshEngineViews();
    };
    const handleVolumeChange = (bus: AudioBusType, volume: number) => apply({ type: 'SET_AUDIO_VOLUME', bus, volume });
    const handleToggleMute = (muted: boolean) => apply({ type: 'SET_AUDIO_MUTED', muted });
    const handleToggleAnnouncer = (enabled: boolean) => apply({ type: 'SET_AUDIO_ANNOUNCER', enabled });

    return (
        <div data-testid="audio-settings-window" className="w-full max-w-2xl mx-auto p-4 flex flex-col gap-4 ui-scroll overflow-y-auto select-none">
            {isUrlMuted && (
                <div
                    data-testid="url-muted-indicator"
                    className="card flex items-center gap-3 p-3 text-fg-primary"
                >
                    <Icons.Volume className="h-5 w-5 shrink-0 text-text-warn" />
                    <span className="text-ui-label text-fg-secondary">
                        已靜音（URL 參數 ?mute）：音訊引擎未初始化，所有聲音停用
                    </span>
                </div>
            )}

            <Card className="flex flex-col gap-3 p-3">
                <SettingRow
                    label="靜音所有音效"
                    description="一鍵關閉所有匯流排輸出"
                >
                    <Switch
                        checked={settings.muted}
                        onChange={handleToggleMute}
                        ariaLabel="靜音所有音效"
                        inputTestId="btn-mute-toggle"
                    />
                </SettingRow>

                {announcerAvailable && (
                    <SettingRow
                        label="擊殺播報"
                        description="First Blood、Killing Spree… 語音"
                    >
                        <Switch
                            checked={settings.announcer}
                            onChange={handleToggleAnnouncer}
                            ariaLabel="擊殺播報"
                            inputTestId="btn-announcer-toggle"
                        />
                    </SettingRow>
                )}
            </Card>

            <Card className="flex flex-col gap-3 p-3">
                {AUDIO_BUS_SLIDERS.map(({ bus, label, desc }) => {
                    const val = settings[bus];
                    const percent = Math.round(val * 100);
                    return (
                        <SettingRow
                            key={bus}
                            label={label}
                            description={desc}
                        >
                            <div className="flex items-center gap-2 w-48 max-w-full">
                                <Slider
                                    value={val}
                                    onChange={(next) => handleVolumeChange(bus, next)}
                                    min={0}
                                    max={1}
                                    step={VOLUME_STEP}
                                    disabled={settings.muted}
                                    ariaLabel={label}
                                    inputTestId={`slider-${bus}`}
                                />
                                <span className="w-10 text-right font-mono text-ui-num text-fg-secondary shrink-0">
                                    {percent}%
                                </span>
                            </div>
                        </SettingRow>
                    );
                })}
            </Card>

            <Card data-testid="music-credits" className="flex flex-col gap-2 p-3 select-text">
                <span className="ui-heading text-ui-label text-fg-muted">MUSIC CREDITS</span>
                {MUSIC_CREDITS.map((c) => (
                    <div key={c.track} className="text-ui-label text-fg-secondary">
                        <a className="text-fg-primary underline" href={c.url} target="_blank" rel="noreferrer">{c.title}</a>
                        {` — ${c.author} · `}
                        <a className="underline" href={LICENSE_URL[c.license]} target="_blank" rel="license noreferrer">{c.license}</a>
                        {c.adapted && '（已調整響度）'}
                    </div>
                ))}
            </Card>
        </div>
    );
};
