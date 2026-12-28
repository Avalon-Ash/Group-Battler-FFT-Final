// 出手的快慢（ADR 0070）：揮擊的秒數不跟著前搖變、打到永遠在前搖走完那一刻、放出去之後有停頓與跟隨，模型裡的動作照同一張表擺。
import { afterEach, describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Matrix4, Quaternion, Vector3 } from 'three';
import PHASES from '../data/units/appearance/swingPhases.json';
import { SWING, followSeconds, releaseOf, releaseProgress, strikeSeconds, swingProgress, windupProgress } from '../data/units/appearance/swing';
import { UNIT_MODEL_CLIPS, UNIT_MODEL_DIR, UNIT_MODEL_FILES } from '../data/units/appearance/unitModels';
import { lesserBeat } from '../data/vfx/ult_contact';
import { createGameEvent } from '../engine/events/GameEventPool';
import { GameEngine } from '../engine/game';
import { resetRandomSource, setRandomSource } from '../engine/math/rng';
import { unitBeats } from '../engine/presentation/vfx/UnitBeats';
import { CameraSystem } from '../engine/presentation/CameraSystem';
import { HUDSystem } from '../engine/presentation/hud';
import { VFXSystem } from '../engine/presentation/vfx';
import { VisualSystem } from '../engine/presentation/VisualSystem';
import { SequenceSystem } from '../engine/presentation/visuals/SequenceSystem';
import { GridSystem } from '../engine/systems/grid';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { Role, Team } from '../types';

const DT = 1 / 240;
const skill = (id: string) => DEFAULT_SKILL_DB.find((s) => s.id === id)!;
const HELD = (PHASES.raise.frames + PHASES.hold.frames) / Object.values(PHASES).reduce((n, p) => n + p.frames, 0);

afterEach(() => { unitBeats.reset(); resetRandomSource(); });

describe('前搖換成動作播到幾成', () => {
    it.each([0.12, 0.2, 0.3, 0.5, 0.8, 1.5, 2])('前搖 %s 秒：一路往前、走完剛好是打到的那一格', (total) => {
        let last = -1;
        for (let t = 0; t <= total; t += DT) {
            const p = windupProgress(t, total);
            expect(p).toBeGreaterThanOrEqual(last);
            last = p;
        }
        expect(windupProgress(total, total)).toBe(SWING.CONTACT);
        expect(windupProgress(total - 1e-6, total)).toBeCloseTo(SWING.CONTACT, 3);
    });

    it('揮擊的秒數固定，前搖再長也不變慢；前搖很短時才跟著縮', () => {
        const strike = (total: number) => { let t = total; while (t > 0 && windupProgress(t, total) > HELD + 1e-9) t -= DT; return total - t; };
        for (const total of [0.3, 0.5, 1.5, 2]) expect(strike(total)).toBeCloseTo(PHASES.strike.seconds, 1);
        expect(strike(0.12)).toBeLessThan(0.07);
    });
});

