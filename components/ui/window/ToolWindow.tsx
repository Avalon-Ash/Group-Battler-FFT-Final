import React, { useMemo, useRef, useSyncExternalStore } from 'react';
import { WindowId, WindowRect } from '../../../types';
import { UI_WINDOW } from '../../../constants';
import { WINDOW_DEF_MAP } from '../../../data/ui/windows';
import { useWindowState, useWindowActions, useTopmostOpenWindowId } from '../../../hooks/useWindowStore';
import { useWindowInteraction, ResizeDirection } from '../../../hooks/useWindowInteraction';
import { VIEW_INSET_KIND } from '../../../hooks/useViewInsets';
import { useCompactViewport } from '../../../hooks/useCompactViewport';
import { clampRect, getMaximizedRect, getWindowLayerZ } from './windowStore';
import { Icons } from '../icons';
import { IconButton } from '../primitives/IconButton';

export interface ToolWindowProps {
    id: WindowId;
    title?: string;
    icon?: React.ReactNode;
    children: React.ReactNode;
    headerActions?: React.ReactNode;
    className?: string;
    /** Classes for the scrollable content body (defaults to padded). Pass e.g. `p-0` for edge-to-edge content. */
    contentClassName?: string;
    /** 浮動視窗不進畫面最底下這一段（px）；手機底部面板另外讓開（index.css 的 --ui-sheet-bottom） */
    bottomClear?: number;
    onClose?: () => void;
}

// 關著的視窗仍掛在樹上（回傳 null）：訂閱瀏覽器事件只在開著時做；打開那次 render 直接讀現值
const subscribeNothing = () => () => undefined;

function subscribeResize(onChange: () => void): () => void {
    window.addEventListener('resize', onChange);
    return () => window.removeEventListener('resize', onChange);
}

// 每次 render 都會讀現值：查詢物件只建一次，訂閱和讀值共用
let coarseQuery: MediaQueryList | null | undefined;

function coarsePointerQuery(): MediaQueryList | null {
    if (coarseQuery === undefined) {
        coarseQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia('(pointer: coarse)')
            : null;
    }
    return coarseQuery;
}

function subscribeCoarsePointer(onChange: () => void): () => void {
    const mq = coarsePointerQuery();
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
}

const readWidth = () => (typeof window !== 'undefined' ? window.innerWidth : UI_WINDOW.FALLBACK_VIEWPORT.width);
const readHeight = () => (typeof window !== 'undefined' ? window.innerHeight : UI_WINDOW.FALLBACK_VIEWPORT.height);
const readCoarsePointer = () => coarsePointerQuery()?.matches ?? false;

function useViewportSize(active: boolean): { width: number; height: number } {
    const subscribe = active ? subscribeResize : subscribeNothing;
    const width = useSyncExternalStore(subscribe, readWidth, readWidth);
    const height = useSyncExternalStore(subscribe, readHeight, readHeight);
    return useMemo(() => ({ width, height }), [width, height]);
}

