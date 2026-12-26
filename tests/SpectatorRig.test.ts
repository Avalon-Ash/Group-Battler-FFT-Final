import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAMERA_SPECTATE as S } from '../constants';
import { GameEngine } from '../engine/game';
import { SIM_STEP_S, startReplay, stepSimulation } from '../engine/core/Replay';
import { VisualMath } from '../engine/math/VisualMath';
import { SpectatorRig } from '../engine/presentation/SpectatorRig';
import type { Box, LandFrame, ShotFrame } from '../engine/presentation/cameraFraming';

const DT = 1 / 60;
const VIEW = { w: 1600, h: 900, closeness: 1 };
const LAND: LandFrame = { x: 0, y: 0, zoom: 1, fits: true };
const box = (cx: number, cy: number, half: number): Box => ({ minX: cx - half, maxX: cx + half, minY: cy - half * 0.5, maxY: cy + half * 0.5 });
const CROWD = box(0, 0, 800);

function setup(units: Box = CROWD, land = LAND, view = VIEW) {
    const rig = new SpectatorRig();
    const run = (seconds: number, u: Box | null = units) => {
        const out: ShotFrame[] = [];
        for (let i = 0; i < Math.round(seconds / DT); i++) out.push({ ...rig.update(DT, land, u, view, 0) });
        return out;
    };
    run(DT);
    return { rig, run };
}

describe('觀戰鏡頭：平常站定', () => {
    it('看得到全島時，單位怎麼跑鏡頭都不動', () => {
        const { rig } = setup();
        for (let i = 0; i < 1200; i++) {
            const f = rig.update(DT, LAND, box(Math.sin(i / 50) * 100, 0, 760), VIEW, 0);
            expect([f.x, f.y, f.zoom]).toEqual([0, 0, 1]);
        }
    });

    it('人變少：站滿 HOLD_S 才拉近一次，一路單調、走到就停', () => {
        const { run } = setup();
        const few = box(300, 0, 250);
        const zooms = run(S.HOLD_S + S.MOVE_S + 2, few).map(f => f.zoom);
        expect(zooms[Math.round((S.HOLD_S - 0.5) / DT)]).toBe(1);
        for (let i = 1; i < zooms.length; i++) expect(zooms[i]).toBeGreaterThanOrEqual(zooms[i - 1]);
        expect(zooms.at(-1)).toBeCloseTo(S.MAX_ZOOM, 6);
        expect(run(3, few).every(f => f.zoom === zooms.at(-1))).toBe(true);
    });

    it('有人跑出畫面：不等 HOLD_S 就拉遠', () => {
        const { run } = setup(box(0, 0, 250));
        expect(run(DT)[0].zoom).toBeCloseTo(S.MAX_ZOOM, 6);
        expect(run(S.WIDEN_HOLD_S + S.MOVE_S + 0.2, CROWD).at(-1)!.zoom).toBeCloseTo(1, 6);
    });

    it('放不下全島（直向手機）：重心偏很多才移，移動之間至少隔 HOLD_S', () => {
        const { rig } = setup(box(0, 0, 700), { ...LAND, fits: false }, { w: 400, h: 700, closeness: 1 });
        let moves = 0, moving = false, last = 0;
        const total = 40;
        for (let i = 0; i < total / DT; i++) {
            const x = rig.update(DT, { ...LAND, fits: false }, box(Math.sin(i / 90) * 300, 0, 700), { w: 400, h: 700, closeness: 1 }, 0).x;
            const now = x !== last;
            if (now && !moving) moves++;
            moving = now;
            last = x;
        }
        expect(moves).toBeGreaterThan(0);
        expect(moves).toBeLessThanOrEqual(Math.ceil(total / (S.HOLD_S + S.MOVE_S)));
    });
});

