// BridgeAreaProbe 的邊界：還沒有幾何（沒有 position 屬性）或緩衝尺寸為 0 時回空表，不拋錯。
import { describe, it, expect } from 'vitest';
import { OrthographicCamera } from 'three';
import { measureBridgeAreas } from '../engine/render3d/bridge/BridgeAreaProbe';
import { BridgeFrame } from '../engine/renderers/bridge/BridgeFrame';

const IDENTITY = { ox: 0, oy: 0, ax: 1, ay: 0, bx: 0, by: 1 };

describe('measureBridgeAreas 邊界', () => {
    it('沒有 position 屬性：回空表', () => {
        const r = measureBridgeAreas({
            frame: new BridgeFrame(), positions: null, order: new Uint32Array(0), camera: new OrthographicCamera(),
            bufferW: 100, bufferH: 100, toBuffer: IDENTITY, marginPx: 0,
        });
        expect(r.rows).toEqual([]);
        expect(r.total.quads).toBe(0);
    });

    it('緩衝尺寸為 0：回空表', () => {
        const r = measureBridgeAreas({
            frame: new BridgeFrame(), positions: new Float32Array(12), order: new Uint32Array(0), camera: new OrthographicCamera(),
            bufferW: 0, bufferH: 0, toBuffer: IDENTITY, marginPx: 0,
        });
        expect(r.rows).toEqual([]);
    });
});
