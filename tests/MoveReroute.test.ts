import { describe, it, expect } from 'vitest';
import { HexUtils } from '../engine/utils';
import { querySpawnableHexes } from '../engine/systems/ui/editorQueries';
import { buildBattle, runTicks, emit } from './contracts/simState';

/** 走到半格時改下別的移動指令：從現在的位置接著走，不瞬移（2026-12-16 量到修前一個 tick 跳 52 px，正常一步約 1.4 px）。 */
describe('走路中換路', () => {
    it('每個 tick 的位移不超過正常一步，而且最後到得了新目的地', () => {
        let turns = 0;
        let arrived = 0;
        for (let seed = 1; seed <= 12; seed++) {
            const e = buildBattle('TEAMS', seed);
            emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
            const hero = e.agents[0];
            emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
            emit(e, { type: 'START_GAME', seed });
            runTicks(e, 1);
            const free = () => querySpawnableHexes(e).filter((c) => !e.agents.some((a) => a.hp > 0 && a.q === c.q && a.r === c.r));
            const step = () => {
                const { px, py } = hero;
                runTicks(e, 1);
                return Math.hypot(hero.px - px, hero.py - py);
            };
            const first = free().find((c) => { const d = HexUtils.dist(c, hero); return d >= 4 && d <= 6; });
            if (!first) continue;
            emit(e, { type: 'ORDER_MOVE', agentId: hero.id, q: first.q, r: first.r });
            let normal = 0;
            for (let i = 0; i < 60 && !(hero.isMoving && hero.moveProgress > 0.5); i++) normal = Math.max(normal, step());
            const back = free()
                .filter((c) => { const d = HexUtils.dist(c, hero); return d >= 1 && d <= 2; })
                .sort((a, b) => HexUtils.dist(b, first) - HexUtils.dist(a, first))[0];
            if (!hero.isMoving || !back) continue;
            turns++;
            emit(e, { type: 'ORDER_MOVE', agentId: hero.id, q: back.q, r: back.r });
            // 六個方向的步長在畫面上不同（等距壓扁），容許到正常一步的兩倍
            for (let i = 0; i < 5 && hero.castingSkillIdx === -1; i++) expect(step()).toBeLessThanOrEqual(normal * 2);
            for (let i = 0; i < 300 && hero.order !== null && hero.hp > 0; i++) runTicks(e, 1);
            if (hero.q === back.q && hero.r === back.r) arrived++;
        }
        expect(turns).toBeGreaterThan(5);
        // 途中被定身、變羊的局到不了，所以只要求多數到
        expect(arrived).toBeGreaterThan(turns / 2);
    });
});
