import { describe, expect, it, vi } from 'vitest';
import { GroundDrapeLayer, type DrapeMemberInfo } from '../engine/renderers/GroundDrape';
import { GROUND_DRAPE, HEX_SIZE, ISO_SCALE_Y } from '../constants';
import type { RenderOp } from '../engine/renderers/RenderList';
import type { Agent } from '../engine/core/Agent';
import type { Particle } from '../engine/presentation/vfx/state';

const agent = {} as Agent;
const HALF_W = 100;
const REACH = HALF_W * GROUND_DRAPE.REACH_MARGIN + HEX_SIZE;
const tileAt = (tx: number, y: number) => ({ tx, y, tsize: HEX_SIZE }) as unknown as RenderOp;
const blank = (): DrapeMemberInfo => ({ x: 0, footY: 0, planeZ: 0, ownQ: 0, ownR: 0, blend: 'copy' });

function read(layer: GroundDrapeLayer, index: number): DrapeMemberInfo {
    const out = blank();
    expect(layer.readMember(index, out)).toBe(true);
    return out;
}

describe('GroundDrapeLayer（貼地鋪設的登記表）', () => {
    it('粒子帶自己的混合、繪製函式用 screen；懸空平面帶高度與施法者格', () => {
        const layer = new GroundDrapeLayer();
        layer.begin();
        layer.add({ blendMode: 'lighter' } as Particle, 1, 2, HALF_W, 0.5);
        layer.addPainted(vi.fn(), agent, 3, 4, HALF_W);
        layer.addPlane(vi.fn(), agent, 5, 6, 40, 7, 8);
        expect(layer.size).toBe(3);
        expect(read(layer, 0)).toEqual({ x: 1, footY: 2, planeZ: NaN, ownQ: 0, ownR: 0, blend: 'lighter' });
        expect(read(layer, 1)).toEqual({ x: 3, footY: 4, planeZ: NaN, ownQ: 0, ownR: 0, blend: GROUND_DRAPE.PAINTER_BLEND });
        expect(read(layer, 2)).toEqual({ x: 5, footY: 6, planeZ: 40, ownQ: 7, ownR: 8, blend: GROUND_DRAPE.PLANE_BLEND });
        expect(layer.readMember(3, blank())).toBe(false);
    });

    it('重用的登記項不留上一幀的來源、高度與範圍', () => {
        const layer = new GroundDrapeLayer();
        const plane = vi.fn();
        const flat = vi.fn();
        layer.begin();
        layer.addPlane(plane, agent, 5, 6, 40, 7, 8);
        layer.begin();
        expect(layer.size).toBe(0);
        layer.addPainted(flat, agent, 0, 0, HALF_W);
        expect(read(layer, 0).planeZ).toBeNaN();
        layer.paintEntry(0, {} as CanvasRenderingContext2D, 'FLAT', 1);
        expect(plane).not.toHaveBeenCalled();
        expect(flat).toHaveBeenCalledOnce();
    });

    it('蓋到哪些格：未投影距離在「範圍 × REACH_MARGIN ＋ 格半徑」以內', () => {
        const layer = new GroundDrapeLayer();
        layer.begin();
        layer.addPainted(vi.fn(), agent, 10, 20, HALF_W);
        expect(layer.coversTile(0, tileAt(10 + REACH - 1, 20))).toBe(true);
        expect(layer.coversTile(0, tileAt(10 + REACH + 1, 20))).toBe(false);
        expect(layer.coversTile(0, tileAt(10, 20 + (REACH - 1) * ISO_SCALE_Y))).toBe(true);
        expect(layer.coversTile(0, tileAt(10, 20 + (REACH + 1) * ISO_SCALE_Y))).toBe(false);
        expect(layer.coversTile(1, tileAt(10, 20))).toBe(false);
    });
});
