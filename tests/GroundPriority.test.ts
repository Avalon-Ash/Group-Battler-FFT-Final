import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroundFlag as F, groundPriority, topGround } from '../engine/renderers/grid/GroundPriority';
import { Agent } from '../engine/core/Agent';
import { Team, type Skill, type SpatialHazard } from '../types';
import { getFactionSkin } from '../data/units/factionSkin';
import { GameEngine } from '../engine/game';
import { GridRenderStrategy } from '../engine/renderers/grid/GridRenderStrategy';
import { GridCache } from '../engine/renderers/grid/GridCache';
import { RenderList, RenderOpType } from '../engine/renderers/RenderList';
import { HazardEmitter } from '../engine/renderers/bridge/HazardEmit';
import { BridgeFrame } from '../engine/renderers/bridge/BridgeFrame';
import { HazardPainter } from '../engine/renderers/grid/painters/HazardPainter';

const config = { w: 12, h: 8, offsetX: 0, offsetY: 0, layout: 'FLAT' as const };
const skill: Skill = { id: 'test', name: 'test', role: 'MAGE' as Skill['role'], tag: 'ACTIVE', range: 5, cast: 2, cd: 1, cost: 0, gain: 0, type: 'AOE', aoeRadius: 1, power: 1, color: '#ffffff' };

/** 零件烘焙只要畫得下去，內容不重要 */
function stubCanvas(): void {
    const ctx: object = new Proxy({}, { get: () => () => ({ addColorStop: () => {}, data: new Uint8ClampedArray(4 * 512 * 512) }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
}

describe('ground fill priority', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('keeps exactly one kind per cell, in the approved order, for every combination', () => {
        const order = [F.LastStand, F.Warning, F.Cast, F.Hazard, F.Status, F.Light];
        for (let flags = 0; flags < 64; flags++) {
            expect(topGround(flags), `flags=${flags}`).toBe(order.find(k => flags & k) ?? 0);
        }
    });
    it('a covered cell draws no hazard base but keeps the standing flames', () => {
        stubCanvas();
        const tile = new Agent('a', Team.BLUE, 0, 0, config);
        const hazard = { type: 'FIRE', duration: 10 } as SpatialHazard;
        const count = (flags: number, isBase = true) => {
            groundPriority.begin([tile]);
            groundPriority.mark(0, 0, flags);
            const seen = { liquid: 0, ground: 0, standing: 0 };
            HazardPainter.layout({ liquid: () => { seen.liquid++; }, part: (_s, _x, _y, o) => { if (o.ground) seen.ground++; else seen.standing++; } },
                0, 0, hazard, 0, 0, 0, 'FLAT', isBase);
            return seen;
        };
        const alone = count(F.Hazard);
        expect(alone.liquid).toBe(1);
        expect(alone.ground).toBeGreaterThan(0);
        const bare = { liquid: 0, ground: 0, standing: alone.standing };
        expect(alone.standing).toBeGreaterThan(0);
        expect(count(F.Hazard | F.Cast)).toEqual(bare);
        expect(count(F.Hazard, false)).toEqual(bare);
        // 底讓出去，照亮旁邊的光還在
        const lit = (flags: number) => {
            groundPriority.begin([tile]);
            groundPriority.mark(0, 0, flags);
            const add = vi.fn();
            const emitter = new HazardEmitter();
            emitter.begin(new BridgeFrame(), 0, 0, { add });
            HazardPainter.layout(emitter, 0, 0, hazard, 0, 0, 0, 'FLAT', true);
            return add.mock.calls;
        };
        expect(lit(F.Hazard).length).toBeGreaterThan(0);
        expect(lit(F.Hazard | F.Cast)).toEqual(lit(F.Hazard));
    });
    it('keeps faction colors per cell, first caster wins, and clears stale cells', () => {
        const blue = new Agent('b', Team.BLUE, 0, 0, config);
        const red = new Agent('r', Team.RED, 1, 0, config);
        const tiles = [blue, red];
        groundPriority.begin(tiles);
        groundPriority.addCast(0, 0, blue, false);
        groundPriority.addCast(0, 0, red, true);
        groundPriority.addCast(1, 0, red, true);
        expect(groundPriority.castColorAt(0, 0)).toBe(getFactionSkin(Team.BLUE).fallbackBodyColor);
        expect(groundPriority.castColorAt(1, 0)).toBe(getFactionSkin(Team.RED).fallbackBodyColor);
        expect([groundPriority.castFilledAt(0, 0), groundPriority.castFilledAt(1, 0)]).toEqual([false, true]);
        groundPriority.begin([red]);
        expect(groundPriority.flagsAt(0, 0)).toBe(0);
        expect(groundPriority.castColorAt(1, 0)).toBeUndefined();
    });
    it('marks every kind on the real cell and fills a telegraph as the cast progresses', () => {
        const engine = new GameEngine({ audio: false });
        const cache = new GridCache();
        cache.ensure(engine);
        const tile = cache.tileList[0];
        const a = new Agent('caster', Team.RED, tile.q, tile.r, engine.mapConfig);
        a.skills = [skill]; a.castingSkillIdx = 0;
        a.currentTelegraph = [{ q: tile.q, r: tile.r }];
        a.targetHex = { q: tile.q + 1, r: tile.r };
        a.view.visualStatus = 'FROZEN';
        engine.agents = [a];
        engine.map.warningTiles.add(tile.key);
        const fire: SpatialHazard = { id: 'fire', type: 'FIRE', cells: [tile], duration: 10, sourceId: a.id, team: a.team, side: a.side, color: skill.color, power: 0, tickInterval: 1, lastTickTime: 0 };
        engine.state.spatialHazards = [{ ...fire, id: 'old', duration: 2 }, fire, { ...fire, id: 'poison', type: 'POISON', duration: 5 }];
        const strategy = new GridRenderStrategy();
        const list = new RenderList();
        strategy.submit(cache, list, engine, null, 0, 'IDLE', 0);
        expect(groundPriority.flagsAt(tile.q, tile.r)).toBe(F.Warning | F.Cast | F.Hazard | F.Status);
        expect(groundPriority.castColorAt(tile.q, tile.r)).toBe(getFactionSkin(Team.RED).fallbackBodyColor);
        // 同一種危害只留一份（剩最久的），不同種各畫各的，只有一個當底
        const hazards = list.ops.slice(0, list.count).filter(op => op.type === RenderOpType.HAZARD && op.tq === tile.q && op.tr === tile.r);
        expect(hazards.map(op => [op.oHazard?.id, op.oHazardBase])).toEqual([['fire', true], ['poison', false]]);
        // 中心在隔壁一格：剛開始詠唱只有框，進度到了才填滿
        for (const [left, filled] of [[skill.cast, false], [0, true]] as const) {
            a.castTimer = left;
            list.reset();
            strategy.submit(cache, list, engine, null, 0, 'IDLE', 0);
            expect(groundPriority.castFilledAt(tile.q, tile.r), `castTimer=${left}`).toBe(filled);
        }
    });
});
