import {
    WindowId,
    WindowRect,
    WindowDef,
    WindowState,
    SerializedWindowMap,
} from '../../../types';
import { UI_WINDOW, UI_Z } from '../../../constants';
import { isCompactViewport } from '../../../hooks/useCompactViewport';

export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem?(key: string): void;
}

/**
 * Clamps a window rect into the viewport. By default the window stays FULLY inside
 * (touch users must always be able to reach the title-bar buttons); pass `keepVisible`
 * to allow a window to hang partially off-screen.
 */
export function clampRect(
    rect: WindowRect,
    viewport: { width: number; height: number },
    minSize?: { width: number; height: number },
    keepVisible?: { x: number; y: number }
): WindowRect {
    const minW = minSize?.width ?? UI_WINDOW.MIN_WIDTH;
    const minH = minSize?.height ?? UI_WINDOW.MIN_HEIGHT;

    const width = Math.max(minW, Math.min(rect.width, viewport.width));
    const height = Math.max(minH, Math.min(rect.height, viewport.height));
    const keepX = keepVisible?.x ?? width;
    const keepY = keepVisible?.y ?? height;

    const minX = keepX - width;
    const maxX = Math.max(0, viewport.width - keepX);
    const minY = 0;
    const maxY = Math.max(0, viewport.height - keepY);

    const x = Math.max(minX, Math.min(rect.x, maxX));
    const y = Math.max(minY, Math.min(rect.y, maxY));

    return { x, y, width, height };
}

/**
 * 玩家還沒擺過的視窗打開時放哪：不壓到 blocked（別的視窗、操作列、入口鈕），先保住大小，再離預設位置最近。
 * 擠到最小尺寸也放不下回傳 null。做法：障礙的邊兩兩相配列出所有空的矩形，逐個比。
 */
export function placeWindow(
    def: Pick<WindowDef, 'defaultRect' | 'minSize'>,
    viewport: { width: number; height: number },
    blocked: readonly WindowRect[],
    gap: number = UI_WINDOW.PLACE_GAP_PX,
    ceiling: number = UI_WINDOW.PLACE_TOP_PX,
): WindowRect | null {
    const margin = UI_WINDOW.MAXIMIZE_MARGIN;
    const want = def.defaultRect;
    const walls = blocked.map((b) => ({ left: b.x - gap, top: b.y - gap, right: b.x + b.width + gap, bottom: b.y + b.height + gap }));
    const edges = (min: number, max: number, wallEdges: number[]) => [...new Set([min, max, ...wallEdges.filter((edge) => edge > min && edge < max)])];
    const xs = edges(margin, viewport.width - margin, walls.flatMap((w) => [w.left, w.right]));
    const ys = edges(ceiling, viewport.height - margin, walls.flatMap((w) => [w.top, w.bottom]));

    let best: WindowRect | null = null;
    let bestSize = 0;
    let bestDistance = Infinity;
    for (const left of xs) for (const right of xs) {
        if (right - left < def.minSize.width) continue;
        for (const top of ys) for (const bottom of ys) {
            if (bottom - top < def.minSize.height) continue;
            if (walls.some((w) => w.left < right && w.right > left && w.top < bottom && w.bottom > top)) continue;
            const width = Math.min(want.width, right - left);
            const height = Math.min(want.height, bottom - top);
            const x = Math.max(left, Math.min(want.x, right - width));
            const y = Math.max(top, Math.min(want.y, bottom - height));
            const distance = Math.hypot(x - want.x, y - want.y);
            if (width * height < bestSize || (width * height === bestSize && distance >= bestDistance)) continue;
            best = { x, y, width, height };
            bestSize = width * height;
            bestDistance = distance;
        }
    }
    return best;
}

/**
 * 一次排好幾個視窗：大家一起縮小，縮到彼此不壓、也不壓 blocked 為止，盡量少縮。全部擠到最小還放不下回傳 null。
 */
