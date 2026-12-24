// 頭頂標記：誰有、哪一種（headMarkOf），以及 HeadMarks 擺的位置跟著頭、不伸進血條。
import { describe, it, expect } from 'vitest';
import { Matrix4, Object3D, OrthographicCamera, Scene, Vector3, type InstancedMesh } from 'three';
import { HEX_SIZE, HUD_ANCHOR } from '../constants';
import { R3D_HEAD_MARK } from '../constants/render3d';
import { resolveBodyType } from '../data/units/appearance/bodyTypes';
import { projectionTopHeight } from '../data/units/appearance/projection';
import { Agent } from '../engine/core/Agent';
import { HeadMarks } from '../engine/render3d/scene/units/HeadMarks';
import type { UnitLayer } from '../engine/render3d/scene/units/UnitLayer';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { headMarkOf } from '../engine/renderers/status/StatusActivity';
import type { MapConfig } from '../engine/utils';
import { Team } from '../types';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' };
const unit = (...on: ('STUN' | 'FEAR')[]): Agent => {
    const a = new Agent('a', Team.BLUE, 1, 0, CFG);
    for (const key of on) Object.assign(a.effects[key], { remaining: 1, max: 2 });
    return a;
};

describe('headMarkOf', () => {
    it('暈眩優先於恐懼；沒被控的沒有', () => {
        expect(headMarkOf(unit())).toBeNull();
        expect(headMarkOf(unit('FEAR'))).toBe('FEAR');
        expect(headMarkOf(unit('FEAR', 'STUN'))).toBe('STUN');
    });

    it('冰凍、倒下、放逐的人頭上不轉星星', () => {
        const frozen = unit('STUN'), dead = unit('STUN'), banished = unit('STUN');
        frozen.view.visualStatus = 'FROZEN';
        dead.hp = 0;
        banished.banished = true;
        for (const a of [frozen, dead, banished]) expect(headMarkOf(a)).toBeNull();
    });
});

describe('HeadMarks', () => {
    const camera = new OrthographicCamera();
    WorldSpace.placeCamera(camera, 0, 0, 1, 100, 100);
    /** 只有標記會用到的那兩個方法；頭頂離腳底 headPx */
    const layer = (agents: Agent[], headPx: number) => {
        const root = new Object3D();
        return {
            forEach: (visit: (a: Agent, r: Object3D) => void) => agents.forEach((a) => visit(a, root)),
            headTop: (_: Agent, out: Vector3) => { out.set(0, WorldSpace.heightLength(headPx), 0); return true; },
        } as unknown as UnitLayer;
    };
    const at = (mesh: InstancedMesh, i: number) => {
        const m = new Matrix4();
        mesh.getMatrixAt(i, m);
        return new Vector3().setFromMatrixPosition(m);
    };

    it('暈眩三顆星圍著頭、恐懼一顆骷髏；沒人被控就是 0', () => {
        const marks = new HeadMarks(new Scene());
        marks.sync(layer([unit('STUN'), unit('FEAR'), unit()], 40), camera, 1);
        expect([marks.stars.count, marks.trails.count, marks.skulls.count]).toEqual([R3D_HEAD_MARK.STARS.COUNT, R3D_HEAD_MARK.STARS.COUNT, 1]);
        const center = new Vector3();
        for (let i = 0; i < marks.stars.count; i++) center.add(at(marks.stars, i));
        expect(Math.hypot(center.x, center.z)).toBeLessThan(1e-4);
        marks.sync(layer([unit()], 40), camera, 1);
        expect(marks.stars.count + marks.trails.count + marks.skulls.count).toBe(0);
        marks.dispose();
    });

    it('每一刻都被重新套上的控場（剩餘＝全長）照樣看得到', () => {
        const marks = new HeadMarks(new Scene()), held = unit('STUN'), m = new Matrix4();
        held.effects.STUN.remaining = held.effects.STUN.max;
        marks.sync(layer([held], 40), camera, 1);
        marks.stars.getMatrixAt(0, m);
        expect(m.getMaxScaleOnAxis() * HEX_SIZE).toBeCloseTo(R3D_HEAD_MARK.STARS.SIZE_PX, 3);
        marks.dispose();
    });

    it('頭再高，標記在畫面上也留在血條下緣以下', () => {
        const marks = new HeadMarks(new Scene()), up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        const bar = projectionTopHeight(resolveBodyType(unit())) + HUD_ANCHOR.barHeadMargin - R3D_HEAD_MARK.BAR_BELOW_ANCHOR_PX;
        for (const t of [0, 0.4, 0.9, 1.7]) {
            marks.sync(layer([unit('STUN'), unit('FEAR')], bar + 30), camera, t);
            const top = (p: Vector3, size: number) => p.dot(up) * HEX_SIZE + size;
            expect(top(at(marks.skulls, 0), R3D_HEAD_MARK.SKULL.SIZE_PX)).toBeLessThanOrEqual(bar + 0.01);
            for (let i = 0; i < marks.stars.count; i++) expect(top(at(marks.stars, i), R3D_HEAD_MARK.STARS.SIZE_PX)).toBeLessThanOrEqual(bar + R3D_HEAD_MARK.STARS.WAVE_PX + 0.01);
        }
        marks.dispose();
    });
});
