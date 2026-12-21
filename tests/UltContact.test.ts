import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { VFX_FILMS } from '../data/vfx/parts/filmManifest';
import { VFXStateManager } from '../engine/presentation/vfx/state';
import { partEnvelope } from '../engine/presentation/vfx/renderers/painters/PartPainter';
import { CONTACT } from '../data/vfx/ult_contact';
import { GAME_LOOP_PARAM } from '../constants';
import { GameEngine, type Agent } from '../engine/game';
import { createGameEvent } from '../engine/events/GameEventPool';
import { hitOffsets } from '../engine/math/HitCadence';
import { random, resetRandomSource } from '../engine/math/rng';
import { SkillExecutor } from '../engine/systems/combat/SkillExecutor';
import { ultFeelStore } from '../engine/presentation/vfx/UltFeelStore';
import { outlineKindOf } from '../engine/renderers/units/UnitOutlinePass';
import { Team, type GameEvent, type Skill } from '../types';

const impact = ultFeelStore.contact;
const dt = 1 / GAME_LOOP_PARAM.SIM_HZ;
function skill(id: string) {
    const entry = DEFAULT_SKILL_DB.find(s => s.id === id);
    if (!entry) throw new Error(id);
    return entry;
}
const stormId = 'wb_u4';
const storm = skill(stormId);
const meteor = skill('mr_u1');

function arrange() {
    const engine = new GameEngine({ audio: false });
    engine.map.obstacles.clear();
    engine.map.obstaclesHash.clear();
    function spawn(team: Team, q: number, sk: Skill) {
        const a = engine.agentManager.addAgent(engine, team, q, 0, 99999, sk.role);
        if (!a) throw new Error('spawn failed');
        a.spawnTimer = 0;
        a.shield = 0;
        return a;
    }
    const src = spawn(Team.BLUE, -1, storm);
    const dst = spawn(Team.RED, 1, meteor);
    const other = spawn(Team.RED, 0, storm);
    const shakes: number[] = [];
    const impulses: number[] = [];
    engine.bus.on('CAMERA_SHAKE', e => shakes.push(e.intensity));
    engine.bus.on('CAMERA_IMPACT', e => impulses.push(e.intensity));
    function flush(t: number) {
        engine.battleTime = t;
        impact.flush(engine);
    }
    const damage = (sk: Skill, from = src, to = dst) => createGameEvent('DAMAGE', { x: to.px, y: to.py },
        { sourceId: from.id, targetId: to.id, value: sk.power, skill: sk });
    return { engine, src, dst, other, flush, shakes, impulses, damage };
}

function pose(a: Agent, t: number) {
    const out = { scaleY: 1, rollRad: 0 };
    impact.apply(a, t, out);
    return out;
}
afterEach(() => {
    ultFeelStore.reset();
    resetRandomSource();
});

