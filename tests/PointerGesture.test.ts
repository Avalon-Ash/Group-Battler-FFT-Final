// ADR 0026（K3、K4）：PLAY 桌機與觸控輸入對應、Quick Cast、技能鈕拖曳的純規則。主代理寫的紅色驗收，執行代理不得修改。
// 規則只寫在 engine/systems/ui/tapIntent.ts；hooks/useGameInput.ts、PlayHUD 只照它分派、不自己判斷按鍵、指數或敵我。
import { describe, it, expect } from 'vitest';
import type { GameEngine } from '../engine/game';
import type { Agent } from '../engine/core/Agent';
import type { Hex } from '../types';
import { GAME_INPUT_PARAM } from '../constants';
import { isPastDragSlop, pointerGesture, multiPointerGesture, dragAbortCommand, mouseChordChange, heldMouseButtons, resolveQuickCast, resolveSkillDrop, resolveTap } from '../engine/systems/ui/tapIntent';
import { querySpawnableHexes } from '../engine/systems/ui/editorQueries';
import { buildBattle, emit } from './contracts/simState';

/** 滑鼠按鍵編號（PointerEvent.button） */
const LEFT = 0;
const MIDDLE = 1;
const RIGHT = 2;

describe('pointerGesture：哪個指標、哪個鍵做什麼', () => {
    // ADR 0056 修訂 0026 K3：原「左鍵按下下令、右鍵拖鏡頭或點一下取消瞄準」改成 MOBA 式
    it('PLAY 模式滑鼠不瞄準（ADR 0056）：右鍵按下就下令、左鍵與中鍵拖鏡頭', () => {
        expect(pointerGesture(true, 'mouse', RIGHT, false)).toBe('ORDER_ON_DOWN');
        expect(pointerGesture(true, 'mouse', LEFT, false)).toBe('CAMERA');
        expect(pointerGesture(true, 'mouse', MIDDLE, false)).toBe('CAMERA');
    });

    it('PLAY 模式滑鼠瞄準中（ADR 0056）：左鍵按下就施放、右鍵按下取消瞄準、中鍵拖鏡頭', () => {
        expect(pointerGesture(true, 'mouse', LEFT, true)).toBe('ORDER_ON_DOWN');
        expect(pointerGesture(true, 'mouse', RIGHT, true)).toBe('CANCEL_AIM');
        expect(pointerGesture(true, 'mouse', MIDDLE, true)).toBe('CAMERA');
    });

    it('PLAY 模式觸控（K4）：單指放開時在放開位置下令，瞄準與否都一樣；觸控筆照舊放開才判斷（ADR 0026 只改觸控）', () => {
        expect(pointerGesture(true, 'touch', LEFT, false)).toBe('ORDER_ON_UP');
        expect(pointerGesture(true, 'touch', LEFT, true)).toBe('ORDER_ON_UP');
        expect(pointerGesture(true, 'pen', LEFT, false)).toBe('TAP_ON_UP');
    });

    it('非 PLAY（手動、編輯、展示）：左鍵與觸控照舊放開才判斷；滑鼠其他鍵不處理', () => {
        expect(pointerGesture(false, 'mouse', LEFT, false)).toBe('TAP_ON_UP');
        expect(pointerGesture(false, 'mouse', MIDDLE, false)).toBe('IGNORE');
        expect(pointerGesture(false, 'mouse', RIGHT, false)).toBe('IGNORE');
        expect(pointerGesture(false, 'touch', LEFT, false)).toBe('TAP_ON_UP');
    });
});

/** PointerEvent.buttons 的位元（Pointer Events 規格：左 1、右 2、中 4） */
const BITS = { LEFT: 1, RIGHT: 2, MIDDLE: 4 } as const;
/** pointermove 沒有按鍵變化時 button 是 -1 */
const NO_CHANGE = -1;

