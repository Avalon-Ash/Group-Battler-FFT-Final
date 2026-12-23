import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { LogEntry, Team } from '../../../types';
import { Icons } from '../../ui/icons';
import { selectLogView } from '../../../engine/systems/ui/selectors';
import { useView } from '../../../hooks/useEnginePort';
import { LOG_LIST_PARAM } from '../../../constants';
import { Card, EmptyState, IconButton, Segmented } from '../../ui/primitives';
import { cn } from '../../ui/primitives/cn';
import { LOG_CATEGORY_OPTIONS, LOG_SOURCE_OPTIONS } from '../../../data/ui/labels/l4';

const LogItem = memo(({ log }: { log: LogEntry }) => (
    <Card padding="sm" className="select-text space-y-1">
        <div className="flex justify-between items-start">
            <div className="flex items-center gap-2">
                <span className="font-mono text-ui-num text-fg-muted bg-surface-slot px-1.5 py-0.5 rounded-ui-tag border border-line-subtle/10">
                    {log.time}s
                </span>
                <span
                    className={cn(
                        'font-bold text-ui-body tracking-tight',
                        log.team === Team.BLUE ? 'text-accent' : log.team === Team.RED ? 'text-danger' : 'text-fg-primary',
                    )}
                >
                    {log.agentId || 'SYSTEM'}
                </span>
            </div>
            <span
                className="text-ui-num font-mono font-bold uppercase tracking-wider text-fg-muted"
                style={log.visualColor ? { color: log.visualColor } : undefined}
            >
                {log.action}
            </span>
        </div>

        <div className="text-ui-body text-fg-secondary leading-relaxed pl-1">
            {log.target && log.target !== '自身' && (
                <span className="mr-1.5 px-1 rounded-ui-tag bg-surface-slot text-fg-primary text-ui-label inline-flex items-center gap-1">
                    <Icons.DirectionRight className="h-3 w-3" />
                    <span>{log.target}</span>
                </span>
            )}
            <span className="select-text">{log.detail}</span>
        </div>
    </Card>
));

type FilterCategory = 'ALL' | 'BATTLE' | 'SKILL' | 'OTHER';
type SourceCategory = 'ALL' | 'BLUE' | 'RED';

function matches(log: LogEntry, type: FilterCategory, source: SourceCategory): boolean {
    if (source === 'BLUE' && log.team !== Team.BLUE) return false;
    if (source === 'RED' && log.team !== Team.RED) return false;
    switch (type) {
        case 'BATTLE': return log.actionType === 'HIT' || log.actionType === 'HEAL' || log.actionType === 'DEATH' || log.actionType === 'HAZARD';
        case 'SKILL': return log.actionType === 'CAST' || log.actionType === 'CC';
        case 'OTHER': return log.actionType === 'MOVE' || log.actionType === 'DECISION' || log.actionType === 'SYSTEM';
        default: return true;
    }
}

/** 不用 list.isAtEnd()：它自己的捲動監聽排在 onScroll 後面，問到的是上一個位置 */
const isAtEnd = (el: HTMLElement): boolean => el.scrollHeight - el.clientHeight - el.scrollTop <= 1;

