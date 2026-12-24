import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../engine/game';
import { resetRandomSource, setRandomSource } from '../engine/math/rng';
import { VisualSystem } from '../engine/presentation/VisualSystem';
import { VFXSystem } from '../engine/presentation/vfx';
import { HUDSystem } from '../engine/presentation/hud';
import { CameraSystem } from '../engine/presentation/CameraSystem';
import { SequenceSystem } from '../engine/presentation/visuals/SequenceSystem';
import { ultFeelStore } from '../engine/presentation/vfx/UltFeelStore';
import { unitBeats } from '../engine/presentation/vfx/UnitBeats';
import { GridSystem } from '../engine/systems/grid';
import { SkillExecutor } from '../engine/systems/combat/SkillExecutor';
import { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';
import { computeUnitPose, createUnitPose } from '../engine/render3d/scene/units/UnitPose';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { Team, Role, type GameEvent } from '../types';

// Node 沒有 DOM，僅替代離屏畫布。事件、粒子、序列、導播和姿勢均跑正式程式。
vi.mock('../engine/graphics/CanvasUtils', async original => ({
    ...await original<typeof import('../engine/graphics/CanvasUtils')>(),
    createCanvas: (width: number, height: number) => ({
        canvas: { width, height },
        ctx: {
            createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
            putImageData() {},
            setTransform() {}, translate() {}, rotate() {}, scale() {}, save() {}, restore() {},
            arc() {}, ellipse() {}, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
            closePath() {}, fill() {}, stroke() {}, fillRect() {},
            createRadialGradient: () => ({ addColorStop() {} }),
            createLinearGradient: () => ({ addColorStop() {} }),
        },
    }),
}));

function findSkill(id: string) {
    const skill = DEFAULT_SKILL_DB.find(s => s.id === id);
    if (!skill) throw new Error(id);
    return skill;
}

function battle(id: string, result: 'MISS' | 'ABSORB' | 'HIT' = 'HIT') {
    const engine = new GameEngine({ audio: false });
    engine.map.obstacles.clear();
    engine.map.obstaclesHash.clear();
    const skill = findSkill(id);
    const team = skill.team;
    if (team === undefined) throw new Error('missing team');
    const src = engine.agentManager.addAgent(engine, team, 0, 0, 99999, skill.role);
    const dst = engine.agentManager.addAgent(engine, team === Team.BLUE ? Team.RED : Team.BLUE, 1, 0, 99999, Role.WARRIOR);
    if (!src || !dst) throw new Error('spawn failed');
    const visual = new VisualSystem(), grid = new GridSystem(), camera = new CameraSystem();
    const vfx = new VFXSystem(), hud = new HUDSystem(), sequences = new SequenceSystem();
    const impacts: [number, string, number][] = [], shakes: number[] = [], events: GameEvent[] = [];
    engine.bus.on('CAMERA_IMPACT', e => impacts.push([engine.battleTime, e.kind, e.intensity]));
    engine.bus.on('CAMERA_SHAKE', e => shakes.push(e.intensity));
    function flush() {
        const batch = engine.events.splice(0);
        events.push(...batch);
        visual.flush(batch, engine, vfx, hud, grid, camera, sequences);
        sequences.update(engine, vfx);
    }
    function advance(ticks: number) {
        for (let n = 0; n < ticks; n++) {
            engine.tick(1 / 60);
            flush();
        }
    }
    function pose() {
        const frames = new UnitFrameStore();
        frames.build(engine.agents, () => 0, engine.mapConfig, 0, 'IDLE');
        const frame = frames.get(dst);
        if (!frame) throw new Error('missing frame');
        return computeUnitPose(frame, engine.battleTime, createUnitPose());
    }
    engine.play();
    setRandomSource(() => result === 'MISS' ? 0.25 : 0.75);
    for (const a of engine.agents) { a.bt = null; a.mp = 0; a.spawnTimer = 0; a.shield = 0; }
    if (result === 'MISS') src.effects.BLIND.remaining = 10;
    if (result === 'ABSORB') dst.shield = 50000;
    src.skills = [skill, null, null];
    src.skillIds = [id, null, null];
    src.mp = src.maxMp;
    src.target = skill.range === 0 ? src : dst;
    src.targetHex = { q: src.target.q, r: src.target.r };
    engine.initiateCast(src, 0);
    flush();
    return { engine, src, dst, advance, flush, pose, impacts, shakes, events, vfx,
        ult: () => impacts.filter(([, kind]) => kind === 'ULT') };
}

afterEach(() => {
    resetRandomSource();
    ultFeelStore.reset();
    unitBeats.reset();
});

describe('VisualSystem 奧義事件接線', () => {
    it.each(['MISS', 'ABSORB'] as const)('八段全部 %s 仍在落地送一次 ULT 和鏡頭震動', result => {
        const b = battle('wb_u4', result);
        b.advance(90);
        expect(b.ult()).toEqual([]);
        b.advance(1);
        expect(b.events.map(e => e.type)).toEqual(expect.arrayContaining(['CAST_START', 'CAST_FINISH', 'IMPACT_AOE']));
        expect(b.shakes).toContain(0.67);
        b.advance(22);
        expect(b.events.filter(e => e.type === 'DAMAGE' && e.text === result)).toHaveLength(8);
        expect(b.ult()).toEqual([[expect.closeTo(91 / 60, 6), 'ULT', 0.67]]);
        expect(b.dst.hp).toBe(99999);
        expect(b.pose().reaction.scaleY).toBe(1);
        b.engine.clear();
    });

    it('延遲單體全吸收也要在落地送一次震動', () => {
        const b = battle('tr_u1', 'ABSORB');
        b.advance(115);
        expect(b.ult()).toEqual([]);
        b.advance(1);
        expect(b.events.filter(e => e.type === 'DAMAGE' && e.text === 'ABSORB')).toHaveLength(1);
        expect(b.ult()).toEqual([[expect.closeTo(116 / 60, 6), 'ULT', 0.7]]);
        expect(b.shakes).toContain(0.7);
        expect(b.pose().reaction.scaleY).toBe(1);
        b.engine.clear();
    });

    it('王者之風沿用 1.5 s 的演出震動，不等扣血', () => {
        const b = battle('tb_u2');
        b.advance(89);
        expect(b.ult()).toEqual([]);
        b.advance(1);
        expect(b.ult()).toEqual([[expect.closeTo(1.5, 6), 'ULT', 0.55]]);
        b.advance(2);
        expect(b.ult()).toHaveLength(1);
        b.engine.clear();
    });

    it('首段後下一 tick 普攻照原閃白，八段保留一般 HIT 及兩次 ULT', () => {
        const b = battle('wb_u4');
        b.advance(91);
        expect(b.pose().reaction.scaleY).toBeCloseTo(0.74);
        b.advance(1);
        new SkillExecutor().resolveHit(b.src, b.dst, findSkill('wb_b1'), undefined, b.engine, false);
        b.flush();
        expect(b.events.some(e => e.type === 'DAMAGE' && e.skill?.tag === 'BASIC')).toBe(true);
        expect(b.pose().flash).toBeCloseTo(2 / 3, 6);
        b.advance(19);
        expect(b.pose().reaction.scaleY).toBeCloseTo(1, 3);
        b.advance(1);
        expect(b.pose().reaction.scaleY).toBeCloseTo(0.66);
        expect(b.ult().map(i => i[2])).toEqual([0.67, 0.69]);
        expect(b.impacts.filter(i => i[1] === 'HIT')).toHaveLength(9);
        b.engine.clear();
    });
});
