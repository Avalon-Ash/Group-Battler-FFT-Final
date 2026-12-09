// 新渲染器的衝刺拖曳光（engine/render3d/scene/units/UnitTrail，純函式部分；不 import three）。
// 驗證：無 ghosts 回 0 點；有 ghosts 回 > 0 點、第一點在單位腳點附近、寬度與不透明度由頭到尾單調不增、
// 起訖光環由同一份資料導出、停留淡出時光環比光帶更早結束、兩陣營顏色不同且取自 TEAM_COLORS、決定性一致。
import { describe, it, expect } from 'vitest';
import { computeUnitTrail, createUnitTrailData, trailTeamColor } from '../engine/render3d/scene/units/UnitTrail';
import { UnitFrameStore, type UnitFrame } from '../engine/renderers/frame/UnitFrame';
import { Agent } from '../engine/core/Agent';
import type { MapConfig } from '../engine/utils';
import { AFTERIMAGE, HEX_SIZE, ISO_SCALE_Y, TEAM_COLORS, VFX_PARAM } from '../constants';
import { R3D_TRAIL } from '../constants/render3d';
import { Team } from '../types';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 40, offsetY: -25, layout: 'FLAT' };
const HEIGHTS: Record<string, number> = { '0,0': 24, '1,0': 24, '2,0': 24 };
const heightAt = (q: number, r: number) => HEIGHTS[`${q},${r}`] ?? 24;

function makeDashingAgent(id: string, team: Team, q = 2, r = 0): Agent {
    const a = new Agent(id, team, q, r, CFG);
    a.physics.vx = Math.max(VFX_PARAM.SPEED_TILT_THRESHOLD, AFTERIMAGE.LINGER_MIN_PEAK_SPEED) + 120;
    a.physics.vy = 0;
    const steps = AFTERIMAGE.HISTORY_LENGTH;
    for (let i = 0; i < steps; i++) {
        const back = (steps - i) * 10;
        a.trailHistory.push({ x: a.px - back, y: a.py - back * 0.25, z: 0, h: heightAt(q, r) });
    }
    return a;
}

function buildFrame(agent: Agent, battleTime = 1.0, store = new UnitFrameStore()): UnitFrame {
    store.build([agent], heightAt, CFG, 0, 'IDLE', undefined, battleTime);
    return store.list[0];
}

function footScenePos(frame: UnitFrame) {
    const airPx = Number.isFinite(frame.agent.physics.z) ? frame.agent.physics.z : 0;
    const cosEl = Math.cos(Math.asin(ISO_SCALE_Y));
    return {
        x: frame.footX / HEX_SIZE,
        y: (frame.footY - frame.drawY + airPx) / (cosEl * HEX_SIZE),
        z: (frame.footY / ISO_SCALE_Y) / HEX_SIZE,
    };
}