describe('mouseChordChange：同一個滑鼠再按／放另一顆鍵（終審 #3）', () => {
    it('pointermove 帶著變化的那顆鍵：在 buttons 裡＝按下，不在＝放開', () => {
        expect(mouseChordChange('mouse', LEFT, BITS.RIGHT | BITS.LEFT)).toBe('PRESS');
        expect(mouseChordChange('mouse', RIGHT, BITS.LEFT)).toBe('RELEASE');
        expect(mouseChordChange('mouse', MIDDLE, BITS.LEFT | BITS.MIDDLE)).toBe('PRESS');
    });

    it('沒有按鍵變化、或不是滑鼠：不是 chord', () => {
        expect(mouseChordChange('mouse', NO_CHANGE, BITS.LEFT)).toBeNull();
        expect(mouseChordChange('touch', LEFT, BITS.LEFT)).toBeNull();
        expect(mouseChordChange('pen', LEFT, BITS.LEFT)).toBeNull();
    });

    it('heldMouseButtons：buttons 位元換回按鍵編號（左、右、中的順序）', () => {
        expect(heldMouseButtons(0)).toEqual([]);
        expect(heldMouseButtons(BITS.LEFT | BITS.MIDDLE)).toEqual([LEFT, MIDDLE]);
        expect(heldMouseButtons(BITS.RIGHT | BITS.LEFT)).toEqual([LEFT, RIGHT]);
    });
});

describe('resolveQuickCast：按技能鍵直接對游標下施放', () => {
    const setup = () => {
        const e = buildBattle('TEAMS', 41);
        const hero = e.agents[0];
        const friend = e.agents.find((a) => a !== hero && a.side === hero.side) as Agent;
        const foe = e.agents.find((a) => a.side !== hero.side) as Agent;
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        const aoe = e.skillDB.find((s) => s.type === 'AOE' && s.range > 0 && s.tag !== 'MOBILITY');
        const hit = e.skillDB.find((s) => s.type === 'SINGLE' && s.range > 0 && s.teams === undefined && s.power > 0 && s.tag !== 'MOBILITY');
        if (!aoe || !hit) throw new Error('資料庫缺範圍技或單體傷害技');
        emit(e, { type: 'SET_AGENT_SKILL', agentId: hero.id, slot: 1, skillId: aoe.id });
        emit(e, { type: 'SET_AGENT_SKILL', agentId: hero.id, slot: 2, skillId: hit.id });
        return { e, hero, friend, foe };
    };
    const emptyHex = (e: GameEngine) => {
        const hex = querySpawnableHexes(e).find((h) => !e.agents.some((a) => a.q === h.q && a.r === h.r));
        if (!hex) throw new Error('沒有空格');
        return { q: hex.q, r: hex.r };
    };

    it('單體技：游標在敵人身上＝對它施放；不需要先進入瞄準，也不改瞄準狀態', () => {
        const { e, hero, foe } = setup();
        expect(e.state.aim).toBeNull();
        expect(resolveQuickCast(e, hero, 2, { q: foe.q, r: foe.r }, foe)).toEqual({
            kind: 'ORDER',
            command: { type: 'ORDER_CAST', agentId: hero.id, slot: 2, targetId: foe.id },
        });
        expect(e.state.aim).toBeNull();
    });

    it('單體技：游標在空地或隊友身上＝不施放（呼叫端改成一般瞄準）', () => {
        const { e, hero, friend } = setup();
        expect(resolveQuickCast(e, hero, 2, emptyHex(e), null)).toEqual({ kind: 'NONE' });
        expect(resolveQuickCast(e, hero, 2, { q: friend.q, r: friend.r }, friend)).toEqual({ kind: 'NONE' });
    });

    it('範圍技：游標在空地＝對那一格施放；地圖外＝不施放', () => {
        const { e, hero } = setup();
        const empty = emptyHex(e);
        expect(resolveQuickCast(e, hero, 1, empty, null)).toEqual({
            kind: 'ORDER',
            command: { type: 'ORDER_CAST', agentId: hero.id, slot: 1, q: empty.q, r: empty.r },
        });
        expect(resolveQuickCast(e, hero, 1, null, null)).toEqual({ kind: 'NONE' });
    });

    it('和「先瞄準再點」是同一條規則：每種游標位置的結果都等於瞄準中的 resolveTap', () => {
        const { e, hero, friend, foe } = setup();
        const cases: Array<[Hex | null, Agent | null]> = [
            [emptyHex(e), null],
            [{ q: foe.q, r: foe.r }, foe],
            [{ q: friend.q, r: friend.r }, friend],
            [{ q: hero.q, r: hero.r }, hero],
            [null, null],
            [{ q: 999, r: 999 }, null],
        ];
        for (const slot of [1, 2]) {
            const quick = cases.map(([h, t]) => resolveQuickCast(e, hero, slot, h, t));
            emit(e, { type: 'SET_AIM', aim: { agentId: hero.id, slot } });
            const aimed = cases.map(([h, t]) => resolveTap(e, hero, h, t));
            emit(e, { type: 'SET_AIM', aim: null });
            expect(quick).toEqual(aimed);
        }
    });

    it('不能接指令的單位（AI 控制、陣亡、已分勝負）：不施放', () => {
        const { e, hero, foe } = setup();
        const at = { q: foe.q, r: foe.r };
        e.state.victory.isFinishing = true;
        expect(resolveQuickCast(e, hero, 2, at, foe)).toEqual({ kind: 'NONE' });
        e.state.victory.isFinishing = false;
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'AI' });
        expect(resolveQuickCast(e, hero, 2, at, foe)).toEqual({ kind: 'NONE' });
        expect(resolveQuickCast(e, null, 2, at, foe)).toEqual({ kind: 'NONE' });
    });
});