describe('放出去之後', () => {
    it('近戰打到人才停頓，落空與遠程不停；從打到的那一格接著演，收完是 null', () => {
        const slash = skill('wb_b1'), arrow = skill('rb_b1');
        expect(releaseOf(slash, true).stop).toBe(SWING.STOP_S.BASIC);
        expect(releaseOf(slash, false).stop).toBe(0);
        expect(releaseOf(arrow, true).stop).toBe(0);
        expect(releaseOf(skill('rb_u2'), true).stop, '全場法術的射程是 0，不是近戰').toBe(0);
        expect(releaseOf(skill('wb_m1'), true).stop, '突進貼身斬').toBe(SWING.STOP_S.MOBILITY);
        const r = releaseOf(slash, true);
        expect(releaseProgress(0, r)).toBeCloseTo(SWING.CONTACT, 9);
        let last = 0;
        for (let t = 0; t < followSeconds(r) + PHASES.recover.seconds - 1e-6; t += DT) {
            const p = releaseProgress(t, r)!;
            expect(p).toBeGreaterThanOrEqual(last);
            last = p;
        }
        expect(releaseProgress(followSeconds(r) + PHASES.recover.seconds, r)).toBeNull();
    });

    it('連打的招每一拍都從揮到底再揮回打到的那一格', () => {
        const storm = skill('wb_u4'), r = releaseOf(storm, true);
        expect(r.beat).toBeGreaterThanOrEqual(SWING.FLURRY.MIN_BEAT_S);
        for (let k = 0; k * r.beat < r.span - 1e-9; k++) expect(releaseProgress(k * r.beat + 1e-9, r)).toBeCloseTo(SWING.CONTACT, 3);
        expect(releaseProgress(r.beat * SWING.FLURRY.OUT, r)).toBeGreaterThan(SWING.CONTACT + 0.1);
    });

    it('又起手就作廢上一招：這次被取消時不會接回去演', () => {
        const engine = new GameEngine({ audio: false });
        const a = engine.agentManager.addAgent(engine, Team.BLUE, 0, 0, 999, Role.MAGE)!;
        unitBeats.swings.released(createGameEvent('CAST_FINISH', { x: a.px, y: a.py }, { sourceId: a.id, skill: skill('mb_u1') }), 1, engine.agents);
        expect(unitBeats.swings.at(a, 1.5)).not.toBeNull();
        a.castingSkillIdx = 0;
        new VisualSystem().flush([], engine, new VFXSystem(), new HUDSystem(), new GridSystem(), new CameraSystem(), new SequenceSystem());
        a.castingSkillIdx = -1;
        expect(unitBeats.swings.at(a, 1.5)).toBeNull();
        engine.clear();
    });

    it('坦克與戰士的刀開始往下揮時報一次，剛好在打到之前一下；丟出去的、射出去的和被打斷的不報', () => {
        const swings = (id: string, breakAt = Infinity) => {
            const s = skill(id), engine = new GameEngine({ audio: false }), at: number[] = [];
            const src = engine.agentManager.addAgent(engine, s.team ?? Team.BLUE, 0, 0, 999, s.role)!;
            const sequences = new SequenceSystem(), vfx = new VFXSystem();
            src.skills = [s, null, null];
            src.castingSkillIdx = 0;
            engine.bus.on('BLADE_SWUNG', (e) => { expect(e.skill).toBe(s); at.push(src.castTimer); });
            for (src.castTimer = s.cast; src.castTimer > 0; src.castTimer -= 1 / 60) {
                if (s.cast - src.castTimer > breakAt) src.castingSkillIdx = -1;
                sequences.update(engine, vfx);
            }
            engine.clear();
            unitBeats.reset();
            return at;
        };
        for (const id of ['wb_b4', 'wb_b1', 'tr_b1', 'wr_a2']) {
            const at = swings(id), strike = strikeSeconds(skill(id).cast);
            expect(at, id).toHaveLength(1);
            expect(at[0], id).toBeLessThanOrEqual(strike);
            expect(at[0], id).toBeGreaterThan(strike - 1 / 60 - 1e-9);
        }
        for (const id of ['wr_b2', 'rb_b1', 'mb_b1']) expect(swings(id), id).toEqual([]);
        expect(swings('tr_b1', 0.2)).toEqual([]);
    });

    it('每一招（五職業，普攻也算）走完前搖都剛好記到一次放出去；被打斷的不記', () => {
        const missed: string[] = [];
        for (const s of DEFAULT_SKILL_DB) {
            const engine = new GameEngine({ audio: false });
            engine.map.obstacles.clear();
            engine.map.obstaclesHash.clear();
            const team = s.team ?? Team.BLUE;
            const src = engine.agentManager.addAgent(engine, team, 0, 0, 99999, s.role)!;
            const dst = engine.agentManager.addAgent(engine, team === Team.BLUE ? Team.RED : Team.BLUE, 1, 0, 99999, Role.WARRIOR)!;
            engine.play();
            setRandomSource(() => 0.75);
            for (const a of engine.agents) { a.bt = null; a.mp = a.maxMp; a.spawnTimer = 0; }
            src.skills = [s, null, null];
            src.target = s.range === 0 ? src : dst;
            src.targetHex = { q: src.target.q, r: src.target.r };
            engine.initiateCast(src, 0);
            let at: number | null = null;
            for (let n = 0; n < 60 * 2.2 && at === null; n++) {
                const casting = src.castingSkillIdx !== -1, now = engine.battleTime;
                engine.tick(1 / 60);
                for (const e of engine.events.splice(0)) unitBeats.swings.released(e, now, engine.agents);
                if (casting && src.castingSkillIdx === -1) at = now;
                else expect(unitBeats.swings.at(src, engine.battleTime), `${s.id} 前搖中`).toBeNull();
            }
            if (at === null || unitBeats.swings.at(src, at)?.tag !== s.tag) missed.push(s.id);
            unitBeats.reset();
            engine.clear();
        }
        expect(missed).toEqual([]);
    }, 60_000);
});

