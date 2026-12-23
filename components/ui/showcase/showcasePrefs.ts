import { useSyncExternalStore } from 'react';
import { UI_SETTINGS } from '../../../constants';

/** 標題卡的版位；排法在 index.css 的 .hero-card[data-layout] */
export type LayoutPreset = 'CENTER' | 'BOTTOM_CENTER' | 'BOTTOM_LEFT' | 'BOTTOM_RIGHT';

export interface ShowcasePrefs {
    readonly layout: LayoutPreset;
    /** 輪播速度（倍率）：引擎每一局清盤都會歸 1，useGameApp 在每局開打時送回這個值 */
    readonly speed: number;
}

/** 設定視窗寫，標題卡與 useGameApp 讀。不保存：重新載入回到預設 */
let prefs: ShowcasePrefs = { layout: 'BOTTOM_CENTER', speed: UI_SETTINGS.TIME_SCALE.default };
const listeners = new Set<() => void>();

export function setShowcasePrefs(patch: Partial<ShowcasePrefs>): void {
    prefs = { ...prefs, ...patch };
    for (const listener of listeners) listener();
}

export function getShowcasePrefs(): ShowcasePrefs {
    return prefs;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function useShowcasePrefs(): ShowcasePrefs {
    return useSyncExternalStore(subscribe, getShowcasePrefs);
}