describe('奧義命中', () => {
    it('實際結算的傷害、時間與後續模擬亂數不受顯示回饋影響，八段只有首尾兩次重音', () => {
        if (!storm.hits) throw new Error('missing hits');
        const times = hitOffsets(storm.hits);
        function battle(render: boolean) {
            const { engine, src, dst, flush, impulses } = arrange();
            engine.seedSimulation(2185);
            const executor = new SkillExecutor();
            const damage: number[] = [];
            if (render) impact.start(src.id, storm.id, 1);
            for (const time of times) {
                engine.battleTime = time;
                if (time === 0) executor.deliverHits(src, storm, [dst], undefined, engine, undefined);
                else executor.multiHit.update(engine);
                for (const event of engine.events.splice(0)) {
                    if (event.type !== 'DAMAGE' || event.skill !== storm) continue;
                    if (event.value === undefined) throw new Error('missing damage');
                    damage.push(event.value);
                    if (render) expect(impact.hit(event, time, engine.agents, [])).toBe(true);
                }
                if (render) {
                    flush(time);
                    expect(pose(dst, time).scaleY).not.toBe(1);
                }
            }
            const result = { hp: dst.hp, damage, time: engine.battleTime, stream: Array.from({ length: 16 }, () => random()) };
            engine.stop();
            engine.clear();
            return { impulses, result };
        }
        const before = battle(false);
        const after = battle(true);
        expect(before.result.damage).toHaveLength(times.length);
        expect(before.result.damage.every(n => n > 0)).toBe(true);
        expect(after.result).toEqual(before.result);
        expect(after.impulses).toEqual([CONTACT.cleave.shake, CONTACT.finish.shake]);
    });

    it('同格多招只送一次最大衝擊，關閉震動後仍有局部反應，玩家金邊優先', () => {
        const { engine, src, dst, other, damage, flush, impulses, shakes } = arrange();
        engine.bus.emit('UI_COMMAND', { type: 'SET_SHAKE_TUNING', strength: 0 });
        impact.start(src.id, storm.id, 1);
        impact.start(other.id, meteor.id, 2);
        for (const hit of [damage(storm), damage(storm, src, other), damage(meteor, other, src)]) {
            expect(impact.hit(hit, 0, engine.agents, [])).toBe(true);
        }
        flush(0);
        expect(impulses).toEqual([CONTACT.crush.shake]);
        expect(shakes).toEqual([]);
        expect(pose(src, 0).scaleY).toBeCloseTo(1 - CONTACT.crush.squash);
        for (const victim of [dst, other]) {
            expect(outlineKindOf(victim, 0)).toBe('CONTACT');
            expect(outlineKindOf(victim)).toBeNull();
            expect(pose(victim, 0).scaleY).toBeCloseTo(1 - CONTACT.cleave.squash);
        }
        dst.controller = 'PLAYER';
        expect(outlineKindOf(dst, 0)).toBe('HERO');
        engine.clear();
    });

    it('每 tick 重疊直傷仍在 50 ms 後回彈，鏡頭有冷卻，結束與重置不殘留', () => {
        const { engine, src, dst, damage, flush, shakes } = arrange();
        const hold = 0.05;
        const hit = damage(meteor);
        for (let i = 0; i <= 6; i++) {
            const t = dt * i;
            impact.start(src.id, meteor.id, i);
            expect(impact.hit(hit, t, engine.agents, [])).toBe(true);
            flush(t);
            const p = pose(dst, t);
            if (t <= hold) expect(p.scaleY).toBeCloseTo(1 - CONTACT.crush.squash);
            else expect(p.scaleY).toBeGreaterThan(1 - CONTACT.crush.squash);
        }
        expect(shakes).toEqual([CONTACT.crush.shake]);
        expect(pose(dst, hold + CONTACT.rebound + CONTACT.settle + dt)).toEqual({ scaleY: 1, rollRad: 0 });
        expect(outlineKindOf(dst, CONTACT.outline)).toBeNull();
        ultFeelStore.reset();
        expect(outlineKindOf(dst, 0)).toBeNull();
        expect(pose(dst, 0)).toEqual({ scaleY: 1, rollRad: 0 });
        engine.clear();
    });

    it('同一人同格受兩招只取較大壓縮，該格消耗震動，下次更新不重送', () => {
        const { engine, src, dst, other, damage, flush, shakes } = arrange();
        impact.start(src.id, storm.id, 1);
        impact.start(other.id, meteor.id, 2);
        for (const hit of [damage(storm), damage(meteor, other)]) {
            expect(impact.hit(hit, 0, engine.agents, [])).toBe(true);
        }
        flush(0);
        expect(shakes).toEqual([CONTACT.crush.shake]);
        expect(pose(dst, 0).scaleY).toBeCloseTo(1 - CONTACT.crush.squash);
        engine.director.update(engine, dt);
        expect(shakes).toEqual([CONTACT.crush.shake]);
        engine.clear();
    });

    it('首段落空，末段仍依原始落點計時', () => {
        if (!storm.hits) throw new Error('missing hits');
        const { engine, src, dst, damage, flush, impulses } = arrange();
        const offsets = hitOffsets(storm.hits);
        const hit = damage(storm);
        impact.start(src.id, storm.id, 1);
        impact.landed({ ...hit, type: 'IMPACT_AOE' }, 0);
        expect(impact.hit({ ...hit, text: 'MISS' }, 0, engine.agents, [])).toBe(false);
        for (const t of offsets.slice(1)) {
            expect(impact.hit(hit, t, engine.agents, [])).toBe(true);
            flush(t);
        }
        expect(impulses).toEqual([CONTACT.cleave.shake, CONTACT.finish.shake]);
        expect(pose(dst, offsets[offsets.length - 1]).scaleY).toBeCloseTo(1 - CONTACT.finish.squash);
        engine.clear();
    });

    it('只壓低同次施放的主特效，回復後及粒子回收再用時都還原', () => {
        const { engine, src, damage } = arrange();
        const pool = new VFXStateManager();
        const film = VFX_FILMS[stormId];
        function particle(run: number) {
            const p = pool.getParticle();
            p.seqRun = run;
            p.life = film.post;
            p.maxLife = film.pre + film.post;
            p.part = {
                frames: [], fps: film.frames / p.maxLife, width: film.width, height: film.height,
                anchorX: film.width / 2, anchorY: film.anchorY, blend: 'lighter', film: film.opacity,
                filmId: stormId, light: null, bytes: 0, key: stormId,
            };
            return p;
        }
        const old = particle(1), current = particle(2);
        impact.start(src.id, storm.id, 2);
        expect(impact.hit(damage(storm), 0, engine.agents, [old, current])).toBe(true);
        expect(partEnvelope(old, 0)).toBe(1);
        expect(partEnvelope(current, 0)).toBeCloseTo(CONTACT.filmMin);
        current.life -= CONTACT.filmHold + CONTACT.filmReturn + dt;
        expect(partEnvelope(current, 0)).toBeCloseTo(1);
        pool.releaseParticle(current);
        const next = particle(3);
        expect(next).toBe(current);
        expect(partEnvelope(next, 0)).toBe(1);
        engine.clear();
    });

    it('不把落空、吸收、持續傷害、普攻或治療當作奧義直傷', () => {
        const { engine, src, dst, damage, flush, impulses } = arrange();
        impact.start(src.id, storm.id, 1);
        const hit = damage(storm);
        const rejected: GameEvent[] = [
            { ...hit, text: 'MISS' }, { ...hit, text: 'BLOCK' }, { ...hit, text: 'ABSORB' },
            { ...hit, periodicKind: 'HAZARD' }, { ...hit, type: 'HEAL' }, { ...hit, value: 0 },
            { ...hit, skill: { ...storm, tag: 'BASIC' } }, { ...hit, value: undefined },
        ];
        for (const event of rejected) expect(impact.hit(event, 0, engine.agents, [])).toBe(false);
        flush(0);
        expect(impulses).toEqual([]);
        expect(outlineKindOf(dst, 0)).toBeNull();
        engine.clear();
    });
});
