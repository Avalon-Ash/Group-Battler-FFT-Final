// selector 的「內容沒變回傳同一個物件」要以引擎為單位（稽核書 C2.11）：另一顆引擎查過一次，不能把快取洗掉。
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { GameEngine } from '../engine/game';
import * as selectors from '../engine/systems/ui/selectors';
import { selectL1PlaybackView } from '../engine/systems/ui/views/l1';

const SELECTORS = {
    selectBattleSetupView: selectors.selectBattleSetupView,
    selectLogView: selectors.selectLogView,
    selectL1PlaybackView,
} satisfies Record<string, (engine: GameEngine) => object>;

describe('selector caches are per engine', () => {
    let a: GameEngine;
    let b: GameEngine;

    beforeEach(() => {
        selectors.clearSelectorCache();
        a = new GameEngine({ audio: false });
        b = new GameEngine({ audio: false });
        // 兩顆引擎每個 selector 讀到的值都不同
        b.battleSetup = { ...b.battleSetup, unitsPerFaction: a.battleSetup.unitsPerFaction + 1 };
        b.state.time.targetTimeScale = a.state.time.targetTimeScale + 1;
        b.log(null, 'SYSTEM', '標記', null, '只有第二顆引擎有');
    });

    afterEach(() => {
        a.destroy();
        b.destroy();
    });

    it.each(Object.entries(SELECTORS))('%s keeps the same object while another engine is queried', (_name, select) => {
        const first = select(a);
        const other = select(b);
        expect(other).not.toEqual(first);
        expect(select(a)).toBe(first);
        expect(select(b)).toBe(other);
    });
});