export const ToolWindow: React.FC<ToolWindowProps> = ({
    id,
    title,
    icon,
    children,
    headerActions,
    className = '',
    contentClassName = 'p-3',
    bottomClear = 0,
    onClose,
}) => {
    const windowRef = useRef<HTMLDivElement | null>(null);
    const state = useWindowState(id);
    const actions = useWindowActions();
    const topmostOpenId = useTopmostOpenWindowId();
    const isOpen = state?.isOpen ?? false;
    const isCoarsePointer = useSyncExternalStore(
        isOpen ? subscribeCoarsePointer : subscribeNothing,
        readCoarsePointer,
        readCoarsePointer,
    );

    const def = WINDOW_DEF_MAP[id];
    const displayTitle = title ?? def?.title ?? id;
    const minSize = def?.minSize;
    const viewport = useViewportSize(isOpen);
    const isNarrow = useCompactViewport();
    const areaHeight = viewport.height - (isNarrow ? 0 : bottomClear);
    const area = useMemo(() => ({ width: viewport.width, height: areaHeight }), [viewport.width, areaHeight]);

    // Display rect is derived, never written back to the store: a saved layout survives a small
    // viewport and comes back once the viewport grows again. Maximized always follows the viewport.
    const storedRect = state?.rect ?? def?.defaultRect ?? UI_WINDOW.FALLBACK_RECT;
    const isMaximizedState = state?.isMaximized ?? false;
    const displayRect: WindowRect = useMemo(
        () => (isMaximizedState ? getMaximizedRect(area) : clampRect(storedRect, area, minSize)),
        [isMaximizedState, storedRect, area, minSize]
    );

    const dummyRef = useRef<HTMLDivElement | null>(null);
    const interactionRef = isNarrow ? dummyRef : windowRef;

    const {
        handleTitlePointerDown,
        handleTitlePointerMove,
        handleTitlePointerUp,
        handleTitleDoubleClick,
        handleResizePointerDown,
        handleResizePointerMove,
        handleResizePointerUp,
    } = useWindowInteraction({
        windowRef: interactionRef,
        rect: displayRect,
        minSize,
        area,
        isMaximized: state?.isMaximized ?? false,
        isCollapsed: state?.isCollapsed ?? false,
        onCommitRect: (rect) => actions.setRect(id, rect),
        onToggleMaximize: () => actions.maximize(id),
    });

    if (!state || !state.isOpen) {
        return null;
    }

    // Compact screen (useCompactViewport): only render the topmost open window as a bottom sheet.
    if (isNarrow && id !== topmostOpenId) {
        return null;
    }

    const isCollapsed = state.isCollapsed;
    const isMaximized = state.isMaximized;
    // 可用範圍的邊還剩多少空間可以放把手的外側部分（視窗已被夾在範圍內，貼邊時為 0）
    const outsideRoom: OutsideRoom = {
        w: displayRect.x,
        e: area.width - (displayRect.x + displayRect.width),
        s: area.height - (displayRect.y + (isCollapsed ? 0 : displayRect.height)),
    };

    const maxSheetHeightPx = Math.round(viewport.height * (UI_WINDOW.SHEET_MAX_VH / 100));
    const windowStyle: React.CSSProperties = isNarrow
        ? {
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 'var(--ui-sheet-bottom, 0px)',
            top: 'auto',
            width: `${viewport.width}px`,
            maxWidth: '100vw',
            height: isCollapsed ? 'auto' : id === 'inspector'
                ? `min(${Math.min(displayRect.height, maxSheetHeightPx)}px, calc(100dvh - var(--ui-sheet-bottom) - var(--ui-status-inset)))`
                : `min(${Math.min(displayRect.height, maxSheetHeightPx)}px, calc(100dvh - var(--ui-sheet-bottom, 0px) - ${UI_WINDOW.SHEET_TOP_CLEAR_PX}px))`,
            maxHeight: `${UI_WINDOW.SHEET_MAX_VH}vh`,
            zIndex: state.zIndex,
            pointerEvents: 'auto',
            transition: 'none',
        }
        : {
            position: 'fixed',
            left: `${displayRect.x}px`,
            top: `${displayRect.y}px`,
            right: 'auto',
            bottom: 'auto',
            width: `${displayRect.width}px`,
            maxWidth: 'none',
            height: isCollapsed ? 'auto' : `${displayRect.height}px`,
            maxHeight: 'none',
            zIndex: getWindowLayerZ(state, topmostOpenId),
            pointerEvents: 'auto',
            transition: 'none',
        };

    // 材質分級（docs/DECISIONS.md「UI」）：只有桌機聚焦中的視窗用真模糊
    const material = isNarrow || id !== topmostOpenId
        ? 'shell-inactive'
        : isMaximized
            ? 'shell-maximized'
            : 'shell-window mat-blur';
    // 把手貼在視窗邊緣且在最上層：內容要讓開，否則會蓋住貼邊的卷軸。觸控的卷軸不靠拖，不必讓
    const handleInset = !isMaximized && !isNarrow && !isCoarsePointer ? UI_WINDOW.HANDLE_PX : 0;
    // 觸控把手跨在邊框上、大半在視窗外側，所以視窗本身不能裁切；內容區自己圓角裁切
    const handlesOutside = isCoarsePointer && !isMaximized && !isCollapsed && !isNarrow;
    const windowClasses = `shell ${material} rounded-ui-window flex flex-col ${handlesOutside ? '' : 'overflow-hidden'} select-none ${className}`;

    return (
        <div
            ref={windowRef}
            data-window-id={id}
            data-view-inset={isNarrow ? VIEW_INSET_KIND.BOTTOM_SHEET : undefined}
            // Capture phase: title/handle handlers stop propagation, so raising must not rely on bubbling.
            onPointerDownCapture={() => actions.front(id)}
            onPointerDown={(e) => e.stopPropagation()}
            style={windowStyle}
            className={windowClasses}
        >
            {/* ── Title Bar ────────────────────────────────────────── */}
            <div
                data-window-titlebar="true"
                onPointerDown={isNarrow ? undefined : handleTitlePointerDown}
                onPointerMove={isNarrow ? undefined : handleTitlePointerMove}
                onPointerUp={isNarrow ? undefined : handleTitlePointerUp}
                onDoubleClick={isNarrow ? undefined : handleTitleDoubleClick}
                className={`h-10 px-3 flex items-center justify-between border-b border-line-subtle/10 shrink-0 ${
                    isNarrow || isMaximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                }`}
                style={{ touchAction: 'none' }}
            >
                <div className="flex items-center gap-2 overflow-hidden pointer-events-none">
                    {icon && <span className="text-accent-hover shrink-0">{icon}</span>}
                    <span className="ui-heading text-fg-primary truncate">
                        {displayTitle}
                    </span>
                </div>

                {/* 疊在縮放把手之上：觸控的右上角把手 44 px，視窗貼右緣時會整塊蓋住關閉鈕 */}
                <div className="relative flex items-center gap-1 shrink-0" style={{ zIndex: UI_WINDOW.HANDLE_Z_INDEX + 1 }} data-no-drag="true">
                    {headerActions}

                    <IconButton
                        size="sm"
                        variant="ghost"
                        data-window-btn="collapse"
                        onClick={() => actions.collapse(id)}
                        label={isCollapsed ? '展開視窗' : '收合視窗'}
                    >
                        <Icons.Minimize className="h-4 w-4" />
                    </IconButton>

                    {/* 手機底部面板沒有最大化 */}
                    {!isNarrow && (
                        <IconButton
                            size="sm"
                            variant="ghost"
                            data-window-btn="maximize"
                            onClick={() => actions.maximize(id)}
                            label={isMaximized ? '還原視窗' : '最大化'}
                        >
                            <Icons.Expand className="h-4 w-4" />
                        </IconButton>
                    )}

                    <IconButton
                        size="sm"
                        variant="ghost"
                        data-window-btn="close"
                        onClick={() => {
                            onClose?.();
                            actions.close(id);
                        }}
                        label="關閉視窗"
                    >
                        <Icons.Close className="h-4 w-4" />
                    </IconButton>
                </div>
            </div>

            {/* ── Content Body ─────────────────────────────────────── */}
            {!isCollapsed && (
                <div
                    data-window-body="true"
                    className={`flex-1 overflow-auto relative text-text-base ${handlesOutside ? 'rounded-b-ui-window' : ''} ${contentClassName}`}
                    style={{ touchAction: 'pan-y pan-x', marginRight: handleInset, marginBottom: handleInset }}
                >
                    {children}
                </div>
            )}

            {/* ── 8 Resize Handles (Hidden if Maximized, Collapsed, or on Narrow Bottom Sheet) ─ */}
            {!isMaximized && !isCollapsed && !isNarrow && RESIZE_DIRECTIONS.map((direction) => (
                <ResizeHandle
                    key={direction}
                    direction={direction}
                    style={getHandleStyle(direction, isCoarsePointer, outsideRoom)}
                    onPointerDown={handleResizePointerDown}
                    onPointerMove={handleResizePointerMove}
                    onPointerUp={handleResizePointerUp}
                />
            ))}
        </div>
    );
};