describe('multiPointerGesture：同時按著多根指標（K4）', () => {
    // 2026-11-29（B 線 input-audio）：觸控兩指原本只有 PLAY 平移鏡頭，手動與編輯是取消；編輯模式拖障礙物時放第二指，
    // 取消會把障礙物留在「已移除」的狀態而消失。兩指改成所有模式一致（使用者派工單：第二指照 PLAY 觸控的規則）。
    it('觸控剛好兩指：拖曳平移鏡頭（PLAY、手動、編輯一致）', () => {
        expect(multiPointerGesture('touch', 2)).toBe('CAMERA_TWO_FINGER');
    });

    it('其他情況一律取消還沒送出的單指動作：三指以上、觸控筆、滑鼠', () => {
        expect(multiPointerGesture('touch', 3)).toBe('CANCEL');
        expect(multiPointerGesture('pen', 2)).toBe('CANCEL');
        expect(multiPointerGesture('mouse', 2)).toBe('CANCEL');
    });
});

describe('dragAbortCommand：編輯模式拖到一半被第二指取消', () => {
    it('障礙物放回原格（拖曳一開始就先移除了原格的障礙物）', () => {
        expect(dragAbortCommand({ kind: 'OBSTACLE', obstacleType: 'WALL', originQ: 2, originR: -3 }))
            .toEqual({ type: 'SET_OBSTACLE', q: 2, r: -3, obstacleType: 'WALL' });
    });

    it('單位在原格重新提交（MOVE_AGENT 會清掉拖曳預覽姿勢）', () => {
        expect(dragAbortCommand({ kind: 'UNIT', agentId: 'BLU-0001', q: 1, r: 4 }))
            .toEqual({ type: 'MOVE_AGENT', agentId: 'BLU-0001', q: 1, r: 4 });
    });

    it('沒有拖東西就不送指令', () => {
        expect(dragAbortCommand(null)).toBeNull();
    });
});