describe('觀戰鏡頭：奧義推近', () => {
    it('推近、看完、退回原來的全景；之後 ULT_GAP_S 內不再推', () => {
        const { rig, run } = setup();
        expect(rig.pushIn('a', box(300, 100, 200), 0.6, VIEW)).toBe(true);
        expect(rig.ultId).toBe('a');
        const near = run(0.6 + S.ULT_AFTER_S - 0.1).at(-1)!;
        expect(near.zoom).toBeCloseTo(S.ULT_PUSH_MAX, 6);
        expect(near.x).toBeCloseTo(300, 6);
        expect(run(0.2 + S.ULT_OUT_S).at(-1)).toEqual({ x: 0, y: 0, zoom: 1 });
        expect(rig.ultId).toBeNull();
        expect(rig.pushIn('b', box(0, 0, 200), 0.6, VIEW)).toBe(false);
        run(S.ULT_GAP_S);
        expect(rig.pushIn('b', box(0, 0, 200), 0.6, VIEW)).toBe(true);
    });

    it('推近只裁切全景：島邊的奧義也不會拍到全景以外', () => {
        const { rig, run } = setup();
        expect(rig.pushIn('a', box(-900, 600, 200), 1, VIEW)).toBe(true);
        const f = run(1).at(-1)!;
        expect(f.x - VIEW.w / 2 / f.zoom).toBeGreaterThanOrEqual(-VIEW.w / 2 - 1e-6);
        expect(f.y + VIEW.h / 2 / f.zoom).toBeLessThanOrEqual(VIEW.h / 2 + 1e-6);
    });

    it('範圍大到推不近的奧義不推', () => {
        const { rig } = setup();
        expect(rig.pushIn('a', box(0, 0, 720), 0.6, VIEW)).toBe(false);
    });

    it('推近時目標跑掉，鏡頭不追', () => {
        const { rig, run } = setup();
        rig.pushIn('a', box(300, 0, 200), 1, VIEW);
        const x = run(1).at(-1)!.x;
        expect(run(0.5, box(-300, 0, 600)).every(f => f.x === x)).toBe(true);
    });
});

/** 使用者 2026-12-26：「看不出取鏡邏輯，只覺得晃來晃去」。舊版 40 隻混戰 67% 的時間在平移、每 2.4 秒換一次主角 */
describe('真的打一場', () => {
    it.each(['bench-20', 'bench-40', 'bench-40-ult'])('%s：大部分時間站定，移動之間隔得夠久', (name) => {
        const engine = new GameEngine({ audio: false });
        engine.screenW = VIEW.w;
        engine.screenH = VIEW.h;
        const frames: number[][] = [];
        engine.bus.on('CAMERA_MOVE', (f) => frames.push([f.x, f.y, f.zoom]));
        // 站定時活著的人都看得到（推近與移動途中除外）
        let outFor = 0, longestOut = 0;
        const session = startReplay(engine, JSON.parse(readFileSync(`public/replays/${name}.json`, 'utf8')));
        while (session.active && frames.length < 60 / SIM_STEP_S) {
            stepSimulation(engine, session);
            const [now, before] = [frames.at(-1), frames.at(-61)];
            if (!now || !before || engine.director.rigShowsUlt || now.some((v, k) => v !== before[k])) { outFor = 0; continue; }
            let out = false;
            for (const a of engine.agents) {
                if (a.hp <= 0 || a.outOfBounds || a.banished || a.physics.z < 0) continue;
                const y = VisualMath.getVisualBodyCenterY(a.py + a.physics.y, a.physics.z)
                    - VisualMath.getUnitGroundHeight(a, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig);
                if (Math.abs(a.px + a.physics.x - now[0]) * now[2] > VIEW.w / 2 || Math.abs(y - now[1]) * now[2] > VIEW.h / 2) out = true;
            }
            outFor = out ? outFor + SIM_STEP_S : 0;
            longestOut = Math.max(longestOut, outFor);
        }
        expect(longestOut, `${name} 站定時有人在畫面外最久幾秒`).toBeLessThanOrEqual(S.WIDEN_HOLD_S + 0.05);
        let moving = 0, starts = 0, before = false;
        for (let i = 1; i < frames.length; i++) {
            const now = frames[i].some((v, k) => Math.abs(v - frames[i - 1][k]) > 1e-6);
            if (now) moving++;
            if (now && !before) starts++;
            before = now;
        }
        const seconds = frames.length * SIM_STEP_S;
        expect(moving / frames.length, `${name} 移動佔比`).toBeLessThan(0.35);
        expect(seconds / Math.max(1, starts), `${name} 平均每次移動間隔`).toBeGreaterThan(4);
    }, 60000);
});
