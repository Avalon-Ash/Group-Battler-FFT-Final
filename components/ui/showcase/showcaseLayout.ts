import { useSyncExternalStore } from 'react';

/** 標題卡的版位；排法在 index.css 的 .hero-card[data-layout] */
export type LayoutPreset = 'CENTER' | 'BOTTOM_CENTER' | 'BOTTOM_LEFT' | 'BOTTOM_RIGHT';

/** 設定視窗寫、標題卡讀。不保存：重新載入回到預設 */
let layout: LayoutPreset = 'BOTTOM_CENTER';
const listeners = new Set<() => void>();

export function setShowcaseLayout(next: LayoutPreset): void {
    if (next === layout) return;
    layout = next;
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function useShowcaseLayout(): LayoutPreset {
    return useSyncExternalStore(subscribe, () => layout);
}
