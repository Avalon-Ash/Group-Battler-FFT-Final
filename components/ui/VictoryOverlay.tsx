import React from 'react';
import { BattleSetup, Team } from '../../types';
import { getFactionSkin } from '../../data/units/factionSkin';
import { OUTCOME_TITLE, OUTCOME_TONE } from '../../data/ui/labels/outcome';
import { UI_WINDOW, UI_Z } from '../../constants';
import { WINDOW_DEF_MAP } from '../../data/ui/windows';
import { useWindowState } from '../../hooks/useWindowStore';
import { roomFor } from './window/windowStore';
import { Button } from './primitives/Button';
import { Icons } from './icons';
import { cn } from './primitives/cn';

export interface VictoryOverlayProps {
    /** null＝平手（場上沒有人活著） */
    winner: Team | null;
    winnerId?: string | null;
    winnerSide?: number | null;
    battleSetup?: BattleSetup;
    isCompact?: boolean;
    nextLevel: () => void;
    onOpenLogs: () => void;
    rematch: () => void;
    /** 從開戰快照重播這一場（契約 S3） */
    onReplay: () => void;
    /** 下載這一場的回放檔 */
    onSaveReplay: () => void;
}

/** 卡片兩側的空位：平分剩下的寬度，但各有下限。左邊的下限放得下紀錄視窗，所以寬的畫面卡片照舊置中，窄的才往右站 */
const Side: React.FC<{ minWidth: number }> = ({ minWidth }) => <div className="grow shrink-0 basis-0" style={{ minWidth }} />;

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
    winner,
    winnerId,
    winnerSide,
    battleSetup,
    isCompact,
    nextLevel,
    onOpenLogs,
    rematch,
    onReplay,
    onSaveReplay,
}) => {
    const isLogsOpen = useWindowState('logs')?.isOpen ?? false;
    /** 紀錄視窗開著就讓位給它。手機的視窗是底部面板，不讓 */
    const isAside = isLogsOpen && !isCompact;
    const isDraw = winner === null;
    const winnerName = isDraw ? OUTCOME_TITLE.DRAW : !battleSetup || battleSetup.factions === 2
        ? getFactionSkin(winner).name
        : battleSetup.unitsPerFaction === 1
            ? (winnerId ? `最後倖存者 (${winnerId})` : '最後倖存者')
            : `第 ${(winnerSide ?? 0) + 1} 陣營`;

    return (
        <div
            className="pointer-events-auto absolute inset-0 flex overflow-y-auto ui-scrim mat-blur"
            style={{ zIndex: UI_Z.OVERLAY }}
        >
            {isAside && <Side minWidth={roomFor(WINDOW_DEF_MAP.logs)} />}
            <div
                data-window-avoid
                className={cn(
                    'shell shell-window rounded-ui-window m-auto flex w-full max-w-lg flex-col items-center text-center',
                    isCompact ? 'p-5 gap-3' : 'p-8 gap-5',
                )}
            >
                {!isDraw && (!battleSetup || battleSetup.factions === 2) && (
                    <img
                        src={`${import.meta.env.BASE_URL}assets/ui/victory-${winner === Team.BLUE ? 'blue' : 'red'}.webp`}
                        alt=""
                        className={cn('animate-bounce-in [@media(max-height:480px)]:hidden', isCompact ? 'h-24 w-24' : 'h-40 w-40')}
                    />
                )}
                <div className={isCompact ? 'space-y-1' : 'space-y-2'}>
                    <span className="ui-heading text-ui-label text-fg-muted block">
                        SIMULATION COMPLETE
                    </span>
                    <h2
                        className={cn(
                            'ui-heading text-ui-display',
                            isDraw ? OUTCOME_TONE.DRAW : winner === Team.BLUE ? 'text-accent' : 'text-danger',
                        )}
                    >
                        {winnerName}
                    </h2>
                    {!isDraw && (
                        <h3 className="ui-heading text-ui-title text-fg-primary">
                            VICTORY
                        </h3>
                    )}
                </div>

                <div className={cn('h-px w-24 mx-auto bg-line-subtle/20 rounded-ui-pill', isCompact ? 'mb-2' : 'mb-4')} />

                <div className="flex flex-col gap-3 w-full">
                    <Button
                        variant="primary"
                        size={isCompact ? 'sm' : 'md'}
                        onClick={nextLevel}
                        className="w-full"
                    >
                        <Icons.Dice className="h-4 w-4" />
                        <span>前進下一關</span>
                    </Button>
                    <Button
                        data-testid="victory-replay-btn"
                        variant="secondary"
                        size={isCompact ? 'sm' : 'md'}
                        onClick={onReplay}
                        className="w-full"
                    >
                        <Icons.Rewind className="h-4 w-4" />
                        <span>回放這一場</span>
                    </Button>
                    <Button
                        data-testid="victory-save-replay-btn"
                        variant="secondary"
                        size={isCompact ? 'sm' : 'md'}
                        onClick={onSaveReplay}
                        className="w-full"
                    >
                        <Icons.Save className="h-4 w-4" />
                        <span>存回放</span>
                    </Button>
                    <Button
                        variant="secondary"
                        size={isCompact ? 'sm' : 'md'}
                        onClick={onOpenLogs}
                        className="w-full"
                    >
                        <Icons.Log className="h-4 w-4" />
                        <span>戰鬥記錄</span>
                    </Button>
                    <Button
                        variant="secondary"
                        size={isCompact ? 'sm' : 'md'}
                        onClick={rematch}
                        className="w-full"
                    >
                        <Icons.Restart className="h-4 w-4" />
                        <span>再戰一局</span>
                    </Button>
                </div>
            </div>
            {isAside && <Side minWidth={UI_WINDOW.MAXIMIZE_MARGIN} />}
        </div>
    );
};
