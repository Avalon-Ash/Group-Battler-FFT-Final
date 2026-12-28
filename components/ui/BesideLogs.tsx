import React from 'react';
import { UI_WINDOW } from '../../constants';
import { WINDOW_DEF_MAP } from '../../data/ui/windows';
import { useWindowState } from '../../hooks/useWindowStore';
import { roomFor } from './window/windowStore';

/** 卡片兩側的空位：平分剩下的寬度，但各有下限。左邊的下限放得下紀錄視窗，所以寬的畫面卡片照舊置中，窄的才往右站 */
const Side: React.FC<{ minWidth: number }> = ({ minWidth }) => <div className="grow shrink-0 basis-0" style={{ minWidth }} />;

/** 結算卡（手動與 PLAY 共用）放在橫向 flex 裡：紀錄視窗開著就讓位給它。手機的視窗是底部面板，不讓 */
export const BesideLogs: React.FC<{ isCompact?: boolean; children: React.ReactNode }> = ({ isCompact, children }) => {
    const isLogsOpen = useWindowState('logs')?.isOpen ?? false;
    const isAside = isLogsOpen && !isCompact;
    return (
        <>
            {isAside && <Side minWidth={roomFor(WINDOW_DEF_MAP.logs)} />}
            {children}
            {isAside && <Side minWidth={UI_WINDOW.MAXIMIZE_MARGIN} />}
        </>
    );
};
