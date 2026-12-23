import { useSyncExternalStore } from 'react';
import { UI_WINDOW } from '../constants';

/** 手機版面的條件：程式一律用這一個，不另外比寬度 */
export const COMPACT_QUERY = `(max-width: ${UI_WINDOW.SHEET_BREAKPOINT}px), (max-height: ${UI_WINDOW.SHEET_LANDSCAPE_MAX_HEIGHT}px) and (orientation: landscape)`;

function subscribe(onChange: () => void): () => void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
    const mq = window.matchMedia(COMPACT_QUERY);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
}

/** 現在是不是手機版面（元件外用；元件用 useCompactViewport） */
export function isCompactViewport(): boolean {
    return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia(COMPACT_QUERY).matches;
}

/**
 * True on phones and small tablets (COMPACT_QUERY): tool windows become bottom sheets and HUD pieces
 * switch to their compact layout.
 */
export function useCompactViewport(): boolean {
    return useSyncExternalStore(subscribe, isCompactViewport, () => false);
}
