import { describe, it, expect } from 'vitest';
import { CameraSystem } from '../engine/presentation/CameraSystem';
import { DIRECTOR_CLOSE, DIRECTOR_PARAM, SKILL_SLOTS } from '../constants';
import type { CameraSafeFrame } from '../types';
import { GameEngine } from '../engine/game';
import { MatchFlowSystem } from '../engine/systems/match/MatchFlowSystem';
import { Role } from '../types';
import { resolveSkillRepress } from '../engine/systems/ui/tapIntent';
import { isCastTarget, nearestCastTarget } from '../engine/systems/ui/castTargeting';
import { buildBattle, emit } from './contracts/simState';
import { selectHeroBar } from '../engine/systems/ui/views/play';
import { HexUtils } from '../engine/utils';
import { skillTeams, targetModeOf } from '../engine/core/SkillQueries';
import { effectiveViewport } from '../engine/presentation/ViewInsets';
import { setDirectorFraming } from '../engine/presentation/DirectorShot';

/** 玩家單位的安全框（使用者 2026-12-15）：單位在畫面上不離開框，手動拖鏡頭、縮放、平滑落後都一樣。 */
describe('CameraSystem 安全框', () => {
    const VIEW = { w: 1280, h: 720 };
    const frame = (x: number, y: number, shiftY = 0): CameraSafeFrame => ({
        x, y,
        halfW: (VIEW.w / 2) * DIRECTOR_PARAM.PLAYER_SAFE_FRAME.X,
        halfH: (VIEW.h / 2) * DIRECTOR_PARAM.PLAYER_SAFE_FRAME.Y,
        shiftX: 0, shiftY,
    });
    /** 那個世界點在畫面上離有效區域中心多遠（螢幕 px） */
    const offset = (cam: CameraSystem, f: CameraSafeFrame) => ({
        dx: (f.x - cam.x) * cam.zoom - f.shiftX,
        dy: (f.y - cam.y) * cam.zoom - f.shiftY,
    });
    const inside = (cam: CameraSystem, f: CameraSafeFrame) => {
        const o = offset(cam, f);
        return Math.abs(o.dx) <= f.halfW + 1e-6 && Math.abs(o.dy) <= f.halfH + 1e-6;
    };

    it('手動把鏡頭拖得再遠，單位都停在框邊', () => {
        const cam = new CameraSystem();
        cam.snapTo(0, 0, 1);
        const f = frame(0, 0);
        cam.setSafeFrame(f);
        for (let i = 0; i < 40; i++) cam.applyPanOffset(120, 90);
        expect(inside(cam, f)).toBe(true);
        expect(Math.abs(offset(cam, f).dx)).toBeCloseTo(f.halfW, 3);
        cam.update(1 / 60);
        expect(inside(cam, f)).toBe(true);
    });

    it('單位瞬間移走（平滑追不上）：下一幀仍在框內；手動拉近也一樣', () => {
        const cam = new CameraSystem();
        cam.snapTo(0, 0, 1);
        const far = frame(5000, -3000, -80);
        cam.setSafeFrame(far);
        cam.setDirectorTarget(0, 0, 1);
        cam.update(1 / 60);
        expect(inside(cam, far)).toBe(true);
        cam.applyZoom(2.5);
        for (let i = 0; i < 120; i++) { cam.update(1 / 60); expect(inside(cam, far)).toBe(true); }
    });

    it('手動放大、縮小之後，主角在螢幕上的位置和導播算的一樣（不會被推到框邊）', () => {
        const f = frame(1000, 500, -80);
        const wanted = { dx: 60, dy: 40 };
        for (const manual of [null, 2, 0.5]) {
            const cam = new CameraSystem();
            cam.snapTo(1000, 500, 0.8);
            cam.setSafeFrame(f);
            if (manual !== null) cam.applyZoom(manual);
            for (let i = 0; i < 600; i++) {
                cam.setDirectorTarget(f.x - (wanted.dx + f.shiftX) / 0.8, f.y - (wanted.dy + f.shiftY) / 0.8, 0.8);
                cam.update(1 / 60);
            }
            const o = offset(cam, f);
            expect(o.dx, `zoom ${manual}`).toBeCloseTo(wanted.dx, 0);
            expect(o.dy, `zoom ${manual}`).toBeCloseTo(wanted.dy, 0);
        }
    });

    it('沒有安全框時不限制；reset 清掉安全框', () => {
        const cam = new CameraSystem();
        cam.snapTo(0, 0, 1);
        cam.applyPanOffset(4000, 0);
        expect(cam.x).toBeCloseTo(-4000, 3);
        cam.setSafeFrame(frame(0, 0));
        cam.reset();
        cam.applyPanOffset(4000, 0);
        expect(cam.x).toBeCloseTo(-8000, 3);
    });
});

