import { CAMERA_USER, CAMERA_USER_DEFAULTS, CAMERA_USER_STORAGE_KEY } from '../constants';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameEngine } from '../engine/game';
import { Role, Team } from '../types';
import { UI_SETTINGS } from '../constants';
import { Agent } from '../engine/core/Agent';
import { querySpawnableHexes, queryHasObstacle, factionRoleIndex } from '../engine/systems/ui/editorQueries';
import { selectBattleSetupView } from '../engine/systems/ui/selectors';
import { HexUtils } from '../engine/utils';

describe('UICommandSystem', () => {
    let engine: GameEngine;

    beforeEach(() => {
        engine = new GameEngine({ audio: false });
    });

    describe('SET_CAMERA_USER', () => {
        it('starts from the CAMERA_USER defaults and changes only the fields given', () => {
            const { user } = engine.director;
            for (const key of Object.keys(CAMERA_USER) as (keyof typeof CAMERA_USER)[]) expect(user[key]).toBe(CAMERA_USER[key].default);
            engine.bus.emit('UI_COMMAND', { type: 'SET_CAMERA_USER', auto: false, closeness: 1.2 });
            expect(user).toEqual({ auto: false, closeness: 1.2, follow: CAMERA_USER.follow.default, shake: CAMERA_USER.shake.default });
        });

        it('clamps to the declared range and ignores values that are not numbers', () => {
            const { user } = engine.director;
            for (const key of ['closeness', 'follow', 'shake'] as const) {
                engine.bus.emit('UI_COMMAND', { type: 'SET_CAMERA_USER', [key]: 999 });
                expect(user[key]).toBe(CAMERA_USER[key].max);
                engine.bus.emit('UI_COMMAND', { type: 'SET_CAMERA_USER', [key]: -999 });
                expect(user[key]).toBe(CAMERA_USER[key].min);
                engine.bus.emit('UI_COMMAND', { type: 'SET_CAMERA_USER', [key]: NaN });
                expect(user[key]).toBe(CAMERA_USER[key].min);
            }
        });
    });

    describe('使用者鏡頭參數的存檔', () => {
        const store = new Map<string, string>();
        const open = () => new GameEngine({ audio: false }).director.user;
        beforeEach(() => {
            store.clear();
            vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
        });
        afterEach(() => vi.unstubAllGlobals());

        it('下次開啟時還在；存壞的、超出範圍的不會帶進來', () => {
            const first = new GameEngine({ audio: false });
            first.bus.emit('UI_COMMAND', { type: 'SET_CAMERA_USER', closeness: 1.3, auto: false });
            expect(open()).toEqual({ ...CAMERA_USER_DEFAULTS, closeness: 1.3, auto: false });
            store.set(CAMERA_USER_STORAGE_KEY, '{"closeness":99,"follow":"fast"}');
            expect(open()).toEqual({ ...CAMERA_USER_DEFAULTS, closeness: CAMERA_USER.closeness.max });
            store.set(CAMERA_USER_STORAGE_KEY, 'not json');
            expect(open()).toEqual(CAMERA_USER_DEFAULTS);
        });
    });

    describe('SET_ZONE_CONFIG', () => {
        it('updates valid zone configuration', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'SET_ZONE_CONFIG',
                config: {
                    enabled: false,
                    initialRadius: 8,
                    shrinkInterval: 15,
                    minRadius: 2,
                },
            });
            expect(engine.zoneConfig.enabled).toBe(false);
            expect(engine.zoneConfig.initialRadius).toBe(8);
            expect(engine.zoneConfig.shrinkInterval).toBe(15);
            expect(engine.zoneConfig.minRadius).toBe(2);
        });

        it('clamps out-of-range zone parameters', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'SET_ZONE_CONFIG',
                config: {
                    initialRadius: 999, // clamp to UI_SETTINGS.ZONE_INITIAL_RADIUS.max
                    shrinkInterval: 0,   // clamp to 1
                    minRadius: -5,       // clamp to 0
                },
            });
            expect(engine.zoneConfig.initialRadius).toBe(UI_SETTINGS.ZONE_INITIAL_RADIUS.max);
            expect(engine.zoneConfig.shrinkInterval).toBe(1);
            expect(engine.zoneConfig.minRadius).toBe(0);
        });
    });

    describe('SET_BATTLE_SETUP / APPLY_BATTLE_SETUP', () => {
        it('clamps to the pool: factions x units never exceed min(spawnable hexes - 1, BATTLE_MAX_UNITS)', () => {
            const pool = Math.min(querySpawnableHexes(engine).length - 1, UI_SETTINGS.BATTLE_MAX_UNITS);
            expect(pool).toBeGreaterThan(UI_SETTINGS.BATTLE_FACTIONS.min);

            engine.bus.emit('UI_COMMAND', { type: 'SET_BATTLE_SETUP', setup: { factions: 999, unitsPerFaction: 0 } });
            expect(engine.battleSetup).toEqual({ factions: pool, unitsPerFaction: UI_SETTINGS.BATTLE_UNITS_PER_FACTION.min });

            engine.bus.emit('UI_COMMAND', { type: 'SET_BATTLE_SETUP', setup: { factions: 4, unitsPerFaction: 999 } });
            expect(engine.battleSetup).toEqual({ factions: 4, unitsPerFaction: Math.floor(pool / 4) });
        });

        it('factionRoleIndex: small factions share one role cycle, full factions restart per faction', () => {
            const royale = Array.from({ length: 10 }, (_, side) => factionRoleIndex(side, 0, 1, 5));
            expect(royale).toEqual([0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
            const teams = [0, 1].map((side) => Array.from({ length: 5 }, (_, i) => factionRoleIndex(side, i, 5, 5)));
            expect(teams).toEqual([[0, 1, 2, 3, 4], [0, 1, 2, 3, 4]]);
            const threes = Array.from({ length: 3 }, (_, i) => factionRoleIndex(1, i, 3, 5));
            expect(threes).toEqual([3, 4, 0]);
        });

        it('spawnable hexes exclude obstacles and the outer ring', () => {
            const hexes = querySpawnableHexes(engine);
            const radius = Math.floor(Math.max(engine.mapConfig.w, engine.mapConfig.h) / 2) + 1;
            expect(hexes.length).toBeGreaterThan(0);
            for (const h of hexes) {
                expect(engine.mapKeys.has(`${h.q},${h.r}`)).toBe(true);
                expect(queryHasObstacle(engine, h.q, h.r)).toBe(false);
                expect(HexUtils.dist({ q: 0, r: 0 }, h)).toBeLessThan(radius);
            }
        });

        it('selectBattleSetupView exposes the pool and the dynamic slider maxima', () => {
            const pool = Math.min(querySpawnableHexes(engine).length - 1, UI_SETTINGS.BATTLE_MAX_UNITS);
            engine.bus.emit('UI_COMMAND', { type: 'SET_BATTLE_SETUP', setup: { factions: 3, unitsPerFaction: 2 } });
            expect(selectBattleSetupView(engine)).toEqual({
                factions: 3,
                unitsPerFaction: 2,
                pool,
                maxFactions: pool,
                maxUnitsPerFaction: Math.floor(pool / 3),
            });
        });

        it('only changes the stored setup; APPLY emits it for the app to respawn', () => {
            const applied: unknown[] = [];
            engine.bus.on('BATTLE_SETUP_APPLY', (setup) => applied.push(setup));
            engine.bus.emit('UI_COMMAND', { type: 'SET_BATTLE_SETUP', setup: { factions: 3, unitsPerFaction: 2 } });
            expect(applied).toEqual([]);
            engine.bus.emit('UI_COMMAND', { type: 'APPLY_BATTLE_SETUP' });
            expect(applied).toEqual([{ factions: 3, unitsPerFaction: 2 }]);
        });
    });

    describe('SET_AGENT_SKILL', () => {
        it('sets a skill slot by id, clears with null, ignores unknown ids and bad slots', () => {
            const a = new Agent('agent_skill_1', Team.BLUE, 0, 0, engine.mapConfig);
            a.skillIds = ['x', 'y', 'z'];
            engine.agents = [a];
            const known = engine.skillDB[0].id;
            engine.bus.emit('UI_COMMAND', { type: 'SET_AGENT_SKILL', agentId: a.id, slot: 1, skillId: known });
            expect(a.skillIds[1]).toBe(known);
            engine.bus.emit('UI_COMMAND', { type: 'SET_AGENT_SKILL', agentId: a.id, slot: 1, skillId: null });
            expect(a.skillIds[1]).toBeNull();
            engine.bus.emit('UI_COMMAND', { type: 'SET_AGENT_SKILL', agentId: a.id, slot: 0, skillId: 'NOT_A_SKILL' });
            expect(a.skillIds[0]).toBe('x');
            engine.bus.emit('UI_COMMAND', { type: 'SET_AGENT_SKILL', agentId: a.id, slot: 7, skillId: known });
            expect(a.skillIds.length).toBe(3);
        });
    });

    describe('EDIT_AGENT', () => {
        let testAgent: Agent;

        beforeEach(() => {
            testAgent = new Agent('agent_test_1', Team.BLUE, 0, 0, engine.mapConfig);
            testAgent.role = Role.WARRIOR;
            testAgent.maxHp = 1000;
            testAgent.hp = 800;
            testAgent.maxMp = 100;
            testAgent.mp = 50;
            engine.agents = [testAgent];
        });

        it('edits role, hp, maxHp, maxMp', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'EDIT_AGENT',
                agentId: 'agent_test_1',
                role: Role.MAGE,
                maxHp: 1200,
                hp: 1100,
                maxMp: 200,
            });

            expect(testAgent.role).toBe(Role.MAGE);
            expect(testAgent.maxHp).toBe(1200);
            expect(testAgent.hp).toBe(1100);
            expect(testAgent.maxMp).toBe(200);
        });

        it('clamps hp to maxHp when maxHp is lowered or hp is over maxHp', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'EDIT_AGENT',
                agentId: 'agent_test_1',
                maxHp: 500,
            });
            expect(testAgent.maxHp).toBe(500);
            expect(testAgent.hp).toBe(500);

            engine.bus.emit('UI_COMMAND', {
                type: 'EDIT_AGENT',
                agentId: 'agent_test_1',
                hp: 9999,
            });
            expect(testAgent.hp).toBe(500);

            engine.bus.emit('UI_COMMAND', {
                type: 'EDIT_AGENT',
                agentId: 'agent_test_1',
                hp: -50,
            });
            expect(testAgent.hp).toBe(0);
        });

        it('safely handles non-existent agentId', () => {
            expect(() => {
                engine.bus.emit('UI_COMMAND', {
                    type: 'EDIT_AGENT',
                    agentId: 'non_existent_id',
                    role: Role.TANK,
                });
            }).not.toThrow();
        });
    });

    describe('REBUILD_AGENT_AI', () => {
        it('rebuilds agent behavior tree and emits AGENT_RESET', () => {
            const agent = new Agent('agent_ai_test', Team.RED, 1, 1, engine.mapConfig);
            agent.role = Role.RANGER;
            engine.agents = [agent];

            let resetAgentId: string | null = null;
            engine.bus.on('AGENT_RESET', (data) => {
                resetAgentId = data.agentId;
            });

            engine.bus.emit('UI_COMMAND', {
                type: 'REBUILD_AGENT_AI',
                agentId: 'agent_ai_test',
            });

            expect(agent.bt).toBeDefined();
            expect(resetAgentId).toBe('agent_ai_test');
        });
    });

    describe('RESET_GAME, SET_TIME_SCALE', () => {
        it('emits GAME_RESET event on RESET_GAME', () => {
            let resetTriggered = false;
            engine.bus.on('GAME_RESET', () => {
                resetTriggered = true;
            });

            engine.bus.emit('UI_COMMAND', { type: 'RESET_GAME' });
            expect(resetTriggered).toBe(true);
        });

        it('clamps and updates timeScale', () => {
            engine.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 2.5 });
            expect(engine.state.time.targetTimeScale).toBe(2.5);

            engine.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 99 });
            expect(engine.state.time.targetTimeScale).toBe(UI_SETTINGS.TIME_SCALE.max);

            engine.bus.emit('UI_COMMAND', { type: 'SET_TIME_SCALE', timeScale: 0.01 });
            expect(engine.state.time.targetTimeScale).toBe(UI_SETTINGS.TIME_SCALE.min);
        });
    });

    describe('PLACE_AGENT and REMOVE_AGENT_AT', () => {
        it('places agent on valid empty hex and configures stats/role', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 0,
                r: 0,
                hp: 850,
                role: Role.MAGE,
            });

            const agent = engine.getAgentAt(0, 0);
            expect(agent).toBeDefined();
            expect(agent?.team).toBe(Team.BLUE);
            expect(agent?.role).toBe(Role.MAGE);
            expect(agent?.hp).toBe(850);
            expect(agent?.maxHp).toBe(850);
            expect(agent?.initialState.role).toBe(Role.MAGE);
            expect(agent?.initialState.maxHp).toBe(850);
        });

        it('ignores placement if hex is out of bounds or occupied', () => {
            // Already has agent at (0, 0)
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 0,
                r: 0,
            });
            const firstAgent = engine.getAgentAt(0, 0);
            expect(firstAgent).toBeDefined();

            // Attempt to place second agent on same hex
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.RED,
                q: 0,
                r: 0,
            });
            expect(engine.getAgentAt(0, 0)?.id).toBe(firstAgent?.id);

            // Attempt to place on out of bounds hex
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 999,
                r: 999,
            });
            expect(engine.agents.length).toBe(1);

            // Attempt to place on non-finite coordinates
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: NaN,
                r: 0,
            });
            expect(engine.agents.length).toBe(1);
        });

        it('ignores placement on hex with obstacle', () => {
            engine.map.setObstacle(1, 0, 'WALL');
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 1,
                r: 0,
            });
            expect(engine.getAgentAt(1, 0)).toBeUndefined();
        });

        it('removes agent at specified hex', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.RED,
                q: 0,
                r: 0,
            });
            expect(engine.getAgentAt(0, 0)).toBeDefined();

            engine.bus.emit('UI_COMMAND', {
                type: 'REMOVE_AGENT_AT',
                q: 0,
                r: 0,
            });
            expect(engine.getAgentAt(0, 0)).toBeUndefined();
        });

        it('safely handles REMOVE_AGENT_AT on empty or invalid hex', () => {
            expect(() => {
                engine.bus.emit('UI_COMMAND', { type: 'REMOVE_AGENT_AT', q: 0, r: 0 });
                engine.bus.emit('UI_COMMAND', { type: 'REMOVE_AGENT_AT', q: 999, r: 999 });
                engine.bus.emit('UI_COMMAND', { type: 'REMOVE_AGENT_AT', q: NaN, r: 0 });
            }).not.toThrow();
        });
    });

    describe('SET_OBSTACLE and REMOVE_OBSTACLE', () => {
        it('sets and removes obstacles on valid hexes', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'SET_OBSTACLE',
                q: 1,
                r: 0,
                obstacleType: 'PILLAR',
            });
            expect(engine.hasObstacle(1, 0)).toBe(true);
            expect(engine.map.obstacles.get('1,0')).toBe('PILLAR');

            engine.bus.emit('UI_COMMAND', {
                type: 'REMOVE_OBSTACLE',
                q: 1,
                r: 0,
            });
            expect(engine.hasObstacle(1, 0)).toBe(false);
        });

        it('does not place obstacle on a hex occupied by an agent', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 0,
                r: 0,
            });
            expect(engine.getAgentAt(0, 0)).toBeDefined();

            engine.bus.emit('UI_COMMAND', {
                type: 'SET_OBSTACLE',
                q: 0,
                r: 0,
                obstacleType: 'WALL',
            });
            expect(engine.hasObstacle(0, 0)).toBe(false);
        });

        it('safely handles SET_OBSTACLE/REMOVE_OBSTACLE on invalid hexes', () => {
            expect(() => {
                engine.bus.emit('UI_COMMAND', { type: 'SET_OBSTACLE', q: 999, r: 999 });
                engine.bus.emit('UI_COMMAND', { type: 'REMOVE_OBSTACLE', q: 999, r: 999 });
                engine.bus.emit('UI_COMMAND', { type: 'SET_OBSTACLE', q: NaN, r: 0 });
            }).not.toThrow();
        });
    });

    describe('MOVE_AGENT', () => {
        it('moves agent to valid empty hex and updates coordinates and pixels', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 0,
                r: 0,
            });
            const agent = engine.getAgentAt(0, 0)!;
            expect(agent).toBeDefined();

            // Simulate drag preview having changed px/py and dragOverQ/R
            agent.px = 999;
            agent.py = 999;
            agent.dragOverQ = 1;
            agent.dragOverR = 0;

            engine.bus.emit('UI_COMMAND', {
                type: 'MOVE_AGENT',
                agentId: agent.id,
                q: 1,
                r: 0,
            });

            expect(agent.q).toBe(1);
            expect(agent.r).toBe(0);
            expect(agent.dragOverQ).toBeNull();
            expect(agent.dragOverR).toBeNull();
            expect(engine.getAgentAt(1, 0)?.id).toBe(agent.id);
            expect(engine.getAgentAt(0, 0)).toBeUndefined();
        });

        it('restores preview coordinates to original hex when move target is invalid or blocked', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 0,
                r: 0,
            });
            const agent = engine.getAgentAt(0, 0)!;
            const originalPx = agent.px;
            const originalPy = agent.py;

            // Target has obstacle
            engine.map.setObstacle(1, 0, 'WALL');

            // Simulate drag preview
            agent.px = 555;
            agent.py = 666;
            agent.dragOverQ = 1;
            agent.dragOverR = 0;

            engine.bus.emit('UI_COMMAND', {
                type: 'MOVE_AGENT',
                agentId: agent.id,
                q: 1,
                r: 0,
            });

            // Must NOT have moved, and preview MUST be restored to original px/py
            expect(agent.q).toBe(0);
            expect(agent.r).toBe(0);
            expect(agent.px).toBe(originalPx);
            expect(agent.py).toBe(originalPy);
            expect(agent.dragOverQ).toBeNull();
            expect(agent.dragOverR).toBeNull();

            // Try out of bounds target
            agent.px = 888;
            agent.py = 999;
            engine.bus.emit('UI_COMMAND', {
                type: 'MOVE_AGENT',
                agentId: agent.id,
                q: 999,
                r: 999,
            });
            expect(agent.q).toBe(0);
            expect(agent.r).toBe(0);
            expect(agent.px).toBe(originalPx);
            expect(agent.py).toBe(originalPy);
            expect(agent.dragOverQ).toBeNull();
            expect(agent.dragOverR).toBeNull();
        });

        it('safely ignores unknown agentId', () => {
            expect(() => {
                engine.bus.emit('UI_COMMAND', {
                    type: 'MOVE_AGENT',
                    agentId: 'non_existent_agent',
                    q: 0,
                    r: 0,
                });
            }).not.toThrow();
        });
    });

    describe('START_GAME, STOP_GAME, CLEAR_BOARD, RANDOMIZE_MAP', () => {
        it('starts and stops game execution', () => {
            expect(engine.isRunning).toBe(false);

            engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
            expect(engine.isRunning).toBe(true);

            engine.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
            expect(engine.isRunning).toBe(false);
        });

        it('clears the board via CLEAR_BOARD', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'PLACE_AGENT',
                team: Team.BLUE,
                q: 0,
                r: 0,
            });
            engine.map.setObstacle(1, 0, 'WALL');
            expect(engine.agents.length).toBe(1);
            expect(engine.hasObstacle(1, 0)).toBe(true);

            engine.bus.emit('UI_COMMAND', { type: 'CLEAR_BOARD' });
            expect(engine.agents.length).toBe(0);
            expect(engine.hasObstacle(1, 0)).toBe(false);
        });

        it('randomizes map with bounded width, height, and layout', () => {
            engine.bus.emit('UI_COMMAND', {
                type: 'RANDOMIZE_MAP',
                w: 999, // Should clamp to UI_SETTINGS.MAP_WIDTH.max
                h: -10, // Should clamp to UI_SETTINGS.MAP_HEIGHT.min
                layout: 'POINTY',
            });

            expect(engine.mapConfig.w).toBe(UI_SETTINGS.MAP_WIDTH.max);
            expect(engine.mapConfig.h).toBe(UI_SETTINGS.MAP_HEIGHT.min);
            expect(engine.mapConfig.layout).toBe('POINTY');
        });
    });

    describe('Unknown and Malformed Commands', () => {
        it('ignores unknown or malformed commands without throwing', () => {
            expect(() => {
                engine.bus.emit('UI_COMMAND', { type: 'UNKNOWN_CMD' } as unknown as import('../types').UICommand);
                engine.bus.emit('UI_COMMAND', null as unknown as import('../types').UICommand);
                engine.bus.emit('UI_COMMAND', undefined as unknown as import('../types').UICommand);
            }).not.toThrow();
        });
    });
});
