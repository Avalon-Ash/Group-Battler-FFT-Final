// 畫面上緣的戰況警告：一次只有一個、不壓到工具列、窄畫面不超出兩側。工具列的位置是 12-28 在真頁面量到的
import { describe, expect, it } from 'vitest';
import { BATTLE_ALERT, BATTLE_RULES } from '../constants';
import type { UICommand } from '../types';
import { activeAlert, layoutAlert, type BattleAlertKind } from '../engine/renderers/hud/alertLayout';
import type { ScreenRect } from '../engine/math/insets';
import { GameEngine } from '../engine/game';
import { selectHintTop } from '../hooks/adapters/battleAlert';

/** 等寬字：一個字 0.6 個字級寬 */
const widthOf = (text: string, font: string) => text.length * 0.6 * Number(/(\d+)px/.exec(font)![1]);
const bar = (cw: number, width: number, top: number, bottom: number): ScreenRect => ({ left: (cw - width) / 2, right: (cw + width) / 2, top, bottom });
const SCREENS: [string, number, ScreenRect | null][] = [
    ['桌機', 1440, bar(1440, 272, 40, 86)],
    ['桌機，選了部署工具', 1440, bar(1440, 420, 40, 156)],
    ['平板', 1024, bar(1024, 360, 40, 102)],
    ['手機直向', 390, bar(390, 312, 68, 130)],
    ['手機直向，選了部署工具', 390, bar(390, 360, 68, 276)],
    ['手機橫向', 844, bar(844, 312, 68, 130)],
    ['工具列拖到最上面', 1440, bar(1440, 272, 4, 50)],
    ['沒有工具列', 1440, null],
];

const boxOf = (kind: BattleAlertKind, cw: number, topBar: ScreenRect | null) => {
    const spec = BATTLE_ALERT[kind];
    const { title, subtitle, box } = layoutAlert(kind, cw, topBar, widthOf);
    const shift = box.top - spec.TOP;
    // 兩行字和回傳的範圍一起移
    expect([title.y - spec.TITLE.Y, subtitle.y - spec.SUBTITLE.Y, box.bottom - spec.BOTTOM]).toEqual([shift, shift, shift]);
    expect(box.right - box.left).toBeGreaterThanOrEqual(Math.max(widthOf(spec.TITLE.TEXT, `${title.px}px`), widthOf(spec.SUBTITLE.TEXT, `${subtitle.px}px`)));
    return { ...box, shift };
};

describe('戰況警告', () => {
    it('LAST STAND 蓋過 SUDDEN DEATH，不會同時出兩個', () => {
        const start = BATTLE_RULES.SUDDEN_DEATH_START_S;
        expect([activeAlert(false, start), activeAlert(false, start + 1), activeAlert(true, start - 1), activeAlert(true, start + 1)])
            .toEqual([null, 'SUDDEN_DEATH', 'LAST_STAND', 'LAST_STAND']);
    });

    describe.each(['SUDDEN_DEATH', 'LAST_STAND'] as const)('%s', (kind) => {
        it.each(SCREENS)('%s：不壓到工具列，兩側留給 FPS 與選單鈕', (_name, cw, topBar) => {
            const box = boxOf(kind, cw, topBar);
            if (topBar) expect(box.bottom <= topBar.top || box.top >= topBar.bottom).toBe(true);
            expect(box.left).toBeGreaterThanOrEqual(BATTLE_ALERT.SIDE_CLEAR);
        });

        it('工具列上面放得下、在旁邊、或沒有工具列時，留在原位', () => {
            for (const [cw, topBar] of [[390, bar(390, 312, 68, 130)], [1440, { left: 20, right: 292, top: 10, bottom: 56 }], [1440, null]] as const) {
                expect(boxOf(kind, cw, topBar).shift).toBe(0);
            }
        });
    });

    it('PLAY 的提示排在警告下面，沒有警告時留在原位', () => {
        const e = new GameEngine({ audio: false });
        const during = (isLastStand: boolean, battleTime: number) => { e.state.isLastStand = isLastStand; e.state.time.battleTime = battleTime; return selectHintTop(e); };
        const start = BATTLE_RULES.SUDDEN_DEATH_START_S;
        expect(during(false, start)).toBeNull();
        expect(during(false, start + 1)).toBeGreaterThan(boxOf('SUDDEN_DEATH', 390, null).bottom);
        expect(during(true, start + 1)).toBeGreaterThan(boxOf('LAST_STAND', 390, null).bottom);
    });

    it('SET_TOP_BAR 只記工具列的位置，不動鏡頭用的邊；壞的矩形當作沒有', () => {
        const e = new GameEngine({ audio: false });
        const insets = { ...e.director.viewInsets };
        const send = (topBar: ScreenRect | null) => { e.bus.emit('UI_COMMAND', { type: 'SET_TOP_BAR', bar: topBar } satisfies UICommand); return e.director.topBar; };
        const good = bar(1440, 272, 40, 86);
        expect(send(good)).toEqual(good);
        expect(e.director.viewInsets).toEqual(insets);
        expect(send({ ...good, right: Number.NaN })).toBeNull();
        expect(send({ ...good, right: good.left })).toBeNull();
        expect(send(null)).toBeNull();
    });
});
