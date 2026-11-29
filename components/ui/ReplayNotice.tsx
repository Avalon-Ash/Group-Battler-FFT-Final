import React from 'react';
import { Icons } from './icons';
import { IconButton } from './primitives';
import { UI_Z } from '../../constants';

export interface ReplayNoticeProps {
    onDismiss: () => void;
}

/**
 * 回放載入提示：這份回放是用別的模擬規則錄的，重播結果可能和當時不同（engine/presentation/ReplayIO.ts 的 mayDiffer）。
 * 不擋操作（外層 pointer-events-none，只有關閉鈕收滑鼠）；由呼叫端決定要不要掛上。
 */
export const ReplayNotice: React.FC<ReplayNoticeProps> = ({ onDismiss }) => (
    <div
        role="status"
        data-testid="replay-notice"
        className="fixed top-24 left-1/2 -translate-x-1/2 pointer-events-none w-11/12 max-w-md"
        style={{ zIndex: UI_Z.OVERLAY }}
    >
        <div className="shell shell-popover mat-blur rounded-ui-card px-4 py-3 border-warn/50 flex items-center gap-3 shadow-lg">
            <Icons.Warning className="w-5 h-5 text-text-warn shrink-0" />
            <span className="text-ui-body text-fg-secondary flex-1">Recorded with older rules — playback may differ</span>
            <IconButton label="Dismiss" variant="ghost" size="sm" className="pointer-events-auto shrink-0" onClick={onDismiss}>
                <Icons.Close className="w-4 h-4" />
            </IconButton>
        </div>
    </div>
);
