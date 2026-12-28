// 手動模式的結算卡：平手、雙陣營、三個以上陣營、大逃殺各寫什麼。沒有 DOM 測試環境，用 react-dom/server。
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VictoryOverlay, type VictoryOverlayProps } from '../components/ui/VictoryOverlay';
import { OUTCOME_TITLE } from '../data/ui/labels/outcome';
import { getFactionSkin } from '../data/units/factionSkin';
import { Team } from '../types';

const noop = () => {};
const card = (props: Pick<VictoryOverlayProps, 'winner'> & Partial<VictoryOverlayProps>) => {
    const html = renderToStaticMarkup(createElement(VictoryOverlay, { nextLevel: noop, onOpenLogs: noop, rematch: noop, onReplay: noop, onSaveReplay: noop, ...props }));
    const text = (tag: string) => html.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`))?.[1] ?? null;
    return { title: text('h2'), sub: text('h3'), image: html.match(/victory-\w+\.webp/)?.[0] ?? null, buttons: html.match(/<button/g)?.length ?? 0 };
};

describe('VictoryOverlay', () => {
    it('平手寫 DRAW，不寫 VICTORY、不放勝方的圖；重播、存檔、再戰的鈕和勝負時一樣多', () => {
        for (const battleSetup of [undefined, { factions: 2, unitsPerFaction: 5 }, { factions: 3, unitsPerFaction: 4 }, { factions: 8, unitsPerFaction: 1 }]) {
            const draw = card({ winner: null, winnerId: null, winnerSide: null, battleSetup });
            expect(draw).toEqual({ title: OUTCOME_TITLE.DRAW, sub: null, image: null, buttons: card({ winner: Team.BLUE, battleSetup }).buttons });
        }
    });

    it('有勝方的照舊：雙陣營寫陣營名與圖，三個以上寫第幾陣營，大逃殺寫最後倖存者', () => {
        const two = { factions: 2, unitsPerFaction: 5 };
        expect(card({ winner: Team.BLUE, battleSetup: two })).toEqual({ title: getFactionSkin(Team.BLUE).name, sub: OUTCOME_TITLE.WIN, image: 'victory-blue.webp', buttons: 5 });
        expect(card({ winner: Team.RED, battleSetup: two })).toMatchObject({ title: getFactionSkin(Team.RED).name, image: 'victory-red.webp' });
        expect(card({ winner: Team.RED, winnerSide: 2, battleSetup: { factions: 3, unitsPerFaction: 4 } })).toMatchObject({ title: '第 3 陣營', sub: OUTCOME_TITLE.WIN, image: null });
        expect(card({ winner: Team.RED, winnerId: 'RED-0004', battleSetup: { factions: 8, unitsPerFaction: 1 } })).toMatchObject({ title: '最後倖存者 (RED-0004)', image: null });
    });
});
