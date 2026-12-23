import { describe, it, expect, beforeEach } from 'vitest';
import { GameEngine } from '../engine/game';
import { Team, Role, BodyTypeId } from '../types';
import { Agent } from '../engine/core/Agent';
import { resetAgent, saveAgentState } from '../engine/core/AgentLifecycle';
import { pickBodyType, resolveBodyType, BODY_TYPE_PROFILE, BODY_TYPE_SPAWN } from '../data/units/appearance/bodyTypes';

describe('Task A2e: BodyType Generation & Editor Integration', () => {
    describe('pickBodyType pure function determinism and distribution', () => {
        it('produces identical output for identical agentId and matchSalt', () => {
            const id = 'BLU-0042';
            const salt = 123456789;
            const res1 = pickBodyType(id, salt);
            const res2 = pickBodyType(id, salt);
            expect(res1).toBe(res2);
        });

        it('never selects disabled body types or body types with 0 weight', () => {
            const customProfiles = {
                MALE: { enabled: true, fallback: null },
                FEMALE: { enabled: false, fallback: 'MALE' }
            } as Record<BodyTypeId, { enabled: boolean; fallback: BodyTypeId | null }>;

            const customWeights = {
                MALE: 1,
                FEMALE: 100 // high weight, but disabled
            } as Record<BodyTypeId, number>;

            for (let i = 0; i < 100; i++) {
                const res = pickBodyType(`BLU-${i}`, 42, customProfiles, customWeights);
                expect(res).toBe('MALE');
            }
        });

        it('distributes between 40% and 60% for 1000 sequential IDs when 2 body types are enabled with equal weight', () => {
            const dualProfiles = {
                MALE: { enabled: true, fallback: null },
                FEMALE: { enabled: true, fallback: null }
            } as Record<BodyTypeId, { enabled: boolean; fallback: BodyTypeId | null }>;

            const equalWeights = {
                MALE: 1,
                FEMALE: 1
            } as Record<BodyTypeId, number>;

            let maleCount = 0;
            const total = 1000;
            const salt = 987654321;

            for (let i = 1; i <= total; i++) {
                const id = `ENT-${i.toString().padStart(4, '0')}`;
                const chosen = pickBodyType(id, salt, dualProfiles, equalWeights);
                if (chosen === 'MALE') maleCount++;
            }

            const pct = (maleCount / total) * 100;
            expect(pct).toBeGreaterThanOrEqual(40);
            expect(pct).toBeLessThanOrEqual(60);
        });

        it('resolveBodyType falls back to MALE when given disabled or undefined body type', () => {
            expect(resolveBodyType(null)).toBe('MALE');
            expect(resolveBodyType(undefined)).toBe('MALE');
            expect(resolveBodyType({ bodyType: undefined })).toBe('MALE');
            // Production enables FEMALE; an explicitly disabled profile still falls back.
            expect(resolveBodyType({ bodyType: 'FEMALE' })).toBe('FEMALE');
            expect(resolveBodyType({ bodyType: 'FEMALE' }, { ...BODY_TYPE_PROFILE, FEMALE: { ...BODY_TYPE_PROFILE.FEMALE, enabled: false } })).toBe('MALE');
        });
    });

    describe('BODY_TYPE_PROFILE and the fallback chain', () => {
        it('enables both bodies with MALE fallback and an even spawn split', () => {
            expect(BODY_TYPE_PROFILE.MALE.enabled).toBe(true);
            expect(BODY_TYPE_PROFILE.MALE.fallback).toBeNull();
            expect(BODY_TYPE_PROFILE.FEMALE.enabled).toBe(true);
            expect(BODY_TYPE_PROFILE.FEMALE.fallback).toBe('MALE');
            expect(BODY_TYPE_SPAWN.weights).toEqual({ MALE: 50, FEMALE: 50 });
        });

        it('resolveBodyType breaks cyclical fallbacks safely', () => {
            const cyclicProfile = {
                MALE: { enabled: false, fallback: 'FEMALE' as const },
                FEMALE: { enabled: false, fallback: 'MALE' as const }
            };
            expect(resolveBodyType({ bodyType: 'MALE' }, cyclicProfile)).toBe('MALE');
        });

        it('saveAgentState and resetAgent preserve bodyType', () => {
            const config = { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' as const };
            const agent = new Agent('agent_001', Team.BLUE, 0, 0, config);
            expect(agent.bodyType).toBeUndefined();

            agent.bodyType = 'MALE';
            saveAgentState(agent);
            expect(agent.initialState.bodyType).toBe('MALE');

            agent.bodyType = 'FEMALE';
            resetAgent(agent, config);
            expect(agent.bodyType).toBe('MALE');
        });
    });

    describe('AgentManager and addAgent integration', () => {
        let engine: GameEngine;

        beforeEach(() => {
            engine = new GameEngine({ audio: false });
        });

        it('automatically assigns deterministic bodyType when spawned without override', () => {
            const agent = engine.agentManager.addAgent(engine, Team.BLUE, 0, 0);
            expect(agent).not.toBeNull();
            expect(agent!.bodyType).toBeDefined();
            expect(agent!.bodyType).toBe(pickBodyType(agent!.id, engine.agentManager.matchSalt));
        });

        it('respects bodyTypeOverride when explicitly specified in addAgent', () => {
            const agent = engine.agentManager.addAgent(engine, Team.RED, 1, 0, 800, Role.TANK, 'FEMALE');
            expect(agent).not.toBeNull();
            expect(agent!.bodyType).toBe('FEMALE');
        });
    });

    describe('UICommandSystem PLACE_AGENT and EDIT_AGENT with bodyType', () => {
        let engine: GameEngine;

        beforeEach(() => {
            engine = new GameEngine({ audio: false });
        });

        it('writes bodyType from PLACE_AGENT command to Agent and saves state', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: -2,
                r: 1,
                hp: 750,
                role: Role.WARRIOR,
                bodyType: 'FEMALE'
            });

            const agent = engine.getAgentAt(-2, 1);
            expect(agent).not.toBeNull();
            expect(agent!.role).toBe(Role.WARRIOR);
            expect(agent!.bodyType).toBe('FEMALE');

            // Verify persistence in reset
            agent!.bodyType = 'MALE';
            resetAgent(agent!, engine.mapConfig);
            expect(agent!.bodyType).toBe('FEMALE');
        });

        it('updates bodyType immediately on EDIT_AGENT command', () => {
            const agent = engine.agentManager.addAgent(engine, Team.BLUE, 0, 1, 600, Role.RANGER);
            expect(agent).not.toBeNull();
            const id = agent!.id;

            engine.bus.emit('UI_COMMAND', {
                type: 'EDIT_AGENT',
                agentId: id,
                bodyType: 'FEMALE'
            });

            expect(agent!.bodyType).toBe('FEMALE');
        });

        it('START_GAME derives agentManager.matchSalt from the match seed (契約 S2)', () => {
            engine.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team: Team.BLUE, q: 0, r: 0 });
            engine.bus.emit('UI_COMMAND', { type: 'START_GAME', seed: 98765 });
            expect(engine.agentManager.matchSalt).toBe(98765);
            // 重開不換鹽：下一個 START_GAME 才換
            engine.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
            engine.bus.emit('UI_COMMAND', { type: 'RESET_GAME' });
            expect(engine.agentManager.matchSalt).toBe(98765);
        });
    });
});
