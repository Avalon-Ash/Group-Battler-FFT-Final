// ╔══════════════════════════════════════════════════════════╗
// ║  views/l1 — L1 HUD 專用唯讀快照                           ║
// ║  職責：提供 PlaybackHUD 等 HUD 元件的穩定快照             ║
// ║  [ARCH] 內容沒變就回傳同一個物件，避免無限重繪            ║
// ╚══════════════════════════════════════════════════════════╝
import type { GameEngine } from '../../../game';
import type { PlaybackHUDView } from '../../../../types/ui/l1';
import { stableView } from '../stableView';

const playbackCaches = new WeakMap<GameEngine, PlaybackHUDView>();

export function selectL1PlaybackView(engine: GameEngine): PlaybackHUDView {
    const isRunning = engine.isRunning;
    const timeScale = engine.state.time.timeScale;
    const targetTimeScale = engine.state.time.targetTimeScale;
    const winner = engine.state.victory.winningTeam;

    return stableView(playbackCaches, engine, {
        isRunning,
        timeScale,
        targetTimeScale,
        winner,
    });
}
