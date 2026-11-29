import type { GameEngine } from '../../game';

/**
 * 內容沒變就回傳同一個物件（useSyncExternalStore 用參考判斷要不要重繪）。
 * 快取以引擎為鍵：另一顆引擎查過一次不會把這顆的洗掉。欄位只做淺比較。
 */
export function stableView<T extends object>(cache: WeakMap<GameEngine, T>, engine: GameEngine, next: T): T {
    const prev = cache.get(engine);
    if (prev && (Object.keys(next) as (keyof T)[]).every((key) => prev[key] === next[key])) return prev;
    cache.set(engine, next);
    return next;
}