describe('挨打的身體', () => {
    function two() {
        const engine = new GameEngine({ audio: false });
        const a = engine.agentManager.addAgent(engine, Team.BLUE, 0, 0, 999, Role.WARRIOR)!, b = engine.agentManager.addAgent(engine, Team.RED, 1, 0, 999, Role.WARRIOR)!;
        return { engine, a, b };
    }

    it('往攻擊者的反方向倒，之後回正；持續傷害、落空、奧義不走這條', () => {
        const { engine, a, b } = two();
        const hit = createGameEvent('DAMAGE', { x: b.px, y: b.py }, { sourceId: a.id, targetId: b.id, value: 50, skill: skill('wb_b1') });
        const beat = lesserBeat(hit)!;
        expect(lesserBeat({ ...hit, text: 'MISS' })).toBeUndefined();
        expect(lesserBeat({ ...hit, periodicKind: 'HAZARD' })).toBeUndefined();
        expect(lesserBeat({ ...hit, skill: skill('wb_u4') })).toBeUndefined();
        unitBeats.bodies.hit(b, a, beat, 1);
        const out = { tiltX: 0, tiltY: 0, scaleY: 1 };
        expect(unitBeats.bodies.react(b, 1, out)).toBe(true);
        expect(Math.sign(out.tiltX)).toBe(Math.sign(b.px - a.px));
        expect(Math.hypot(out.tiltX, out.tiltY)).toBeCloseTo(beat.tilt, 6);
        expect(out.scaleY).toBeLessThan(1);
        expect(unitBeats.bodies.react(b, 0.5, out), '時間倒回去').toBe(false);
        expect(unitBeats.bodies.react(b, 2, out)).toBe(false);
        expect(unitBeats.bodies.hurt(b, 1)).toBe(0);
        expect(unitBeats.bodies.hurt(b, 2)).toBeNull();
        engine.clear();
    });

    it('出手中被打只後仰，不記受擊動作', () => {
        const { engine, a, b } = two();
        b.castingSkillIdx = 0;
        unitBeats.bodies.hit(b, a, { hold: 0, squash: 0.1, tilt: 0.1 }, 1);
        expect(unitBeats.bodies.hurt(b, 1.05)).toBeNull();
        expect(unitBeats.bodies.blow(b)).toBeDefined();
        b.castingSkillIdx = -1;
        unitBeats.swings.released(createGameEvent('VISUAL_BEAM', { x: b.px, y: b.py }, { sourceId: b.id, skill: skill('wr_b1') }), 2, engine.agents);
        unitBeats.bodies.hit(b, a, { hold: 0, squash: 0.1, tilt: 0.1 }, 2.3);
        expect(unitBeats.bodies.hurt(b, 2.35), '收刀途中也是').toBeNull();
        engine.clear();
    });
});

