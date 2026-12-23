// 清空戰場只拿掉單位：縮圈塌過、開戰後改過設定、技能、場景都一樣
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameEngine } from '../engine/game';
import { MatchFlowSystem } from '../engine/systems/match/MatchFlowSystem';
import { createRandomStream } from '../engine/math/rng';
import { clearUnits } from '../hooks/clearUnits';
import { SKILL_EDITABLE_FIELDS, readSkillField } from '../data/ui/skillEditor';
import { SCENE_DB } from '../data/scenes';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import type { Skill, UICommand } from '../types';

const STEP = 1 / 60;

describe('clearUnits', () => {
    let engine: GameEngine;
    const send = (cmd: UICommand) => engine.bus.emit('UI_COMMAND', cmd);
    const board = () => ({
        tiles: [...engine.map.heightMap].sort(),
        obstacles: [...engine.map.obstacles].sort(),
        scene: engine.currentScene.id,
        zone: { ...engine.zoneConfig },
        setup: { ...engine.battleSetup },
        skills: structuredClone(engine.skillDB),
    });
    /** 打到再塌一圈就暫停 */
    const collapse = () => {
        const size = engine.map.mapKeys.size;
        send({ type: 'START_GAME', seed: 7 });
        for (let i = 0; i < 600 && engine.map.mapKeys.size === size; i++) engine.tick(STEP);
        send({ type: 'STOP_GAME' });
        expect(engine.map.mapKeys.size).toBeLessThan(size);
    };

    beforeEach(() => {
        engine = new GameEngine({ audio: false });
        new MatchFlowSystem(engine, { nextSeed: () => 7 }).newBattlefield();
        send({ type: 'SET_ZONE_CONFIG', config: { enabled: true, shrinkInterval: 1 } });
    });
    afterEach(() => engine.destroy());

    it('塌過一圈：補回塌掉的格子與障礙物，開戰後手放的也留著', () => {
        const before = board();
        collapse();
        const spot = [...engine.map.mapKeys].map((k) => k.split(',').map(Number)).find(([q, r]) => !engine.hasObstacle(q, r) && !engine.getAgentAt(q, r))!;
        send({ type: 'SET_OBSTACLE', q: spot[0], r: spot[1], obstacleType: 'WALL' });
        clearUnits(engine);
        expect(engine.agents).toHaveLength(0);
        expect(board()).toEqual({ ...before, obstacles: [...before.obstacles, [spot.join(','), 'WALL']].sort() });
    });

    it('塌過之後改的玩法設定不退回開戰時', () => {
        collapse();
        send({ type: 'SET_ZONE_CONFIG', config: { enabled: false, initialRadius: 9, minRadius: 4, shrinkInterval: 21 } });
        send({ type: 'SET_BATTLE_SETUP', setup: { factions: 3, unitsPerFaction: 2 } });
        const { zone, setup } = board();
        clearUnits(engine);
        expect(board()).toMatchObject({ zone, setup });
    });

    it('塌過之後改的技能逐欄留著：隨機改 60 招，每招 1～12 欄', () => {
        const rand = createRandomStream(20261223);
        const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
        collapse();
        for (let i = 0; i < 60; i++) {
            const { id } = pick(engine.skillDB);
            // 欄位一半抽控制與效果（改一欄會重排整份的那幾個）
            for (let n = 1 + Math.floor(rand() * 12); n > 0; n--) {
                const field = pick(rand() < 0.5 ? SKILL_EDITABLE_FIELDS : SKILL_EDITABLE_FIELDS.filter((f) => /^(cc|effect|hazard)/.test(f)));
                send({ type: 'UPDATE_SKILL', skillId: id, field, value: readSkillField(pick(DEFAULT_SKILL_DB), field) as Skill['cd'] });
            }
        }
        const { skills } = board();
        expect(skills.filter((s, i) => JSON.stringify(s) !== JSON.stringify(DEFAULT_SKILL_DB[i])).length).toBeGreaterThan(30);
        clearUnits(engine);
        expect(board().skills).toEqual(skills);
    });

    it.each(['another scene', 'the same scene again'])('開戰後換過地圖（%s）：留現在的地圖，不跳回開戰時的', (which) => {
        collapse();
        const sceneId = which === 'another scene' ? SCENE_DB.find((s) => s.id !== engine.currentScene.id)!.id : engine.currentScene.id;
        send({ type: 'RANDOMIZE_MAP', sceneId, randomizeScene: false });
        collapse();
        const before = board();
        clearUnits(engine);
        expect(engine.agents).toHaveLength(0);
        expect(board()).toEqual(before);
    });
});