/** Edges first, corners last so corners win overlaps in DOM order. */
const RESIZE_DIRECTIONS: ResizeDirection[] = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];

/**
 * Handle geometry. Top-side handles always use the fine thickness so they never
 * cover the title-bar buttons, even on touch devices.
 */
type OutsideRoom = { w: number; e: number; s: number };

/** 觸控把手往視窗外側伸出的距離：最多 HANDLE_PX_COARSE - HANDLE_INNER_PX_COARSE，受螢幕邊剩餘空間限制。 */
function outsetOf(room: number): number {
    return Math.max(0, Math.min(UI_WINDOW.HANDLE_PX_COARSE - UI_WINDOW.HANDLE_INNER_PX_COARSE, room));
}

function getHandleStyle(direction: ResizeDirection, coarse: boolean, room: OutsideRoom): React.CSSProperties {
    const edge = coarse && !direction.includes('n') ? UI_WINDOW.HANDLE_PX_COARSE : UI_WINDOW.HANDLE_PX;
    const corner = coarse ? Math.max(edge * UI_WINDOW.HANDLE_CORNER_FACTOR, UI_WINDOW.TOUCH_TARGET_MIN_PX) : edge * UI_WINDOW.HANDLE_CORNER_FACTOR;
    const base: React.CSSProperties = {
        position: 'absolute',
        zIndex: UI_WINDOW.HANDLE_Z_INDEX,
        touchAction: 'none',
        cursor: `${direction}-resize`,
    };
    // 滑鼠維持貼在視窗內側；觸控時左、右、下把手往外伸（上緣不外伸，免得蓋到上方內容）
    const ow = coarse ? -outsetOf(room.w) : 0;
    const oe = coarse ? -outsetOf(room.e) : 0;
    const os = coarse ? -outsetOf(room.s) : 0;
    switch (direction) {
        case 'n': return { ...base, top: 0, left: corner, right: corner, height: edge };
        case 's': return { ...base, bottom: os, left: corner, right: corner, height: edge };
        case 'w': return { ...base, left: ow, top: corner, bottom: corner, width: edge };
        case 'e': return { ...base, right: oe, top: corner, bottom: corner, width: edge };
        case 'nw': return { ...base, top: 0, left: ow, width: corner, height: corner };
        case 'ne': return { ...base, top: 0, right: oe, width: corner, height: corner };
        case 'sw': return { ...base, bottom: os, left: ow, width: corner, height: corner };
        case 'se': return { ...base, bottom: os, right: oe, width: corner, height: corner };
    }
}

interface ResizeHandleProps {
    direction: ResizeDirection;
    style: React.CSSProperties;
    onPointerDown: (direction: ResizeDirection, e: React.PointerEvent<HTMLDivElement>) => void;
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
}

const ResizeHandle: React.FC<ResizeHandleProps> = ({
    direction,
    style,
    onPointerDown,
    onPointerMove,
    onPointerUp,
}) => {
    return (
        <div
            data-handle-direction={direction}
            onPointerDown={(e) => onPointerDown(direction, e)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={style}
        />
    );
};

