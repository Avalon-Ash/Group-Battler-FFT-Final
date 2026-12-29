import type { GameEngine } from '../../engine/game';
import { activeAlert } from '../../engine/renderers/hud/alertLayout';
import { BATTLE_ALERT } from '../../constants';

/**
 * PLAY 上緣的提示要從多高開始排（CSS px），才不會蓋住畫布上的戰況警告；沒有警告是 null，照原本的位置。
 * 照種類而不照畫出來的範圍：SUDDEN DEATH 會閃，跟著範圍走提示會一起跳。
 * 用預設高度就夠：警告只會被地圖工具列往下推，PLAY 沒有工具列。
 */
export const selectHintTop = (engine: GameEngine): number | null => {
    const kind = activeAlert(engine.state.isLastStand, engine.battleTime);
    return kind && BATTLE_ALERT[kind].BOTTOM + BATTLE_ALERT.UI_GAP;
};
