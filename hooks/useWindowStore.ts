import { useSyncExternalStore } from 'react';
import { windowStore } from '../components/ui/window/windowStore';
import { WindowId, WindowRect, WindowState } from '../types';

/**
 * Hook to subscribe to all window states.
 */
export function useWindowStore(): Record<string, WindowState> {
    return useSyncExternalStore(
        (onStoreChange) => windowStore.subscribe(onStoreChange),
        () => windowStore.getState()
    );
}

/**
 * Hook to subscribe to a specific window state.
 */
export function useWindowState(id: WindowId): WindowState | undefined {
    return useSyncExternalStore(
        (onStoreChange) => windowStore.subscribe(onStoreChange),
        () => windowStore.getWindow(id)
    );
}

// 動作只轉呼叫模組單例 windowStore，全 app 共用一個物件：呼叫端可以直接放進 effect 依賴
const windowActions = {
    open: (id: WindowId) => windowStore.open(id),
    close: (id: WindowId) => windowStore.close(id),
    toggle: (id: WindowId) => windowStore.toggle(id),
    front: (id: WindowId) => windowStore.front(id),
    setRect: (id: WindowId, rect: Partial<WindowRect>) => windowStore.setRect(id, rect),
    maximize: (id: WindowId, viewport?: { width: number; height: number }) =>
        windowStore.maximize(id, viewport),
    collapse: (id: WindowId) => windowStore.collapse(id),
    resetLayout: () => windowStore.resetLayout(),
};

/**
 * Hook providing referentially stable window control actions.
 */
export function useWindowActions() {
    return windowActions;
}

/**
 * Hook to retrieve the ID of the open window with the highest z-index.
 */
export function useTopmostOpenWindowId(): WindowId | null {
    const allWindows = useWindowStore();
    let topmostId: WindowId | null = null;
    let maxZ = -Infinity;
    for (const [id, win] of Object.entries(allWindows)) {
        if (win.isOpen && win.zIndex > maxZ) {
            maxZ = win.zIndex;
            topmostId = id as WindowId;
        }
    }
    return topmostId;
}