describe('PLAY：導播帶安全框、技能鈕連點兩下、技能鈕亮暗', () => {
    const play = () => {
        const e = new GameEngine({ audio: false });
        let seed = 900;
        const flow = new MatchFlowSystem(e, { nextSeed: () => seed++ });
        e.matchFlow = flow;
        flow.startPlay({ role: Role.RANGER });
        const hero = e.agents.find((a) => a.id === flow.playHeroId);
        if (!hero) throw new Error('沒有主角');
        return { e, hero };
    };

    it('直向畫面的 PLAY 放寬縮放下限，橫向與觀看模式照舊', () => {
        const settledZoom = (e: GameEngine, width: number, height: number) => {
            // 無畫面測試沒有渲染器，SET_VIEWPORT 沒人接，直接設尺寸
            e.screenW = width;
            e.screenH = height;
            let zoom = 0;
            e.bus.on('CAMERA_MOVE', (f) => { zoom = f.zoom; });
            for (let i = 0; i < 240; i++) e.tick(1 / 60);
            return zoom;
        };
        setDirectorFraming(true);
        try {
            expect(settledZoom(play().e, 393, 659)).toBeCloseTo(DIRECTOR_CLOSE.PLAY_PORTRAIT_MIN_ZOOM, 5);
            expect(settledZoom(play().e, 659, 393)).toBeCloseTo(DIRECTOR_CLOSE.MIN_ZOOM, 5);
            const watch = buildBattle('TEAMS', 41);
            emit(watch, { type: 'START_GAME', seed: 1 });
            expect(settledZoom(watch, 393, 659)).toBeCloseTo(DIRECTOR_CLOSE.MIN_ZOOM, 5);
        } finally {
            setDirectorFraming(false);
        }
    });

    it('主角站到島的哪一邊，都留在畫面中央那一塊，鏡頭往島心讓；換目標不改縮放', () => {
        const { e, hero } = play();
        e.screenW = 1280;
        e.screenH = 720;
        const { x: mx, y: my } = HexUtils.toPx(Math.floor((e.mapConfig.w - 1) / 2), Math.floor((e.mapConfig.h - 1) / 2), e.mapConfig);
        let last = { x: 0, y: 0, zoom: 1 };
        let safe: CameraSafeFrame | undefined;
        e.bus.on('CAMERA_MOVE', (f) => { last = f; safe = f.safe; });
        const settle = () => { for (let i = 0; i < 300; i++) e.director.update(e, 1 / 60); };
        const C = DIRECTOR_PARAM.PLAYER_CENTER;
        for (const [dx, dy] of [[600, 0], [-600, 0], [0, 500], [0, -500], [0, 0]]) {
            hero.px = mx + dx;
            hero.py = my + dy;
            settle();
            const offX = (safe!.x - last.x) * last.zoom - safe!.shiftX, offY = (safe!.y - last.y) * last.zoom - safe!.shiftY;
            // 中央區＝往島心讓的上限＋縮小後的鏡頭視窗
            const slack = 720 * DIRECTOR_PARAM.WINDOW_Y * DIRECTOR_PARAM.PLAYER_WINDOW_SCALE;
            expect(Math.abs(offX), `${dx},${dy}`).toBeLessThanOrEqual(640 * C.X + slack + 1e-6);
            expect(Math.abs(offY), `${dx},${dy}`).toBeLessThanOrEqual(360 * C.Y + slack + 1e-6);
            if (dx) expect(Math.sign(offX)).toBe(Math.sign(dx));
            if (dx) expect(Math.abs(offX)).toBeGreaterThan(640 * C.X * 0.5);
        }
        const zoom = last.zoom;
        for (const foe of e.agents.filter((a) => a.side !== hero.side)) {
            hero.target = foe;
            settle();
            expect(last.zoom).toBeCloseTo(zoom, 6);
        }
    });

    it('導播的 CAMERA_MOVE：PLAY 模式帶主角的安全框（比例照常數、扣掉被 UI 蓋住的邊）；手動模式的玩家操控不帶', () => {
        const { e, hero } = play();
        emit(e, { type: 'SET_VIEWPORT', width: 1280, height: 720 });
        emit(e, { type: 'SET_VIEW_INSETS', top: 0, right: 0, bottom: 120, left: 0 });
        let last: CameraSafeFrame | undefined;
        let count = 0;
        e.bus.on('CAMERA_MOVE', (f) => { last = f.safe; count++; });
        for (let i = 0; i < 5; i++) e.tick(1 / 60);
        expect(count).toBeGreaterThan(0);
        expect(last).toBeDefined();
        expect(last?.x).toBeCloseTo(hero.px + hero.physics.x, 6);
        const vp = effectiveViewport(e.screenW, e.screenH, e.director.viewInsets);
        expect(e.director.viewInsets.bottom).toBe(120);
        expect(last?.halfW).toBeCloseTo((vp.w / 2) * DIRECTOR_PARAM.PLAYER_SAFE_FRAME.X, 6);
        expect(last?.halfH).toBeCloseTo((vp.h / 2) * DIRECTOR_PARAM.PLAYER_SAFE_FRAME.Y, 6);
        expect(last?.shiftY).toBeCloseTo(-60, 6);

        const manual = buildBattle('TEAMS', 41);
        emit(manual, { type: 'SET_VIEWPORT', width: 1280, height: 720 });
        emit(manual, { type: 'SET_CONTROLLER', agentId: manual.agents[0].id, controller: 'PLAYER' });
        emit(manual, { type: 'START_GAME', seed: 1 });
        let manualFrames = 0;
        let manualSafe = 0;
        manual.bus.on('CAMERA_MOVE', (f) => { manualFrames++; if (f.safe) manualSafe++; });
        for (let i = 0; i < 5; i++) manual.tick(1 / 60);
        expect(manualFrames).toBeGreaterThan(0);
        expect(manualSafe).toBe(0);
    });

    it('連點兩下＝對最近的合法目標下 ORDER_CAST；最近目標與格距一致', () => {
        const { e, hero } = play();
        const slot = hero.skillIds.findIndex((id) => e.skillDB.find((s) => s.id === id)?.tag === 'BASIC');
        const nearest = nearestCastTarget(e, hero, slot);
        if (!nearest) throw new Error('沒有目標');
        const foes = e.agents.filter((a) => a.side !== hero.side && a.hp > 0);
        expect(HexUtils.dist(hero, nearest.unit)).toBe(Math.min(...foes.map((a) => HexUtils.dist(hero, a))));
        expect(resolveSkillRepress(e, hero, slot)).toEqual({ kind: 'ORDER', command: { type: 'ORDER_CAST', agentId: hero.id, slot, targetId: nearest.unit.id } });
        expect(resolveSkillRepress(e, null, slot)).toEqual({ kind: 'NONE' });
    });

    it('主角自己也是合法目標的招（ALLY、ANY）：有別人先選別人，不會永遠選到自己', () => {
        const { e, hero } = play();
        let checked = 0;
        for (const skill of e.skillDB) {
            if (skill.range === 0) continue;
            hero.skillIds[0] = skill.id;
            if (!isCastTarget(e, hero, 0, hero)) continue;
            const others = e.agents.some((a) => a !== hero && isCastTarget(e, hero, 0, a));
            const nearest = nearestCastTarget(e, hero, 0);
            expect(nearest?.unit === hero).toBe(!others);
            checked++;
        }
        expect(checked).toBeGreaterThan(0);
    });

    it('技能鈕 targetInRange：只能對單位的招，看最近目標在不在射程內', () => {
        const { e, hero } = play();
        // 普攻沒有技能鈕（使用者 2026-12-16）：主動技槽換上只對敵人的單體招
        const single = e.skillDB.find((s) => s.tag === 'ACTIVE' && s.role === hero.role && s.team === hero.team && s.range > 0 && targetModeOf(s) === 'UNIT' && skillTeams(s) === 'ENEMY');
        if (!single) throw new Error('沒有只對敵人的單體主動技');
        // 射程縮成 1：開局隔著佈陣距離一定打不到，搬到旁邊才打得到
        e.skillDB.push({ ...single, id: 'test_melee_single', range: 1 });
        hero.skillIds[SKILL_SLOTS.ACTIVE] = 'test_melee_single';
        const bar = selectHeroBar(e);
        if (!bar) throw new Error('沒有技能列');
        const unitSlots = bar.slots.filter((s) => s.mode === 'UNIT');
        expect(unitSlots.length).toBeGreaterThan(0);
        for (const s of bar.slots) {
            const expected = s.mode !== 'UNIT' || nearestCastTarget(e, hero, s.slot)?.inRange === true;
            expect(s.targetInRange).toBe(expected);
        }
        // 只對敵人的單體招：開局兩隊隔著佈陣距離打不到，把最近的敵人搬到主角旁邊就亮
        const slot = unitSlots.find((s) => s.teams === 'ENEMY');
        if (!slot) throw new Error('沒有只對敵人的單體招');
        expect(slot.targetInRange).toBe(false);
        const foe = nearestCastTarget(e, hero, slot.slot)?.unit;
        if (!foe) throw new Error('沒有目標');
        const spot = HexUtils.neighbors(hero).find((h) => e.isValid(h.q, h.r) && !e.hasObstacle(h.q, h.r) && !e.agents.some((a) => a.q === h.q && a.r === h.r));
        if (!spot) throw new Error('主角旁邊沒有空格');
        emit(e, { type: 'MOVE_AGENT', agentId: foe.id, q: spot.q, r: spot.r });
        e.tick(1 / 60);
        expect(selectHeroBar(e)?.slots.find((s) => s.slot === slot.slot)?.targetInRange).toBe(true);
    });
});
