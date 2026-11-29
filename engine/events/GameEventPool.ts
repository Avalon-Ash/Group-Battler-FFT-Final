// ╔══════════════════════════════════════════════════════════╗
// ║  GameEventPool — GameEvent 的工廠（沒有物件池）          ║
// ║  職責：把呼叫端給的欄位組成一個新的 GameEvent；位置       ║
// ║        （含世界高度 z，見 EventPos.ts）複製一份。         ║
// ║  上游：GameEngine.pushEvent、CastingEngine（打斷事件）。  ║
// ║  下游：engine.events[]，tick 結尾由表現層與音訊讀取。     ║
// ║  [ARCH] 事件不歸還、不重用；檔名沿用舊名。                ║
// ╚══════════════════════════════════════════════════════════╝

import { GameEvent, GameEventType, Point } from "../../types";

/** pushEvent／createGameEvent 可攜帶的選填欄位（GameEvent 去除 type/pos）。 */
export type GameEventOpts = Omit<GameEvent, 'type' | 'pos'>;

export function createGameEvent(type: GameEventType, pos: Point, opts: GameEventOpts = {}): GameEvent {
    return {
        ...opts,
        type,
        // 位置複製一份：呼叫端之後改動原物件，不能連帶移動事件
        pos: pos.z === undefined ? { x: pos.x, y: pos.y } : { x: pos.x, y: pos.y, z: pos.z },
    };
}
