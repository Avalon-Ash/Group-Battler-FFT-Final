// ╔══════════════════════════════════════════════════════════╗
// ║  DisplayOptions — 畫面選項的解析與保存（ADR 0049）         ║
// ║  職責：照 constants/displayOptions.ts 的正本表，把網址、   ║
// ║        已存設定、預設合成一份值；優先序網址 > 已存 > 預設。║
// ║        唯一碰 DISPLAY_OPTIONS_STORAGE_KEY 的地方。         ║
// ║  上游：UICommandSystem 的 SET_DISPLAY_OPTION（唯一寫入）。 ║
// ║  下游：Render3DGate（用哪個渲染器）、Render3D（即時套用）、║
// ║        AutoBench、設定面板的 view。                        ║
// ║  [ARCH] 一頁只解析一次（模組載入時的網址與已存設定）；之後 ║
// ║         只由 setDisplayOption 改。切換時把該鍵從網址拿掉   ║
// ║         （history.replaceState），重載後才不會被網址蓋回。 ║
// ║  [ARCH] 沒有 window（node 測試、無頭工具）時是預設值。     ║
// ║  [ARCH] 只影響畫面，不進回放、不進行為指紋（ViewCommand）。║
// ╚══════════════════════════════════════════════════════════╝

import {
    DISPLAY_OPTIONS,
    DISPLAY_OPTION_KEYS,
    DISPLAY_OPTIONS_STORAGE_KEY,
    type DisplayOptionKey,
    type DisplayOptionValues,
} from '../../constants/displayOptions';
import type { R3dFallbackReason } from '../render3d/RendererChoice';

/** 網址裡有寫的選項（沒寫或值認不得的不出現） */
export function parseDisplayQuery(search: string): Partial<DisplayOptionValues> {
    const params = new URLSearchParams(search);
    const out: Partial<DisplayOptionValues> = {};
    for (const key of DISPLAY_OPTION_KEYS) {
        const def = DISPLAY_OPTIONS[key];
        const raw = params.get(def.query);
        if (raw === null) continue;
        if ((def.off as readonly string[]).includes(raw)) out[key] = false;
        // 渲染器沿用舊寫法：除了關的值以外都算開（?r3d、?r3d=1、?r3d=yes）
        else if (raw === def.on || key === 'renderer3d') out[key] = true;
    }
    return out;
}

/** 已存設定（JSON）；壞掉或型別不對的欄位略過 */
export function parseStoredDisplayOptions(raw: string | null): Partial<DisplayOptionValues> {
    if (!raw) return {};
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return {};
    }
    if (!data || typeof data !== 'object') return {};
    const out: Partial<DisplayOptionValues> = {};
    for (const key of DISPLAY_OPTION_KEYS) {
        const v = (data as Record<string, unknown>)[key];
        if (typeof v === 'boolean') out[key] = v;
    }
    return out;
}

/** 優先序：網址 > 已存 > 預設 */
export function resolveDisplayOptions(search: string, stored: Partial<DisplayOptionValues>): DisplayOptionValues {
    const query = parseDisplayQuery(search);
    const out = {} as DisplayOptionValues;
    for (const key of DISPLAY_OPTION_KEYS) {
        out[key] = query[key] ?? stored[key] ?? DISPLAY_OPTIONS[key].default;
    }
    return out;
}

function hasWindow(): boolean {
    return typeof window !== 'undefined' && typeof location !== 'undefined';
}

function readStored(): Partial<DisplayOptionValues> {
    if (!hasWindow()) return {};
    try {
        return parseStoredDisplayOptions(window.localStorage?.getItem(DISPLAY_OPTIONS_STORAGE_KEY) ?? null);
    } catch {
        return {};
    }
}

let stored: Partial<DisplayOptionValues> = readStored();
let current: DisplayOptionValues = resolveDisplayOptions(hasWindow() ? location.search : '', stored);
const listeners = new Set<(values: Readonly<DisplayOptionValues>, key: DisplayOptionKey) => void>();

/** 這一頁的畫面選項（模組載入時解析；之後只隨 setDisplayOption 變） */
export function getDisplayOptions(): Readonly<DisplayOptionValues> {
    return current;
}

/**
 * 改一個選項並存起來（唯一寫入：UICommandSystem 的 SET_DISPLAY_OPTION）。
 * 同時把這個鍵從網址拿掉，重載後才讀得到已存的值。要重載的選項（DISPLAY_OPTIONS[key].reload）由呼叫端決定何時重載。
 */
export function setDisplayOption(key: DisplayOptionKey, value: boolean): void {
    if (current[key] === value && stored[key] === value) return;
    stored = { ...stored, [key]: value };
    current = { ...current, [key]: value };
    if (hasWindow()) {
        try {
            window.localStorage?.setItem(DISPLAY_OPTIONS_STORAGE_KEY, JSON.stringify(stored));
        } catch { /* 私密模式等：只在這一頁生效 */ }
        const url = new URL(location.href);
        if (url.searchParams.has(DISPLAY_OPTIONS[key].query)) {
            url.searchParams.delete(DISPLAY_OPTIONS[key].query);
            history.replaceState(history.state, '', url);
        }
    }
    for (const fn of listeners) fn(current, key);
}

/** 這一頁實際用的渲染器（Render3DGate 在模組載入時決定後寫入一次；面板讀它） */
export interface RendererState {
    readonly active3d: boolean;
    readonly fallback: R3dFallbackReason | null;
    /** 退回時記下的錯誤訊息（只有建立失敗才有）；沒有是 null */
    readonly fallbackDetail: string | null;
}

let rendererState: RendererState = { active3d: false, fallback: null, fallbackDetail: null };

/** 唯一寫入：Render3DGate */
export function setRendererState(state: RendererState): void {
    rendererState = state;
}

export function getRendererState(): RendererState {
    return rendererState;
}

/** 訂閱即時變更（Render3D 用來套用不必重載的選項）；回傳取消訂閱 */
export function onDisplayOptionsChange(fn: (values: Readonly<DisplayOptionValues>, key: DisplayOptionKey) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