export function placeAll(
    defs: readonly Pick<WindowDef, 'defaultRect' | 'minSize'>[],
    viewport: { width: number; height: number },
    blocked: readonly WindowRect[],
    gap: number = UI_WINDOW.PLACE_GAP_PX,
): WindowRect[] | null {
    const between = (min: number, max: number, share: number) => Math.round(min + (max - min) * share);
    for (const share of UI_WINDOW.PLACE_SHRINK_STEPS) {
        const placed: WindowRect[] = [];
        for (const { defaultRect: want, minSize } of defs) {
            const size = { width: between(minSize.width, want.width, share), height: between(minSize.height, want.height, share) };
            const rect = placeWindow({ defaultRect: { ...want, ...size }, minSize }, viewport, [...blocked, ...placed], gap);
            if (!rect) break;
            placed.push(rect);
        }
        if (placed.length === defs.length) return placed;
    }
    return null;
}

/** 視窗要讓開的東西：操作列、選單鈕、入口鈕、結算卡 */
const CONTROLS = '[data-window-avoid]';
/** 只算裡面按得到的 */
const CONTROL_BUTTONS = 'button[data-window-avoid], [data-window-avoid] :is(button, input, [role="slider"])';

const rectsOf = (selector: string): WindowRect[] => Array.from(document.querySelectorAll(selector), (el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
}).filter((r) => r.width > 0);

const viewportSize = () => ({ width: window.innerWidth, height: window.innerHeight });

/** 觸控的縮放把手伸到視窗外面，看不見但會吃掉點擊：間隔要放得下它 */
const placeGap = (): number => window.matchMedia('(pointer: coarse)').matches
    ? UI_WINDOW.HANDLE_PX_COARSE - UI_WINDOW.HANDLE_INNER_PX_COARSE
    : UI_WINDOW.PLACE_GAP_PX;

/** 畫面左邊放得下這個視窗（擠到最小寬）要留多寬：結算卡兩側都不夠時照它往右讓 */
export const roomFor = (def: Pick<WindowDef, 'minSize'>): number => UI_WINDOW.MAXIMIZE_MARGIN + def.minSize.width + placeGap();

const titleBarOf = (rect: WindowRect): WindowRect => ({ ...rect, height: UI_WINDOW.TITLE_BAR_PX });

const touches = (rect: WindowRect, others: readonly WindowRect[], gap: number): boolean => others.some((o) =>
    rect.x < o.x + o.width + gap && o.x < rect.x + rect.width + gap && rect.y < o.y + o.height + gap && o.y < rect.y + rect.height + gap);

/**
 * Rect a maximized window occupies for the given viewport (single source for the store and ToolWindow).
 */
export function getMaximizedRect(viewport: { width: number; height: number }): WindowRect {
    const margin = UI_WINDOW.MAXIMIZE_MARGIN;
    return {
        x: margin,
        y: margin,
        width: Math.max(UI_WINDOW.MIN_WIDTH, viewport.width - margin * 2),
        height: Math.max(UI_WINDOW.MIN_HEIGHT, viewport.height - margin * 2),
    };
}

/**
 * z-index a window paints at. Only the topmost open window may use the maximized layer: a window
 * opened or raised over a maximized one must end up in front of it (the behavior tree opened from a
 * maximized inspector), and the menu button comes back once the maximized window is no longer on top.
 */
export function getWindowLayerZ(win: Pick<WindowState, 'id' | 'zIndex' | 'isMaximized'>, topmostOpenId: string | null): number {
    return win.isMaximized && win.id === topmostOpenId
        ? UI_Z.WINDOW_MAXIMIZED + (win.zIndex - UI_Z.WINDOW_BASE)
        : win.zIndex;
}

/**
 * 最上層的視窗，只從 defs（這個模式看得到的）裡挑。別的模式開著沒關的不算：它看不見卻佔著最上層的話，
 * 看得到的視窗會是沒聚焦的樣子，手機上整個不顯示，Esc 也還原不了最大化。
 */
export function getTopmostWindow(windows: Partial<Record<string, WindowState>>, defs: readonly Pick<WindowDef, 'id'>[]): WindowState | null {
    let top: WindowState | null = null;
    for (const { id } of defs) {
        const win = windows[id];
        if (win?.isOpen && (!top || win.zIndex > top.zIndex)) top = win;
    }
    return top;
}

/** Esc 要還原的視窗：只有最上層的那個、而且最大化著；被別的視窗蓋住的最大化視窗不動 */
export function getEscTarget(windows: Partial<Record<string, WindowState>>, defs: readonly Pick<WindowDef, 'id'>[]): WindowId | null {
    const top = getTopmostWindow(windows, defs);
    return top?.isMaximized ? top.id : null;
}

/**
 * Serializes window states to JSON string.
 */
