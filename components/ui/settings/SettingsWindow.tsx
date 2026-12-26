import React, { useState } from 'react';
import { Tabs, TabsContent, type TabItem } from '../primitives';
import { AudioSettingsWindow } from './AudioSettingsWindow';
import { DisplaySettingsWindow } from './DisplaySettingsWindow';
import { CameraSettings } from './SettingsWindows';

// 分頁宣告在外部避免重繪反覆卸載重建（tools/ui-e2e/ui-remount-audit.mjs 量測結果）
const SETTINGS_TABS: TabItem[] = [
    { value: 'AUDIO', label: 'AUDIO', testId: 'settings-tab-audio' },
    { value: 'DISPLAY', label: 'DISPLAY', testId: 'settings-tab-display' },
    { value: 'CAMERA', label: 'CAMERA', testId: 'settings-tab-camera' },
];

/** 這個瀏覽器分頁記住上次停在哪一頁：DISPLAY 有些選項切了會重新載入，載回來要停在原處，才能來回比較 */
const TAB_STORAGE_KEY = 'tactical_settings_tab';

function readTab(): string {
    try {
        const saved = sessionStorage.getItem(TAB_STORAGE_KEY);
        return SETTINGS_TABS.find((t) => t.value === saved)?.value ?? 'AUDIO';
    } catch {
        return 'AUDIO';
    }
}

/** 聲音、畫面、鏡頭合成一個視窗（使用者 2026-12-23；鏡頭 12-26）：展示、手動、PLAY 都能開。 */
export const SettingsWindow: React.FC = () => {
    const [tab, setTab] = useState(readTab);
    const changeTab = (next: string) => {
        setTab(next);
        try { sessionStorage.setItem(TAB_STORAGE_KEY, next); } catch { /* 存不了就不記，下次從 AUDIO 開始 */ }
    };
    return (
        <Tabs value={tab} onValueChange={changeTab} tabs={SETTINGS_TABS} className="h-full select-none">
            <TabsContent value="AUDIO" className="ui-scroll -mt-3 min-h-0 flex-1 overflow-y-auto">
                <AudioSettingsWindow />
            </TabsContent>
            <TabsContent value="DISPLAY" className="ui-scroll -mt-3 min-h-0 flex-1 overflow-y-auto">
                <DisplaySettingsWindow />
            </TabsContent>
            <TabsContent value="CAMERA" className="ui-scroll -mt-3 min-h-0 flex-1 overflow-y-auto">
                <CameraSettings />
            </TabsContent>
        </Tabs>
    );
};
