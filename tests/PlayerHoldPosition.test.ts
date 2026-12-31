import { describe, it, expect } from 'vitest';
import { HexUtils } from '../engine/utils';
import { querySpawnableHexes } from '../engine/systems/ui/editorQueries';
import type { GameEngine } from '../engine/game';
import type { Agent } from '../engine/core/Agent';
import { buildBattle, runTicks, emit } from './contracts/simState';

/** 走到半格停下的玩家單位留在原處（2026-12-31 量到修前 0.1 秒內退回格心，中位 41 px；接著下令一個 tick 跳 13 px）。 */

/** 走路中的一個 tick 約 1～2 px；超過這個就是被拉走或瞬移 */
const MAX_TICK_PX = 4;
const SEEDS = 24;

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
    const progress = 0.2 + 0.6 * (seed / SEEDS);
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
        for (let seed = 1; seed <= SEEDS; seed++) {
            const run = walkToMidStep(seed);
            if (!run) continue;
            const { e, hero } = run;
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

    it('AI 單位照舊回格心', () => {
        const run = walkToMidStep(3)!;
        const { e, hero } = run;
        emit(e, { type: 'ORDER_STOP', agentId: hero.id });
        runTicks(e, 1);
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'AI' });
        for (const a of e.agents) if (a.controller === 'AI' && !a.isMoving) expect(a === hero || a.stepFrom === null).toBe(true);
    });
});
