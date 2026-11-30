// ╔══════════════════════════════════════════════════════════╗
// ║  ActiveEngine — 「畫面上現在這顆引擎」的登記處             ║
// ║  職責：讓延後載入、不在 React 樹裡的模組（自動量測頁       ║
// ║        engine/bench/AutoBench）拿得到畫面上的引擎。        ║
// ║  唯一寫入者：hooks/useGameApp.ts（建立與掛載時登記，       ║
// ║        銷毀時清掉）。                                      ║
// ║  [ARCH] 正式建置也有（window.__TACTICAL_ENGINE__ 只在      ║
// ║  開發模式才掛，量測要在正式建置上跑）。只給表現層與工具    ║
// ║  用：模擬層不讀它。                                        ║
// ╚══════════════════════════════════════════════════════════╝

import type { GameEngine } from '../game';

let active: GameEngine | null = null;

export const activeEngine = {
    get(): GameEngine | null {
        return active;
    },
    set(engine: GameEngine): void {
        active = engine;
    },
    /** 只有登記的還是這一顆時才清（StrictMode 會掛載兩次，後掛的不能被先卸的清掉） */
    clear(engine: GameEngine): void {
        if (active === engine) active = null;
    },
};