export function serialize(windows: Record<string, WindowState>): string {
    const map: SerializedWindowMap = {};
    for (const [id, win] of Object.entries(windows)) {
        // Never persist the maximized state: persist the normal rect so a reload
        // (possibly at another viewport size) never restores a stale full-screen rect.
        const persisted = win.isMaximized && win.prevRect ? win.prevRect : win.rect;
        map[id] = {
            x: persisted.x,
            y: persisted.y,
            w: persisted.width,
            h: persisted.height,
            max: false,
            open: win.isOpen,
            collapsed: win.isCollapsed,
            auto: win.auto,
        };
    }
    return JSON.stringify(map);
}

/**
 * Restores window state from raw JSON or defaults.
 */
export function restoreState(
    raw: string | null | undefined,
    defs: WindowDef[]
): Record<string, WindowState> {
    let parsed: SerializedWindowMap | null = null;
    if (raw) {
        try {
            const data = JSON.parse(raw);
            if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
                parsed = data as SerializedWindowMap;
            }
        } catch {
            // Discard corrupted JSON
            parsed = null;
        }
    }

    const result: Record<string, WindowState> = {};
    let initialZ = UI_Z.WINDOW_BASE;

    for (const def of defs) {
        const saved = parsed?.[def.id];
        const isValid =
            saved &&
            typeof saved.x === 'number' &&
            Number.isFinite(saved.x) &&
            typeof saved.y === 'number' &&
            Number.isFinite(saved.y) &&
            typeof saved.w === 'number' &&
            Number.isFinite(saved.w) &&
            typeof saved.h === 'number' &&
            Number.isFinite(saved.h);

        if (isValid && saved) {
            const rect = {
                x: saved.x,
                y: saved.y,
                width: Math.max(def.minSize.width, saved.w),
                height: Math.max(def.minSize.height, saved.h),
            };
            result[def.id] = {
                id: def.id,
                isOpen: typeof saved.open === 'boolean' ? saved.open : false,
                isCollapsed: typeof saved.collapsed === 'boolean' ? saved.collapsed : false,
                isMaximized: typeof saved.max === 'boolean' ? saved.max : false,
                rect,
                zIndex: initialZ++,
                // 舊的存檔沒有 auto：位置還等於預設值就是沒動過
                auto: typeof saved.auto === 'boolean' ? saved.auto : isSameRect(rect, def.defaultRect),
            };
        } else {
            result[def.id] = {
                id: def.id,
                isOpen: false,
                isCollapsed: false,
                isMaximized: false,
                rect: { ...def.defaultRect },
                zIndex: initialZ++,
                auto: true,
            };
        }
    }

    return result;
}

