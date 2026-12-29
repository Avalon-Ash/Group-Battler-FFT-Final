import React from 'react';
import { UI_WINDOW } from '../../constants';
import { WINDOW_DEF_MAP } from '../../data/ui/windows';
import { useWindowState } from '../../hooks/useWindowStore';
import { cn } from './primitives/cn';
import { roomFor } from './window/windowStore';

/** 卡片兩側的空位：平分剩下的寬度，但各有下限。左邊的下限放得下紀錄視窗，所以寬的畫面卡片照舊置中，窄的才往右站 */
const Side: React.FC<{ minWidth: number }> = ({ minWidth }) => <div className="grow shrink-0 basis-0" style={{ minWidth }} />;

/** 結算卡（手動與 PLAY 共用）的捲動區，紀錄視窗開著就讓位給它：寬的畫面往右站，手機的視窗是底部面板，待在它上面（index.css 的 .result-above-sheet） */
export const BesideLogs: React.FC<{ isCompact?: boolean; children: React.ReactNode }> = ({ isCompact, children }) => {
    const isLogsOpen = useWindowState('logs')?.isOpen ?? false;
    const isAside = isLogsOpen && !isCompact;
    return (
        <div className={cn('absolute inset-0 flex overflow-y-auto', isLogsOpen && isCompact && 'result-above-sheet')}>
            {isAside && <Side minWidth={roomFor(WINDOW_DEF_MAP.logs)} />}
            {children}
            {isAside && <Side minWidth={UI_WINDOW.MAXIMIZE_MARGIN} />}
        </div>
    );
};
