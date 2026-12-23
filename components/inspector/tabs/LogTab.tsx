import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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

export const LogTab: React.FC = () => {
    const view = useView(selectLogView);
    const [filterType, setFilterType] = useState<FilterCategory>('ALL');
    const [filterSource, setFilterSource] = useState<SourceCategory>('ALL');

    const total = view?.totalCount ?? 0;
    // 引擎就地改同一個陣列：有新紀錄時 view 才換一個物件，所以記在 view 上，不記在 logs 上
    const rows = useMemo(() => (view?.logs ?? []).filter((log) => matches(log, filterType, filterSource)), [view, filterType, filterSource]);

    // 停在底部就跟著最新一筆；往上捲就停在讀的那一筆（滿了之後最舊的被擠掉也一樣），捲回底又跟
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
    // 打開、換篩選都從最新一筆開始
    useLayoutEffect(() => list.scrollToEnd(), [list, filterType, filterSource]);
    // 視窗變窄、篩選折成兩行，清單就變矮、不在底部了：跟著走的要貼回去。往上捲過才算不跟
    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        let following = true;
        let top = el.scrollTop;
        const onScroll = () => {
            following = list.isAtEnd() || (following && el.scrollTop >= top);
            top = el.scrollTop;
        };
        const resized = new ResizeObserver(() => { if (following) list.scrollToEnd(); });
        el.addEventListener('scroll', onScroll);
        resized.observe(el);
        return () => {
            el.removeEventListener('scroll', onScroll);
            resized.disconnect();
        };
    }, [list]);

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
                    onValueChange={(v) => setFilterType(v as FilterCategory)}
                    options={LOG_CATEGORY_OPTIONS}
                />
                <Segmented
                    ariaLabel="軍隊陣營篩選"
                    value={filterSource}
                    onValueChange={(v) => setFilterSource(v as SourceCategory)}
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

            <div ref={scrollRef} data-testid="log-list" className="ui-scroll flex-1 p-4 select-text">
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
