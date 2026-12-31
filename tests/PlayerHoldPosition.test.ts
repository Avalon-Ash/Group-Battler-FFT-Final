import { describe, it, expect } from 'vitest';
import { HexUtils } from '../engine/utils';
import { querySpawnableHexes } from '../engine/systems/ui/editorQueries';
import type { GameEngine } from '../engine/game';
import type { Agent } from '../engine/core/Agent';
import { buildBattle, runTicks, emit } from './contracts/simState';
import { unitEventPos } from '../engine/events/EventPos';

/** 走到半格停下的玩家單位留在原處（2026-12-31 量到修前 0.1 秒內退回格心，中位 41 px；接著下令一個 tick 跳 13 px）。 */

/** 走路中的一個 tick 約 1～2 px；超過這個就是被拉走或瞬移 */
const MAX_TICK_PX = 4;
/** 腳下高度一個 tick 的變化：平常走路跨一階最多 24 px（200 局），走回原格不能比它跳 */
const MAX_TICK_RISE = 25;
const SEEDS = 24;
/** 走到這個進度時，再走兩個 tick 身體也還在原來那一格 */
const BEFORE_HALF = 0.45;

function walkToMidStep(seed: number): { e: GameEngine; hero: Agent } | null {
    const e = buildBattle('TEAMS', seed);
    emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
    const hero = e.agents[seed % e.agents.length];
    emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
    emit(e, { type: 'START_GAME', seed });
    runTicks(e, 1);
    const goal = freeAt(e, hero, 4, 6);
    if (!goal) return null;
    emit(e, { type: 'ORDER_MOVE', agentId: hero.id, ...goal });
    const progress = 0.2 + 0.6 * ((seed % SEEDS) / SEEDS);
    for (let i = 0; i < 90 && !(hero.isMoving && hero.path.length > 1 && hero.moveProgress >= progress); i++) runTicks(e, 1);
    return hero.isMoving && hero.path.length > 1 ? { e, hero } : null;
}

const freeAt = (e: GameEngine, hero: Agent, lo: number, hi: number) => querySpawnableHexes(e)
    .filter((c) => { const d = HexUtils.dist(c, hero); return d >= lo && d <= hi && !e.agents.some((a) => a.hp > 0 && a.q === c.q && a.r === c.r); })
    .map(({ q, r }) => ({ q, r }))[0];

const undisturbed = (a: Agent) => a.hp > 0 && a.physics.vx ** 2 + a.physics.vy ** 2 < 1;

describe('玩家單位在兩格之間停下', () => {
    it('停止後留在原處，邏輯格是腳下那一格；接著走不瞬移', () => {
        let held = 0, resumed = 0;
        for (let seed = 1; seed <= SEEDS; seed++) {
            const run = walkToMidStep(seed);
            if (!run) continue;
            const { e, hero } = run;
            const at = { x: hero.px, y: hero.py };
            emit(e, { type: 'ORDER_STOP', agentId: hero.id });
            runTicks(e, 10);
            if (!undisturbed(hero)) continue;
            const under = HexUtils.fromPx(hero.px, hero.py, e.mapConfig);
            // 腳下那一格有人站著時退回自己的格心
            if (hero.stepFrom === null) continue;
            expect(Math.hypot(hero.px - at.x, hero.py - at.y)).toBeLessThan(MAX_TICK_PX);
            expect(HexUtils.dist(hero, under)).toBe(0);
            held++;

            const next = freeAt(e, hero, 2, 4);
            if (!next) continue;
            emit(e, { type: 'ORDER_MOVE', agentId: hero.id, ...next });
            for (let i = 0; i < 6; i++) {
                const { px, py, q, r } = hero;
                runTicks(e, 1);
                if (!undisturbed(hero) || HexUtils.dist({ q, r }, hero) > 1) break;
                expect(Math.hypot(hero.px - px, hero.py - py)).toBeLessThan(MAX_TICK_PX);
                if (i === 5) resumed++;
            }
        }
        expect(held).toBeGreaterThan(SEEDS / 2);
        expect(resumed).toBeGreaterThan(SEEDS / 3);
    });

    it('走路中點自己腳下那一格＝停在原處，不先走完這一步', () => {
        let checked = 0;
        for (let seed = 1; seed <= SEEDS * 2; seed++) {
            const run = walkToMidStep(seed);
            if (!run) continue;
            const { e, hero } = run;
            // 身體過了半格，那一格就不在腳下了（下一條）；差一點到半格的，下令那個 tick 裡就會走過去，也不算
            if (hero.moveProgress > BEFORE_HALF) continue;
            const at = { x: hero.px, y: hero.py };
            emit(e, { type: 'ORDER_MOVE', agentId: hero.id, q: hero.q, r: hero.r });
            runTicks(e, 2);
            expect(hero.order).toBeNull();
            if (!undisturbed(hero) || hero.stepFrom === null) continue;
            expect(Math.hypot(hero.px - at.x, hero.py - at.y)).toBeLessThan(MAX_TICK_PX);
            checked++;
        }
        expect(checked).toBeGreaterThan(SEEDS / 2);
    });

    it('身體過了半格才點剛離開的那一格：走回那一格，不留在下一格', () => {
        let tried = 0, back = 0, maxRise = 0;
        for (let seed = 1; seed <= SEEDS * 2; seed++) {
            const run = walkToMidStep(seed);
            if (!run) continue;
            const { e, hero } = run;
            const left = { q: hero.q, r: hero.r };
            if (HexUtils.dist(HexUtils.fromPx(hero.px, hero.py, e.mapConfig), left) === 0) continue;
            tried++;
            emit(e, { type: 'ORDER_MOVE', agentId: hero.id, ...left });
            for (let i = 0; i < 90 && hero.order !== null; i++) {
                const { px, py, q, r } = hero;
                const z = unitEventPos(hero, e).z!;
                runTicks(e, 1);
                if (HexUtils.dist({ q, r }, hero) > 1) break; // 被人換位
                if (!undisturbed(hero)) continue;
                expect(Math.hypot(hero.px - px, hero.py - py)).toBeLessThan(MAX_TICK_PX);
                maxRise = Math.max(maxRise, Math.abs(unitEventPos(hero, e).z! - z));
            }
            // 還沒到的是跳下高台要繞路回去、或路上被控住、換位
            if (hero.order !== null || hero.hp <= 0) continue;
            expect(HexUtils.dist(hero, left)).toBe(0);
            back++;
        }
        expect(tried).toBeGreaterThan(SEEDS / 3);
        expect(back).toBeGreaterThan(tried * 0.8);
        expect(maxRise).toBeLessThan(MAX_TICK_RISE);
    });

    it('AI 單位照舊回格心', () => {
        const run = walkToMidStep(3)!;
        const { e, hero } = run;
        emit(e, { type: 'ORDER_STOP', agentId: hero.id });
        runTicks(e, 1);
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'AI' });
        for (const a of e.agents) if (a.controller === 'AI' && !a.isMoving) expect(a === hero || a.stepFrom === null).toBe(true);
    });
});
