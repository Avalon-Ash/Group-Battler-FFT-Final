import React from 'react';
import { Icons } from './icons';
import { UI_Z } from '../../constants';
import { useCompactViewport } from '../../hooks/useCompactViewport';
import { cn } from './primitives/cn';

export interface FactionWarningProps {
    show: boolean;
}

export const FactionWarning: React.FC<FactionWarningProps> = ({ show }) => {
    const isCompact = useCompactViewport();
    if (!show) return null;

    return (
        <div
            className={cn('fixed left-1/2 -translate-x-1/2 pointer-events-none w-11/12 max-w-md', !isCompact && 'top-24')}
            // 手機的地圖工具列在上緣，放到播放列上方才不蓋住接下來要按的部署鈕
            style={{ zIndex: UI_Z.OVERLAY, bottom: isCompact ? 'var(--ui-bar-inset, 0px)' : undefined }}
        >
            <div className="animate-slide-down shell shell-popover mat-blur rounded-ui-card px-4 py-3 border-danger/50 flex items-center gap-3 shadow-lg">
                <Icons.Warning className="w-5 h-5 text-text-danger shrink-0" />
                <div className="flex flex-col">
                    <span className="ui-heading text-text-danger">DEPLOYMENT ERROR</span>
                    <span className="text-ui-body text-fg-secondary">請部署雙方單位以開始戰鬥。</span>
                </div>
            </div>
        </div>
    );
};
