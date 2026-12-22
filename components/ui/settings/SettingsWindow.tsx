import React, { useState } from 'react';
import { Tabs, TabsContent, type TabItem } from '../primitives';
import { AudioSettingsWindow } from './AudioSettingsWindow';
import { DisplaySettingsWindow } from './DisplaySettingsWindow';

// 分頁宣告在外部避免重繪反覆卸載重建（tools/ui-e2e/ui-remount-audit.mjs 量測結果）
const SETTINGS_TABS: TabItem[] = [
    { value: 'AUDIO', label: 'AUDIO', testId: 'settings-tab-audio' },
    { value: 'DISPLAY', label: 'DISPLAY', testId: 'settings-tab-display' },
];

/** 聲音與畫面選項合成一個視窗（使用者 2026-12-23）：展示、手動、PLAY 都能開。兩頁的內容各自一個檔。 */
export const SettingsWindow: React.FC = () => {
    const [tab, setTab] = useState('AUDIO');
    return (
        <Tabs value={tab} onValueChange={setTab} tabs={SETTINGS_TABS} className="h-full select-none">
            <TabsContent value="AUDIO" className="ui-scroll -mt-3 min-h-0 flex-1 overflow-y-auto">
                <AudioSettingsWindow />
            </TabsContent>
            <TabsContent value="DISPLAY" className="ui-scroll -mt-3 min-h-0 flex-1 overflow-y-auto">
                <DisplaySettingsWindow />
            </TabsContent>
        </Tabs>
    );
};