describe('resolveSkillDrop：技能鈕拖到戰場放開（K4）', () => {
    const setup = () => {
        const e = buildBattle('TEAMS', 41);
        const hero = e.agents[0];
        const friend = e.agents.find((a) => a !== hero && a.side === hero.side) as Agent;
        const foe = e.agents.find((a) => a.side !== hero.side) as Agent;
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        const aoe = e.skillDB.find((s) => s.type === 'AOE' && s.range > 0 && s.tag !== 'MOBILITY');
        const hit = e.skillDB.find((s) => s.type === 'SINGLE' && s.range > 0 && s.teams === undefined && s.power > 0 && s.tag !== 'MOBILITY');
        if (!aoe || !hit) throw new Error('資料庫缺範圍技或單體傷害技');
        emit(e, { type: 'SET_AGENT_SKILL', agentId: hero.id, slot: 1, skillId: aoe.id });
        emit(e, { type: 'SET_AGENT_SKILL', agentId: hero.id, slot: 2, skillId: hit.id });
        const hex = querySpawnableHexes(e).find((h) => !e.agents.some((a) => a.q === h.q && a.r === h.r));
        if (!hex) throw new Error('沒有空格');
        return { e, hero, friend, foe, empty: { q: hex.q, r: hex.r } };
    };

    it('放在敵人身上＝對它施放（單體技）', () => {
        const { e, hero, foe } = setup();
        expect(resolveSkillDrop(e, hero, 2, { q: foe.q, r: foe.r }, foe, true)).toEqual({
            kind: 'ORDER',
            command: { type: 'ORDER_CAST', agentId: hero.id, slot: 2, targetId: foe.id },
        });
    });

    it('放在戰場上但沒有合法目標＝改成一般瞄準（AIM），和 Quick Cast 找不到目標時一樣', () => {
        const { e, hero, friend, empty } = setup();
        expect(resolveSkillDrop(e, hero, 2, empty, null, true)).toEqual({ kind: 'AIM' });
        expect(resolveSkillDrop(e, hero, 2, { q: friend.q, r: friend.r }, friend, true)).toEqual({ kind: 'AIM' });
        expect(resolveSkillDrop(e, hero, 1, null, null, true)).toEqual({ kind: 'AIM' });
    });

    it('不在戰場上（拖回按鈕或放在其他介面上）＝取消，即使那個位置換算得到合法目標', () => {
        const { e, hero, foe, empty } = setup();
        expect(resolveSkillDrop(e, hero, 2, { q: foe.q, r: foe.r }, foe, false)).toEqual({ kind: 'CANCEL' });
        expect(resolveSkillDrop(e, hero, 1, empty, null, false)).toEqual({ kind: 'CANCEL' });
    });

    it('在戰場上時和 Quick Cast 是同一條規則：有指令時結果等於 resolveQuickCast', () => {
        const { e, hero, friend, foe, empty } = setup();
        const cases: Array<[Hex | null, Agent | null]> = [
            [empty, null],
            [{ q: foe.q, r: foe.r }, foe],
            [{ q: friend.q, r: friend.r }, friend],
            [{ q: hero.q, r: hero.r }, hero],
            [null, null],
            [{ q: 999, r: 999 }, null],
        ];
        for (const slot of [1, 2]) {
            for (const [h, t] of cases) {
                const quick = resolveQuickCast(e, hero, slot, h, t);
                const drop = resolveSkillDrop(e, hero, slot, h, t, true);
                expect(drop).toEqual(quick.kind === 'ORDER' ? quick : { kind: 'AIM' });
            }
        }
    });

    it('不能接指令的單位（AI 控制、陣亡、已分勝負、沒有選取）：取消，不留在瞄準', () => {
        const { e, hero, foe } = setup();
        const at = { q: foe.q, r: foe.r };
        e.state.victory.isFinishing = true;
        expect(resolveSkillDrop(e, hero, 2, at, foe, true)).toEqual({ kind: 'CANCEL' });
        e.state.victory.isFinishing = false;
        expect(resolveSkillDrop(e, null, 2, at, foe, true)).toEqual({ kind: 'CANCEL' });
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'AI' });
        expect(resolveSkillDrop(e, hero, 2, at, foe, true)).toEqual({ kind: 'CANCEL' });
    });
});

describe('isPastDragSlop：按下後漂移多少才算開始拖（門檻讀 GAME_INPUT_PARAM）', () => {
    const touch = GAME_INPUT_PARAM.DRAG_DRIFT_TOUCH_PX;
    const mouse = GAME_INPUT_PARAM.DRAG_DRIFT_MOUSE_PX;
    it('剛好在門檻上不算，超過才算（嚴格大於）', () => {
        expect(isPastDragSlop(mouse, 0, 'mouse')).toBe(false);
        expect(isPastDragSlop(mouse + 1, 0, 'mouse')).toBe(true);
        expect(isPastDragSlop(0, -touch, 'touch')).toBe(false);
        expect(isPastDragSlop(0, -(touch + 1), 'touch')).toBe(true);
    });
    it('看的是位移長度，不是單一軸', () => {
        expect(isPastDragSlop(mouse, mouse, 'mouse')).toBe(true);
        expect(isPastDragSlop(-mouse / 2, mouse / 2, 'mouse')).toBe(false);
    });
    it('觸控用觸控門檻；滑鼠、觸控筆與其他都用滑鼠門檻', () => {
        expect(touch).toBeGreaterThan(mouse);
        const between = (touch + mouse) / 2;
        expect(isPastDragSlop(between, 0, 'touch')).toBe(false);
        expect(isPastDragSlop(between, 0, 'mouse')).toBe(true);
        expect(isPastDragSlop(between, 0, 'pen')).toBe(true);
    });
});