export const LogTab: React.FC = () => {
    const view = useView(selectLogView);
    const [filterType, setFilterType] = useState<FilterCategory>('ALL');
    const [filterSource, setFilterSource] = useState<SourceCategory>('ALL');

    const total = view?.totalCount ?? 0;
    // 引擎就地改同一個陣列：有新紀錄時 view 才換一個物件，所以記在 view 上，不記在 logs 上
    const live = useMemo(() => (view?.logs ?? []).filter((log) => matches(log, filterType, filterSource)), [view, filterType, filterSource]);
    // 停在底部就跟著最新一筆；往上捲，清單就停在那一刻，捲回底才補上新的又跟。
    // 不停住的話，開打時清單每秒長兩、三千 px，往下捲追不上。換一場 logs 是新的陣列，停住的那份就作廢
    const [held, setHeld] = useState<{ logs: readonly LogEntry[]; rows: LogEntry[] } | null>(null);
    const reading = held !== null && held.logs === view?.logs;
    const rows = reading ? held.rows : live;

    const scrollRef = useRef<HTMLDivElement>(null);
    const list = useVirtualizer({
        count: rows.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => LOG_LIST_PARAM.ROW_ESTIMATE_PX,
        gap: LOG_LIST_PARAM.ROW_GAP_PX,
        overscan: LOG_LIST_PARAM.OVERSCAN,
        getItemKey: useCallback((index: number) => rows[index].id, [rows]),
        anchorTo: 'end',
        followOnAppend: true,
    });
    // 沒停住就一直在最新一筆。followOnAppend 只管本來就在底部的；打開、換篩選、捲回底一次補上一大段的由這裡貼到底
    useLayoutEffect(() => { if (!reading && !list.isAtEnd()) list.scrollToEnd(); }, [list, rows, reading]);
    // 視窗變窄、篩選折成兩行，清單就變矮，也要貼回去
    useEffect(() => {
        const el = scrollRef.current;
        if (reading || !el) return;
        const resized = new ResizeObserver(() => { if (!list.isAtEnd()) list.scrollToEnd(); });
        resized.observe(el);
        return () => resized.disconnect();
    }, [list, reading]);
    // 不在底部就停住。馬上生效（flushSync）：同一幀進來的新紀錄才不會先把人拉回底。
    // 新的列量到高度之前會有一幀沒貼到底，也會停住；下一幀貼好就放開
    const onScroll = ({ currentTarget: el }: React.UIEvent<HTMLDivElement>) => {
        if (!reading && !isAtEnd(el) && view) flushSync(() => setHeld({ logs: view.logs, rows }));
    };
    // 捲到底、停下來了就放開。不聽 scrollend：WebKit 用滾輪捲到底不一定會發。
    // 滑鼠還按著捲軸時先不放：清單一變長，捲軸會照新的長度換算，把人帶回幾千 px 之前。
    // 按著沒有記在 state：按下去那一刻重畫，瀏覽器有時就抓不到捲軸。手指捲動時瀏覽器會送 pointercancel，不算按著
    const isPressed = useRef(false);
    const resumeAtEnd = () => { if (!isPressed.current && scrollRef.current && isAtEnd(scrollRef.current)) setHeld(null); };
    useLayoutEffect(() => { if (reading && !list.isScrolling) resumeAtEnd(); });
    useEffect(() => {
        const release = () => { isPressed.current = false; resumeAtEnd(); };
        window.addEventListener('pointerup', release);
        window.addEventListener('pointercancel', release);
        return () => {
            window.removeEventListener('pointerup', release);
            window.removeEventListener('pointercancel', release);
        };
    }, []);
    /** 換篩選就從最新一筆看起 */
    const filterBy = <T,>(set: (value: T) => void) => (value: string) => {
        set(value as T);
        setHeld(null);
    };

    const downloadLogs = () => {
        const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(view?.logs ?? [], null, 2));
        const anchor = document.createElement('a');
        anchor.setAttribute('href', dataStr);
        anchor.setAttribute('download', `battle_logs_${Date.now()}.json`);
        anchor.click();
    };

    return (
        <div className="flex flex-col h-full bg-transparent overflow-hidden">
            <div className="p-4 border-b border-line-subtle/10 shrink-0 flex flex-wrap items-center gap-2">
                <Segmented
                    ariaLabel="事件類別篩選"
                    value={filterType}
                    onValueChange={filterBy(setFilterType)}
                    options={LOG_CATEGORY_OPTIONS}
                />
                <Segmented
                    ariaLabel="軍隊陣營篩選"
                    value={filterSource}
                    onValueChange={filterBy(setFilterSource)}
                    options={LOG_SOURCE_OPTIONS}
                />
                <div className="flex grow items-center justify-end gap-2">
                    <span className="font-mono text-ui-num text-fg-muted bg-surface-slot px-2 py-0.5 rounded-ui-tag border border-line-subtle/10">
                        {rows.length} / {total}
                    </span>
                    <IconButton size="sm" label="匯出戰鬥日誌 JSON" onClick={downloadLogs}>
                        <Icons.Export className="h-4 w-4" />
                    </IconButton>
                </div>
            </div>

            <div ref={scrollRef} onScroll={onScroll} onPointerDown={() => { isPressed.current = true; }} data-testid="log-list" className="ui-scroll flex-1 p-4 select-text">
                {rows.length === 0 ? (
                    <EmptyState
                        icon={<Icons.Log className="h-8 w-8" />}
                        title="暫無戰鬥記錄"
                        description="等待戰鬥事件產生。"
                    />
                ) : (
                    <div className="relative w-full" style={{ height: list.getTotalSize() }}>
                        {list.getVirtualItems().map((item) => (
                            <div
                                key={item.key}
                                ref={list.measureElement}
                                data-index={item.index}
                                className="absolute inset-x-0 top-0"
                                style={{ transform: `translateY(${item.start}px)` }}
                            >
                                <LogItem log={rows[item.index]} />
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};