describe('UnitTrail 純函式：衝刺拖曳光與起訖光環', () => {
    it('沒有 ghosts 時回 0 點、沒有光環', () => {
        const idle = new Agent('idle', Team.BLUE, 1, 0, CFG);
        const frame = buildFrame(idle);
        expect(frame.ghostCount).toBe(0);

        const out = computeUnitTrail(frame, createUnitTrailData());
        expect(out.pointCount).toBe(0);
        expect(out.hasRings).toBe(false);
        expect(out.startRing.alpha).toBe(0);
        expect(out.endRing.alpha).toBe(0);
    });

    it('有 ghosts 時點數 > 0、第一點在單位腳點附近、寬度與不透明度由頭到尾單調不增、起訖光環對應兩端', () => {
        const dasher = makeDashingAgent('dash-blue', Team.BLUE);
        const frame = buildFrame(dasher);
        expect(frame.ghostCount).toBeGreaterThan(1);

        const out = computeUnitTrail(frame, createUnitTrailData());
        expect(out.pointCount).toBe(frame.ghostCount + 1);
        expect(out.pointCount).toBeGreaterThan(1);

        // 第一點在單位腳點附近（水平重合，高度僅抬升 RIBBON_LIFT_PX 避開地塊共面）
        const foot = footScenePos(frame);
        const head = out.points[0];
        expect(head.x).toBeCloseTo(foot.x, 5);
        expect(head.z).toBeCloseTo(foot.z, 5);
        const distToFoot = Math.hypot(head.x - foot.x, head.y - foot.y, head.z - foot.z);
        expect(distToFoot).toBeLessThan(0.25);

        // 寬度與不透明度由頭到尾單調不增，且頭寬亮、尾窄淡
        for (let i = 0; i < out.pointCount - 1; i++) {
            expect(out.points[i].width).toBeGreaterThanOrEqual(out.points[i + 1].width);
            expect(out.points[i].alpha).toBeGreaterThanOrEqual(out.points[i + 1].alpha);
        }
        const tail = out.points[out.pointCount - 1];
        expect(head.width).toBeGreaterThan(tail.width);
        expect(head.alpha).toBeGreaterThan(tail.alpha);
        expect(tail.width).toBeGreaterThan(0);
        expect(tail.alpha).toBeGreaterThan(0);

        // 起訖光環由同一份資料導出：終點在單位腳下、起點在尾端
        expect(out.hasRings).toBe(true);
        expect(out.startRing.alpha).toBeGreaterThan(0);
        expect(out.endRing.alpha).toBeGreaterThan(0);
        expect(out.startRing.radius).toBeGreaterThan(0);
        expect(out.endRing.radius).toBeGreaterThan(0);
        expect(out.endRing.x).toBeCloseTo(foot.x, 5);
        expect(out.endRing.z).toBeCloseTo(foot.z, 5);
        expect(out.startRing.x).toBeCloseTo(tail.x, 5);
        expect(out.startRing.z).toBeCloseTo(tail.z, 5);
        expect(Math.hypot(out.endRing.x - out.startRing.x, out.endRing.z - out.startRing.z)).toBeGreaterThan(0.1);
    });

    it('高速結束後停留淡出：不透明度衰減、光環在 RING_DURATION_SEC 後先消失、LINGER_SEC 後歸 0', () => {
        const dasher = makeDashingAgent('linger', Team.RED);
        const store = new UnitFrameStore();
        const activeFrame = buildFrame(dasher, 1.0, store);
        const activeTrail = computeUnitTrail(activeFrame, createUnitTrailData());
        const activeHeadAlpha = activeTrail.points[0].alpha;
        const activeEndRingAlpha = activeTrail.endRing.alpha;

        // 降速於 t = 1.0 進入停留（UnitFrameStore 在首幀降速時記下 fadeStart）
        dasher.physics.vx = 0;
        dasher.physics.vy = 0;
        buildFrame(dasher, 1.0, store);

        // 停留前段（光環仍在，但比高速期淡）
        const earlyFrame = buildFrame(dasher, 1.0 + R3D_TRAIL.RING_DURATION_SEC * 0.5, store);
        const earlyTrail = computeUnitTrail(earlyFrame, createUnitTrailData());
        expect(earlyTrail.pointCount).toBeGreaterThan(0);
        expect(earlyTrail.points[0].alpha).toBeLessThan(activeHeadAlpha);
        expect(earlyTrail.hasRings).toBe(true);
        expect(earlyTrail.endRing.alpha).toBeLessThan(activeEndRingAlpha);

        // 超過光環持續秒數、但仍在光帶停留秒數內：光帶還在、光環已消失
        const midTime = 1.0 + (R3D_TRAIL.RING_DURATION_SEC + AFTERIMAGE.LINGER_SEC) * 0.5;
        const midFrame = buildFrame(dasher, midTime, store);
        const midTrail = computeUnitTrail(midFrame, createUnitTrailData());
        expect(midTrail.pointCount).toBeGreaterThan(0);
        expect(midTrail.points[0].alpha).toBeGreaterThan(0);
        expect(midTrail.hasRings).toBe(false);
        expect(midTrail.startRing.alpha).toBe(0);
        expect(midTrail.endRing.alpha).toBe(0);

        // 超過停留秒數：歸 0 點
        const doneFrame = buildFrame(dasher, 1.0 + AFTERIMAGE.LINGER_SEC + 0.05, store);
        const doneTrail = computeUnitTrail(doneFrame, createUnitTrailData());
        expect(doneTrail.pointCount).toBe(0);
        expect(doneTrail.hasRings).toBe(false);
    });

    it('兩個陣營的顏色不同、而且都來自 TEAM_COLORS', () => {
        const blue = makeDashingAgent('b', Team.BLUE);
        const red = makeDashingAgent('r', Team.RED);
        const blueTrail = computeUnitTrail(buildFrame(blue), createUnitTrailData());
        const redTrail = computeUnitTrail(buildFrame(red), createUnitTrailData());

        expect(blueTrail.color).not.toBe(redTrail.color);
        expect(trailTeamColor(Team.BLUE)).toBe(TEAM_COLORS[Team.BLUE].primary);
        expect(trailTeamColor(Team.RED)).toBe(TEAM_COLORS[Team.RED].primary);
        expect(blueTrail.color).toBe(TEAM_COLORS[Team.BLUE].primary);
        expect(redTrail.color).toBe(TEAM_COLORS[Team.RED].primary);
    });

    it('同一個 UnitFrame 算兩次結果相同（純函式無跨呼叫狀態）', () => {
        const dasher = makeDashingAgent('det', Team.BLUE);
        const frame = buildFrame(dasher);
        const other = makeDashingAgent('other', Team.RED, 1, 0);
        const otherFrame = buildFrame(other);

        const first = computeUnitTrail(frame, createUnitTrailData());
        computeUnitTrail(otherFrame, createUnitTrailData());
        const second = computeUnitTrail(frame, createUnitTrailData());

        expect(second.pointCount).toBe(first.pointCount);
        expect(second.color).toBe(first.color);
        expect(second.hasRings).toBe(first.hasRings);
        expect(second.startRing).toEqual(first.startRing);
        expect(second.endRing).toEqual(first.endRing);
        for (let i = 0; i < first.pointCount; i++) {
            expect(second.points[i]).toEqual(first.points[i]);
        }
    });
});