describe('模型裡的揮擊照 swingPhases.json 擺', () => {
    const files = [Team.BLUE, Team.RED].flatMap((team) => [Role.TANK, Role.WARRIOR].flatMap((role) => Object.values(UNIT_MODEL_FILES[team][role]).map((file) => [file as string, role] as const)));

    /** Blender 匯出時的格率（KayKit 骨架檔的設定） */
    const CLIP_FPS = 24;
    const modelPath = (file: string) => join(resolve(__dirname, '..'), 'public', UNIT_MODEL_DIR, file);
    async function reader() {
        await MeshoptDecoder.ready;
        return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    }

    /** 右手插槽往外一個單位處（代替刀尖）在 clip 播到 p 時的位置 */
    async function tipOf(file: string, clip: string) {
        const doc = await (await reader()).read(modelPath(file));
        const root = doc.getRoot(), animation = root.listAnimations().find((a) => a.getName() === clip)!;
        const channels = animation.listChannels().map((c) => ({ node: c.getTargetNode(), path: c.getTargetPath(), times: c.getSampler()!.getInput()!.getArray()!, out: c.getSampler()!.getOutput()! }));
        const end = Math.max(...channels.map((c) => c.times[c.times.length - 1]));
        const chain: Node[] = [];
        for (let n: Node | null = root.listNodes().find((x) => x.getName() === 'handslot.r') ?? null; n; n = n.getParentNode()) chain.unshift(n);
        return (p: number) => {
            const t = p * end, m = new Matrix4();
            for (const node of chain) {
                const pos = new Vector3(...node.getTranslation()), rot = new Quaternion(...node.getRotation()), size = new Vector3(...node.getScale());
                for (const c of channels) {
                    if (c.node !== node) continue;
                    let i = 0; while (i < c.times.length - 2 && c.times[i + 1] < t) i++;
                    const u = c.times.length > 1 ? Math.min(1, Math.max(0, (t - c.times[i]) / (c.times[i + 1] - c.times[i]))) : 0, a = c.out.getElement(i, []), b = c.out.getElement(Math.min(i + 1, c.times.length - 1), []);
                    if (c.path === 'rotation') rot.fromArray(a).normalize().slerp(new Quaternion().fromArray(b).normalize(), u);
                    if (c.path === 'translation') pos.fromArray(a).lerp(new Vector3().fromArray(b), u);
                }
                m.multiply(new Matrix4().compose(pos, rot, size));
            }
            return new Vector3(0, 1, 0).applyMatrix4(m);
        };
    }

    it('20 個模型的出手動作總格數＝表上五段的總和（只改表沒重做模型就會對不上）', async () => {
        const total = Object.values(PHASES).reduce((n, p) => n + p.frames, 0), io = await reader(), wrong: string[] = [];
        for (const team of [Team.BLUE, Team.RED]) for (const role of Object.values(Role)) for (const file of Object.values(UNIT_MODEL_FILES[team][role]) as string[]) {
            const animations = (await io.read(modelPath(file))).getRoot().listAnimations();
            for (const anim of ['attack', 'cast'] as const) {
                const name = UNIT_MODEL_CLIPS[role][anim];
                if (!name) continue;
                const end = Math.max(...animations.find((a) => a.getName() === name)!.listSamplers().map((s) => s.getInput()!.getMax([])[0]));
                if (Math.round(end * CLIP_FPS) !== total) wrong.push(`${file} ${anim} ${Math.round(end * CLIP_FPS)} 格`);
            }
        }
        expect(wrong).toEqual([]);
    });

    it.each(files)('%s：最快的一刻在打到的前後 0.08 秒內，抬手比揮擊慢一半以上，蓄力幾乎停住', async (file, role) => {
        const tip = await tipOf(file, UNIT_MODEL_CLIPS[role].attack!), dt = 1 / 120;
        for (const windup of [0.3, 0.5, 1.5]) {
            const clock = { tau: 0, windup, release: releaseOf(skill('wb_b1'), true) };
            const speed = (tau: number) => tip(swingProgress(tau, clock)).distanceTo(tip(swingProgress(tau - dt, clock))) / dt;
            const fast = (from: number, to: number) => { let best = { v: 0, tau: 0 }; for (let tau = from; tau < to; tau += dt) { const v = speed(tau); if (v > best.v) best = { v, tau }; } return best; };
            const strike = fast(-PHASES.strike.seconds, 0.25), raise = fast(-windup + dt, -PHASES.strike.seconds);
            expect(Math.abs(strike.tau), `前搖 ${windup}`).toBeLessThanOrEqual(0.08);
            expect(raise.v / strike.v, `前搖 ${windup}`).toBeLessThan(windup < 0.4 ? 0.75 : 0.6);
            if (windup > 1) expect(speed(-0.5)).toBeLessThan(strike.v * 0.05);
        }
    });
});
