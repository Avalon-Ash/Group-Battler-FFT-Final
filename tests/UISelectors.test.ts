import { describe, it, expect, beforeEach } from 'vitest';
import { GameEngine } from '../engine/game';
import { Team } from '../types';
import { Agent } from '../engine/core/Agent';
import { BATTLE_RULES } from '../constants';
import {
    clearSelectorCache,
    selectAgentView,
    selectLogView,
} from '../engine/systems/ui/selectors';
import { EngineViewTicker } from '../hooks/useEngineView';

describe('UISelectors & EngineViewTicker', () => {
    let engine: GameEngine;

    beforeEach(() => {
        clearSelectorCache();
        engine = new GameEngine({ audio: false });
    });

    describe('selectAgentView reference stability', () => {
        it('returns identical reference when agent data does not change', () => {
            const agent = new Agent('agent_stable_1', Team.BLUE, 0, 0, engine.mapConfig);
            agent.hp = 1000;
            agent.maxHp = 1000;
            engine.agents = [agent];

            const view1 = selectAgentView(engine, 'agent_stable_1');
            const view2 = selectAgentView(engine, 'agent_stable_1');

            expect(view1).not.toBeNull();
            expect(view1).toBe(view2); // Strict reference equality
        });

        it('returns new reference when agent property mutates', () => {
            const agent = new Agent('agent_mut_1', Team.RED, 1, 1, engine.mapConfig);
            agent.hp = 800;
            engine.agents = [agent];

            const view1 = selectAgentView(engine, 'agent_mut_1');

            // Mutate HP
            agent.hp = 750;
            const view2 = selectAgentView(engine, 'agent_mut_1');

            expect(view1).not.toBeNull();
            expect(view2).not.toBeNull();
            expect(view1).not.toBe(view2); // Reference updated
            expect(view2!.hp).toBe(750);
        });

        it('returns null for non-existent or null agentId', () => {
            expect(selectAgentView(engine, null)).toBeNull();
            expect(selectAgentView(engine, 'non_existent')).toBeNull();
        });
    });

    describe('selectLogView', () => {
        it('returns stable log view until a new log is pushed', () => {
            const view1 = selectLogView(engine);
            const view2 = selectLogView(engine);
            expect(view1).toBe(view2);

            engine.log(null, 'SYSTEM', '測試日誌', null, '詳細資訊');
            const view3 = selectLogView(engine);
            expect(view3).not.toBe(view1);
            expect(view3.totalCount).toBe(view1.totalCount + 1);
        });

        it('still publishes a new log view once the log is full and the oldest entry drops out', () => {
            for (let i = 0; i < BATTLE_RULES.MAX_LOGS; i++) engine.log(null, 'SYSTEM', '測試日誌', null, '');
            const full = selectLogView(engine);
            engine.log(null, 'SYSTEM', '測試日誌', null, '最新一筆');
            const next = selectLogView(engine);
            expect(next.totalCount).toBe(BATTLE_RULES.MAX_LOGS);
            expect(next).not.toBe(full);
            expect(next.logs[next.totalCount - 1].detail).toBe('最新一筆');
        });
    });

    describe('EngineViewTicker lifecycle', () => {
        it('starts running when first subscriber joins and stops when all leave', () => {
            const ticker = new EngineViewTicker();
            expect(ticker.isRunning).toBe(false);
            expect(ticker.activeSubscriberCount).toBe(0);

            let tickCalls1 = 0;
            const unsub1 = ticker.subscribe(() => {
                tickCalls1++;
            });

            expect(ticker.isRunning).toBe(true);
            expect(ticker.activeSubscriberCount).toBe(1);

            let tickCalls2 = 0;
            const unsub2 = ticker.subscribe(() => {
                tickCalls2++;
            });
            expect(ticker.activeSubscriberCount).toBe(2);

            // Manual tick test
            ticker.tick();
            expect(tickCalls1).toBe(1);
            expect(tickCalls2).toBe(1);

            // First unsubscribes, ticker still running
            unsub1();
            expect(ticker.activeSubscriberCount).toBe(1);
            expect(ticker.isRunning).toBe(true);

            // Second unsubscribes, ticker stops immediately
            unsub2();
            expect(ticker.activeSubscriberCount).toBe(0);
            expect(ticker.isRunning).toBe(false);
        });
    });

    describe('per-engine cache isolation', () => {
        it('per-engine cache isolation for selectAgentView', () => {
            const engine1 = new GameEngine({ audio: false });
            const engine2 = new GameEngine({ audio: false });
            const agent1 = new Agent('shared_agent', Team.BLUE, 0, 0, engine1.mapConfig);
            agent1.hp = 100;
            const agent2 = new Agent('shared_agent', Team.RED, 2, 2, engine2.mapConfig);
            agent2.hp = 200;

            engine1.agents = [agent1];
            engine2.agents = [agent2];

            const av1 = selectAgentView(engine1, 'shared_agent');
            const av2 = selectAgentView(engine2, 'shared_agent');

            expect(av1?.hp).toBe(100);
            expect(av2?.hp).toBe(200);
            expect(av1).not.toBe(av2);

            const av1Repeat = selectAgentView(engine1, 'shared_agent');
            expect(av1Repeat).toBe(av1);
        });
    });
});
