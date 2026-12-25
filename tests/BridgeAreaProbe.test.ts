// BridgeAreaProbe 的邊界：這一幀沒有紀錄或緩衝尺寸為 0 時回空表，不拋錯。
import { describe, it, expect } from 'vitest';
import { measureBridgeAreas } from '../engine/render3d/bridge/BridgeAreaProbe';
import { BridgeFrame } from '../engine/renderers/bridge/BridgeFrame';

const IDENTITY = { ox: 0, oy: 0, ax: 1, ay: 0, bx: 0, by: 1 };

describe('measureBridgeAreas 邊界', () => {
    it('沒有紀錄：回空表', () => {
        const r = measureBridgeAreas({
            frame: new BridgeFrame(), corner: () => ({ x: 0, y: 0 }), order: new Uint32Array(0),
            bufferW: 100, bufferH: 100, toBuffer: IDENTITY, marginPx: 0,
        });
        expect(r.rows).toEqual([]);
        expect(r.total.quads).toBe(0);
    });

    it('緩衝尺寸為 0：回空表', () => {
        const r = measureBridgeAreas({
            frame: new BridgeFrame(), corner: () => ({ x: 0, y: 0 }), order: new Uint32Array(0),
            bufferW: 0, bufferH: 0, toBuffer: IDENTITY, marginPx: 0,
        });
        expect(r.rows).toEqual([]);
    });
});
