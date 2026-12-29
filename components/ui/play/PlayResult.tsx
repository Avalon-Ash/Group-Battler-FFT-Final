import React from 'react';
import { UI_Z } from '../../../constants';
import { BesideLogs } from '../BesideLogs';
import { Button } from '../primitives';
import { Icons } from '../icons';
import { cn } from '../primitives/cn';
import { PLAY_TEXT } from '../../../data/ui/labels/play';
import { OUTCOME_TITLE, OUTCOME_TONE } from '../../../data/ui/labels/outcome';

/** PLAY 的結算（P4）：從主角陣營看勝負；再來一場（同一個主角設定）或回主畫面。 */
export interface PlayResultProps {
    outcome: 'WIN' | 'LOSE' | 'DRAW';
    isCompact?: boolean;
    onNext: () => void;
    onMenu: () => void;
    onOpenLogs: () => void;
}

export const PlayResult: React.FC<PlayResultProps> = ({ outcome, isCompact, onNext, onMenu, onOpenLogs }) => (
    <div
        data-testid="play-result"
        data-outcome={outcome}
        className="pointer-events-auto absolute inset-0 ui-scrim mat-blur"
        // 在視窗之下：按「戰鬥記錄」開的視窗要蓋得過它
        style={{ zIndex: UI_Z.HUD }}
    >
        <BesideLogs isCompact={isCompact}>
            <div data-window-avoid className={cn('result-card shell shell-window rounded-ui-window m-auto flex w-full max-w-sm flex-col items-center text-center', isCompact ? 'p-5 gap-3' : 'p-8 gap-5')}>
                <span className="ui-heading text-ui-label text-fg-muted block">{PLAY_TEXT.SETUP_KICKER}</span>
                <h2 className={cn('ui-heading text-ui-display', OUTCOME_TONE[outcome])}>{OUTCOME_TITLE[outcome]}</h2>
                <div className="result-actions flex flex-col gap-3 w-full">
                    <Button data-testid="play-next-btn" variant="primary" size={isCompact ? 'sm' : 'md'} onClick={onNext} className="w-full">
                        <Icons.Restart className="h-4 w-4" />
                        <span>{PLAY_TEXT.NEXT}</span>
                    </Button>
                    <Button data-testid="play-logs-btn" variant="secondary" size={isCompact ? 'sm' : 'md'} onClick={onOpenLogs} className="w-full">
                        <Icons.Log className="h-4 w-4" />
                        <span>{PLAY_TEXT.LOGS}</span>
                    </Button>
                    <Button data-testid="play-menu-btn" variant="secondary" size={isCompact ? 'sm' : 'md'} onClick={onMenu} className="w-full">
                        <Icons.Close className="h-4 w-4" />
                        <span>{PLAY_TEXT.MENU}</span>
                    </Button>
                </div>
            </div>
        </BesideLogs>
    </div>
);