function isSameRect(a: WindowRect | undefined, b: WindowRect | undefined): boolean {
    if (!a || !b) return a === b;
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function isSameWindowState(a: WindowState, b: WindowState): boolean {
    return (
        a.isOpen === b.isOpen &&
        a.isCollapsed === b.isCollapsed &&
        a.isMaximized === b.isMaximized &&
        a.zIndex === b.zIndex &&
        isSameRect(a.rect, b.rect) &&
        isSameRect(a.prevRect, b.prevRect)
    );
}

/**
 * Pure TypeScript window management store.
 *
 * `_windows` is the mutable working copy. Subscribers (useSyncExternalStore) only ever
 * see `_snapshot`, an immutable copy whose per-window objects keep their identity when
 * unchanged — otherwise per-window hooks would never detect in-place mutations.
 */
export class WindowStore {
    private _windows: Record<string, WindowState> = {};
    private _snapshot: Record<string, WindowState> = {};
    private _defs: Map<string, WindowDef> = new Map();
    private _listeners: Set<() => void> = new Set();
    private _zCounter: number = UI_Z.WINDOW_BASE;
    private _storage: StorageLike | null = null;
    private _saveTimer: ReturnType<typeof setTimeout> | null = null;
    /** 現在的版面（操作列的位置＋看得到的視窗）、從什麼時候開始是這樣、有沒有排過（makeWay） */
    private _layout = { key: '', since: 0, arranged: false };
    /** 為了讓開操作列、或一起縮小（_squeeze）而挪走的視窗原本在哪：擋路的東西走了就搬回去 */
    private _home: Map<string, WindowRect> = new Map();
    /** 載入時就開著、還沒排過的：舊存檔的預設位置彼此疊著，第一次排要散開（makeWay） */
    private _unarranged: Set<string> = new Set();

    constructor(defs: WindowDef[] = [], storage?: StorageLike | null) {
        if (storage !== undefined) {
            this._storage = storage;
        } else if (typeof window !== 'undefined' && window.localStorage) {
            this._storage = window.localStorage;
        }
        if (defs.length > 0) {
            this.registerDefs(defs);
        }
    }

    public registerDefs(defs: WindowDef[]): void {
        for (const def of defs) {
            this._defs.set(def.id, def);
        }

        let raw: string | null = null;
        if (this._storage) {
            try {
                raw = this._storage.getItem(UI_WINDOW.STORAGE_KEY);
            } catch {
                raw = null;
            }
        }

        const restored = restoreState(raw, defs);
        // 手機一次只顯示一個底部面板：還原開著的視窗會蓋住畫面，開著展示設定時連 START 都會被藏起來
        if (isCompactViewport()) {
            for (const state of Object.values(restored)) state.isOpen = false;
        }
        for (const [id, state] of Object.entries(restored)) {
            if (!this._windows[id]) {
                this._windows[id] = state;
                if (state.isOpen) this._unarranged.add(id);
            }
        }

        const maxZ = Object.values(this._windows).reduce(
            (max, w) => Math.max(max, w.zIndex),
            UI_Z.WINDOW_BASE
        );
        this._zCounter = maxZ;
        this._notify();
    }

    public getState(): Record<string, WindowState> {
        return this._snapshot;
    }

    public getWindow(id: WindowId): WindowState | undefined {
        return this._snapshot[id];
    }

    public open(id: WindowId): void {
        const win = this._windows[id];
        if (!win) return;
        const def = this._defs.get(id);
        // 已經開著的只提到最前面，不重排
        const isPlacing = !win.isOpen && win.auto && def !== undefined;
        if (!win.isOpen) this._home.delete(id);
        if (isPlacing) win.rect = this._place(win, def) ?? { ...def.defaultRect };
        win.isOpen = true;
        this._raise(win);
        this._notify();
        this._scheduleSave();
        // 視窗一開，結算卡會往旁邊讓（VictoryOverlay）：React 這時才排進微工作，等它畫完、上螢幕之前再排一次，視窗才不會先閃在別處
        if (isPlacing) queueMicrotask(() => {
            const rect = win.isOpen && win.auto ? this._place(win, def) : null;
            if (!rect || isSameRect(rect, win.rect)) return;
            win.rect = rect;
            this._notify();
        });
    }

    public close(id: WindowId): void {
        const win = this._windows[id];
        if (!win) return;
        win.isOpen = false;
        this._notify();
        this._scheduleSave();
    }

    public toggle(id: WindowId): void {
        const win = this._windows[id];
        if (!win) return;
        if (win.isOpen) {
            this.close(id);
        } else {
            this.open(id);
        }
    }

    public front(id: WindowId): void {
        const win = this._windows[id];
        if (!win) return;

        // Already topmost: nothing to publish (avoids a re-render + save per pointerdown).
        if (win.zIndex === this._zCounter) return;

        this._raise(win);
        this._notify();
        this._scheduleSave();
    }

    public setRect(id: WindowId, partialRect: Partial<WindowRect>): void {
        const win = this._windows[id];
        if (!win) return;
        const next = { ...win.rect, ...partialRect };
        // 只按一下標題列也會送一次同樣的位置，不算擺過
        if (!isSameRect(next, win.rect)) win.auto = false;
        win.rect = next;
        this._notify();
        this._scheduleSave();
    }

    public maximize(id: WindowId, viewport?: { width: number; height: number }): void {
        const win = this._windows[id];
        if (!win) return;

        if (!win.isMaximized) {
            win.prevRect = { ...win.rect };
            const vp = viewport ?? {
                width: typeof window !== 'undefined' ? window.innerWidth : UI_WINDOW.FALLBACK_VIEWPORT.width,
                height: typeof window !== 'undefined' ? window.innerHeight : UI_WINDOW.FALLBACK_VIEWPORT.height,
            };
            win.rect = getMaximizedRect(vp);
            win.isMaximized = true;
            win.isCollapsed = false;
        } else {
            if (win.prevRect) {
                win.rect = { ...win.prevRect };
                win.prevRect = undefined;
            }
            win.isMaximized = false;
        }

        this._raise(win);
        this._notify();
        this._scheduleSave();
    }

    public collapse(id: WindowId): void {
        const win = this._windows[id];
        if (!win) return;

        win.isCollapsed = !win.isCollapsed;
        if (win.isCollapsed && win.isMaximized) {
            win.isMaximized = false;
            if (win.prevRect) {
                win.rect = { ...win.prevRect };
                win.prevRect = undefined;
            }
        }
        this._notify();
        this._scheduleSave();
    }

    /**
     * 操作列換了位置（換模式、載入、工具列多一排、結算卡出來）：壓到它們的視窗重排，不擋了再搬回原位；玩家擺過的不動。
     * 載入時開著的視窗第一次出現，彼此疊著也重排。
     * WindowLayer 定時呼叫。沒有單一事件可聽：操作列延遲載入、先畫在角落下一幀才定位，所以等它們停住才排。
     */
    public makeWay(): void {
        const shown = this._shown();
        if (shown.length === 0) return;
        const controls = rectsOf(CONTROLS);
        const key = JSON.stringify([controls, shown.map((w) => w.id)]);
        if (key !== this._layout.key) this._layout = { key, since: performance.now(), arranged: false };
        if (this._layout.arranged || performance.now() - this._layout.since < UI_WINDOW.LAYOUT_SETTLE_MS) return;
        this._layout.arranged = true;

        const gap = placeGap();
        this._goHomeTogether(shown, controls, gap);
        for (const win of shown) {
            const def = this._defs.get(win.id);
            const isFirst = this._unarranged.delete(win.id);
            if (!def || !win.auto) continue;
            const others = shown.filter((w) => w !== win).map((w) => this._displayed(w));
            const home = this._home.get(win.id);
            const at = win.prevRect ? 'prevRect' : 'rect';
            const isBlocking = touches(this._displayed(win), controls, gap);
            // 原位在更大的畫面上：看夾進現在的畫面後會畫在哪
            if (home && !touches(clampRect(home, viewportSize(), def.minSize), [...controls, ...others], gap)) {
                win[at] = home;
                this._home.delete(win.id);
            } else if (isBlocking || (isFirst && touches(this._displayed(win), others, 0))) {
                const rect = this._place(win, def);
                if (!rect) continue;
                if (isBlocking) this._home.set(win.id, home ?? win[at]!);
                win[at] = rect;
            }
        }
        this._notify();
        this._scheduleSave();
    }

    /** 一起縮小過的視窗，擠的人走了就一起回到原來的大小與位置（一個一個試會被還沒回去的擋住） */
    private _goHomeTogether(shown: readonly WindowState[], controls: readonly WindowRect[], gap: number): void {
        const moved = shown.filter((w) => w.auto && this._home.has(w.id));
        if (moved.length === 0) return;
        const rects = shown.map((w) => (moved.includes(w) ? clampRect(this._home.get(w.id)!, viewportSize(), this._defs.get(w.id)?.minSize) : this._displayed(w)));
        if (rects.some((r, i) => touches(r, controls, gap) || touches(r, rects.slice(i + 1), gap))) return;
        for (const win of moved) {
            win[win.prevRect ? 'prevRect' : 'rect'] = this._home.get(win.id)!;
            this._home.delete(win.id);
        }
    }

    /** 放不下時把沒擺過的視窗連同 win 一起縮小重排，回傳 win 的位置；別的視窗記下原位，之後搬得回去。最小尺寸也放不下就不動、回傳 null */
    private _squeeze(win: WindowState, def: WindowDef, controls: readonly WindowRect[], gap: number): WindowRect | null {
        const others = this._shown().filter((w) => w !== win);
        const movable = others.filter((w) => w.auto && !w.isMaximized && !w.isCollapsed && this._defs.has(w.id));
        const fixed = others.filter((w) => !movable.includes(w)).map((w) => this._displayed(w));
        const rects = placeAll([...movable.map((w) => this._defs.get(w.id)!), def], viewportSize(), [...controls, ...fixed], gap);
        if (!rects) return null;
        movable.forEach((w, i) => {
            if (!this._home.has(w.id)) this._home.set(w.id, w.rect);
            w.rect = rects[i];
        });
        return rects[movable.length];
    }

    /**
     * 沒擺過的視窗放哪：讓開操作列和別的視窗；放不下就大家一起縮小；再不行只讓開別的視窗的標題列（關閉鈕要按得到），最後只讓開操作列。
     * 平板橫放時結算卡兩邊都放不下一個視窗：可以蓋到卡片、用到畫面最上緣，按鈕要露出來。
     * 手機一次只有一個底部面板，不排。
     */
    private _place(win: WindowState, def: WindowDef): WindowRect | null {
        if (typeof document === 'undefined' || isCompactViewport()) return null;
        const [viewport, controls, gap] = [viewportSize(), rectsOf(CONTROLS), placeGap()];
        const windows = this._shown().filter((w) => w !== win).map((w) => this._displayed(w));
        return placeWindow(def, viewport, [...controls, ...windows], gap)
            ?? this._squeeze(win, def, controls, gap)
            ?? placeWindow(def, viewport, [...controls, ...windows.map(titleBarOf)], gap)
            ?? placeWindow(def, viewport, controls, gap)
            ?? placeWindow(def, viewport, rectsOf(CONTROL_BUTTONS), gap, UI_WINDOW.MAXIMIZE_MARGIN);
    }

    /** 這個模式看得到的視窗（開著、畫在畫面上） */
    private _shown(): WindowState[] {
        return Array.from(document.querySelectorAll<HTMLElement>('[data-window-id]'), (el) => this._windows[el.dataset.windowId!]).filter((w) => w?.isOpen);
    }

    /** 視窗佔的位置：夾進畫面（同 ToolWindow），收合的只算標題列，最大化的算還原後的位置 */
    private _displayed(win: WindowState): WindowRect {
        const rect = clampRect(win.prevRect ?? win.rect, viewportSize(), this._defs.get(win.id)?.minSize);
        return win.isCollapsed ? titleBarOf(rect) : rect;
    }

    public resetLayout(): void {
        if (this._storage) {
            try {
                this._storage.removeItem?.(UI_WINDOW.STORAGE_KEY);
            } catch {
                // Ignore storage errors
            }
        }

        let z = UI_Z.WINDOW_BASE;
        for (const [id, def] of this._defs.entries()) {
            this._windows[id] = {
                id: def.id,
                isOpen: false,
                isCollapsed: false,
                isMaximized: false,
                rect: { ...def.defaultRect },
                zIndex: z++,
                auto: true,
            };
        }
        this._zCounter = z;
        this._notify();
    }

    public subscribe(listener: () => void): () => void {
        this._listeners.add(listener);
        return () => {
            this._listeners.delete(listener);
        };
    }

    public flushSave(): void {
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
        }
        if (!this._storage) return;
        try {
            this._storage.setItem(UI_WINDOW.STORAGE_KEY, serialize(this._windows));
        } catch {
            // Ignore quota errors
        }
    }

    public destroy(): void {
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
        }
        this._listeners.clear();
    }

    private _raise(win: WindowState): void {
        if (win.zIndex === this._zCounter) return;
        if (this._zCounter >= UI_Z.WINDOW_MAX) {
            this._renumberZIndices();
        }
        win.zIndex = ++this._zCounter;
    }

    private _renumberZIndices(): void {
        const entries = Object.values(this._windows).sort((a, b) => a.zIndex - b.zIndex);
        let nextZ = UI_Z.WINDOW_BASE;
        for (const win of entries) {
            win.zIndex = nextZ++;
        }
        this._zCounter = nextZ;
    }

    private _scheduleSave(): void {
        if (!this._storage) return;
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
        }
        this._saveTimer = setTimeout(() => {
            this.flushSave();
        }, UI_WINDOW.SAVE_DEBOUNCE_MS);
    }

    private _notify(): void {
        const next: Record<string, WindowState> = {};
        let changed = Object.keys(this._windows).length !== Object.keys(this._snapshot).length;
        for (const [id, win] of Object.entries(this._windows)) {
            const prev = this._snapshot[id];
            if (prev && isSameWindowState(prev, win)) {
                next[id] = prev;
            } else {
                changed = true;
                next[id] = {
                    ...win,
                    rect: { ...win.rect },
                    prevRect: win.prevRect ? { ...win.prevRect } : undefined,
                };
            }
        }
        if (changed) {
            this._snapshot = next;
        }
        for (const listener of this._listeners) {
            listener();
        }
    }
}

export const windowStore = new WindowStore();
